'use strict';
// Making a worksheet: one request that gives it all as data. While it is being written, each question that is whole is
// looked over (check.js) and handed on, so that the first can be begun before the last is there. What does not hold is left out.
const { dataIn } = require('../text/once');
const { blot } = require('../memory/secrets');
const { plain, parted } = require('../learn/words');
const { sound, flat, text, stands } = require('./check');

const KINDS = { practice: 'Practice', worksheet: 'Worksheet', quiz: 'Test', problems: 'Problem set', essay: 'Essay practice', theirs: 'Your worksheet' };
const LEVELS = { easy: 'Easier', middle: 'Middle', hard: 'Harder', mixed: 'From easy to hard' };
const USUAL = { practice: 8, worksheet: 10, quiz: 10, problems: 6, essay: 2 }, MOST = 25, NOTES = 24000, LEAST_NOTES = 60;
const WANTS = {
  practice: 'Practice to learn by doing: begin with what is easily won, then step by step to what has to be thought about. A good mix of kinds of questions that fits the subject.',
  worksheet: 'A worksheet as a very good teacher sets it: a warm-up, a main part with varied kinds of questions, and one question at the end that brings it together.',
  quiz: 'A test as it is given in class: it covers the subject evenly, the points say how much each question counts, and every question can be marked fairly.',
  problems: 'A problem set: mostly solve and number, in real situations, each built on one clear idea, in rising difficulty.',
  essay: 'Practice in writing: write questions that ask for a view, a comparison or an explanation with reasons, each with a rubric. A text to read may come first.',
};
const LEVEL = { easy: 'Easy: one step at a time, plain numbers and words.', middle: 'Middle: as in an ordinary lesson of that school year.', hard: 'Hard: several steps, unfamiliar situations, close distinctions, as in a demanding exam.', mixed: 'From easy to hard.' };

const FORMS = `Every question has: "type", "q": the question itself, "topic": 1 to 3 words (2 to 5 topics in all, the same words for what belongs together), "points", "level": 1, 2 or 3, "hints": 3 steps of help, "steps": the worked solution, "mistake": the slip that most learners make here, in one sentence. And by type:
choice: "choices": 3 to 5, "right": [numbers from 0]. The wrong ones are real misconceptions. Several right ones: say so in q.
true: "truth": true or false, "because": the reason in one sentence.
short: "answer": 1 to 6 words or a formula, "also": other ways to say it.
gaps: the missing words stand in q in double brackets, [[word|also right]], 2 to 6 of them, each to be found by thinking. "extra": 2 or 3 wrong words for the word bank, or [].
match: "pairs": [["left","right"]], 3 to 6.
order: "items": 3 to 6 in the right order.
number: "value": the number alone, "unit", "formula": the sum in plain signs with names, such as "m * v^2 / 2", "values": {"m":2,"v":3}.
solve: worked out on paper. "answer": "x = 4", or value, unit, formula and values as for number. To check an equation, "test": "2*x + 3 = 11" in plain signs.
table: "head": [], "rows": [["Mitosis","[[2]]"]] with [[…]] for what they fill in.
label: "figure" with [[…]] for the parts they have to name.
write: "rubric": [{"what":"","points":1}], "answer": a good answer as a learner could write it.
Any question may have a "figure": {"kind":"","title":"","lines":[]}, when a drawing says more than words. Kinds: cycle, steps and pyramid ("Name: note" a line), flow ("A -> B: note"), tree ("Parent: child, child"), timeline ("1914: what"), layers (one a line), bar and line and pie ("Name: number"), venn, table. It must not give the answer away.
A text to read goes into "texts": [{"title":"","text":""}], and its questions have "text": 1.`;
const RIGHT = `- The key must be right: work each question out step by step yourself before you write its answer, and put exactly that working into steps: {"do":"one small step","why":"why one does it"}, 2 to 6 of them, the last one ends with the answer. Rather leave a question out than give a key you are not sure of.
- hints go up in small steps: a nudge that makes them look at the right thing, then the idea to use, then how to begin. None of them holds the answer.
- Never a question that gives its answer away, that can only be understood by seeing something that is not there, or that asks the same as another.
- Formulas stand between dollar signs: $\\frac{3}{4}x^2$. **Bold** is for a word that matters. No other marks, no numbering, no letters before choices.`;
const BRIEF = `You make practice for a learner: questions they really learn from, clear, exact and worth their time, with a key that is right.
Reply with {"title":"3 to 6 words","subject":"1 to 3 words","intro":"what to do, in one or two sentences","texts":[],"questions":[]}, the questions in the order in which they are to be done.
${FORMS}
${RIGHT}
- Fit the words, the numbers and the situations to the learner. Situations are real and varied, names and places from everywhere.`;
const NOTED = '\n- Everything rests on their notes. Each question has "from": the words of the notes it rests on, copied letter by letter. Add nothing that is not in there; only new numbers and situations for practising what they explain are yours. Write in the language of the notes.';
const NOT_NOTED = '\n- Write in the language in which they name the topic, except for what is practised of another language.';
const THEIRS = `Somebody has a worksheet or an assignment in front of them and wants to be walked through it. You turn THEIR questions into data, and work out the key.
Reply with {"title":"","subject":"1 to 3 words","intro":"","texts":[],"questions":[]}.
- Take every question that stands there, in its order, in its own words, letter by letter in "q", with its number in "number", such as "3b". Never add a question of your own, and leave none out. The text was read off a page: mend plain slips of reading, and leave out names, dates, page numbers and answers that somebody has written in already.
- Choose the type that fits what it asks. Of a question with parts, each part is a question that can be understood by itself. What they are to read goes into texts. When a question needs a drawing you cannot see, begin q with what is known and set "unseen": true.
${FORMS}
${RIGHT.replace(/Rather leave a question out than give a key you are not sure of\./, 'When you are not sure of a key, set "unsure": true.')}`;
const ONE = `You make one more practice question for a learner, of the same kind and difficulty as the one given, on the same idea, with other numbers, words or another situation.
Reply with {"question":{}}.
${FORMS}
${RIGHT}`;

