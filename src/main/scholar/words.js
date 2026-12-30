'use strict';
// The small things that every citation style is made of: names, initials, titles, dates and page numbers, and where a full stop
// goes next to a closing quotation mark. Text goes through here with <i>, <b>, <sub> and <sup> and nothing else in it.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PARTICLES = /^((?:(?:van|von|de|der|den|del|della|di|da|dos|das|du|la|le|ten|ter|tot|zu|zur|af|av|el|al|bin|ibn|’t|'t|op)\s+)+)(?=\p{Lu})/u;
const TAGS = /<\/?(?:i|b|sub|sup)>/g;
const bare = (s) => String(s ?? '').replace(TAGS, '');

/** Straight quotation marks become real ones, white space becomes single. */
const smart = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
  .replace(/(^|[\s([{<>—–-])"(?=\S)/g, '$1“').replace(/"/g, '”')
  .replace(/(^|[\s([{“—–])'(?=\S)(?=[^']*')/g, '$1‘').replace(/'/g, '’');

/** One name in its parts: { family, given, pre, post, suffix }, or { literal }. Services write “van der Berg” as the family name. */
function name(n = {}) {
  if (n.literal || !n.family) return { literal: smart(n.literal || n.given || n.name || '') };
  let family = smart(n.family), given = smart(n.given), pre = smart(n['non-dropping-particle']), post = smart(n['dropping-particle']);
  if (!pre) { const m = PARTICLES.exec(family); if (m) { pre = m[1].trim(); family = family.slice(m[0].length); } }
  if (!post) { const m = /\s+((?:van|von|de|der|den|di|da|du|la|le|zu)(?:\s+(?:de|der|den|la|le))*)$/.exec(given); if (m) { post = m[1]; given = given.slice(0, m.index); } }
  return { family, given, pre, post, suffix: smart(n.suffix) };
}
const people = (list) => (Array.isArray(list) ? list : []).map(name).filter((n) => n.literal || n.family);

/** “George A.” as “G. A.”, “G.A.” or “GA”; a double name keeps its hyphen, except in medicine. */
function initials(given, { dot = '.', gap = ' ', hyphen = '-' } = {}) {
  const words = given.replace(/\./g, '. ').split(/\s+/).filter(Boolean).flatMap((w) => (/^\p{Lu}{2,3}$/u.test(w) ? [...w] : [w]));
  return words.map((w) => w.split(/[-‐]/).filter(Boolean).map((p) => [...p][0].toUpperCase() + dot).join(hyphen)).join(gap);
}
/** @param how as for initials, or null for the whole given name  @param low the particle goes to the end: “Berg, Jan van den” */
function lastFirst(n, how, { low = false, comma = ',', suffix = ', ' } = {}) {
  if (n.literal) return n.literal;
  const given = [how ? initials(n.given, how) : n.given, n.post, low && n.pre].filter(Boolean).join(' '), family = [!low && n.pre, n.family].filter(Boolean).join(' ');
  return `${family}${given ? `${comma} ${given}` : ''}${n.suffix ? `${suffix}${n.suffix}` : ''}`;
}
const firstLast = (n, how) => n.literal || [how ? initials(n.given, how) : n.given, n.post, n.pre, n.family, n.suffix].filter(Boolean).join(' ');
const short = (n) => n.literal || [n.pre, n.family].filter(Boolean).join(' ');

/** “a, b, and c”. two: what stands between only two. */
const join = (list, last = ', and ', two = ' and ') => (list.length < 2 ? list.join('') : list.length === 2 ? list.join(two) : list.slice(0, -1).join(', ') + last + list.at(-1));

const SMALL = new Set('a about above across after against along among an and around as at atop before behind below beneath beside between beyond but by despite down during except for from in inside into like near nor of off on onto or out over past per plus so than the through till to toward towards under until up upon versus via vs with within without yet et al v de la le van von des d’ und y e'.split(' '));
/** “Growing up in cities” as “Growing up in Cities”. What has capitals inside, as t-SNE, and what is in italics, as a species, stays. */
function titled(s, w) {
  if (w?.language && !/^en/i.test(w.language)) return s;
  let first = true, inside = 0;
  const tokens = s.split(/(<\/?(?:i|b|sub|sup)>|\s+)/), last = tokens.findLastIndex((t) => /\p{L}/u.test(t) && !/^</.test(t));
  return tokens.map((t, i) => {
    if (/^<i>$/.test(t)) { inside++; first = false; return t; }
    if (/^<\/i>$/.test(t)) { inside--; return t; }
    if (!t || /^[<\s]/.test(t)) return t;
    const start = first;
    first = /[:?!.—]["”’)]*$/.test(t) && !/^\p{L}\.$/u.test(t);
    if (inside || /\p{Ll}[^\s]*\p{Lu}/u.test(t) || /:\/\//.test(t)) return t;
    const word = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!start && i !== last && SMALL.has(word)) return t;
    return t.split(/([-–/])/).map((p, k, all) => (k && SMALL.has(p.replace(/[^\p{L}]/gu, '')) && k < all.length - 1 ? p : p.replace(/^([^\p{L}\p{N}]*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase()))).join('');
  }).join('');
}

/** Italics; what is in italics in there already stands out by not being so. */
const it = (s) => (s ? `<i>${s.replace(/<i>(.*?)<\/i>/g, '</i>$1<i>')}</i>`.replace(/<i><\/i>/g, '') : '');
const quoted = (s) => (s ? `“${s.replace(/“/g, '‘').replace(/”/g, '’')}”` : '');
const single = (s) => (s ? `‘${s.replace(/‘([^’]*)’/g, '“$1”')}’` : '');

/** Puts a full stop or a comma behind it, inside of closing quotation marks as Americans do, and never a second one. */
function stop(s, mark = '.', { inside = true } = {}) {
  if (!s) return '';
  const tail = /((?:<\/(?:i|b|sub|sup)>|[”’])*)$/.exec(s)[1], quote = /[”’]/.test(tail), at = quote && inside ? s.length - tail.length : s.length, head = s.slice(0, at), ends = bare(head).at(-1) || '';
  if (mark === '.' ? !(quote && !inside) && /[.?!]/.test(ends) : ends === mark) return s;
  return head + mark + s.slice(at);
}
/** The sentences of an entry, each with its full stop. */
const sentences = (...parts) => parts.filter(Boolean).map((p) => stop(p)).join(' ');

/** { year, month, day } of a CSL date; what is written out, as “Spring 2019”, gives its year. */
function when(date) {
  const p = date?.['date-parts']?.[0] || [], [year, month, day] = p.map((x) => Number(x) || 0);
  if (year) return { year, month: month >= 1 && month <= 12 ? month : 0, day: month && day >= 1 && day <= 31 ? day : 0 };
  const m = /\b(1[4-9]\d\d|20\d\d)\b/.exec(date?.raw || date?.literal || '');
  return { year: m ? Number(m[1]) : 0, month: 0, day: 0 };
}

/** 436-444 as 436–44 and so on. how: 'full', 'two' (at least two digits), 'one' or 'chicago'. */
function pages(s, how = 'full') {
  return String(s || '').trim().replace(/\s*,\s*/g, ', ').replace(/\s*(?:--+|[-–—])\s*/g, '–').replace(/(?<![\p{L}\d.])(\d+)–(\d+)(?![\p{L}\d.])/gu, (all, a, b) => {
    if (b.length < a.length && b.length) b = a.slice(0, a.length - b.length) + b;
    if (how === 'full' || a.length !== b.length || a.length < 2) return `${a}–${b}`;
    if (how === 'chicago' && (a.length < 3 || a.endsWith('00'))) return `${a}–${b}`;
    let k = 0;
    while (k < a.length - 1 && a[k] === b[k]) k++;
    const least = how === 'one' || (how === 'chicago' && a.at(-2) === '0') ? 1 : 2;
    return `${a}–${b.slice(Math.min(k, b.length - least))}`;
  });
}
const nth = (n) => `${n}${/1\d$/.test(n) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[String(n).at(-1)] || 'th'}`;
/** “3” as “3rd ed.”; words that say it already stay. */
const edition = (e, word = 'ed.') => (!e ? '' : /^\d+$/.test(e) ? `${nth(e)} ${word}` : /\bed(?:ition|n|\.|$)/i.test(e) ? smart(e) : `${smart(e)} ${word}`);

const DOI = /\b10\.\d{4,9}\/[^\s"<>]+/i;
/** The DOI in whatever they said or pasted, without the punctuation behind it. */
function doiOf(s) {
  let d = DOI.exec(String(s || '').replace(/%2F/gi, '/'))?.[0] || '';
  while (/[.,;:!?'”’]$/.test(d) || (/[)\]}]$/.test(d) && d.split(/[([{]/).length < d.split(/[)\]}]/).length)) d = d.slice(0, -1);
  return d;
}
module.exports = { MONTHS, bare, smart, name, people, initials, lastFirst, firstLast, short, join, titled, it, quoted, single, stop, sentences, when, pages, nth, edition, doiOf };
