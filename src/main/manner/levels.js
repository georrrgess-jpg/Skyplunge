'use strict';
// How hard a text is to read, measured here: for English the school grade after Flesch and Kincaid, for eight other languages
// the LIX, whose figure is never said, as it means little to anybody. Names, numbers, quotes, links, code and citations
// cannot be made easier, so each counts as one short word.
const { tongueOf } = require('../text/tongue');
const { sentences, SIGN } = require('../text/demands');
const { levelOf } = require('./lists');
const { spans, titled } = require('./spans');

const LEAST = 30; // words, under which nothing is judged
const LIX = new Set(['de', 'fr', 'es', 'it', 'pt', 'nl', 'sv', 'da']);
const ODD = { people: 2, ideas: 3, theater: 3, theatre: 3, every: 2, everyone: 3, everything: 3, different: 3, business: 2, evening: 2, interesting: 4, area: 3, idea: 3, real: 1, really: 2, being: 2, doing: 2, going: 2, seeing: 2, create: 2, created: 3, creates: 2, science: 2, quiet: 2, diet: 2, client: 2, clients: 2, lion: 2, poem: 2, poet: 2, fire: 1, hour: 1, hours: 1, our: 1, their: 1, there: 1, were: 1, where: 1, here: 1, more: 1, before: 2, one: 1, once: 1, someone: 2, something: 2, sometimes: 2, somewhere: 2, everywhere: 3, anyone: 3, therefore: 2, maybe: 2, whole: 1, sure: 1, eye: 1, eyes: 1, usually: 4, usual: 3, actually: 4, actual: 3, manual: 3, annual: 3, gradually: 4, influence: 3, museum: 3, theory: 2, serious: 3, various: 3, previous: 3, period: 3, medium: 3, radio: 3, video: 3, society: 4, variety: 4, reliable: 4, experience: 4, material: 4, colleague: 2, colleagues: 2, league: 1, vague: 1, technique: 2, unique: 2, recipe: 3, apostrophe: 4, vegetable: 4, chocolate: 3, camera: 3, family: 3, naked: 2, wicked: 2, hundred: 2, sacred: 2, piano: 3, piece: 1, believe: 2, friend: 1, friends: 1, cruel: 2, fuel: 2, duel: 2, jewel: 2, power: 2, flower: 2, tower: 2, shower: 2, quotation: 3, question: 2, questions: 2, suggestion: 3, righteous: 2, ocean: 2, nation: 2, via: 2, trial: 2, dial: 2, giant: 2, riot: 2, violence: 3, violent: 3, violet: 3, biology: 4, geography: 4, heating: 2, landlord: 2, leopard: 2, dialogue: 3, soldier: 2, soldiers: 2, friendly: 2, heart: 1, serious: 3, aged: 1, answer: 2, aisle: 1, marriage: 2, carriage: 2, build: 1, building: 2, buildings: 2, guide: 1, suit: 1, fruit: 1, juice: 1, view: 1, views: 1, review: 2, interview: 3, preview: 2, eight: 1, eighteen: 2, height: 1, weight: 1, forehead: 2, somebody: 3, comfortable: 4, temperature: 4, restaurant: 3, separate: 3, average: 3, general: 3, several: 3, favourite: 3, favorite: 3, literature: 4, schedule: 2, vehicle: 3, ie: 2 };

/** About how many syllables an English word has. */
function syllables(word) {
  const w = word.toLowerCase().replace(/[’']s$|[’']/g, '');
  if (Object.hasOwn(ODD, w)) return ODD[w];
  if (w.length <= 3) return 1 + (/^(?:any|ago|era|via|ego|idea|ion)$/.test(w) ? 1 : 0);
  let n = (w.replace(/^y(?=[aeiou])/, '').match(/[aeiouy]+/g) || []).length;
  // Silent: make, called, makes, safely, league
  if (/[^aeiouy]e$/.test(w) && !/[^aeiouy][lr]e$/.test(w)) n--;
  else if (/[^aeiouytd]ed$/.test(w) && !/[^aeiouyl]led$/.test(w)) n--;
  else if (/[^aeiouysxzcg]es$/.test(w) && !/(?:sh|ch|[^aeiouy]l)es$/.test(w)) n--;
  else if (/(?:g|q)ues?$/.test(w)) n--;
  if (/[^aeiouy]e(?:ly|ments?|ful|fully|less|ness)$/.test(w) && !/(?:ele|ple|ce|imple)ments?$/.test(w)) n--;
  // Said one by one although they stand together: media, various, actual, tourism
  for (const rule of [/(?<![ctsg])i[ao](?!ge)|(?<=[cts])iat|(?<![cgstx])iou|(?<![ct])ien|iu/, /eo(?!us|n$)|(?<!g)eous/, /(?<![gqs])ua(?!r)|uou/, /[aeiouy]ing$|ism$|ier$|iest$|oyee|^coop|^coor|^crea(?![mks])|^rea(?:li|ct)/]) if (rule.test(w)) n++;
  return Math.max(1, n);
}

