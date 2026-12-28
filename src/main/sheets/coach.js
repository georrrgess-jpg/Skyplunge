'use strict';
// Bob beside an open worksheet: looks at an answer, helps in small steps, shows the solution one step after the other, reads
// their own working and says where it goes wrong, and marks all of it at the end. What he says is kept with the question.
// It knows nothing of windows and voices; what it returns is told to whoever shows or speaks it.
const EventEmitter = require('events');
const { here, read, blank, tidy, said } = require('./marks');
const { keyOf, text, stands, flat } = require('./check');
const { similar } = require('./make');
const { slip } = require('./sums');
const { blot } = require('../memory/secrets');

const IDLE = 3 * 60e3; // of a longer pause only so much counts as time at work
const RIGHT = ['That’s right.', 'Yes, that’s it.', 'Correct.', 'Exactly.'], NOT = ['Not yet.', 'Not quite.', 'Not there yet.'];
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const end = (s) => (!s || /[.!?…:]$/.test(s) ? s : `${s}.`);
const LOOK = `You sit beside a learner who is stuck on a question, and look at what they have written so far.
Reply with {"right":"","slip":"","where":"","next":""}.
- right: what is right in their working, in one short sentence, or "" when nothing is.
- slip: the first place where it goes wrong and why, in one or two short sentences, or "" when nothing is wrong and they only have to go on.
- where: the words or signs of their working where it goes wrong, copied letter by letter, or "".
- next: one small thing to do now, as a question or a nudge. Never the answer itself, and never more than one step.
- Judge their own way of doing it, also when it is another than the one of the key. Speak to them, plain and kind, in the language of the question. Formulas between dollar signs.`;
const TELL = `You sit beside a learner who works on a question and asks you something about it.
Reply with {"say":""}: 1 to 4 short plain sentences that answer exactly what they ask, in the language of the question. Formulas between dollar signs, no lists.
- As long as they have not seen the answer, do not give it away unless they ask for it in so many words: lead them one step on instead.
- If they ask about something else than learning, say that this is for the worksheet.`;

/** Events: 'change' when there is something new to show */
class Coach extends EventEmitter {
  /** @param deps { sheets: the store, once: see text/once.js, may() whether the model may be asked, now } */
  constructor({ sheets, once, may = () => true, now = Date.now }) {
    super();
    Object.assign(this, { sheets, once, may, clock: now, now: null });
  }

  get sheet() {
    return this.now?.sheet || null;
  }
  get q() {
    return this.sheet?.questions[this.sheet.at] || null;
  }
  open(sheet) {
    if (this.sheet !== sheet) this.leave(), (this.now = { sheet, at: this.clock(), asking: null, turn: 0 });
    this.sheets.used(sheet);
    this.emit('change');
    return sheet;
  }
  leave() {
    if (!this.now) return;
    this.touch();
    this.now.asking?.stop.abort();
    this.now = null;
    this.emit('change');
  }
  /** They are at it: the time counts, and what is said is for the sheet. */
  touch() {
    const { now } = this, at = this.clock();
    if (!now) return;
    if (!now.sheet.done) now.sheet.spent += Math.min(now.sheet.timed ? Infinity : IDLE, Math.max(0, at - now.at));
    now.at = at;
  }
  /** When the time of a test is over, as the clock of this PC shows it; 0 when it has none, or is handed in. */
  get until() {
    const { sheet: s } = this;
    return s?.timed && s.minutes && !s.done ? this.now.at + s.minutes * 60e3 - s.spent : 0;
  }
  /** They need a little longer, from now on. */
  longer(minutes = 5) {
    const { sheet: s } = this;
    this.touch();
    s.minutes = Math.ceil(s.spent / 60e3) + minutes;
    this.changed();
  }
  changed() {
    this.sheets.changed(this.sheet);
    this.emit('change');
  }
  one(id) {
    const q = id ? this.sheet?.questions.find((x) => x.id === id) : this.q;
    if (!q) throw new Error('That question is no longer there.');
    return q;
  }
  go(i) {
    const { sheet } = this, n = Math.min(sheet.questions.length - 1, Math.max(0, i));
    this.touch();
    sheet.at = n;
    this.changed();
    return this.q;
  }
  work(q = this.q) {
    return this.sheets.work(this.sheet, q);
  }
  /** What they have written. A mark on something else is no longer theirs. */
  answer(id, a) {
    const q = this.one(id), w = this.work(q), next = tidy(q, a);
    this.touch();
    if (JSON.stringify(next) === JSON.stringify(w.a)) return;
    w.a = next;
    if (!this.sheet.done) w.mark = null;
    this.changed();
  }
  /** Keeps what he says with the question. @returns { text } as it is told */
  say(q, kind, words, { title = '', where = '', you = '', keep = true } = {}) {
    const w = this.work(q);
    if (keep) {
      // Tried twice, the last word on it is enough.
      if (['good', 'bad'].includes(kind)) w.said = w.said.filter((s) => !['good', 'bad'].includes(s.kind));
      w.said.push({ kind, title, text: words, where, you });
      w.said = w.said.slice(-12);
    }
    this.changed();
    return { text: words, title, kind };
  }
  /** In a test he keeps quiet until it is handed in. */
  quiet() {
    return this.sheet && !this.sheet.help && !this.sheet.done;
  }
  hush(q) {
    return this.say(q, 'note', 'This is a test, so I help once you have handed it in. If you want help now, turn it on above.', { keep: false });
  }

