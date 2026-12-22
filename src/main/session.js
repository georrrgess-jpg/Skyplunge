'use strict';
// One "press the button and talk" session: speech in, decisions about who
// handles it (this machine or the model), and state out to the interface.
const EventEmitter = require('events');
const { matchLocal, matchEarlyOpen, isStop, clean } = require('./local');
const { classifyAnswer } = require('./risk');
const { Transcriber, LISTEN_PER_MINUTE } = require('./openai');

class Session extends EventEmitter {
  constructor({ agent, socket, screen, input, apps, settings, saveScreenshot }) {
    super();
    Object.assign(this, { agent, socket, screen, input, apps, settings, saveScreenshot });
    this.active = false;
    this.muted = false;
    this.cost = 0;
    this.early = null;
    this.spokenAt = []; // for each utterance sent off, the question it could be answering
    this.stt = new Transcriber(() => settings.key());
    this.stt.on('partial', (t) => this.onPartial(t));
    this.stt.on('final', (t) => this.onFinal(t));
    this.stt.on('lost', () => {
      this.spokenAt = [];
      this.emit('transcript', { text: '', final: true });
    });
    this.stt.on('error', (e) => this.fail(e));
    this.stt.on('seconds', (s) => this.addCost((s / 60) * LISTEN_PER_MINUTE, true));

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
  }

  addCost(usd, listening) {
    this.cost += usd;
    if (listening) this.agent.spent += usd;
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
    this.agent.resetSession();
    this.input.speed = this.settings.get('mouse');
    this.input.startWatching();
    this.screen.followCursor();
    this.emit('cost', 0);
    this.setState('ready');
    // Warm everything up so the first request is as quick as the tenth.
    const warm = [this.socket.ready(), this.screen.ensure()];
    if (voice) warm.push(this.listen());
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
    this.agent.halt();
    this.active = false;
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
    const wasBusy = this.agent.running;
    this.agent.halt();
    this.emit('clear');
    if (wasBusy) this.emit('caption', { kind: 'done', text: 'Stopped.' });
    this.setState('ready');
  }

  // --- microphone ---------------------------------------------------------
  audio(pcm) {
    if (this.active && !this.muted) this.stt.audio(pcm);
  }

  speechStart() {
    if (!this.active) return;
    this.speaking = true;
    this.heardDuring = this.agent.approval; // which question, if any, this speech can answer
    this.early = null;
    this.halfStopped = false;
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
      this.spokenAt.push(this.heardDuring);
      this.stt.commit();
    }
    else this.stt.discard();
  }

  onPartial(text) {
    if (!this.active) return;
    this.emit('transcript', { text, final: false });
    // "Stop" must not wait for the end of the sentence.
    if (!this.halfStopped && this.agent.running && isStop(text)) {
      this.halfStopped = true;
      this.stopEverything();
      return;
    }
    // Act while listening: "open Chrome and..." opens Chrome mid-sentence.
    if (!this.early && !this.agent.running) {
      const hit = matchEarlyOpen(text, (n) => this.apps.find(n, 80));
      if (hit) {
        this.early = hit;
        this.setState('acting', `Opening ${hit.app.name}`);
        this.apps
          .launch(hit.app)
          .then(() => this.agent.note(`${hit.app.name} was already opened while the user was still speaking. Do not open it again; it may still be loading`))
          .catch(() => {});
      }
    }
  }

  onFinal(text) {
    const during = this.spokenAt.shift();
    if (!this.active) return;
    const stopped = this.halfStopped;
    this.halfStopped = false;
    this.emit('transcript', { text, final: true });
    if (!text || !clean(text)) return;
    if (stopped && isStop(text)) return;
    this.submit(text, { spoken: true, during });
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
    const early = this.early;
    this.early = null;
    const local = early ? null : matchLocal(text, (n) => this.apps.find(n, 80));
    if (local?.kind === 'stop') return this.stopEverything();
    if (!this.agent.running) {
      this.screen.followCursor();
      this.emit('caption', { kind: 'clear' });
      if (local) {
        try {
          return await this.runLocal(local);
        } catch (e) {
          this.agent.note(`A shortcut for this failed: ${e.message}`); // fall through to the model
        }
      }
    }
    this.agent.send(text);
  }

  async runLocal(cmd) {
    const front = this.input.foregroundTitle();
    const onDesktop = !front || front === 'Program Manager';
    // Alt+F4 on the bare desktop opens the shutdown dialog.
    if (onDesktop && (cmd.kind === 'window' || cmd.combo === 'alt+f4')) throw new Error('no window is in front');
    this.setState('acting', cmd.note);
    if (cmd.kind === 'window') this.input.showForeground(cmd.how);
    else if (cmd.kind === 'key') {
      const keys = cmd.combo.split('+');
      for (let i = 0; i < (cmd.repeat || 1); i++) await this.input.combo(keys);
    } else if (cmd.kind === 'scroll') await this.input.scroll(null, null, cmd.amount, false);
    else if (cmd.kind === 'open') {
      if (cmd.app) await this.apps.launch(cmd.app);
      else await this.agent.open(cmd.target);
    } else if (cmd.kind === 'clear') this.emit('clear');
    else if (cmd.kind === 'screenshot') await this.saveScreenshot();
    this.agent.note(`Bob already did this instantly: ${cmd.note}`);
    this.agent.remember('bob', cmd.note);
    this.emit('caption', { kind: 'done', text: cmd.note });
    this.setState('ready');
  }

  fail(e) {
    if (!this.active) return;
    this.emit('caption', { kind: 'error', text: e.message, code: e.code });
    this.setState('error');
  }
}

module.exports = { Session };