const ENDS = /[.!?…:"”'’)*_]\s*$/;
/** The sentences that are running text: no headings, tables, code or signatures. [{ from, to }] */
function running(text, { lists = true } = {}) {
  const out = [];
  for (const [from, to] of sentences(text)) {
    const start = text.lastIndexOf('\n', from - 1) + 1, end = (text.indexOf('\n', from) + 1 || text.length + 1) - 1, line = text.slice(start, end).trim(), s = text.slice(from, to);
    if (/^(?:#{1,6} |\||```| {4,}\S)/.test(text.slice(start, end)) || (!lists && SIGN.test(line))) continue;
    const words = (s.match(/\p{L}+/gu) || []).length;
    if (titled(line) || (words < (SIGN.test(line) ? 4 : 9) && !ENDS.test(line) && !ENDS.test(s))) continue; // a heading, "Kind regards". A paragraph whose last sentence is not finished is none
    if (words < 3 && /^(?:dear|hi|hello|best|regards|thanks|sincerely)\b/i.test(s)) continue;
    out.push({ from, to });
  }
  return out;
}

const MARK = { name: 'Bo', quote: 'so', title: 'so', code: 'so', link: 'so', citation: '', number: 'ten' };
/** @returns [{ from, to, words: [each] }] with what cannot be changed as one short word */
function counted(text, tongue, how) {
  const all = spans(text, { tongue });
  return running(text, how).map(({ from, to }) => {
    let s = '', at = from;
    for (const x of all) {
      if (x.to <= from || x.from >= to) continue;
      s += `${text.slice(at, Math.max(at, x.from))} ${MARK[x.kind]} `;
      at = Math.max(at, x.to);
    }
    s += text.slice(at, Math.max(at, to));
    return { from, to, words: s.match(/\p{L}[\p{L}\p{M}'’]*/gu) || [] };
  }).filter((x) => x.words.length);
}
const gradeOf = (words, sents, syl) => 0.39 * (words / sents) + 11.8 * (syl / words) - 15.59;
const lixOf = (words, sents, long) => words / sents + (100 * long) / words;
const bandOf = (grade) => (grade <= 4 ? 'plain' : grade <= 6.5 ? 'simple' : grade <= 9.5 ? 'everyday' : grade <= 12.5 ? 'professional' : grade <= 16 ? 'academic' : 'expert');

/** @returns { grade, band, tongue, words, sentence: words in one on average, hardest: [{ from, to, words }], lix? }, or null when it cannot be told. Without a grade in other languages. */
function level(text, { tongue = tongueOf(text) } = {}) {
  text = String(text || '');
  const lang = tongue || 'en';
  if (lang !== 'en' && !LIX.has(lang)) return null;
  const all = counted(text, lang), words = all.reduce((n, s) => n + s.words.length, 0);
  if (words < LEAST || !all.length) return null;
  const hard = (w) => (lang === 'en' ? syllables(w) : w.length > 6 ? 1 : 0), sum = (s) => s.words.reduce((n, w) => n + hard(w), 0), of = lang === 'en' ? gradeOf : lixOf;
  const value = of(words, all.length, all.reduce((n, s) => n + sum(s), 0)), round = Math.round(value * 10) / 10;
  const hardest = all.filter((s) => s.words.length > 5).map((s) => ({ from: s.from, to: s.to, words: s.words.length, by: of(s.words.length, 1, sum(s)) })).sort((a, b) => b.by - a.by).slice(0, 3).map(({ from, to, words: n }) => ({ from, to, words: n }));
  const shape = { tongue: lang, words, sentence: Math.round((words / all.length) * 10) / 10, hardest };
  return lang === 'en' ? { grade: Math.max(0, round), band: bandOf(round), ...shape } : { grade: null, band: null, lix: round, ...shape };
}

const slackOf = (now) => (now.words < 80 ? 1.5 : 1);
/** Where a measured text stands to a level: 'in', 'easier' or 'harder'; null when it was not measured in grades. */
function against(now, key) {
  const want = levelOf(key);
  if (!want || !now || now.grade === null) return null;
  return now.grade > want.high + slackOf(now) ? 'harder' : now.grade < want.low - slackOf(now) ? 'easier' : 'in';
}
/** Whether it moved in the direction that was asked for. null when it cannot be told. */
function moved(before, now, step) {
  if (!step || !before || !now || before.tongue !== now.tongue) return null;
  if (now.grade !== null) return (now.grade - before.grade) * Math.sign(step) >= 1.5 || (step < 0 && now.grade <= 5);
  return (now.lix - before.lix) * Math.sign(step) >= 5;
}

module.exports = { level, syllables, running, counted, against, moved, bandOf };
