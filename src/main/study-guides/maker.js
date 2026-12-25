'use strict';
// Writes study guides with the model: one question for a topic or a few pages of notes, one per piece of something longer. The
// parts are taken out of the reply while it is still being written, so there is something to read after a few seconds, and what
// of a reply is broken or cut off costs only itself. Every part goes through check.js. Also here: a part told in another way
// (simpler, deeper, ...) and mnemonics.
const { blot } = require('../memory/secrets');
const { parted } = require('../learn/words');
const { shaped, grounded, Notes, clean, paragraphs, drawing, formula, flat, list, initials } = require('./check');

const PIECE = 14000, PIECES = 6, SHORTEST = 160; // letters, pieces, letters
const KINDS = `  mind (subject and its branches): "Cell: nucleus, membrane, mitochondria", then "nucleus: DNA, nucleolus"
  net (what acts on what), flow (a decision): "Sun -> Leaf: light", "Leaf -> Sugar"
  steps, cycle (a row or a ring of stages): "Evaporation: the sun warms the sea"
  timeline: "1789: The Bastille falls". tree: "Matter: pure substances, mixtures"
  table (compare): "Feature: Mitosis, Meiosis", then "Divisions: one, two". pyramid: one level a line, the top first
  venn: "Plant cell: cell wall, chloroplasts", "Animal cell: centrioles", "both: nucleus, DNA"
  bar, line (real figures only): "Read again: 40%", "Tested: 61%"`;
const VOICE = `- Write as the best teacher you had: plain, warm, exact, never chatty. Short sentences. Say why, not only what. No filler, no emoji, no dashes in the middle of a sentence, no "in this part".
- Marks: **a key word**, *slant*, formulas between dollar signs ($E = mc^2$, $\\frac{a}{b}$). Nothing else.`;
const BRIEF = `You write study guides that people love to learn from: each part makes one thing clear, builds on the one before, and shows it as well as telling it.
Reply with {"title":"","idea":"","parts":[{"title":"","say":[{"t":"","from":""}],"points":[],"figure":{"kind":"","title":"","lines":[]},"formulas":[{"f":"","where":[["","" ]]}],"example":{"title":"","t":""},"terms":[{"w":"","m":"","from":""}],"mistakes":[{"think":"","but":""}],"hook":{"t":"","for":[]},"check":[{"q":"","a":"","from":""}],"short":[]}]}
- title: the subject in 1 to 6 words. idea: the one sentence, at most 28 words, that makes the rest fall into place.
- parts: 3 to 6, fewer when there is little. title: what it is about, 2 to 6 words.
- say: 2 to 4 paragraphs of 30 to 70 words. The first says it so that anybody understands; the next ones how it works and why.
- points: 3 to 5 things that somebody who has understood this part could tell in their own words, each at most 16 words.
- figure: a drawing where a picture says it better, in at least half of the parts, or null. Names in it at most 4 words, 3 to 8 lines. Choose the kind that fits, and vary them:
${KINDS}
- formulas: [] or those that matter; where: every sign in it with what it means and its unit.
- example: one concrete, worked example or a case from life, with real things or numbers, 30 to 90 words.
- terms: up to 5 key terms, m: the meaning in at most 20 words. mistakes: 0 to 2 that people really make; think: what they think, but: what is true and why.
- hook: something short that makes it stick, or null: a comparison, a rhyme, or an acrostic. For an acrostic, "for" holds its words in order, and the first letters must match exactly; else [].
- check: 2 questions that take understanding and not only memory, with their answers in 1 to 2 sentences.
- short: 2 to 4 lines for a cheat sheet, each at most 14 words, in telegram style.
${VOICE}`;
const FROM_NOTES = `- Everything rests on the notes. from: the sentence of the notes it rests on, copied letter by letter; "" only where you add something of your own that the notes need to be understood. Add little, and never against the notes.
- Follow the order and the words of the notes, and write in their language. Leave out what is only organisation, such as dates of classes.
- Figures, dates and names only as they stand in the notes.`;
const FROM_TOPIC = '- There are no notes: use what is well established, leave "from" out, and say nothing you are not sure of. Write in the language of the topic.';

/** @returns { pieces, used, all }: the letters that go along, and how many there are */
function cut(text, { piece = PIECE, pieces: most = PIECES } = {}) {
  const t = String(text).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), pieces = [];
  // A little over one piece is still one, rather than a last one of three sentences.
  const size = t.length < piece * 1.35 ? piece * 1.35 : piece;
  let at = 0;
  while (at < t.length && pieces.length < most) {
    let to = Math.min(t.length, at + size);
    if (to < t.length) {
      const near = t.slice(at + size * 0.6, to), end = Math.max(near.lastIndexOf('\n\n'), near.lastIndexOf('. '), near.lastIndexOf('。'), near.lastIndexOf('\n'));
      if (end > 0) to = Math.floor(at + size * 0.6) + end + 1;
    }
    pieces.push(t.slice(at, to).trim());
    at = to;
  }
  return { pieces: pieces.filter(Boolean), used: at, all: t.length };
}

