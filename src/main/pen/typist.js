'use strict';
// Typing that is started or changed without a job of the agent: from the panel, or by "type the rest". It
// goes to the window that they choose, waits as long as it has to when it is held up, and lets a job that
// needs the keyboard go first. Also a text that is rewritten where it stands. The new words come from ./reword.js.
const { unmarked } = require('../text/marks');
const manner = require('../manner');
const { Reworder, dialectOnly } = require('./reword');
const { Over } = require('./over');

const NOT_HERE = { terminal: 'a terminal', excel: 'a spreadsheet', excelweb: 'a spreadsheet', gsheets: 'a spreadsheet', localc: 'a spreadsheet', vscode: 'a code editor, which adds to what is typed', visualstudio: 'a code editor, which adds to what is typed', jetbrains: 'a code editor, which adds to what is typed' };
// A button, a tick box, a round one, a link, a list and what is in it, a menu, tabs, a tree, a tool bar: letters do something else there.
const NO_TEXT = new Set([50000, 50002, 50005, 50007, 50008, 50009, 50010, 50011, 50013, 50018, 50019, 50021, 50023, 50024]);
const FRONT_MS = 1500, SETTLES_MS = 180, CLICK_MS = 120e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const count = (text) => text.split(/\s+/).filter(Boolean).length;
const words = (n) => `${n.toLocaleString('en')} ${n === 1 ? 'word' : 'words'}`;

/** What came of it, in words for them. */
function told({ sure, wrong, plain, ms, astray, bitten, stops, broken }, minutes) {
  const took = `It took ${minutes(ms)}.`;
  if (stops) return { answer: 'I stopped there. Say “type the rest” to go on.', took };
  const dressed = (broken ? ' But the end of it is missing: my connection broke off before all of it was written.' : '') + (plain ? ' I could not add the headings and bold words at the end.' : '') + (astray ? ` The cursor had jumped, so “${astray.trim().slice(0, 40)}” may stand somewhere else as well.` : '') + (bitten ? ` It jumped just as I took a letter back, so please look right after “${bitten}”: one of your letters may be missing there.` : '');
  if (sure) return { answer: `All of it is typed, and I compared it: it reads as it should.${dressed}`, took };
  if (wrong?.length) {
    const some = wrong.slice(0, 3).map((d) => (d.want && d.have ? `“${d.have}” should be “${d.want}”` : d.want ? `“${d.want}” is missing` : `“${d.have}” is too much`)).join('; ');
    return { answer: `It is typed, but ${wrong.length === 1 ? 'one place differs' : `${wrong.length} places differ`}: ${some}.${dressed}`, took };
  }
  if (sure === false) return { answer: `It is typed, but what I read there is not quite what I typed. Have a look over it.${dressed}`, took };
  return { answer: `It is typed. I can’t read text in that program, so have a quick look over it.${dressed}`, took };
}

class Typist {
  /** @param deps { pen, talk, agent, input, uia, writer: () => what rewords, craft: () => the same with its checks, minutes, lane: () => the rewriter, say: (words) => tells them, times } */
  constructor(deps) {
    Object.assign(this, { times: {} }, deps);
    this.mine = null; // the job that was started from here
    this.waiting = null; // until they click where it should go
    const { talk, agent, pen, input, uia } = this;
    this.reworder = new Reworder({ pen, talk, agent, craft: () => this.craft?.() || null, writer: () => this.writer?.() || null, over: (was, is, did) => this.stood(was, is, did) });
    this.overs = new Over({ pen, input, uia: uia || {}, agent, copied: deps.picked, keep: (text, s) => this.keeps?.(text, s), drop: () => this.keeps?.(null), untouched: deps.untouched, times: this.times });
    pen.on('done', (did) => (this.reworder.did = { ...did, at: Date.now() }));
    talk.on?.('stopped', () => this.stop());
    // Two pairs of hands on one keyboard would garble both.
    agent.on?.('begin', () => this.mine && this.aside());
    talk.on?.('state', ({ state }) => state === 'off' && this.mine && setTimeout(() => this.mine && this.input.startWatching?.(), 0));
  }

  get busy() {
    return !!this.mine;
  }
  stop() {
    this.reworder.stop();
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
   * @param o { window, style: numbers of ./styles.js, rest, choice: how it is to read, see ../manner }
   * @returns { answer } once it is over, or { refused } right away when it can't begin
   */
  async start(text, { window = 0, style, rest = false, choice = null } = {}) {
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
      const wants = !rest && choice && Object.keys(choice).length ? choice : null;
      // The words of a dialect are put right before the first letter; all else goes on while he types.
      if (wants?.dialect) text = manner.swap(text, wants.dialect).text;
      const more = wants && !dialectOnly({ choice: wants });
      if (more) pen.once('begin', () => this.reworder.reword({ choice: wants }).then((r) => r.failed && this.say?.(r.answer)));
      return told(await pen.write(rest ? '' : text, { signal, rest, style, patient: true, ...(wants && { choice: wants }) }), minutes);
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

  /** What is still to come in other words, while he types on. @param w see Reworder.wishOf()  @returns { answer, usd } */
  reword(w) {
    return this.reworder.reword(w);
  }

  /** What he has typed just now, changed where it stands. @returns what came of it, or null when nothing was touched */
  async stood(was, is, did) {
    const s = { win: { id: did.window, title: did.title }, rich: did.rich, told: true, seen: was, since: Date.now() };
    const made = await this.over(s, { was, is, rich: did.rich }, { after: true });
    if (made?.now) {
      // What is done next, and the rewriter, go by what stands there now.
      const at = did.source.indexOf(was), lane = this.lane?.();
      if (at >= 0) did.source = did.source.slice(0, at) + made.now + did.source.slice(at + was.length);
      did.text = unmarked(did.source);
      if (made.did) lane?.adopt?.({ text: did.text, source: did.source, win: s.win, rich: did.rich, choice: did.choice });
    }
    this.say?.(made ? made.answer : 'I couldn’t be sure of the place, so what stands there is as it was.');
    return made;
  }

  /**
   * Rewrites a text where it stands, sentence by sentence, in front of their eyes. The new one is finished and checked already.
   * @param s where it stands, as ../text/selected.js has taken it  @param o { was, is, pairs, rich }
   * @returns null when nothing was touched, or { whole, did, of, stopped, now, answer, undo(signal) }
   */
  async over(s, o, { signal, after = false } = {}) {
    const { pen, talk, input, agent } = this, own = after && this.mine;
    if (pen.now || pen.begins || (this.mine && !own) || NOT_HERE[agent.appInFront()]) return null;
    const mine = own || (this.mine = new AbortController()), watched = !talk.active, both = signal ? AbortSignal.any([signal, mine.signal]) : mine.signal, label = (t) => talk.setState?.('acting', t);
    talk.busy = (talk.busy || 0) + 1;
    if (watched) input.startWatching?.();
    pen.on('state', label);
    try {
      return await this.overs.write(s, o, { signal: both });
    } finally {
      pen.off('state', label);
      if (!own) this.mine = null;
      talk.busy--;
      if (watched && !talk.active && !own) input.stopWatching?.();
      if (!agent.running && ['thinking', 'acting'].includes(talk.state)) talk.setState?.('ready');
    }
  }
}

module.exports = { Typist, told, NOT_HERE };