  /** One thing at a time that needs the model. @returns what came of it, or null when it was stopped */
  async asks(what, q, work) {
    const { now } = this;
    if (now.asking) throw new Error('One moment, I’m still looking at the last one.');
    if (!this.may()) throw Object.assign(new Error('For that I need your OpenAI key. Add it in the settings.'), { code: 'key' });
    const mine = (now.asking = { what, id: q?.id || '', stop: new AbortController() });
    this.emit('change');
    try {
      const got = await work(mine.stop.signal);
      return mine.stop.signal.aborted || this.now !== now ? null : got;
    } catch (e) {
      if (mine.stop.signal.aborted || this.now !== now) return null;
      throw e;
    } finally {
      if (now.asking === mine) now.asking = null;
      this.emit('change');
    }
  }
  stop() {
    const on = !!this.now?.asking;
    this.now?.asking?.stop.abort();
    return on;
  }

  // --- help in small steps ------------------------------------------------------------------------
  hint(id) {
    const q = this.one(id), w = this.work(q);
    this.touch();
    if (this.quiet()) return this.hush(q);
    if (w.hints >= q.hints.length) return this.step(q.id);
    return this.say(q, 'hint', q.hints[w.hints++], { title: q.hints.length > 1 ? `Hint ${w.hints} of ${q.hints.length}` : 'Hint' });
  }
  /** The next step of the solution, and after the last the answer. */
  step(id) {
    const q = this.one(id), w = this.work(q);
    this.touch();
    if (this.quiet()) return this.hush(q);
    const s = q.steps[w.steps];
    if (s) {
      w.steps++;
      const last = w.steps === q.steps.length;
      if (last) w.seen = true;
      return this.say(q, 'step', [s.do, s.why].filter(Boolean).join('\n\n'), { title: `Step ${w.steps} of ${q.steps.length}` });
    }
    if (w.steps > q.steps.length) return this.say(q, 'note', 'That was all of it. Try one like it to see whether it stayed.', { keep: false });
    w.steps = q.steps.length + 1;
    w.seen = true;
    return this.say(q, 'why', this.solution(q), { title: 'The answer' });
  }
  /** The answer and what belongs to it, in words. */
  solution(q) {
    const lines = q.type === 'match' ? q.left.map((l, i) => `- ${l}: **${q.pairs[i]}**`).join('\n') : q.type === 'order' ? q.items.map((x, i) => `- ${i + 1}. ${x}`).join('\n') : q.gaps && q.gaps.length > 1 ? q.gaps.map((g, i) => `- ${i + 1}: **${g.a}**`).join('\n') : q.type === 'write' ? q.a : `**${keyOf(q)}**`;
    return [lines, q.because, q.mistake && `A common mistake: ${q.mistake}`, q.unsure && 'I could not check this one, so compare it with your class.'].filter(Boolean).join('\n\n');
  }

