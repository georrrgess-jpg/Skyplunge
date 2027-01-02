'use strict';
// Types a text into the document in front letter by letter, at the pace of a person, slips and all.
// It takes minutes, so it can be told to go faster or slower, to wait, to go back a sentence, to say the
// rest in other words, or to put it in at once. What is not ready yet, as it is being reworded or the model is
// still writing it, is held back: he types up to there and goes on with each sentence that comes.
//
// Every letter goes to the place it began in. Right before each one he looks whether the window is still in
// front and their hands are off; in between, ./watch.js compares what stands before the cursor with what
// was typed. Once the user clicks or types there, or another window comes up, he stops, as the cursor may
// be anywhere by then, and goes on when it is back right behind what was typed. Otherwise what is left is kept.
const EventEmitter = require('events');
const { Aborted } = require('../input');
const { toRich } = require('../markup');
const { plan, thinking } = require('./slips');
const { styleOf, sound } = require('./styles');
const { strokes, onward, stateAt, handOf } = require('./layout');
const { graphemes } = require('./match');
const { Watch, READS, NEXT } = require('./watch');
const { units, unitAt } = require('./units');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REST_MS = 500; // after a move of the mouse, which is no reason to stop
const KEYS_MS = 260; // a shortcut takes a hand as long as a few letters
const SHORTLY_MS = 6000; // so long another window may be in front, such as a message that goes away, before he says that he waits
const STILL_MS = 1400; // so long their hands are off before he goes on
const BACK_MS = 6000; // and before he goes back to his place himself, when they have only clicked somewhere
const WROTE_MS = 8000; // the same when they have written something there
const HOW_MS = 4000; // so long he waits for how it should be said after he was told to go back
const GIVES_UP_MS = 25e3, AT_MOST_MS = 180e3; // when they have been still for so long and the cursor is somewhere else, and in all
const FASTEST = 6, SLOWEST = 0.2;
const LOOKS_MS = 20; // between two looks at their hands
const AT_ONCE = 400; // letters after which the rest goes in as one paste
const BACKWARDS_MS = 26; // a letter, with the key held down
const LANDS_MS = 600; // until the cursor is back at his place
const MOST_BACK = 3000;

const same = (a, b) => String(a) === String(b);
const minutes = (ms) => (ms < 50e3 ? 'under a minute' : ms < 90e3 ? 'about a minute' : `about ${Math.round(ms / 60e3)} minutes`);
const wordsIn = (text) => text.split(/\s+/).filter(Boolean).length;
/** Letters of his that he could not fetch back, as nobody can say which of those there are his. */
const elsewhere = (letters) => `The cursor had jumped, so “${letters.trim().slice(0, 40)}” may stand somewhere else in the document, where it has to go.`;
/** A key of his took a letter of theirs as the cursor jumped, and he does not know which. */
const bitten = (where) => `The cursor jumped just as a letter was taken back, so one letter of the document may be missing right after “${where}”.`;

/** How long it will take, in ms, without having made a plan of it. */
const lasts = (text, speed) => (Array.from(text).length * 12000) / speed;

/** Where the last sentence of a text begins; the one before it when there is hardly anything of the last. */
function sentenceStart(text, least = 3) {
  const starts = units(text.replace(/\s+$/, '')).map((u) => u.from);
  while (starts.length > 1 && text.length - starts.at(-1) < least) starts.pop();
  return starts.length > 1 ? starts.at(-1) : 0; // a space before the first one is part of it
}

/** Which points of a list are typed one by one; the others go in all at once, so they have to be there all at once. */
const singly = (hand) => (hand.lines || (hand.keys && hand.number) ? /^/ : hand.keys ? /^\s*[-*•]/ : null);

/** Where the last paragraph begins; the one before it when there is hardly anything of the last. */
function lineStart(text, least = 3) {
  const body = text.replace(/\s+$/, ''), from = body.lastIndexOf('\n') + 1;
  return body.length - from < least && from ? body.lastIndexOf('\n', from - 2) + 1 : from;
}

class Pen extends EventEmitter {
  /**
   * @param deps { agent, input, settings, random, english, rows: the letters of the keyboard in use, secret: whether it is a password box,
   *   before: (text) => whether the words right before the cursor are these, or null when nobody knows, behind: (letters, { after }) => { text, after }, the ones on both sides of it,
   *   beside: (text, letters) => what follows these words, field: () => which box it is, again: (text) => selects these words, copied: (all) => what stands before the cursor, by way of the clipboard, times }
   */
  constructor(deps) {
    super();
    Object.assign(this, { random: Math.random }, deps);
    this.times = { still: STILL_MS, givesUp: GIVES_UP_MS, atMost: AT_MOST_MS, back: BACK_MS, wrote: WROTE_MS, how: HOW_MS, ...deps.times };
    this.now = null; // the text that is being typed
    this.left = null; // what an earlier one did not get to: { rest, words, ends, wrong, … }
  }

  get style() {
    return styleOf(this.settings);
  }
  get speed() {
    return this.style.speed;
  }

  // --- told what to do ------------------------------------------------------------------------
  /** @param how 'faster', 'slower', 'wait', 'on', 'rest', 'speed', 'style', 'back', 'rewrite', 'ending'  @returns whether there was something to change */
  steer(how, value) {
    const { now } = this;
    if (!now) return false;
    const pace = (p) => (now.pace = Math.max(SLOWEST, Math.min(FASTEST, p)));
    if (how === 'faster') pace(now.pace * 1.5);
    if (how === 'slower') pace(now.pace / 1.5);
    if (how === 'speed') pace(value / now.how.speed);
    if (how === 'style') this.restyle(value);
    if (how === 'wait') now.waits = true;
    if (how === 'on') Object.assign(now, { waits: false, told: 0, goOn: true });
    if (how === 'rest') Object.assign(now, { atOnce: true, waits: false, goOn: true });
    if (how !== 'wait') this.answered();
    if (['back', 'rewrite', 'ending'].includes(how)) now.turns.push({ how, ...(how === 'back' && value && typeof value === 'object' ? value : { value }) });
    this.tell(true);
    return true;
  }

