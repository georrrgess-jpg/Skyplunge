'use strict';
// "Highlight and ask": what somebody says about the text they have selected, from the sentence to
// the new words in its place. Each step looks whether it may still go on: a stop, another
// window or a key pressed meanwhile, and the text stays as it is.
const { understand, followUp, onCard, onReading } = require('./wishes');
const { fit, core } = require('./fit');
const { Craft, spliced, without } = require('./craft');
const { together, locate, countOf } = require('./demands');
const { differences } = require('./mistakes');
const { unmarked, squash } = require('./marks');
const { title } = require('../undo/tell');

const FRESH_MS = 5 * 60e3; // so long "shorter" is about what he has just changed
const MOST_CHANGED = 60000, MOST_ASKED = 60000; // letters
const SPOKEN = 270; // an answer longer than this goes on in the card

const NO = {
  password: 'That’s a password, so I leave it alone.',
  private: 'That’s private, so I don’t read it.',
  vault: 'That’s your password manager, so I don’t read anything there.',
};
const CARD = { explain: 'Explained', 'sum up': 'In short', mean: 'What it means', define: 'Definition', true: 'Is it true?', word: 'Other words', tone: 'What I think', tongue: 'The language', translate: 'Translation' };
const same = (a, b) => squash(a) === squash(b);

/** What it was like before has to be known before it is changed, which some changes are quick enough to overtake. */
const soon = (before) => Promise.race([before, new Promise((r) => setTimeout(r, 400))]);

/** What the model wants of a text is a wish like any other. */
const asWish = (wish) => {
  const w = understand(wish) || understand(`make this ${wish}`);
  return w?.do === 'change' ? { ...w, wish } : { do: 'change', wish };
};

class Lane {
  /** @param deps { talk, agent, selected, writer, reader, card, copy(text, html), undo: () => the journal and watch of ../parts/undo or null, newer: (time) => whether something was drawn since, which they mean then } */
  constructor(deps) {
    Object.assign(this, deps);
    this.craft = new Craft({ writer: this.writer });
    this.account = 0;
    this.last = null; // the text he has just changed
    this.told = null; // the one he has just said something about
    this.agent.on('begin', () => {
      this.dismissReview();
      this.last = this.told = null; // from then on "shorter" is about that job
    });
  }

