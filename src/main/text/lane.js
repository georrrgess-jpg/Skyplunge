'use strict';
// "Highlight and ask": what somebody says about the text they have selected, from the sentence to
// the new words in its place. Each step looks whether it may still go on: a stop, another
// window or a key pressed meanwhile, and the text stays as it is.
const { understand, followUp, onCard, onReading } = require('./wishes');
const { fit, core, letters } = require('./fit');
const { unmarked, squash } = require('./marks');
const { title } = require('../undo/tell');

const FRESH_MS = 5 * 60e3; // so long "shorter" is about what he has just changed
const MOST_CHANGED = 16000, MOST_ASKED = 60000; // letters
const SPOKEN = 270; // an answer longer than this goes on in the card

const NO = {
  password: 'That’s a password, so I leave it alone.',
  private: 'That’s private, so I don’t read it.',
  vault: 'That’s your password manager, so I don’t read anything there.',
};
const CARD = { explain: 'Explained', 'sum up': 'In short', mean: 'What it means', define: 'Definition', true: 'Is it true?', tone: 'What I think', tongue: 'The language', translate: 'Translation' };
const same = (a, b) => squash(a) === squash(b);

/** What it was like before has to be known before it is changed, which some changes are quick enough to overtake. */
const soon = (before) => Promise.race([before, new Promise((r) => setTimeout(r, 400))]);

class Lane {
  /** @param deps { talk, agent, selected, writer, reader, card, copy(text, html), undo: () => the journal and watch of ../parts/undo or null, newer: (time) => whether something was drawn since, which they mean then } */
  constructor(deps) {
    Object.assign(this, deps);
    this.last = null; // the text he has just changed
    this.told = null; // the one he has just said something about
    this.agent.on('begin', () => (this.last = this.told = null)); // from then on "shorter" is about that job
  }

  // ------------------------------------------------------------------ who it is for ---
  /** How many requests ago that was. While somebody still speaks theirs is not counted yet. */
  since(x) {
    return (this.talk.request || 0) - (x?.request || 0);
  }

  recent(x, most) {
    return !!x && Date.now() - x.at < FRESH_MS && this.since(x) <= most;
  }

  /** While he reads, or a card is up. */
  control(text, { wasAsked }) {
    const { reader, card } = this;
    if (wasAsked) return null;
    const go = reader.active || reader.kept ? onReading(text) : null;
    if (go && (reader.active ? reader.fresh || ['on', 'stop', 'start'].includes(go) : go === 'on' && this.recent(this.reading, 2))) return { care: 'now', run: () => this.steer(go) };
    const what = card.shown && !card.now.busy && this.recent(this.shown, 2) ? onCard(text) : null;
    if (what === 'replace' && !card.now.replace) return null;
    return what ? { care: 'soon', run: () => this[what === 'copy' ? 'copyCard' : what === 'close' ? 'closeCard' : 'replaceCard']() } : null;
  }

  /** "Shorter", "go back to the original", right after it. */
  follow(text, { running, wasAsked }) {
    if (running || wasAsked) return null;
    const last = this.recent(this.last, 3) ? this.last : null;
    const told = this.recent(this.told, 1) ? this.told : null;
    if (!last && !told) return null;
    const f = followUp(text);
    if (!f || this.newer?.(Math.max(last?.at || 0, told?.at || 0))) return null;
    if (told && (!last || told.at > last.at)) return f.do === 'tweak' && !(told.s.editable ? /\b(?:it|this|that|these|those|selected|highlighted)\b/i : /\b(?:this|that|these|those|selected|highlighted)\b/i).test(text) ? { care: 'certain', run: () => this.answer(told.s, { do: 'ask', about: told.about, wish: f.wish, to: f.to || told.to, before: told }) } : null;
    if (!last) return null;
    const done = this.talk.last; // by a command of its own since
    if (done?.at > last.at) {
      if (!/^\W*(?:\w+\W+)?undo\b/i.test(done.text) || done.steps?.length !== 1) return null;
      last.undone = true;
    } else if (f.do === 'again' && !this.recent(last, 1)) return null; // something else came in between
    return { care: 'certain', run: () => this.goOn(last, f, text) };
  }