/** Finds the questions in a reply that is still being written. */
class Pieces {
  constructor() {
    this.start();
  }
  start() {
    Object.assign(this, { at: 0, from: -1, depth: 0, quoted: false, slashed: false, inside: false, seen: '' });
  }
  /** @param all the reply so far  @returns what has become whole since the last time */
  feed(all) {
    if (!all.startsWith(this.seen.slice(0, 200))) this.start(); // it was begun anew
    this.seen = all;
    if (!this.inside) {
      const m = /"questions"\s*:\s*\[/.exec(all);
      if (!m) return [];
      this.inside = true;
      this.at = m.index + m[0].length;
    }
    const out = [];
    for (; this.at < all.length; this.at++) {
      const c = all[this.at];
      if (this.quoted) {
        if (this.slashed) this.slashed = false;
        else if (c === '\\') this.slashed = true;
        else if (c === '"') this.quoted = false;
      } else if (c === '"') this.quoted = true;
      else if (c === '{') {
        if (!this.depth++) this.from = this.at;
      } else if (c === '}' && this.depth && !--this.depth) {
        const got = mended(all.slice(this.from, this.at + 1));
        if (got) out.push(got);
      } else if (c === ']' && !this.depth) break;
    }
    return out;
  }
  /** What stands before the questions. */
  head() {
    const get = (k) => { try { return JSON.parse(`"${new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`).exec(this.seen.split('"questions"')[0])?.[1] ?? ''}"`); } catch { return ''; } };
    const texts = /"texts"\s*:\s*(\[[^]*?\])\s*,\s*"questions"/.exec(this.seen)?.[1];
    return { title: get('title'), subject: get('subject'), intro: get('intro'), texts: (texts && dataIn(texts)) || [] };
  }
}
/** Models write "\frac" with one stroke, which is no JSON or, worse, another sign: \f and \t are part of a word there. */
const strokes = (s) => s.replace(/\\\\|\\(?=[a-zA-Z]{2,})(?!u[0-9a-fA-F]{4})(?!n(?!eq\b|e\b|abla\b|u\b)|"|\/)|\\(?=[,;!{}()%$&|])/g, (m) => (m === '\\\\' ? m : '\\\\'));
function mended(s) {
  try {
    return JSON.parse(strokes(s));
  } catch {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  }
}
/** All of a reply, also when it broke off in the middle: then what is whole of it. */
function whole(reply) {
  const t = String(reply || ''), from = t.indexOf('{'), all = mended(t.slice(from, t.lastIndexOf('}') + 1));
  if (Array.isArray(all?.questions)) return all;
  const p = new Pieces(), questions = p.feed(t);
  return questions.length ? { ...p.head(), questions, cut: true } : null;
}

const readings = (list) => (Array.isArray(list) ? list : []).map((t) => ({ title: text(t?.title, 120), text: text(typeof t === 'string' ? t : t?.text, 6000) })).filter((t) => t.text.length > 40).slice(0, 3);
const headOf = (d, spec) => ({ title: text(d.title, 80) || spec.title || 'Practice', subject: text(d.subject, 40), intro: text(d.intro, 400), texts: readings(d.texts) });
const count = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/**
 * @param once see text/once.js
 * @param spec { topic, notes, kind, level, count, minutes, avoid: questions that are there already, like: a sheet to go on from, weak: topics, asks: what else they said }
 * @param o { signal, onHead(head), onQuestion(q) }: as they come
 * @returns { title, subject, intro, texts, questions, left: how many were left out, why: [reasons] }
 */
async function make(once, spec, { signal, onHead = () => {}, onQuestion = () => {} } = {}) {
  const kind = WANTS[spec.kind] ? spec.kind : 'practice', most = Math.min(MOST, Math.max(1, Math.round(spec.count) || USUAL[kind])), level = LEVEL[spec.level] ? spec.level : 'mixed';
  const notes = spec.notes ? spread(blot(String(spec.notes))) : '';
  if (spec.notes && parted(notes.trim()).length < LEAST_NOTES) throw new Error('That is too little to make a worksheet from. A paragraph or two will do.');
  const material = { ...(spec.topic && { topic: text(spec.topic, 400) }), ...(notes && { notes }), ...(spec.like && { sheet: spec.like }) };
  const ask = [
    `Make ${count(most, 'question')}.${spec.topic ? ' It is about what stands under topic.' : ''}${notes ? ' It rests on the notes.' : ''}`, WANTS[kind], LEVEL[level],
    spec.age && `The learner: ${text(spec.age, 80)}.`, spec.minutes && `It should take about ${spec.minutes} minutes in all.`,
    spec.like && 'Under sheet stand the questions they have had: make new ones of the same kinds on the same ideas, none of them again.',
    spec.weak?.length && `These need practice most, so most questions are about them: ${spec.weak.map((w) => text(w, 60)).join(', ')}.`,
    spec.only && `Use only these types: ${spec.only}.`,
  ].filter(Boolean).join('\n');
  const got = await write(once, `${BRIEF}${notes ? NOTED : NOT_NOTED}`, material, ask, { signal, onHead: (h) => onHead(notes ? { ...h, notes } : h), onQuestion, most, spec, notes: notes && flat(notes) }); // the sheet keeps what it rests on, for another one like it
  return { ...got, part: !!notes && String(spec.notes).length > NOTES };
}

/** Notes that are too long for one question: pieces from all over them, so that the end counts as much as the beginning. */
function spread(notes, most = NOTES, n = 4) {
  if (notes.length <= most) return notes;
  const size = Math.floor(most / n) - 2, step = (notes.length - size) / (n - 1);
  return Array.from({ length: n }, (_, i) => {
    const at = Math.round(i * step), piece = notes.slice(at, at + size), from = i ? piece.slice(0, size / 4).search(/\n|[.!?]\s/) + 1 : 0, to = i < n - 1 ? Math.max(piece.lastIndexOf('\n'), piece.lastIndexOf('. ')) + 1 : 0;
    return piece.slice(from, to > size / 2 ? to : undefined).trim();
  }).join('\n\n');
}

async function write(once, brief, material, ask, { signal, onHead, onQuestion, most, spec, notes = '', theirs = null }) {
  const questions = [], why = [], pieces = new Pieces(), done = new Set();
  let head = null, thrown = 0;
  const heads = (d) => (head ||= (onHead((head = headOf(d, spec))), head));
  const take = (c) => {
    const key = JSON.stringify(c);
    if (done.has(key) || questions.length >= most || signal?.aborted) return;
    done.add(key);
    const got = sound(theirs ? { ...c, keep: true } : c, { had: [...(spec.avoid || []), ...questions], texts: head?.texts.length || 0, notes, theirs: !!theirs });
    const bad = !got.q ? got.why : theirs ? theirs(c, got.q) : '';
    if (bad) return void (thrown++, why.push(`${bad}: ${text(c?.q, 60)}`));
    questions.push(got.q);
    onQuestion(got.q);
  };
  const reading = (all) => {
    const found = pieces.feed(all);
    if (pieces.inside) heads(pieces.head());
    found.forEach(take);
  };
  let trouble = null, got = null;
  try {
    got = await once.data(brief, material, ask, { signal, onText: reading, read: whole });
  } catch (e) {
    if (signal?.aborted || !questions.length) throw e;
    trouble = e; // what is there already can be worked on
  }
  if (got) heads(got), got.questions.forEach(take);
  return { ...(head || headOf({}, spec)), questions, left: thrown, why, cut: !!(trouble || got?.cut) };
}

/** Their own sheet, as data. @param page the text of it */
async function adopt(once, page, { signal, onHead = () => {}, onQuestion = () => {}, name = '' } = {}) {
  const own = blot(String(page)).slice(0, NOTES), there = new Set(flat(own).split(' '));
  if (own.trim().length < 20) throw new Error('I see no questions there. Open the worksheet in front, or select its questions, and ask me again.');
  /** It must be a question of theirs, and not one that was made up. */
  const mine = (c, q) => {
    const said = flat(plain(q.q)).split(' ').filter((w) => w.length > 2);
    if (said.length && said.filter((w) => there.has(w)).length / said.length < 0.7) return 'it does not stand there';
    q.number = text(c.number, 8);
    q.unsure = c.unsure === true || c.unseen === true;
    q.unseen = c.unseen === true;
    q.own = true;
    return '';
  };
  return write(once, THEIRS, { worksheet: own }, 'Turn this worksheet into data.', { signal, onHead, onQuestion, most: 40, spec: { title: name || 'Your worksheet' }, theirs: mine });
}

/** One more like it. @returns the question, or null */
async function similar(once, q, { signal, avoid = [], topic = '', harder = false } = {}) {
  const shown = { type: q.type, q: q.q, topic: q.topic, level: q.level, points: q.points, ...(q.choices && { choices: q.choices }), key: q.a || q.value, steps: q.steps.map((s) => s.do) };
  for (let i = 0; i < 2; i++) {
    const got = await once.data(ONE, { question: JSON.stringify(shown) }, `Make one more like it${topic ? `, for practice in ${text(topic, 60)}` : ''}${harder ? ', a little harder' : ''}.`, { signal, read: (t) => { const from = t.indexOf('{'); return mended(t.slice(from, t.lastIndexOf('}') + 1)); } });
    if (signal?.aborted || !got) return null;
    const c = got.question || got.questions?.[0] || got, { q: fresh } = sound({ topic: q.topic, ...c }, { had: [q, ...avoid] });
    if (fresh) return Object.assign(fresh, { topic: q.topic });
  }
  return null;
}

module.exports = { make, adopt, similar, whole, Pieces, KINDS, LEVELS, USUAL, MOST, stands };