  reset() {
    this.account++;
    this.current?.abort();
    this.dismissReview();
    this.last = this.told = this.shown = this.reading = null;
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
    if (go && (reader.active ? reader.fresh || ['on', 'stop', 'start'].includes(go) || /\b(?:sentence|paragraph|read(?:ing)?)\b/i.test(text) : go === 'on' && this.recent(this.reading, 2))) return { care: 'now', run: () => this.steer(go) };
    const what = card.shown && !card.now.busy && this.recent(this.shown, 2) ? onCard(text) : null;
    if (what === 'replace' && this.review) {
      return { care: 'soon', run: () => /\breplace\b/i.test(text) ? this.replaceCard() : { answer: 'Choose Copy or Replace on the preview.' } };
    }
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
    return { care: 'certain', run: () => (f.do === 'changes' ? this.changed(last) : this.goOn(last, f, text)) };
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
      if (w.do === 'lines') return this.previewLines(w, signal);
      const since = Date.now();
      const s = await this.selected.take({ write: w.do === 'change', signal });
      if (signal.aborted) return true;
      if (!s) return w.do === 'read' ? this.readLast() : null; // nothing is selected, so it means something else
      if (s.no) return w.do === 'ask' ? null : { answer: NO[s.no] };
      s.since = since;
      if (w.do === 'read') return this.read(w.from === 'here' ? await this.onward(s) : s.marks || s.text, w.pace);
      if (w.do === 'ask') return this.tell(s, w, signal);
      return this.change(s, w, signal);
    });
  }

  /** A local operation is always reviewed. The words stay out of conversation and follow-up prompts. */
  async previewLines(w, signal) {
    const request = this.talk.request;
    this.dismissReview();
    if (this.card.shown) this.card.hide();
    this.last = this.told = null;
    let s;
    try {
      s = w.clipboard ? await this.selected.copiedLines(signal) : await this.selected.take({ exact: true, signal });
    } catch {
      return { answer: 'I couldn’t check that text safely. Nothing changed.' };
    }
    if (signal.aborted || this.agent.running || this.talk.request !== request) return true;
    if (!s) return { answer: w.clipboard ? 'Copy a list of plain text first.' : 'I couldn’t verify the selection. Highlight the lines in a text editor and try again.' };
    if (s.no) return { answer: NO[s.no] };
    if (s.text.length > MOST_CHANGED) return { answer: 'Select up to 60,000 characters for one preview.' };
    if (require('../memory/secrets').isSecret(s.text)) return { answer: 'That text looks sensitive, so I left it alone.' };
    const result = require('./lines').transform(s.text, w);
    if (result.answer) return result;
    const replace = s.editable === true;
    this.openCard({ title: result.title, text: result.text, plain: true, previewLines: result.lines, replace });
    this.review = { card: this.card.now, source: replace ? s : null, result };
    this.review.timer = setTimeout(() => this.dismissReview(), FRESH_MS);
    this.review.timer.unref?.();
    return { answer: 'Preview ready. ' + result.summary + (replace ? ' Choose Replace or Copy.' : ' Choose Copy to use it.'), known: 'Prepared a local list preview. The original is unchanged.' };
  }

  dismissReview() {
    const review = this.review;
    if (!review) return;
    clearTimeout(review.timer);
    this.review = null;
    if (this.card.now === review.card) {
      if (this.card.shown) this.card.hide();
      this.card.now = null;
    }
  }

  async applyLines(review) {
    const { source, result } = review;
    if (!source) return { answer: 'Use Copy for this preview. I can only replace verified plain text in Notepad.' };
    if (review.applying) return true;
    review.applying = true;
    try {
      return await this.during(async (signal) => {
        const live = () => !signal.aborted && !this.agent.running && this.review === review && this.card.shown &&
          this.card.now === review.card && this.card.now.text === result.text && this.recent(this.shown, 2);
        const moved = { answer: 'I couldn’t verify the same selection. Select the lines again or use Copy.' };
        if (!live() || !(await this.selected.verified(source))) return moved;
        await this.allowed(source);
        if (!live() || !this.selected.samePlace(source)) return moved;
        const before = this.mark(source.win);
        await soon(before);
        const done = await this.selected.replaceLines(source, result.text, live);
        if (signal.aborted || this.review !== review) return true;
        if (!done) return moved;
        if (done === 'clipboard') return { answer: 'I couldn’t safely borrow the clipboard, so I didn’t paste. Your preview is still here.' };
        this.dismissReview();
        if (done === 'unconfirmed') return { answer: 'I couldn’t confirm the paste. Check the text in Notepad before trying again.' };
        this.note({ before, win: { ...source.win, title: 'Notepad' }, wishes: [result.title], done: result.summary });
        return { answer: 'Replaced the selection. Use Ctrl+Z in Notepad to undo.' };
      });
    } finally {
      review.applying = false;
    }
  }

  /** The new words, see craft.js, seen as they are written. @returns undefined when it was stopped */
  async words(w, text, how, signal, look) {
    const { talk } = this, { epoch } = talk, session = this.agent.thrift?.session;
    if (!w.local) {
      if (!this.agent.running) this.agent.halted = false; // an earlier stop is over
      if (!(await this.agent.withinBudget()) || signal.aborted) return undefined;
    }
    let open = false;
    const onText = (t) => {
      if (signal.aborted || epoch !== talk.epoch || !t.trim()) return;
      if (!look) return void talk.emit('caption', { kind: 'stream', text: unmarked(t) });
      open = true;
      this.openCard({ ...look, text: t, busy: true });
    };
    try {
      const made = await this.craft.make(text, w, { ...how, signal, onText, onCost: (usd, kind) => talk.addCost(usd, true, talk.by || null, kind, session) });
      return signal.aborted ? undefined : made;
    } catch (e) {
      if (open) this.card.hide(); // half a text is none
      throw e;
    } finally {
      if (signal.aborted && open && this.card.now?.busy) this.card.hide();
    }
  }

  async change(s, w, signal) {
    const { talk } = this, { words } = core(s.text);
    if (words.length > MOST_CHANGED) return { answer: 'That’s too much for one go. Select a part of it, up to about twenty pages.' };
    const rich = !!s.rich && !['upper', 'lower', 'title'].includes(w.local) && !!(s.marks || w.shape);
    const pictures = s.pictures > 0 && s.editable !== false; // they would be gone, so that is for them to decide
    if (pictures) s.editable = null;
    if (s.editable) await this.allowed(s);
    if (signal.aborted) return true;
    talk.emit('caption', { kind: 'clear' });
    talk.setState('thinking', w.doing);
    const before = this.mark(s.win);
    const source = rich && s.marks ? core(s.marks).words : words;
    const made = await this.words(w, source, { rich }, signal, s.editable === false ? { title: nameOf(w), replace: false } : null);
    if (made === undefined || signal.aborted) return true;
    if (made?.missing) return null; // they mean a part of something else
    if (!made) return { answer: 'I can’t do that with this text, so I left it as it is.' };
    const { out } = made;
    if (out.trim() === source) {
      this.card.now?.busy && this.card.hide();
      return { answer: w.fix ? 'I found no mistakes, so I left it.' : 'It’s fine the way it is, so I left it.', known: 'The selected text needed no change.' };
    }
    await soon(before);
    const last = { s, old: s.text, source, rich, out, w, versions: [out], demands: w.demands, changes: made.changes, bad: made.bad, pictures, wishes: [w.wish], done: w.done, to: w.to, before, request: talk.request };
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
      if (last.pictures && !last.wrote) return { answer: 'There’s a picture in that part, which I would take away. Here’s the new text to copy.', known: 'The new version of the text is in a card on the screen, not in the document.' };
      return { answer: s.editable !== true && !last.wrote ? honest('Here it is.', last) : 'I couldn’t be sure of the place, so here it is to copy.', known: `The new version of the text is in a card on the screen, not in the document. They asked: ${last.wishes.at(-1)}` };
    }
    this.landed(last);
    this.card.hide();
    const fixed = last.w?.fix && last.wishes.length === 1 && last.changes?.length ? last.changes : null;
    return { answer: fixed ? tellFixed(fixed) : honest(last.done, last), ...(fixed ? { voice: `Fixed ${counted(fixed.length, 'thing')}.` } : {}), known: `Changed the text they had selected in ${title(s.win.title)}, as they asked: ${last.wishes.at(-1)}`, ...(last.bad?.length ? {} : { mood: 'happy' }) };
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
      const versions = last.versions || [last.out], here = versions.lastIndexOf(last.out);
      const which = f.do === 'version' ? (f.which < 0 ? (here < 0 ? versions.length : here) - 1 : f.which - 1) : null;
      if (f.do === 'original' || (which !== null && (which < 0 || (which === 0 && versions.length === 1)))) return this.original(last, signal);
      talk.emit('caption', { kind: 'clear' });
      if (f.do !== 'version') talk.setState('thinking', f.doing);
      const again = f.do === 'again', back = f.do === 'version', wish = again || back ? last.wishes.at(-1) : f.wish;
      const made = back ? { out: versions[which], bad: [] } : await this.next(last, f, signal);
      if (made === undefined || signal.aborted) return true;
      if (made?.missing) return { answer: 'I don’t find such a part in it, so I left it.' };
      if (!made?.out) return { answer: back ? `There ${versions.length === 1 ? 'is only one version' : `are only ${versions.length} versions`} so far.` : 'I can’t do that with this text, so I left it as it is.' };
      const { out } = made;
      if (out.trim() === last.out.trim()) return { answer: 'It’s that already, so I left it.' };
      const next = { ...last, out, w: again || back ? last.w : f, versions: back ? versions : [...versions, out].slice(-9), demands: again || back ? last.demands : together(last.demands, f.demands), changes: null, bad: made.bad, wishes: again || back ? last.wishes : [...last.wishes, wish].slice(-6), done: back ? `That’s ${f.which < 0 ? 'the version before' : `version ${which + 1}`} again.` : f.done, to: f.to || last.to };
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

  /** The next version: put together from those there are, where that is enough, or written anew. */
  async next(last, f, signal) {
    const { source, out, rich } = last, w = last.w || { wish: last.wishes[0] };
    const again = f.do === 'again', part = f.only || f.spare;
    if (f.drop) {
      const at = locate(out, f.drop);
      return at ? { out: without(out, at), bad: [] } : { missing: true };
    }
    if (part) {
      const ready = f.mine ? spliced(source, out, part, true) : f.only ? spliced(source, out, part) : spliced(out, source, part);
      if (ready) return { out: ready, bad: [] };
      const { part: _, spare: __, ...plain } = w;
      return this.words({ ...plain, fix: false, [f.only ? 'part' : 'spare']: part }, source, { rich }, signal);
    }
    return this.words(again ? { ...w, local: undefined, swap: undefined, part: undefined, spare: undefined } : f, out, { original: source, before: again ? [] : last.wishes, demands: again ? undefined : last.demands, again, rich }, signal);
  }

  /** "What did you change?" */
  changed(last) {
    const all = last.changes || differences(unmarked(last.source), unmarked(last.out));
    if (!all.length) return { answer: 'Nothing is different.' };
    const text = all.slice(0, 40).map(([a, b]) => `- ${a || '(nothing)'} → **${b || '(nothing)'}**`).join('\n');
    this.openCard({ title: 'What I changed', text: all.length > 40 ? `${text}\n\nAnd ${all.length - 40} more.` : text });
    return { answer: `${counted(all.length, 'change')}. ${all.length === 1 ? 'It’s' : 'They’re'} on the card.`, known: 'What was changed in the text is on a card on the screen.' };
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
    const { talk, agent, writer } = this, words = core(s.text).words, by = talk.by || null, session = agent.thrift?.session;
    if (words.length > MOST_ASKED) return { answer: 'That’s too long for me in one go. Select a part of it.' };
    if (w.about === 'count') return { answer: counts(words, w.unit), known: 'Counted the words of the selected text.' };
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
        about: w.about, to: w.to, before: w.before, signal, onCost: (usd, kind) => talk.addCost(usd, true, by, kind, session),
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
      if (replace) this.last = { s, old: s.text, source: words, rich: false, out, w: { ...w, demands: { to: w.to } }, versions: [out], wishes: [w.wish], done: 'It’s in its place now.', to: w.to, at: Date.now(), request, win: s.win, told: s.told, now: out, inPlace: false };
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
  read(text, pace) {
    const { talk, reader } = this;
    if (pace) reader.hurry(pace, true);
    if (!reader.begin(text)) return { answer: 'There are no words in that.' };
    this.reading = { request: talk.request, at: Date.now() };
    talk.told('Read the selected text aloud', 'Reading it out, word for word');
    return true;
  }

  /** From what is selected to the end of the text, where the program tells of it. */
  async onward(s) {
    const all = String((await Promise.resolve(this.selected.uia.text?.(s.win.id)).catch(() => '')) || ''), flat = (t) => t.replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    const here = flat(s.text), at = all.indexOf(here);
    return at < 0 || all.indexOf(here, at + 1) >= 0 ? s.text : all.slice(at);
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
    const said = { pause: 'Paused. Say “go on”.', stop: 'Stopped.' }[what];
    if (said) talk.emit('caption', { kind: 'done', text: said, voice: '' });
    talk.setState('ready');
    return true;
  }

  // ------------------------------------------------------------------------ the card ---
  openCard({ ...about }) {
    this.dismissReview();
    if (!about.plain) about.text = about.text.replace(/<\/?u>|~~/g, '');
    this.shown = { request: this.talk.request, at: Date.now() };
    this.card.show(about);
  }

  async copyCard() {
    const { text, plain } = this.card.now;
    try {
      await this.copy(text, plain);
    } catch (e) {
      if (!e.held) throw e;
      return { answer: e.message };
    }
    this.card.send('copied');
    return { answer: 'Copied.' };
  }

  closeCard() {
    this.dismissReview();
    this.card.hide();
    this.talk.setState('ready');
    return true;
  }

  /** They have said so, or pressed the button: then a program that does not tell is good enough. */
  async replaceCard() {
    if (this.review) return this.applyLines(this.review);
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
    const own = this.undo(), account = this.account;
    if (!own) return;
    try {
      const { journal, watch } = own, before = await last.before;
      await new Promise((r) => setTimeout(r, 200));
      if (this.account !== account) return;
      const after = await watch.textOf(last.win);
      if (this.account !== account || last.undone || !before || !after || before === after) return;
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
    if (understand(wish)?.do === 'lines') throw new Error('ask for the list preview directly, then choose Copy or Replace');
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
    const made = await this.craft.make(rich ? core(s.marks).words : words, asWish(wish), { rich, signal, onCost }), out = made?.out;
    const put = out && fit(s, out, { rich });
    if (!put) throw new Error('that cannot be done with this text');
    if (!(await this.selected.replace(s, put, { since, signal }))) throw new Error('the text was no longer selected, so nothing was changed');
    return `The selected text has been replaced.${made.bad.length ? ` Not met yet: ${made.bad.map((x) => x.say).join(' ')}` : ''}`;
  }
}

const counted = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** What is said when it is done, without a claim that is not true: a wish that could be checked may still not be met. */
function honest(done, { bad = [], out, demands: d }) {
  const what = new Set(bad.map((x) => x.what));
  if (what.has('left')) return `${done} ${bad.find((x) => x.what === 'left').say}`;
  if (what.has('length')) return `This is as close as I got: ${d?.size ? `it’s ${counted(countOf(out, d.size.unit), { letter: 'character', item: 'point' }[d.size.unit] || d.size.unit)}` : 'the length is not quite what you asked for'}.`;
  if (what.has('links') || what.has('numbers')) return `${done} Please check the numbers and links in it, some look different.`;
  if (what.has('names') || what.has('missing')) return `${done} Please read it over, something may be missing.`;
  return what.size ? 'This is as close as I got, but it’s not quite what you asked for.' : done;
}
const SHOWN = 3;
function tellFixed(all) {
  const some = all.slice(0, SHOWN).map(([, b]) => `“${b}”`).join(', ');
  return `Fixed ${counted(all.length, 'thing')}: ${some}${all.length > SHOWN ? ` and ${all.length - SHOWN} more` : ''}.`;
}
function counts(text, unit) {
  const name = unit.replace(/s$/, '').replace(/^character$/, 'letter'), n = countOf(text, name), said = unit.replace(/s$/, '');
  return name === 'word' ? `It’s ${counted(n, 'word')}, in ${counted(countOf(text, 'sentence'), 'sentence')}.` : `It’s ${counted(n, said)}, and ${counted(countOf(text, 'word'), 'word')}.`;
}

const nameOf = ({ to }) => (to ? `In ${to}` : 'New version');

/** As much of a long answer as fits on the bar. */
function opening(text) {
  const cut = text.slice(0, SPOKEN), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:]+$/, '')}…`;
}

module.exports = { Lane };