  begin(text, { running, wasAsked }) {
    if (running || wasAsked) return null;
    const w = understand(text);
    if (!w || this.talk.understand(text).complete) return null; // a program's own command does it, such as a list in a document
    return { care: w.do === 'read' ? 'soon' : 'certain', run: () => this.start(w) };
  }

  // -------------------------------------------------------------------- doing it ---
  /** Runs with a signal that every stop sets off, and counts as busy, so that "stop" is heard at once. */
  async during(work) {
    const { talk, agent } = this;
    this.current?.abort(); // one text at a time: "no, more formal" while he is still writing means that instead
    const mine = (this.current = new AbortController()), signal = AbortSignal.any([talk.stopped.signal, mine.signal]);
    talk.busy = (talk.busy || 0) + 1;
    try {
      return await work(signal);
    } catch (e) {
      if (signal.aborted) return true;
      if (e.refused) return { answer: 'Okay, I won’t.' };
      talk.fail(e, talk.by);
      return true;
    } finally {
      talk.busy--;
      if (!signal.aborted && !agent.running && ['thinking', 'acting'].includes(talk.state)) talk.setState('ready');
    }
  }

  start(w) {
    return this.during(async (signal) => {
      const since = Date.now();
      const s = await this.selected.take({ write: w.do === 'change', signal });
      if (signal.aborted) return true;
      if (!s) return w.do === 'read' ? this.readLast() : null; // nothing is selected, so it means something else
      if (s.no) return w.do === 'ask' ? null : { answer: NO[s.no] };
      s.since = since;
      if (w.do === 'read') return this.read(s.text);
      if (w.do === 'ask') return this.tell(s, w, signal);
      return this.change(s, w, signal);
    });
  }

  /** The new words from the model, or from here when it is only about capitals. */
  async words(w, o, signal) {
    const { talk, writer } = this;
    if (w.local) return letters(o.text, w.local);
    if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
    if (!(await this.agent.withinBudget()) || signal.aborted) return undefined;
    return writer.change(o.text, w.wish, { ...o, signal, onCost: (usd, kind) => talk.addCost(usd, true, talk.by || null, kind) });
  }

  async change(s, w, signal) {
    const { talk } = this, { words } = core(s.text);
    if (words.length > MOST_CHANGED) return { answer: 'That’s too much for one go. Select a few pages at a time.' };
    const rich = !!s.rich && !w.local && !!(s.marks || w.shape);
    if (s.editable) await this.allowed(s);
    if (signal.aborted) return true;
    talk.emit('caption', { kind: 'clear' });
    talk.setState('thinking', w.doing);
    const before = this.mark(s.win);
    const source = rich && s.marks ? core(s.marks).words : words;
    const out = await this.words(w, { text: source, rich }, signal);
    if (out === undefined || signal.aborted) return true;
    if (!out) return { answer: 'I can’t do that with this text, so I left it as it is.' };
    if (out.trim() === source) return { answer: 'It’s fine the way it is, so I left it.', known: 'The selected text needed no change.' };
    await soon(before);
    const last = { s, old: s.text, source, rich, out, wishes: [w.wish], done: w.done, to: w.to, before, request: talk.request };
    return this.land(last, signal);
  }

  /** Those who want to be asked about everything are asked about this too. */
  async allowed(s) {
    if (this.agent.settings.get('approval') !== 'always') return;
    await this.agent.vet(`Changing the selected text in ${title(s.win.title)}`);
    s.since = Date.now();
  }

