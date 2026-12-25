'use strict';
// Which of what was on the screen do they mean? Words count most in a title, then in the address, then in the text;
// rare ones count more than common ones, and a slip of the pen is forgiven.
const { split, plain, stem, formsOf, EMPTY } = require('../memory/words');
const { kinOf } = require('../library/synonyms');
const { apart } = require('../study/grading');
const { hostOf, lasted, lastSeen } = require('./store');

// Words of the question that say nothing about the page.
const ASKED = new Set('search searched googled site website webpage page web article video document doc file files thing stuff something anything everything somewhere tab tabs program app window open opened opening have having look looked looking see saw seen read reading watch watched watching visit visited find found show remember remind again back name called earlier before rewind history screen work worked working last time when online internet browser other first long ago link address url write wrote written writing edit edited editing check checked checking browse browsed browsing view viewed viewing listen listened listening compare comparing fill filled filling study studying shop shopping click clicked close closed use using used sheet spreadsheet excel presentation powerpoint slide slides deck pdf word track game play played playing post blog movie film clip documentary'.split(' ').map(stem));
const KINDS = [[/\b(?:web ?)?(?:sites?|websites?|pages?|web ?pages?|articles?|videos?|documentar(?:y|ies)|tabs?|links?|blog|shop|store|recipe|post|threads?)\b/i, 'page'], [/\b(?:documents?|docs?|files?|spreadsheets?|sheets?|pdfs?|presentations?|power ?points?|slides|letter)\b/i, 'file'], [/\b(?:apps?|programs?|windows?|games?)\b/i, 'window']];
/** What kind of thing it was, as far as its place or its words tell. */
const SORTS = [
  [/\b(?:videos?|clips?|documentar(?:y|ies)|movies?|films?|episodes?|lessons?|you ?tube)\b/i, (e) => /youtu\.?be|vimeo|netflix|twitch|dailymotion|\bted\.com|primevideo|disney|hulu|arte\.tv/i.test(hostOf(e.url)) || /\b(?:video|episode|trailer)\b/i.test(e.title)],
  [/\brecipes?\b/i, (e) => /\brecipes?\b/i.test(`${e.title} ${(e.url || '').replace(/[-_/]/g, ' ')}`) || /\bingredients\b/i.test(e.text || '')],
  [/\b(?:shops?|store|products?|buy(?:ing)?|(?:in|out of) stock)\b/i, (e) => !!e.url && (/shop|store|\/p\/|product|depot/i.test(e.url) || /\b(?:in stock|add to cart|free returns|buy now|delivery (?:in|tomorrow|by))\b/i.test(e.text || ''))],
  [/\b(?:spreadsheets?|excel|sheets?)\b/i, (e) => /\.(?:xlsx?|xlsm|csv|ods)\b/i.test(e.file || e.title) || /^excel$/i.test(e.app) || /docs\.google\.com\/spreadsheets/.test(e.url || '')],
  [/\b(?:presentations?|power ?points?|slides?|slide decks?)\b/i, (e) => /\.(?:pptx?|odp|key)\b/i.test(e.file || e.title) || /^powerpoint$/i.test(e.app) || /docs\.google\.com\/presentation/.test(e.url || '')],
  [/\bpdfs?\b/i, (e) => /\.pdf\b/i.test(`${e.file || ''} ${e.title} ${e.url || ''}`)],
  [/\bword (?:documents?|docs?|files?)\b/i, (e) => /\.(?:docx?|odt|rtf)\b/i.test(e.file || e.title) || /^word$/i.test(e.app)],
  [/\bgames?\b/i, (e) => /^(?:steam|epic games.*|minecraft|roblox|battle\.net)$/i.test(e.app) || /game/i.test(e.url || '')],
  [/\b(?:forum|threads?|reddit)\b/i, (e) => /reddit|forum|community|discuss/i.test(e.url || '')],
];
// What people call things that call themselves something else.
const NEAR = new Map();
for (const line of `job career vacancy hiring position role
dentist dental teeth tooth
vet veterinary animal clinic pet
flat apartment studio rooms bedroom
couch sofa settee
cv resume résumé curriculum
flight fly airline plane
gym fitness climbing boulder membership workout
parcel package shipment tracking delivery post
laptop notebook computer
phone smartphone iphone android
price cost rate pricing
grammar tense verb conjugation
code coding programming developer javascript python
shoe boot sneaker trainer
lyrics song music
hotel stay rooms booking
concert gig ticket
essay paper draft thesis
bill invoice receipt
doctor clinic physician
forecast weather
haircut hairdresser barber salon
train rail timetable
expense spending cost`.split('\n')) {
  const all = line.split(' ').map(stem);
  for (const w of all) NEAR.set(w, [...(NEAR.get(w) || []), ...all.filter((x) => x !== w)]);
}
const KIND_WORDS = new Set('recipe recipes lesson product products buy buying stock episode youtube forum'.split(' ').map(stem)); // told by the kind already
const near = (w) => [...new Set([...(NEAR.get(w) || []), ...kinOf(w)])];

