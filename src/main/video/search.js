'use strict';
// Finds the place in a video by words alone, on the PC and at no cost. Passages are ranked as a library does it (rare
// words count more, long passages less), with word stems, everyday synonyms and the titles of the chapters.

const LITTLE = new Set(`a an the and or but if so than then as of at by for with about into through to from in on off up down out over under is are was were be been being am do does did doing have has had having will would can could should shall may might must i me my we our us you your he him his she her it its they them their this that these those there here what which who whom whose when where why how much many long say says said tell tells told talk talks talked talking mention mentions mentioned explain explains explained show shows showed video clip film tutorial guy man woman speaker presenter author person someone somebody something anything thing things get gets got go goes going went come comes came want wants use uses just really very also any some all no not only again please bob according part place point moment minute time bit exactly actually call called name named mean means`.split(' '));
// What people ask with, and what is said in the film. One line, one meaning.
const ALIKE = `price cost dollar euro pound cheap expensive pay money bucks
start begin beginning intro introduction
end finish finally conclusion summary recap
settings preferences options configuration
remove delete erase get-rid
big large size
fast quick speed
picture image photo
audio sound
height tall high
width wide
depth deep
length long
last final
first initial
following next
network net
take extract
return output produce
need require necessary
limit maximum largest biggest
minimum smallest
contain include
answer response
word term
error mistake bug problem issue
folder directory
install download setup
choose select pick
create make build new
change edit modify adjust
save export store
computer pc laptop machine
colour color
recommend suggest advice should
advantage benefit pro upside
disadvantage drawback downside con
temperature degrees heat hot
year century
old age
team people crew
key shortcut keyboard hotkey
important crucial essential key
difference differ versus compare
example instance
reason because
number amount count
weight weigh gram grams kilo pound
buy purchase order
train training trained
paper article study`.split('\n').map((l) => l.split(' '));