  /** The whole of it, when they ask for it in so many words. */
  reveal(id) {
    const q = this.one(id), w = this.work(q);
    this.touch();
    if (this.quiet()) return this.hush(q);
    w.seen = true;
    w.steps = q.steps.length + 1;
    return this.say(q, 'why', this.solution(q), { title: 'The answer' });
  }

  // --- looking at what they did ---------------------------------------------------------------------
  /** Looks at one answer, here if that can be told here. */
  async check(id) {
    const q = this.one(id), w = this.work(q);
    this.touch();
    if (this.quiet()) return this.hush(q);
    const first = here(q, w.a);
    if (first.state === 'blank') return this.say(q, 'note', 'Write your answer first, then I look at it. If you don’t know how to begin, take a hint.', { keep: false });
    let m = { ...first, by: 'here' };
    if (first.open && first.slip) Object.assign(m, { got: Math.max(first.got, Math.min(q.points / 2, q.points - 0.5)), state: 'almost', remark: this.off(first.slip), where: '' });
    else if (first.open) {
      const got = this.may() ? await this.asks('check', q, (signal) => read(this.once, [{ id: q.id, q, a: w.a, first }], { signal, texts: q.text ? [this.sheet.texts[q.text - 1]].filter(Boolean) : [] })) : new Map();
      if (!got) return null;
      m = got.get(q.id) || { ...m, by: '', remark: this.may() ? 'I’m not sure about this one. Compare it with the answer and judge yourself.' : 'I can’t judge this one without your OpenAI key. Compare it with the answer and judge yourself.' };
      if (m.state === 'open') w.seen = true;
    }
    if (!this.sheet.questions.includes(q)) return null;
    w.tries++;
    w.mark = m;
    if (m.state === 'open') return this.say(q, 'note', [m.remark, this.solution(q)].join('\n\n'), { title: 'Your call' });
    const n = this.now.turn++;
    if (m.state === 'right') return this.say(q, 'good', [m.remark || RIGHT[n % RIGHT.length], q.type === 'true' && q.because, w.tries > 1 && !m.remark && 'You found it yourself.'].filter(Boolean).join(' '), { title: 'Right' });
    const help = m.remark || (w.tries > 1 && q.mistake && !this.gives(q, q.mistake) ? q.mistake : '');
    return this.say(q, 'bad', [m.state === 'almost' ? help || 'Part of it is right.' : `${NOT[n % NOT.length]} ${help}`.trim(), !m.remark && (w.hints < q.hints.length ? 'Take a hint, or try again.' : 'Look at the next step, or try again.')].filter(Boolean).join(' '), { title: m.state === 'almost' ? 'Almost' : 'Not yet', where: m.where });
  }
  gives(q, words) {
    return stands(keyOf(q), words);
  }
  off(s) {
    return `Look at $${s.left} = ${s.right}$ once more: $${s.left}$ is $${s.is}$. The way you go about it can still be right.`;
  }
  /** "Is it 42?": said, not written. It is taken over when it is right. */
  tried(words, id) {
    const q = this.one(id), a = this.spoken(q, words);
    if (a === null) return null;
    const got = here(q, tidy(q, a));
    if (got.state === 'blank' || got.open) return null;
    this.answer(q.id, a);
    return this.check(q.id);
  }
  /** What they said, as an answer to this question, or null. */
  spoken(q, words) {
    const t = String(words).trim().replace(/[.?!]+$/, ''), w = this.work(q);
    if (q.type === 'choice' || q.type === 'many') {
      const letter = /^(?:(?:option|answer|letter|number|choice) )?\(?([a-h])\)?$/i.exec(t)?.[1], i = letter ? letter.toUpperCase().charCodeAt(0) - 65 : q.choices.findIndex((c) => flat(c) === flat(t));
      if (!(i >= 0 && i < q.choices.length)) return null;
      return q.type === 'many' ? [...new Set([...(w.a || []), i])] : i;
    }
    if (q.type === 'true') return /^(?:it'?s )?(?:true|right|yes)$/i.test(t) ? { ...w.a, v: true } : /^(?:it'?s )?(?:false|wrong|no|not true)$/i.test(t) ? { ...w.a, v: false } : null;
    if (q.type === 'solve') return { ...(w.a || {}), final: t };
    if (q.type === 'gaps' || q.type === 'label' || q.type === 'table') {
      const now = tidy(q, w.a), at = now.findIndex((x) => !x.trim());
      return at < 0 ? null : now.map((x, i) => (i === at ? t : x));
    }
    return ['short', 'number', 'write'].includes(q.type) ? t : null;
  }

