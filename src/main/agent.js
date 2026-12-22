'use strict';
const EventEmitter = require('events');
const { parseLine, LineStream } = require('./parser');
const { assess } = require('./risk');
const { INSTRUCTIONS, TOOL } = require('./prompt');
const { responseCost, ApiError } = require('./openai');
const { Aborted, sleep } = require('./input');
const { toUrl } = require('./apps');

const MODEL = 'gpt-6.1-terra';
const MAX_TURNS = 80;
const ROTATE_AT_TOKENS = 60000;
const USER_REST_MS = 900;
const COMPOSER_REST_MS = 6000;
const INTERRUPT_GRACE_MS = 350;
const POINTER_OPS = new Set(['click', 'double', 'right', 'middle', 'move', 'drag', 'scroll']);
const INPUT_OPS = new Set([...POINTER_OPS, 'type', 'key', 'focus', 'open']);
const BUTTON = { click: 'left', double: 'left', right: 'right', middle: 'middle' };

const short = (s, n = 42) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function describe(cmd) {
  switch (cmd.op) {
    case 'click':
    case 'double':
    case 'middle':
    case 'right':
      return cmd.label ? `Clicking ${short(cmd.label)}` : 'Clicking';
    case 'move': return 'Hovering';
    case 'drag': return 'Dragging';
    case 'scroll': return 'Scrolling';
    case 'type': return `Typing “${short(cmd.text.replace(/\s+/g, ' '), 32)}”`;
    case 'key': return `Pressing ${cmd.combos.map((c) => c.join(' + ')).join(', ')}`;
    case 'open': return `Opening ${short(cmd.target.replace(/^https?:\/\/(www\.)?/, ''), 34)}`;
    case 'focus': return `Switching to ${short(cmd.target)}`;
    case 'zoom': return 'Looking closer';
    case 'watch': return 'Your turn. I’m watching';
    case 'wait': return 'Waiting';
    default: return '';
  }
}

/** Runs the commands of one model reply, in order, as they stream in. */
class Batch {
  constructor(agent, shot, signal) {
    this.agent = agent;
    this.shot = shot;
    this.signal = signal;
    this.chain = Promise.resolve();
    this.ran = 0;
    this.skipped = 0;
    this.notes = [];
    this.images = [];
    this.stopped = false;
    this.outcome = null; // done | ask | ignore
    this.touched = false;
  }

  push(line) {
    this.chain = this.chain.then(() => this.run(line));
  }

  halt(note) {
    this.stopped = true;
    if (note) this.notes.push(note);
  }

  async run(line) {
    if (this.stopped || this.signal.aborted) {
      if (line.trim()) this.skipped++;
      return;
    }
    let cmd;
    try {
      cmd = parseLine(line);
    } catch (e) {
      this.halt(`Could not read "${short(line.trim(), 80)}": ${e.message}.`);
      return;
    }
    if (!cmd) return;
    try {
      await this.agent.execute(cmd, this);
      this.ran++;
    } catch (e) {
      if (e instanceof Aborted) {
        if (e.message === 'user') this.halt('The user took the mouse, so I stopped here. The screen may have changed.');
        else this.stopped = true;
      } else this.halt(`"${short(line.trim(), 80)}" failed: ${e.message}.`);
    }
  }

  report() {
    const parts = [`Ran ${this.ran} command${this.ran === 1 ? '' : 's'}.`];
    if (this.signal.aborted) parts.push('The user interrupted before the rest.');
    parts.push(...this.notes);
    if (this.skipped) parts.push(`${this.skipped} later command${this.skipped === 1 ? ' was' : 's were'} not run.`);
    return parts.join(' ');
  }
}

/**
 * Events: state(name, detail) caption({kind,text}) draw(shape) clear() cost(usd)
 *         approval({id,question}) approval-end() error(err) finished()
 */
class Agent extends EventEmitter {
  constructor(deps) {
    super();
    Object.assign(this, deps); // socket, input, screen, apps, uia, settings, openUrl, saveScreenshot
    this.inbox = [];
    this.sideNotes = [];
    this.history = [];
    this.running = false;
    this.granted = false;
    this.interrupted = false; // a running job was cut into by new speech
    this.asked = 0;
    this.typed = '';
    this.spent = 0;
    this.limit = this.settings.get('budget');
    this.forget();
    this.input.on('user', () => {
      if (this.running && !this.watching && !this.approval) this.emit('state', 'yielding');
    });
  }

