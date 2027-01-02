'use strict';
// What can be checked of a wish about a text: how long, how many, in which language, without which word,
// only which part, and that numbers, links, dates and names are all still there. Nothing here asks a model.
const { CODES, tongueOf, codeOf, nameOf } = require('./tongue');

const NUMBERS = { a: 1, an: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, fifty: 50, 'a hundred': 100, 'one hundred': 100 };
const NUMBER = '(?:a hundred|one hundred|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|fifty|\\d{1,4})';
const count = (s) => NUMBERS[String(s).toLowerCase()] ?? Number(s);

// --- a part of the text ------------------------------------------------------------------
const NTH = { first: 0, opening: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5, last: -1, final: -1, closing: -1, 'second to last': -2, 'next to last': -2 };
const UNIT = '(?:paragraph|sentence|line|bullet(?: point)?|point|item)';
const SCOPE = `(?:(?:the|my|its|this) (?:very )?(second to last|next to last|first|opening|second|third|fourth|fifth|sixth|last|final|closing) (?:(two|three|four|five|\\d) )?(${UNIT})s?|${UNIT} (?:number )?(?:one|two|three|four|five|\\d{1,2})|(?:the|my|its) (?:title|headline|heading|greeting|salutation|sign-?off|signature|closing line|ending|opening line))(?: (?:of|in) (?:this|it|the text|that|this text))?`;
const scopeRule = new RegExp(`\\b${SCOPE}(?![\\w'’-])`, 'i');

/** The first part of a text that a sentence names. @returns { part: { unit, from, count }, words, at } or null */
function scopeIn(text) {
  const m = scopeRule.exec(text);
  if (!m) return null;
  const words = m[0].toLowerCase(), at = m.index;
  const unitOf = (u) => (/^(?:bullet|point|item)/.test(u) ? 'item' : u);
  if (m[1]) return { part: { unit: unitOf(m[3].toLowerCase()), from: NTH[m[1].toLowerCase()], count: m[2] ? count(m[2]) : 1 }, words: m[0], at };
  const numbered = new RegExp(`^(${UNIT}) (?:number )?(\\w+)`).exec(words);
  if (numbered) return { part: { unit: unitOf(numbered[1]), from: count(numbered[2]) - 1, count: 1 }, words: m[0], at };
  const unit = /title|headline|heading/.test(words) ? 'title' : /greeting|salutation/.test(words) ? 'greeting' : /opening line/.test(words) ? 'line' : 'ending';
  return { part: { unit, from: 0, count: 1 }, words: m[0], at };
}

const SHORT_END = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|No|Nr|[Vv]ol|[Ff]ig|pp|[Cc]h|[Ee]xt|e\.g|i\.e|z\.B|approx|Inc|Ltd|Jr|Sr|a\.m|p\.m|\p{Lu})\.\s*$/u;
let segmenter; // takes a while to come up, so not before there is a text
/** Where each sentence stands: [[from, to]], without the space around it. */
function sentences(text) {
  const out = [];
  let from = -1;
  segmenter ||= new Intl.Segmenter(undefined, { granularity: 'sentence' });
  const all = [...segmenter.segment(text)];
  all.forEach(({ segment, index }, i) => {
    if (from < 0) from = index;
    const next = all[i + 1]?.segment;
    if (next && !/\n\s*$/.test(segment) && (SHORT_END.test(segment) || /^\s*\p{Ll}/u.test(next))) return; // "Dr. Who", "at 5 p.m. on Monday"
    const raw = text.slice(from, index + segment.length), lead = /^\s*/.exec(raw)[0].length, words = raw.trim();
    if (/[\p{L}\p{N}]/u.test(words)) out.push([from + lead, from + lead + words.length]);
    from = -1;
  });
  return out;
}

