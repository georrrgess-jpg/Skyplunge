'use strict';
// What is not typed yet, in other words. He types on while the new ones are being made: they come sentence by sentence,
// each with its facts looked over, and go in behind the one that he is in. A long rest is done in parts at the same time.
// A second wish goes along with the first, and what they said of the whole text also holds for what the model still writes.
const { trouble } = require('../talk/troubles');
const manner = require('../manner');
const { ripe } = require('./feed');
const { units, before, seam, covers, portions, bare } = require('./units');

const SIDE_BY_SIDE = 4;
const WHILE = 900; // letters that are worth a request of their own while the model is still writing
const LEAST = 60; // so few letters of the last sentence are taken back; more of it is finished first
const count = (text) => text.split(/\s+/).filter(Boolean).length;
const plural = (n, one) => `${n === 1 ? `One ${one}` : `${n.toLocaleString('en')} ${one}s`}`;
const words = (n) => `${n.toLocaleString('en')} ${n === 1 ? 'word' : 'words'}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const dialectOnly = (w) => !w.wish && !w.step && !w.sentences?.length && Object.keys(w.choice || {}).join() === 'dialect';

class Reworder {
  /** @param deps { pen, talk, agent, craft: () => makes the new words, see ../text/craft.js, writer: () => the same without any checks, where there is no other, over: (was, is, did) => changes what stands there } */
  constructor(deps) {
    Object.assign(this, deps);
    this.job = null; // the one that is on its way
    this.offer = null; // what he has asked them: { at, yes }
    this.past = []; // how the rest read before each of their wishes: { at, old, … }, for "undo that"
    this.owed = null; // wishes that were on their way when he was stopped: the rest gets them when he goes on
    this.pen.on('end', () => {
      if (this.job && !this.job.only && this.pen.left) this.owed = this.job.wishes;
      this.stop();
    });
    this.pen.on('fed', (text) => this.past.forEach((p) => (p.old += text)));
    this.pen.on('begin', () => {
      const { owed } = this;
      this.owed = this.offer = null;
      this.past = [];
      if (owed?.length && this.pen.now?.goesOn) this.reword(Reworder.joined(owed)).catch(() => {});
    });
  }

  get busy() {
    return !!this.job;
  }
  stop() {
    this.job?.control.abort();
    this.job = null;
  }

  /** @returns { out, bad, kept }, or null when it cannot be done */
  async make(text, w, o) {
    const craft = this.craft?.(), rich = true;
    if (craft?.rework) return craft.rework(text, { wish: w.wish, choice: w.choice, step: w.step, sentences: w.sentences, rich, ...o });
    const writer = this.writer();
    if (!writer) return null;
    const out = await writer.change(text, w.wish || `In ${manner.inWords(w.choice)}`, { rich, signal: o.signal, onCost: o.onCost });
    return out?.trim() ? { out, bad: [], kept: 0 } : null;
  }

  /** A wish, as everything here takes it. @param w their words, or { wish, choice, step, sentences, part: 'rest' | 'last' | 'next' | 'paragraph', back: sentences, said } */
  static wishOf(w) {
    return { wish: '', choice: {}, step: 0, sentences: null, part: 'rest', ...(typeof w === 'string' ? { wish: w } : w) };
  }

  /** How all that is not typed yet reads now. To be called before it is changed. */
  remember() {
    const { pen } = this, { now } = pen;
    if (!now) return;
    const { all, at } = pen.place(), { choice, feed } = now;
    this.past.push({ when: Date.now(), at, old: all.slice(at), choice: { ...choice }, wishes: [...now.wishes], dress: feed?.dress, after: now.after.length });
    if (this.past.length > 12) this.past.shift();
  }
  /** "Undo that": what is still to come reads as it did before their last wish. What is typed already stays, and is not said a second time. */
  takeBack() {
    const { pen, job } = this, { now } = pen, was = this.past.pop();
    if (!was) return { answer: 'You haven’t asked me for a change in this text yet. Say “stop” if I should stop typing.' };
    this.offer = null;
    if (job) this.stop(), job.held.free();
    Object.assign(now, { choice: was.choice, wishes: was.wishes });
    now.after.length = Math.min(now.after.length, was.after);
    if (now.feed) now.feed.dress = was.dress;
    const { all, at, u } = pen.place(), to = u?.begun ? u.to : at, said = all.slice(was.at, to), lead = /^\s*/.exec(was.old)[0];
    // He is in the sentence that he was in then: only what came after it was changed.
    const mere = all.slice(was.at, at), begun = was.old.startsWith(mere), stood = begun ? mere : said;
    const rest = was.old.slice(begun ? mere.length : was.old.startsWith(said) ? said.length : covers(was.old, said));
    pen.replaceFrom(begun ? all.length - at : all.length - to, begun ? rest : stood.trim() && rest && !/^\s/.test(rest) && !/\s$/.test(stood) ? ` ${rest}` : stood ? rest : lead + rest.trimStart());
    pen.answered();
    pen.tell(true);
    return { answer: rest.trim() ? 'Back to the words from before.' : 'All of it is typed already. Say “undo” once I’m done.' };
  }

  /** @returns { answer, usd, failed } once it is done. Until then he types on */
  async reword(said) {
    const w = Reworder.wishOf(said), { pen } = this;
    this.offer = null;
    if (!pen.now) return pen.left ? this.left(w) : { answer: 'Nothing is left to change.' };
    if (!this.craft?.()?.rework && !this.writer() && !dialectOnly(w)) return { answer: 'I can’t reword text just now.' };
    const { now } = pen;
    pen.answered();
    this.remember();
    if (['last', 'back'].includes(w.part)) return this.again(w);
    if (w.part === 'ending') return this.closing(w);
    const all = w.part === 'all';
    if (all) w.part = 'rest';
    const whole = w.part === 'rest', upto = pen.place().at;
    if (all) this.stood(w, upto);
    if (whole) {
      now.choice = { ...now.choice, ...w.choice };
      now.wishes.push({ ...w, upto });
      if (now.feed && w.choice?.dialect) now.feed.dress = (t) => manner.swap(t, w.choice.dialect).text;
    }
    if (whole && dialectOnly(w) && !this.job) {
      const did = this.dialect(w.choice.dialect, upto);
      if (did) return did;
    }
    return this.run(w, this.span(w.part));
  }

  /** Which sentences are meant by "the next one" and "this paragraph": { count, skip } for pen.ahead() */
  span(part) {
    if (part === 'next') return { count: 1 };
    if (!/paragraph/.test(part)) return {};
    const { all, units: list, u } = this.pen.place(), start = u ? (u.begun ? u.i + 1 : u.i) : list.length;
    let n = 0, from = start;
    if (part !== 'paragraph') while (from < list.length && !(from && /\n/.test(all.slice(list[from - 1].to, list[from].from)))) from++;
    while (list[from + n] && (!n || !/\n/.test(all.slice(list[from + n - 1].to, list[from + n].from)))) n++;
    return { count: n, skip: from - start };
  }

  /** The last sentence of all, which is not here yet. */
  async closing(w) {
    const { pen } = this;
    while (pen.now?.feed?.open || (this.job && pen.now)) await new Promise((r) => setTimeout(r, 60));
    if (!pen.now) return { answer: '' };
    const { units: list, u } = pen.place(), from = u ? (u.begun ? u.i + 1 : u.i) : list.length;
    return from >= list.length ? this.ending(w) : this.run(w, { count: 1, skip: list.length - 1 - from });
  }

  /** The spelling and the words of a dialect need no model, where the grammar is the same. @returns null when they are not enough */
  dialect(key, upto) {
    const { pen } = this, rest = pen.remains(), made = manner.swap(rest, key), name = manner.dialectOf(key)?.name || manner.say(key);
    upto += /^[\p{L}\p{N}'’-]*/u.exec(pen.all().slice(upto))[0].length; // the word that he is in counts as written
    if (made.how === 'whole') return null;
    const stood = pen.all().slice(0, upto), other = manner.swap(stood, key).text;
    pen.respell((t) => manner.swap(t, key).text);
    if (made.how === 'pairs' && made.open.length && this.craft?.()?.rework) return null; // some words depend on the sense
    if (other !== stood) {
      this.ask((did) => this.over(did.source.slice(0, upto), manner.swap(did.source.slice(0, upto), key).text, did));
      return { answer: `${name} from here on. Shall I change what stands there too?`, asks: true };
    }
    return { answer: `${name} from here on.` };
  }

  /** Something that a "yes" within the next half minute does, once the typing is over or right away. */
  ask(go) {
    this.offer = { at: Date.now(), yes: () => this.later(go) };
  }
  /** After the last letter: only one place at a time can be written at. */
  later(go) {
    const { now } = this.pen;
    if (now) now.after.push(go);
    else if (this.did) return go(this.did);
    return null;
  }

  // --- where he is in the text ------------------------------------------------------------------------
  /** Does something to the rest although it is just being reworded. What was asked for is asked for again after it. */
  async between(change) {
    const { job } = this;
    if (!job) return change();
    const { wishes } = job;
    this.stop();
    job.held.free();
    const did = change();
    if (!job.only && this.pen.now) this.run(Reworder.joined(wishes), {}).catch(() => {});
    return did;
  }

  /** Leaves a sentence or a paragraph out. */
  drop({ part, unit }) {
    this.remember();
    return this.between(() => {
      const { pen } = this, { all, at, units: list, u } = pen.place(), from = u ? (u.begun ? u.i + 1 : u.i) : list.length, apart = (i) => i > 0 && /\n/.test(all.slice(list[i - 1].to, list[i].from));
      let a = from, b;
      if (part === 'stood') {
        // The paragraph he is in, or the one before when he has not begun another: what stands of it is taken back, and the rest of it goes.
        let i = u?.begun ? u.i : from - 1;
        if (i < 0) return { answer: 'Nothing stands there yet.' };
        const whole = unit === 'paragraph';
        // Of a sentence that has hardly begun nobody says such a thing: it is about the one before.
        if (!whole && u?.begun && u.begun < 12 && i) i--;
        for (b = i + 1; whole && b < list.length && !apart(b); ) b++;
        while (whole && i > 0 && !apart(i)) i--;
        const first = list[i].from, last = b, hardly = !whole && u?.begun && i < u.i;
        pen.steer('back', { value: 1, unit: whole ? 'paragraph' : 'sentence', least: u?.begun && !hardly ? 1 : hardly ? 12 : 3, then: () => this.without(first, pen.place().units, last) });
        return { answer: `I’ll take that ${whole ? 'paragraph' : 'sentence'} out.` };
      }
      if (part === 'last') {
        b = list.length;
        a = b - 1;
        if (unit === 'paragraph') while (a > 0 && !apart(a)) a--;
      } else {
        if (unit === 'paragraph') while (a < list.length && !apart(a)) a++;
        b = a + 1;
        if (unit === 'paragraph') while (b < list.length && !apart(b)) b++;
      }
      if (a < from || a >= list.length) return { answer: part === 'last' ? 'I’m in it already. Say “delete the last paragraph” to take it out.' : 'Nothing comes after this.' };
      const said = all.slice(list[a].from, list[a].to).replace(/[*#`]/g, '').trim().split(/\s+/);
      this.without(a ? Math.max(at, list[a - 1].to) : at, list, b);
      return { answer: `Left out: “${said.slice(0, 6).join(' ')}${said.length > 6 ? ' …' : ''}”` };
    });
  }
  /** Takes out what stands from a place up to one of the sentences. The wider gap of the two stays. */
  without(from, list, end) {
    const { pen } = this, { all, at } = pen.place(), last = list[end - 1]?.to ?? all.length, before = /^\s*/.exec(all.slice(from))[0], after = /^\s*/.exec(all.slice(last))[0], rest = all.slice(last + after.length);
    pen.replaceFrom(all.length - Math.max(at, from), rest ? ((before.match(/\n/g) || []).length > (after.match(/\n/g) || []).length ? before : after) + rest : '');
    pen.tell(true);
  }

  /** Stops after this sentence or this paragraph, and keeps what comes then. */
  until(unit) {
    this.remember();
    const { pen, job } = this, { all, units: list, u } = pen.place();
    let n = 1;
    if (unit === 'paragraph' && u) while (list[u.i + n] && !/\n/.test(all.slice(list[u.i + n - 1].to, list[u.i + n].from))) n++;
    if (job) this.stop(), job.held.free(), job.only || (this.owed = job.wishes);
    return { answer: pen.until(n) ? `I’ll stop after this ${unit === 'paragraph' ? 'paragraph' : 'sentence'}.` : 'Nothing comes after this.' };
  }

  /** One more sentence, behind the one that he is in. @param what "one sentence about parking"  @param where 'end': behind the last one of all */
  async add(what, where = '') {
    const { pen } = this, writer = this.writer(), end = where === 'end';
    if (!writer) return { answer: 'I can’t write that just now.' };
    while ((this.job || (end && pen.now?.feed?.open)) && pen.now) await new Promise((r) => setTimeout(r, 60));
    if (!pen.now) return { answer: '' };
    this.remember();
    const here = pen.place(), next = here.u ? (here.u.begun ? here.u.i + 1 : here.u.i) : here.units.length, held = pen.ahead({ count: 0, skip: end ? here.units.length - next : 0 }), { all, units: list } = pen.place(), last = list.filter((x) => x.to <= held.stands.length).at(-1), item = last && /^\s*(?:[-*•])\s/.exec(all.slice(last.from, last.to))?.[0];
    const job = (this.job = { control: new AbortController(), wishes: [], only: true, held, usd: 0 });
    pen.emit('moment');
    try {
      const signal = this.signal(job.control), near = before(held.stands, 3) || held.tail.trim().slice(0, 300);
      const out = await writer.change(near, `Write only ${what}, to stand right after this text and ${end ? 'end it' : 'before what follows'}. Give nothing but that, and do not repeat the text.`, { rich: true, signal, onCost: this.bill() });
      const text = out && seam(held.stands, out.trim().replace(/^[-*•]\s+/, ''), 'A');
      if (signal.aborted) return { answer: '' };
      // The whole text again, with something added to it, is not what goes in here.
      const fresh = text && bare(text).startsWith(bare(near)) ? text.slice(near.length).trim() : text;
      if (!fresh?.trim()) return { answer: 'I couldn’t think of anything that fits there.' };
      return held.give(`${item ? `\n${item}` : /\n\s*$/.test(held.stands) || !held.stands.trim() || /\s$/.test(held.stands) ? '' : ' '}${fresh}`) ? { answer: 'Added.' } : { answer: '' };
    } catch (e) {
      return job.control.signal.aborted || e.code === 'aborted' ? { answer: '' } : { answer: trouble(e) };
    } finally {
      held.free();
      if (this.job === job) this.job = null;
      pen.emit('moment');
    }
  }

  static finds(word) {
    return new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
  }
  /** Whether such a word is in the text at all. */
  knows(word) {
    return !!this.pen.now && Reworder.finds(word).test(this.pen.all());
  }
  /** Another word for one of the text, in what is still to come and, once that is typed, in what stands there. */
  word({ was, is }) {
    const { pen } = this, { now } = pen, here = pen.place(), upto = here.at + /^[\p{L}\p{N}'’-]*/u.exec(here.all.slice(here.at))[0].length, like = (m) => (/^\p{Lu}{2,}$/u.test(m) ? is.toUpperCase() : /^\p{Lu}/u.test(m) ? cap(is) : is), swap = (t) => t.replace(Reworder.finds(was), like);
    this.remember();
    const old = now.feed?.dress, stands = Reworder.finds(was).test(pen.all().slice(0, upto));
    return this.between(() => {
      pen.respell(swap);
      if (now.feed) now.feed.dress = (t) => swap(old ? old(t) : t);
      if (stands) this.later((did) => this.over(did.source.slice(0, upto), swap(did.source.slice(0, upto)), did));
      return { answer: stands ? `“${is}” from here on, and where it stands already once I’m done.` : `“${is}” from here on.` };
    });
  }

  /** "The same for all of it": what they have chosen for the rest, also for what stands there. */
  same() {
    const { now } = this.pen, all = now.wishes;
    if (!all.length) return { answer: 'How should it read?' };
    this.stood(Reworder.joined(all), Math.max(...all.map((w) => w.upto)));
    return { answer: 'First the rest, then what stands there already.' };
  }

  /** Several wishes as one. */
  static joined(all) {
    if (all.length === 1) return all[0];
    return {
      part: 'rest', wish: [...new Set(all.map((x) => x.wish).filter(Boolean))].join('. Also: '), choice: Object.assign({}, ...all.map((x) => x.choice)), step: all.findLast((x) => x.step)?.step || 0,
      sentences: [...new Set(all.flatMap((x) => x.sentences || []))],
    };
  }

  // --- the work itself ---------------------------------------------------------------------------------
  /** Takes the last sentence back, or some more of them, and types others. */
  async again(w) {
    const { pen } = this, { all, units: list, u, at } = pen.place(), n = w.back || 1;
    // Hardly begun, so the one before is meant.
    const here = u?.begun && (n > 1 || u.begun >= (w.least || 12)) ? u.i : (u ? u.i : list.length) - 1, from = Math.max(0, here - n + 1);
    if (here < 0 || !at) return this.run(w, { count: 1 });
    const text = all.slice(list[from].from, list[here].to), running = this.job && !this.job.only;
    // The new words are asked for while the old ones are being taken away.
    const first = running || w.then === 'rest' ? null : this.start(w, text, { before: before(all.slice(0, list[from].from)) });
    return new Promise((resolve, reject) => {
      const over = () => resolve({ answer: '' });
      pen.once('end', over);
      const then = () => {
        pen.off('end', over);
        const p = pen.place(), to = running || w.then === 'rest' ? {} : { count: Math.max(1, here - (p.u?.i ?? 0) + 1) };
        this.run({ ...w, part: running ? 'rest' : 'last' }, to, first && { text, first }).then(resolve, reject);
      };
      pen.steer('back', { value: here - from + 1, least: u?.begun && here === u.i ? 1 : 4, then });
    });
  }

  signal(mine) {
    return this.talk.stopped ? AbortSignal.any([this.talk.stopped.signal, mine.signal]) : mine.signal;
  }

  /** Asks for one piece of text right away; what comes of it is waited for later. */
  start(w, text, around) {
    const control = new AbortController(), one = { control, usd: 0, pieces: [], told: null };
    one.done = this.make(text, w, { signal: this.signal(control), around, onCost: this.bill((usd) => (one.usd += usd)), onPiece: (t) => (one.pieces.push(t), one.told?.()) }).then((made) => ({ made }), (error) => ({ error }));
    return one;
  }
  /** What a request costs belongs to the session that asked for it, however late the bill comes. */
  bill(also) {
    const { talk } = this, by = talk.by || null, session = this.agent.thrift?.session;
    return (usd, kind) => {
      also?.(usd);
      talk.addCost?.(usd, true, by, kind, session);
    };
  }

  /** @param ready the same text has been asked for already: { text, first } */
  async run(w, where, ready = null) {
    const { pen } = this, was = this.job;
    const held = pen.ahead(where);
    if (!held || (!held.text.trim() && !held.writes())) {
      held?.free();
      ready?.first.control.abort();
      return w.part === 'rest' ? this.ending(w) : { answer: 'Nothing comes after that.' };
    }
    // The one that is on its way has the same text in its hands.
    was?.control.abort();
    const all = was ? [...was.wishes, w] : [w], job = (this.job = { control: new AbortController(), wishes: all, only: !held.open, usd: 0, held, was: '', is: '', kept: 0, failed: 0, bad: [] });
    const one = Reworder.joined(all);
    pen.emit('moment');
    try {
      const { dialect } = pen.now.choice; // the one that holds for this text, also when this wish is about something else
      await this.parts(job, dialect ? { ...one, choice: { dialect, ...one.choice } } : one, ready);
    } catch (e) {
      job.error = e;
    }
    const gone = this.job !== job && pen.now, current = this.job === job;
    job.control.abort();
    if (current) this.job = null;
    held.free();
    pen.emit('moment');
    if (gone && !job.error) return { answer: '', usd: job.usd };
    if (job.error && (job.error.code === 'aborted' || job.error.name === 'AbortError' || !current)) return { answer: '', usd: job.usd };
    if (job.error) return { answer: `${job.is ? 'Only the first part is changed.' : 'The text is as it was.'} ${trouble(job.error)}`, usd: job.usd, failed: true };
    return { ...this.told(job, one, w), usd: job.usd };
  }

  async parts(job, w, ready) {
    const { held } = job, { pen } = this, signal = this.signal(job.control), row = [];
    let pending = held.text, stands = held.stands, running = 0, wake = null;
    const poke = () => wake?.();
    held.held.grows = (text) => ((pending += text), poke());
    pen.now.feed?.once('over', poke);
    const later = (from) => row.slice(from).map((p) => p.old).join('') + pending;
    const begin = (old, near) => {
      const text = old.trim(), part = { old, lead: /^\s*/.exec(old)[0], tail: /\s*$/.exec(old)[0], buffer: '', sent: 0, over: false };
      if (!text) return void row.push(Object.assign(part, { over: true, made: { out: '', bad: [], kept: 0 } }));
      running++;
      const mine = ready?.text === text && !row.length ? ready.first : this.start(w, text, near);
      if (ready && mine !== ready.first && !row.length) ready.first.control.abort();
      row.push(part);
      const comes = () => ((part.buffer = mine.pieces.join('')), poke());
      mine.told = comes;
      comes();
      signal.addEventListener('abort', () => mine.control.abort(), { once: true });
      mine.done.then(({ made, error }) => {
        running--;
        job.usd += mine.usd;
        Object.assign(part, { over: true, made, error });
        poke();
      });
    };
    /** As much of a part as may be typed by now. */
    const hand = (part, i) => {
      if (part.over && !part.final) {
        const { made } = part, out = made?.out ? made.out.trim() : '';
        if (part.error) throw part.error;
        if (!out && part.old.trim()) {
          // It could not be done: the old words, behind those that are new.
          job.failed++;
          part.buffer = part.buffer.trimEnd() + part.old.slice(part.lead.length + covers(part.old.trim(), part.buffer));
        } else if (out.startsWith(part.buffer.trimEnd())) part.buffer = out;
        else if (!part.sent) part.buffer = out;
        else part.buffer = part.buffer.slice(0, part.sent) + out.slice(covers(out, part.buffer.slice(0, part.sent)));
        part.buffer = part.buffer.trimEnd();
        part.final = true;
        job.bad.push(...(made?.bad || []));
        job.kept += made?.kept === 'all' ? units(part.old).length : Number(made?.kept) || 0;
      }
      const to = part.final ? part.buffer.length : ripe(part.buffer.trimEnd(), { whole: true, singly: pen.now.singly });
      if (to > part.sent || part.final) {
        const first = !part.sent, piece = part.buffer.slice(part.sent, to), fits = first ? seam(stands, piece, part.old) : piece;
        const text = (first && fits ? part.lead : '') + fits + (part.final && (held.tail || i < row.length - 1) ? '' : part.final ? part.tail : '');
        part.sent = to;
        const left = part.final ? '' : part.old.trimEnd().slice(part.lead.length + covers(part.old.trim(), part.buffer.slice(0, to)));
        if (!held.give(text, left + later(i + 1))) return false;
        stands += text;
      }
      return true;
    };
    for (let at = 0; ; ) {
      if (signal.aborted || !held.alive) throw Object.assign(new Error('given up'), { code: 'aborted' });
      while (running < SIDE_BY_SIDE && pending && (!held.writes() || pending.length >= WHILE)) {
        const [next, ...rest] = held.writes() || pending.length > 2400 ? portions(pending) : [pending];
        const past = row.length ? row.map((p) => p.old).join('') : '';
        pending = rest.join('');
        begin(next, { before: before(past || held.stands), after: pending.trim() ? units(pending).slice(0, 1).map((u) => pending.slice(u.from, u.to)).join('') : held.tail.trim().slice(0, 300) });
      }
      const waits = new Promise((resolve) => (wake = resolve));
      while (at < row.length) {
        if (!hand(row[at], at)) break;
        if (!row[at].final) break;
        job.was += row[at].old;
        job.is += row[at].lead + row[at].buffer;
        at++;
      }
      if (at === row.length && !pending && !held.writes()) return;
      if (at === row.length && pending && !held.writes()) continue;
      await Promise.race([waits, new Promise((r) => signal.addEventListener('abort', r, { once: true }))]);
    }
  }

  /** The wish came when he was in the last sentence. */
  async ending(w) {
    const { pen } = this, { all, u } = pen.place();
    if (!u) return { answer: pen.now.wishes.length ? 'That was all of it already.' : 'Nothing is left to change.' };
    if (u.begun && u.begun < LEAST && u.kind === 'sentence') return this.again({ ...w, part: 'last', least: 1 });
    this.ask(async (did) => {
      const last = units(did.source).at(-1), was = did.source.slice(last.from, last.to);
      const made = await this.make(was, w, { signal: this.signal(new AbortController()), around: { before: before(did.source.slice(0, last.from)), after: '' }, onCost: this.bill() }).catch(() => null);
      return made?.out ? this.over(was, made.out.trim(), did) : null;
    });
    return { answer: all ? 'That was the last sentence. Shall I change it?' : '', asks: true };
  }

  /** What stands there already, said the same way, once the rest is typed. */
  stood(w, upto) {
    return this.later(async (did) => {
      const was = did.source.slice(0, upto ?? did.source.length).trim();
      if (!was) return null;
      const made = dialectOnly(w) ? { out: manner.swap(was, w.choice.dialect).text } : await this.make(was, w, { signal: this.signal(new AbortController()), around: { before: '', after: '' }, onCost: this.bill() }).catch(() => null);
      return made?.out && bare(made.out) !== bare(was) ? this.over(was, made.out.trim(), did) : null;
    });
  }

  /** What came of it, as it was measured. */
  told({ was, is, kept, failed, bad, only }, w, last) {
    if (!is.trim() || (failed && is.trim() === was.trim())) return { answer: 'I couldn’t change it like that. The text is as it was.' };
    const [a, b] = [count(was), count(is)], what = only ? 'It' : 'The rest';
    let answer = only && ['last', 'back'].includes(last.part) ? 'I said that another way.' : b < a * 0.9 ? `${what} is shorter now: ${words(b)} instead of ${a.toLocaleString('en')}.` : b > a * 1.12 ? `${what} is longer now: ${words(b)} instead of ${a.toLocaleString('en')}.` : `${what} is changed.`;
    const measured = Object.keys(w.choice || {}).length ? manner.tells(w.choice, was, is)?.said : '';
    if (measured) answer = measured;
    if (kept || failed) {
      const n = kept || 0, all = units(was).length;
      answer = n >= all ? 'I left it in the old words: others would have changed a fact.' : n ? `${answer} ${plural(n, 'sentence')} ${n === 1 ? 'is' : 'are'} still the old ${n === 1 ? 'one' : 'ones'}, or a fact would have been lost.` : `${answer} A part of it is still as it was.`;
    }
    // What the check says of it is meant for the model, so here it stands in words for them.
    const wrong = measured ? null : bad.find((x) => x.what === 'language') || bad.find((x) => x.what === 'length'), short = w.choice?.length === 'shorter' || /\b(?:short|brief|concise|half)/i.test(w.wish);
    if (wrong?.what === 'length' && b !== a) answer = `${what} is only a little ${b < a ? 'shorter' : 'longer'} now: ${words(b)} instead of ${a.toLocaleString('en')}.`;
    else if (wrong?.what === 'length') answer = `${what} came out as ${short ? 'long' : 'short'} as before.`;
    else if (wrong) answer += ' It may not all be in the language you want.';
    return { answer };
  }

  // --- a text that waits after a stop ------------------------------------------------------------------
  async left(w) {
    const { pen } = this, { left } = pen, all = left.ends + left.rest, at = left.ends.length, list = units(all), u = list.findIndex((x) => x.to > at);
    const from = u < 0 ? all.length : list[u].from >= at ? at : list[u].to, head = all.slice(at, from), rest = all.slice(from);
    if (!rest.trim()) return { answer: 'Only the sentence that I was in is left.' };
    const put = (text) => pen.left === left && (pen.keepLeft({ ...left, rest: head + text, words: count(head + text), choice: { ...left.choice, ...w.choice } }), true);
    if (dialectOnly(w)) {
      const made = manner.swap(rest, w.choice.dialect);
      if (made.how === 'table' || !this.craft?.()?.rework) return put(made.text) ? { answer: `The rest is in ${manner.dialectOf(w.choice.dialect).name} now. Say “type the rest” to go on.` } : { answer: '' };
    }
    if (!this.craft?.()?.rework && !this.writer()) return { answer: 'I can’t reword text just now.' };
    this.stop();
    const job = (this.job = { control: new AbortController(), wishes: [w], only: false });
    let usd = 0;
    try {
      const signal = this.signal(job.control), lead = /^\s*/.exec(rest)[0], made = await this.make(rest.trim(), w, { signal, around: { before: before(all.slice(0, from)), after: '' }, onCost: this.bill((n) => (usd += n)) });
      if (signal.aborted) return { answer: '', usd };
      if (!made?.out?.trim()) return { answer: 'I couldn’t change it like that. The text is as it was.', usd };
      const out = lead + seam(all.slice(0, from), made.out, rest);
      if (!put(out)) return { answer: 'By then it was typed already.', usd };
      return { ...this.told({ was: rest, is: out, kept: made.kept === 'all' ? units(rest).length : made.kept || 0, failed: 0, bad: made.bad || [] }, w, w), usd };
    } catch (e) {
      if (job.control.signal.aborted || e.code === 'aborted') return { answer: '', usd };
      return { answer: `The text is as it was. ${trouble(e)}`, usd, failed: true };
    } finally {
      if (this.job === job) this.job = null;
      pen.emit('moment');
    }
  }
}

module.exports = { Reworder, dialectOnly };