const kindIn = (text) => KINDS.find(([re]) => re.test(text))?.[1] || '';
const sortIn = (text) => SORTS.findIndex(([re]) => re.test(text));
const wordsOf = (text) => [...new Set(split(text).filter((w) => !EMPTY.has(w)).map(stem))].filter((w) => !ASKED.has(w));

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Finds all forms of a word in a text without taking the whole text to pieces. */
function finder(w) {
  const roots = [w.replace(/[iy]$/, ''), ...formsOf(w)].map((r) => (r.length < 2 ? w : r)), fits = new Map();
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${roots.map(escaped).join('|')})\\p{L}*`, 'gu');
  return (text) => {
    if (!roots.some((r) => text.includes(r))) return false;
    for (const [m] of text.matchAll(re)) {
      if (!fits.has(m)) fits.set(m, stem(m) === w);
      if (fits.get(m)) return true;
    }
    return false;
  };
}
/** "soks" for "socks", "lasagnia" for "lasagne": one letter, or two in a long word. */
function slip(w, title) {
  if (w.length < 4 || /\d/.test(w)) return false;
  return title.split(/[^\p{L}]+/u).some((t) => {
    if (t.length < 4 || Math.abs(t.length - w.length) > 3 || (t[0] !== w[0] && t[1] !== w[1] && t[0] !== w[1])) return false;
    const most = Math.min(t.length, w.length) > 6 ? 2 : 1;
    return Math.min(apart(w, t), apart(w, stem(t))) <= most;
  });
}

const low = (s) => (/^[\x00-\x7f]*$/.test(s) ? s.toLowerCase() : plain(s));
const IN = { title: 1, place: 0.95, slip: 0.8, path: 0.7, near: 0.6, text: 0.55, folder: 0.5, nearText: 0.3 }, SLIP = -1;

/** For each word how well this entry has it, 0 to 1. */
function hits(e, asks) {
  const title = low(e.title || ''), place = low(`${hostOf(e.url)} ${e.app || ''}`), path = low(e.url || ''), folder = low(e.file || '');
  let text = null;
  const inText = () => (text ??= low(e.text || ''));
  return asks.map((a) => {
    if (a.is(title)) return IN.title;
    if (a.w.length > 2 && place.includes(a.w)) return IN.place;
    if (a.w.length > 3 && path.includes(a.w)) return IN.path;
    if (a.near.some((n) => n(title))) return IN.near;
    if (a.is(inText())) return IN.text;
    if (a.w.length > 2 && folder.includes(a.w)) return IN.folder;
    if (slip(a.w, title)) return SLIP;
    return a.near.some((n) => n(inText())) ? IN.nearText : 0;
  });
}
const askFor = (words) => words.map((w) => ({ w, is: finder(w), near: near(w).filter((x) => x.length > 1).map(finder) }));

/** How well an entry fits by itself: the share of the words that it has, by where they are. */
function fit(e, words) {
  return words.length ? hits(e, askFor(words)).reduce((a, b) => a + (b === SLIP ? IN.slip : b), 0) / words.length : 1;
}

/** Goes through it day by day, newest first, and stops after each, so that whoever waits for other things is not kept. */
function* going(store, { words = [], kind = '', sort = -1, search = false, from = 0, to = Infinity, at = null }, most, now) {
  const asks = askFor(words), found = [], many = words.map(() => 0);
  let all = 0;
  for (const list of store.eachDay(from, to)) {
    for (const e of list) {
      all++;
      const got = hits(e, asks);
      got.forEach((n, i) => n >= IN.text && many[i]++);
      if (!words.length || got.some(Boolean)) found.push({ e, got });
    }
    yield;
  }
  // A word that is everywhere says little, and one that is nowhere is most likely their word for it, not that of the page.
  const worth = words.map((_, i) => (many[i] ? 0.4 + Math.log(1 + all / many[i]) / Math.log(2 + all) : found.some((x) => x.got[i]) ? 0.8 : 0.45)), whole = worth.reduce((a, b) => a + b, 0) || 1;
  const like = SORTS[sort]?.[1], best = new Map();
  for (const { e, got: raw } of found) {
    // A word that stands there rightly somewhere is no slip of the pen.
    const got = raw.map((n, i) => (n === SLIP ? (many[i] ? 0.3 : IN.slip) : n));
    const how = words.length ? got.reduce((sum, n, i) => sum + n * worth[i], 0) / whole : 1;
    // One word in passing out of several is no sign that this is meant.
    if (how < 0.29 || (words.length > 1 && got.filter(Boolean).length * 2 < words.length && Math.max(...got) < IN.slip)) continue;
    const there = e.spans.reduce((ms, [a, b]) => ms + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
    const kinship = !kind || e.kind === kind ? 0.12 : kind === 'page' ? -0.25 : 0, fits = like ? (like(e) ? 0.2 : -0.08) : 0;
    const way = /\/(?:search|results)\?|[?&]q(?:uery)?=/.test(e.url || '') ? (search ? -0.3 : 0.14) : 0; // they mean what they found, not the search for it
    const moment = at === null ? 0 : e.spans.some(([a, b]) => a <= at && b >= at) ? 0.5 : 0.3 * Math.exp(-Math.min(...e.spans.map(([a, b]) => Math.min(Math.abs(a - at), Math.abs(b - at)))) / (20 * 60e3));
    const score = how + kinship + fits + moment - way + Math.min(0.14, Math.log10(1 + there / 60e3) * 0.09) + 0.06 * Math.exp(-Math.max(0, now - lastSeen(e)) / (10 * 86400e3));
    const id = e.url || e.file || `${e.app}|${e.title}`, had = best.get(id);
    if (!had || had.score < score || (had.score === score && lastSeen(e) > lastSeen(had.e))) best.set(id, { e, score, fit: how, like: !!like && fits > 0 });
  }
  let list = [...best.values()].sort((a, b) => b.score - a.score || lastSeen(b.e) - lastSeen(a.e));
  // "That recipe I had open": without another word, its kind is all there is to go by.
  if (!words.length && like && list.some((x) => x.like)) list = list.filter((x) => x.like);
  else if (!words.length && kind && kind !== 'page' && list.some((x) => x.e.kind === kind)) list = list.filter((x) => x.e.kind === kind || (kind === 'file' && x.e.kind === 'window' && /\.\w{3,4}\b/.test(x.e.title)));
  return list.slice(0, most);
}

/**
 * @param ask { words, kind, sort, from, to, at }, see `asking`
 * @returns [{ e, score, fit }], best first, the same page of several days once
 */
function find(store, ask, most = 12, now = store.now()) {
  const it = going(store, ask, most, now);
  for (;;) {
    const { done, value } = it.next();
    if (done) return value;
  }
}
/** The same, with a breath whenever it has worked for a while. */
async function seek(store, ask, most = 12, now = store.now()) {
  const it = going(store, ask, most, now);
  for (let since = performance.now(); ;) {
    const { done, value } = it.next();
    if (done) return value;
    if (performance.now() - since > 12) await new Promise(setImmediate), (since = performance.now());
  }
}

/** What a question looks for. @param time of ./times.js, or null */
function asking(text, time = null) {
  const rest = (time?.rest ?? text).replace(/\brewind\b/gi, ' ');
  const sort = sortIn(rest), words = wordsOf(rest);
  return { words: sort < 0 ? words : words.filter((w) => !KIND_WORDS.has(w)), kind: kindIn(rest.replace(/\bscreen\b/gi, ' ')), sort, search: /\bsearch(?:ed|ing)?\b|\bgoogled\b/i.test(rest), ...(time && { from: time.from, to: time.to, at: time.at ?? null, label: time.label }) };
}

module.exports = { find, seek, fit, kindIn, sortIn, wordsOf, asking, lasted };