  /** Puts his last version in the place of what is selected now, or in the card. */
  async land(last, signal) {
    const { s } = last, put = this.moved(s) ? null : fit(s, last.out, last);
    this.told = null;
    this.last = Object.assign(last, { at: Date.now(), request: this.talk.request, win: s.win, told: s.told, now: put?.now ?? last.out, inPlace: false, undone: false });
    const landed = !!put && (await this.selected.replace(s, put, { since: s.since, signal }));
    if (!landed) {
      if (signal?.aborted) return true;
      this.openCard({ title: nameOf(last), text: last.out, replace: s.editable !== false && !!put });
      return { answer: s.editable !== true && !last.wrote ? 'Here it is.' : 'I couldn’t be sure of the place, so here it is to copy.', known: `The new version of the text is in a card on the screen, not in the document. They asked: ${last.wishes.at(-1)}` };
    }
    this.landed(last);
    this.card.hide();
    return { answer: last.done, known: `Changed the text they had selected in ${title(s.win.title)}, as they asked: ${last.wishes.at(-1)}`, mood: 'happy' };
  }

  /** Whether Bob himself has done something else since, which where nothing can be told may have moved the selection. */
  moved(s) {
    return !s.told && (this.agent.running || this.talk.last?.at > s.since);
  }

  landed(last) {
    Object.assign(last, { at: Date.now(), inPlace: true, wrote: true, undone: false });
    this.note(last);
  }

  /** "Shorter" and the like: the old text back, and the next version in its place, so that one undo still brings the old one. */
  goOn(last, f, text) {
    return this.during(async (signal) => {
      const { talk, selected } = this;
      // They may have selected something else since, and mean that.
      const w = understand(text);
      if (w?.do === 'change' && (selected.changed(last.win) || selected.touchedSince(last.at))) {
        const since = Date.now(), s = await selected.take({ write: true, signal });
        if (signal.aborted) return true;
        if (s?.no) return { answer: NO[s.no] };
        if (s && !same(s.text, last.now)) return this.change(Object.assign(s, { since }), w, signal);
      }
      if (last.inPlace) {
        const still = await selected.still(last);
        await this.allowed(last.s);
        if (signal.aborted) return true;
        if (still) last.at = Math.max(last.at, last.s.since); // pressing "yes" was no change
      }
      if (f.do === 'original') return this.original(last, signal);
      talk.emit('caption', { kind: 'clear' });
      talk.setState('thinking', f.doing);
      const again = f.do === 'again', wish = again ? last.wishes.at(-1) : f.wish;
      const out = await this.words({ wish }, { text: last.out, original: last.source, before: again ? [] : last.wishes, again, rich: last.rich }, signal);
      if (out === undefined || signal.aborted) return true;
      if (!out) return { answer: 'I can’t do that with this text, so I left it as it is.' };
      if (out.trim() === last.out.trim()) return { answer: 'It’s that already, so I left it.' };
      const next = { ...last, out, wishes: again ? last.wishes : [...last.wishes, wish].slice(-6), done: f.done, to: f.to || last.to };
      if (last.inPlace && !last.undone) {
        if (!(await selected.undo(last, signal))) {
          if (signal.aborted) return true;
          this.last = Object.assign(next, { at: Date.now(), request: talk.request, inPlace: false });
          this.openCard({ title: nameOf(next), text: out });
          return { answer: 'I couldn’t be sure of the place, so here it is to copy.', known: 'The next version of the text is in a card on the screen.' };
        }
        next.s = { ...last.s, since: Date.now() };
      } else if (last.undone) {
        // Their own text is back. Whether it is still selected as well shows only by looking.
        const since = Date.now(), s = await selected.take({ write: true, signal });
        if (signal.aborted) return true;
        next.s = s && !s.no && same(s.text, last.old) ? { ...s, since } : { ...last.s, editable: false };
      } else {
        // It is in the card, and there it stays.
        this.last = Object.assign(next, { at: Date.now(), request: talk.request });
        this.openCard({ title: nameOf(next), text: out, replace: !last.wrote && !!this.card.now?.replace });
        return { answer: 'Here it is.', known: 'The next version of the text is in the card.' };
      }
      return this.land(next, signal);
    });
  }

