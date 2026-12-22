'use strict';
// One "press the button and talk" session: speech in, decisions about who
// handles it (this machine or the model), and state out to the interface.
const EventEmitter = require('events');
const { plan, planEarly, isStop, isUnfinished, clean } = require('./local');
const { findWindow, isBrowser } = require('./apps');
const { classifyAnswer } = require('./risk');
const { Transcriber, LISTEN_PER_MINUTE } = require('./openai');

const HOLD_MS = 1500; // how long half a sentence waits for its other half
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Session extends EventEmitter {
  constructor({ agent, socket, screen, input, apps, uia, settings, saveScreenshot, voice }) {
    super();
    Object.assign(this, { agent, socket, screen, input, apps, uia, settings, saveScreenshot, voice });
    this.active = false;
    this.muted = false;
    this.cost = 0;
    this.epoch = 0; // bumped by every stop, so queued shortcuts give up
    this.chain = Promise.resolve();
    this.resetSpeech();
    this.stt = new Transcriber(() => settings.key());
    this.stt.on('partial', (t) => this.onPartial(t));
    this.stt.on('final', (t) => this.onFinal(t));
    this.stt.on('revised', (t) => this.onRevised(t));
    this.stt.on('lost', () => {
      this.resetSpeech();
      this.emit('transcript', { text: '', final: true });
    });
    this.stt.on('error', (e) => this.fail(e));
    this.stt.on('seconds', (s) => this.addCost((s / 60) * LISTEN_PER_MINUTE, true));

    this.stt.isKnown = (t) => !this.agent.running && !this.held && plan(t, this.env).complete;

    agent.on('cost', (usd) => this.addCost(usd));
    agent.on('state', (state, detail) => this.setState(state, detail));
    agent.on('caption', (c) => this.emit('caption', c));
    agent.on('approval', (a) => this.emit('approval', a));
    agent.on('approval-end', () => this.emit('approval', null));
    agent.on('draw', (d) => this.emit('draw', d));
    agent.on('clear', () => this.emit('clear'));
    agent.on('error', (e) => this.fail(e));
    agent.on('finished', () => this.active && this.setState('ready'));
    input.on('panic', () => this.stopEverything());

    this.env = {
      findApp: (n) => this.apps.find(n, 80),
      findWindow: (n, exact) => findWindow(this.input.listWindows(), n, exact),
    };
  }

  resetSpeech() {
    this.spoken = []; // for each utterance sent off: what it could be answering, and if Bob was talking
    this.early = []; // steps already started while the user was still speaking
    this.held = null;
    clearTimeout(this.holdTimer);
  }

  addCost(usd, onlyHere) {
    this.cost += usd;
    if (onlyHere) this.agent.spent += usd;
    this.emit('cost', this.cost);
  }

  setState(state, detail = '') {
    if (!this.active) return;
    this.state = state;
    this.emit('state', { state, detail });
  }

  async start({ voice = true } = {}) {
    if (this.active) return;
    this.active = true;
    this.cost = 0;
    this.resetSpeech();
    this.agent.resetSession();
    this.input.speed = this.settings.get('mouse');
    this.input.startWatching();
    this.screen.followCursor();
    this.emit('cost', 0);
    this.setState('ready');
    // Warm everything up so the first request is as quick as the tenth.
    const warm = [this.socket.ready(), this.screen.ensure()];
    if (voice) warm.push(this.listen());
    this.voice?.warm(this.apps);
    const failed = (await Promise.allSettled(warm)).find((r) => r.status === 'rejected');
    if (failed && this.active) this.fail(failed.reason);
  }

  async listen() {
    this.stt.configure({ context: 'A person giving short spoken commands to Bob, an assistant that controls their Windows computer.', keywords: ['Bob', ...this.apps.list.map((a) => a.name).filter((n) => n.length < 28)] });
    await this.stt.start();
  }

  async setVoice(on) {
    if (!this.active) return;
    if (on) await this.listen().catch((e) => this.fail(e));
    else this.stt.stop();
  }

  end() {
    if (!this.active) return;
    this.epoch++;
    this.agent.halt();
    this.active = false;
    this.resetSpeech();
    this.voice?.rest();
    this.stt.stop();
    this.input.stopWatching();
    this.screen.release();
    this.emit('approval', null);
    this.emit('clear');
    this.emit('state', { state: 'off', detail: '' });
  }

  /** Double Escape, the Stop button, or saying "stop". */
  stopEverything() {
    if (!this.active) return;
    const wasBusy = this.agent.running || this.busy > 0;
    this.epoch++;
    this.early = [];
    this.voice?.stop();
    this.agent.halt();
    this.emit('clear');
    if (wasBusy) this.emit('caption', { kind: 'done', text: 'Stopped.', voice: '' });
    this.setState('ready');
  }

  // --- microphone ---------------------------------------------------------
  audio(pcm) {
    if (this.active && !this.muted) this.stt.audio(pcm);
  }

  speechStart() {
    if (!this.active) return;
    this.speaking = true;
    this.heard = { approval: this.agent.approval, overBob: !!this.voice?.talking() };
    this.halfStopped = false;
    clearTimeout(this.holdTimer);
    this.voice?.stop(); // never talk over the user
    if (!this.agent.running) {
      this.screen.followCursor();
      this.screen.ensure().catch(() => {});
      this.socket.ready().catch(() => {});
    }
    this.stt.start().catch(() => {}); // no-op unless the connection was lost
    this.emit('hearing', true);
  }

  speechEnd(valid) {
    if (!this.active) return;
    this.speaking = false;
    this.emit('hearing', false);
    if (valid) {
      this.spoken.push(this.heard);
      this.stt.commit();
    } else {
      this.stt.discard();
      if (this.held) this.waitForMore(this.held);
    }
  }

  onPartial(text) {
    if (!this.active) return;
    this.emit('transcript', { text: this.held ? `${this.held.text} ${text}` : text, final: false });
    const heard = this.spoken[0] || this.heard;
    if (heard?.overBob && this.voice?.isEcho(text)) return;
    // "Stop" must not wait for the end of the sentence.
    if (!this.halfStopped && (this.agent.running || this.busy > 0) && isStop(text)) {
      this.halfStopped = true;
      this.stopEverything();
      return;
    }
    // Act while listening: "open Chrome and..." opens Chrome mid-sentence.
    if (this.agent.running || this.held || (this.speaking && this.spoken.length)) return;
    const fresh = planEarly(text, this.env).slice(this.early.length);
    for (const step of fresh) {
      this.early.push(step);
      step.done = this.run([step], { early: true }).then((r) => !r.error);
    }
  }

  onFinal(text) {
    const heard = this.spoken.shift() || {};
    if (!this.active) return;
    const stopped = this.halfStopped;
    this.halfStopped = false;
    if (heard.overBob && this.voice?.isEcho(text)) text = ''; // he heard himself
    if (this.held) {
      if (text) text = `${this.held.text.replace(/[\s,.…]+$/, '')} ${text}`;
      else return this.waitForMore(this.held);
      this.held = null;
    }
    this.emit('transcript', { text, final: true });
    if (!text || !clean(text)) return;
    if (stopped && isStop(text)) return;
    // "Open the..." and a breath: wait for the rest instead of guessing.
    if (!this.agent.approval && !this.early.length && isUnfinished(text)) return this.waitForMore({ text, during: heard.approval });
    this.submit(text, { spoken: true, during: heard.approval });
  }

  waitForMore(held) {
    this.held = held;
    clearTimeout(this.holdTimer);
    if (this.speaking || this.spoken.length) return; // the rest is on its way
    this.holdTimer = setTimeout(() => {
      this.held = null;
      this.submit(held.text, { spoken: true, during: held.during });
    }, HOLD_MS);
  }

  /** The finished transcript differs from what Bob already acted on. Rare. */
  onRevised(text) {
    if (!this.active || !text || this.agent.approval) return;
    this.agent.note('The previous request was misheard. What follows is what they really said; undo anything that no longer fits');
    this.agent.send(text);
  }

  // --- requests -----------------------------------------------------------
  async submit(text, { spoken = false, during = null } = {}) {
    if (!this.active) await this.start({ voice: false });
    if (this.agent.approval) {
      const a = classifyAnswer(text);
      // A "yeah" that began before the question appeared was meant for something else.
      if (spoken && a === 'yes' && during !== this.agent.approval) return;
      if (a === 'yes') return this.agent.answer(true);
      if (a === 'no') return this.agent.answer(false);
      return this.agent.send(text);
    }
    if (isStop(text)) return this.stopEverything();
    const early = this.early;
    this.early = [];
    if (this.agent.running) return this.agent.send(text);

    this.screen.followCursor();
    if (!early.length) this.emit('caption', { kind: 'clear' });
    const { steps, complete } = plan(text, this.env);
    // Leave out what was already started mid-sentence.
    const begun = early.map((s) => s.id);
    const todo = steps.filter((s) => {
      const i = begun.indexOf(s.id);
      if (i >= 0) begun.splice(i, 1);
      return i < 0;
    });
    const epoch = this.epoch;
    const ran = todo.length ? await this.run(todo, { more: !complete }) : { done: [] };
    const started = early.length ? await Promise.all(early.map((s) => s.done)) : [];
    if (epoch !== this.epoch || !this.active) return;

    const done = [...early.filter((_, i) => started[i]), ...ran.done];
    const failed = ran.error || (started.includes(false) && 'one of the first steps did not work');
    if (complete && !failed) {
      this.agent.note(`Bob already did this instantly: ${done.map((s) => s.note).join('; ')}`);
      this.agent.remember('user', text);
      this.agent.remember('bob', done.map((s) => s.note).join('; '));
      this.emit('caption', { kind: 'done', text: done.at(-1)?.answer || phrase(done.map((s) => s.note)), voice: done.at(-1)?.answer || '' });
      return this.setState('ready');
    }
    if (done.length) this.agent.note(`Bob has already done the first part of this request: ${done.map((s) => s.note).join('; ')}. Do not repeat it, carry on from there; a new window may still be loading${done.some((s) => s.kind === 'screenshot') ? '. The screenshot is on the clipboard, ready to paste with ctrl+v' : ''}`);
    if (ran.error) this.agent.note(`A shortcut for the next part did not work: ${ran.error}. Do it the normal way`);
    this.agent.send(text);
  }

  /** Runs shortcuts one after another. Stops at the first that fails. */
  run(steps, { early = false, more = false } = {}) {
    const epoch = this.epoch;
    this.busy = (this.busy || 0) + 1;
    const job = this.chain.then(async () => {
      const done = [];
      try {
        // One short line for the whole chain, said as the work begins.
        const spoken = steps.filter((s) => s.doing);
        if (spoken.length && epoch === this.epoch && this.active) {
          const line = `${phrase(spoken.map((s) => s.doing))}.`;
          this.emit('caption', { kind: 'say', text: line, stock: spoken.every((s) => s.app || ['screenshot', 'paste'].includes(s.kind)) });
        }
        for (const [i, step] of steps.entries()) {
          if (epoch !== this.epoch || !this.active) return { done, error: 'stopped' };
          this.setState('acting', step.doing || step.note || 'On it');
          await this.perform(step);
          done.push(step);
          const next = steps[i + 1];
          // A window that just opened has to arrive before the next step can use it.
          if (next && next.kind !== 'open' && ['open', 'focus'].includes(step.kind)) await this.screen.settle({ quiet: 150, max: 3000, expectChange: step.kind === 'open' });
        }
        return { done };
      } catch (e) {
        return { done, error: e.message };
      } finally {
        this.busy--;
        if (early && this.active && !this.agent.running && !more) this.setState('ready');
      }
    });
    this.chain = job.catch(() => {});
    return job;
  }

  /** The browser a tab command is about, brought to the front if it isn't already. */
  async browser(named) {
    const list = this.input.listWindows();
    const front = list.find((w) => w.front);
    const wanted = named && named !== 'browser' ? findWindow(list, named, true) : null;
    if (named && named !== 'browser' && !wanted) throw new Error(`${named} is not open`);
    // "This tab" belongs to whatever is in front, unless that is just the desktop.
    const w = wanted || (front && (!named || isBrowser(front)) ? front : list.find(isBrowser));
    if (!w) throw new Error('no browser is open');
    if (!w.front) {
      this.input.focusWindow(w.id);
      await sleep(110);
    }
    return w;
  }

  async perform(step) {
    const { input } = this;
    const press = (combo) => input.combo(combo.split('+'));
    if (step.kind === 'key') {
      if (step.tab) await this.browser(step.browser);
      // Alt+F4 on the bare desktop opens the shutdown dialog.
      else if (step.combo === 'alt+f4' && /^(Program Manager)?$/.test(input.foregroundTitle())) throw new Error('no window is in front');
      for (let i = 0; i < (step.repeat || 1); i++) await press(step.combo);
    } else if (step.kind === 'tab') {
      const w = await this.browser();
      if (!isBrowser(w)) throw new Error('the window in front is not a browser');
      const tab = pickTab((await this.uia?.tabs(w.id, input.windowInfo(w.id))) || [], step.name);
      // A middle click closes a tab without having to switch to it first.
      await input.click(tab.x, tab.y, { button: step.act === 'close' ? 'middle' : 'left' });
    } else if (step.kind === 'paste') {
      if (step.into) {
        input.focusWindow(step.into);
        await sleep(140);
      }
      const editable = await this.uia?.focusedIsEditable();
      if (editable === false || (step.needsField && editable !== true)) throw new Error('no text box is selected yet, so click the right one and press ctrl+v');
      await press('ctrl+v');
    } else if (step.kind === 'window') {
      if (!step.window && /^(Program Manager)?$/.test(input.foregroundTitle())) throw new Error('no window is in front');
      input.showForeground(step.how, step.window);
    } else if (step.kind === 'focus') input.focusWindow(step.window);
    else if (step.kind === 'close') input.closeWindow(step.window);
    else if (step.kind === 'scroll') await input.scroll(null, null, step.amount, false);
    else if (step.kind === 'open') await (step.app ? this.apps.launch(step.app) : this.agent.open(step.target));
    else if (step.kind === 'clear') this.emit('clear');
    else if (step.kind === 'screenshot') await this.saveScreenshot();
    else if (step.kind === 'time') step.note = step.answer = `It’s ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    else if (step.kind === 'date') step.note = step.answer = `It’s ${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}.`;
  }

  fail(e) {
    if (!this.active) return;
    this.emit('caption', { kind: 'error', text: e.message, code: e.code });
    this.setState('error');
  }
}

/** The one tab that fits the name. Two that fit equally well are for the user or the model to settle. */
function pickTab(tabs, name) {
  if (!tabs.length) throw new Error('the browser tabs could not be read');
  const wanted = name.toLowerCase().split(/\s+/);
  const fits = tabs.filter((t) => {
    const title = t.name.toLowerCase();
    return wanted.every((w) => title.includes(w));
  });
  if (!fits.length) throw new Error(`no tab matches “${name}”`);
  if (fits.length > 1) throw new Error(`${fits.length} tabs match “${name}”; ask which one unless it is obvious`);
  return fits[0];
}

/** "Took a screenshot", "Pasted it" to "Took a screenshot and pasted it" */
function phrase(parts) {
  const text = parts.map((s, i) => (i ? s.charAt(0).toLowerCase() + s.slice(1) : s));
  return text.length < 3 ? text.join(' and ') : `${text.slice(0, -1).join(', ')} and ${text.at(-1)}`;
}

module.exports = { Session, pickTab, phrase };