  /** "I'm stuck": reads what they have so far and says what is right in it and where it goes wrong. */
  async stuck(id) {
    const q = this.one(id), w = this.work(q);
    this.touch();
    if (this.quiet()) return this.hush(q);
    if (blank(q, w.a)) {
      const more = w.hints < q.hints.length ? this.hint(q.id) : this.step(q.id);
      return { ...more, text: `Let’s begin together. ${more.text}` };
    }
    const own = said(q, w.a), off = q.type === 'solve' && slip(w.a.work, { all: true });
    if (off) return this.say(q, 'bad', this.off(off), { title: 'Here it goes wrong', where: this.piece(own, off) });
    if (!this.may()) return this.check(q.id);
    const got = await this.asks('stuck', q, (signal) => this.once.data(LOOK, { question: JSON.stringify({ question: q.q, ...(q.choices && { choices: q.choices }), key: keyOf(q), solution: q.steps.map((s) => s.do) }), working: blot(own).slice(0, 6000) }, 'What is right in it so far, where does it go wrong, and what is the next small step?', { signal }));
    if (!got) return this.now ? this.say(q, 'note', 'I could not make sense of it just now. Take a hint, or look at the next step.', { keep: false }) : null;
    const [right, wrong, next] = ['right', 'slip', 'next'].map((k) => text(got[k], 500)), where = text(got.where, 200), safe = next && !(w.seen ? false : split5(keyOf(q)) && this.gives(q, next)) ? next : '';
    const words = [right, wrong, safe].filter(Boolean).map(end).join('\n\n');
    if (!words) return this.hint(q.id);
    return this.say(q, wrong ? 'bad' : 'note', words, { title: wrong ? 'Here it goes wrong' : 'So far so good', where: where && stands(where, own) ? where : '' });
  }
  piece(own, off) {
    const [left, right] = [off.left, off.right].map((s) => s.trim()), at = own.indexOf(left), to = own.indexOf(right, at + left.length);
    return at >= 0 && to >= 0 && to - at - left.length < 6 ? own.slice(at, to + right.length) : '';
  }

  /** What they ask about the question, in their own words. */
  async ask(words, id) {
    const q = this.one(id), w = this.work(q), asks = text(words, 600);
    this.touch();
    if (this.quiet()) return this.hush(q);
    if (!asks) return null;
    const material = { question: JSON.stringify({ question: q.q, ...(q.choices && { choices: q.choices }), key: keyOf(q), solution: q.steps, mistake: q.mistake, seen: w.seen }), answer: blot(said(q, w.a)).slice(0, 4000), before: w.said.slice(-3).map((s) => s.text).join('\n') };
    const got = await this.asks('ask', q, (signal) => this.once.data(TELL, material, `They ask: “${asks}”`, { signal }));
    if (!this.now) return null;
    const say = text(got?.say, 1500);
    return say ? this.say(q, 'why', say, { title: 'You asked', you: asks }) : this.say(q, 'note', 'I have no answer to that just now. Ask it once more in other words.', { keep: false });
  }

  /** One more like it, right behind it. */
  async similar(id, { harder = false } = {}) {
    const q = this.one(id), { sheet } = this;
    this.touch();
    const got = await this.asks('similar', q, (signal) => similar(this.once, q, { signal, avoid: sheet.questions, harder }));
    if (!this.now || this.sheet !== sheet) return null;
    if (!got) return this.say(q, 'note', 'I could not make a good one just now. Try it once more.', { keep: false });
    const put = this.sheets.put(sheet, { ...got, extra: true }, q.id);
    sheet.at = sheet.questions.indexOf(put);
    sheet.done = null;
    this.changed();
    return { text: `Here is one like it.\n${put.q}`, kind: 'next' };
  }

