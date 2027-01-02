'use strict';
// "Highlight and ask": what somebody says about the text they have selected, from the sentence to
// the new words in its place. Each step looks whether it may still go on: a stop, another
// window or a key pressed meanwhile, and the text stays as it is.
const { understand, followUp, onCard, onReading, bare } = require('./wishes');
const { fit, core } = require('./fit');
const { Craft, warm, spliced, without, toDialect, had, kept: staying } = require('./craft');
const { together, locate, countOf } = require('./demands');
const { differences } = require('./mistakes');
const { pairs } = require('./compare');
const { tongueOf, codeOf } = require('./tongue');
const ways = require('./ways');
const manner = require('../manner');
const { unmarked, squash } = require('./marks');
const { title } = require('../undo/tell');
const { wish: undone } = require('../undo/last');

const FRESH_MS = 5 * 60e3; // so long "shorter" is about what he has just changed
const MOST_CHANGED = 60000, MOST_ASKED = 60000; // letters
const OWN_MS = 1500; // what they press right after him is not yet work of their own
const SPOKEN = 270; // an answer longer than this goes on in the card

const NO = {
  password: 'That’s a password, so I leave it alone.',
  private: 'That’s private, so I don’t read it.',
  vault: 'That’s your password manager, so I don’t read anything there.',
};
const CARD = { explain: 'Explained', 'sum up': 'In short', mean: 'What it means', define: 'Definition', true: 'Is it true?', word: 'Other words', tone: 'What I think', tongue: 'The language', translate: 'Translation' };
const NOT_THAT = 'I don’t help with making somebody believe that. I can help you put it in your own words.';
/** "So my teacher thinks I wrote it" is only his to decline where it is about a text. */
const OF_A_TEXT = /^(?:(?:please|can you|could you|bob|and|now|then|so|ok(?:ay)?)[, ]+)*(?:make|re-?write|write|type|re-?word|re-?phrase|paraphrase|change|humani[sz]e|edit|turn|fix|get|put|say|do|help|improve)\b/i;
/** These leave it open how the text is to read, so what was chosen for always counts as well. */
const OPEN = /\b(?:re-?writ\w*|re-?word\w*|re-?phras\w*|paraphras\w*|improv\w*|polish\w*|better|in (?:other|different|new|my own|your own) words|differently|another way|versions?|ways|options|alternatives)\b/i;
/** "Type this over live" has "type" in it, and is not to be written down. */
const OVER = /^\W*(?:(?:please|bob|can you|could you)[, ]+)*type (?:this|that|it|these|the selected \w+|the selection) (?:over|anew|again)\b.*\b(?:live|watch)\b/i;
const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], NTHS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
const same = (a, b) => squash(a) === squash(b);

/** What it was like before has to be known before it is changed, which some changes are quick enough to overtake. */
const soon = (before) => Promise.race([before, new Promise((r) => setTimeout(r, 400))]);

/** What the model wants of a text is a wish like any other. */
const asWish = (wish) => {
  const w = understand(wish) || understand(`make this ${wish}`);
  return w?.do === 'change' ? { ...w, wish } : { do: 'change', wish };
};

