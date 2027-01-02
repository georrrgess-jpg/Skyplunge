'use strict';
// Whether what was made says what is true and what was asked for, counted on the PC and the same for a poster, a paper, a deck and
// a film: a weekday that does not go with its date, shares of a whole that come to more than it, a name that is spelt another
// way than they spelt it, and a drawing of what they did not want.
//
//   withFigures(text)  the same with every number that was spoken in words behind it in figures: "thirty-five", "twelve fifty"
//   numbers(text)      all numbers that it gives, in figures or in words
//   follows(n, text)   whether a price follows from what was given: ten percent off, three lessons in one sum
//   weekdays(text, { now }), shares(text)   also asked before anything is begun, see ../parts/craft.js
//   measure({ kind, request, made, source }) => findings as in ./index.js
const { late } = require('../late');
const sums = late(() => require('../goals/sums'));
const rules = late(() => require('../proof/rules'));

// --- numbers that were spoken ------------------------------------------------------------------------------------------
const ONE = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen', TENS = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety', BIG = 'hundred|thousand|grand|million';
const WORD = `(?:${ONE}|${TENS}|${BIG}|zero)`, COIN = '(?:euros?|dollars?|bucks|pounds?|quid|francs?)';
const RUN = new RegExp(`\\b${WORD}(?:(?:[ -]+and[ -]+|[ -]+)${WORD})*\\b(?: and a half\\b)?`, 'gi');
const FIRST = 'first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|thirtieth'.split('|'), NTH = new Map(FIRST.map((w, i) => [w, i < 20 ? i + 1 : 30]));
const ORDINAL = new RegExp(`\\b(?:(twenty|thirty)[ -])?(${FIRST.join('|')})\\b`, 'gi');
const cents = (n) => Math.round(n * 100) / 100;

/** All that a run of number words can mean: "twelve fifty" is a price of 12.50, and may be a twelve and a fifty. */
function meanings(run) {
  const whole = sums.number(run), out = whole === null ? [] : [whole], words = run.toLowerCase().split(/[ -]+/);
  if (whole !== null) return out;
  for (let i = 1; i < words.length; i++) {
    const a = sums.number(words.slice(0, i).join(' ').replace(/ and$/, '')), b = sums.number(words.slice(i).join(' ').replace(/^and /, ''));
    if (a !== null) out.push(a);
    if (b !== null) out.push(b);
    if (a !== null && b !== null && b >= 10 && b < 100) out.push(cents(a + b / 100), ...(a < 100 ? [a * 100 + b] : []));
  }
  return out;
}
function spoken(text) {
  const t = String(text).replace(/[’‘]/g, "'"), out = [];
  for (const [run] of t.matchAll(RUN)) out.push(...meanings(run));
  // "twelve euros fifty", "twelve point five"
  for (const m of t.matchAll(new RegExp(`\\b(${WORD}(?:[ -]${WORD})*) ${COIN}(?: and)? (${WORD}(?:[ -]${WORD})*)\\b(?! (?:per|percent|%))`, 'gi'))) { const a = sums.number(m[1]), b = sums.number(m[2]); if (a !== null && b !== null && b < 100) out.push(cents(a + b / 100)); }
  for (const m of t.matchAll(new RegExp(`\\b(${WORD}(?:[ -]${WORD})*) point (${WORD})(?: (${WORD}))?\\b`, 'gi'))) { const [a, b, c] = m.slice(1).map((w) => (w ? sums.number(w) : null)); if (a !== null && b !== null) out.push(Number(`${a}.${b}${c ?? ''}`)); }
  return [...new Set(out)].filter(Number.isFinite);
}
/** Figures as they stand on paper in many countries. */
function written(text) {
  return [...String(text).replace(/(\d)[ ,](?=\d{3}\b)/g, '$1').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.'))).filter(Number.isFinite);
}
const numbers = (text) => [...new Set([...written(text), ...spoken(text)])];
const inFigures = (n) => { const s = String(n), [w, p = ''] = s.split('.'), t = w.replace(/\B(?=(\d{3})+$)/g, ','); return [s, ...(t !== w ? [t, t.replace(/,/g, '.')] : []), ...(p ? [`${w}.${p.padEnd(2, '0')}`, `${w},${p.padEnd(2, '0')}`] : [])]; };
function withFigures(text) {
  const all = spoken(text).flatMap(inFigures);
  return all.length ? `${text}\n${all.join(' ; ')}` : String(text);
}

/** "ten percent off" of 48 is 43.20, and off sixteen hours it is a line of 76.80: that was not invented, it was worked out. */
function follows(price, text) {
  const t = withFigures(text), n = Math.abs(price), is = (x) => Math.abs(cents(x) - n) < 0.006;
  const less = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s?(?:%|per ?cent\b)/gi)].map((m) => Number(m[1].replace(',', '.')));
  for (const m of t.matchAll(new RegExp(`\\b(${WORD}(?:[ -]${WORD})*) per ?cent\\b`, 'gi'))) { const x = sums.number(m[1]); if (x !== null) less.push(x); }
  if (/\bhalf (?:price|off|of)\b/i.test(t)) less.push(50);
  // The ten of "ten percent" is no price and no number of pieces.
  const share = [...new Set(less)].filter((p) => p > 0 && p < 100), all = numbers(text).filter((x) => x > 0 && !share.includes(x)).slice(0, 40);
  for (const a of all) {
    if (is(a) || share.some((p) => is(a * (1 - p / 100)) || is(a * (1 + p / 100)) || is((a * p) / 100) || is(a / (1 + p / 100)))) return true;
    for (const b of all) if (b !== a && Number.isInteger(b) && b > 1 && (is(a * b) || (a > b && is(a / b)) || share.some((p) => is((a * b * p) / 100) || is(a * b * (1 - p / 100)) || is(a * b * (1 + p / 100))))) return true;
  }
  return false;
}

