'use strict';
// Typing that is started or changed without a job of the agent: from the panel, or by "type the rest". It
// goes to the window that they choose, waits as long as it has to when it is held up, and lets a job that
// needs the keyboard go first. What a rewording costs is counted like all else that goes to the model.
const { trouble } = require('../talk/troubles');

const NOT_HERE = { terminal: 'a terminal', excel: 'a spreadsheet', excelweb: 'a spreadsheet', gsheets: 'a spreadsheet', localc: 'a spreadsheet', vscode: 'a code editor, which adds to what is typed', visualstudio: 'a code editor, which adds to what is typed', jetbrains: 'a code editor, which adds to what is typed' };
// A button, a tick box, a round one, a link, a list and what is in it, a menu, tabs, a tree, a tool bar: letters do something else there.
const NO_TEXT = new Set([50000, 50002, 50005, 50007, 50008, 50009, 50010, 50011, 50013, 50018, 50019, 50021, 50023, 50024]);
const FRONT_MS = 1500, SETTLES_MS = 180, CLICK_MS = 120e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const count = (text) => text.split(/\s+/).filter(Boolean).length;
const words = (n) => `${n.toLocaleString('en')} ${n === 1 ? 'word' : 'words'}`;

/** What came of it, in words for them. */
function told({ sure, wrong, plain, ms, astray, bitten }, minutes) {
  const took = `It took ${minutes(ms)}.`, dressed = (plain ? ' I could not add the headings and bold words at the end.' : '') + (astray ? ` The cursor had jumped, so “${astray.trim().slice(0, 40)}” may stand somewhere else as well.` : '') + (bitten ? ` It jumped just as I took a letter back, so please look right after “${bitten}”: one of your letters may be missing there.` : '');
  if (sure) return { answer: `All of it is typed, and I compared it: it reads as it should.${dressed}`, took };
  if (wrong?.length) {
    const some = wrong.slice(0, 3).map((d) => (d.want && d.have ? `“${d.have}” should be “${d.want}”` : d.want ? `“${d.want}” is missing` : `“${d.have}” is too much`)).join('; ');
    return { answer: `It is typed, but ${wrong.length === 1 ? 'one place differs' : `${wrong.length} places differ`}: ${some}.${dressed}`, took };
  }
  if (sure === false) return { answer: `It is typed, but what I read there is not quite what I typed. Have a look over it.${dressed}`, took };
  return { answer: `It is typed. I can’t read text in that program, so have a quick look over it.${dressed}`, took };
}

class Typist {
  /** @param deps { pen, talk, agent, input, uia, writer: () => what rewords, minutes, say: (words) => tells them, times } */
  constructor(deps) {
    Object.assign(this, { times: {} }, deps);
    this.mine = null; // the job that was started from here
    this.asks = null; // the rewording that is on its way
    this.waiting = null; // until they click where it should go
    const { talk, agent } = this;
    talk.on?.('stopped', () => this.stop());
    // Two pairs of hands on one keyboard would garble both.
    agent.on?.('begin', () => this.mine && this.aside());
    talk.on?.('state', ({ state }) => state === 'off' && this.mine && setTimeout(() => this.mine && this.input.startWatching?.(), 0));
  }

  get busy() {
    return !!this.mine;
  }
  stop() {
    this.asks?.abort();
    this.waiting?.();
    this.mine?.abort();
  }

  async aside() {
    const go = this.pen.hold('Waiting until the other job is done');
    while (this.agent.running && this.mine) await sleep(200);
    go();
  }

  /** What would keep him from typing now, in words for them, or '' */
  hindered() {
    const { pen, agent } = this;
    if (pen.now || pen.begins || this.mine) return 'I’m still typing the other text. Stop that first.';
    if (agent.running || agent.approval) return 'I’m busy with something else. Try again when that is done.';
    return '';
  }

  /** Brings a window to the front and looks whether its cursor stands in a text. @returns what is wrong with it, or '' */
  async ready(window, signal) {
    const { input, agent, uia } = this, same = () => String(input.foreground()) === String(window);
    if (window && !same()) {
      input.focusWindow(window);
      for (const end = Date.now() + (this.times.front || FRONT_MS); !same() && Date.now() < end; ) await sleep(30);
      if (!same()) return 'I couldn’t get to that window.';
      await sleep(this.times.settles ?? SETTLES_MS);
    }
    if (signal.aborted) return '';
    const no = NOT_HERE[agent.appInFront()];
    if (no) return `That is ${no}, so live typing would make a mess there.`;
    const box = await Promise.resolve(uia?.focused?.()).catch(() => null);
    return box && NO_TEXT.has(box.type) ? 'Click into the text first, where it should go.' : '';
  }