  /** Other numbers for what is still to come. The speed is the pace of what is planned already. */
  restyle(value = {}) {
    const { now } = this, { speed, ...rest } = sound(value);
    if (speed) this.steer('speed', speed);
    if (!Object.keys(rest).length) return;
    const pace = now.how.speed * now.pace;
    now.how = { ...now.how, ...rest };
    now.replan = true;
    now.pace = pace / now.how.speed;
  }

  /** He takes his hands off for a while, for a reason of his own: while the text is changed in the panel, or is being reworded. @returns a function that ends it */
  hold(why) {
    const { now } = this, one = { why };
    now?.holds.add(one);
    this.tell(true);
    return () => {
      if (!now?.holds.delete(one) || this.now !== now) return;
      now.fresh = true;
      this.tell(true);
    };
  }

  /** They have said how, or that it is to go on: he does not wait for that any more. */
  answered() {
    const { now } = this, all = [...(now?.holds || [])].filter((h) => h.until);
    for (const h of all) now.holds.delete(h);
    if (all.length) now.fresh = true;
  }

  /** For the bar: how much longer it takes. */
  tell(force = false) {
    const { now } = this, t = Date.now();
    if (!now) return;
    if (force || t - now.moment >= 90) {
      now.moment = t;
      this.emit('moment');
    }
    if (!force && t - now.told < 2500) return;
    now.told = t;
    this.emit('state', now.waits ? 'Waiting with the typing. Say “go on”' : now.yields ? (now.unsure ? 'Click where I stopped, then say “go on”' : now.gone ? 'Say “go on” when you are done' : 'Waiting until you are done, then I go on typing')
      : now.away ? 'Waiting for your document to be in front again' : now.holds.size ? [...now.holds].at(-1).why || 'One moment, then I go on typing' : now.atOnce ? 'Putting the rest in' : now.checking ? 'Comparing it with the document' : now.label || (now.idle ? (now.held ? 'The new words are on their way' : 'The next sentence is on its way') : now.feed?.open ? 'Typing it live' : `Typing it live, ${minutes(this.msLeft())} left`));
  }

  /** How it stands, for the panel. */
  view() {
    const { now } = this;
    if (!now) return null;
    return {
      state: now.waits ? 'waits' : now.yields ? (now.unsure ? 'unsure' : 'yours') : now.away ? 'away' : now.holds.size ? 'holds' : now.checking ? 'checks' : now.atOnce ? 'rest' : 'types',
      left: this.lettersLeft(), all: now.source.length + this.heldLeft(), version: now.version, ms: this.msLeft(), speed: Math.round(now.how.speed * now.pace), how: now.how, app: now.hand.app, window: now.window, title: now.title,
      why: now.holds.size ? [...now.holds].at(-1).why : '',
    };
  }

  msLeft() {
    const { now } = this, rest = this.remains();
    return (lasts(rest, now.how.speed) + thinking(rest, now.how)) * (now.brake || 1) / now.pace;
  }

  // --- the text, as strokes and as it was written ----------------------------------------------
  /** Makes these the strokes that are to be done. */
  lay(list) {
    const { now } = this;
    now.list = list;
    now.tails = Array(list.length + 1).fill(0);
    for (let i = list.length - 1; i >= 0; i--) now.tails[i] = now.tails[i + 1] + list[i].md.length;
    now.source = list.map((s) => s.md).join('');
    now.version = (now.version || 0) + 1;
  }
  /** Letters that are held back, behind the last stroke. */
  heldLeft() {
    const { held } = this.now;
    return held ? held.text.length + held.tail.length : 0;
  }
  /** All of the text: what was typed, what is next, and what is held back. */
  all() {
    const { now } = this;
    return now.source + (now.held ? now.held.text + now.held.tail : '');
  }
  /** How many letters of the source he has not come to yet. */
  lettersLeft() {
    const { now } = this, s = now.list[now.at];
    return now.tails[now.at] - (s?.text !== undefined && now.done ? (s.pre?.length || 0) + now.done : 0) + this.heldLeft();
  }
  /** The rest as it was written. */
  remains() {
    const left = this.lettersLeft();
    return left ? this.all().slice(-left) : '';
  }
  /** Whether there is more to come than what is laid out in strokes. */
  more() {
    const { held, feed } = this.now;
    return (!!held && !held.stops) || !!feed?.open;
  }
  /** The stroke, and the letter in it, at so many letters before the end. */
  spot(left) {
    const { now } = this;
    left = Math.max(0, left - this.heldLeft());
    let i = now.at;
    while (i < now.list.length && now.tails[i + 1] >= left) i++;
    const s = now.list[i];
    if (!s || now.tails[i] <= left) return { at: i, done: 0 };
    if (s.text === undefined) return { at: i + 1, done: 0 };
    const done = Math.max(0, s.md.length - (left - now.tails[i + 1]) - (s.pre?.length || 0));
    return done >= s.text.length ? { at: i + 1, done: 0 } : { at: i, done };
  }

  /** What is typed from so many letters before the end on is this instead, also of what is held back. */
  replaceFrom(left, text) {
    const { now } = this;
    this.cut(Math.min(left, this.lettersLeft()));
    now.held = null;
    if (!text.trim() && !/\n/.test(text)) text = '';
    this.add(text);
    now.carry = {};
    now.replan = true;
  }

  /** The strokes end at so many letters before the end. What is held back stays. */
  cut(left) {
    const { now } = this, { at, done } = this.spot(left), s = now.list[at], head = now.list.slice(0, at);
    let k = at;
    if (done) {
      head.push({ ...s, text: s.text.slice(0, done), md: `${s.pre || ''}${s.text.slice(0, done)}` });
      k++;
    } else {
      // What belongs to the strokes before and is not to be seen in the text, such as the key that closes a menu.
      while (now.list[k]?.md === '' && !now.list[k].first) head.push(now.list[k++]);
    }
    // How it stands there: the next strokes know it, and they are gone now.
    now.goes = stateAt([...head, ...now.list.slice(k)], head.length, !!done, now.from);
    if (k < now.list.length || done) this.lay(head);
  }

