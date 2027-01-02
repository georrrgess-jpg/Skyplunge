'use strict';
// Which dialect a text is written in, and the swap of the words that are sure, without a model. The tables are in
// english.js and others.js. What nobody may touch (names, quotes, code, links) is gone around, see spans.js.
const { tongueOf } = require('../text/tongue');
const { spans, guard, titled } = require('./spans');

const flat = (s) => s.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ');
const MOST = 4; // words in one entry
const books = new Map();

/** The tables of a language, made ready once they are needed. */
function book(tongue) {
  if (books.has(tongue)) return books.get(tongue);
  let b = null;
  if (tongue === 'en') {
    const { KEYS, rows, OPEN, ISE } = require('./english'), key = (k) => `en-${k.toUpperCase()}`;
    b = {
      keys: ['en-GB', 'en-US', 'en-CA', 'en-AU', 'en-NZ', 'en-IE', 'en-IN'], loose: ISE,
      rows: rows.map((r) => ({ kind: r.kind, back: r.back, never: new Set([...r.never].map(flat)), forms: Object.fromEntries(KEYS.map((k) => [key(k), r[k]])) })),
      open: OPEN.flatMap((o) => o.to.split(' ').map((to) => ({ ...o, word: to === 'us' ? o.gb : o.us, is: to === 'us' ? o.us : o.gb, kind: o.word ? 'word' : 'spelling', to: key(to) }))),
      phrases: [], grammar: {},
    };
  } else {
    const o = require('./others')[tongue];
    if (o) b = { phrases: [], ...o, rows: o.rows.map((r) => ({ kind: r.kind, never: new Set([...r.never].map(flat)), forms: Object.fromEntries(o.keys.map((k) => [k, r[k]])) })) };
  }
  if (b) {
    b.to = new Map(); // key → word → { is, kind }
    b.fits = new Map(); // word → the countries that write it
    for (const r of b.rows) for (const k of b.keys) {
      const f = flat(r.forms[k]);
      if (!b.fits.has(f)) b.fits.set(f, { keys: new Set(), never: false });
      b.fits.get(f).keys.add(k);
      if (r.never.has(f)) b.fits.get(f).never = true;
    }
  }
  books.set(tongue, b);
  return b;
}
function wordsFor(b, key) {
  if (b.to.has(key)) return b.to.get(key);
  const map = new Map(), right = new Set(b.rows.filter((r) => !r.back || r.forms[key] === r.forms['en-GB']).map((r) => flat(r.forms[key]))); // a word that is only the way back from Britain is not the word of the others
  for (const r of b.rows) for (const k of b.keys) {
    const f = flat(r.forms[k]);
    if (f !== flat(r.forms[key]) && !r.never.has(f) && !right.has(f) && !map.has(f)) map.set(f, { is: r.forms[key], kind: r.kind });
  }
  b.to.set(key, map);
  return map;
}