  /**
   * Types a text, or the rest of the last one.
   * @param o { window, style: numbers of ./styles.js, rest, onDone: hears what came of it }
   * @returns { answer } once it is over, or { refused } right away when it can't begin
   */
  async start(text, { window = 0, style, rest = false } = {}) {
    const no = this.hindered();
    if (no) return { refused: no };
    if (!rest && !text?.trim()) return { refused: 'There is no text yet.' };
    if (rest && !this.pen.left) return { refused: 'Nothing is left to type.' };
    const { pen, talk, input, minutes } = this, mine = (this.mine = new AbortController()), { signal } = mine;
    const watched = !talk.active;
    talk.busy = (talk.busy || 0) + 1; // so that "stop" is heard at once
    if (watched) input.startWatching?.();
    const label = (s) => talk.setState?.('acting', s);
    pen.on('state', label);
    try {
      const wrong = await this.ready(window, signal);
      if (wrong) return { refused: wrong };
      return told(await pen.write(rest ? '' : text, { signal, rest, style, patient: true }), minutes);
    } catch (e) {
      const left = pen.left ? `${words(pen.left.words)} ${pen.left.words === 1 ? 'is' : 'are'} left. Say “type the rest” to go on.` : '';
      if (signal.aborted) return { answer: left ? `Stopped. ${left}` : 'Stopped.', stopped: true };
      if (e.message === 'user') return { answer: left ? `I stopped, as you were writing there. ${left}` : 'I stopped, as you were writing there.', stopped: true };
      const odd = e instanceof TypeError || e instanceof ReferenceError || !e.message; // of no use to them
      if (odd) console.error('Live typing:', e);
      const why = odd ? 'Something went wrong while I was typing' : e.message[0].toUpperCase() + e.message.slice(1);
      return { answer: `${why.replace(/[.!]?$/, '.')}${left ? ` ${left}` : ''}`, failed: true };
    } finally {
      pen.off('state', label);
      this.mine = null;
      talk.busy--;
      if (watched && !talk.active) input.stopWatching?.();
      if (!this.agent.running && ['thinking', 'acting'].includes(talk.state)) talk.setState?.('ready');
    }
  }

  /** The next window that they click into. @returns its id, or 0 when they thought better of it */
  clicked() {
    this.waiting?.();
    const { input, pen } = this, watched = !this.talk.active;
    if (watched) input.startWatching?.();
    return new Promise((resolve) => {
      let timer = null;
      const done = (id = 0) => {
        clearTimeout(timer);
        input.off('user', on);
        if (this.waiting === done) this.waiting = null;
        if (watched && !this.talk.active && !this.mine) input.stopWatching?.();
        resolve(id);
      };
      const on = async (p) => {
        if (!p?.pressed || !input.raw?.buttonDown?.() || pen.onBob(p)) return;
        input.off('user', on);
        while (input.raw.buttonDown()) await sleep(25);
        await sleep(this.times.settles ?? SETTLES_MS * 2);
        done(input.foreground());
      };
      this.waiting = done;
      timer = setTimeout(done, this.times.click || CLICK_MS);
      input.on('user', on);
    });
  }

  /**
   * The rest in other words. Only what comes after the sentence he is in, so that he can type on meanwhile.
   * @returns { answer, usd }
   */
  async reword(wish) {
    const { pen, talk } = this, writer = this.writer(), ahead = pen.now ? pen.ahead() : null;
    const rest = ahead ? ahead.text : pen.left?.rest || '';
    if (!rest.trim()) return ahead?.free(), { answer: pen.now ? 'I’m in the last sentence already.' : 'Nothing is left to change.' };
    if (!writer) return ahead?.free(), { answer: 'I can’t reword text just now.' };
    this.asks?.abort();
    const mine = (this.asks = new AbortController());
    const session = this.agent.thrift?.session;
    let usd = 0;
    this.pen.emit('moment');
    try {
      const signal = talk.stopped ? AbortSignal.any([talk.stopped.signal, mine.signal]) : mine.signal;
      const out = await writer.change(rest, wish, { rich: true, signal, onCost: (n, kind) => ((usd += n), talk.addCost?.(n, true, talk.by || null, kind, session)) });
      if (signal.aborted) return { answer: '', usd };
      if (!out?.trim()) return { answer: 'I couldn’t change it like that. The text is as it was.', usd };
      if (!(ahead ? ahead.set(out) : pen.rewrite(out))) return { answer: 'By then it was typed already.', usd };
      const [was, is] = [count(rest), count(out)];
      return { answer: is < was * 0.9 ? `The rest is shorter now: ${words(is)} instead of ${was.toLocaleString('en')}.` : is > was * 1.12 ? `The rest is longer now: ${words(is)} instead of ${was.toLocaleString('en')}.` : 'The rest is changed.', usd };
    } catch (e) {
      if (mine.signal.aborted || e.code === 'aborted') return { answer: '', usd };
      return { answer: `The text is as it was. ${trouble(e)}`, usd, failed: true };
    } finally {
      ahead?.free();
      if (this.asks === mine) this.asks = null;
      this.pen.emit('moment');
    }
  }
}

module.exports = { Typist, told, NOT_HERE };