// --- dates ------------------------------------------------------------------------------------------------------------
const spelt = (text) => String(text).replace(ORDINAL, (_, tens, one) => `${(tens ? { twenty: 20, thirty: 30 }[tens.toLowerCase()] : 0) + NTH.get(one.toLowerCase())}`);
/** @returns [{ said: 'Friday', right: 'Saturday', date: { y, m, d, lang } }] the weekdays that do not go with their dates */
function weekdays(text, { now = new Date() } = {}) {
  const t = spelt(text);
  try { return rules.dates(t, { now }).map((x) => ({ said: t.slice(x.from, x.to), right: x.fix[0], off: x.off, date: x.date })); } catch { return []; }
}
const weekday = ({ y, m, d }) => new Date(Date.UTC(y, m, d)).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
const dateOf = ({ y, m, d }) => new Date(Date.UTC(y, m, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const ORDINALS = [...FIRST.slice(0, 20), ...FIRST.slice(0, 9).map((w) => `twenty[ -]${w}`), 'thirtieth', 'thirty[ -]first'];
/** How a day of the month is said, for a pattern. */
const ordinal = (n) => ORDINALS[n - 1] || `${n}`;

// --- shares of a whole ------------------------------------------------------------------------------------------------
const WHOLE = /\b(?:pie|pies|do(?:ugh)?nut|ring chart|(?:shares?|parts?|slices?) of (?:the|a|all)|split (?:up )?(?:into|between|among)|broken down|breaks? down|made up of|divided)\b/i;
/** What the shares come to, when they are parts of one whole and that is too much. 0 when all is well. */
function shares(text, { whole = WHOLE.test(text) } = {}) {
  if (!whole) return 0;
  const t = String(text), said = [...t.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d+)?)\s?(?:%|per ?cent\b)/gi)].map((m) => Number(m[1].replace(',', '.')));
  if (!said.length) for (const m of t.matchAll(new RegExp(`\\b(${WORD}(?:[ -]${WORD})*) per ?cent\\b`, 'gi'))) { const n = sums.number(m[1]); if (n !== null) said.push(n); }
  // "45 percent tea, 40 coffee, 30 water": said once, and meant for all that are told off after it.
  if (said.length && said.length < 3) for (const p of t.slice(t.search(/%|per ?cent\b/i)).split(/[,;]|\band\b/i).slice(1)) {
    const m = new RegExp(`^\\s*(?:about |only |just )?(\\d{1,2}|${WORD}(?:[ -]${WORD})*) (?:for |said |went (?:to|for) )?(?!(?:%|per ?cent|euros?|dollars?|pounds?|people|persons?|colou?rs?|copies|years?|days?|minutes?|pages?|slices?|parts?|of|in all|altogether|by|to|or|more|less)\\b)\\p{L}`, 'iu').exec(p), n = m && (/^\d/.test(m[1]) ? Number(m[1]) : sums.number(m[1]));
    if (n) said.push(n);
  }
  const parts = said.filter((n) => n > 0 && n < 100), often = new Map();
  for (const n of parts) often.set(n, (often.get(n) || 0) + 1);
  // On the pie and once more in its legend.
  const times = parts.length && Math.min(...often.values()) > 1 ? Math.min(...often.values()) : 1, sum = parts.reduce((a, n) => a + n, 0) / times;
  return parts.length / times > 2 && sum > 101.5 ? Math.round(sum * 10) / 10 : 0;
}