  async original(last, signal) {
    if (last.undone) return { answer: 'It’s your own text already.' };
    if (!last.inPlace && !last.wrote) return { answer: 'I never changed it, so it’s still there as it was.' };
    if (last.inPlace && (await this.selected.undo(last, signal))) {
      Object.assign(last, { undone: true, at: Date.now(), request: this.talk.request });
      last.s = { ...last.s, since: Date.now() };
      this.forget(last);
      return { answer: 'It’s your own text again.', known: 'Brought the original text back.' };
    }
    if (signal.aborted) return true;
    this.openCard({ title: 'Your own text', text: last.old.trim(), plain: true });
    return { answer: 'I couldn’t be sure of the place, so here’s your own text to copy.', known: 'The original text is in a card.' };
  }

  // -------------------------------------------------------------- saying something ---
  answer(s, w) {
    return this.during((signal) => this.tell(s, w, signal));
  }

  async tell(s, w, signal) {
    const { talk, agent, writer } = this, words = core(s.text).words, by = talk.by || null;
    if (words.length > MOST_ASKED) return { answer: 'That’s too long for me in one go. Select a part of it.' };
    if (!agent.running) agent.halted = false;
    if (!(await agent.withinBudget()) || signal.aborted) return true;
    talk.emit('caption', { kind: 'clear' });
    talk.setState('thinking', { true: 'Checking it', translate: 'Translating it', 'sum up': 'Summing it up' }[w.about] || 'Reading it');
    const translating = w.about === 'translate', name = translating && w.to ? `In ${w.to}` : CARD[w.about];
    // A new version can go in the place of the text, an answer about it can't.
    const replace = translating && s.editable !== false && !s.sheet;
    let said = 0, open = false, quiet = false;
    const { epoch, request } = talk, on = () => !signal.aborted && epoch === talk.epoch;
    const hush = () => (quiet = true);
    talk.on('hearing', hush);
    try {
      const out = await writer.tell(words, w.wish, {
        about: w.about, to: w.to, before: w.before, signal, onCost: (usd, kind) => talk.addCost(usd, true, by, kind),
        onText: (t) => {
          if (!on()) return;
          if (!open && (translating || t.length > SPOKEN)) open = true;
          if (open) this.openCard({ title: name, text: t, busy: true, replace });
          else talk.emit('caption', { kind: 'stream', text: t });
        },
        onSentence: (t, first) => {
          if (!on() || quiet || said > SPOKEN * 0.8) return;
          talk.emit('speak', { text: t, more: !first });
          said += t.length;
        },
      });
      if (!on()) return true;
      if (!out) return null;
      this.last = null;
      this.told = { s, about: w.about, to: w.to, wish: w.wish, answer: out, at: Date.now(), request };
      const short = out.length <= SPOKEN;
      if (open) this.openCard({ title: name, text: out, replace });
      if (replace) this.last = { s, old: s.text, source: words, rich: false, out, wishes: [w.wish], done: 'It’s in its place now.', to: w.to, at: Date.now(), request, win: s.win, told: s.told, now: out, inPlace: false };
      if (replace) this.told.at = this.last.at + 1; // "in German" is about what he said last
      talk.told(w.wish, `Answered that about a text they had selected in ${title(s.win.title)}${open ? '; the answer is in a card on the screen' : ''}`);
      talk.lastTalk = Date.now();
      talk.emit('caption', { kind: 'done', text: short ? out : `${opening(out)}`, voice: translating && short && !quiet ? out : '', by });
      return true;
    } catch (e) {
      if (open) this.card.hide(); // half an answer is none
      throw e;
    } finally {
      talk.off('hearing', hush);
      if (signal.aborted && open && this.card.now.busy) this.card.hide();
    }
  }

  // ------------------------------------------------------------------- reading aloud ---
  read(text) {
    const { talk, reader } = this;
    if (!reader.begin(unmarked(text))) return { answer: 'There are no words in that.' };
    this.reading = { request: talk.request, at: Date.now() };
    talk.told('Read the selected text aloud', 'Reading it out, word for word');
    return true;
  }

  /** "Read it out loud" with nothing selected: what he has just written. */
  readLast() {
    if (this.card.shown && this.recent(this.shown, 1)) return this.read(this.card.now.text);
    return this.recent(this.last, 1) && !this.last.undone ? this.read(this.last.out) : null;
  }

