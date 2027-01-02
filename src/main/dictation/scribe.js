'use strict';
// Writes down what they say, word for word, wherever their cursor is, until they say that it is enough. No
// model is asked. He looks where the keyboard is before every piece: never into a password box, never into
// his own bar, and while nothing can be written in, the words wait until a place is clicked.
const EventEmitter = require('events');
const { appOf } = require('../guides');
const { isBrowser } = require('../apps');
const { handOf } = require('../pen/layout');
const { isUnfinished } = require('../local');
const { heard, small, large } = require('./words');
const { between, closing, onward } = require('./between');

const AWAY_MS = 5 * 60e3; // for so long "where was I" belongs to the "hang on" before it
const STOP_MS = 2200; // the full stop of a sentence comes when they have been quiet for so long, or go on with a new one
const HANDS_MS = 350; // while they type themselves
const BREATH_MS = 380; // a shorter pause is none between two sentences
const LONG = 4; // words that make a sentence. A name or a title gets no full stop
const MOST_BACK = 600; // letters he takes back one by one
const KEPT = 40; // pieces
const LOOKS = 3; // times he asks again before he believes that the cursor is elsewhere
const GOES_ON = /^(?:and|or|but|so|then|to|of|in|on|at|for|from|with|without|by|into|about|because|that|which|who|than|also|until|while|as well|too)\b/i;
const PLAIN = /\b(?:search|name|e-?mail|address|phone|url|user|city|town|zip|post ?code|subject|title|to|cc|bcc|find)\b/i; // boxes that hold no sentences
const DOCS = new Set(['word', 'gdocs', 'notepad', 'notepadpp', 'onenote', 'notion', 'lowriter', 'outlook', 'gslides', 'powerpoint', 'excel', 'gsheets', 'excelweb', 'localc', 'vscode', 'terminal']); // Windows is told little of what goes on in some of these
const LISTS = new Set(['word', 'gdocs', 'notion', 'onenote', 'outlook', 'lowriter']); // these make a list of a line that begins with a dash, and go on with it by themselves
const STYLE = { bold: 'b', italic: 'i', underline: 'u' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Whether a text ends the way the other one does, give or take a word that was put right. */
const alike = (there, mine) => {
  const last = (t) => (t.toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}']+/gu) || []).slice(-5).reverse(), a = last(there), b = last(mine), n = Math.min(a.length, b.length);
  return !b.length || (n > 0 && a.slice(0, n).filter((w, i) => w === b[i] || (i === n - 1 && b[i].endsWith(w))).length * 2 >= n && n * 2 >= Math.min(5, b.length));
};
const letters = (t) => Array.from(new Intl.Segmenter().segment(t)).length;
const words = (t) => (t.match(/[\p{L}\p{N}'’@.-]+/gu) || []).length;

/** Where these words were written last, as words of their own: "it" is not in "wait", and "can" not in "can't". @returns the place, or -1 */
function placeOf(text, wanted) {
  const all = text.toLowerCase(), it = wanted.toLowerCase(), within = (i) => /[\p{L}\p{N}]{2}/u.test(all.slice(Math.max(0, i - 1), i + 1));
  for (let i = all.lastIndexOf(it); it && i >= 0; i = i ? all.lastIndexOf(it, i - 1) : -1) {
    const end = i + it.length;
    if (!within(i) && !within(end) && !/^['’](?!s\b)\p{L}/u.test(all.slice(end))) return i;
  }
  return -1;
}

/** Events: wrote(all), note(text) something to be shown */
class Scribe extends EventEmitter {
  /** @param deps { input, uia, agent, own: () => whether his own text box has the keyboard, onBob: (point) => whether that is a click on his bar, stopMs, handsMs } */
  constructor(deps) {
    super();
    Object.assign(this, { stopMs: STOP_MS, handsMs: HANDS_MS }, deps);
    this.on_ = false;
  }

  get active() {
    return this.on_;
  }

  begin() {
    Object.assign(this, { on_: true, pieces: [], tail: '', sureOf: 0, owes: false, caps: false, waiting: [], window: null, moved: false, left: null, total: 0, busy: Promise.resolve(), all: '' });
    this.user = (p) => {
      if (!p?.pressed || this.onBob?.(p)) return;
      this.touched = Date.now();
      this.moved = true; // the cursor may be anywhere now
      if (this.waiting.length) this.later(this.handsMs + 50);
    };
    this.input.on('user', this.user);
  }

  /** @returns { words } how much it was */
  async end() {
    if (!this.on_) return { words: 0 };
    clearTimeout(this.timer);
    await this.turn(() => this.stop());
    this.on_ = false;
    this.input.off('user', this.user);
    return { words: this.total, left: this.waiting.map((w) => w.text).join(' ') };
  }

  /** One after the other, whatever comes in meanwhile. */
  turn(work) {
    return (this.busy = this.busy.catch(() => {}).then(work));
  }

  /** Whether something can be written where the keyboard is. @returns '' or why not: 'own', 'password', 'nowhere' */
  async place() {
    const { input, uia, agent } = this;
    if (this.own?.()) return 'own';
    if (await uia.focusedIsPassword?.()) return 'password';
    const id = String(input.foreground() || '');
    if (!id || id === '0') return 'nowhere';
    if (id !== this.window) Object.assign(this, { window: id, moved: true });
    const w = agent.front(), can = await uia.focusedIsEditable?.();
    if (can || DOCS.has(appOf(w))) return '';
    // Many boxes on web pages call themselves something else. They have a cursor, though, and can be written in.
    const at = await uia.behind?.(1).catch(() => null);
    if (typeof at?.readonly === 'boolean') return at.readonly ? 'nowhere' : '';
    return can === false || (w && isBrowser(w)) ? 'nowhere' : '';
  }

  /** Until their own hands are still. */
  async still() {
    for (let i = 0; i < 100 && Date.now() - (this.touched || 0) < this.handsMs; i++) await sleep(40);
  }

  /** @param said a sentence as it was written down  @param breath how long it was quiet before it, in ms  @returns { aside } for what was said to Bob himself, { stop }, or { done } */
  take(said, breath = Infinity) {
    const last = closing(said);
    if (last) {
      const { done } = last.text ? this.take(last.text, breath) : {};
      return { then: last.then, done: done || Promise.resolve() };
    }
    const gone = this.left && Date.now() - this.left.at < AWAY_MS ? this.left : null, mid = between(said, !!gone);
    if (mid) return { done: this.turn(() => this.on_ && this.between(mid, gone)) };
    const h = { ...heard(said), runs: breath < BREATH_MS };
    if (h.aside || h.order === 'stop') return { aside: h.aside, stop: h.order === 'stop' };
    if (!h.order && !h.text) return { done: Promise.resolve() }; // "um"
    clearTimeout(this.timer);
    const work = async () => {
      if (!this.on_) return;
      await (h.order ? this.order(h) : this.write(h));
      if (h.order && this.owes) this.later(this.stopMs); // also after a word was put right
    };
    return { done: this.turn(work) };
  }

  /** They went off in the middle of it, or are back: what was said meanwhile to somebody else is taken out of the text again. */
  async between({ text, out, back }, gone) {
    clearTimeout(this.timer);
    if (back && gone) {
      const since = this.all.startsWith(gone.all) ? this.all.slice(gone.all.length) : '';
      if (since && !(await this.back(since))) return this.lost();
      if (since) {
        for (let left = since.length; left > 0 && this.pieces.length; ) {
          const p = this.pieces.at(-1), cut = Math.min(left, p.text.length);
          p.text = p.text.slice(0, p.text.length - cut);
          left -= cut;
          if (!p.text) this.pieces.pop();
        }
        this.total = Math.max(0, this.total - words(since));
        this.emit('note', 'I left out what you said in between.');
      }
      this.owes = gone.owes;
    }
    this.left = null;
    const h = heard(back ? onward(this.tail, text) : text, { whole: true });
    if (h.text) await this.write({ ...h, runs: !!back });
    if (out) this.left = { at: Date.now(), all: this.all, owes: this.owes };
  }

  /** What it takes to go on from what stands there: a space, a capital, the full stop that was left open. */
  joined({ text, ends, runs }) {
    const { tail } = this;
    let t = this.caps ? text.toUpperCase() : text;
    const goesOn = tail && (runs || GOES_ON.test(t) || isUnfinished(tail)), sign = /^[,.;:?!)…\]%]/.test(t);
    let stop = '';
    if (this.owes && !sign && !goesOn) stop = '.';
    this.owes = false;
    const before = tail + stop;
    if (!this.caps) t = !before || /(?:[.!?…]["”)]*\s*|\n(?:- )?)$/.test(before) ? large(t) : small(t);
    const space = before && !/[\s(\[“@#$\\/_-]$|["“]$/.test(before.replace(/(\S)"$/, '$1')) && !sign && !/^\s/.test(t) ? ' ' : '';
    this.owes = ends;
    return { stop, t: `${space}${t}` };
  }

  async write(h) {
    if (h.maybe && !this.moved && placeOf(this.tail, h.maybe.from) >= 0) {
      await this.change(h.maybe.from, h.maybe.to);
      return void (this.owes && this.later(this.stopMs));
    }
    const why = await this.where();
    if (why) return void this.waits(h, why);
    await this.whereabouts();
    const { stop, t } = this.joined(h);
    await this.put(stop, { glue: true });
    await this.put(t);
    this.total += words(h.text);
    if (this.owes) this.later(this.stopMs);
    this.emit('wrote', this.all);
  }

  async where() {
    await this.still();
    return this.place();
  }

  /** Is the cursor still behind what he wrote? If not, or if he has written nothing yet, what stands before it now? */
  async whereabouts() {
    const { uia, tail } = this;
    if (this.tail && (await this.unmoved())) return;
    this.fresh();
    // Tells whether a space or a capital is wanted. Where nobody knows, it is most likely the end of the same text.
    this.tail = (await uia.behind?.(3).catch(() => null))?.text ?? tail;
  }

  /** Whether the cursor still stands right behind what he wrote, for certain. */
  async unmoved(looks = LOOKS) {
    if (!this.tail) return !this.moved;
    if (this.moved && (await this.uia.before?.(this.tail.slice(-60)).catch(() => null)) === true) return !(this.moved = false);
    // A key that was only tapped is not always noticed, so the program is asked what stands before the cursor. It may
    // be a moment behind, and it may have put a word right by itself.
    for (let i = 0; !this.moved; i++) {
      const there = (await this.uia.behind?.(60)?.catch(() => null))?.text;
      if (typeof there !== 'string' || alike(there, this.tail)) break;
      if (i === looks) this.moved = true;
      else await sleep(120);
    }
    return !this.moved;
  }

  /** They have been somewhere else, so nothing is known of what stands before the cursor. */
  fresh() {
    Object.assign(this, { moved: false, pieces: [], tail: '', sureOf: 0, owes: false });
  }

  waits(h, why) {
    this.waiting.push(h);
    if (this.toldWhy === why) return;
    this.toldWhy = why;
    this.emit('note', why === 'password' ? 'That is a password box, and I never write in those. Click where the words should go.' : 'I have your words. Click where I should write them.');
  }

  later(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.turn(() => (this.waiting.length ? this.catchUp() : this.stop())).catch((e) => this.emit('note', e.message)), ms);
    this.timer.unref?.();
  }

  async catchUp() {
    if (await this.where()) return;
    this.toldWhy = '';
    for (const h of this.waiting.splice(0)) await this.write(h);
  }

  /** The full stop at last. */
  async stop() {
    if (!this.owes) return;
    this.owes = false;
    if (!(await this.unmoved(0))) return; // they have been quiet for a while, so nobody is behind any more
    const sentence = this.tail.split(/[.!?…]\s|\n/).at(-1);
    if (words(sentence) < LONG || (await this.place())) return;
    const box = await this.uia.focused?.().catch?.(() => null);
    if (box?.type === 50004 && PLAIN.test(box.name || '')) return;
    if (!this.moved) await this.put('.', { glue: true });
  }

  /** @param glue it belongs to the piece before */
  async put(text, { glue = false } = {}) {
    if (!text) return;
    const { input, agent } = this, w = agent.front();
    if (LISTS.has(appOf(w)) && /(?:^|\n)- [^\n]*$/.test(this.tail + text.replace(/\n- [^]*$/, ''))) text = text.replace(/\n- /g, '\n');
    const hand = handOf(appOf(w), { browser: !!w && isBrowser(w) });
    // Where enter sends a message, a new line takes shift.
    if (hand.soft && text.includes('\n')) {
      for (const [i, line] of text.split('\n').entries()) {
        if (i) await input.combo(['shift', 'enter']);
        if (line) await input.type(line);
      }
    } else await input.type(text);
    const last = this.pieces.at(-1);
    if (glue && last) last.text += text;
    else this.pieces.push({ text });
    if (this.pieces.length > KEPT) this.pieces.shift();
    this.tail = (this.tail + text).slice(-2000);
    this.sureOf = Math.min(2000, this.sureOf + text.length);
    this.all += text;
  }

  /** Whether this is his, and the cursor still stands right behind it. */
  async sure(text) {
    return text.length <= this.sureOf && !(await this.where()) && this.unmoved();
  }

  async back(text) {
    const n = letters(text);
    if (!n) return true;
    if (n > MOST_BACK || !(await this.sure(text))) return false;
    if (n > 24 && (await this.uia.before?.(text, { select: true }).catch(() => null)) === true) await this.input.combo(['backspace']);
    else for (let i = 0; i < n; i++) await this.input.combo(['backspace']);
    this.tail = this.tail.slice(0, -text.length);
    this.sureOf -= text.length;
    this.all = this.all.endsWith(text) ? this.all.slice(0, -text.length) : this.all;
    return true;
  }

  async order({ order, n, to }) {
    const { pieces, input } = this, last = pieces.at(-1);
    if (order === 'caps on' || order === 'caps off') return void (this.caps = order === 'caps on');
    if (order === 'read') return void this.emit('read', this.all.trim());
    if (order === 'enter' || order === 'tab') {
      await this.stop();
      if (await this.where()) return;
      await input.combo([order]);
      return this.fresh();
    }
    if (order === 'undo') {
      if (this.waiting.length) return void this.waiting.pop();
      this.owes = false;
      if (!last) return void this.emit('note', 'There is nothing of mine left to take back here.');
      if (!(await this.back(last.text))) return void this.lost();
      pieces.pop();
      this.total = Math.max(0, this.total - words(last.text));
      return this.emit('wrote', this.all);
    }
    if (!last) return void this.emit('note', 'I haven’t written anything here yet.');
    if (order === 'word') {
      const m = new RegExp(`(?:\\s*\\S+){1,${Math.min(20, n)}}\\s*$`).exec(this.tail);
      this.owes = false;
      if (m && !(await this.back(m[0]))) return this.lost();
      for (let left = m?.[0].length || 0; left > 0 && pieces.length; ) {
        const p = pieces.at(-1), cut = Math.min(left, p.text.length);
        p.text = p.text.slice(0, p.text.length - cut);
        left -= cut;
        if (!p.text) pieces.pop();
      }
      return this.emit('wrote', this.all);
    }
    if (order === 'spell') return this.again(this.tail.replace(/[\p{L}\d'’-]+([^\p{L}\d]*)$/u, (_, end) => to + end), this.tail);
    if (STYLE[order]) return this.style(last.text, STYLE[order]);
    const t = last.text, lead = /^\s*/.exec(t)[0], bare = t.slice(lead.length);
    const now = order === 'upper' ? bare.toUpperCase() : order === 'lower' ? bare.toLowerCase() : bare.replace(/(^|[\s"(-])(\p{Ll})/gu, (_, a, c) => a + c.toUpperCase());
    return this.again(lead + now, t);
  }

  /** Changes a word in what he has just written. */
  change(from, to) {
    const i = placeOf(this.tail, from);
    if (i < 0) return;
    const was = this.tail.slice(i), rest = was.slice(from.length);
    return this.again((/^\p{Lu}/u.test(was) ? large(to) : to) + rest, was);
  }

  /** Writes the end of it again. Only from where it differs. */
  async again(text, was) {
    let same = 0;
    while (same < Math.min(text.length, was.length) && text[same] === was[same]) same++;
    if (same === text.length && same === was.length) return;
    const owes = this.owes, gone = was.slice(same);
    if (!(await this.back(gone))) return this.lost();
    for (let left = gone.length; left > 0 && this.pieces.length; ) {
      const p = this.pieces.at(-1), cut = Math.min(left, p.text.length);
      p.text = p.text.slice(0, p.text.length - cut);
      left -= cut;
      if (left > 0) this.pieces.pop();
    }
    await this.put(text.slice(same), { glue: true });
    this.owes = owes;
    this.emit('wrote', this.all);
  }

  /** Selects it, makes it bold, and goes on behind it as before. */
  async style(text, key) {
    const bare = text.trimStart(), n = letters(bare);
    if (n > MOST_BACK || !(await this.sure(text))) return this.lost();
    const app = appOf(this.agent.front());
    if (['notepad', 'notepadpp', 'vscode', 'terminal'].includes(app)) return void this.emit('note', 'This program only holds plain text, so it can’t be made bold or slanted.');
    if ((await this.uia.before?.(bare, { select: true }).catch(() => null)) !== true) for (let i = 0; i < n; i++) await this.input.combo(['shift', 'left']);
    await this.input.combo(['ctrl', key]);
    await this.input.combo(['right']);
    await this.input.combo(['ctrl', key]); // or the next words would be so as well
  }

  lost() {
    this.fresh();
    this.emit('note', 'The cursor has moved, so I left what is written as it is.');
  }
}

module.exports = { Scribe };
