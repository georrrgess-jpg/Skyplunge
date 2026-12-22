'use strict';
const EventEmitter = require('events');
const { parseLine, LineStream } = require('./parser');
const { assess } = require('./risk');
const { INSTRUCTIONS, TOOL } = require('./prompt');
const { responseCost, ApiError } = require('./openai');
const { Aborted, sleep } = require('./input');
const { toUrl } = require('./apps');
const { keyFor } = require('./browsers');

const MODEL = 'gpt-6.1-terra';
const MAX_TURNS = 80;
const ROTATE_AT_TOKENS = 60000;
const USER_REST_MS = 900;
const COMPOSER_REST_MS = 6000;
const INTERRUPT_GRACE_MS = 350;
const POINTER_OPS = new Set(['click', 'double', 'right', 'middle', 'move', 'drag', 'scroll']);
const INPUT_OPS = new Set([...POINTER_OPS, 'type', 'key', 'focus', 'open', 'press', 'stroke']);
const PRESS_TRIES = 6; // a page may still be drawing the button

// Bob says he can't, although nobody but him is in the way.
const GIVING_UP = /\b(?:I|we)(?:'m| am| was)? (?:just |still |really |sadly )?(?:can't|cannot|could(?:n't| not)|was(?:n't| not) able|(?:not |un)able|stuck|got stuck|having trouble|had (?:no luck|trouble)|ran into)\b|^(?:sorry,? )?(?:can't|could(?:n't| not)|unable)\b|\b(?:it|that|the \w+(?: \w+)?|\w+) (?:did(?:n't| not) (?:work|open|load|let me)|won't (?:open|load|let me|work))\b|\bno luck\b/i;
const NEEDS_USER = /\b(?:password|passcode|passkey|code|captcha|robot|human|verif\w+|fingerprint|face id|card|pay\w*|which|your (?:phone|account|email|pin|name|permission|okay|approval)|sign(?:ed)? in|log(?:ged)? in|subscri\w+|paid|internet|offline|not installed|isn't installed|doesn't exist)\b/i;

/** Share of two small grey pictures that differs, or 1 when they can't be compared. */
function difference(a, b) {
  if (!a || !b || a.length !== b.length) return 1;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 9) n++;
  return n / a.length;
}
const SAME = 0.00006; // five of 83,000 dots: less than a ticked checkbox
const FAMILIAR = 0.0006;
// Copying, saving and typing a character or two may change nothing you can see.
const leavesNoTrace = (cmd) => cmd.op === 'type' || (cmd.op === 'key' && cmd.combos.every((c) => /^(ctrl|cmd)\+(shift\+)?[cs]$/.test(c.join('+'))));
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
    case 'press': return `Pressing ${short(cmd.names[0])}`;
    case 'stroke': return 'Drawing';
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
    this.acts = []; // what was pressed or typed, to notice repeats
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
      } else if (e.pushedBack) this.halt(e.message);
      else {
        this.failed = true;
        this.halt(`"${short(line.trim(), 80)}" failed: ${e.message}.`);
      }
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
    this.freshStart();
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

  /** A new request: nothing has been tried yet. */
  freshStart() {
    this.steps = null; // { list, at } while working through a plan
    this.stuck = 0; // turns in a row that got nowhere
    this.looks = []; // small copies of the screens seen so far
    this.lastActs = [];
    this.pushes = 0;
    this.tried = 0;
    this.refused = false;
  }

  resetSession() {
    this.freshStart();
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
      Object.assign(this, { stuck: 0, pushes: 0, refused: false });
      this.ctl?.abort();
      this.emit('state', 'thinking');
    } else {
      this.freshStart();
      this.loop();
    }
  }

  halt() {
    this.halts = (this.halts || 0) + 1;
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
      if (this.steps) this.emit('plan', null);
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
    if (!this.previousId && this.steps && !this.steps.shown) {
      context.push(`[Your plan: ${this.steps.list.map((s, i) => `${i + 1}. ${s}${i + 1 < this.steps.at ? ' (finished)' : i + 1 === this.steps.at ? ' (working on this)' : ''}`).join('  ')}]`);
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

  /**
   * Compares the new picture with earlier ones. When the last commands got
   * nowhere, says so plainly and points at another way, more firmly each time.
   */
  takeStock(shot) {
    const acts = this.lastActs;
    this.lastActs = [];
    const last = this.looks.at(-1);
    const seen = this.looks.filter((l) => difference(l, shot.look) < FAMILIAR).length;
    if (shot.look) this.looks.push(shot.look);
    if (this.looks.length > 24) this.looks.shift();
    if (!acts.length && !this.failed) return '';
    const still = !!acts.length && difference(last, shot.look) < SAME;
    // Typing the same thing or clicking the same spot again only counts when it changes nothing new.
    const circling = seen >= 3;
    if (!still && !this.failed && !circling) {
      this.stuck = 0;
      return '';
    }
    this.stuck++;
    this.failed = false;
    const what = circling ? `You are back at a screen you have now seen ${seen + 1} times, so this route goes round in circles.` : still ? 'The screen looks exactly the same as before, so that probably did nothing.' : '';
    if (this.stuck === 1) return what && `${what} If you expected a change, do not repeat it; use another route.`;
    const nudge =
      this.stuck === 2
        ? 'Two tries in a row have not worked. Look for what is in the way (a pop-up, a sign-in or profile screen, a banner, a page still loading, the wrong window in front) and deal with that first, or switch method: press by name, the keyboard, a direct web address, the menu or search box, zoom in to aim.'
        : `${this.stuck} tries in a row have not worked. Unless the goal is already reached, drop this approach completely. Write a new plan with a different route to the same goal, such as another app, site or address, closing the window and starting that part again, or searching the web for how it is done.`;
    return `${what} ${nudge}`.trim();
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
    const advice = this.takeStock(shot);
    if (advice) {
      this.lastReport = `${this.lastReport || ''} ${advice}`.trim();
      if (texts.length) this.sideNotes.push(advice);
    }
    const { effort: usual, tier } = this.settings.pace();
    // Quick by default; when the quick way fails, it is worth thinking first.
    const effort = this.stuck >= 3 ? 'medium' : this.stuck >= 2 ? 'low' : usual;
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
    this.lastActs = batch.acts;
    this.failed = batch.failed || false;
    if (this.steps) this.steps.shown = true;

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
    if (batch.touched && !batch.settled) await this.settle({ quiet: 110, max: batch.opened ? 3500 : 1100, expectChange: batch.opened }, signal);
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
      cmd.points?.forEach((p) => inside(p.x, p.y));
      const later = cmd.op === 'press' || (cmd.op === 'key' && this.settings.get('approval') !== 'always'); // these check at the last moment
      if (!later) await this.guard(cmd, at, signal);
      if (cmd.op !== 'move') {
        batch.touched = true;
        batch.settled = false;
        if (!leavesNoTrace(cmd)) batch.acts.push(cmd.op);
        this.tried++;
      }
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
      case 'press': {
        const hit = await this.findNamed(cmd.names, signal);
        await this.guard({ op: 'click', x: hit.x, y: hit.y, mods: [], label: hit.name || hit.wanted }, (x, y) => ({ x, y }), signal);
        await input.click(hit.x, hit.y, { signal });
        this.granted = false;
        await sleep(45);
        break;
      }
      case 'stroke':
        await input.stroke(cmd.points.map((p) => at(p.x, p.y)), signal);
        break;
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
        await this.open(cmd.target, null, signal);
        batch.opened = true;
        batch.settled = true; // the wait below is enough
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
      case 'plan':
        this.steps = { list: cmd.steps, at: 1 };
        this.emit('plan', { steps: cmd.steps, at: 1 });
        break;
      case 'step':
        if (!this.steps) break;
        this.steps.at = Math.max(1, Math.min(this.steps.list.length, cmd.index));
        this.emit('plan', { steps: this.steps.list, at: this.steps.at });
        break;
      case 'style':
        this.emit('style', { which: cmd.which, color: cmd.color, size: cmd.size, scale: cmd.scale });
        break;
      case 'circle':
      case 'box':
      case 'arrow':
      case 'line':
      case 'pen':
      case 'highlight':
      case 'bubble':
      case 'text':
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
          this.refused = true;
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
        // Giving up is only allowed once other routes have been tried too.
        if (cmd.op !== 'ignore' && this.tried && !this.refused && !(cmd.op === 'ask' && /\?\s*$/.test(cmd.text)) && this.pushes < 2 && GIVING_UP.test(cmd.text.replace(/’/g, "'")) && !NEEDS_USER.test(cmd.text)) {
          this.pushes++;
          this.stuck = Math.max(this.stuck, 2);
          throw Object.assign(new Error(`Not said to the user yet: "${short(cmd.text, 120)}". Do not give up so soon. Think about what is in the way and try a clearly different route to the same goal. If the goal is in fact reached, say so with done.`), { pushedBack: true });
        }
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
    if (!yes) this.refused = true;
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

  async open(target, app = null, signal = null) {
    // "youtube.com in chrome" names the browser as well.
    const [, page, browser] = /^(\S+) (?:in|with|using) (.+)$/i.exec(target) || [null, target, null];
    const url = toUrl(page);
    if (url) {
      const by = await this.browsers?.launch(browser, url).catch(() => null);
      if (by) return this.raise(by, signal);
      if (browser) throw new Error(`${browser} is not a browser on this PC; leave it out to use the usual one`);
      return this.openUrl(url);
    }
    app = app || this.apps.find(target);
    if (!app) throw new Error(`no installed app is called "${target}"; try its website, or the Start menu (key win, then type its name)`);
    // Browsers start straight on a page instead of "Who's using Chrome?".
    const by = keyFor(app.name) && (await this.browsers?.launch(app.name).catch(() => null));
    if (by) return this.raise(by, signal);
    await this.apps.launch(app);
  }

  /** Windows may open a browser behind what is in front. Wait for its window and bring it forward. */
  async raise({ exe }, signal) {
    const { halts } = this;
    for (let i = 0; i < 40 && !signal?.aborted && halts === this.halts; i++) {
      const list = this.input.listWindows();
      if (list.find((w) => w.front)?.exe === exe) return;
      const w = i >= 4 && list.find((x) => x.exe === exe); // give it a moment to come up by itself
      if (w) this.input.focusWindow(w.id);
      await sleep(75);
    }
  }

  /** A button or link in the front window, by the words on it. Waits a moment for it to appear. */
  async findNamed(names, signal, { tries = PRESS_TRIES, exact = false } = {}) {
    for (let i = 0; i < tries; i++) {
      const hit = await this.uia.find(this.input.foreground(), names, { exact });
      if (signal?.aborted) throw new Aborted();
      if (hit?.many) throw new Error(`${hit.many} different things are called "${hit.wanted}"; click the right one by its position`);
      if (hit) return hit;
      if (i < tries - 1) await sleep(180);
    }
    throw new Error(`nothing called ${names.map((n) => `"${n}"`).join(' or ')} was found by name; click it by its position instead`);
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

module.exports = { Agent, Batch, describe, difference, GIVING_UP, NEEDS_USER, MODEL, ApiError };
