'use strict';
// Whether what a text says is still there in its new version: numbers with their unit, dates, times, money, names, quoted
// words, code, links, citations, and a "not". Compared by what they mean, so that 3 is three and 3 pm is 15:00.
const { tongueOf } = require('../text/tongue');
const { LINK, sentences } = require('../text/demands');
const { spans, titled } = require('./spans');

const even = (s) => s.replace(/[‘’`]/g, "'").replace(/[“”„«»]/g, '"').replace(/[\u00a0\u202f\t]/g, ' ').replace(/[‐‑–—−]/g, '-');
const bare = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

// --- numbers ------------------------------------------------------------------------------------------------
const ONES = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i]));
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12, mio: 1e6, mrd: 1e9, millionen: 1e6, milliarden: 1e9, millions: 1e6, milliards: 1e9, millones: 1e6, k: 1e3, m: 1e6, bn: 1e9, b: 1e9 };
/** Small numbers in the other languages: only to find a figure that is written out now. */
const ELSEWHERE = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, dois: 2, duas: 2, três: 3, quatro: 4, sete: 7, oito: 8, dez: 10, doze: 12, twee: 2, drie: 3, vijf: 5, zes: 6, zeven: 7, negen: 9, tien: 10 };
const LIKE_TWO = /\b(?:both|couple|pair|twice|double[ds]?|second|either|neither|beide\w*|fortnight(?:ly)?)\b/i, HALF = /\b(?:half|halves|halved)\b/i;
const NTHS = 'zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const WORDS = [...Object.keys(ONES), ...Object.keys(TENS)].join('|');
const WRITTEN = new RegExp(`(?<![\\p{L}\\p{N}-])(?:(?:${WORDS})(?:[- ](?:${WORDS}))?|an?(?= (?:hundred|thousand|million|billion|dozen)))(?:(?: and)?[ ](?:hundred|thousand|million|billion|dozen|(?:${WORDS})(?:-(?:${WORDS}))?(?! (?:of|in|out))))*(?: and a half)?(?![\\p{L}])`, 'giu');
function worth(words) {
  let all = 0, now = 0;
  for (const w of words.toLowerCase().replace(/ and a half$/, '').split(/[- ]+/)) {
    if (w === 'and') continue;
    if (w === 'a' || w === 'an') now ||= 1;
    else if (w in ONES) now += ONES[w];
    else if (w in TENS) now += TENS[w];
    else if (w === 'dozen') now = (now || 1) * 12;
    else if (w === 'hundred') now = (now || 1) * 100;
    else if (w in BIG) (all += (now || 1) * BIG[w]), (now = 0);
  }
  return all + now + (/ and a half$/i.test(words) ? 0.5 : 0);
}
/** 1,250.00 and 1.250,00 and 1 250 are the same. @param comma whether the language writes 2,4 for 2.4 */
function figure(s, comma) {
  s = s.replace(/[\s'\u00a0\u202f]/g, '');
  const dot = s.lastIndexOf('.'), com = s.lastIndexOf(',');
  if (dot >= 0 && com >= 0) s = dot > com ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (com >= 0) s = (s.match(/,/g).length > 1 || (/,\d{3}$/.test(s) && !(comma && /^0/.test(s)))) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (dot >= 0 && (s.match(/\./g).length > 1 || (comma && /\.\d{3}$/.test(s)))) s = s.replace(/\./g, '');
  return Number(s);
}
const UNITS = [
  ['%', /^(?:%|percent|per cent|percentage points?|prozent|pour ?cent|por ciento|por cento|per cento|procent)/i], ['‰', /^‰/],
  ['$', /^(?:\$|usd|dollars?|bucks|dólares)/i], ['€', /^(?:€|eur\b|euros?)/i], ['£', /^(?:£|gbp|pounds? sterling|quid)/i], ['lb', /^(?:lbs?|pounds?)\b/i], ['¢', /^(?:¢|cents?|pence)\b/i], ['CHF', /^(?:chf|francs?|franken)\b/i],
  ['km/h', /^(?:km\/h|kph|kmh|kilomet(?:er|re)s (?:per|an) hour)/i], ['mph', /^(?:mph|miles (?:per|an) hour)/i], ['km', /^(?:km|kilomet(?:er|re)s?|kilómetros?|quil[oóô]metros?)(?![\p{L}²³])/iu], ['cm', /^(?:cm|centimet(?:er|re)s?)(?!\p{L})/iu], ['mm', /^(?:mm|millimet(?:er|re)s?)(?!\p{L})/iu], ['m²', /^(?:m²|sqm|sq\.? m|square met(?:er|re)s?|quadratmeter)/i], ['m', /^(?:m|met(?:er|re)s?|metern|metros?|mètres?)(?![\p{L}²³])/iu],
  ['mi', /^(?:mi|miles?)(?!\p{L})/iu], ['ft', /^(?:ft|feet|foot)(?!\p{L})/iu], ['in', /^(?:inch(?:es)?)(?!\p{L})/iu], ['kg', /^(?:kg|kilos?|kilograms?|kilogramm)(?!\p{L})/iu], ['g', /^(?:g|grams?|gramm)(?!\p{L})/iu], ['mg', /^(?:mg|milligrams?)(?!\p{L})/iu], ['t', /^(?:tonnes?|tons?|tonnen)(?!\p{L})/iu], ['oz', /^(?:oz|ounces?)(?!\p{L})/iu],
  ['l', /^(?:l|lit(?:er|re)s?|litern|litros?)(?!\p{L})/iu], ['ml', /^(?:ml|millilit(?:er|re)s?)(?!\p{L})/iu], ['°C', /^(?:° ?c\b|degrees celsius|grad celsius)/i], ['°F', /^(?:° ?f\b|degrees fahrenheit)/i], ['°', /^(?:°|degrees?|grad)/i],
  ['GB', /^(?:gb|gigabytes?)\b/i], ['MB', /^(?:mb|megabytes?)\b/i], ['TB', /^(?:tb|terabytes?)\b/i], ['kWh', /^kwh\b/i], ['kW', /^kw\b/i], ['W', /^(?:w|watts?)\b/i],
  ['s', /^(?:s|secs?|seconds?|sekunden?|secondes?|segundos?)(?!\p{L})/iu], ['min', /^(?:min|mins|minutes?|minuten|minutos?)(?!\p{L})/iu], ['h', /^(?:h|hrs?|hours?|stunden?|heures?|horas?)(?!\p{L})/iu], ['day', /^(?:days?|tage?n?|jours?|d[ií]as?)(?!\p{L})/iu], ['week', /^(?:weeks?|wochen?|semaines?|semanas?)(?!\p{L})/iu], ['month', /^(?:months?|monate?n?|mois|mes(?:es)?)(?!\p{L})/iu], ['year', /^(?:years?|jahren?|ans?|années?|años?|anos?)(?!\p{L})/iu],
];
const unitAt = (rest) => UNITS.find(([, r]) => r.test(rest))?.[0] || '';
/** How long, in minutes, when it is put in more than one number or in none: "an hour and a half", "2 h 15 min". */
const LASTS = /(?<![\p{L}\p{N}.,])(?:(half an hour|(?:a )?quarter of an hour|three quarters of an hour)|(an?|\d+|one|two|three|four|five|six|seven|eight|nine|ten) ?(?:and a half hours|(?:h|hrs?|hours?)(?: (and a half|and a quarter)|,? (?:and )?(\d{1,2}|ten|fifteen|twenty|thirty|forty|fifty) ?(?:m|mins?|minutes?))?))(?!\p{L})/giu;
function lasting(text) {
  return [...even(text).matchAll(LASTS)].map((m) => {
    const n = (w) => (/^an?$/i.test(w) ? 1 : Number(w) || worth(w));
    const min = m[1] ? (/^half/i.test(m[1]) ? 30 : /three/i.test(m[1]) ? 45 : 15) : n(m[2]) * 60 + (/and a half/i.test(m[0]) ? 30 : m[3] ? 15 : m[4] ? n(m[4]) : 0);
    return { from: m.index, to: m.index + m[0].length, min };
  });
}
const BEFORE = /(US\$|A\$|C\$|\$|€|£|¥|₹|USD|EUR|GBP|CAD|AUD|CHF|Fr\.) ?$/;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_WORDS = [/^(?:jan|jän|ene|gen)/i, /^(?:feb|fév|fev)/i, /^(?:mar|mär|maa|mrt)/i, /^(?:apr|avr|abr)/i, /^(?:may|mai|mag|mei|maj)/i, /^(?:jun|juin|giu)/i, /^(?:jul|juil|lug)/i, /^(?:aug|aoû|ago)/i, /^(?:sep|set)/i, /^(?:oct|okt|ott|out)/i, /^nov/i, /^(?:dec|dez|déc|dic)/i];
const monthOf = (w) => MONTH_WORDS.findIndex((r) => r.test(w)) + 1;
const MONTH = '(?:jan(?:uary|uar|vier)?|jänner|feb(?:ruary|ruar)?|février|mar(?:ch|s|zo)?|märz|apr(?:il)?|avril|abril|may|mai|mayo|maio|june?|juni|juin|junio|julho|junho|july?|juli|juillet|julio|aug(?:ust)?|août|agosto|sept?(?:ember|embre|iembre)?|setembro|oct(?:ober|obre|ubre)?|oktober|outubro|nov(?:ember|embre|iembre|embro)?|dec(?:ember)?|dezember|décembre|diciembre|dezembro|enero|janeiro|febrero|fevereiro)(?![\\p{L}])\\.?';
const DATES = [
  [new RegExp(`(?<![\\p{L}\\p{N}])(${MONTH}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:,? (\\d{4}))?`, 'giu'), (m) => ({ m: monthOf(m[1]), d: +m[2], y: +m[3] || 0 })],
  [new RegExp(`(?<![\\p{L}\\p{N}.])(\\d{1,2})(?:st|nd|rd|th|er|\\.)?(?: of| de)? (${MONTH})(?:,? (?:de |del )?(\\d{4}))?`, 'giu'), (m) => ({ m: monthOf(m[2]), d: +m[1], y: +m[3] || 0 })],
  [/(?<![\d.])(\d{4})-(\d\d)-(\d\d)(?!\d)/g, (m) => ({ m: +m[2], d: +m[3], y: +m[1] })],
  [/(?<![\d./])(\d{1,2})([./])(\d{1,2})\2(\d{4}|\d{2})(?![\d./]\d)/g, (m) => ({ a: +m[1], b: +m[3], y: +m[4] < 100 ? 2000 + +m[4] : +m[4] })],
];
const TIMES = [
  [/(?<![\d.:])(\d{1,2})(?:[:.](\d\d))?(?::\d\d)? ?([ap])\.? ?m\b\.?/gi, (m) => (+m[1] % 12) * 60 + +(m[2] || 0) + (/p/i.test(m[3]) ? 720 : 0)],
  [/(?<![\d.:])(\d{1,2})(?:[:.](\d\d))? ?(?:uhr)\b/gi, (m) => +m[1] * 60 + +(m[2] || 0)], [/(?<![\d.:])(\d{1,2}) ?h ?(\d\d)?(?![\w])/gi, (m) => +m[1] * 60 + +(m[2] || 0)],
  [/(?<![\d.:])([01]?\d|2[0-3]):([0-5]\d)(?::\d\d)?(?![\d:])/g, (m) => +m[1] * 60 + +m[2]],
  [/\b(?:(half|quarter) (past|to) )(\w+)\b/gi, (m) => { const h = m[3].toLowerCase() in ONES ? ONES[m[3].toLowerCase()] : Number(m[3]); return h > 0 && h < 13 ? (h * 60 + (m[2].toLowerCase() === 'past' ? 1 : -1) * (m[1].toLowerCase() === 'half' ? 30 : 15) + 720) % 720 : NaN; }, true],
  [/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:o'clock|in the (?:morning|afternoon|evening)|at night)(?: in the (?:morning|afternoon|evening)| at night)?/gi, (m) => { const h = Number(m[1]) || ONES[m[1].toLowerCase()]; return ((h % 12) + (/afternoon|evening|night/i.test(m[0]) && h < 12 ? 12 : 0)) * 60; }, (m) => !/morning|afternoon|evening|night/i.test(m[0])],
  [/\b(?:noon|midday)\b/gi, () => 720], [/\bmidnight\b/gi, () => 0],
];

// --- names ------------------------------------------------------------------------------------------------------
// First names that may stand at the head of a sentence, where a capital says nothing.
const GIVEN = new Set('adam alan albert alex alexander alexandra alice amanda amelia amy ana andrea andrew angela anna anne anthony antonio arthur ben benjamin bernd bob brian carl carla carlos caroline catherine charles charlotte chris christian christina christine claire clara claudia dan daniel daniela dave david diana diego dora edward elena eli elias elisabeth elizabeth ella ellen emil emily emma eric erik eva felix fiona frank frederick gabriel george greta hannah hans harry heidi helen helena henry hugo ian ida igor ines ingrid irene isaac isabel isabella ivan jack jacob jake james jan jane janet jason jean jennifer jens jeremy jessica jill jim joan joe johan john jonas jonathan jorge jose joseph juan judith julia julian julie karen karl kate katharina katherine kevin klaus lara laura lea lena leo leon leonard lewis liam lily linda lisa louis louise lucas lucia lucy luis luke magda maja marco marcus margaret maria marie mario mark markus marta martha martin mary mateo matt matthew max maya mia michael michelle mike mila miriam nadia nathan nick nicola nicolas nina noah nora oliver olivia omar oscar otto pablo patricia patrick paul paula pedro peter petra philip pierre priya rachel rahul ralph raj rebecca richard rita robert roberto ron rosa rose ryan sam samuel sandra sara sarah scott sebastian simon sofia sophia sophie stefan stella stephen steve steven susan teresa theo thomas tim tina tobias tom tony ursula valentina vera victor victoria vincent walter wendy will william yara yusuf zoe'.split(' '));
const NO_NAME = new Set('mark will may rose max art bill grace hope frank sandy'.split(' ')); // words as well
const WHO_TITLE = /(?:^|[^\p{L}])(?:Mr|Mrs|Ms|Miss|Dr|Prof|Professor|Sir|Lady|Herrn?|Frau|Monsieur|Madame|Mme|Señora?|Sra?)\.? $/u;
const COMMON = /^(?:i|i'\w+|mr|mrs|ms|miss|dr|prof|professor|sir|ok|okay|re|fw|ps|asap|fyi|btw|hi|hello|dear|best|regards|english|internet|god|herrn?|frau|a|an|the|this|that|these|those|my|our|your|his|her|its|their|it|he|she|we|you|they|and|but|or|so|if|in|on|at|to|for|from|with|as|by|of|is|are|was|be|no|not|all|when|while|after|before|however|therefore|moreover|furthermore|also|then|there|here)$/i;

/** @returns everything in a text that is a fact: [{ kind, key, raw, from, to, … }] */
function found(text, { tongue = tongueOf(text), other = '' } = {}) {
  const t = even(text), out = [], taken = new Uint8Array(t.length + 1), all = spans(text, { tongue });
  const free = (a, b) => { for (let i = a; i < b; i++) if (taken[i]) return false; return true; };
  const add = (kind, key, from, to, more = {}) => { taken.fill(1, from, to); out.push({ kind, key, raw: text.slice(from, to), from, to, ...more }); };
  const comma = /^(?:de|fr|es|it|pt|nl|sv|da|pl|cs|ro|fi|tr)$/.test(tongue);
  for (const s of all) {
    const raw = text.slice(s.from, s.to);
    if (s.kind === 'quote') add('quote', bare(raw), s.from, s.to);
    else if (s.kind === 'link') add('link', raw.toLowerCase().replace(/^\(|[)/]$/g, ''), s.from, s.to);
    else if (s.kind === 'code') add('code', raw.replace(/^`+|`+$/g, '').trim(), s.from, s.to);
    else if (s.kind === 'citation') add('citation', cited(raw), s.from, s.to);
  }
  if (t.length === text.length) {
    for (const [rule, of] of DATES) for (const m of t.matchAll(rule)) {
      const d = of(m), ok = !(/^\p{L}/u.test(m[0]) && !d.y && /\bin $/i.test(t.slice(Math.max(0, m.index - 4), m.index))) && (d.a ? d.a <= 31 && d.b <= 31 && (d.a <= 12 || d.b <= 12) : d.m && d.d >= 1 && d.d <= 31); // “In May 20 tables were sold” has no date
      if (ok && free(m.index, m.index + m[0].length)) add('date', '', m.index, m.index + m[0].length, d);
    }
    for (const [rule, of, loose] of TIMES) for (const m of t.matchAll(rule)) {
      const at = of(m);
      if (Number.isFinite(at) && at < 1440 && free(m.index, m.index + m[0].length)) add('time', '', m.index, m.index + m[0].length, { at, loose: typeof loose === 'function' ? loose(m) : !!loose });
    }
    // "v4.12.3" and "10.4.2": each of its figures counts, and it is no amount.
    for (const m of t.matchAll(/(?<![\p{L}\p{N}_.])(?:v\d+(?:\.\d+)*|\d+(?:\.\d+){2,})(?:-[a-z]+(?:\.?\d+)?)?(?![\p{L}\p{N}_]|\.\d)/giu)) if (free(m.index, m.index + m[0].length) && !/^\d{1,3}(?:\.\d{3})+$/.test(m[0])) add('code', m[0].replace(/^v/i, ''), m.index, m.index + m[0].length);
    // 1.250,00 | 1 250 | 2.4 million | $5 | 20 %
    for (const m of t.matchAll(/(?<![\p{L}\p{N}_.,])(?:\d{1,3}(?:([.,' ])\d{3})(?:\1\d{3})*(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?![\d])/gu)) {
      const from = m.index, end = from + m[0].length;
      if (!free(from, end) || (/^[ \t]*$/.test(t.slice(t.lastIndexOf('\n', from - 1) + 1, from)) && /^[.)]\s/.test(t.slice(end, end + 2)))) continue;
      let value = figure(m[0], comma), to = end;
      const big = /^ ?(hundred|thousand|million(?:en|s)?|billions?|trillion|millones|milliarden|milliards?|mio|mrd|bn|[km](?![\p{L}²³]))(?![\p{L}])/iu.exec(t.slice(end));
      const symbol = BEFORE.exec(t.slice(Math.max(0, from - 5), from));
      if (big && !(/^ ?m$/i.test(big[0]) && !symbol) && !(/^ k$/i.test(big[0]))) (value *= BIG[big[1].toLowerCase()] || 1), (to += big[0].length);
      const rest = t.slice(to).replace(/^[ -]/, ''), nth = /^(?:st|nd|rd|th)(?![\p{L}])/iu.test(t.slice(end)), unit = symbol ? unitAt(symbol[1].replace(/^(?:US|A|C)\$/, '$')) || symbol[1] : unitAt(rest);
      add('number', '', symbol ? from - symbol[0].length : from, to, { value: +value.toPrecision(12), unit, nth, shown: unit && !symbol ? text.slice(from, to + (t[to] === ' ' || t[to] === '-' ? 1 : 0) + UNITS.find(([u]) => u === unit)[1].exec(rest)[0].length) : '' });
    }
    if (tongue === 'en' || !tongue) for (const m of t.matchAll(WRITTEN)) {
      const from = m.index, to = from + m[0].length, value = worth(m[0]), unit = unitAt(t.slice(to).replace(/^[ -]/, ''));
      if (!free(from, to) || (value <= 1 && !unit)) continue;
      add('number', '', from, to, { value, unit, written: true });
    }
    else for (const m of t.matchAll(/\p{L}+/gu)) if (Object.hasOwn(ELSEWHERE, m[0].toLowerCase()) && free(m.index, m.index + m[0].length)) add('number', '', m.index, m.index + m[0].length, { value: ELSEWHERE[m[0].toLowerCase()], unit: unitAt(t.slice(m.index + m[0].length + 1)), written: true });
  }
  // Names word by word: "Dr. Anna Weiss" may be "Anna Weiss" now.
  const word = (raw, from) => { const own = raw.replace(/['’]s$/, ''); if (own.length > 1 && !COMMON.test(even(own)) && !taken[from]) add('name', bare(own), from, from + own.length); };
  for (const s of all) if (s.kind === 'name') for (const m of text.slice(s.from, s.to).matchAll(/\p{L}[\p{L}\p{M}\p{N}'’-]*/gu)) if (/^\p{Lu}/u.test(m[0])) word(m[0], s.from + m.index);
  const known = new Set(out.filter((x) => x.kind === 'name').map((x) => x.key));
  for (const m of text.matchAll(/\p{Lu}[\p{L}\p{M}]+/gu)) {
    const low = m[0].toLowerCase(), line = text.slice(text.lastIndexOf('\n', m.index - 1) + 1).split('\n', 1)[0];
    if (taken[m.index] || /[\p{L}\p{N}'’]/u.test(text[m.index - 1] || '')) continue;
    if (known.has(bare(m[0])) || (GIVEN.has(low) && !NO_NAME.has(low)) || (other && !COMMON.test(m[0]) && !titled(line) && new RegExp(`(?<=[\\p{L}\\p{N},] )${m[0]}(?![\\p{L}])`, 'u').test(other) && tongue !== 'de') || WHO_TITLE.test(text.slice(Math.max(0, m.index - 12), m.index))) word(m[0], m.index);
  }
  return out;
}
/** Who, when and on which page, however it is put: "Miller (2019)" is "(Miller, 2019)". */
function cited(raw) {
  const t = even(raw);
  if (/^\[/.test(t) || !/\p{Lu}\p{L}/u.test(t) || /^\\|doi|10\./i.test(t)) return t.replace(/\s+/g, '').toLowerCase();
  return [...(t.match(/\p{Lu}[\p{L}'-]+/gu) || []).map(bare), ...(t.match(/\d+[a-z]?/g) || [])].sort().join(' ');
}

const sameDate = (a, b) => {
  if (a.a && b.a && a.raw.match(/[./]/)[0] === b.raw.match(/[./]/)[0]) return a.a === b.a && a.b === b.b && a.y === b.y; // which one is the month nobody can tell, so it stays as it is
  const pair = (x) => (x.a ? [x.a, x.b] : [x.m, x.d]).sort((p, q) => p - q).join('-');
  return pair(a) === pair(b) && (!a.y || !b.y || a.y === b.y);
};
const sameTime = (a, b) => a.at === b.at || ((a.loose || b.loose) && a.at % 720 === b.at % 720);
const near = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));

/** How sentences say no. */
const NOT = /\b(?:not|no|never|none|nothing|nobody|nowhere|neither|nor|without|cannot|hardly|barely|unable|\w+n't|(?:ca|wo|do|did|does|is|are|was|were|could|would|should|has|have|had)nt)\b|\b(?:nicht|kein\w*|nie|niemand|nichts|ohne|weder|ne|n'|pas|jamais|rien|sans|nunca|nadie|nada|sin|ni|non|mai|senza|não|sem|niet|geen|nooit|zonder)\b/giu;
/** Other ways to say it. They prove nothing by themselves, but where one of them has come, the "not" is no longer missed. */
const NOT_ELSE = /\b(?:forbid\w*|forbidden|prohibit\w*|ban(?:s|ned)?|impossible|illegal|invalid|incorrect|incomplete|insufficient|irregular|un(?!der|i|cle)\w{3,}|dis(?!t|c)\w{4,}|fail\w*|refus\w*|avoid\w*|lack\w*|absen\w*|missing|miss(?:es|ed)?|skip\w*|ignor\w*|declin\w*|den(?:y|ies|ied)|stop\w*|keep (?:\w+ )?(?:from|off|out|away)|free (?:of|from)|only|except\w*|until|till|unless|before|once|after|wait\w*|rather than|instead|few|little|rarely|seldom|scarcely|too|yet to|still open|open question|remains? to|whether|if|closed|empty|quiet|silent|against|worthless|\w+less|zero|end(?:s|ed)?|verboten|untersagt|un\w{4,}|interdit\w*|prohibid\w*|vietat\w*)\b/giu;
const SMALL = /^(?:a|an|the|of|to|in|on|at|is|are|was|were|be|been|and|or|but|that|this|it|its|do|does|did|has|have|had|will|would|can|could|should|i|we|you|he|she|they|them|us|me|my|our|your|his|her|their|for|with|as|by|from|so|if|then|than|very|really|just|also|not|no|never|there|please|nobody|somebody|anybody|everybody|nothing|something|anything|everything|none|some|any|t|s|re|ve|ll|d|m)$/;
/** "You must not bring more than 2" sets a limit, and `bounds` looks after that. */
const LIMITS = new RegExp(`\\b(?:not|never|cannot|no|\\w+n't)\\b(?=[^.;,!?]{0,40}\\b(?:more|less|fewer) than (?:\\d|${WORDS}))`, 'gi');
const nots = (s) => (even(s).replace(LIMITS, ' ').replace(/\b(?:(?:do not|don't|never) forget|not only|no doubt|no (?:more|less|fewer|longer|later|earlier|sooner) than|why not|whether or not|no matter|if not)\b/gi, ' ').match(NOT) || []).length;
const stem = (w) => w.replace(/(?:ing|ed|es|s|ly)$/, '').slice(0, 7);
const core = (s) => new Set((even(s).toLowerCase().replace(/\b\w+n't\b/g, (w) => w.replace("n't", '')).match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !SMALL.test(w)).map(stem));
function alike(a, b) {
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / Math.max(1, a.size + b.size - both);
}
const CLAUSE = /[,;:()–—]|\b(?:and|but|or|while|whereas|although|though|because|since|so that|which|who|where|und|aber|oder|weil|et|mais|ou|parce que|y|pero|porque)\b/iu;
const elses = (s) => new Set((even(s).toLowerCase().match(NOT_ELSE) || []));
/** What says the same in the same words but for the "not". Looked at clause by clause, as the other half of "she came, but he did not" may stand by itself now. */
function turned(was, is) {
  const piece = (from, s, whole) => ({ from, s, whole, no: nots(s), other: elses(s), core: core(s) });
  const cut = (t) => sentences(t).map(([a, b]) => {
    const s = t.slice(a, b), whole = piece(a, s), parts = [];
    for (let at = 0; at < s.length;) {
      const m = CLAUSE.exec(s.slice(at)), to = m ? at + m.index : s.length;
      parts.push(piece(a + at, s.slice(at, to), whole));
      at = m ? to + m[0].length : s.length;
    }
    return { whole, parts };
  });
  const old = cut(was), now = cut(is), out = [], seen = new Set();
  /** Whether `b` has the words of `a`. */
  const meets = (a, b) => { let both = 0; for (const w of a.core) if (b.core.has(w)) both++; return both / Math.max(1, a.core.size + b.core.size - both) >= 0.6 || (both >= 2 && both / a.core.size >= 0.85); };
  const check = (from, to, tell) => {
    for (const { whole, parts } of from) for (const c of parts) {
      if (!c.no || whole.core.size < 2) continue;
      const a = c.core.size >= 2 ? c : whole, near = to.flatMap((n) => (a === c ? [...n.parts, n.whole] : [n.whole])).filter((n) => n.core.size >= 2 && meets(a, n));
      if (!near.length || near.some((n) => { const all = n.whole || n; return n.no || all.no || [...all.other].some((w) => !(a.whole || a).other.has(w)); })) continue;
      tell(a, near.sort((x, y) => alike(a.core, y.core) - alike(a.core, x.core))[0]);
    }
  };
  const put = (o, n) => { const k = (o.whole || o).from; if (!seen.has(k)) (seen.add(k), out.push({ kind: 'not', was: (o.whole || o).s, is: (n.whole || n).s, at: (n.whole || n).from, in: k })); };
  check(old, now, put);
  check(now, old, (n, o) => put(o, n));
  return out;
}

// --- who, how many at least, and what for ------------------------------------------------------------
const SAID = '(?:said|says|asked|asks|added|adds|told (?:us|me|them|reporters)|explained|explains|replied|answered|wrote|writes|warned|warns|stated|states|noted|remarked|insisted|claimed|argued|admitted|called|shouted|recalled|concluded)';
const WHO = "((?:(?:Mr|Mrs|Ms|Dr|Prof)\\.? )?\\p{Lu}[\\p{L}'’-]+(?: \\p{Lu}[\\p{L}'’-]+)*)";
const SPEAKS = [new RegExp(`^[,.]? ?(?:(?:as|so) )?${SAID} ${WHO}`, 'u'), new RegExp(`^[,.]? ?${WHO}(?:, [^,.]{2,50},)? ${SAID}\\b`, 'u')], BEFORE_IT = new RegExp(`${WHO}(?:, [^,.]{2,50},)? ${SAID}(?: that)?(?: [\\p{L} ]{2,30})?[:,]? ?$`, 'u');
/** Who is quoted with what. */
function speakers(text) {
  const t = even(text), out = new Map();
  if (t.length !== text.length) return out;
  for (const s of spans(text)) if (s.kind === 'quote') {
    const after = t.slice(s.to, s.to + 120), before = t.slice(Math.max(0, s.from - 120), s.from), m = SPEAKS.map((r) => r.exec(after)).find(Boolean) || BEFORE_IT.exec(before.split(/[.!?] (?=\p{Lu})/u).at(-1));
    if (m) out.set(bare(t.slice(s.from, s.to)), { who: m[1], from: s.from });
  }
  return out;
}
const EACH_OTHER = /\b(?:from|receiv\w*|got|gets|that|which|whom?|met|meets?|marr\w+|and|or|with|agree\w*|argu\w*|beside|near|like)\b/i, PASSIVE = /\b(?:was|were|is|are|been|being|got|be)\b.*\bby\b/i;
/** "Marta lent Devon 90 euros" is not "Devon lent Marta 90 euros", though each name and the sum are still there. */
function roles(old, now, was, is) {
  const out = [], people = (all, text) => {
    const list = [];
    for (const x of all.filter((f) => f.kind === 'name').sort((a, b) => a.from - b.from)) {
      const last = list.at(-1);
      if (last && /^[. ]{1,2}$/.test(text.slice(last.to, x.from))) (last.keys.push(x.key), (last.to = x.to));
      else list.push({ keys: [x.key], from: x.from, to: x.to });
    }
    // At the head of a sentence nobody can tell a name by its capital. Here it only counts when it changed places with one.
    for (const [from, to] of sentences(text)) {
      const m = /^[\s"'“‘(]*(\p{Lu}\p{L}{2,})(?= \p{Ll})/u.exec(text.slice(from, to)), at = m ? from + m[0].length - m[1].length : 0;
      if (m && !COMMON.test(m[1]) && !list.some((p) => p.from <= at && p.to > at)) list.push({ keys: [bare(m[1])], from: at, to: at + m[1].length });
    }
    list.sort((a, b) => a.from - b.from);
    return list.map((p) => ({ ...p, name: text.slice(p.from, p.to) }));
  };
  const a = people(old, was), b = people(now, is), same = (p, q) => p.keys.some((k) => q.keys.includes(k));
  const between = (p, q, text) => { const s = text.slice(p.to, q.from); return s.length < 60 && !/[.!?;,]/.test(s) && !EACH_OTHER.test(s) ? s : ''; };
  for (let i = 0; i + 1 < a.length; i++) {
    const [p, q] = [a[i], a[i + 1]], did = between(p, q, was), words = core(did);
    if (!words.size || same(p, q)) continue;
    for (let j = 0; j + 1 < b.length; j++) {
      const [x, y] = [b[j], b[j + 1]], does = between(x, y, is), round = same(p, y) && same(q, x), straight = same(p, x) && same(q, y);
      if ((!round && !straight) || ![...core(does)].some((w) => words.has(w))) continue;
      if (round === (PASSIVE.test(did) === PASSIVE.test(does))) out.push({ kind: 'name', was: `${p.name}${did}${q.name}`, is: `${x.name}${does}${y.name}`, at: x.from, in: p.from });
    }
  }
  const first = speakers(was), then = speakers(is);
  for (const [key, o] of first) {
    const n = then.get(key), parts = (w) => w.split(/[ .]+/).map(bare).filter((w2) => w2.length > 2 && !/^(?:mrs?|dr|prof)$/.test(w2));
    if (n && !parts(n.who).some((w) => parts(o.who).includes(w)) && parts(n.who).every((w) => bare(was).includes(w))) out.push({ kind: 'name', was: o.who, is: n.who, at: is.indexOf(n.who, Math.max(0, n.from - 130)), in: was.indexOf(o.who, Math.max(0, o.from - 130)) });
  }
  return out.slice(0, 4);
}
const LEAST = { before: /\b(?:at least|no (?:fewer|less) than|not (?:fewer|less) than|(?:a |the )?minimum (?:of|is)|(?<!\bno |\bnot )more than|mindestens|wenigstens|au moins|al menos|por lo menos|almeno|pelo menos) $|[>≥]=? ?$/i, after: /^(?: [\p{L}-]+){0,2}? (?:or more|or over|and up|at least|minimum|oder mehr|ou plus|o más|ou mais|o più|en meer)(?!\p{L})/iu };
const MOST = { before: /\b(?:at most|up to|no more than|not more than|no longer than|(?:a |the )?maximum (?:of|is)|(?<!\bno |\bnot )(?:less|fewer) than|höchstens|maximal|bis zu|au plus|jusqu'à|como máximo|hasta|al massimo|no máximo|até) $|[<≤]=? ?$/i, after: /^(?: [\p{L}-]+){0,2}? (?:or less|or fewer|or under|at most|maximum|oder weniger|ou moins|o menos|ou menos|o meno)(?!\p{L})/iu };
const SOME_BOUND = /\b(?:min(?:imum)?|max(?:imum)?|least|most|more|less|fewer|under|over|above|below|up to|within|limit\w*|cap(?:ped|acity)?|exceed\w*|beyond|upwards?|ceiling|reach\w*|as (?:much|many)|room for|space for|seats?|fits?|holds?|allow\w*|may|top|mindest\w*|höchst\w*|maximal|bis|moins|plus|menos|más|massimo|almeno|hasta|até)\b/i;
/** "At least 5" is not "5", and not "at most 5" either. */
function bounds(old, now, was, is) {
  const turn = /\b(?:not|never|cannot|no|\w+n't)\b[^.;,!?]{0,40}\b(?:more|(less|fewer)) than $/i;
  const of = (x, text) => { const t = turn.exec(even(text.slice(Math.max(0, x.from - 60), x.from))); if (t) return t[1] ? 1 : -1; const b = even(text.slice(Math.max(0, x.from - 24), x.from)), a = even(text.slice(x.to, x.to + 40)); return LEAST.before.test(b) || LEAST.after.test(a) ? 1 : MOST.before.test(b) || MOST.after.test(a) ? -1 : 0; }, out = [];
  for (const x of old) {
    const way = x.kind === 'number' && !x.nth ? of(x, was) : 0;
    if (!way) continue;
    const ones = now.filter((n) => n.kind === 'number' && near(n.value, x.value)), ways = ones.map((n) => of(n, is));
    if (!ones.length || ways.includes(way)) continue;
    // "You only pay for more than 5" says "up to 5" from the other side. The very same words with and without a "not" do not.
    const than = (t, n) => /\b(?:more|less|fewer) than $/i.exec(t.slice(Math.max(0, n.from - 12), n.from))?.[0].toLowerCase(), turnedRound = (n) => than(is, n) && than(is, n) !== than(was, x);
    const bad = ones.find((n, i) => ways[i] === -way && !turnedRound(n)) || (ones.every((n) => !SOME_BOUND.test(even(is.slice(Math.max(0, n.from - 50), n.from)).split(/[.;,!?\n]|\b(?:and|but)\b/i).at(-1)) && !SOME_BOUND.test(even(is.slice(n.to, n.to + 50)).split(/[.;,!?\n]|\b(?:and|but)\b/i)[0])) && ones[0]);
    if (!bad) continue;
    const lead = (way > 0 ? LEAST : MOST).before.exec(even(was.slice(Math.max(0, x.from - 24), x.from)))?.[0] || '', tail = lead ? '' : (way > 0 ? LEAST : MOST).after.exec(even(was.slice(x.to, x.to + 40)))?.[0] || '', head = (way > 0 ? MOST : LEAST).before.exec(even(is.slice(Math.max(0, bad.from - 24), bad.from)))?.[0] || '';
    out.push({ kind: 'number', was: `${lead}${was.slice(x.from, x.to)}${tail}`, is: `${head}${is.slice(bad.from, bad.to)}`, at: bad.from - head.length, in: x.from });
  }
  return out;
}
/** "Third in the second race" is not "second in the third race". */
function ranks(was, is) {
  const list = (t) => [...t.matchAll(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|(\d{1,2})(?:st|nd|rd|th))\b(?: ([\p{L}-]+))?/giu)].filter((m) => !/\b(?:one|a|two|per|every)[ -]$/i.test(t.slice(0, m.index))).map((m) => ({ n: m[2] ? +m[2] : NTHS.indexOf(m[1].toLowerCase()), of: m[3] && !SMALL.test(m[3].toLowerCase()) ? stem(m[3].toLowerCase()) : '', raw: m[0], at: m.index }));
  const a = list(was), b = list(is), out = [];
  for (const x of a) {
    if (b.some((n) => n.n === x.n && (!x.of || !n.of || n.of === x.of))) { if (!x.of || !b.some((n) => n.of === x.of) || b.some((n) => n.n === x.n && n.of === x.of)) continue; }
    const n = (x.of && b.find((y) => y.of === x.of && !a.some((z) => z.n === y.n && z.of === y.of))) || (x.n > 2 && !b.some((y) => y.n === x.n) && !new RegExp(`\\b(?:${x.n}|${ONES_OF[x.n]})\\b`, 'i').test(is) && b.find((y) => y.n > 1 && !a.some((z) => z.n === y.n)));
    if (n) out.push({ kind: 'number', was: x.raw, is: n.raw, at: n.at, in: x.at });
  }
  return out;
}
const ONES_OF = Object.keys(ONES);
const SHARES = [[/\bhal(?:f|ves)\b(?! (?:past|an? hour|hour))/i, 1 / 2], [/\b(?:a|one) third\b/i, 1 / 3], [/\btwo[- ]thirds\b/i, 2 / 3], [/\b(?:a|one) quarter\b(?! (?:past|to|of an hour))/i, 1 / 4], [/\bthree[- ]quarters\b/i, 3 / 4], [/\b(?:a|one) fifth\b/i, 1 / 5]];
const TIMES_MORE = [[/\b(?:doubl\w+|twofold|two times|twice)\b/i, 2], [/\b(?:tripl\w+|trebl\w+|threefold|three times|thrice)\b/i, 3], [/\b(?:quadrupl\w+|fourfold|four times)\b/i, 4], [/\b(?:fivefold|five times)\b/i, 5], [/\b(?:tenfold|ten times)\b/i, 10]];
/** "Half of them" is not "a third of them", "doubled" not "tripled", and "from Tuesday to Thursday" not the other way round. */
function shares(was, is) {
  const out = [], put = (a, b) => out.push({ kind: 'number', was: a[0], is: b[0], at: b.index, in: a.index });
  for (const list of [SHARES, TIMES_MORE]) {
    const a = list.filter(([r]) => r.test(was)), b = list.filter(([r]) => r.test(is)), gone = a.filter((x) => !b.includes(x)), fresh = b.filter((x) => !a.includes(x));
    if (gone.length && fresh.length) put(gone[0][0].exec(was), fresh[0][0].exec(is));
  }
  const ways = (t) => [...t.matchAll(/\bfrom (?:the )?([\p{L}\p{N}:.,%$€£]*[\p{L}\p{N}%])(?: \p{Ll}+)? to (?:the )?([\p{L}\p{N}:.,%$€£]*[\p{L}\p{N}%])/giu)], key = (m, a, b) => `${bare(m[a])} ${bare(m[b])}`, before = ways(was), after = ways(is);
  for (const m of before) { const n = after.find((x) => key(x, 2, 1) === key(m, 1, 2)); if (n && m[1] !== m[2] && !after.some((x) => key(x, 1, 2) === key(m, 1, 2))) put(m, n); }
  return out;
}
const WHY = /\b(?:because(?: of)?|due to|owing to|thanks to|on account of|as a result of|wegen|weil|aufgrund|parce que|à cause de|debido a|a causa de)\b/iu, ANY_WHY = /\b(?:because|due|owing|thanks|account|result\w*|so|as|since|for|therefore|why|reason\w*|cause\w*|lead\w*|led|after|when|with|wegen|weil|da|denn|aufgrund|daher|car|puisque|porque|ya que|debido)\b|[:;–—]/iu;
/** A reason that nobody gave: "closed on Sunday" became "closed on Sunday because of a broken pump". */
function reasons(was, is) {
  const m = WHY.exec(is);
  if (!m || ANY_WHY.test(was)) return [];
  const rest = is.slice(m.index).split(/[.!?;\n]|, /)[0], words = core(rest.slice(m[0].length)), had = core(was);
  return words.size && ![...words].some((w) => had.has(w)) ? [{ kind: 'reason', was: '', is: rest.trim(), at: m.index, in: null }] : [];
}

/** What one says to be kind, and not to tell anything. */
const KIND = /\b(?:thank\w*|sorry|apolog\w*|hope|glad|happy|pleased?|delight to|look(?:ing)? forward|wait to|feel free|let (?:us|me)|welcome|good news|enjoy|cheers|danke|freu\w*|bitte|merci|gracias|por favor)\b/iu;
/** A sentence that came out of nowhere: hardly a word of it is in the old text, and all of that is told by the others already. */
function extra(was, is) {
  const a = sentences(was).map(([p, q]) => core(was.slice(p, q))), b = sentences(is).map(([p, q]) => ({ from: p, s: is.slice(p, q), core: core(is.slice(p, q)) }));
  if (b.length <= a.length || !a.length) return [];
  const short = (w) => w.slice(0, 5), old = new Set([...a].flatMap((c) => [...c].map(short))), out = [];
  for (const n of b) {
    const words = [...n.core], known = words.filter((w) => old.has(short(w))).length;
    if (words.length < 3 || known > words.length / 4 || KIND.test(n.s) || /\?\s*$/.test(n.s)) continue;
    const told = new Set(b.filter((x) => x !== n).flatMap((x) => [...x.core].map(short))), open = [...old].filter((w) => !told.has(w)).length;
    if (open < words.length / 2) out.push({ kind: 'added', was: '', is: n.s.trim(), at: n.from, in: null });
  }
  return out.slice(0, 3);
}

/**
 * "Built in 1904 and sold in 1931" with the years the other way round: both are still there, each beside the words of the other.
 * Only told for two facts of one kind that stand in the text just once, and only when it is plain on both sides.
 */
function crossed(old, now, was, is) {
  const beside = (x, text) => {
    const left = text.slice(Math.max(0, x.from - 60), x.from).split(/[.;:,!?\n]|\b(?:and|but|or|while|und|aber|et|y|e)\b/i).at(-1), right = text.slice(x.to, x.to + 60).split(/[.;:,!?\n]|\b(?:and|but|or|while|und|aber|et|y|e)\b/i)[0];
    return new Set([...[...core(left)].slice(-3), ...[...core(right)].slice(0, 3)].filter((w) => !unitAt(w) && !/^(?:percent|cent)/.test(w))); // "percent" stands beside both
  };
  const key = (x) => `${x.kind} ${x.key} ${x.value ?? ''} ${x.unit ?? ''} ${x.at ?? ''} ${x.m ?? x.a ?? ''} ${x.d ?? x.b ?? ''} ${x.y ?? ''}`;
  const once = (list) => list.filter((x) => /^(?:number|date|time|name)$/.test(x.kind) && list.filter((n) => key(n) === key(x)).length === 1);
  const a = once(old).slice(0, 60), b = new Map(once(now).map((x) => [key(x), x])), meets = (p, q) => [...p].some((w) => q.has(w)), out = [];
  const all = a.filter((x) => b.has(key(x))).map((x) => ({ x, n: b.get(key(x)), before: beside(x, was), after: beside(b.get(key(x)), is) }));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [p, q] = [all[i], all[j]];
    if (p.x.kind !== q.x.kind || (p.x.unit || '') !== (q.x.unit || '') || Math.abs(p.x.from - q.x.from) > 200) continue;
    if (meets(p.before, q.after) && meets(q.before, p.after) && !meets(p.before, p.after) && !meets(q.before, q.after)) out.push({ kind: p.x.kind, was: p.x.raw, is: q.x.raw, at: q.n.from, in: p.x.from }, { kind: q.x.kind, was: q.x.raw, is: p.x.raw, at: p.n.from, in: q.x.from });
  }
  return out.slice(0, 4);
}

/** A few words are too few to tell a language by, but in German each noun would pass for a name. */
const GERMAN = /[äöüß]|\b(?:kein\w*|das|ist|und|nicht|ich|wir|sind|bitte|der|eine?)\b/i;
/**
 * What is not the same any more.
 * @param o less: what is left out is fine, what was changed or added never is
 * @returns [{ kind, was, is, at, in }]: `was` is empty for what was added, `is` for what is gone; `at` is its place in the new text, `in` in the old, null without one
 */
function facts(was, is, { less = false } = {}) {
  was = String(was || ''), is = String(is || '');
  const short = tongueOf(was) || tongueOf(is) ? '' : GERMAN.test(was) && GERMAN.test(is) ? 'de' : '', from = tongueOf(was) || short, to = tongueOf(is) || short, same = !from || !to || from === to;
  const old = found(was, { tongue: from, other: is }), now = found(is, { tongue: to || from, other: was });
  const flatOld = bare(was), flatNow = bare(is), plainOld = even(was).toLowerCase(), plainNow = even(is).toLowerCase(), lost = [], added = [];
  const sets = new Map();
  const wordsOf = (t) => { if (!sets.has(t)) sets.set(t, new Set((t.match(/[\p{L}\p{M}\p{N}]+/gu) || []).map(bare))); return sets.get(t); };
  const clock = (x, list) => list.some((n) => (n.kind === 'time' && sameTime(x, n)) || (n.kind === 'number' && !n.unit && x.at % 60 === 0 && (n.value === x.at / 60 || n.value === (x.at / 60 + 11) % 12 + 1)));
  const is1 = (x, list, flat, plain) => {
    if (x.kind === 'quote') return !same || !x.key || flat.includes(x.key);
    if (x.kind === 'link') return plain.includes(x.key);
    if (x.kind === 'code') return (plain === plainOld ? even(was) : even(is)).includes(even(x.key)) || plain.includes(even(x.key).toLowerCase());
    if (x.kind === 'citation') return list.some((n) => n.kind === 'citation' && n.key === x.key) || plain.replace(/\s+/g, '').includes(even(x.raw).toLowerCase().replace(/\s+/g, '')) || (/ /.test(x.key) && x.key.split(' ').every((w) => flat.includes(w)));
    if (x.kind === 'date') return list.some((n) => n.kind === 'date' && sameDate(x, n) && (!x.y || n.y || (plain.includes(String(x.y))))) ;
    if (x.kind === 'time') return clock(x, list);
    if (x.kind === 'number') {
      const fit = list.filter((n) => n.kind === 'number' && near(n.value, x.value));
      if (x.unit === 'year' && /^[ -](?:years?[ -])?old\b/i.test((list === old ? is : was).slice(x.to)) && fit.some((n) => !n.unit)) return true; // "under 18" is an age as well
      if (fit.some((n) => !x.unit || !n.unit || n.unit === x.unit || !same)) return !(x.unit && same && !fit.some((n) => n.unit === x.unit)) || !UNIT_TELLS.test(x.unit) || fit.some((n) => n.written && !n.unit && x.written);
      if (fit.length) return false;
      if (x.unit === 'day' && x.value % 7 === 0 && list.some((n) => n.unit === 'week' && n.value === x.value / 7)) return true;
      if (x.unit === 'day' && x.value === 7 && /\b(?:a|one|the|this|another) (?:\w+ )?week\b/i.test(plain)) return true;
      if (x.unit === 'week' && list.some((n) => n.unit === 'day' && n.value === x.value * 7)) return true;
      if (x.unit === 'min' && list.some((n) => n.unit === 'h' && near(n.value * 60, x.value))) return true;
      if (x.unit === 'h' && list.some((n) => n.unit === 'min' && near(n.value, x.value * 60))) return true;
      const said = plain === plainOld ? was : is;
      if (/^(?:min|h)$/.test(x.unit)) {
        const whole = lasting(said === is ? was : is).find((l) => l.from <= x.from && l.to >= x.to), min = whole ? whole.min : x.value * (x.unit === 'h' ? 60 : 1);
        if (lasting(said).some((l) => near(l.min, min)) || list.some((n) => near(n.value * ({ min: 1, h: 60 }[n.unit] || 0), min))) return true;
      }
      if (x.value === 2 && LIKE_TWO.test(said)) return true;
      if (x.value === 50 && x.unit === '%' && HALF.test(said)) return true;
      if (x.nth && new RegExp(`\\b${NTHS[x.value] || x.raw}\\b`, 'i').test(said)) return true;
      if (x.value === 12 && /\bdozen\b/i.test(said)) return true;
      if (x.value <= 20 && new RegExp(`\\b${ONES_OF[x.value]}s\\b`, 'i').test(said)) return true; // "under-fives"
      return list.some((n) => (n.kind === 'time' && (n.at / 60 === x.value || (n.at / 60) % 12 === x.value)) || (n.kind === 'date' && (n.y === x.value || n.d === x.value))) || (x.value >= 1000 && !x.unit && new RegExp(`(?<!\\d)${x.value}(?!\\d)`).test(said));
    }
    return (x.key.length > 3 ? flat.includes(x.key) : wordsOf(plain === plainOld ? was : is).has(x.key)) || wordsOf(plain === plainOld ? was : is).has(x.key.replace(/s$/, '')) || (!same && !/^[A-Z\d]{2,}$/.test(x.raw)); // names may be others in another language
  };
  const seen = new Set(), once = (x) => { const k = `${x.kind} ${x.key} ${x.value ?? ''} ${x.unit ?? ''} ${x.at ?? ''} ${x.m ?? x.a ?? ''} ${x.d ?? x.b ?? ''} ${x.y ?? ''}`; return seen.has(k) ? false : seen.add(k); };
  for (const x of old) if (once(x) && !is1(x, now, flatNow, plainNow)) lost.push(x);
  seen.clear();
  for (const x of now) if (once(x) && !is1(x, old, flatOld, plainOld)) {
    if (x.kind === 'number' && x.written && !x.unit && x.value <= 3) continue; // "the two of them"
    if (x.kind === 'quote' && x.key.length < 3) continue;
    if (x.kind === 'number' && !same && x.written) continue;
    added.push(x);
  }
  // One gone and one new of the same kind: it was changed.
  const kin = (a, b) => a.kind === b.kind || (/^(?:number|date|time)$/.test(a.kind) && /^(?:number|date|time)$/.test(b.kind)), show = (x) => (x ? x.shown || x.raw : ''), out = [];
  for (const x of lost) {
    const i = added.findIndex((n) => kin(x, n) && (x.kind !== 'name' || close(x.key, n.key)) && (x.kind !== 'number' || n.kind !== 'number' || near(x.value, n.value))), j = i >= 0 ? i : x.kind === 'name' ? -1 : added.findIndex((n) => kin(x, n)), n = j >= 0 ? added.splice(j, 1)[0] : null;
    if (n || !less) out.push({ kind: x.kind, was: show(x), is: show(n), at: n ? n.from : null, in: x.from });
  }
  for (const n of added) out.push({ kind: n.kind, was: '', is: show(n), at: n.from, in: null });
  if (same) out.push(...crossed(old, now, was, is), ...bounds(old, now, was, is), ...ranks(was, is), ...shares(was, is), ...roles(old, now, was, is), ...reasons(was, is), ...extra(was, is), ...turned(was, is));
  return out;
}
const UNIT_TELLS = /^(?:%|‰|\$|€|£|CHF|lb|km\/h|mph|km|cm|mm|m²|m|mi|ft|in|kg|g|mg|t|oz|l|ml|°C|°F|GB|MB|TB|kWh|kW|W|s|min|h|day|week|month|year)$/;
/** One is the other with a letter or two changed. */
function close(a, b) {
  if (Math.abs(a.length - b.length) > 2) return false;
  let same = 0;
  while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - same && a.at(-1 - end) === b.at(-1 - end)) end++;
  return same + end >= Math.max(a.length, b.length) - 2 && same + end > 1;
}

module.exports = { facts, found, bare, even, core, alike, LINK, MONTHS };