  /** More text behind the last stroke. He goes on with it as if it had always been there. */
  add(text) {
    const { now } = this;
    const last = now.list.at(-1);
    if (last?.paste && last.line) text = text.replace(/^(?:\r?\n){1,2}/, ''); // below a table the cursor is on a new line already
    if (!text) return;
    const state = now.goes || stateAt(now.list, now.list.length, false, now.from);
    now.goes = null;
    this.lay([...now.list, ...onward(text.replace(/\r\n?/g, '\n'), now.hand, state)]);
  }

  /** Changes the rest, as in the panel. @param from how many letters of the text there were left when it was shown; he may be further by now  @param fed letters that the model has written since and that were not shown */
  rewrite(text, { from, fed = 0 } = {}) {
    const { now } = this;
    if (!now) {
      if (!this.left) return false;
      if (text.trim()) this.keepLeft({ ...this.left, rest: text, words: wordsIn(text), source: undefined });
      else this.keepLeft(null);
      return true;
    }
    const left = this.lettersLeft(), more = fed ? this.all().slice(-fed) : '', shown = (from ?? left - fed) + fed, gone = Math.max(0, shown - left);
    // What he has typed meanwhile was the same in both, or it cannot be taken over any more.
    if (gone && this.all().slice(-shown).slice(0, gone) !== text.slice(0, gone)) return false;
    this.replaceFrom(left, text.slice(gone) + more);
    this.answered();
    this.tell(true);
    return true;
  }

  /** Where he is in the whole text: { all, at, units, u: the sentence, heading or point he is in or comes to next, with `begun` } */
  place() {
    const all = this.all(), at = all.length - this.lettersLeft(), list = units(all);
    return { all, at, units: list, u: unitAt(list, at) };
  }

  /**
   * Holds back what comes after the sentence he is in, so that it can be said otherwise while he types on. Before a sentence that
   * has not begun he waits at once.
   * @param count so many sentences, headings or points of it; none, for something to be put in between them  @param skip after so many more
   * @returns null when nothing comes after it, or { text, stands: all before it, tail, give(text, left), free(), alive }: `give` lets him
   *   type some new words, with what is left of the old ones, and `free` the rest as it is
   */
  ahead({ count = Infinity, skip = 0 } = {}) {
    const { now } = this;
    if (!now) return null;
    const { all, at, units: list, u } = this.place(), first = (u ? (u.begun ? u.i + 1 : u.i) : list.length) + skip;
    const from = first ? Math.max(at, list[Math.min(first, list.length) - 1]?.to ?? 0) : at;
    const last = count === Infinity ? list.length - 1 : first + count - 1, to = count ? (last >= list.length - 1 ? all.length : list[last].to) : from;
    if (count && !all.slice(from, to).trim() && !(now.feed?.open && count === Infinity)) return null;
    this.cut(all.length - from);
    const open = count === Infinity, held = (now.held = { text: all.slice(from, to), tail: all.slice(to), open });
    now.version++;
    this.tell(true);
    return {
      held, text: held.text, stands: all.slice(0, from), tail: held.tail, open,
      get alive() {
        return now.held === held;
      },
      /** What the model has written since, for what was held back to the end. */
      more: () => held.text,
      writes: () => open && !!now.feed?.open,
      give: (text, left = '') => {
        if (this.now !== now || now.held !== held) return false;
        held.text = left;
        this.add(text);
        this.tell(true);
        return true;
      },
      free: () => {
        if (this.now !== now || now.held !== held) return false;
        now.held = null;
        this.add(held.text + held.tail);
        now.version++;
        this.tell(true);
        return true;
      },
    };
  }

  /** The text ends after so many of its sentences: what comes then is kept, as after a stop. */
  until(count) {
    const part = this.ahead({ count: 0, skip: Math.max(0, count - 1) });
    if (part) part.held.stops = true;
    return !!part;
  }