  /** Drops server-side context. `history` still carries the gist forward. */
  forget() {
    this.previousId = null;
    this.pendingCall = null;
    this.contextTokens = 0;
    this.generation = this.socket.generation;
  }

  resetSession() {
    this.forget();
    this.history = [];
    this.sideNotes = [];
    this.spent = 0;
    this.limit = this.settings.get('budget');
  }

  /** Something Bob did on its own that the model should know about next time. */
  note(text) {
    this.sideNotes.push(text);
  }

  remember(role, text) {
    this.history.push({ role, text });
    if (this.history.length > 16) this.history.shift();
  }

  send(text) {
    this.inbox.push(text);
    this.halted = false;
    if (this.approval) this.answer(false, 'they said something else instead');
    if (this.running) {
      this.interrupted = true;
      this.ctl?.abort();
      this.emit('state', 'thinking');
    } else this.loop();
  }

  halt() {
    this.halted = true;
    this.inbox = [];
    this.ctl?.abort();
    if (this.approval) this.answer(false, 'they pressed stop');
    this.input.releaseAll();
  }

  answer(yes, why = '', id = null) {
    const a = this.approval;
    if (!a || (id !== null && id !== a.id)) return; // an answer to an older question
    this.approval = null;
    this.emit('approval-end');
    a.resolve({ yes, why });
  }

  askApproval(question) {
    if (this.halted) return Promise.resolve({ yes: false, why: 'they pressed stop' });
    return new Promise((resolve) => {
      this.approval = { id: ++this.asked, resolve, question };
      this.emit('state', 'asking');
      this.emit('approval', { id: this.approval.id, question });
    });
  }

  /** Waits for the picture to stop changing, or for the user to interrupt. */
  async settle(options, signal) {
    let onAbort;
    await Promise.race([
      this.screen.settle(options),
      new Promise((r) => {
        if (signal.aborted) return r();
        signal.addEventListener('abort', (onAbort = r), { once: true });
      }),
    ]);
    if (onAbort) signal.removeEventListener('abort', onAbort);
  }

  async loop() {
    this.running = true;
    this.interrupted = false;
    this.input.startWatching();
    let turns = 0;
    try {
      while (!this.halted) {
        if (!(await this.withinBudget())) break;
        const finished = await this.turn();
        if (this.halted) break;
        if (this.inbox.length) {
          turns = 0;
          continue;
        }
        if (finished) break;
        if (++turns >= MAX_TURNS) {
          this.emit('caption', { kind: 'ask', text: 'This is taking a while. Should I keep going?' });
          break;
        }
      }
    } catch (e) {
      if (!this.halted) {
        this.remember('note', `The last request stopped because of an error: ${e.message}`);
        this.forget();
        this.emit('error', e);
      }
    } finally {
      this.running = false;
      this.granted = false;
      this.input.releaseAll();
      this.emit('finished');
      if (this.inbox.length && !this.halted) this.loop(); // arrived while finishing
    }
  }

  async withinBudget() {
    if (this.spent < this.limit) return true;
    const { yes, why } = await this.askApproval(`You’ve used $${this.spent.toFixed(2)} this session. Keep going?`);
    if (yes) this.limit = this.spent + this.settings.get('budget');
    else if (!why) {
      this.inbox = []; // otherwise the same request would bring the question straight back
      this.emit('caption', { kind: 'done', text: 'Okay, stopping there.' });
    }
    return yes;
  }

  buildInput(texts, shot, report) {
    const image = { type: 'input_image', image_url: shot.dataUrl, detail: 'original' };
    const input = [];
    const context = [];
    if (!this.previousId && this.history.length) {
      context.push('[Earlier in this session]\n' + this.history.map((h) => `${h.role}: ${h.text}`).join('\n'));
    }
    // Notes stay queued until a reply succeeds, so an interruption can't lose them.
    this.notesSent = this.sideNotes.length;
    context.push(...this.sideNotes.map((n) => `[${n}]`));

    if (this.pendingCall) {
      const output = [{ type: 'input_text', text: report || 'OK.' }];
      if (!texts.length) output.push(...this.pendingImages, image);
      input.push({ type: 'custom_tool_call_output', call_id: this.pendingCall, output });
    }
    if (texts.length || !this.pendingCall) {
      const windows = this.input.listWindows();
      const front = windows.find((w) => w.front)?.title || this.input.foregroundTitle();
      const others = windows.filter((w) => !w.front).slice(0, 10).map((w) => short(w.title, 50));
      const now = new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
      context.push(`[${now}. Screenshot ${shot.w}x${shot.h}${shot.screens > 1 ? `, monitor ${shot.index} of ${shot.screens}` : ''}. In front: ${front || 'desktop'}.${others.length ? ` Also open: ${others.join('; ')}.` : ''}]`);
      input.push({ role: 'user', content: [{ type: 'input_text', text: [...context, ...(texts.length ? texts : ['Continue.'])].join('\n') }, image] });
    }
    return input;
  }