class Lane {
  /** @param deps { manner(about): what holds for a text, see ../parts/manner.js, over(s, { was, is, pairs }, { signal }): types over it live, see ../pen,
   *   talk, agent, selected, writer, reader, card, copy(text, html), undo: () => the journal and watch of ../parts/undo or null, newer: (time) => whether something was drawn since, which they mean then } */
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
    // "What did you change?" is about his last deed, and that was this one. ../parts/undo.js would only name it.
    if (this.last && !this.last.offered && this.recent(this.last, 1) && followUp(text)?.do === 'changes' && !this.newer?.(this.last.at)) return { care: 'certain', run: () => this.changed(this.last, followUp(text).beside) };
    const what = card.shown && !card.now.busy && card.now.mode !== 'strip' && this.recent(this.shown, 2) ? onCard(text) : null;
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
    if (last && manner.deceives(text)) return { care: 'certain', run: () => ({ answer: NOT_THAT }) };
    const pick = last?.offered && ways.picks(bare(text)), f = pick ? { do: 'pick', ...pick } : followUp(text);
    if (f?.lost && !had(f.lost, last?.source || '')) return null; // "you forgot my birthday"
    if (!f || this.newer?.(Math.max(last?.at || 0, told?.at || 0))) return null;
    if (told && (!last || told.at > last.at)) return f.do === 'tweak' && !(told.s.editable ? /\b(?:it|this|that|these|those|selected|highlighted)\b/i : /\b(?:this|that|these|those|selected|highlighted)\b/i).test(text) ? { care: 'certain', run: () => this.answer(told.s, { do: 'ask', about: told.about, wish: f.wish, to: f.to || told.to, before: told }) } : null;
    if (!last) return null;
    const done = this.talk.last; // by a command of its own since
    if (done?.at > last.at) {
      if (!/^\W*(?:\w+\W+)?undo\b/i.test(done.text) || done.steps?.length !== 1) return null;
      last.undone = true;
    } else if (f.do === 'again' && !this.recent(last, 1)) return null; // something else came in between
    if (f.do === 'pick') return { care: 'certain', run: () => this.pick(last, f) };
    return { care: 'certain', run: () => (f.do === 'changes' ? this.changed(last, f.beside) : this.goOn(last, f, text)) };
  }

  /**
   * "Undo", when the last thing was a text that he has typed over theirs: the program's own undo knows each stroke of it by itself, and
   * would bring back only a word. Once they have gone on writing there, it is about what they have done.
   * @param newer (time) => whether he has done something else since
   */
  takesBack(text, { running, wasAsked } = {}, newer = () => false) {
    const { last } = this;
    if (running || wasAsked || !(last?.typed ? last.back : last?.inPlace && last.wasTyped) || last.undone || !this.recent(last, 3) || !['that', 'mine', 'back'].includes(undone(text)?.kind)) return null;
    if (this.selected.touchedSince(last.at + OWN_MS) || this.talk.last?.at > last.at || newer(last.at) || this.newer?.(last.at)) return null;
    return { care: 'certain', run: () => this.goOn(last, { do: 'original' }, '') };
  }

  /** What is clearly said to the versions on the card, or about the facts of the last text, before the numbers on the screen hear "two" or "keep the numbers". */
  claims(text) {
    const last = this.recent(this.last, 3) ? this.last : null;
    if (!last) return false;
    if (last.offered && ways.picks(bare(text))) return true;
    const f = followUp(text);
    return !!f && (f.do === 'versions' || (f.do === 'again' && !!f.part) || (!!f.mend && (!f.lost || had(f.lost, last.source))) || (f.do === 'original' && !last.undone && (last.inPlace || last.wrote)));
  }

  begin(text, { running, wasAsked }) {
    if (running) return null;
    const doubted = this.doubted && this.recent(this.doubted, 2) ? this.doubted : null;
    if (doubted) {
      const t = bare(text), reader = /\b(?:readers?|grade|(?:so )?(?:they|he|she) (?:can|understands?))\b|^(?:the )?first(?: one)?$/i.test(t), child = /\b(?:story|child|kid|as if|voice|character)\b|^(?:the )?(?:second|other)(?: one)?$/i.test(t);
      if (reader !== child && t.split(' ').length < 10) return { care: 'certain', run: () => ((this.doubted = null), this.start(reader ? { ...doubted.w, doubt: undefined, wish: `Rewrite this for ${manner.say(doubted.w.doubt)}`, choice: { level: doubted.w.doubt }, demands: {}, ...ways.saying({ choice: { level: doubted.w.doubt } }) } : { ...doubted.w, doubt: undefined, demands: {}, ...ways.saying({}) })) };
    }
    if (wasAsked) return null;
    if (manner.deceives(text) && OF_A_TEXT.test(text)) return { care: 'certain', run: () => ({ answer: NOT_THAT }) };
    const w = understand(text);
    if (!w || (!OVER.test(text) && this.talk.understand(text).complete)) return null; // a program's own command does it, such as a list in a document
    return { care: w.do === 'read' ? 'soon' : 'certain', ...(w.one && { all: true, whole: true }), run: () => this.start(w) }; // "polite and clear" is one wish, and no order to clear something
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
      const taking = this.selected.take({ write: w.do === 'change', signal });
      if (w.do === 'change' && !w.local) taking.catch(() => {}), setImmediate(warm, 2);
      const s = await taking;
      if (signal.aborted) return true;
      if (!s && /^(?:level|dialect)$/.test(w.about) && this.recent(this.last, 3)) return this.measured(this.last.undone ? this.last.source : this.last.out, w.about);
      if (!s) return w.do === 'read' ? this.readLast() : null; // nothing is selected, so it means something else
      if (s.no) return w.do === 'ask' ? null : { answer: NO[s.no] };
      s.since = since;
      if (w.do === 'read') return this.read(w.from === 'here' ? await this.onward(s) : s.marks || s.text, w.pace);
      if (w.do === 'ask') return /^(?:level|dialect)$/.test(w.about) ? this.measured(core(s.text).words, w.about) : this.tell(s, w, signal);
      if (w.doubt) {
        this.doubted = { w, at: Date.now(), request: this.talk.request };
        return { answer: `For readers in ${manner.say(w.doubt)}, or as a child in a story?` };
      }
      return this.change(s, w, signal);
    });
  }

  /** "What level is this?" is counted here and asks nobody. */
  measured(text, about) {
    if (about === 'dialect') {
      const d = manner.dialect(text);
      if (!d) return { answer: 'Nothing in it tells. It could be any of them.' };
      const some = (list) => list.slice(0, 3).map((x) => `“${Array.isArray(x) ? x[0] : x}”`).join(', ');
      return { answer: `It’s ${manner.say(d.key)}${d.signs?.length ? `, by ${some(d.signs)}` : ''}.${d.mixed?.length ? ` But ${some(d.mixed)} ${d.mixed.length === 1 ? 'is' : 'are'} from another one.` : ''}` };
    }
    const l = manner.level(text);
    if (!l) return { answer: tongueOf(text) && tongueOf(text) !== 'en' ? 'I can only measure that in English.' : 'It’s too short to tell. I need about 30 words.' };
    return { answer: Number.isFinite(l.grade) ? `It reads at about ${gradeOf(l.grade)}${l.band ? `, so it’s ${manner.say(l.band)}` : ''}.` : `It’s ${manner.say(l.band)}.`, known: 'Measured how hard the text is to read.' };
  }

  /** How the new text is to read: what they say now, what was chosen for this text, and what they chose for always. */
  inForce(w, text, { win, choice } = {}) {
    const said = w.choice || {}, mine = { ...choice, ...said };
    if (w.fix) return said;
    const tongue = (w.to && codeOf(w.to)) || tongueOf(text), open = !w.part && !w.to && !w.step && OPEN.test(w.wish);
    const all = this.manner?.({ said, text: choice || {}, open, ...(tongue ? { tongue } : {}), ...(win?.app ? { app: win.app } : {}) })?.choice || mine;
    if (all.dialect && !mine.dialect && !(tongue ? all.dialect.startsWith(tongue) : manner.dialect(text)?.key?.startsWith(all.dialect.slice(0, 2)) || manner.swap(text, all.dialect).changes.length)) return { ...all, dialect: undefined };
    return all;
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
    if (!w.local && !free(w, text)) {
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
    const onPlan = (t) => !signal.aborted && epoch === talk.epoch && talk.emit('caption', { kind: 'stream', text: t });
    const onVersions = (list) => list.length && !signal.aborted && epoch === talk.epoch && ((open = true), this.openCard({ title: 'Versions', mode: 'versions', text: list.join('\n\n'), versions: list.map((t) => ({ text: t, now: false })), busy: true }));
    try {
      const made = await this.craft.make(text, w, { ...how, signal, onText, onPlan, onVersions, onCost: (usd, kind) => talk.addCost(usd, true, talk.by || null, kind, session) });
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
    w = toDialect(w, source); // "in British English" is a translation for a French text only
    const choice = this.inForce(w, source, { win: s });
    const made = await this.words(w, source, { rich, choice }, signal, s.editable === false ? { title: nameOf(w), replace: false } : null);
    if (made === undefined || signal.aborted) return true;
    if (made?.missing) return null; // they mean a part of something else
    if (!made) return { answer: 'I can’t do that with this text, so I left it as it is.' };
    const { out } = made;
    if (!out) return this.stays(made, w);
    if (made.list) {
      await soon(before);
      return this.offer({ s, old: s.text, source, rich, out: source, w, versions: [], demands: w.demands, choice: lasting(w.choice), pictures, wishes: [w.wish], done: w.done, before }, made.list, w.versions);
    }
    if (out.trim() === source) {
      this.card.now?.busy && this.card.hide();
      if (made.dialect) return { answer: unchanged(source, made.dialect), known: 'The selected text needed no change.' };
      return { answer: w.fix ? 'I found no mistakes, so I left it.' : 'It’s fine the way it is, so I left it.', known: 'The selected text needed no change.' };
    }
    await soon(before);
    const last = { s, old: s.text, source, rich, out, w, versions: [out], demands: w.demands, changes: made.changes, bad: made.bad, kept: made.kept, was: source, choice: lasting(w.choice), pictures, wishes: [w.wish], done: w.done, to: w.to, before, request: talk.request };
    if (w.live && this.over && s.editable) {
      const done = await this.live(last, signal);
      if (done) return done;
    }
    return this.land(last, signal);
  }

  /** What came back would have said something else than their text. */
  stays(made, w) {
    if (this.card.now?.busy) this.card.hide();
    if (made.alike) return { answer: 'I found no other version that is different enough.', known: 'Nothing was changed: the new versions were too much like those there are.' };
    return { answer: w.versions ? 'Each version would have changed a fact, so I left yours.' : 'I couldn’t reword it without changing a fact, so yours stays as it is.', known: 'Nothing was changed: the new text had other facts than the old one.' };
  }

  /** Several at once go on the card and never into the document. They say which one. */
  offer(last, list, wanted) {
    const all = list.slice(0, 9), n = all.length;
    this.told = null;
    this.last = Object.assign(last, { versions: all, offered: true, at: Date.now(), request: this.talk.request, win: last.s.win, told: last.s.told, now: last.now ?? last.old, inPlace: !!last.inPlace, undone: !!last.undone });
    this.showVersions(last);
    const fewer = n < wanted ? ` ${n === 1 ? 'The others were' : 'Another was'} too much like ${n === 1 ? 'it' : 'these'}, or changed a fact.` : '';
    return { answer: n === 1 ? `Here’s one version.${fewer} Say “use it” or “another version”.` : `Here are ${COUNTS[n]} versions.${fewer} Which one?`, known: 'A few versions of the text are on a card on the screen, none is in the document yet. “The second one” puts it in.' };
  }

  showVersions(last) {
    this.openCard({ title: last.versions.length === 1 ? 'One version' : `${upper(COUNTS[last.versions.length] || 'Some')} versions`, mode: 'versions', text: last.versions.map((t, i) => `**${i + 1}**\n${t}`).join('\n\n'), old: last.source, versions: last.versions.map((t) => ({ text: t, now: last.inPlace && t === last.out })), choice: last.choice || {}, replace: false });
  }

  /** "The second one", "the shortest", "which one is the simplest". */
  pick(last, { which, by, tell }) {
    const all = last.versions, n = all.length;
    if (by) {
      const grade = (t) => manner.level(t)?.grade, size = (t) => countOf(t, 'letter'), known = /short|long/.test(by) || all.every((t) => Number.isFinite(grade(t)));
      if (!known) return { answer: 'They’re too short to tell.' };
      const order = all.map((t, i) => [by === 'short' ? size(t) : by === 'long' ? -size(t) : by === 'easy' ? grade(t) : -grade(t), i]).sort((a, b) => a[0] - b[0]);
      which = order[0][1] + 1;
      if (tell) return { answer: `The ${NTHS[which]} one${/easy|hard/.test(by) ? `, at about ${gradeOf(grade(all[which - 1]))}` : ''}.` };
    }
    if (which === -1) which = n;
    if (which > n) return { answer: `There ${n === 1 ? 'is only one' : `are only ${COUNTS[n]}`}.` };
    return this.goOn(last, { do: 'version', which, picked: true }, '');
  }

  /** Typed over where it stands, sentence by sentence: see ../pen/over.js. @returns null when it cannot be done that way here */
  async live(last, signal) {
    const { s, source, out } = last, rich = !!(last.rich && s.marks);
    const told = await this.over(s, { was: source, is: out, pairs: pairs(source, out, { bare: true }), rich }, { signal }).catch((e) => {
      if (signal.aborted) throw e;
      console.error('Live:', e.message);
      return null;
    });
    if (!told) return null;
    this.told = null;
    // Where he was stopped, some of it is still theirs, and that is the text from now on.
    // And a program may have put words of its own in.
    if (told.now && (told.stopped || (!rich && told.now.trim() !== out.trim()))) {
      if (!told.stopped && last.versions) last.versions = last.versions.map((v) => (v === out ? told.now : v));
      last.out = told.now;
    }
    this.last = Object.assign(last, { at: Date.now(), request: this.talk.request, win: s.win, told: s.told, now: core(rich ? unmarked(last.out) : last.out).words, inPlace: false, typed: true, wrote: true, undone: false, back: told.undo || null });
    this.note(last);
    if (told.stopped) {
      // After "stop" nothing that comes of a wish is said any more, and "Stopped." alone does not tell them how it stands.
      if (signal.aborted && this.talk.active !== false) this.talk.emit('caption', { kind: 'done', text: told.answer, voice: '' });
      return { answer: told.answer };
    }
    this.strip(last);
    return { answer: honest(last.done, last), known: `Typed the new text over the selected one in ${title(s.win.title)}.` };
  }

  /**
   * What Bob has just written or typed himself is the last text as well, so that "simpler" and "say that last sentence differently" are about it.
   * @param about { text, win, source: what it was made of, rich, choice }
   */
  adopt({ text, source = '', win = this.selected.front(), rich = false, choice = {} } = {}) {
    const { words } = core(String(text || ''));
    if (!words || !win || words.length > MOST_CHANGED || this.selected.look(win).no) return false;
    const s = { text: words, seen: words, win: { id: win.id, title: win.title, exe: (win.exe || '').toLowerCase() }, editable: true, told: true, rich };
    this.told = null;
    this.last = { s, old: words, source: words, rich: false, out: words, now: words, w: { wish: source || 'Write it' }, versions: [words], demands: {}, choice: lasting(choice), wishes: [], done: '', before: this.mark(s.win), request: this.talk.request, at: Date.now(), win: s.win, told: true, inPlace: false, adopted: true };
    return true;
  }

  /** Looks for it again where he has put it. It has to stand there just once. @returns what is selected then, or null */
  async found(last, signal) {
    const { selected } = this;
    if (selected.changed(last.win) || !selected.uia.again) return null;
    if (!(await Promise.resolve(selected.uia.again(last.now)).catch(() => false)) || signal.aborted) return null;
    const since = Date.now(), s = await selected.take({ write: true, signal });
    return s && !s.no && same(s.text, last.now) ? { ...s, since } : null;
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
      return { answer: s.editable !== true && !last.wrote ? honest(HERE, last) : 'I couldn’t be sure of the place, so here it is to copy.', known: `The new version of the text is in a card on the screen, not in the document. They asked: ${last.wishes.at(-1)}` };
    }
    this.landed(last);
    this.strip(last);
    const fixed = last.w?.fix && last.wishes.length === 1 && last.changes?.length ? last.changes : null;
    return { answer: fixed ? tellFixed(fixed) : honest(last.done, last), ...(fixed ? { voice: `Fixed ${counted(fixed.length, 'thing')}.` } : {}), known: `Changed the text they had selected in ${title(s.win.title)}, as they asked: ${last.wishes.at(-1) || 'a version'}`, ...(last.bad?.length ? {} : { mood: 'happy' }) };
  }

  /** The choices beside a text that has just been put in other words. Without them the card only goes. */
  strip(last) {
    const { w = {} } = last;
    if (w.fix || w.local || w.swap || last.s.cell) return this.card.hide();
    this.dismissReview();
    this.card.show({ ...this.beside(last), mode: 'strip', title: nameOf(last), text: last.out.replace(/<\/?u>|~~/g, ''), replace: false });
  }

  /** What the strip and the comparison both show: one leads to the other and back. */
  beside(last) {
    const l = manner.level(last.out);
    return { old: last.source, versions: last.versions.map((t) => ({ text: t, now: t === last.out })), choice: last.choice || {}, measured: l ? { grade: l.grade, band: l.band } : null, tongue: tongueOf(last.out) || undefined };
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
    last.request = this.talk.request || 0; // they are still at it, whatever comes of this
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
      if (f.mend) {
        const gone = this.goneFrom(last, f);
        if (gone === false) {
          Object.assign(last, { at: Date.now(), request: talk.request, demands: { ...last.demands, keep: [...new Set([...(last.demands?.keep || []), ...(f.demands?.keep || [])])] } });
          return { answer: f.lost ? `“${f.lost}” is still in there.` : 'They’re all still in there, just as you had them.' };
        }
      }
      if (f.do === 'live') return this.live(last, signal).then((r) => r || { answer: 'I can’t type over it here, so it stays as it is.' });
      // They took their own text back: a new wish is about that one, not about what they did not want.
      if (last.undone && !f.mend && !['again', 'version', 'versions', 'original', 'set'].includes(f.do)) last = { ...last, out: last.source, versions: [last.source], offered: false, wishes: [], choice: {} };
      const versions = last.versions || [last.out], here = versions.lastIndexOf(last.out);
      const which = f.do === 'version' ? (f.which < 0 ? (here < 0 ? versions.length : here) - 1 : f.which - 1) : null;
      if (f.do === 'original' || (which !== null && (which < 0 || (which === 0 && versions.length === 1)))) return this.original(last, signal);
      talk.emit('caption', { kind: 'clear' });
      if (f.do !== 'version') talk.setState('thinking', f.doing);
      const again = f.do === 'again', back = f.do === 'version', wish = again || back ? last.wishes.at(-1) : f.wish;
      const pinned = back || f.do === 'set';
      const made = back ? { out: versions[which], bad: [] } : f.do === 'set' ? { out: f.out, bad: [] } : await this.next(last, f, signal);
      if (made === undefined || signal.aborted) return true;
      if (made?.list) return this.offer({ ...last, versions: [], w: last.w }, f.more && !last.offered ? [last.out, ...made.list] : f.more ? [...last.versions, ...made.list] : made.list, f.versions + (f.more ? last.versions.length : 0));
      if (made && !made.out && made.kept) return this.stays(made, f.do === 'versions' ? { versions: 2 } : f);
      if (made?.missing) return { answer: 'I don’t find such a part in it, so I left it.' };
      if (!made?.out) return { answer: back ? `There ${versions.length === 1 ? 'is only one version' : `are only ${versions.length} versions`} so far.` : 'I can’t do that with this text, so I left it as it is.' };
      const { out } = made;
      const first = last.offered && !last.inPlace && !last.undone; // none of them is in the document yet
      if (out.trim() === last.out.trim() && !(first && back)) return { answer: made.dialect ? unchanged(out, made.dialect) : f.step || again || f.choice?.level ? 'It came out just the same, so I left it.' : 'It’s that already, so I left it.' };
      const keeps = again || pinned, known = versions.includes(out);
      const next = { ...last, out, w: keeps ? { ...last.w, fix: false } : f, was: keeps ? null : last.out, versions: pinned && known ? versions : [...(last.offered && !back ? [] : versions), out].slice(-9), offered: back ? last.offered : false, demands: keeps ? last.demands : f.mend ? { ...last.demands, ...(f.demands?.keep ? { keep: [...new Set([...(last.demands?.keep || []), ...f.demands.keep])] } : {}) } : together(last.demands, f.demands),
        choice: f.all ? f.all : keeps || f.mend ? last.choice : { ...choiceFrom(last.choice, f), ...lasting(f.choice) }, changes: null, bad: made.bad, kept: made.kept, wishes: keeps ? last.wishes : [...last.wishes, wish].slice(-6),
        done: f.picked ? `The ${NTHS[which + 1]} one is in.` : back ? `That’s ${f.which < 0 ? 'the version before' : `version ${which + 1}`} again.` : f.done, to: f.to || last.to };
      if (last.adopted && !last.inPlace) {
        const s = await this.found(last, signal);
        if (signal.aborted) return true;
        next.s = s || { ...last.s, editable: false };
        Object.assign(next, { adopted: false, before: this.mark(last.win) });
        await soon(next.before);
      } else if (first) {
        const since = Date.now();
        let s = await selected.take({ write: true, signal });
        if (signal.aborted) return true;
        if (!(s && !s.no && same(s.text, last.old))) s = await this.found({ ...last, now: last.old }, signal);
        if (signal.aborted) return true;
        next.s = s ? { ...s, since: s.since || since } : { ...last.s, editable: false };
      } else if (last.typed && !last.undone) {
        // Their own text comes back first here too, so that it is always the one below.
        const back = !!last.back && (await last.back(signal).catch(() => false)), since = Date.now();
        if (signal.aborted) return true;
        const s = back ? (await selected.take({ write: true, signal })) : null, held = s && !s.no && same(s.text, last.old) ? { ...s, since } : back ? await this.found({ ...last, now: last.old }, signal) : null;
        if (signal.aborted) return true;
        Object.assign(next, { typed: false, wasTyped: true, back: null, s: held || { ...last.s, editable: false } });
      } else if (last.inPlace && !last.undone) {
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
        return { answer: honest(HERE, next), known: 'The next version of the text is in the card.' };
      }
      return this.land(next, signal);
    });
  }

  /** What they say is missing, or must stay: false when it is all there. */
  goneFrom(last, f) {
    if (f.lost) return !had(f.lost, last.out);
    if (!f.demands?.keep) return true;
    return staying(f.demands.keep, last.source, last.out).length > 0;
  }

  /** The next version: put together from those there are, where that is enough, or written anew. */
  async next(last, f, signal) {
    const { source, rich } = last, w = last.w || { wish: last.wishes[0] }, out = last.out;
    const again = f.do === 'again', part = f.only || f.spare;
    const choice = f.all || choiceFrom(last.choice, f), force = (x, text = source) => this.inForce(x, text, { win: last.s, choice });
    if (f.drop) {
      const at = locate(out, f.drop);
      return at ? { out: without(out, at), bad: [] } : { missing: true };
    }
    if (part) {
      const ready = f.mine ? spliced(source, out, part, true) : f.only ? spliced(source, out, part) : spliced(out, source, part);
      if (ready) return { out: ready, bad: [] };
      const { part: _, spare: __, ...plain } = w;
      return this.words({ ...plain, fix: false, [f.only ? 'part' : 'spare']: part }, source, { rich, choice: force(w) }, signal);
    }
    const plain = { ...w, fix: false, local: undefined, swap: undefined, part: undefined, spare: undefined, versions: undefined, live: undefined };
    if (f.do === 'versions') {
      const text = last.adopted || !last.wishes.length ? out : source, wish = last.wishes.join(', then ') || f.wish;
      return this.words({ ...plain, dialectOnly: undefined, wish: last.adopted ? 'Say this in other words' : wish, versions: f.versions }, text, { rich, demands: last.demands, choice: force(plain), than: last.offered ? last.versions : f.more ? [out] : [] }, signal);
    }
    if (f.mend) {
      const wish = f.lost ? `Do it again from this text, staying close to it. The last try left out “${f.lost}”; it has to be in there.` : f.demands?.keep ? `Do it again from this text, and keep every one of these exactly as it is: ${f.demands.keep.map((k) => (k === 'all' ? 'facts' : `${k}s`)).join(', ')}.` : 'Do it again from this text. The last try changed the meaning: say just what the text says, no more and no less.';
      return this.words({ ...plain, dialectOnly: undefined, wish, lost: f.lost, demands: { ...last.demands, ...(f.demands || {}) } }, source, { rich, before: last.wishes, choice: force(plain) }, signal);
    }
    // One part once more: of what stands there now, the rest stays.
    if (again && f.part) return this.words({ ...plain, dialectOnly: undefined, part: f.part, wish: last.wishes.at(-1) || 'Say it in other words', choice: { change: 'clearly' }, demands: {} }, out, { again: true, rich, choice: force(plain, out) }, signal);
    if (again) return this.words(plain, out, { original: source, before: [], again: true, rich, choice: force(plain) }, signal);
    return this.words(toDialect(f, out), out, { original: source, before: last.wishes, demands: last.demands, rich, choice: force(f, out) }, signal);
  }

  // ------------------------------------------------------------------------ from the card ---
  /** What is pressed there, see renderer/text.js. @returns what to say, if anything */
  async act(what, value) {
    const last = this.last && Date.now() - this.last.at < FRESH_MS ? this.last : null;
    if (!last) return { answer: 'That was too long ago. Select the text once more.' };
    last.request = this.talk.request || 0;
    const made = () => pairs(last.source, last.out), i = Number(value?.i ?? value), set = async (out, done) => {
      // The comparison stays open: there may be another sentence that they want to see to.
      const open = this.card.shown && this.card.now?.mode === 'compare', r = await this.goOn(last, { do: 'set', out, done }, '');
      return open && this.last?.out === out && this.last.inPlace ? this.compare(this.last, r) : r;
    };
    const put = (p, words) => `${last.out.slice(0, p.is[0])}${words}${last.out.slice(p.is[1])}`.replace(/[ \t]{2,}/g, ' ').trim();
    switch (what) {
      case 'version': return Number(value) ? this.goOn(last, { do: 'version', which: Number(value), picked: !!last.offered }, '') : this.goOn(last, { do: 'original' }, '');
      case 'compare': return this.compare(last);
      case 'choose': return this.choose(last, value || {});
      case 'live': {
        if (!this.over) return { answer: 'I can’t type over it here.' };
        return this.goOn(last, { do: 'live' }, '');
      }
      case 'mine': {
        const p = made()[i];
        return p ? set(put(p, last.source.slice(...p.was)), 'That sentence is yours again.') : null;
      }
      case 'ways': {
        const p = made()[i], text = p && last.out.slice(...p.is);
        if (!text) return null;
        return this.during(async (signal) => {
          const { beside } = require('./craft');
          const got = await this.words({ wish: 'Say this sentence in other words', versions: 3, choice: { change: 'clearly' }, demands: {} }, text, { around: beside(last.out, ...p.is), choice: last.choice, quiet: true }, signal);
          if (got === undefined || signal.aborted) return true;
          if (!got?.list) return { answer: 'I found no other way to say that one.' };
          last.ways = { at: i, list: got.list };
          return this.compare(last);
        });
      }
      case 'way': {
        const p = made()[i], words = last.ways?.at === i && last.ways.list[Number(value?.n)];
        last.ways = null;
        return p && words ? set(put(p, words), 'Changed that sentence.') : null;
      }
      default: return null;
    }
  }

  /** A level, a dialect or a tone from the card: one request, or none when that version is there already or the PC knows how. */
  choose(last, patch) {
    const all = manner.clean({ ...last.choice, ...patch }), names = manner.clean(patch), key = JSON.stringify(Object.entries(all).sort()), done = (last.made ||= new Map());
    done.set(JSON.stringify(Object.entries(last.choice || {}).sort()), last.out);
    const before = done.get(key);
    if (before) return this.goOn(last, { do: 'set', out: before, all, done: ways.saying({ choice: names }).done }, '');
    if (!Object.keys(all).length && !last.wishes.some((x) => !x.startsWith('Make it '))) return this.goOn(last, { do: 'original' }, '');
    const wish = Object.keys(names).length ? `Make it ${manner.inWords(names)}` : 'Write it as the text is written', dialectOnly = Object.keys(names).length === 1 && !!names.dialect;
    return this.goOn(last, { do: 'tweak', wish, choice: names, all, demands: {}, ...(dialectOnly ? { dialectOnly } : {}), ...ways.saying({ choice: names }) }, '');
  }

  /** Old and new, sentence by sentence. */
  compare(last, answer) {
    this.openCard({ ...this.beside(last), title: 'Before and after', mode: 'compare', text: last.out, pairs: pairs(last.source, last.out), replace: (!last.inPlace && this.card.now?.replace) || undefined, ...(last.ways ? { ways: last.ways } : {}) });
    return answer || { answer: '', quiet: true };
  }

  /** "What did you change?" @param beside they want to see both, however little it is */
  changed(last, beside = false) {
    last.request = this.talk.request || 0;
    const all = last.changes || differences(unmarked(last.source), unmarked(last.out));
    if (!all.length) return { answer: 'Nothing is different.' };
    if (beside || all.length > FEW) {
      const list = pairs(last.source, last.out).filter((p) => p.words.length), off = list.filter((p) => p.facts.length).length;
      return this.compare(last, { answer: `${counted(list.length, 'sentence')} ${list.length === 1 ? 'is' : 'are'} different.${off ? ` Please look at ${off === 1 ? 'one' : counted(off, 'place')} where a fact reads differently.` : ''} Yours and mine are on the card.`, known: 'The old and the new text are side by side on a card on the screen.' });
    }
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
    if (last.typed && last.back && (await last.back(signal).catch(() => false))) {
      Object.assign(last, { undone: true, typed: false, at: Date.now(), request: this.talk.request });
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
    if (manner.deceives(wish)) throw new Error('that is to make somebody believe something, so it was not done. Tell them you can help them put it in their own words');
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
    const text = rich ? core(s.marks).words : words, w = toDialect({ ...asWish(wish), versions: undefined, live: undefined }, text);
    const made = await this.craft.make(text, w, { rich, signal, onCost, choice: this.inForce(w, text, { win: s }) }), out = made?.out;
    if (made?.kept === 'all') throw new Error('each new version changed a fact, so the text was left as it is');
    const put = out && fit(s, out, { rich });
    if (!put) throw new Error('that cannot be done with this text');
    if (!(await this.selected.replace(s, put, { since, signal }))) throw new Error('the text was no longer selected, so nothing was changed');
    return `The selected text has been replaced.${made.bad.length ? ` Not met yet: ${made.bad.map((x) => x.say).join(' ')}` : ''}`;
  }
}