  /** What is still to come, all at once and without a request: for the spelling of a dialect, or another word. @returns the words that are different now */
  respell(change) {
    const { all, at } = this.place(), from = all.lastIndexOf('\n', at - 1) + 1, typed = all.slice(from, at), rest = all.slice(at);
    // A word that he is in stays as it is, and so does the one after "a" or "an", which may ask for the other one of the two.
    let skip = /[\p{L}\p{N}'’-]$/u.test(typed) ? /^[\p{L}\p{N}'’-]*/u.exec(rest)[0].length : 0;
    if (/(?:^|\s)an?$/i.test(typed + rest.slice(0, skip))) skip += /^\s*[^\s]*/.exec(rest.slice(skip))[0].length;
    else if (/(?:^|\s)an?\s+$/i.test(typed + rest.slice(0, skip))) skip += /^[^\s]*/.exec(rest.slice(skip))[0].length;
    // Unless what stands of that word is the beginning of the new one as well.
    const word = /[\p{L}\p{N}'’-]+$/u.exec(typed)?.[0], anew = word && !/(?:^|\s)an?\s+\S+$/i.test(typed) && change(word + rest);
    if (anew && anew.startsWith(word) && anew !== word + rest) return this.respelt(rest, anew.slice(word.length), change);
    const stays = typed + rest.slice(0, skip), old = rest.slice(skip), whole = change(stays + old), next = whole.startsWith(stays) ? whole.slice(stays.length) : change(old);
    return this.respelt(old, next, change);
  }
  respelt(old, next, change) {
    const { now } = this, { held } = now;
    if (next === old) return false;
    if (held) {
      // What is held back is changed by whoever holds it.
      const text = change(held.text), tail = change(held.tail), here = next.length - text.length - tail.length;
      if (next.slice(here) !== text + tail) return false;
      this.cut(old.length);
      Object.assign(held, { text, tail });
      this.add(next.slice(0, here));
    } else this.replaceFrom(old.length, next);
    this.tell(true);
    return true;
  }

  /** What the model has written since the last time goes behind the rest. */
  takes() {
    const { now } = this, text = now.feed.take();
    if (!text) return;
    now.fed += text.length;
    this.emit('fed', text);
    if (!now.held) this.add(text);
    else if (now.held.open) (now.held.text += text), now.held.grows?.(text);
    else now.held.tail += text;
    this.tell();
  }

  // --- typing -----------------------------------------------------------------------------------
  /**
   * Types it where the cursor is.
   * @param o { signal, speed, slips, style: numbers of ./styles.js, rest: go on with what was left, patient: he waits for as long as it takes when he is held up,
   *   feed: the rest of the text while the model is still writing it, see ./feed.js, choice: how it is to read, see ../manner,
   *   part: it is one sentence of a text that is rewritten where it stands, see ./over.js: { inside, typed: what stands of it, label }, and nobody is told of it }
   * @returns { ms, letters, sure: whether it was found as it was meant, null when nobody can tell, wrong: [{ want, have }] or null when it is another text, mended } what it took and what came of it
   */
  async write(source, o = {}) {
    const did = await this.writes(source, o), { after } = did;
    delete did.after;
    for (const go of after) await go(did);
    return did;
  }
  async writes(source, { signal = new AbortController().signal, speed, slips, style, rest = false, patient = false, feed = null, choice = null, part = null } = {}) {
    const { input, agent } = this, english = this.english?.() ?? true, app = agent.app?.() || '';
    if (this.now || this.begins) throw new Error('another text is being typed already');
    const how = { ...this.style, ...sound(style), ...(speed && { speed }), ...(slips !== undefined && slips !== null && { slips }) };
    let hand = handOf(app, { english, browser: !!agent.inBrowser?.(), exe: agent.exe?.() || '', careful: true });
    const left = rest ? this.left : null;
    if (rest && !left) throw new Error('nothing is left to type');
    this.begins = true;
    let first = null;
    try {
      await this.open('nothing was typed');
      // The look comes at the end only where he can select what he has typed, to put it in its place. And what stands around
      // the cursor now is all that tells his place before he has seen some of his own letters there.
      first = this.behind && !part?.inside ? await Promise.resolve(this.behind(READS, { after: NEXT })).catch(() => null) : null;
    } finally {
      this.begins = false;
    }
    if (signal?.aborted) throw new Aborted();
    const later = how.format === 'end' && hand.keys && !rest && first && this.again ? hand : null;
    if (later) hand = { ...hand, keys: false, lines: true };
    if (feed) {
      // Points of a list that he types himself can come one by one; where they go in at once, the whole list has to be there.
      feed.singly = singly(hand);
      feed.look();
      source = feed.take();
    }
    const list = rest ? onward(left.rest, hand, left) : part?.inside ? onward(source, hand, { inside: true }) : strokes(source, hand);
    if (!list.length) throw new Error(rest ? 'nothing is left to type' : 'nothing to write');
    const began = Date.now();
    const now = (this.now = {
      window: input.foreground(), title: agent.title?.() || '', hand, how, from: left || (part?.inside ? { inside: true } : {}), at: 0, done: 0, stray: [], turns: [], holds: new Set(), held: null, goes: null, feed, fed: 0, after: [], choice: choice || (rest && left.choice) || {}, wishes: [], carry: {}, label: part?.label || '', singly: singly(hand), goesOn: !!left,
      pace: 1, brake: 1, waits: false, atOnce: false, yields: false, away: 0, goOn: false, pressed: 0, keyed: false, told: 0, moment: 0, touched: '', moved: 0, due: Date.now(), patient,
      solid: rest ? left.ends || '' : part?.typed || '', real: rest ? left.ends || '' : part?.typed || '', letters: 0,
    });
    this.lay(list);
    if (!part) this.keepLeft(null);
    const eye = (now.eye = new Watch(this, now));
    if (!rest && first) eye.begins(first);
    if (this.field) eye.box = await Promise.resolve(this.field()).catch(() => null);
    const onUser = (p) => {
      if (!p?.pressed) return void (now.moved = Date.now());
      if (this.onBob(p)) return;
      now.touched = 'user';
      now.pressed = Date.now();
      now.keyed ||= !input.raw?.buttonDown?.();
    };
    input.on('user', onUser);
    const comes = () => this.now === now && this.takes();
    feed?.on('more', comes);
    if (!part) this.emit('begin');
    try {
      if (rest) await this.arrive(left, signal);
      now.arrived = true;
      while (now.at < now.list.length || this.more() || now.turns.length || now.ending || !(await now.eye.arrived(signal))) {
        if (now.ending && !this.more()) now.turns.push({ how: 'ending', value: now.ending }), (now.ending = '');
        await this.turn(signal);
        const s = now.list[now.at];
        if (!s) {
          if (this.more()) await this.idles(signal);
          continue;
        }
        now.idle = false;
        if (s.text !== undefined) await this.words(signal);
        else if (now.atOnce && s.first && !this.more() && this.lettersLeft() > AT_ONCE && !stateAt(now.list, now.at, false, now.from).list) await this.poured(signal);
        else {
          await this.rest(s.keys ? KEYS_MS : KEYS_MS * 2, signal);
          if (now.turns.length || now.list[now.at] !== s) continue;
          if (s.keys) await this.press(s, signal);
          else await this.paste(s, signal);
          now.at++;
        }
        this.tell();
      }
      const found = await this.compared(later && !now.held && (feed ? feed.all : source), signal), stops = !!now.held?.stops;
      if (stops) this.stays(feed);
      const did = {
        ms: Date.now() - began, letters: now.letters, ...found, ...(now.astray && { astray: now.astray }), ...(now.bitten && { bitten: now.bitten }), ...(stops && { stops }), ...(feed?.broken && { broken: true }),
        text: now.real, source: now.source, choice: now.choice, wishes: now.wishes, window: now.window, title: now.title, rich: now.hand.keys || !!later, after: now.after,
      };
      if (!part) this.emit('done', did);
      return did;
    } catch (e) {
      // Told to stop, he still puts the word right that he was in; once they are in there themselves, he touches nothing.
      if (e instanceof Aborted && e.message !== 'user' && !now.touched && same(input.foreground(), now.window)) await this.mend().catch(() => {});
      if (part) e.stands = now.real || now.solid + (now.list[now.at]?.text || '').slice(0, now.done); // ./over.js puts the old sentence back
      else if (now.arrived) this.keep(feed);
      else this.keepLeft(left);
      throw e;
    } finally {
      input.off('user', onUser);
      feed?.off('more', comes);
      eye.end();
      this.now = null;
      if (!part) this.emit('end');
    }
  }

  /** All that is ready is typed, and more is on its way. */
  async idles(signal) {
    const { now } = this;
    if (!now.idle) (now.idle = true), this.tell(true);
    await this.rest(40, signal);
    await sleep(20);
    now.due = Date.now() + (now.atOnce ? 0 : 200 / now.pace);
  }

  /** One line of text, or what is left of it, sentence by sentence. */
  async words(signal) {
    const { now } = this, s = now.list[now.at];
    if (now.atOnce) return this.finish(signal);
    if (now.stray.length) await this.mend(signal);
    if (now.turns.length || now.list[now.at] !== s) return null;
    if (now.done >= s.text.length) return void this.next();
    const all = s.text.slice(now.done), end = /^[^]{12,}?[.!?…]["”’')]*\s+(?=\S)/.exec(all)?.[0].length || 0, piece = end && end < 400 ? all.slice(0, end) : all.length > 400 ? all.slice(0, 300 + (all.slice(300).search(/\s\S/) + 1 || 100)) : all;
    now.replan = false;
    for (const step of plan(piece, { ...now.how, rows: this.rows?.() || null, carry: now.carry, random: this.random })) {
      await this.rest(step.wait, signal);
      if (now.atOnce || now.turns.length || now.replan) break;
      const here = now.list[now.at];
      if (here !== s && !now.stray.length && now.done >= (here?.text?.length ?? 0)) break; // what comes now is held back meanwhile
      if (step.back) await this.back(signal);
      else await this.letter(step.put);
      this.tell();
    }
    if (now.turns.length || now.atOnce || now.replan) {
      if (now.stray.length) await this.mend(signal);
      now.carry = { ...now.carry, before: '' };
    }
    if (now.list[now.at] === s && now.done >= s.text.length && !now.stray.length) this.next();
  }
  next() {
    const { now } = this, s = now.list[now.at];
    if (s?.text !== undefined) now.solid += s.text;
    now.at++;
    now.done = 0;
  }

  /** One letter goes in. It is right, or a slip that is still to be seen. */
  async letter(c) {
    const { now } = this, s = now.list[now.at];
    await this.input.type(c);
    if (!now.stray.length && s.text.startsWith(c, now.done)) now.done += c.length;
    else if (now.stray.push(c) === 1) now.eye.slow(); // the keys that take it back may go elsewhere, and then he has to know what stood there
    now.letters++;
    now.eye.stands(now.real + c);
  }
  /** The last letter is taken back, once it is seen to be the one before the cursor: that may have gone elsewhere since the last look. @returns whether it was */
  async back(signal) {
    const { now } = this;
    for (let i = 0; !(await now.eye.mine()); i++) {
      now.replan = true;
      if (!signal) return false;
      if (i > 1) return !([now.touched, now.pressed] = ['moved', Date.now()]);
      const { at, done, real } = now;
      now.eye.trouble = true;
      await this.rest(0, signal, { always: true });
      if (now.at !== at || now.done !== done || now.real !== real) return false; // it went elsewhere, and is still to come
    }
    // The editor may have sampled the cursor just before a click or stop.
    // Keep the slip for the next verified position instead of erasing there.
    if (signal?.aborted) throw new Aborted();
    if (now.touched) {
      now.replan = true;
      return false;
    }
    const s = now.list[now.at];
    await this.input.combo(['backspace']);
    let gone = now.stray.pop();
    if (gone === undefined) {
      gone = graphemes(s.text.slice(Math.max(0, now.done - 24), now.done)).at(-1) || '';
      now.done -= gone.length;
    }
    now.eye.stands(now.real.slice(0, now.real.length - gone.length));
    return true;
  }
  /** Takes back the letters that are wrong as they stand. */
  async mend(signal) {
    const { now } = this;
    while (now?.stray.length) {
      if (signal) await this.rest(BACKWARDS_MS * now.pace, signal, { always: true });
      if (now.stray.length && !(await this.back(signal)) && !signal) return;
    }
  }

  /** These letters were taken away again, as they had gone to a wrong place, and are still to come. */
  rewind(gone) {
    const { now } = this;
    let n = gone.length;
    while (n > 0 && now.stray.length) n -= now.stray.pop().length;
    while (n > 0) {
      const s = now.list[now.at];
      if (s?.text !== undefined && now.done) {
        const back = Math.min(n, now.done);
        now.done -= back;
        n -= back;
      } else {
        if (!now.at) break;
        const b = now.list[--now.at];
        if (b.text !== undefined) now.done = b.text.length;
        else n -= b.plain ? b.paste.length : b.line && b.md ? 1 : 0;
        const size = (b.text ?? (b.plain ? b.paste : b.line && b.md ? '\n' : '')).length;
        now.solid = now.solid.slice(0, now.solid.length - size);
      }
    }
    now.replan = true;
    now.carry = {};
  }

  async press(s, signal) {
    const { now } = this, press = () => this.input.combo(s.keys, signal);
    if (s.keys.at(-1) !== 'enter') return void (await press());
    await now.eye.broken(press);
    now.solid += '\n';
    now.eye.stands(`${now.real}\n`, true);
    if (!now.hand.keys && now.eye.sees) await now.eye.indented(signal);
  }

  async paste(s, signal) {
    const { now } = this;
    await this.agent.insert(s.paste, signal, { plain: !!s.plain });
    if (s.plain) {
      now.solid += s.paste;
      now.eye.stands(now.real + s.paste);
    } else {
      // It may look like anything there, so from here on only what follows is known.
      now.solid += toRich(s.paste).text;
      now.eye.lost();
    }
  }

  /** The rest of a line, all at once, after a slip in it is put right. */
  async finish(signal) {
    const { now } = this;
    await this.mend(signal);
    for (;;) {
      const s = now.list[now.at], text = s?.text?.slice(now.done);
      if (!text || now.turns.length || !now.atOnce) return void (s?.text !== undefined && !text && this.next());
      await this.rest(0, signal);
      if (now.list[now.at] !== s || now.turns.length || s.text.slice(now.done) !== text) continue; // some of it may have gone elsewhere and come again
      // A dozen letters at a time, so that he still stops at once.
      const piece = graphemes(text.slice(0, 200)).slice(0, 12).join('');
      await this.input.type(piece, signal);
      now.done += piece.length;
      now.eye.stands(now.real + piece);
      await now.eye.keepsUp(signal);
    }
  }
  /** All that is left, in one go. */
  async poured(signal) {
    const { now } = this, rest = this.remains();
    await this.rest(0, signal);
    if (now.turns.length || !now.atOnce) return;
    await this.agent.insert(rest, signal, {});
    now.solid += toRich(rest).text;
    now.poured = true;
    now.eye.lost();
    now.at = now.list.length;
    now.done = 0;
  }

  // --- between two letters ------------------------------------------------------------------------
  /** The time before a key, with all that may come between. @param always also when he was asked for something else */
  async rest(ms, signal, { always = false } = {}) {
    const { now, input } = this;
    now.due = Math.max(now.due, Date.now() - 60) + (now.atOnce ? 0 : (ms / now.pace) * now.brake);
    const longer = (n) => (now.due = Date.now() + (now.atOnce ? 0 : n));
    for (let lost = 0; ; ) {
      if (signal?.aborted) throw new Aborted();
      this.there();
      const raw = input.raw;
      // Bob's own keys are never held down, so one that is down now is theirs. The watcher looks only between his keys.
      if (!input.share?.active && raw?.anyKeyDown?.()) {
        const button = !!raw.buttonDown?.();
        if (!button || !this.onBob(raw.cursor())) [now.touched, now.pressed, now.keyed] = ['user', Date.now(), now.keyed || !button];
      }
      if (now.touched && !now.holds.size && !now.waits) {
        if (!(await this.yields(signal))) throw new Aborted('user');
        lost = now.away = 0;
        longer(500);
        continue;
      }
      for (const h of now.holds) if (h.until < Date.now()) now.holds.delete(h), (now.fresh = true), this.tell(true);
      if (now.waits || now.holds.size) {
        // Whatever they do in the meantime, the place is looked at before he goes on.
        now.fresh = true;
        now.touched = '';
        lost = now.away = 0;
        await sleep(40);
        continue;
      }
      if (!same(input.foreground(), now.window)) {
        lost ||= Date.now();
        if (now.goOn && now.fresh && Date.now() - lost > 150) {
          now.goOn = false;
          this.input.focusWindow?.(now.window); // they have told him to go on, and this is where
        }
        if (Date.now() - lost > (this.times.away || SHORTLY_MS) && !now.away) (now.away = lost), this.tell(true);
        if (Date.now() - lost > this.times.atMost && !now.patient) throw new Error('another window came to the front, so the typing stopped');
        await sleep(60);
        continue;
      }
      if (lost) {
        lost = now.away = 0;
        now.fresh = true;
        longer(700);
        this.tell(true);
      }
      if (now.fresh) {
        // He was away: only where he left off does he go on.
        now.fresh = false;
        longer(260);
        await this.open('the typing stopped'); // where nothing can be read, only this tells
        if ((await now.eye.here()) === false && !(await this.returned(signal))) [now.touched, now.pressed] = ['moved', Date.now()];
        continue;
      }
      if (await now.eye.held(signal)) {
        longer(120);
        continue;
      }
      if (Date.now() - now.moved < REST_MS) {
        await sleep(40);
        longer(120);
        continue;
      }
      if (now.atOnce || (now.turns.length && !always)) return;
      const left = now.due - Date.now();
      if (left <= 0) return;
      await sleep(Math.min(left, LOOKS_MS));
      this.tell();
    }
  }

  /** A document that was closed never comes back, so he does not wait for it. What is left is kept. */
  there() {
    const { now, input } = this;
    if (input.raw?.exists && !same(input.foreground(), now.window) && !input.raw.exists(now.window)) throw new Error('that window was closed, so the typing stopped');
  }

  /** Nothing goes into a password box, neither at the start nor once they have been somewhere else in between. */
  async open(so) {
    if (await this.secret?.()) throw new Error(`the cursor is in a password box, so ${so}`);
  }

  /** They are in there themselves, so he takes his hands off. @returns whether his place is again where he left it, and they are done */
  async yields(signal) {
    const { now, input, times } = this, began = Date.now();
    if (!now.eye.words() || !(this.before || this.behind || this.copied)) return false;
    Object.assign(now, { yields: true, goOn: false, unsure: false, gone: false });
    this.tell(true);
    try {
      for (let asked = 0; ; await sleep(50)) {
        if (signal?.aborted) throw new Aborted();
        this.there();
        if (!input.share?.active && input.raw?.anyKeyDown?.()) [now.pressed, now.keyed] = [Date.now(), now.keyed || !input.raw.buttonDown?.()];
        const t = Date.now(), still = t - now.pressed;
        if (!now.patient && (still > times.givesUp || t - began > times.atMost)) return false;
        if (now.holds.size) return !(now.touched = '');
        const wants = now.goOn;
        if (wants && !same(input.foreground(), now.window)) input.focusWindow?.(now.window);
        if ((!wants && (still < times.still || t - asked < times.still)) || !same(input.foreground(), now.window)) continue;
        asked = t;
        let there = now.unsure && !wants ? null : await now.eye.here({ copy: true });
        if (this.now !== now || t < now.pressed) continue;
        // They have told him to go on and nobody can look: they know where the cursor is.
        if (there === null && wants) there = true;
        // His last words stand in the text just once, or he would not find them. What they have written elsewhere is left alone.
        const long = still > (now.keyed ? times.wrote : times.back);
        if (there === false && (wants || long)) there = await this.returned(signal);
        if (there === false && (wants || still > times.back)) there = await now.eye.almost();
        if (!there && long && !now.gone) (now.gone = true), this.tell(true);
        if (there && t >= now.pressed) {
          await this.open('the typing stopped');
          now.theirs ||= !!now.keyed;
          return !(now.touched = now.keyed = '');
        }
        if (there === false && wants) {
          if (!now.patient) return false;
          now.goOn = false;
        }
        if (there === null || (wants && !there)) {
          if (!now.unsure) (now.unsure = true), this.tell(true);
        }
      }
    } finally {
      now.yields = now.unsure = now.gone = now.goOn = false;
      this.tell(true);
    }
  }

  /** Puts the cursor back behind what was typed, when those words stand in the text just once. */
  async returned(signal) {
    const { now } = this, words = now.eye.words(), tries = words ? [words, now.eye.words(true), ...now.eye.wider(), now.eye.around()].filter((w) => w.trim().length >= 12) : [];
    if (!this.again || !tries.length) return false;
    let picked = false;
    for (const w of new Set(tries)) if ((picked = await Promise.resolve(this.again(w)).catch(() => false))) break;
    if (!picked || !same(this.input.foreground(), now.window)) return false;
    // What is selected would be gone with the next letter.
    await this.input.combo(['right'], signal);
    // A slow program shows them selected for a while yet.
    for (const end = Date.now() + LANDS_MS; ; await sleep(20)) {
      const here = await now.eye.here();
      if (here !== false || now.touched || Date.now() > end) return here !== false;
    }
  }

  /** Going on with what was left: the cursor has to stand where that stopped. */
  async arrive(left, signal) {
    const { now } = this, stray = left.stray || '';
    if (!this.before || (left.ends || '').trim().length < 3) return;
    const ends = left.ends.slice(-40), at = async (words) => Promise.resolve(this.before(words)).catch(() => null);
    if (stray) {
      now.eye.stands(left.ends + stray);
      if ((await at(ends + stray)) === true || (await this.returned(signal))) {
        for (const c of graphemes(stray).reverse()) {
          await this.rest(BACKWARDS_MS, signal, { always: true });
          await this.input.combo(['backspace']);
          now.eye.stands(now.real.slice(0, now.real.length - c.length));
        }
        return;
      }
      now.eye.stands(left.ends);
    }
    if ((await at(ends)) !== false || (await this.returned(signal))) return;
    throw new Error(`the cursor does not stand where the typing stopped. It has to be right after “${ends.replace(/\s+/g, ' ').trim().slice(-30)}”`);
  }

  // --- asked for something else -----------------------------------------------------------------
  async turn(signal) {
    const { now } = this;
    while (now.turns.length) {
      const { how, value, unit, least, then, asks } = now.turns.shift();
      if (how === 'back') {
        for (let i = 0; i < (value || 1); i++) await this.backTo(signal, { least: i ? 4 : least, unit });
        then?.();
        // They may say how, now that it is gone.
        if (asks && !now.holds.size) now.holds.add({ why: 'Same words again?', until: Date.now() + this.times.how });
      }
      if (how === 'rewrite') this.replaceFrom(this.lettersLeft(), value);
      if (how === 'ending' && this.more()) {
        now.ending = value; // there is no last sentence yet
        continue;
      }
      if (how === 'ending') {
        const at = () => {
          const rest = this.remains(), start = sentenceStart(rest, 1);
          return { rest, start };
        };
        let { rest, start } = at();
        // The last sentence has begun already, so it is taken back first.
        if (!start && /\S/.test(this.typedHere()) && !/[.!?…]["”’')]*\s*$/.test(this.typedHere())) {
          await this.backTo(signal, { least: 1 });
          ({ rest, start } = at());
        }
        const old = rest.slice(start).trim(), end = /[.!?…]["”’')]*$/.exec(old)?.[0] || '';
        this.replaceFrom(rest.length - start, `${value.trim()}${end && !/[.!?…]["”’')]*$/.test(value.trim()) ? end : ''}${/\s*$/.exec(rest)[0]}`);
      }
      this.tell(true);
    }
  }

  /** The strokes before this one that can be taken back letter by letter: only plain words and the line breaks between them. */
  backwards() {
    const { now } = this, out = [];
    for (let i = now.at; i >= 0; i--) {
      const s = now.list[i], text = i === now.at ? (s?.text !== undefined ? s.text.slice(0, now.done) : '') : s.text ?? (s.plain ? s.paste : s.line && s.md && !s.list && s.keys ? '\n' : null);
      if (text === null) break;
      if (s?.pre && i < now.at) {
        out.unshift({ i, text });
        break;
      }
      if (text) out.unshift({ i, text });
    }
    return out;
  }
  typedHere() {
    return this.backwards().map((x) => x.text).join('').split('\n').at(-1);
  }

  /** Back to the beginning of this sentence, or of the one before when it has only just begun. When they step in, he does the rest of it once they are done. */
  async backTo(signal, { least = 4, unit = 'sentence' } = {}) {
    await this.mend(signal);
    const text = this.backwards().map((x) => x.text).join('');
    if (!text) return;
    const start = Math.max(unit === 'paragraph' ? lineStart(text, least) : sentenceStart(text, least), text.length - MOST_BACK);
    for (let turn = 0; turn < 4 && !(await this.takesBack(start, signal)); turn++) {
      this.now.eye.trouble = true;
      await this.rest(0, signal, { always: true });
    }
  }
  /** Takes back what stands behind so many letters. At every moment he knows how much of it is still there, as a stop or a click may come between any two keys. @returns whether all of it is gone */
  async takesBack(start, signal) {
    const { now, input } = this, text = this.backwards().map((x) => x.text).join(''), gone = text.slice(start);
    if (!gone) return true;
    const pause = () => this.rest(BACKWARDS_MS * now.pace, signal, { always: true }), shown = await now.eye.ending(gone);
    if (shown?.elsewhere) return false;
    const keep = now.real.slice(0, Math.max(0, now.real.length - now.eye.lengthOf(gone))), own = now.real.endsWith(gone), stands = (left) => {
      const some = gone.slice(0, left.length);
      this.goesBack(start + some.length);
      now.eye.back(keep + (own ? some : left));
    };
    if (shown) {
      // The cursor may go elsewhere in the middle of it. What is not taken back stays then.
      if (await now.eye.clears(shown.keep, shown.more, shown.after, signal, (left) => (stands(left), pause()), stands)) return !(now.fresh = true);
    } else for (const all = graphemes(gone); all.length; stands(all.join(''))) await pause(), await input.combo(['backspace']), all.pop();
    this.goesBack(start);
    now.eye.stands(keep, true);
    now.carry = { ended: true };
    now.fresh = true; // right where that sentence began, or not at all
    return true;
  }
  /** Of what can be taken back letter by letter, only so many letters stand there now. */
  goesBack(length) {
    const { now } = this, parts = this.backwards(), whole = parts.filter((p) => p.i < now.at);
    let at = 0;
    // Of what counts as typed, whole strokes go: the one that he was in was not part of it yet, and neither is the one that he goes back into.
    for (const p of parts) {
      if (length < at + p.text.length || p === parts.at(-1)) {
        if (length >= at + p.text.length) return;
        const again = whole.filter((x) => x.i >= p.i).reduce((n, x) => n + x.text.length, 0);
        now.solid = now.solid.slice(0, Math.max(0, now.solid.length - again));
        [now.at, now.done] = [p.i, now.list[p.i].text !== undefined ? Math.max(0, length - at) : 0];
        return;
      }
      at += p.text.length;
    }
  }

  // --- at the end ---------------------------------------------------------------------------------
  /** Compares the document with what was meant, and puts right what can be put right without a doubt. @param looks the text with its headings and bold words, when those come only now */
  async compared(looks, signal) {
    const { now } = this;
    now.checking = true;
    this.tell(true);
    const found = await now.eye.compare(signal);
    if (looks) found.plain = !(await this.dressed(looks, signal));
    return found;
  }

  /** The typed text is replaced by the same one with its formatting. */
  async dressed(source, signal) {
    const { now, input } = this, text = now.real.trim();
    if (!/[*#`|]|^\s*(?:[-*•]|\d+[.)]) |\]\(/m.test(source)) return true; // there is nothing in it to be seen
    if (now.touched || !same(input.foreground(), now.window) || !(await Promise.resolve(this.again(text)).catch(() => false))) return false;
    if (now.touched || !same(input.foreground(), now.window)) return false;
    await this.agent.insert(source.trim(), signal, {});
    return true;
  }

  // --- what is left --------------------------------------------------------------------------------
  /** Keeps what has not been typed, for when they want him to go on. */
  keep(feed = null) {
    const { now } = this, here = this.remains(), rest = here + (feed ? feed.rest : ''), s = now.list[now.at], stray = now.stray.join('');
    if (!rest.trim() || now.checking) return;
    this.keepLeft({
      rest, ...stateAt(now.list, now.at, !!now.done, now.from), ends: (now.solid + (s?.text !== undefined ? s.text.slice(0, now.done) : '')).slice(-120), stray, wrong: now.stray.length, ...(now.astray && { astray: now.astray }), ...(now.bitten && { bitten: now.bitten }),
      words: wordsIn(rest), app: now.hand.app, title: now.title, at: Date.now(), ...(Object.keys(now.choice).length && { choice: now.choice }), ...(feed && (feed.open || feed.broken) && { cut: true }),
    });
    // The model may still be writing the end of it.
    const mine = this.left;
    if (feed?.open) feed.once('over', () => this.left === mine && this.keepLeft({ ...mine, rest: here + feed.rest, words: wordsIn(here + feed.rest), cut: feed.broken }));
  }
  /** They wanted him to stop at this place: the rest is kept, and nothing went wrong. */
  stays(feed) {
    this.now.checking = false;
    this.keep(feed);
    this.now.checking = true;
  }
  keepLeft(left) {
    this.left = left;
    this.emit('left', left);
  }

  /** What is left, for the model. */
  about() {
    const { left } = this;
    if (!left) return '';
    return `Typed up to “${left.ends.slice(-60).replace(/\s+/g, ' ').trim()}”${left.wrong ? `, and the last ${left.wrong} letters after that are a slip that still has to go` : ''}. ${left.words} words are left; \`live rest\` goes on with them at the cursor, once that stands right after what was typed.${left.astray ? ` ${elsewhere(left.astray)}` : ''}${left.bitten ? ` ${bitten(left.bitten)}` : ''}`;
  }

  /** A press on Bob's own bar is no reason to stop. */
  onBob(p) {
    const { input } = this, id = p && input.windowAt?.(p.x, p.y);
    return !!id && !!input.raw?.buttonDown?.() && input.programOf?.(id)?.pid === process.pid;
  }
}

module.exports = { Pen, elsewhere, bitten, lasts, minutes, sentenceStart };