/** In the capitals that the old word had. */
function like(was, is) {
  const a = was.replace(/[^\p{L}]/gu, '');
  if (a.length > 1 && a === a.toUpperCase() && a !== a.toLowerCase()) return is.toUpperCase();
  const capital = /^\p{Lu}/u.test(was), words = was.split(/[\s-]+/);
  const all = words.length > 1 && words.every((w) => /^\p{Lu}/u.test(w));
  const out = capital ? (all ? is.replace(/(^|[\s-])\p{Ll}/gu, (x) => x.toUpperCase()).replace(/ (?:Of|The|At|On) /g, (x) => x.toLowerCase()) : is.replace(/^\p{Ll}/u, (x) => x.toUpperCase())) : is;
  return was.includes('’') ? out.replace(/'/g, '’') : out;
}
const sounds = (w) => (/^(?:hour|hono|heir)/i.test(w) || (/^[aeiou]/i.test(w) && !/^(?:uni(?!n)|use|usu|util|eu|one|once|ut[ei])/i.test(w)) ? 'an' : 'a');

// Names with such a word in them, for lines where every word has a capital and nothing else tells them apart.
const KNOWN = /\b(?:(?:World Trade|Lincoln|Rockefeller|Kennedy|Kennedy Space|Medical|Trade|Convention|Community) Center|Pearl Harbor|Labor (?:Day|Party|Department)|(?:Department|Secretary|Ministry) of \w+|Defense (?:Department|Secretary)|Medal of Honor|Ford Theater|The Color Purple|Organization of \w+|World Health Organization|(?:International|World|North Atlantic) [A-Z]\w+ Organi[sz]ation)\b/g;

/** All the words and runs of up to four words of a text that are in a table: fn(from, to, its flat form) says true when it took it. */
function walk(text, fn) {
  const words = [...text.matchAll(/[\p{L}\p{M}]+/gu)].map((m) => [m.index, m.index + m[0].length]);
  for (let i = 0; i < words.length; i++) {
    for (let j = Math.min(words.length, i + MOST) - 1; j >= i; j--) {
      const [from, to] = [words[i][0], words[j][1]];
      if (to - from > 40 || (j > i && !/^[\p{L}\p{M}'’ \u00a0-]+$/u.test(text.slice(from, to)))) continue;
      if (fn(from, to, flat(text.slice(from, to)))) { i = j; break; }
    }
  }
}
/** Part of an address, a file, a name with signs in it. */
const inside = (text, from, to) => /[@_\\/#$]/.test(text[from - 1] || '') || (/[@_\\=]/.test(text[to] || '')) || (text[to] === '.' && /[\p{L}\p{N}]/u.test(text[to + 1] || '')) || (text[from - 1] === '.' && /[\p{L}\p{N}]/u.test(text[from - 2] || '')) || /\d/.test(text[from - 1] || '') || /\d/.test(text[to] || '');
const NOT_HERE = [[/^gotten$/, /\bill-$/i, null], [/^elevators?$/, null, /^ (?:pitch|music|speech)/i], [/^(?:mom|mum)$/, /-$/, null], [/^vacations?$/, null, /^ (?:rental|home|days? policy)/i], [/^math$/, null, /^\.|^ (?:lab|rock)/i], [/^(?:color|colour)$/, null, /^ ?[:=] ?[#\w]+;/]];

/** The stretches that a swap may look at: not what is inside spans, but in a title every word except known names. */
function freely(text, tongue) {
  const all = spans(text, { tongue });
  if (tongue === 'en') {
    for (const m of text.matchAll(/[^\n]+/g)) {
      const line = m[0].replace(/^\s*(?:#{1,6}|[-*•]|\d+[.)])\s+/, '');
      if (titled(line)) for (const k of m[0].matchAll(KNOWN)) all.push({ from: m.index + k.index, to: m.index + k.index + k[0].length, kind: 'name' });
    }
    all.sort((a, b) => a.from - b.from);
  }
  return guard(all);
}

const hits = (rule, text) => (rule ? [...text.matchAll(rule)].map((m) => [m.index, m.index + m[0].length]) : []);
const within = (list, from, to) => list.some(([a, b]) => from >= a && to <= b);

/** The words whose spelling depends on the sense, and what the words beside them say about it. */
function openIn(text, b, key, touched) {
  const out = [];
  for (const o of b.open) {
    if (o.to !== key) continue;
    const w = o.word.toLowerCase(), low = text.toLowerCase();
    if (low.length !== text.length || !low.includes(w)) continue;
    const only = o.only && hits(o.only, text), sure = hits(o.if, text), no = hits(o.no, text);
    for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) {
      const to = i + w.length;
      if (/[\p{L}\p{M}\p{N}]/u.test(text[i - 1] || '') || /[\p{L}\p{M}\p{N}]/u.test(text[to] || '') || touched(i, to) || inside(text, i, to)) continue;
      const certain = within(sure, i, to);
      if (!certain && ((only && !within(only, i, to)) || within(no, i, to))) continue;
      out.push({ word: text.slice(i, to), from: i, to, hint: o.hint, ...(certain ? { is: like(text.slice(i, to), o.is) } : {}), kind: o.kind || 'word' });
    }
  }
  return out;
}

/**
 * The words that are sure, put into another dialect of the same language.
 * @param o spelling: only how words are written, not other words; oxford: -ize stays, as it is right in Britain too; keep: words in small letters that stay as they are
 * @returns { text, changes: [[was, is]], open: [{ word, from, to, hint }] in the new text, how: 'table' all is done | 'pairs' open words are left | 'whole' the grammar differs }
 */
function swap(text, key, { spelling = false, oxford = false, tongue, keep = null } = {}) {
  text = String(text || '');
  const same = { text, changes: [], open: [], how: 'table' }, mine = tongue || tongueOf(text), lang = String(key || '').slice(0, 2);
  const b = book(lang);
  if (!b || !b.keys.includes(key) || (mine && mine !== lang)) return same;
  const map = wordsFor(b, key), touched = freely(text, lang), edits = [], open = [];
  const put = (from, to, is) => is !== text.slice(from, to) && !edits.some((e) => e.from < to && e.to > from) && edits.push({ from, to, is });
  for (const [rule, keys, is] of b.phrases) if (keys.includes(key) && !(spelling && rule.source.includes('\\p{L}]{'))) {
    for (const m of text.matchAll(rule)) if (!touched(m.index, m.index + Math.max(1, m[0].length))) put(m.index, m.index + m[0].length, m[0] ? like(m[0], is(m)) : is(m));
  }
  walk(text, (from, to, f) => {
    const hit = map.get(f);
    if (!hit || keep?.has(f) || (spelling && hit.kind !== 'spelling') || (oxford && b.loose?.has(f)) || touched(from, to) || inside(text, from, to)) return false;
    if (NOT_HERE.some(([w, before, after]) => w.test(f) && (before?.test(text.slice(Math.max(0, from - 12), from)) || after?.test(text.slice(to, to + 20))))) return true;
    put(from, to, like(text.slice(from, to), hit.is));
    return true;
  });
  for (const o of openIn(text, b, key, touched)) {
    if (edits.some((e) => e.from < o.to && e.to > o.from) || (spelling && o.kind !== 'spelling')) continue;
    if (o.is) put(o.from, o.to, o.is);
    else open.push(o);
  }
  if (b.letters) for (const m of text.matchAll(/[\p{L}\p{M}]+/gu)) {
    if (!/ß|ẞ|ss/.test(m[0]) || touched(m.index, m.index + m[0].length) || inside(text, m.index, m.index + m[0].length)) continue;
    const done = edits.find((e) => e.from <= m.index && e.to >= m.index + m[0].length);
    if (done) done.is = b.letters(done.is, key);
    else put(m.index, m.index + m[0].length, b.letters(m[0], key));
  }
  // "An apartment" is "a flat".
  if (lang === 'en') for (const e of [...edits]) {
    const a = /(^|[^\p{L}\p{N}'’-])(an?) $/iu.exec(text.slice(Math.max(0, e.from - 5), e.from)), need = sounds(e.is);
    if (a && a[2].toLowerCase() !== need && sounds(text.slice(e.from, e.to)) !== need) edits.push({ from: e.from - 1 - a[2].length, to: e.from - 1, is: like(a[2], need).replace(/^AN?$/, a[2] === 'A' ? (need === 'an' ? 'An' : 'A') : a[2] === 'AN' ? need.toUpperCase() : '$&'), article: true });
  }
  edits.sort((x, y) => x.from - y.from);
  let out = '', at = 0;
  const moved = open.sort((x, y) => x.from - y.from).map((o) => ({ ...o })), changes = [];
  for (const e of edits) {
    out += text.slice(at, e.from) + e.is;
    at = e.to;
    if (!e.article) changes.push([text.slice(e.from, e.to), e.is]);
  }
  out += text.slice(at);
  for (const o of moved) {
    const by = edits.reduce((n, e) => (e.to <= o.from ? n + e.is.length - (e.to - e.from) : n), 0);
    (o.from += by), (o.to += by);
    delete o.is, delete o.kind;
  }
  return { text: out, changes, open: moved, how: !spelling && differs(text, b, key, touched) ? 'whole' : moved.length ? 'pairs' : 'table' };
}

/** Which of the grammars of a language show in a text: how often. */
const signsOf = (text, rule, touched) => (rule ? [...text.matchAll(rule)].filter((m) => !touched(m.index, m.index + m[0].length)).map((m) => m[0]) : []);
function differs(text, b, key, touched) {
  if (!b.grammar || !Object.keys(b.grammar).length) return false;
  const is = Object.fromEntries(b.keys.map((k) => [k, signsOf(text, b.grammar[k], touched).length > 0]));
  if (b.tu) is.tu = signsOf(text, b.tu, touched).length > 0;
  return b.other ? !!b.other(is, key) : b.keys.some((k) => k !== key && is[k]);
}

/** @returns { key, signs: [words], mixed: [words of another dialect] }, or null when nothing tells */
function dialect(text, { tongue } = {}) {
  text = String(text || '');
  const lang = tongue || tongueOf(text) || 'en', b = book(lang);
  if (!b) return null;
  const touched = freely(text, lang), found = new Map(); // word → { fits, loose }
  const add = (w, fits, loose = false) => found.set(w.toLowerCase(), { fits, loose });
  walk(text, (from, to, f) => {
    const hit = b.fits.get(f);
    if (!hit || touched(from, to) || inside(text, from, to)) return false;
    if (!hit.never && hit.keys.size < b.keys.length) add(text.slice(from, to), hit.keys, !!b.loose?.has(f));
    return true;
  });
  if (lang === 'en') {
    const seen = new Set();
    for (const key of ['en-GB', 'en-CA']) for (const o of openIn(text, b, key, touched)) if (o.is && !seen.has(o.from)) {
      seen.add(o.from);
      add(o.word, new Set(b.keys.filter((k) => !b.open.some((x) => x.to === k && x.if && x.word === o.word.toLowerCase()))));
    }
  } else {
    for (const k of b.keys) for (const w of signsOf(text, b.grammar?.[k], touched)) add(w, new Set([k]));
    for (const [rule, keys] of b.phrases) for (const m of text.matchAll(rule)) if (m[0].trim() && !touched(m.index, m.index + m[0].length)) add(m[0], new Set(b.keys.filter((k) => !keys.includes(k))));
    for (const o of b.open) if (TELLS.test(o.word) && new RegExp(`(?<![\\p{L}])${o.word}(?![\\p{L}])`, 'iu').test(text)) { const not = b.open.filter((x) => x.word === o.word).map((x) => x.to); add(o.word, new Set(b.keys.filter((k) => !not.includes(k)))); }
    if (b.letters) for (const m of text.matchAll(/[\p{L}]+/gu)) if (!touched(m.index, m.index + m[0].length)) {
      if (/ß/.test(m[0])) add(m[0], new Set(['de-DE', 'de-AT']));
      else if (b.letters(m[0], 'de-DE') !== m[0]) add(m[0], new Set(['de-CH']));
    }
  }
  const all = [...found];
  if (!all.length) return null;
  // -ize alone says America; beside "colour" it is Britain's other way.
  const misses = (k) => all.reduce((n, [, s]) => n + (s.fits.has(k) ? 0 : s.loose ? 0.4 : 1), 0);
  const order = b.keys.map((k) => [k, misses(k)]).sort((x, y) => x[1] - y[1]);
  let key = order[0][0];
  if (key === 'en-CA' && !all.some(([, s]) => !s.loose && !s.fits.has('en-GB'))) key = all.some(([, s]) => !s.loose && !s.fits.has('en-US')) ? 'en-GB' : 'en-US';
  const fits = (s) => s.fits.has(key) || (s.loose && key !== 'en-US');
  const loose = all.filter(([, s]) => s.loose), strict = all.filter(([w]) => /[iy]s(?:e[sdr]?|ing|ations?)$/.test(w) && !/^(?:analy|paraly)/.test(w));
  const both = key !== 'en-US' && key !== 'en-CA' && loose.length && strict.length ? (loose.length > strict.length ? strict : loose).map(([w]) => w) : [];
  const mixed = [...new Set([...all.filter(([, s]) => !fits(s)).map(([w]) => w), ...both])];
  const signs = all.map(([w]) => w).filter((w) => !mixed.includes(w));
  return signs.length ? { key, signs, mixed } : null;
}
const TELLS = /^(?:ordenador|gafas|computadora|celular|banheiro|geladeira|casa de banho|frigorífico|ecrã|ficheiro|betão|cellulaire|magasinage|fin de semaine|dépanneur|Trottoir|Sackerl|heuer|Obers|Billett|Kehricht)$/i;

/** The same words by themselves, without a look at where they stand: to find a name again whose spelling was turned. */
function spelt(words, key) {
  const b = book(key.slice(0, 2)), map = wordsFor(b, key);
  return words.replace(/[\p{L}\p{M}]+/gu, (w) => { const hit = map.get(flat(w)); return hit && hit.kind === 'spelling' ? like(w, hit.is) : b.letters ? b.letters(w, key) : w; });
}

module.exports = { swap, spelt, dialect, sounds };