// --- reading a reply that is still being written ------------------------------------------------------
/** The whole things in the list `key` of a text that may stop anywhere. @returns their texts */
function wholes(text, key = 'parts') {
  const m = new RegExp(`"${key}"\\s*:\\s*\\[`).exec(text), out = [];
  if (!m) return out;
  let depth = 0, from = -1, quoted = false;
  for (let i = m.index + m[0].length; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') {
      if (depth++ === 0) from = i;
    } else if (c === '}' || c === ']') {
      if (--depth < 0) break;
      if (depth === 0) out.push(text.slice(from, i + 1));
    }
  }
  return out;
}
/** A backslash of a formula that was not doubled: "\frac" would be a form feed and "rac". */
const mendSlashes = (s) => s.replace(/\\\\|\\(?=(?:frac|theta|times|text|tau|tan|to|beta|bar|nu|neq?|nabla|rho|right|rightarrow)(?![a-z]))|\\(?!["\\/bfnrtu]|u[0-9a-f]{4})/g, (m) => (m === '\\\\' ? m : '\\\\'));
const parse = (s) => {
  const t = mendSlashes(s);
  for (const one of [t, t.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(one);
    } catch { /* the next way */ }
  }
  return null;
};
/** A reply that is one thing, with formulas in it. */
const dataOf = (text) => {
  const t = String(text || ''), from = t.indexOf('{'), to = t.lastIndexOf('}');
  return from < 0 || to <= from ? null : parse(t.slice(from, to + 1));
};
const word = (text, key) => {
  const m = new RegExp(`"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(text.split(/"parts"\s*:/)[0]) || new RegExp(`\\]\\s*,\\s*"${key}"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")`).exec(text);
  return m ? String(parse(m[1]) ?? '') : '';
};
/** @returns { title, idea, parts: as they came } of a reply or the beginning of one, or null when there is no part in it */
function read(text) {
  const t = String(text || ''), parts = wholes(t).map(parse).filter((p) => p && typeof p === 'object' && !Array.isArray(p));
  return parts.length ? { title: word(t, 'title'), idea: word(t, 'idea'), parts } : null;
}

/**
 * @param once see text/once.js
 * @param o { kind: 'topic' | anything else for notes, text, had: parts that are there, from: the first piece still to do,
 *   draws(figure): whether it can be drawn, onHead({ title, idea }), onPart(part, piece), onPiece(done, all), signal }
 * @returns { left: what of the notes was left out, in words, done: how many pieces, all }
 */
async function write(once, { kind, text, had = [], from = 0, draws, onHead = () => {}, onPart = () => {}, onPiece = () => {}, signal }) {
  const topic = kind === 'topic', { pieces, used, all } = topic ? { pieces: [clean(text, 400)], used: 1, all: 1 } : cut(blot(String(text || '')));
  if (!topic && parted(pieces.join('\n')).length < SHORTEST) throw new Error('That is too little for a study guide. A page or two of notes will do, or give me a topic.');
  const titles = had.map((p) => p.title);
  for (let i = from; i < pieces.length; i++) {
    onPiece(i, pieces.length);
    const notes = topic ? null : new Notes(pieces[i]), whole = pieces.length === 1;
    let headed = false, taken = 0, heard = 0;
    const take = (reply) => {
      const got = typeof reply === 'string' ? read(reply) : reply;
      if (!got) return;
      if (!headed && (got.title || got.idea) && i === 0) (headed = true), onHead({ title: clean(got.title, 80), idea: clean(got.idea, 320) });
      for (const raw of got.parts.slice(taken)) {
        const p = shaped(raw, { draws });
        if (!p || titles.some((t) => flat(t) === flat(p.title))) continue;
        titles.push(p.title);
        onPart(notes ? grounded(p, notes) : p, i);
      }
      taken = Math.max(taken, got.parts.length);
    };
    /** While it is being written: looked at now and then, as a part takes a few seconds. */
    const onText = (text) => {
      if (text.length < heard) heard = taken = 0; // a second try
      if (text.length - heard < 160) return;
      heard = text.length;
      take(text);
    };
    const room = whole ? '' : ` This is piece ${i + 1} of ${pieces.length} of longer notes: write 2 to 3 parts about this piece alone.`;
    const so = titles.length ? ` There are parts already about: ${titles.join('; ')}. Do not write those again; go on with what is missing.` : '';
    const before = titles.length;
    const got = await once.data(`${BRIEF}\n${topic ? FROM_TOPIC : FROM_NOTES}`, topic ? { topic: pieces[0] } : { notes: pieces[i] }, `Write the study guide${topic ? ' on this topic, at the level its words ask for' : ''}.${room}${so}`, { signal, onText, read });
    if (signal?.aborted) return { left: '', done: i, all: pieces.length };
    if (got) (taken = 0), take(got); // what came without being heard on the way
    if (titles.length === before && !titles.length) throw new Error(topic ? 'That didn’t work out this time. Try again, or put the topic in other words.' : 'I found nothing in it that makes a study guide. Notes with explanations, terms or steps work best.');
    onPiece(i + 1, pieces.length);
  }
  const share = Math.max(1, Math.floor((used / all) * 100));
  return { left: used < all ? `It covers the first ${share}% of the notes, about ${Math.round(used / 2500)} pages; the rest is left out` : '', done: pieces.length, all: pieces.length };
}

// --- a part told in another way -----------------------------------------------------------------------
const WAYS = {
  simpler: 'Say it much simpler: everyday words, very short sentences, one comparison with something everybody knows. No technical word without saying at once what it means. 2 paragraphs of at most 45 words. A drawing if it helps.',
  deeper: 'Go deeper: the mechanism behind it, why it is so and not otherwise, where it stops being true, what one step further looks like. 3 to 4 paragraphs of 50 to 80 words that build on the explanation and do not repeat it. A drawing or a formula if it helps.',
  another: 'Put it another way altogether: a different way in, such as a comparison, a little story or a thought experiment, that leads to the same insight. Say where the comparison ends. 2 paragraphs of at most 60 words.',
  field: 'Give one concrete example of it from the field they name, with real things of that field, and show step by step how this part is at work in it. 2 paragraphs of at most 60 words.',
};
const AGAIN = `You explain one part of a study guide in another way, for the same learner.
Reply with {"title":"","say":[{"t":"","from":""}],"figure":null,"formula":null}. figure is null or {"kind":"","title":"","lines":[]}, formula null or {"f":"","where":[["",""]]}.
- title: 2 to 7 words for this telling. from: the sentence of the notes it rests on, copied letter by letter, when there are notes and it does; else "".
- Drawings, in lines:
${KINDS}
${VOICE}
- What is said must be true and agree with the part.`;

/** @returns { title, say, figure, formulas } or null */
async function retell(once, { way, part, guide, source = '', field = '', draws = () => true, signal }) {
  const material = { part: `${part.title}\n${part.say.map((p) => p.t).join('\n\n')}` }, near = source && excerpt(source, part);
  if (near) material.notes = near;
  if (way === 'field') material.field = clean(field, 80);
  const got = await once.data(AGAIN, material, `It is from a study guide on “${clean(guide, 80)}”. ${WAYS[way]}`, { signal, read: dataOf });
  const say = paragraphs(got?.say ?? got?.text, 5);
  if (!say.length) return null;
  const fig = drawing(got.figure), f = formula(got.formula);
  const out = { title: clean(got.title, 80), say, figure: fig && draws(fig) ? fig : null, formulas: f ? [f] : [] };
  if (!source) return out;
  const p = grounded({ ...out, example: null, terms: [], mistakes: [], check: [], short: [] }, new Notes(source));
  return { title: out.title, say: p.say, figure: p.figure, formulas: p.formulas };
}
/** What of the notes this part was made from: the passages it names, with what stands around them. */
function excerpt(source, part, most = 3200) {
  const text = String(source).replace(/\s+/g, ' '), low = text.toLowerCase(), spans = [];
  for (const q of [...part.say, ...part.terms].map((x) => (x.from || '').replace(/\s+/g, ' ').toLowerCase()).filter((x) => x.length > 7)) {
    const i = low.indexOf(q);
    if (i >= 0) spans.push([Math.max(0, i - 200), Math.min(text.length, i + q.length + 200)]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const s of spans) joined.length && s[0] <= joined.at(-1)[1] ? (joined.at(-1)[1] = Math.max(joined.at(-1)[1], s[1])) : joined.push([...s]);
  return blot(joined.map(([a, b]) => text.slice(a, b)).join('\n…\n').slice(0, most));
}

// --- mnemonics ---------------------------------------------------------------------------------------
const MEMO = `You find mnemonics that really stick.
Reply with {"list":[],"t":"","how":""}.
- list: the things to be remembered, in their right order, each 1 to 3 words; [] when it is not a row of things.
- t: the mnemonic: a sentence whose words begin with the same letters as the list, in that order and with no word more or less, the well-known one if there is one; or a word made of the letters; or, when it is no row, a short picture, rhyme or link that carries the meaning.
- how: in one short sentence, how to use it. Write in the language of the wish.`;
/** @returns { t, list, how, fits: the letters are the right ones } or null */
async function mnemonic(once, topic, { signal } = {}) {
  let last = null;
  for (let i = 0; i < 2; i++) {
    const got = await once.data(MEMO, { wish: clean(topic, 300) }, last ? `Your last one was “${last.t}”, whose first letters do not match the list. Give one that does.` : 'Give them a mnemonic for this.', { signal, read: dataOf });
    const t = clean(got?.t, 260), row = list(got?.list, 16).map((x) => clean(x, 50)).filter(Boolean);
    if (!t) return last;
    last = { t, list: row, how: clean(got.how, 200), fits: row.length < 2 || initials(t, row) };
    if (last.fits) return last;
  }
  return last;
}

module.exports = { write, read, wholes, cut, retell, excerpt, mnemonic, dataOf, WAYS, PIECE, PIECES };