  steer(what) {
    const { talk, reader } = this;
    reader.act(what);
    this.reading = { request: talk.request, at: Date.now() };
    if (what === 'pause' || what === 'stop') talk.emit('caption', { kind: 'done', text: what === 'pause' ? 'Paused. Say “go on”.' : 'Stopped.', voice: '' });
    talk.setState('ready');
    return true;
  }

  // ------------------------------------------------------------------------ the card ---
  openCard(about) {
    this.shown = { request: this.talk.request, at: Date.now() };
    this.card.show(about);
  }

  async copyCard() {
    const { text, plain } = this.card.now;
    await this.copy(text, plain);
    this.card.send('copied');
    return { answer: 'Copied.' };
  }

  closeCard() {
    this.card.hide();
    this.talk.setState('ready');
    return true;
  }

  /** They have said so, or pressed the button: then a program that does not tell is good enough. */
  async replaceCard() {
    const { last } = this;
    if (!last || last.inPlace) return { answer: 'I don’t have a place for it any more. Copy it instead.' };
    return this.during(async (signal) => {
      const s = { ...last.s, editable: last.s.editable !== false }, put = fit(s, last.out, last), before = this.mark(s.win);
      await soon(before);
      if (put && (await this.selected.replace(s, put, { since: last.s.since, signal }))) {
        Object.assign(last, { now: put.now, before });
        this.landed(last);
        this.card.hide();
        return { answer: last.done };
      }
      if (signal.aborted) return true;
      return { answer: 'The text isn’t selected there any more, so I left it. You can copy mine.' };
    });
  }

  // ------------------------------------------------------------------- for the history ---
  mark(win) {
    return Promise.resolve(this.undo()?.watch.textOf(win)).catch(() => '');
  }

  /** So that "undo everything you just did" knows of it too. Never the text itself, only what tells one from another. */
  async note(last) {
    const own = this.undo();
    if (!own) return;
    try {
      const { journal, watch } = own, before = await last.before;
      await new Promise((r) => setTimeout(r, 200));
      const after = await watch.textOf(last.win);
      if (last.undone || !before || !after || before === after) return;
      if (last.entry) return void journal.mark(last.entry.job, last.entry.step, { after, undone: 0 });
      const job = journal.begin({ text: last.wishes[0], how: 'instant', said: last.done });
      const step = journal.step(job, { op: 'typed', win: String(last.win.id), exe: last.win.exe, title: last.win.title, before, after });
      journal.patch(job, { end: Date.now(), said: last.done, outcome: 'done' });
      last.entry = { job, step };
    } catch (e) {
      console.error('Undo:', e.message);
    }
  }

  forget(last) {
    if (last.entry) this.undo()?.journal.mark(last.entry.job, last.entry.step, { undone: Date.now() });
  }

  // --------------------------------------------------------------------- for the model ---
  /** The same as a step of a job. @returns what to tell the model */
  async reword(wish, { signal }) {
    const since = Date.now(), s = await this.selected.take({ write: true, signal });
    if (!s) throw new Error('no text is selected there');
    if (s.no) throw new Error('that is a password or private, so it was not read');
    if (!s.editable) throw new Error('nobody can tell whether that text can be changed; copy it and write the new one instead');
    const { words } = core(s.text), rich = !!s.marks;
    if (words.length > MOST_CHANGED) throw new Error('that is too long for one go');
    const { agent } = this, onCost = (usd, kind) => {
      agent.spent += usd;
      agent.emit('cost', usd, kind);
    };
    const out = await this.writer.change(rich ? core(s.marks).words : words, wish, { rich, signal, onCost });
    const put = out && fit(s, out, { rich });
    if (!put) throw new Error('that cannot be done with this text');
    if (!(await this.selected.replace(s, put, { since, signal }))) throw new Error('the text was no longer selected, so nothing was changed');
    return 'The selected text has been replaced.';
  }
}

const nameOf = ({ to }) => (to ? `In ${to}` : 'New version');

/** As much of a long answer as fits on the bar. */
function opening(text) {
  const cut = text.slice(0, SPOKEN), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')}…`;
}

module.exports = { Lane };