  // --- the end -------------------------------------------------------------------------------------------
  /** Marks everything. What nobody could judge stays open, and they say themselves how it was. */
  async finish() {
    const { sheet } = this, open = [];
    this.touch();
    for (const q of sheet.questions) {
      const w = this.work(q);
      if (w.mark && w.mark.state !== 'open' && w.mark.state !== 'blank') continue;
      const m = here(q, w.a);
      if (m.open) open.push({ id: q.id, q, a: w.a, first: m });
      w.mark = { ...m, by: 'here' };
    }
    let trouble = '';
    if (open.length && this.may()) {
      try {
        const got = await this.asks('finish', null, (signal) => read(this.once, open, { signal, texts: sheet.texts }));
        if (!got) return null;
        for (const [k, m] of got) this.sheets.work(sheet, sheet.questions.find((q) => q.id === k)).mark = m;
      } catch (e) {
        trouble = e.message;
      }
    }
    sheet.done = this.clock();
    const s = this.sheets.sum(sheet), left = this.left(sheet);
    sheet.scores.push({ at: sheet.done, part: s.part });
    sheet.scores = sheet.scores.slice(-20);
    this.changed();
    return { text: [s.of && `You have ${s.got} of ${many(s.of, 'point')}${left ? ' so far' : ''}.`, left && `${many(left, 'answer')} I could not judge${trouble ? `: ${end(trouble)}` : '.'} Say yourself how ${left === 1 ? 'it was' : 'they were'}.`, !left && s.topics[0]?.part < 0.7 && `Practise ${s.topics[0].topic} next.`].filter(Boolean).join(' '), kind: 'over' };
  }
  left(sheet = this.sheet) {
    return sheet.questions.filter((q) => sheet.work[q.id]?.mark?.state === 'open').length;
  }
  /** They know better how it was: 'yes', 'half' or 'no'. */
  claim(id, how) {
    const q = this.one(id), w = this.work(q), got = how === 'yes' ? q.points : how === 'half' ? q.points / 2 : 0;
    w.mark = { got, of: q.points, state: how === 'yes' ? 'right' : how === 'half' ? 'almost' : 'wrong', remark: '', parts: null, by: 'you', where: '' };
    if (this.sheet.done && this.sheet.scores.length) this.sheet.scores.at(-1).part = this.sheets.sum(this.sheet).part;
    this.changed();
    return { text: how === 'yes' ? 'Okay, it counts as right.' : how === 'half' ? 'Okay, it counts for half.' : 'Okay. It is worth another try later.' };
  }
  help(on) {
    this.sheet.help = !!on;
    this.changed();
  }
}
const split5 = (s) => s.length > 1 && s.split(/\s+/).length < 8;

/** What they missed, as cards for the study coach. */
function cardsOf(sheet) {
  const out = [], put = (q, a, more = {}) => a && a.length <= 200 && out.push({ q, a, also: more.also || [], hint: more.hint || '', topic: more.topic, from: more.from || '' });
  for (const q of sheet.questions) {
    const m = sheet.work[q.id]?.mark;
    if (!m || m.state === 'right') continue;
    const more = { topic: q.topic, hint: q.hints[0], from: q.from };
    if (q.type === 'match') q.left.forEach((l, i) => m.parts?.[i] !== true && put(`${q.q.replace(/[.:]$/, '')}: ${l}`, q.pairs[i], more));
    else if (q.type === 'gaps') put(q.q, q.gaps.map((g) => g.a).join(', '), { ...more, also: q.gaps.length === 1 ? q.gaps[0].also : [] });
    else if (q.type === 'true') put(`True or false? ${q.q}`, q.truth ? 'True' : 'False', { ...more, hint: '' });
    else if (['choice', 'short', 'number', 'solve'].includes(q.type)) put(q.q, keyOf(q), { ...more, also: q.also });
  }
  return out;
}

module.exports = { Coach, cardsOf, many };