  async turn() {
    const texts = this.inbox.splice(0);
    texts.forEach((t) => this.remember('user', t));
    if (texts.length) this.granted = false; // a new instruction voids an earlier yes
    if (this.generation !== this.socket.generation || (texts.length && this.contextTokens > ROTATE_AT_TOKENS)) this.forget();
    this.ctl = new AbortController();
    const signal = this.ctl.signal;
    this.emit('state', 'thinking');

    const [shot] = await Promise.all([this.screen.grab(), this.socket.ready()]);
    if (this.halted) return true;
    if (this.generation !== this.socket.generation) this.forget(); // the socket was just reopened
    const { effort, tier } = this.settings.pace();
    const custom = this.settings.get('instructions').trim();

    // On an interruption, give the reply a moment to end by itself, then walk away from it.
    const cutoff = new AbortController();
    let grace;
    signal.addEventListener('abort', () => (grace = setTimeout(() => cutoff.abort(), INTERRUPT_GRACE_MS)), { once: true });
    const charge = (r) => {
      const usd = responseCost(MODEL, r.usage, tier === 'fast');
      this.spent += usd;
      this.emit('cost', usd);
    };

    let response, batch, lines;
    for (let attempt = 0; ; attempt++) {
      batch = new Batch(this, shot, signal);
      lines = new LineStream((l) => batch.push(l));
      try {
        response = await this.socket.create(
          {
            model: MODEL,
            store: false,
            instructions: custom ? `${INSTRUCTIONS}\n\n# What this user prefers\n${custom}` : INSTRUCTIONS,
            tools: [TOOL],
            parallel_tool_calls: false,
            reasoning: { effort },
            service_tier: tier,
            ...(this.previousId ? { previous_response_id: this.previousId } : {}),
            input: this.buildInput(texts, shot, this.lastReport),
          },
          {
            onDelta: (kind, delta) => {
              if (kind === 'tool') lines.push(delta);
            },
            signal: cutoff.signal,
            onLate: charge,
          },
        );
        break;
      } catch (e) {
        batch.halt();
        await batch.chain;
        if (e.code === 'aborted') {
          // The server never saw this turn through, so retell it with the next message.
          this.sideNotes.push(`The user had asked: "${texts.join(' ') || 'to continue'}", then interrupted. ${batch.ran} commands had already run`);
          return false;
        }
        const retry = e.code === 'network' || e.code === 'previous_response_not_found' || e.code === 'incomplete';
        if (this.halted || attempt >= 1 || !retry) throw e;
        if (batch.ran) this.sideNotes.push(`The connection dropped after ${batch.ran} commands had already run. Check the screen before repeating anything`);
        this.forget();
        await this.socket.ready();
        this.generation = this.socket.generation;
        if (batch.ran) Object.assign(shot, await this.screen.grab());
      }
    }
    clearTimeout(grace);
    this.sideNotes.splice(0, this.notesSent);

    this.previousId = response.id;
    this.generation = this.socket.generation;
    this.contextTokens = response.usage?.input_tokens || 0;
    charge(response);

    lines.end();
    await batch.chain;

    const call = response.output.find((o) => o.type === 'custom_tool_call');
    this.pendingCall = call?.call_id || null;
    this.pendingImages = batch.images;
    this.lastReport = batch.report();

    if (!call) {
      const message = response.output.filter((o) => o.type === 'message').flatMap((o) => o.content).map((c) => c.text || c.refusal || '').join(' ').trim();
      if (message && !signal.aborted) {
        this.remember('bob', message);
        this.emit('caption', { kind: 'done', text: message });
      }
      return true;
    }
    if (signal.aborted) return false;
    if (batch.outcome === 'ignore' && this.interrupted) {
      this.interrupted = false;
      this.lastReport = 'Right, that was not meant for you. Carry on with the task it cut into. If you were waiting for a confirm, ask it again.';
      return false;
    }
    if (batch.outcome && !batch.stopped) return true;
    this.interrupted = false;
    if (batch.touched) await this.settle({ quiet: 110, max: batch.opened ? 3500 : 1100, expectChange: batch.opened }, signal);
    return false;
  }