/** The stem of an English word, roughly; the same ending comes off on both sides, and that is all it needs. */
function stem(w) {
  if (/^\d/.test(w) || w.length < 4) return w;
  if (/^us(?:e[ds]?|ing)$/.test(w)) return 'use';
  let s = w.replace(/['’]s?$/, '');
  if (/(?:ss|us|is)$/.test(s)) return s;
  s = s.replace(/ies$/, 'y').replace(/([^aeiou])es$/, '$1e').replace(/s$/, '');
  s = s.replace(/ied$/, 'y').replace(/(?:ing|ed|er|est|ly|ation|ations|ment)$/, (e, at) => (at >= 3 ? '' : e));
  return s.replace(/(.)\1$/, (all, c) => (/[lsz]/.test(c) ? all : c)).replace(/(?<=..)e$/, '').replace(/y$/, 'i');
}
const NUMBERS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALE = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
/** "twenty-five thousand" is 25000 and "1,500" is 1500, so that both can be compared. @returns the numbers as text */
function numbersIn(text) {
  const out = [];
  const list = String(text).toLowerCase().replace(/(\d)[,\u202f ](?=\d{3}\b)/g, '$1').replace(/(\d)([a-z%°$€£])/g, '$1 $2').match(/\d+(?:\.\d+)?|\p{L}+/gu) || [];
  let total = 0, now = null, digits = [];
  const end = () => {
    if (now !== null) out.push(String(total + now));
    else if (digits.length) out.push(digits.join(''));
    total = 0; now = null; digits = [];
  };
  for (const [i, w] of list.entries()) {
    if (/^\d/.test(w)) {
      end();
      if (Object.hasOwn(SCALE, list[i + 1] || '')) now = Number(w); else out.push(String(Number(w)));
    } else if (Object.hasOwn(NUMBERS, w)) {
      const n = NUMBERS[w];
      if (now === null) now = n;
      else if (now >= 10 && now <= 20 && n >= 10) now = now * 100 + n; // a year: "nineteen ninety"
      else if (now % 100 >= 20 && now % 10 === 0 && n < 10) now += n;
      else if (now % 100 === 0 && now > 0) now += n;
      else { end(); now = n; }
    } else if (Object.hasOwn(SCALE, w) && (now !== null || w !== 'hundred')) {
      if (now === null) continue;
      if (SCALE[w] === 100) now *= 100;
      else { total += now * SCALE[w]; now = 0; }
    } else if (w === 'and' && now !== null && (now % 100 === 0 || total) && Object.hasOwn(NUMBERS, list[i + 1] || '')) continue;
    else end();
  }
  end();
  return out;
}

const plain = (s) => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‘’]/g, "'");
const tokens = (s) => plain(s).replace(/(\d)[,](?=\d{3}\b)/g, '$1').match(/[\p{L}\p{N}]+(?:'\p{L}+)?/gu) || [];
// Search also folds regular plurals like "buses" and "boxes". Leave the stricter
// comparison used for a claimed quote alone.
const term = (w) => stem(w.replace(/(ss|us|as|sh|ch|x|z)es$/, '$1'));
const FAMILY = new Map();
for (const [i, l] of ALIKE.entries()) for (const w of l) FAMILY.set(term(w), [...(FAMILY.get(term(w)) || []), i]);
const WEAK = new Set('more most other before after another nothing change know still own really instead too well way same hardly anybody take see think'.split(' ').map(term));
/** The words of a question that say what it is about, as stems. */
function wordsOf(text) {
  const list = tokens(text), about = list.filter((w) => !LITTLE.has(w) && w.length > 1);
  return [...new Set((about.length ? about : list).map(term))];
}

const AMOUNT = /\bhow (?:many|much|big|long|old|far|tall|high|wide|deep|small|large|hot|fast|often|accurate|heavy)\b|\bwhat (?:size|temperature|percentage|number|value|speed)\b|\bat (?:what|which) (?:age|temperature|speed)\b/i, YEAR = /\b(?:which|what) (?:year|decade)s?\b|\bwhen (?:was|were|did)\b/i, PERSON = /\b(?:who|whose|whom)\b|\bwhich (?:company|conference|person|city|country|program|paper|tool|dataset|network)\b/i;
const FREQUENCY = /\bhow often\b|\bfrequency\b/i;
const RECURRENCE = new Set('every daily weekly monthly annually hourly'.split(' ').map(term));
const NUMBER_WORDS = new Set(Object.keys(NUMBERS).map(term));
const numberWord = (w) => /^\d/.test(w) || NUMBER_WORDS.has(w);
const SPAN = 32; // about a sentence either side of a word, even across a passage break

// Someone repeating a line may remember even the little words that do not
// usually help search. Keep them and jump to the beginning of the line.
function phraseOffset({ row, start, end }, phrase) {
  if (phrase.length < 3) return -1;
  for (let i = start; i < end && i + phrase.length <= row.length; i++) {
    if (row[i] === phrase[0] && phrase.every((w, k) => w === row[i + k])) return i - start;
  }
  return -1;
}

// A high score should point to a particular utterance. A list of mentions
// scattered over the passage is weaker than several distinct words together.
function focus(d, matches, question) {
  let best = 0, offset = -1;
  const { row, start, end } = d;
  for (let i = start; i < end; i++) {
    if (!matches.has(row[i])) continue;
    const seen = new Map();
    let shape = 0, phrase = 0;
    for (let j = Math.max(0, i - SPAN); j <= Math.min(row.length - 1, i + SPAN); j++) {
      const w = row[j], dist = Math.abs(i - j), closeness = 1 / (1 + dist / 9);
      const hit = matches.get(w);
      if (hit) {
        seen.set(hit.word, Math.max(seen.get(hit.word) || 0, hit.value * closeness));
        // Keep the order of phrases such as "coffee filter" versus "filter coffee".
        if (hit.next && hit.word === w && hit.next === row[j + 1]) phrase = Math.max(phrase, closeness);
      }
      if (question.frequency && RECURRENCE.has(w)) shape = Math.max(shape, 4 * closeness);
      else if (question.year && /^(?:1[5-9]|20)\d\d$/.test(w)) shape = Math.max(shape, 2 * closeness);
      else if (question.amount && !question.frequency && numberWord(w)) {
        // "Three apples" is stronger evidence for "how many apples" than a number somewhere nearby.
        const counted = question.count && row[j + 1] === question.count;
        shape = Math.max(shape, (counted ? 1 : 0.4) * closeness);
      }
    }
    let score = 0;
    for (const v of seen.values()) score += v;
    score *= (1 + shape) * (1 + 0.12 * (seen.size - 1) + 0.3 * phrase);
    if (score > best) { best = score; offset = i - start; }
  }
  return { best, offset };
}

class Index {
  /** @param passages from captions.js: [{ id, at, text, chapter }] */
  constructor(passages) {
    this.passages = passages;
    this.docs = passages.map((p) => {
      const count = new Map(), list = tokens(p.text), row = list.map(term);
      list.forEach((w, i) => { if (!LITTLE.has(w)) count.set(row[i], (count.get(row[i]) || 0) + 1); });
      const n = numbersIn(p.text);
      for (const w of n) if (!count.has(w)) count.set(w, 1);
      return { p, count, number: n.some((x) => x !== '1'), year: n.some((x) => /^(?:1[5-9]|20)\d\d$/.test(x)), name: /[a-z,] (?!I\b)[A-Z][a-z]{2,}/.test(p.text), size: list.length, title: new Set(tokens(p.chapter || '').map(term)), row };
    });
    const joins = (a, b) => a && b && a.p.chapter === b.p.chapter && b.p.at - a.p.to <= 2.5;
    // Take both margins from the original rows. The expanded previous row
    // already contains the start of the current passage.
    this.docs = this.docs.map((d, i, docs) => {
      const left = docs[i - 1], right = docs[i + 1];
      const before = joins(left, d) ? left.row.slice(-SPAN) : [], after = joins(d, right) ? right.row.slice(0, SPAN) : [];
      return { ...d, start: before.length, end: before.length + d.size, row: before.concat(d.row, after) };
    });
    this.usual = this.docs.reduce((n, d) => n + d.size, 0) / (this.docs.length || 1);
    this.has = new Map();
    for (const d of this.docs) for (const w of new Set([...d.count.keys(), ...d.title])) this.has.set(w, (this.has.get(w) || 0) + 1);
  }

  weight(w) {
    const n = this.has.get(w) || 0;
    return Math.log(1 + (this.docs.length - n + 0.5) / (n + 0.5));
  }

  /**
   * @returns { hits: [{ p, score, share }], known: how much of the question the video has words for, 0 to 1 }, best first
   */
  find(text, most = 8) {
    const { hits, known, words } = this.results(text);
    return { hits: hits.slice(0, most), known, words };
  }

  // The question and its follow-up jumps use the same scoring and word offsets.
  results(text) {
    if (!this.last || this.last.text !== text) this.last = { text, ...this.rank(text) };
    return this.last;
  }

  rank(text) {
    const asked = [...new Set([...wordsOf(text), ...numbersIn(text)])], full = asked.map((w) => Math.max(this.weight(w), 0.4));
    if (!asked.length || !this.docs.length) return { hits: [], known: 0, words: asked };
    const sum = full.reduce((a, b) => a + b, 0);
    const matches = new Map(), year = YEAR.test(text);
    asked.forEach((word, i) => {
      const add = (k, strength) => {
        if (!this.has.has(k)) return;
        const weak = WEAK.has(word) || year && word === 'year';
        const value = strength * (0.6 + Math.min(full[i], this.weight(k))) * (weak ? 0.25 : 1);
        if (!matches.has(k) || matches.get(k).strength < strength) matches.set(k, { word, strength, value, next: asked[i + 1] });
      };
      add(word, 1);
      for (const f of FAMILY.get(word) || []) for (const w of ALIKE[f]) add(term(w), this.has.has(word) ? 0.45 : 0.8);
      if (!this.has.has(word) && word.length >= 5 && !/^\d/.test(word)) {
        for (const k of this.has.keys()) if (k.length > 3 && Math.abs(k.length - word.length) < 3 && (k.startsWith(word.slice(0, -1)) || word.startsWith(k.slice(0, -1)) || off(k, word) === 1)) add(k, 0.7);
      }
    });
    const found = new Set([...matches.values()].map((x) => x.word));
    const known = asked.reduce((s, w, i) => s + full[i] * (this.has.has(w) ? 1 : found.has(w) ? 0.6 : 0), 0);
    const amount = AMOUNT.test(text), person = !amount && PERSON.test(text);
    const count = /\bhow many (\w+)/i.exec(text)?.[1];
    const question = { amount, year, frequency: FREQUENCY.test(text), count: count && term(count.toLowerCase()) };
    const quoted = /["“]([^"”]+)["”]/.exec(text)?.[1];
    const phrase = tokens(quoted || text).map(term);
    const hits = this.docs.map((d) => {
      const met = new Map();
      const norm = 1.2 * (0.35 + 0.65 * (d.size / this.usual));
      for (const [w, hit] of matches) {
        const n = d.count.get(w) || 0, title = d.title.has(w);
        if (!n && !title) continue;
        const value = hit.value * ((n * 2.2) / (n + norm) + (title ? 0.8 : 0));
        met.set(hit.word, Math.max(met.get(hit.word) || 0, value));
      }
      const line = phraseOffset(d, phrase);
      if (!met.size && line < 0) return null;
      const share = line >= 0 && !quoted ? 1 : asked.reduce((s, w, i) => s + (met.has(w) ? full[i] : 0), 0) / sum;
      const { best, offset } = focus(d, matches, question);
      let score = [...met.values()].reduce((a, b) => a + b, 0) * (0.5 + 0.5 * share);
      if (amount ? d.number : year ? d.year : person && d.name) score *= year && d.year ? 1.5 : 1.25;
      return { p: d.p, score: score + best * 2 + (line < 0 ? 0 : 4 * sum), share, offset: line < 0 ? offset : line };
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.p.at - b.p.at);
    return { hits, known: known / sum, words: asked };
  }
}
/** How many letters differ, 2 for "more than one". */
function off(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let i = 0, j = 0, n = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++n > 1) return 2;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
  }
  return n + (a.length - i) + (b.length - j) > 1 ? 2 : 1;
}

/**
 * Where words that somebody claims to have read stand, as { cue, share }: the second at which they begin.
 * @param cues from captions.js  @param around { from, to } looks there first
 */
function whereSaid(cues, quote, around = null) {
  const want = tokens(quote).map(stem);
  if (want.length < 2) return null;
  const row = [];
  const [from, to] = around ? [around.from, around.to] : [0, cues.length];
  for (let i = Math.max(0, from); i < Math.min(cues.length, to); i++) for (const w of tokens(cues[i].text)) row.push({ w: stem(w), i });
  let best = null;
  const span = Math.min(want.length + 3, 40);
  for (let s = 0; s < row.length; s++) {
    if (row[s].w !== want[0] && row[s].w !== want[1]) continue;
    const there = new Map();
    for (const x of row.slice(s, s + span)) there.set(x.w, (there.get(x.w) || 0) + 1);
    let met = 0;
    for (const w of want) if (there.get(w)) { met++; there.set(w, there.get(w) - 1); }
    const share = met / want.length;
    if (!best || share > best.share) best = { cue: row[s].i, share };
  }
  return best && best.share >= 0.75 ? best : null;
}

module.exports = { Index, wordsOf, numbersIn, whereSaid, stem, term, tokens };