const HERE = 'Here it is to copy.';
const counted = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** What is said when it is done, without a claim that is not true: a wish that could be checked may still not be met. */
function honest(done, last) {
  const { bad = [], out, demands: d, w = {}, was, source, kept, choice } = last, what = new Set(bad.map((x) => x.what)), fact = bad.some((x) => x.fact);
  const own = kept ? ` ${kept === 1 ? 'One sentence is' : `${upper(COUNTS[kept] || String(kept))} sentences are`} still yours: I couldn’t reword ${kept === 1 ? 'it' : 'them'} without changing a fact.` : '';
  if (what.has('left')) return `${done}${own} ${bad.find((x) => x.what === 'left').say}`;
  if (what.has('length')) return `This is as close as I got: ${d?.size ? `it’s ${counted(countOf(out, d.size.unit), { letter: 'character', item: 'point' }[d.size.unit] || d.size.unit)}` : 'the length is not quite what you asked for'}.${own}`;
  if (fact && bad.some((x) => /^(?:links?|numbers?|dates?|money|units?)$/.test(x.what))) return `${done}${own} Please check the numbers and links in it, some look different.`;
  if (fact || what.has('missing')) return `${done}${own} Please read it over, something may be missing.`;
  // What was asked for now is told as it was measured.
  const now = Object.fromEntries(Object.entries({ level: w.choice?.level, dialect: w.choice?.dialect, step: w.step }).filter(([, v]) => v));
  if (Object.keys(now).length && !w.part && (was ?? source) !== undefined) {
    const told = manner.tells(now, was ?? source, out, { step: w.step || 0 }) || {};
    if (told.said) return `${done === HERE ? `${HERE} ` : ''}${told.said}${own}`; // where it did not go in, that is the first thing to know
  }
  if (what.has('grown')) return `${done}${own} It came out longer than yours.`;
  if (what.has('change')) return `${done}${own} Much of it is still as you had it.`;
  return what.size ? `This is as close as I got, but it’s not quite what you asked for.${own}` : `${done}${own}`;
}
const SHOWN = 3, FEW = 6; // up to here the changes are a list of words, beyond it the sentences stand side by side
const upper = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const gradeOf = (n) => `grade ${Math.max(1, Math.round(n))}`;
/** What goes on being so for this text: how much was to change does not. */
const lasting = (choice = {}) => Object.fromEntries(Object.entries(choice || {}).filter(([k, v]) => v && k !== 'change'));
/** "Simpler" goes from where the text is, so a level of before is over. */
const choiceFrom = (choice = {}, f) => (f.step && !f.choice?.level ? { ...choice, level: undefined } : { ...choice });
/** Nothing for the money: a dialect of this language whose words the PC knows all. */
const free = (w, text) => w.dialectOnly && !w.to && manner.swap(text, w.choice.dialect, { spelling: /\bspell/i.test(w.wish) }).how === 'table';
const unchanged = (text, key) => (manner.dialect(text)?.key === key ? `It’s in ${manner.say(key)} already, so I left it.` : `I found nothing in it that is different in ${manner.say(key)}, so I left it.`);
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