const lines = (text) => [...text.matchAll(/[^\n]*\S[^\n]*/g)].map((m) => [m.index + /^\s*/.exec(m[0])[0].length, m.index + m[0].trimEnd().length]);
const paragraphs = (text) => (/\n[ \t]*\n/.test(text.trim()) ? [...text.matchAll(/\S(?:(?!\n[ \t]*\n)[^])*/g)].map((m) => [m.index, m.index + m[0].trimEnd().length]) : lines(text));
const SIGN = /^(?:[-*•◦▪–]|\d{1,3}[.)])\s+/;
const items = (text) => lines(text).filter(([a, b]) => SIGN.test(text.slice(a, b))).map(([a, b]) => [a + SIGN.exec(text.slice(a, b))[0].length, b]);
const HELLO = /^(?:dear|hi|hello|hey|good (?:morning|afternoon|evening|day)|greetings|to whom it may concern|hallo|liebe[rs]?|sehr geehrte\w*|guten \w+|hola|estimad\w+|bonjour|cher\w*|ciao|gentile|olá|beste)\b/i;
const BYE = /^(?:(?:best|kind|warm|kindest|warmest|many|with best|with kind)? ?(?:regards|wishes|thanks)|best|sincerely|yours(?: \w+)?|cheers|thanks(?: \w+){0,3}|thank you|love|see you|take care|all the best|talk soon|mit freundlichen|viele grüße|liebe grüße|cordialement|saludos|un saludo|cordiali saluti)\b[^.?]{0,30}$/i;
const UNITS = {
  sentence: sentences, line: lines, paragraph: paragraphs, item: (t) => (items(t).length ? items(t) : lines(t)),
  title: (t) => { const [a, b] = lines(t); return a && b && a[1] - a[0] < 100 && !/[,;]$/.test(t.slice(...a)) && !HELLO.test(t.slice(...a)) ? [a] : []; },
  greeting: (t) => { const [a] = lines(t); if (!a || !HELLO.test(t.slice(...a))) return []; const line = t.slice(...a), cut = line.length < 60 ? line.length : line.search(/[,!]/) + 1; return cut ? [[a[0], a[0] + cut]] : []; },
  ending: (t) => { const all = lines(t), i = all.findLastIndex(([a, b]) => BYE.test(t.slice(a, b))); return i > 0 && all.length - i <= 5 ? [[all[i][0], all.at(-1)[1]]] : []; },
};

/** Where a part of a text stands: [from, to], or null when it has none such. */
function locate(text, { unit, from, count: n = 1 }) {
  const all = UNITS[unit]?.(text) || [];
  const a = from < 0 ? all.length + from - (n - 1) : from, b = a + n - 1;
  if (a < 0 || !all[a] || !all[b]) return null;
  if (n === 1 && all.length === 1 && !['title', 'greeting', 'ending'].includes(unit) && from > 0) return null;
  return [all[a][0], all[b][1]];
}
const countOf = (text, unit) => (unit === 'word' ? (text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’.,-]*/gu) || []).length : unit === 'letter' ? [...text.trim()].length : unit === 'item' ? items(text).length || lines(text).length : UNITS[unit](text).length);

// --- what a wish demands --------------------------------------------------------------------
const SIZE_IN = new RegExp(`(under|below|within|at most|no more than|not more than|no longer than|less than|fewer than|up to|max(?:imum)?(?: of)?|at least|more than|over|about|around|roughly|approximately|exactly|only|just)? ?(?:\\b(${NUMBER})(?: ?(?:or|to|and|-) ?(${NUMBER}))? (?:(?:short|long|single|simple|clear|quick) )*(words?|sentences?|lines?|paragraphs?|characters?|chars|letters|bullets?|bullet[- ]?points?|points|items)\\b)(?: long)?( or less| or fewer| at most| max(?:imum)?| tops| or more| at least)?`, 'gi');
const UNIT_OF = (u) => (/^word/.test(u) ? 'word' : /^sent/.test(u) ? 'sentence' : /^line/.test(u) ? 'line' : /^para/.test(u) ? 'paragraph' : /^(?:char|letter)/.test(u) ? 'letter' : 'item');
const LOSES = /\b(?:short(?:er|en)?(?! (?:sentences|words|paragraphs|lines))|brief(?:er|ly)?|concise|condense|summar\w+|sum up|gist|key points|cut|trim|tight\w*|slim|pare|boil|tweet|title|headline|subject|slogan|tagline|haiku|poem|rap|limerick|song|one-?liner|caption|half|third|quarter|outline|bullet\w*|points|too long|long-?winded|wordy|remove|delete|drop|without|leave out|take out|get rid|strip|replace|swap|instead of|anonymi\w+|generic|vague|template|too much)\b/i;
const FREE = /\b(?:add|mention|say(?! (?:it|this|that|these|[\u0001-\u0005])(?: |$))|include|change (?!(?:it|this|that) to ).+ to|replace|swap|call (?:him|her|them|it)|number|poem|story|song|rap|haiku|limerick|pirate|expand|(?<!no )longer|elaborate|detail\w*|flesh|example)\b/i;