// --- names ------------------------------------------------------------------------------------------------------------
const ALL_KNOW = new Set('monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december christmas easter english german french italian spanish polish dutch word excel powerpoint blender photoshop canva google youtube instagram facebook documents desktop downloads pictures please make create could would thanks with from this that they there then also'.split(' '));
const flat = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const wordsIn = (s) => String(s).match(/\p{L}[\p{L}’']*/gu) || [];
/** How many letters are other, missing, too many or the wrong way round. */
function apart(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// What is to be made, and its parts: these are written with a capital often enough, and never name anybody.
const A_THING = /^(?:slides?|decks?|presentations?|cards?|posters?|flyers?|leaflets?|brochures?|booklets?|menus?|reports?|stor(?:y|ies)|letters?|essays?|papers?|notes?|plans?|planners?|tables?|lists?|charts?|graphs?|pies?|maps?|signs?|labels?|logos?|badges?|stickers?|banners?|covers?|invit(?:e|es|ations?)|invoices?|forms?|worksheets?|calendars?|schedules?|timelines?|quiz(?:zes)?|games?|websites?|sites?|pages?|apps?|videos?|films?|movies?|clips?|songs?|tunes?|photos?|pictures?|drawings?|titles?|headings?|headlines?|programmes?|programs?|recipes?|articles?|books?|guides?|tickets?|certificates?|diplomas?|thing|summary|today|tomorrow|tonight|hello|dear|love|happy|birthday)$/;
const FAMILY = /(?:iums?|ians?|iens?|eses?|ish|ans?|ens?|ia|ies?|es?|s|y)$/;
/**
 * The names in a wish: with a capital within a sentence, or in quotes. The first word of a sentence and every word of "Make A Poster For
 * The Cake Sale" have theirs for another reason, so these say nothing. @returns Map(name: in quotes or not)
 */
function names(request) {
  const t = String(request).replace(/\S+\.(?:png|jpe?g|webp|pdf|docx?|pptx?|xlsx|txt)\b|https?:\S+|[a-z]:\\\S*/gi, ' '), out = new Map(), long = wordsIn(t).filter((w) => w.length > 3);
  for (const m of t.matchAll(/["“]([^"“”]{2,80})["”]/g)) for (const w of wordsIn(m[1])) out.set(w, true);
  if (long.length < 4 || long.filter((w) => /^\p{Lu}/u.test(w)).length < long.length * 0.7) for (const m of t.matchAll(/(?<=[\p{L}\p{N}&’')"”][,;]?[ \t]+["“]?)\p{Lu}\p{Ll}[\p{L}’']{2,}/gu)) if (!out.has(m[0])) out.set(m[0], false);
  return new Map([...out].map(([w, q]) => [w.replace(/[’']s$/, ''), q]).filter(([w]) => w.length > 3 && !ALL_KNOW.has(w.toLowerCase()) && !A_THING.test(w.toLowerCase())));
}
/** Every word with its neighbours: what stands beside a name tells whether another word is meant for it. */
function placed(text) {
  return String(text).split(/\n+/).flatMap((line) => {
    const all = wordsIn(line), small = all.some((w) => w.length > 3 && /^\p{Ll}/u.test(w)), bare = all.map((w) => w.replace(/[’']s$/, ''));
    return all.map((w, i) => ({ w: bare[i], low: flat(bare[i]), owns: bare[i] !== w, first: !i || !small, beside: [bare[i - 1], bare[i + 1]].filter(Boolean).map(flat).filter((x) => x.length > 3 && !ALL_KNOW.has(x)) }));
  });
}
/**
 * @returns [{ said, is }] names that stand there nearly as they were given. "Rose water buns" for Rosa's bakery is another word and no
 *   slip, so it takes more than being alike: a capital wherever it stands, and either the same neighbour as theirs, a place within a
 *   sentence, or a length that is no chance. What is not sure is left alone: an alarm for nothing costs them another round.
 */
function misspelt(request, text) {
  const wish = placed(request), given = new Set(wordsIn(request).map(flat)), words = placed(text), there = new Set(words.map((x) => x.low)), plain = new Set(words.filter((x) => /^\p{Ll}/u.test(x.w)).map((x) => x.low));
  return [...names(request)].flatMap(([said, quoted]) => {
    const n = flat(said), mine = wish.filter((x) => x.low === n);
    if (there.has(n)) return [];
    const near = words.filter(({ low: w }) => w.length > 3 && !given.has(w) && !ALL_KNOW.has(w) && w[0] === n[0] && !((w.startsWith(n) || n.startsWith(w)) && !(apart(n, w) === 1 && n.length > 6 && /(.)\1$/.test(n.length > w.length ? n : w))) && Math.abs(w.length - n.length) < 3 && apart(n, w) <= (n.length > 6 ? 2 : 1)
      && !(n.replace(FAMILY, '') === w.replace(FAMILY, '') && n.replace(FAMILY, '').length > 3)) // Belgium and the Belgians
      .map((x) => ({ x, same: mine.some((m) => m.beside.some((b) => x.beside.includes(b)) || (m.owns && x.owns)) }))
      .filter(({ x, same }) => (plain.has(x.low) ? quoted && same : true))
      .filter(({ x, same }) => same || !x.first || (n.length > 6 && apart(n, x.low) === 1));
    return near.length ? [{ said, is: near[0].x.w }] : [];
  });
}

// --- what they did not want ---------------------------------------------------------------------------------------------
const NOT = /\b(?:no|without(?: any| an?| the)?|not any|(?:don['’]?t|do not) (?:want|put|use|show|draw|include)(?: any| an?| the)?|leave out(?: the| any)?|nothing with|anything but)\s+(\p{L}[\p{L}-]{2,})/giu;
const SAYS_NOTHING = /^(?:ideas?|problems?|wait|more|less|need|way|rush|hurry|text|words?|longer|matter|one|thanks?|doubt|later|earlier|experience|interest|cost|sound|music|notes?|emojis?|gradients?|lawyer|other|such|too|that|this|them|it|any|real|big|small|bigger|smaller)$/i;
/** @returns what was drawn all the same, such as 'guitars' */
function unwanted(request, source) {
  const drawn = [...String(source).matchAll(/<(?:draw|photo|img)\b[^>]*?\b(?:of|alt)="([^"]*)"|\b(?:photo|draw(?:ing)?|scene|art|picture|icon)\s*[:|]\s*([^\n]*)|\b(?:data-layer|id)="([^"]*)"/gi)].map((m) => flat(m[1] || m[2] || m[3] || '')).join(' \n ');
  const photos = /<photo\b|\bphoto\s*:/i.test(source);
  return [...new Set([...String(request).matchAll(NOT)].map((m) => m[1]).filter((w) => !SAYS_NOTHING.test(w)))].filter((w) => (/^photo(?:s|graphs?)?$/i.test(w) ? photos : new RegExp(`(?<!\\p{L})${flat(w).replace(/(?:ies|es|s)$/, '').replace(/[^\p{L}-]/gu, '')}(?:s|es|ies|y)?(?!\\p{L})`, 'u').test(drawn)));
}

// --- all of it together ---------------------------------------------------------------------------------------------------
const KINDS = new Set(['picture', 'document', 'slides', 'motion', 'program']);
/** The words that stand on it, page by page or part by part. */
function pagesOf(kind, made, source) {
  if (kind === 'picture' && made?.seen?.length) return made.seen.map((p) => p.texts.map((t) => t.text).join('\n'));
  if (kind === 'program') return [String(made?.words || '')]; // what the page says, and not its code
  return String(source).replace(/\[\[|\]\]/g, '').split(/^(?===|#{1,3} |---)/m);
}
/** @param known what else they have said of it, such as the first wish when this is a change to it */
function measure({ kind, request = '', known = '', made = {}, source = '', now = new Date() }) {
  if (!KINDS.has(kind)) return [];
  const pages = pagesOf(kind, made, source), all = pages.join('\n'), out = [], add = (what, fix) => out.push({ what, fix, grave: true });
  const wish = `${known}\n${request}`, asked = weekdays(wish, { now });
  for (const w of weekdays(all, { now }).filter((x, i, a) => a.findIndex((y) => y.date.d === x.date.d && y.date.m === x.date.m && y.date.lang === x.date.lang) === i).slice(0, 2)) {
    // They said it so themselves, and only they can know which of the two is right. They were asked before it was begun, so it is mentioned and nothing waits for it.
    const theirs = asked.find((a) => a.date.d === w.date.d && a.date.m === w.date.m);
    if (theirs) out.push({ what: `${dateOf(w.date)} is a ${weekday(w.date)}, and they said ${theirs.said}`, fix: 'Leave the weekday out, and say it in the done sentence' });
    else add(`${dateOf(w.date)} is a ${weekday(w.date)}, not “${w.said}”`, `Write “${w.right}”, unless the date is what is wrong`);
  }
  const pie = WHOLE.test(wish), too = pages.map((p) => shares(p, { whole: pie && kind === 'picture' ? true : WHOLE.test(p) })).find(Boolean);
  if (too) add(`The shares of the whole come to ${too} percent`, 'They cannot be parts of one pie. Show them as bars beside each other, or correct the one that does not go with what they gave');
  for (const { said, is } of misspelt(wish, all).slice(0, 3)) add(`They wrote “${said}”, and here it says “${is}”`, 'Spell it exactly as they did');
  // "No guitars", and then "all right, add one guitar": the last word counts.
  const not = [...new Set([...unwanted(request, source), ...unwanted(known, source).filter((w) => !flat(request).includes(flat(w).replace(/s$/, '')))])];
  for (const w of not.slice(0, 2)) add(`They wanted no ${w}, and there ${/s$/i.test(w) ? 'are some' : 'is one'}`, 'Take it out and find another idea');
  return out;
}
module.exports = { measure, withFigures, numbers, spoken, follows, weekdays, shares, misspelt, unwanted, dateOf, weekday, spelt, ordinal };