  /** Waits while the user is busy with the mouse or keyboard. Returns true if they were. */
  async yieldToUser(signal) {
    let waited = false;
    while (this.input.userIdleFor() < USER_REST_MS || (this.composer.focused() && this.input.userIdleFor() < COMPOSER_REST_MS)) {
      waited = true;
      await sleep(60);
      if (signal.aborted) throw new Aborted();
    }
    // Never type into Bob's own text box.
    if (this.composer.focused()) {
      this.composer.close();
      await sleep(90);
    }
    return waited;
  }

  async execute(cmd, batch) {
    const { signal, shot } = batch;
    const { input, screen } = this;
    const at = (x, y) => screen.toPhysical(shot, x, y);
    const inside = (x, y) => {
      if (x < 0 || y < 0 || x > shot.w || y > shot.h) throw new Error(`${x},${y} is outside the ${shot.w}x${shot.h} screenshot`);
    };

    if (INPUT_OPS.has(cmd.op)) {
      if ((await this.yieldToUser(signal)) && batch.ran) throw new Aborted('user');
      if (POINTER_OPS.has(cmd.op)) {
        inside(cmd.x, cmd.y);
        if (cmd.op === 'drag') inside(cmd.x2, cmd.y2);
      }
      if (cmd.op !== 'key' || this.settings.get('approval') === 'always') await this.guard(cmd, at, signal);
      if (cmd.op !== 'move') batch.touched = true;
    }
    const label = describe(cmd);
    if (label) this.emit('state', cmd.op === 'watch' ? 'watching' : 'acting', label);

    switch (cmd.op) {
      case 'click':
      case 'double':
      case 'right':
      case 'middle': {
        const p = at(cmd.x, cmd.y);
        await input.click(p.x, p.y, { button: BUTTON[cmd.op], count: cmd.op === 'double' ? 2 : 1, mods: cmd.mods, signal });
        this.granted = false; // one approval covers one step
        await sleep(45); // let focus land before any typing that follows
        break;
      }
      case 'move': {
        const p = at(cmd.x, cmd.y);
        await input.glide(p.x, p.y, signal);
        batch.touched = true;
        break;
      }
      case 'drag': {
        const a = at(cmd.x, cmd.y), b = at(cmd.x2, cmd.y2);
        await input.drag(a.x, a.y, b.x, b.y, signal);
        break;
      }
      case 'scroll': {
        const p = at(cmd.x, cmd.y);
        await input.scroll(p.x, p.y, cmd.amount, cmd.horizontal, signal);
        break;
      }
      case 'type':
        await input.type(cmd.text, signal);
        if (/\n/.test(cmd.text)) this.granted = false;
        this.typed = /\n$/.test(cmd.text) ? '' : this.typed + cmd.text;
        break;
      case 'key':
        for (const combo of cmd.combos) {
          // Checked one at a time: "tab enter" may move onto a Send button first.
          if (this.settings.get('approval') === 'risky') await this.guard({ op: 'key', combos: [combo] }, at, signal);
          await input.combo(combo, signal);
          if (/^(enter|return)$/.test(combo[combo.length - 1])) this.typed = '';
          else if (combo.join('+') === 'ctrl+v') this.typed += '(what was pasted)';
        }
        this.granted = false;
        break;
      case 'open':
        await this.open(cmd.target);
        batch.opened = true;
        // Anything after this in the same reply needs the new window.
        await this.settle({ quiet: 160, max: 3500, expectChange: true }, signal);
        break;
      case 'focus': {
        const q = cmd.target.toLowerCase();
        const w = input.listWindows().find((x) => x.title.toLowerCase().includes(q));
        if (!w) throw new Error('no open window has that title');
        input.focusWindow(w.id);
        await sleep(90);
        break;
      }
      case 'wait':
        // A wait really means "until it has loaded", so end as soon as the picture settles.
        await this.settle({ quiet: 220, max: cmd.ms, expectChange: true }, signal);
        if (signal.aborted) throw new Aborted();
        break;
      case 'zoom':
        batch.images.push({ type: 'input_image', image_url: await screen.crop(shot, cmd), detail: 'original' });
        batch.notes.push(`The first image is the close-up of ${cmd.x},${cmd.y} ${cmd.w}x${cmd.h}; keep using coordinates from the full screenshot.`);
        break;
      case 'screen':
        screen.use(cmd.index);
        break;
      case 'screenshot': {
        const file = await this.saveScreenshot();
        batch.notes.push(`Saved to ${file} and copied to the clipboard.`);
        break;
      }
      case 'circle':
      case 'box':
      case 'arrow':
      case 'note':
        this.emit('draw', { ...cmd, shot: { w: shot.w, h: shot.h, displayId: shot.displayId } });
        break;
      case 'clear':
        this.emit('clear');
        break;
      case 'say':
        this.emit('caption', { kind: 'say', text: cmd.text });
        break;
      case 'watch':
        await this.watchUser(signal);
        batch.notes.push('The user did something. Check whether it was the right step.');
        batch.touched = true;
        break;
      case 'confirm': {
        const { yes, why } = this.settings.get('approval') === 'never' ? { yes: true } : await this.askApproval(cmd.text || 'Go ahead?');
        if (signal.aborted) throw new Aborted();
        if (!yes) {
          batch.halt(`The user did not approve${why ? ` (${why})` : ''}. Do not do it. Finish with done unless they asked for something else.`);
          return;
        }
        await this.yieldToUser(signal); // reaching for the Yes button isn't taking over
        this.granted = true;
        break;
      }
      case 'done':
      case 'ask':
      case 'ignore':
        batch.outcome = cmd.op;
        if (cmd.op === 'ignore') this.emit('caption', { kind: 'clear' });
        else if (cmd.text) {
          this.remember('bob', cmd.text);
          this.emit('caption', { kind: cmd.op, text: cmd.text });
        }
        break;
      case 'look':
        break;
    }
  }