const NAMED = Object.keys(CODES).join('|');
const SO = '(?:(?:proper|good|better|simple|simpler|plain|easy|formal|informal|correct|fluent|clear|natural|perfect|basic|everyday|polite) )*';
const LEFT_IN = new RegExp(`\\b(?:keep|keeping|leave|leaving|except|not) [^,.;]{1,60}? in (?:${NAMED})\\b`, 'gi'); // "but keep the product names in English"
const A_TONGUE = new RegExp(`\\b(?:${NAMED})\\b`, 'i');
const TONGUE_IN = new RegExp(`\\b(?:in|into|to) ${SO}((?:(?:brazilian|european|mexican|canadian|swiss|simplified|traditional|british|american) )?(?:${NAMED}))\\b(?! (?:class|lesson|restaurant|food|style))`, 'i');
/** @returns { to, size: { unit, min, max, said }, than: 'shorter' | 'longer' | 'half' | 'double', without: [words], flat, bullets, loses, free }, only with what was asked for */
function demands(wish, { to = '' } = {}) {
  const d = {}, w = String(wish || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const into = to || TONGUE_IN.exec(w.replace(LEFT_IN, ''))?.[1];
  if (into) d.to = into.replace(/(^| )\p{Ll}/gu, (x) => x.toUpperCase());
  else if (A_TONGUE.test(w)) d.spoken = true;
  for (const m of w.matchAll(SIZE_IN)) {
    const after = w.slice(m.index + m[0].length);
    if (/^(?:a|an)$/i.test(m[2]) && !m[1] && !/^(?:sentence|paragraph|line)/i.test(m[4])) continue; // "a word"
    if (/\b(?:first|last|the|my|by|after|before|every|add|write)\s*$/i.test(w.slice(0, m.index)) || /^ (?:shorter|longer|less|more)\b/i.test(after)) continue; // "the first two sentences"
    const unit = UNIT_OF(m[4].toLowerCase()), n = count(m[2]), to2 = m[3] ? count(m[3]) : n, how = `${m[1] || ''}${m[5] || ''}`.toLowerCase();
    const slack = !m[3] && (unit === 'word' || unit === 'letter') ? 0.2 : 0;
    const [min, max] = /under|below|within|most|more than$|no longer|less|fewer|up to|max|tops|only|just/.test(how) && !/^more than/.test(how) ? [0, to2] : /least|or more|over|^more than/.test(how) ? [n, Infinity] : [Math.floor(n * (1 - slack)), Math.ceil(to2 * (1 + slack / 2))];
    d.size = { unit, min, max: /^(?:under|below|less than|fewer than)$/.test(how) ? max - 1 : max, said: m[0].trim() };
  }
  if (/\btweet\b/i.test(w) && !d.size) d.size = { unit: 'letter', min: 0, max: 280, said: '280 characters' };
  if (!d.size) {
    if (/\bhalf (?:as long|(?:of )?(?:the |its )?(?:length|size)|shorter)|\b(?:cut|trim|slim|reduce|shorten|condense|bring|get|boil|squeeze) .{0,25}\b(?:in|to|by) half\b|\ba half shorter/i.test(w)) d.than = 'half';
    else if (/\btwice (?:as long|the length)/i.test(w)) d.than = 'double';
    else if (/\b(?:not|less) (?:so |too |as )?(?:short|brief)|\btoo (?:short|brief)\b|\blonger\b|\blengthen|\bexpand|\belaborate|\bflesh (?:it |this |that )?out/i.test(w) && !/\bno longer than/i.test(w)) d.than = 'longer';
    else if (/\bshorter(?! (?:sentences|words|paragraphs|lines))|\bshorten|\bcondense|\btighten|\btoo (?:long|wordy|much)\b|\b(?:more )?concise|\bbriefer|\bless wordy|\btrim\b/i.test(w)) d.than = 'shorter';
  }
  const without = [...w.matchAll(/\b(?:without|don't use|do not use|not use|avoid|leave out|take out|remove|drop|no more|stop (?:using|saying)|don't say|never say)(?: using| saying)?(?: the| any)? (?:words?|phrases?|terms?|expressions?) ("[^"]+"|[\w'-]+(?:(?:,| and| or|, and|, or) [\w'-]+)*)/gi)]
    .flatMap((m) => (/^"/.test(m[1]) ? [m[1].slice(1, -1)] : m[1].split(/,? (?:and|or) |, /)))
    .concat([...w.matchAll(/\b(?:without|don't use|don't say|leave out|take out|avoid|drop|remove)(?: saying| using)? "([^"]+)"/gi)].map((m) => m[1])).map((x) => x.trim()).filter((x) => x && !/^(?:in|from|here|for|please|but)$/i.test(x));
  if (without.length) d.without = [...new Set(without)];
  if (/\b(?:no|without|remove|drop|take out|lose)(?: the| any| all| using)* (?:emojis?|smileys?|emoticons?)\b/i.test(w)) d.plain = 'emoji';
  if (/\b(?:no|without|not|remove|drop|lose)(?: the| any| all| as| using| in)* (?:bullets?|bullet[- ]?points?|lists?)\b|\b(?:as|into|in|make it) (?:prose|running text|one paragraph|a (?:single )?paragraph|full sentences)\b/i.test(w)) d.flat = true;
  else if (/\b(?:bullets?|bullet[- ]?points?|numbered list|bulleted list|(?:as|into|in) an? list)\b/i.test(w) && !/\b(?:the|each|every|last|first) (?:bullets?|bullet[- ]?points?)\b/i.test(w)) d.bullets = true;
  if (d.size?.unit === 'item') d.bullets = true;
  const most = d.bullets && !d.size && new RegExp(`\\b(?:(${NUMBER}) (?:at most|max(?:imum)?|tops|or (?:less|fewer))|(?:at most|max(?:imum)?|up to|no more than) (${NUMBER}))\\b`, 'i').exec(w);
  if (most) d.size = { unit: 'item', min: 1, max: count(most[1] || most[2]), said: most[0] };
  const rest = d.without ? d.without.reduce((t, x) => t.replace(x, ''), w).replace(/\b(?:without|leave out|take out|remove|drop)\b/gi, '') : w;
  if ((LOSES.test(d.flat ? rest.replace(/\b(?:bullet\w*|points|without|remove|drop)\b/gi, '') : rest)) || (d.size && d.size.max < Infinity) || /half|shorter/.test(d.than)) d.loses = true;
  if (FREE.test(w)) d.free = true;
  return d;
}

/** What still holds of what they said before, together with what they say now. */
function together(before = {}, now = {}) {
  const d = { ...before, ...now };
  if (!now.than) delete d.than; // "shorter" was about the version before that
  else if (!now.size && (/longer|double/.test(now.than) || before.size?.max === Infinity)) delete d.size;
  if (now.flat) delete d.bullets, d.size?.unit === 'item' && delete d.size;
  if (now.bullets) delete d.flat;
  if (before.without || now.without) d.without = [...new Set([...(before.without || []), ...(now.without || [])])];
  if (now.free) d.free = true;
  return d;
}

// --- whether it was met -------------------------------------------------------------------------
const LINK = /https?:\/\/[^\s<>()[\]"“”]*[^\s<>()[\]"“”.,;:!?]|\bwww\.[^\s<>()[\]"“”]*[^\s<>()[\]"“”.,;:!?]|(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const EMOJI = /\p{Extended_Pictographic}/gu;
const LOW_NUMBER = 12; // up to here a number may well be written as a word
/** The numbers that say something, by their figures alone: 1,250.00 is 1.250,00 in another language. */
function numbersIn(text) {
  return (text.replace(LINK, ' ').replace(/^[ \t]*\d{1,3}[.)]\s/gm, ' ').match(/\d+(?:[.,:\u00a0' ]\d{2,3}(?!\d))*(?:[.,:]\d+)?/g) || []).map((n) => n.replace(/[.,]0{1,2}$/, '').replace(/\D/g, '')).filter((n) => Number(n) > LOW_NUMBER || n.length > 2);
}
const DAYS = /^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const COMMON = /^(?:i|i'\w+|the|a|an|mr|mrs|ms|dr|prof|ok|okay|re|fw|fwd|ps|asap|fyi|btw|english|hi|hello|dear|best|regards|thanks|thank|kind|cheers|sincerely|yours|please|you|we|and|but|so)$/i;
/** Names and days: words with a capital in the middle of a sentence. In German every noun has one, so there only the days count. */
function namesIn(text) {
  const out = new Set();
  for (const line of text.split('\n')) {
    const words = [...line.matchAll(/[\p{L}][\p{L}\p{M}'’-]*/gu)], big = words.filter((m) => /^\p{Lu}/u.test(m[0]));
    if (words.length > 2 && big.length > words.length * 0.6) continue; // a title
    for (const m of big) {
      const word = m[0].replace(/['’]s$/, ''), before = line.slice(0, m.index);
      if (word.length < 3 || COMMON.test(word)) continue;
      if (DAYS.test(word) ? !/^may$/i.test(word) || /\d\s*$/.test(before) : /[\p{L}\p{N},)]\s+$/u.test(before) || HELLO.test(before)) out.add(word);
    }
  }
  return [...out];
}
const flat = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
const list = (all) => all.slice(0, 6).map((x) => `“${x}”`).join(', ');

/**
 * What was asked for and is not so: the language, the length, a word, a list. Facts, level and sentences are for ../manner.
 * @param source the text it was made of  @param d see demands()
 * @returns [{ what, say }]: `say` tells the model, `what` is one word for it
 */
function met(out, source, d = {}) {
  const bad = [], add = (what, say) => bad.push({ what, say });
  const now = tongueOf(out), was = tongueOf(source), aim = codeOf(d.to);
  if (d.to ? aim && now && now !== aim : !d.spoken && now && was && now !== was) add('language', `It is to be in ${d.to || nameOf(was)}, and it is not.`);
  if (d.size) {
    const n = countOf(out, d.size.unit), name = { word: 'words', sentence: 'sentences', line: 'lines', paragraph: 'paragraphs', letter: 'characters', item: 'points' }[d.size.unit];
    if (n > d.size.max || n < d.size.min) add('length', `It has ${n} ${n === 1 ? name.slice(0, -1) : name}. ${d.size.max === Infinity ? `At least ${d.size.min}` : d.size.min && d.size.min !== d.size.max ? `${d.size.min} to ${d.size.max}` : d.size.min ? `Exactly ${d.size.max}` : `At most ${d.size.max}`} ${d.size.max === 1 ? name.slice(0, -1) : name} are wanted.`);
  } else if (d.than && !(d.to && !['half', 'double'].includes(d.than))) {
    const n = countOf(out, 'letter') / Math.max(1, countOf(source, 'letter')), words = countOf(source, 'word');
    const some = words > 12; // of a few words nobody can take a fifth away
    const off = { shorter: n >= (some ? 0.86 : 0.97), longer: n <= (some ? 1.15 : 1.05), half: n > 0.68, double: n < 1.5 }[d.than];
    if (off && words > 3) add('length', `It is ${Math.round(n * 100)}% as long as the text. It is to be ${{ shorter: 'clearly shorter, at most 80%', longer: 'clearly longer, at least 120%', half: 'about half as long', double: 'about twice as long' }[d.than]}.`);
  }
  for (const w of d.without || []) if (new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(out)) add('word', `“${w}” is still in it.`);
  if (d.plain === 'emoji' && (out.match(EMOJI) || []).length) add('emoji', 'There are still emojis in it.');
  if (d.flat && items(out).length) add('list', 'It still has list items. Write it as running text.');
  if (d.bullets && !items(out).length) add('list', 'It is to be a list with one point a line.');
  if (!d.loses && countOf(source, 'word') > 60 && countOf(out, 'letter') < countOf(source, 'letter') * (d.to ? 0.35 : 0.5)) add('missing', 'A good part of the text is missing. Give all of it.');
  return bad;
}

/** What can be told of the facts when the new text is in another language: numbers and links, as names may be written otherwise there. */
function checked(out, source, d = {}) {
  const bad = [], add = (what, say) => bad.push({ what, say, fact: true, hard: false });
  const links = [...new Set(source.match(LINK) || [])].filter((l) => !out.toLowerCase().includes(l.toLowerCase()));
  if (links.length && !d.loses) add('links', `These must stay exactly as they are: ${list(links)}.`);
  else if (links.length && (out.match(LINK) || []).some((l) => !source.toLowerCase().includes(l.toLowerCase()))) add('links', `Links must not be changed: ${list(links)}.`);
  const had = numbersIn(source), has = numbersIn(out), all = has.join(' '), hours = new Set((source.match(/\d+/g) || []).map(Number));
  const kept = (n) => all.includes(n) || has.includes(String(Number(n) + 12)) || had.join('') === has.join('');
  const lost = [...new Set(had)].filter((n) => !kept(n));
  if (lost.length && !d.loses) add('numbers', `These numbers are missing or changed: ${list(lost)}.`);
  if (!d.free) {
    const told = source.replace(/[^\d\s]/g, ''), fresh = [...new Set(has)].filter((n) => !told.includes(n) && !hours.has(Number(n) - 12) && had.join('') !== has.join('') && !(d.size && Number(n) === d.size.max));
    if (fresh.length) add('numbers', `These numbers are not in the text and must not be added: ${list(fresh)}.`);
  }
  if (!d.loses && !d.to && tongueOf(out) === tongueOf(source) && tongueOf(source) !== 'de') {
    const there = flat(out), gone = namesIn(source).filter((n) => !there.includes(flat(n).slice(0, Math.max(3, flat(n).length - 1))));
    if (gone.length) add('names', `These are missing: ${list(gone)}.`);
  }
  return bad;
}
const check = (out, source, d) => [...met(out, source, d), ...checked(out, source, d)];

module.exports = { NUMBER, SCOPE, scopeIn, locate, demands, together, check, met, checked, sentences, lines, paragraphs, items, countOf, LINK, EMOJI, SIGN, HELLO };
