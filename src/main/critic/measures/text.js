'use strict';
// What can be found in a piece of writing without asking anybody: length and form as asked, paragraphs, the same words and
// openings again and again, long and passive sentences, padding and stock phrases, claims from nowhere, figures that
// contradict each other, a level that does not suit the reader, and a tone that is not the user's. Every finding has a
// place in the words of the text, so that it can be found and mended. English only; elsewhere the form alone is looked at.
const { late } = require('../../late');
const { cut } = require('../../marker/sentences');
const { check } = late(() => require('../../proof/check'));
const { toPlain } = require('../plain');

const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const num = (s) => Number(String(s).replace(/[,.](?=\d{3}\b)/g, '')) || NUM[String(s).toLowerCase()] || 0;
const PAGE = 420; // words on a page as people mean it, with some room to either side
const wordsOf = (s) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
const short = (s, n = 60) => { const t = s.replace(/\s+/g, ' ').trim(); return `“${t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')} …` : t}”`; };
const some = (list, n = 3) => list.slice(0, n).map((x) => (typeof x === 'string' ? `“${x}”` : short(x.text, 44))).join(', ');

const N = '(\\d[\\d.,]*|one|two|three|four|five|six|seven|eight|nine|ten|twelve|an?)';
/** "300 words", "about two pages", "under 200 words", "between 400 and 600 words" @returns { min, max, said } in words, or null */
function lengthOf(wish) {
  const t = String(wish).toLowerCase().replace(/(\d)\s*k\b/g, '$1000');
  const two = new RegExp(`\\b(?:between )?${N}\\s*(?:-|–|to|and)\\s*${N}[ -](word|page)s?\\b`).exec(t);
  if (two) { const k = two[3] === 'page' ? PAGE : 1; return { min: num(two[1]) * k * (k > 1 ? 0.7 : 1), max: num(two[2]) * k * (k > 1 ? 1.3 : 1), said: two[0], unit: two[3] }; }
  const m = new RegExp(`(\\b(?:under|below|less than|fewer than|at most|no more than|not more than|up to|max(?:imum)?(?: of)?|within|no longer than)\\s+|\\b(?:at least|over|more than|min(?:imum)?(?: of)?|no less than)\\s+)?(?:about |around |roughly |some )?${N}(?:[ -](?:full|double[- ]spaced|single[- ]spaced|short|long))?[ -](word|page)s?\\b(?! (?:documents?|pdf|article|report) (?:that|which|i|from))`).exec(t);
  if (!m || !num(m[2])) return null;
  const n = num(m[2]) * (m[3] === 'page' ? PAGE : 1), wide = m[3] === 'page' ? 0.4 : 0.1, how = m[1] || '';
  if (/under|below|less|fewer|most|more than|up to|max|within|longer/.test(how) && !/^(?:over|more than)/.test(how.trim())) return { min: 0, max: n * (m[3] === 'page' ? 1.25 : 1), said: m[0].trim(), unit: m[3] };
  if (how) return { min: n, max: Infinity, said: m[0].trim(), unit: m[3] };
  return { min: n * (1 - wide), max: n * (1 + wide), said: m[0].trim(), unit: m[3] };
}

const KIND = [['letter', /\b(?:letter|e-?mail|mail|message|invitation|application|complaint|thank[- ]you note)\b/i], ['speech', /\b(?:speech|toast|talk|eulogy|sermon|script)\b/i], ['story', /\b(?:story|tale|poem|novel|scene|fairy ?tale|lyrics|song|dialogue|haiku|limerick)\b/i],
  ['report', /\b(?:report|paper|thesis|dissertation|study|white ?paper|proposal|analysis|review of|summary|documentation|article)\b/i], ['essay', /\b(?:essay|composition|argument|statement|reflection|blog)\b/i]];
const kindOf = (wish) => KIND.find(([, re]) => re.test(wish))?.[0] || 'text';

const STOCK = [
  /\bin (?:today['’]s|the|this|our) (?:fast[- ]paced|modern|digital|ever[- ](?:changing|evolving)|rapidly (?:changing|evolving)) (?:world|age|era|society|landscape)\b/gi, /\b(?:ever|rapidly|constantly)[- ](?:evolving|changing) (?:landscape|world|field)\b/gi, /\bin (?:the|this) (?:digital age|day and age)\b/gi, /\bsince the (?:dawn|beginning) of (?:time|mankind|humanity|civili[sz]ation)\b/gi, /\bthroughout (?:human )?history\b/gi,
  /\bdelv(?:e|es|ing) (?:into|deeper)\b/gi, /\b(?:rich |vibrant |intricate )?tapestry\b/gi, /\b(?:stands as |is |serves as )?a testament to\b/gi, /\bplays? an? (?:crucial|vital|pivotal|key|significant|important|essential) role\b/gi, /\bnavigat(?:e|ing) the (?:complexities|challenges|landscape|world|intricacies)\b/gi,
  /\b(?:unlock|unleash|harness)(?:ing|es)? the (?:full )?(?:power|potential|secrets?)\b/gi, /\bgame[- ]?changer\b/gi, /\bit(?:['’]s| is) (?:important|worth|crucial|essential) (?:to note|noting|to remember|mentioning)(?: that)?\b/gi, /\bat the end of the day\b/gi, /\b(?:a|the) (?:beacon|symphony|treasure trove) of\b/gi,
  /\b(?:seamless(?:ly)?|cutting[- ]edge|state[- ]of[- ]the[- ]art|holistic(?:ally)?|synerg(?:y|ies|istic)|paradigm shift|best[- ]in[- ]class|world[- ]class|robust solution)\b/gi, /\bnot (?:just|only|merely) [^.,;]{3,50}(?:, | — |–|- )(?:but|it['’]s|it is)\b/gi, /\bi hope this (?:e-?mail|message|letter) finds you well\b/gi,
  /\bthis essay will (?:discuss|explore|examine|look at|talk about)\b/gi, /\bin (?:this essay|the following),? i will\b/gi, /\bin conclusion,/gi, /\bfosters? (?:a sense of|innovation|collaboration|growth)\b/gi, /\bmultifaceted\b/gi, /\bthe possibilities are endless\b/gi, /\bonly time will tell\b/gi, /\bembark(?:ing|ed)? on (?:a|this|the|your) (?:journey|adventure)\b/gi, /\bmoreover,|\bfurthermore,/gi,
];
const FILLER = /\b(?:very|really|quite|rather|basically|actually|literally|simply|just|totally|truly|extremely|incredibly|in order to|due to the fact that|the fact that|for the purpose of|in terms of|as a matter of fact|at this point in time|needless to say|it goes without saying|a (?:large|great) number of|a wide (?:range|variety) of|in many ways|to a certain extent|more or less|sort of|kind of)\b/gi;
const IRREGULAR = 'made|done|seen|known|given|taken|written|found|held|kept|left|lost|paid|put|read|said|sent|set|shown|sold|spent|told|thought|understood|built|bought|brought|caught|chosen|drawn|driven|eaten|felt|forgotten|grown|heard|led|met|won|worn|broken|born|run|cut|hit|hurt';
const PASSIVE = new RegExp(`\\b(?:am|is|are|was|were|be|been|being)\\s+(?:\\w+ly\\s+|not\\s+|also\\s+|often\\s+|then\\s+)?(?:\\w{3,}(?:[^aeiou\\s]|e|i)ed|${IRREGULAR})\\b(?!\\s+(?:in|at)\\s+(?:nature|love))`, 'i');
const STATE = /\b(?:interested|excited|worried|tired|bored|scared|pleased|married|surprised|used to|supposed to|needed to|located|based|called|named|aged|limited|involved|related|concerned|satisfied|disappointed|born)\b/i;
const CLAIM = /\b(?:(?:recent |many |several |some |numerous |various )?(?:studies|research(?:ers)?|scientists|experts|surveys?|statistics|data|evidence|critics|historians|economists|doctors) (?:have |has )?(?:show(?:s|n|ed)?|suggest(?:s|ed)?|prove[sn]?|proved|indicate[sd]?|agree[sd]?|believe[sd]?|say[s]?|said|found|find|demonstrate[sd]?|warn(?:s|ed)?|argue[sd]?|confirm(?:s|ed)?|estimate[sd]?)|according to (?:some |many |recent |several )?(?:studies|research|experts|scientists|statistics|sources|reports?)|it (?:is|has been) (?:widely |well |generally |commonly |scientifically )?(?:known|accepted|proven|believed|documented|established)|(?:most|many) (?:people|experts) (?:agree|believe|think|know))\b/i;
const FIGURE = /\b\d+(?:[.,]\d+)?\s?(?:%|percent\b|per cent\b)|\b(?:one|two|three|nine) (?:in|out of) (?:three|four|five|ten)\b|\b\d+(?:\.\d+)? (?:million|billion|trillion)\b/i;
const SOURCED = /\[[^\]]+\]\(https?:|https?:\/\/|\[\d+\]|\((?:[^()]*\D)?(?:1[6-9]|20)\d\d[a-z]?(?:[,:;][^()]*)?\)|\\cite|\baccording to (?!some|many|recent|several|studies|research|experts|scientists|statistics|sources|reports?\b)(?:the |a |an )?[\p{Lu}\d]|\b(?:19|20)\d\d (?:study|survey|report|census|paper) (?:by|from|of|in)\b|\b(?:study|survey|report|census|paper) (?:by|from|of) (?:the )?\p{Lu}/u;
const GAP = /\[(?:your|the|insert|name|date|company|address|city|phone|recipient|job|position|title|xx+|\.\.\.|…)[^\]\n]{0,40}\](?!\()|\b(?:lorem ipsum|tbd|todo|xxx+)\b|\{\{?\w[^}\n]{0,30}\}\}?|<(?:name|date|insert)[^>\n]{0,30}>/gi;
const SMALL = new Set('the a an and or but nor so yet for of to in on at by with from as into over under about after before between through during without within against among is are was were be been being am do does did have has had will would can could should may might must shall not no yes it its this that these those there here he she they them their his her him we us our you your i me my mine who whom whose which what when where why how all any each every some many much more most other another such only own same than then too very just also even still because if while although though however therefore one two three first second new people'.split(' '));

/** Hard English has few small words, so what counts is that they are English ones. */
function inEnglish(text) {
  const all = text.toLowerCase().match(/\p{L}+/gu) || [], n = (re) => all.filter((w) => re.test(w)).length;
  const here = n(/^(?:the|of|and|to|in|is|are|was|for|with|that|this|it|you|we|they|not|have|has|from|by|at|be|my|i)$/), there = n(/^(?:der|die|das|und|ist|ein|eine|nicht|mit|ich|sie|zu|den|le|la|les|et|est|un|une|des|du|que|pour|el|los|las|y|es|de|en|por|con|il|di|che|per|een|het|van|och|att|o|os|um|uma)$/);
  return all.length < 4 || (here / all.length > 0.06 && here > there * 1.5);
}

/** Syllables as the ear counts them, near enough for a level of reading. */
const syllables = (w) => Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, '').replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) || []).length);
function gradeOf(sentences) {
  const words = sentences.flatMap((s) => s.words).filter((w) => /[a-z]/i.test(w));
  return words.length < 80 ? null : 0.39 * (words.length / sentences.length) + 11.8 * (words.reduce((n, w) => n + syllables(w), 0) / words.length) - 15.59;
}
/** Who is to read it, as a school grade. */
function readerOf(wish) {
  const grade = /\b(\d{1,2})(?:st|nd|rd|th)[- ]?grade|\bgrade (\d{1,2})\b|\byear (\d{1,2})\b/i.exec(wish), age = /\b(\d{1,2})[- ]year[- ]olds?\b/i.exec(wish);
  if (grade) return { grade: Number(grade[1] || grade[2] || grade[3]), who: grade[0] };
  if (age) return { grade: Math.max(1, Number(age[1]) - 5), who: age[0] };
  const m = /\b(?:for|to) (?:my |the |small |young |little )?(kids|children|beginners|a child|dummies|everyone|laypeople|the public)\b|\b(?:in )?(?:simple|plain|easy) (?:words|language|english|terms)\b/i.exec(wish);
  return m ? { grade: /kid|child/i.test(m[0]) ? 5 : 9, who: m[0].replace(/^in /i, '') } : null;
}

/** Paragraphs and sentences, without tables, code and the signs of Markdown. */
function parts(text) {
  const blocks = toPlain(text).split(/\n\s*\n|\n(?=\s*(?:[-*•]|\d+[.)])\s)|(?<=^#{1,6} .*)\n/m).map((s) => s.trim()).filter(Boolean), out = { heads: [], items: [], paragraphs: [], sentences: [] };
  for (const b of blocks) {
    if (/^#{1,6}\s/.test(b) || (/^\*\*[^*\n]{2,80}\*\*:?$/.test(b))) { out.heads.push(b.replace(/^#+\s*|\*\*/g, '')); continue; }
    const item = /^\s*(?:[-*•]|\d+[.)])\s+/.test(b), t = b.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').replace(/\*\*|__/g, ''), p = { text: t, words: wordsOf(t).length, n: out.paragraphs.length + 1, item };
    if (item) out.items.push(p); else out.paragraphs.push(p);
    for (const [a, z] of cut(t)) { const s = t.slice(a, z).trim(), w = wordsOf(s); if (w.length) out.sentences.push({ text: s, words: w, p: p.n, item }); }
  }
  return out;
}

/** Figures that can not all be right. */
function contradictions(all, sentences) {
  const out = [];
  for (const s of sentences) {
    const rise = '(?:increase|rise|growth|gain|jump|drop|decrease|fall|decline|up|down|by)', share = '(\\d+(?:\\.\\d+)?)\\s?(?:%|percent|per cent)', span = 'from [^\\d.]{0,3}(\\d+(?:,\\d{3})*(?:\\.\\d+)?)(\\s?%| percent)?(?: \\w+)? to [^\\d.]{0,3}(\\d+(?:,\\d{3})*(?:\\.\\d+)?)(\\s?%| percent)?';
    // "rose from 40 to 50, an increase of 20 percent", "(a 20% increase)", "fell by 30%, from 200 to 150"
    const m = new RegExp(`\\b${span}(?:(?!\\. )[^]){0,60}?(?:\\b${rise}\\D{0,16}?${share}|\\b${share} ${rise})`, 'i').exec(s.text), w = !m && new RegExp(`\\bby (?:about |around |roughly |some )?${share},? ${span}`, 'i').exec(s.text);
    const [from, to, told] = m ? [m[1], m[3], m[5] || m[6]] : w ? [w[2], w[4], w[1]] : [], a = from && num(from), b = to && num(to), points = m ? m[2] || m[4] : w && (w[3] || w[5]);
    if (a && b && !points) { const real = Math.abs((b - a) / a) * 100; if (Math.abs(real - told) > Math.max(2, real * 0.12)) out.push({ at: short(s.text), what: `from ${from} to ${to} is ${Math.round(real)} percent, not ${told}`, fix: 'correct the figure', grave: true }); }
    // "12 apples and 15 pears, a total of 28"
    const t = /\b(?:a|for a|in) total of \D{0,2}([\d.,]*\d)|\b([\d.,]*\d)\D{0,3} in total\b|\bmakes \D{0,2}([\d.,]*\d) (?:altogether|in all)\b/i.exec(s.text), before = t && [...s.text.slice(0, t.index).matchAll(/(?<![\d.,])\d[\d.,]*\d|(?<![\d.,])\d(?![\d.,]*\d)/g)].map((x) => num(x[0])).filter((n) => !(n >= 1600 && n <= 2100)), sum = before?.reduce((n, x) => n + x, 0), given = t && num(t[1] || t[2] || t[3]);
    if (before?.length > 1 && before.length < 7 && given && before.every((n) => n < given * 1.05) && Math.abs(sum - given) > given * 0.02 && Math.abs(sum - given) < given * 0.35) out.push({ at: short(s.text), what: `the parts come to ${sum}, not ${given}`, fix: 'correct one of the figures', grave: true });
    const shares = [...s.text.matchAll(/(\d+(?:\.\d+)?)\s?(?:%|percent)/g)].map((x) => Number(x[1])), adds = shares.reduce((n, x) => n + x, 0);
    if (shares.length > 2 && /\b(?:the rest|the remaining|split|divided|made up|consists?|broken down|breaks down)\b/i.test(s.text) && adds > 101) out.push({ at: short(s.text), what: `the shares come to ${Math.round(adds)} percent`, fix: 'they have to add up to 100', grave: true });
  }
  // "founded in 1887" and further on "founded in 1889", about the same thing
  const years = new Map();
  for (const m of all.matchAll(/\b(\p{L}[\p{L}'’-]+(?: \p{L}[\p{L}'’-]+)?) (?:was |were )?(founded|born|built|opened|completed|invented|established|signed|published|discovered|died|launched) (?:in |on )?(?:\p{L}+ \d{1,2},? )?((?:1[0-9]|20)\d\d)\b/gu)) {
    const key = `${m[1].toLowerCase().split(' ').at(-1)} ${m[2]}`, was = years.get(key);
    if (was && was !== m[3]) out.push({ at: `“${m[0]}”`, what: `further up it says ${was}`, fix: 'only one of the two years can be right', grave: true });
    years.set(key, was || m[3]);
  }
  // "three reasons", and then two or four of them
  const told = /\b(two|three|four|five|six|seven) (?:main |key |important |good |different |major |simple |big )?(reasons|ways|steps|points|benefits|advantages|arguments|causes|factors|tips|examples|problems|parts|lessons)\b/i.exec(all);
  if (told) {
    const after = all.slice(told.index), named = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].filter((w, i) => new RegExp(`(?:^|[.!?]\\s+|\\n\\s*|\\bthe )${w}(?:ly)?\\b`, 'im').test(after) || (i > 0 && false)), last = /(?:^|[.!?]\s+|\n\s*)(?:finally|last(?:ly)?)\b/im.test(after) ? 1 : 0, items = [...after.matchAll(/^\s*(?:[-*•]|\d+[.)])\s+\S/gm)].length, want = NUM[told[1].toLowerCase()];
    const have = items > 1 ? items : named.length > 1 ? named.length + (last && named.length < want ? 1 : 0) : 0;
    if (have && have !== want && have < 8) out.push({ at: `“${told[0]}”`, what: `${have} follow`, fix: `say ${have}, or make it ${want}`, grave: false });
  }
  return out;
}

function repeats(sentences, wish) {
  const out = [], asked = new Set(wordsOf(wish.toLowerCase())), all = sentences.flatMap((s) => s.words.map((w) => w.toLowerCase())), count = new Map();
  for (const w of all) if (w.length > 4 && !SMALL.has(w) && !asked.has(w) && !asked.has(w.replace(/s$/, ''))) count.set(w, (count.get(w) || 0) + 1);
  // What a text is about may come back. An ornament may not.
  const heavy = [...count].filter(([w, n]) => n >= 5 && n / all.length > 0.012 && /(?:ly|ful|ive|ant|ent|ial|ous|able|ing|ize|ise|ment|ity)$/.test(w)).sort((a, b) => b[1] - a[1]);
  if (heavy.length) out.push({ at: `“${heavy[0][0]}”`, what: `stands there ${heavy[0][1]} times${heavy[1] ? `, “${heavy[1][0]}” ${heavy[1][1]} times` : ''}`, fix: 'say it once, and then something new or another word' });
  let run = 1;
  for (let i = 1; i <= sentences.length; i++) {
    const same = i < sentences.length && !sentences[i].item && sentences[i].words[0].toLowerCase() === sentences[i - 1].words[0].toLowerCase();
    if (same) { run++; continue; }
    if (run >= 3) { out.push({ at: short(sentences[i - run].text, 40), what: `${run} sentences in a row begin with “${sentences[i - 1].words[0]}”`, fix: 'open some of them another way, or join two' }); break; }
    run = 1;
  }
  const seen = new Map();
  for (const s of sentences) { const k = s.words.join(' ').toLowerCase(); if (s.words.length > 6 && seen.has(k)) { out.push({ at: short(s.text), what: 'this sentence is there twice', fix: 'take one out', grave: true }); break; } seen.set(k, 1); }
  return out;
}

/** How somebody writes, in figures. */
function manner(text) {
  const { sentences } = parts(text), words = sentences.flatMap((s) => s.words), per = (re) => ((text.match(re) || []).length / Math.max(1, words.length)) * 100;
  return { words: words.length, long: words.length / Math.max(1, sentences.length), short: per(/\b\w+['’](?:s|t|re|ve|ll|d|m)\b/gi), formal: per(/\b(?:therefore|thus|hence|moreover|furthermore|consequently|regarding|pursuant|herewith|utili[sz]e|commence|endeavou?r)\b/gi), calls: per(/!/g) };
}
/** The same in words, for a model that is to write like them. */
const described = (m) => (m ? [`sentences of about ${Math.round(m.long)} words`, m.short > 1.2 ? '“don’t” and “it’s” rather than “do not” and “it is”' : m.short < 0.2 ? '“do not” and “it is”, never “don’t” or “it’s”' : '', m.formal < 0.1 ? 'no words such as “furthermore”' : '', m.calls < 0.1 ? 'no exclamation marks' : ''].filter(Boolean).join(', ') : '');
/** @param like how they write themselves: the figures of manner(), or a text of theirs */
function unlike(text, like) {
  const a = typeof like === 'string' ? manner(like) : like, b = manner(text), off = [];
  if (!a || a.words < 80 || b.words < 100) return null;
  if (a.short > 1.2 && b.short < 0.25) off.push('they write “don’t” and “it’s”, this never does');
  if (a.short < 0.2 && b.short > 1.5) off.push('they never write “don’t” or “it’s”, this does');
  if (b.long > a.long * 1.6 && b.long > 19) off.push(`their sentences have about ${Math.round(a.long)} words, these ${Math.round(b.long)}`);
  if (a.formal < 0.1 && b.formal > 0.7) off.push('words such as “furthermore” are not theirs');
  if (a.calls < 0.1 && b.calls > 0.8) off.push('they do not use exclamation marks');
  return off.length ? { at: 'the tone', what: `it does not sound like them: ${off.join('; ')}`, fix: 'write it as they would' } : null;
}

/**
 * @param made { words } as every tool gives them, or the text itself is the source  @param voice how the user writes, see manner()
 * @returns findings, the worst first
 */
function measure({ request = '', made = {}, source = '', voice = '' }) {
  const text = String(made.words || source || '').trim(), out = [], wish = String(request);
  if (!text) return [{ what: 'there is no text', fix: 'write it', grave: true }];
  const { heads, items, paragraphs, sentences } = parts(text), count = wordsOf(toPlain(text)).length, kind = kindOf(wish), english = inEnglish(text), factual = ['essay', 'report', 'text'].includes(kind);
  const want = lengthOf(wish);
  if (want && (count < want.min || count > want.max)) {
    const off = count < want.min ? (want.min - count) / want.min : (count - want.max) / want.max;
    out.push({ at: 'the length', what: `${count} words, and “${want.said}” was asked for`, fix: count < want.min ? `add about ${Math.max(10, Math.round((want.min - count) / 10) * 10)} words of substance, no padding` : `cut about ${Math.max(10, Math.round((count - want.max) / 10) * 10)} words`, grave: off > 0.12 });
  }
  const asked = new RegExp(`\\b${N}[- ]paragraph`, 'i').exec(wish), many = asked && num(asked[1]);
  if (many > 1 && paragraphs.length && paragraphs.length !== many && kind !== 'letter') out.push({ at: 'the form', what: `${paragraphs.length} paragraphs, and ${many} were asked for`, fix: `make it ${many}`, grave: Math.abs(paragraphs.length - many) > 1 });
  const gaps = [...text.matchAll(GAP)].map((m) => m[0]);
  if (gaps.length) out.push({ at: gaps[0], what: `${gaps.length === 1 ? 'a gap that nobody has filled in' : `${gaps.length} gaps that nobody has filled in`}`, fix: kind === 'letter' ? 'write around what is not known, or keep a single one and say so' : 'fill it in or take it out', grave: kind !== 'letter' || gaps.length > 4 });
  const wall = paragraphs.filter((p) => p.words > (kind === 'letter' ? 130 : 210)).sort((a, b) => b.words - a.words)[0];
  if (wall) out.push({ at: `paragraph ${wall.n}, ${short(wall.text, 40)}`, what: `${wall.words} words without a break`, fix: 'split it where the thought turns', grave: wall.words > 340 });
  if (count > 500 && paragraphs.length < 3 && !items.length) out.push({ at: 'the form', what: 'hardly any paragraphs', fix: 'one paragraph for each thought', grave: true });
  if (kind === 'report' && count > 600 && !heads.length) out.push({ at: 'the form', what: 'a long report without a heading', fix: 'headings that say what each part finds' });
  if (kind === 'letter' && count > 40) {
    if (!/^(?:.{0,200}\n)*?\s*(?:dear|hi|hello|hey|good (?:morning|afternoon|evening)|to whom|sehr geehrte|liebe|hallo|cher|chère|bonjour|estimad|querid|hola)\b/im.test(text.slice(0, 700))) out.push({ at: 'the beginning', what: 'nobody is greeted', fix: 'begin with a greeting' });
    if (!/\b(?:regards|sincerely|best|thanks|thank you|cheers|yours|love|warmly|take care|see you|grüße|cordialement|saludos)\b[^.\n]{0,40}[,.]?\s*(?:\n|$)[^]{0,120}$/i.test(text)) out.push({ at: 'the end', what: 'it ends without a closing', fix: 'end with a closing line and the name' });
  }
  if (kind === 'essay' && items.length > 3 && items.length > paragraphs.length) out.push({ at: 'the form', what: `${items.length} bullet points in an essay`, fix: 'write them as sentences that lead to each other' });
  if (!english || !sentences.length) return sorted(out);

  out.push(...contradictions(toPlain(text), sentences));
  // Two of the same word, a bracket left open, a weekday that does not go with its date, "their" for "there".
  const slips = paragraphs.concat(items).flatMap((p) => { try { return check(p.text, null, {}).filter((m) => m.sure !== false && m.kind !== 'name').map((m) => ({ ...m, words: p.text.slice(p.text.lastIndexOf(' ', Math.max(0, m.from - 2)) + 1, m.to).trim() })); } catch { return []; } });
  if (slips.length) out.push({ at: `“${slips[0].words}”`, what: slips.length === 1 ? 'a slip' : `${slips.length} slips such as this`, fix: slips[0].fix?.[0] ? `“${slips[0].fix[0]}”` : 'read it once more', grave: slips.length > 3 });
  if (factual) {
    const bare = sentences.filter((s) => CLAIM.test(s.text) && !SOURCED.test(s.text)), figures = sentences.filter((s) => FIGURE.test(s.text) && !SOURCED.test(s.text) && !CLAIM.test(s.text)), must = /\b(?:sources?|citations?|cited?|references|bibliography|works cited|apa|mla)\b/i.test(wish), list = /^#{0,6}\s*\**(?:sources|references|bibliography|works cited|where it comes from)\b/im.test(text);
    if (bare.length) out.push({ at: short(bare[0].text), what: `${bare.length === 1 ? 'a claim' : `${bare.length} claims`} without saying who found it`, fix: 'name the study or the person, or say it as your own reasoning', grave: must && !list });
    if (figures.length && !list && (kind !== 'text' || must)) out.push({ at: short(figures[0].text), what: `${figures.length === 1 ? 'a figure' : `${figures.length} figures`} that nobody can check`, fix: 'say where it comes from, or leave the figure out; never invent a source', grave: must });
    if (must && !list && !SOURCED.test(text)) out.push({ at: 'the end', what: 'sources were asked for, and there are none', fix: 'name real ones, or say that they still have to be looked up', grave: true });
  }
  const stock = STOCK.flatMap((re) => text.match(re) || []);
  if (stock.length) out.push({ at: `“${stock[0]}”`, what: `${stock.length === 1 ? 'a stock phrase' : `${stock.length} stock phrases, also ${some([...new Set(stock.slice(1).map((s) => s.trim()))])}`}`, fix: 'say what is meant here, or cut it', grave: stock.length >= 5 && stock.length / count > 0.008 });
  const padding = (text.match(FILLER) || []).map((s) => s.toLowerCase());
  if (padding.length > 3 && padding.length / count > 0.014) out.push({ at: `“${padding[0]}”`, what: `${padding.length} words of padding, also ${some([...new Set(padding.slice(1))].filter((w) => w !== padding[0]))}`, fix: 'cut them; the sentence stays the same' });
  const long = sentences.filter((s) => s.words.length > 38), mean = sentences.reduce((n, s) => n + s.words.length, 0) / sentences.length;
  if (kind !== 'story' && (long.length > 1 || long.some((s) => s.words.length > 50))) out.push({ at: short([...long].sort((a, b) => b.words.length - a.words.length)[0].text), what: `${long.length === 1 ? 'a sentence' : `${long.length} sentences`} of more than 38 words`, fix: 'make two of it' });
  if (sentences.length > 7) {
    const spread = Math.sqrt(sentences.reduce((n, s) => n + (s.words.length - mean) ** 2, 0) / sentences.length);
    if (spread < 3.2 && mean > 9) out.push({ at: 'the rhythm', what: `all sentences have about ${Math.round(mean)} words`, fix: 'a short one now and then' });
  }
  const passive = sentences.filter((s) => PASSIVE.test(s.text) && !STATE.test(s.text));
  if (kind !== 'report' && passive.length > 3 && passive.length / sentences.length > 0.35) out.push({ at: short(passive[0].text), what: `${passive.length} of ${sentences.length} sentences do not say who does it`, fix: 'name who does it' });
  out.push(...repeats(sentences.filter((s) => !s.item), wish));
  const grade = gradeOf(sentences), reader = readerOf(wish);
  if (grade !== null && reader && grade > reader.grade + 2.5) out.push({ at: 'the words', what: `it reads like grade ${Math.round(grade)}, and it is for ${reader.who}`, fix: 'shorter sentences and everyday words', grave: grade > reader.grade + 4 });
  else if (grade !== null && !reader && grade > 17) out.push({ at: 'the words', what: `hard going: it reads like grade ${Math.round(grade)}`, fix: 'shorter sentences, simpler words' });
  const tone = unlike(text, voice);
  if (tone) out.push(tone);
  return sorted(out);
}
const sorted = (list) => list.map((f) => ({ grave: false, ...f })).sort((a, b) => b.grave - a.grave).slice(0, 12);

module.exports = {
  measure,
  rubric: 'Does the first sentence make one want the second? Is there a thought that not everybody would have had? Is anything claimed that the writer can not know? Which sentence could go without being missed?',
  lengthOf, kindOf, readerOf, gradeOf, manner, described, parts, wordsOf,
};