  /** Local checks that hold whatever the model decided. */
  async guard(cmd, at, signal) {
    const { input, uia } = this;
    if (cmd.op === 'type' && (await uia.focusedIsPassword())) {
      throw new Error('that is a password field; ask the user to type it themselves');
    }
    const mode = this.settings.get('approval');
    if (mode === 'never') return;

    let question = null;
    if (mode === 'always') question = `${describe(cmd)}?`;
    else {
      let elementName = '';
      if (cmd.op === 'click' || cmd.op === 'double') {
        const p = at(cmd.x, cmd.y);
        elementName = await uia.nameAt(p.x, p.y);
      } else if (cmd.op === 'key' && /^(enter|return|space)$/.test(cmd.combos[0].at(-1))) {
        elementName = await uia.focusedName();
      }
      question = assess(cmd, { windowTitle: input.foregroundTitle(), elementName, typed: this.typed });
    }
    if (!question) return;
    if (this.granted) return;
    const { yes, why } = await this.askApproval(question);
    if (signal.aborted) throw new Aborted();
    if (!yes) throw new Error(`the user did not approve it${why ? ` (${why})` : ''}; do not retry`);
    await this.yieldToUser(signal);
  }

  /**
   * The same checks for a shortcut that runs without the model.
   * @param action a parsed key command, or a description of anything else
   */
  async vet(action) {
    const mode = this.settings.get('approval');
    if (mode === 'never') return;
    let question = null;
    if (mode === 'always') question = `${typeof action === 'string' ? action : describe(action)}?`;
    else if (typeof action !== 'string') {
      const enter = /^(enter|return|space)$/.test(action.combos[0].at(-1));
      question = assess(action, { windowTitle: this.input.foregroundTitle(), elementName: enter ? await this.uia.focusedName() : '', typed: this.typed, unseen: true });
    }
    if (!question) return;
    if (!this.running) this.halted = false;
    const { yes, why } = await this.askApproval(question);
    if (!yes) throw Object.assign(new Error('the user said no'), { refused: true, why });
    await this.yieldToUser(new AbortController().signal);
  }

  async open(target) {
    const url = toUrl(target);
    if (url) return this.openUrl(url);
    const app = this.apps.find(target);
    if (!app) throw new Error(`no installed app is called "${target}"; try the Start menu or a website`);
    await this.apps.launch(app);
  }

  watchUser(signal) {
    this.watching = true;
    return new Promise((resolve, reject) => {
      const finish = (fn, v) => {
        clearTimeout(timer);
        this.input.off('user', onUser);
        signal.removeEventListener('abort', onAbort);
        this.watching = false;
        fn(v);
      };
      let rest;
      const onUser = () => {
        clearTimeout(rest);
        rest = setTimeout(() => finish(resolve), 700); // they paused after acting
      };
      const onAbort = () => finish(reject, new Aborted());
      const timer = setTimeout(() => finish(reject, new Error('nothing happened for a while; ask if they need help')), 60000);
      this.input.on('user', onUser);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
}

module.exports = { Agent, Batch, describe, MODEL, ApiError };
