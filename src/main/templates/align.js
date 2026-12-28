'use strict';
// Lines a text up with earlier ones like it, word by word, and says what changes from one to the next: that is where the gaps
// go. What the changing words are - a date, an amount, a person - is seen from how they look, and what the gap is called from
// the words around it. Nothing leaves the PC. Without an earlier text only what is sure to change is suggested.
const { readDate, readAmount, MONTHS, DAYS } = require('./gaps');

const TOKEN = /\p{L}[\p{L}\p{M}\p{N}'’]*(?:-\p{L}[\p{L}\p{M}\p{N}'’]*)*|\d+(?:[.,]\d+)*|\s+|[^\s\p{L}\p{N}]/gu;
const MOST = 1400; // words compared one by one
const M = MONTHS.map((m) => m.slice(0, 3)).join('|'), D = DAYS.join('|');
const DATE = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:(?:${D}|Sun|Mon|Tues?|Wed|Thu(?:rs)?|Fri|Sat)\\.?,? )?(?:(?:${M})[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\.? (?:of )?(?:${M})[a-z]*)(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{4}|\\d{2})?|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})(?![\\p{L}\\p{N}])`, 'giu');
const MONEY = /(?<![\p{L}\p{N}.,])(?:(?:[$€£¥]|USD|EUR|GBP|CHF) ?\d[\d.,'’]*\d|(?:[$€£¥]|USD|EUR|GBP|CHF) ?\d|\d[\d.,'’]*(?: ?(?:[$€£¥]|USD|EUR|GBP|CHF|dollars|euros|pounds)(?![\p{L}])))/gu;
const TIME = /(?<![\p{L}\p{N}:])\d{1,2}(?::\d{2}(?: ?[ap]\.?m\.?)?| ?[ap]\.?m\.?)(?![\p{L}\p{N}])/giu;
const LINKS = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}|https?:\/\/[^\s)>\]]+/gu;
const HELLO = /^[^\S\n]*(?:[Hh]i|[Hh]ello|[Hh]ey|[Dd]ear|[Gg]ood (?:morning|afternoon|evening)|[Hh]allo|[Ll]iebe[rs]?|[Ss]ehr geehrter?|[Bb]onjour|[Cc]her|[Cc]hère|[Hh]ola|[Cc]iao|[Bb]este)[^\S\n]+((?:(?:Mr|Mrs|Ms|Miss|Dr|Prof|Herr|Frau)\.?[^\S\n]+)?\p{Lu}[\p{L}'’-]*(?:[^\S\n]+\p{Lu}[\p{L}'’-]*){0,2})(?=\s*[,!.:\n])/mu;
const SMALL = new Set('a an the of to in on at for by with from and or is are was be your our my his her its their this that until till before after as you we i it per'.split(' '));

const tokens = (s) => [...s.matchAll(TOKEN)].map((m) => ({ s: m[0], from: m.index, to: m.index + m[0].length, space: /^\s+$/.test(m[0]) }));
const low = (s) => s.toLowerCase().replace(/[‘’]/g, "'");

/** What in a text looks like something that changes, whatever the others say. @returns [{ from, to, kind, name }] */
function looks(text) {
  const out = [], add = (re, kind, group = 0) => { for (const m of text.matchAll(re)) { const at = group ? m.index + m[0].indexOf(m[group], 0) : m.index, s = m[group]; if (!out.some((o) => at < o.to && at + s.length > o.from)) out.push({ from: at, to: at + s.length, kind }); } };
  const hello = HELLO.exec(text);
  if (hello && !/^(?:all|team|everyone|everybody|both|there|sir|madam|folks)$/i.test(hello[1])) { const at = hello.index + hello[0].lastIndexOf(hello[1]); out.push({ from: at, to: at + hello[1].length, kind: 'person', hello: true }); }
  add(LINKS, 'text');
  add(MONEY, 'amount');
  add(DATE, 'date');
  add(TIME, 'text');
  return out.filter((o) => o.kind !== 'date' || readDate(text.slice(o.from, o.to))).sort((a, b) => a.from - b.from);
}

/** For each word of `a` the word of `b` that it is, or -1: the longest run of words that both have in the same order. */
function pairs(a, b) {
  const n = a.length, m = b.length, out = new Int32Array(n).fill(-1);
  let head = 0, tail = 0;
  while (head < n && head < m && a[head] === b[head]) out[head] = head++;
  while (tail < Math.min(n, m) - head && a[n - 1 - tail] === b[m - 1 - tail]) { out[n - 1 - tail] = m - 1 - tail; tail++; }
  const h = n - head - tail, w = m - head - tail + 1;
  if (h <= 0 || w <= 1) return out;
  // Small words that agree by chance are worth less than long ones, so that a changed half sentence doesn't fall to pieces.
  const best = new Float32Array((h + 1) * w), worth = (s) => (SMALL.has(s) || !/[\p{L}\p{N}]/u.test(s) ? 0.35 : 1);
  for (let i = h - 1; i >= 0; i--) for (let j = w - 2; j >= 0; j--) best[i * w + j] = Math.max(a[head + i] === b[head + j] ? best[(i + 1) * w + j + 1] + worth(a[head + i]) : 0, best[(i + 1) * w + j], best[i * w + j + 1]);
  for (let i = 0, j = 0; i < h && j < w - 1;) {
    if (a[head + i] === b[head + j] && best[i * w + j] === Math.fround(best[(i + 1) * w + j + 1] + worth(a[head + i]))) { out[head + i] = head + j; i++; j++; }
    else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
    else j++;
  }
  return out;
}

const bare = (s) => s.replace(/^[\s,.;:!?()"“”'-]+|[\s,;:!?()"“”'-]+$/g, '');
/** What a gap is called, by its kind and the words in front of it and behind it. */
function nameOf(text, r) {
  const line = text.slice(text.lastIndexOf('\n', r.from - 1) + 1, r.from), before = line.toLowerCase(), after = text.slice(r.to, r.to + 40).toLowerCase(), it = text.slice(r.from, r.to);
  const label = /(?:^|[,;.] )([\p{L}][\p{L} ]{1,28}?)\s*[:=#]\s*$/u.exec(line);
  if (label && !/^(?:hi|hello|dear)\b/i.test(label[1])) return label[1].trim().toLowerCase();
  if (r.hello) return 'receiver';
  if (/@/.test(it)) return 'mail address';
  if (/^https?:/.test(it)) return 'link';
  if (r.kind === 'date') return /\b(?:due|until|till|by|before|no later than|deadline|expires?|bis)\b[^.]{0,24}$/.test(before) ? 'due date' : /\b(?:from|starting|starts?|since|begins?)\b[^.]{0,12}$/.test(before) ? 'start date' : /^\s*(?:to|until|-|–)\b/.test(after) ? 'start date' : /\bto $/.test(before) ? 'end date' : 'date';
  if (r.kind === 'amount') return (/\b(total|price|fee|rent|deposit|discount|balance|budget|cost|salary|rate|amount)s?\b[^.]{0,30}$/.exec(before) || /^[^.]{0,16}\b(total|fee|rent|deposit|discount)\b/.exec(after))?.[1].replace(/^cost$/, 'price') || 'amount';
  if (/^\d{1,2}(?::\d\d| ?[ap]\.?m)/i.test(it)) return 'time';
  const number = /\b((?:order|invoice|room|offer|customer|case|ticket|flight|contract|project|part|phone|booking|reference|unit|apartment|gate|table|page|version|chapter)(?: number| no\.?| nr\.?)?) ?#?$/.exec(before);
  if (number && (/\d/.test(it) || /project/.test(number[1]))) return number[1].replace(/ no\.?$| nr\.?$/, ' number').replace(/^(order|invoice|customer|case|ticket|contract|reference|booking|offer|flight|part)$/, '$1 number');
  if (r.kind === 'person') return /\b(?:from|colleague|manager|contact|with|ask|call|meet|speak to|talk to)\b[^.]{0,20}$/.test(before) ? 'contact' : 'name';
  if (/^\d/.test(it)) {
    const unit = /^\s*(\p{L}{3,})/u.exec(text.slice(r.to, r.to + 30))?.[1];
    return unit && !SMALL.has(unit.toLowerCase()) ? `number of ${unit.toLowerCase()}`.slice(0, 40) : 'number';
  }
  if (/^(?:regards|best|thanks|cheers|sincerely|kind regards|best regards|yours)[,!]?\s*$/im.test(text.slice(Math.max(0, r.from - 40), r.from).split('\n').at(-2) || '')) return 'signature';
  if (/\b(?:at|for|with|of|from|to) $/.test(before) && /^\p{Lu}/u.test(it)) return 'company';
  if (/\bin $/.test(before) && /^\p{Lu}/u.test(it)) return 'place';
  const about = /\b([\p{L}]{5,}) (?:in|of|for|about|on) (?:the |a |an |your |our )?$/u.exec(before);
  if (about && !SMALL.has(about[1]) && !/(?:ing|ed)$/.test(about[1])) return about[1];
  const noun = /\b(?:the|your|our|a|an|my) ([\p{L}]{4,}) $/u.exec(before);
  if (noun && !SMALL.has(noun[1])) return noun[1];
  const next = /^ ([\p{L}]{4,})/u.exec(after);
  if (it.length < 30 && next && /\b(?:the|your|our|a|an|this) $/.test(before) && !/^(?:with|from|that|which|will|this|have|been|were)$/.test(next[1])) return `kind of ${next[1]}`;
  return it.length > 60 ? 'details' : 'text';
}

/**
 * @param others earlier texts like it  @param people names that are known, such as from the people book
 * @returns [{ from, to, name, kind, options, as, sure }] in the order of the text; those with the same words have the same name
 */
function align(text, others = [], { people = [] } = {}) {
  const all = tokens(text), words = all.filter((t) => !t.space).slice(0, MOST), keys = words.map((t) => low(t.s)), seen = looks(text);
  const changed = new Uint8Array(words.length), variants = words.map(() => []);
  const maps = others.slice(0, 8).map((o) => {
    const other = tokens(o).filter((t) => !t.space).slice(0, MOST), map = pairs(keys, other.map((t) => low(t.s)));
    return { o, other, map, share: map.reduce((n, x) => n + (x >= 0), 0) / Math.max(1, Math.max(words.length, other.length)) };
  }).filter((m) => m.share >= 0.4);
  for (const { map } of maps) map.forEach((x, i) => { if (x < 0) changed[i]++; });
  /** What the other text has in the place of the words i to j of this one. */
  const there = ({ o, other, map }, i, j) => {
    let a = i - 1, b = j + 1;
    while (a >= 0 && map[a] < 0) a--;
    while (b < words.length && map[b] < 0) b++;
    const from = a < 0 ? 0 : map[a] + 1, to = b >= words.length ? other.length - 1 : map[b] - 1;
    return from > to ? '' : o.slice(other[from].from, other[to].to);
  };
  const runs = [];
  for (let i = 0; i < words.length; i++) {
    if (!changed[i]) continue;
    let j = i;
    // One small word or a sign between two changed ones belongs to them: "Miller and Sons", "10:30".
    while (j + 1 < words.length && (changed[j + 1] || (j + 2 < words.length && changed[j + 2] && (/^[-.:'’&/@]$/.test(words[j + 1].s) || (SMALL.has(keys[j + 1]) && /^\p{Lu}|^\d/u.test(words[j + 2].s) && /^\p{Lu}|^\d/u.test(words[j].s)))) ) && !/\n/.test(text.slice(words[j].to, words[j + 1].from))) j++;
    runs.push({ from: words[i].from, to: words[j].to, i, j });
    i = j;
  }
  // Something that is one thing is one gap, though only a part of it differs: the year of a date, the last name.
  const found = [];
  for (const r of runs) {
    const s = bare(text.slice(r.from, r.to));
    if (!s) continue;
    r.from += text.slice(r.from, r.to).indexOf(s);
    r.to = r.from + s.length;
    const cover = seen.filter((x) => x.from < r.to && x.to > r.from);
    if (cover.length) {
      for (const x of cover) if (!found.some((f) => f.from === x.from)) found.push({ ...x, i: r.i, j: r.j, sure: 0.95 });
      // Words beside it that change as well: "on Monday, October 13 at noon" is a date and more.
      let at = r.from;
      for (const x of [...cover, { from: r.to, to: r.to }]) { const part = bare(text.slice(at, Math.max(at, x.from))); if (part.length > 2 && !/^(?:and|the|at|on|by|for|to)$/i.test(part)) { const from = text.indexOf(part, at); found.push({ from, to: from + part.length, kind: 'text', i: r.i, j: r.j, sure: 0.7 }); } at = Math.max(at, x.to); }
      continue;
    }
    found.push({ ...r, kind: 'text', sure: 0.85 });
  }
  // What nobody has compared: only what changes nearly always, or what every one of the others has as well but would be old by now.
  if (!maps.length) for (const x of seen) found.push({ ...x, sure: 0.6 });
  else {
    const hello = seen.find((x) => x.hello);
    if (hello && !found.some((f) => f.from < hello.to && f.to > hello.from)) found.push({ ...hello, sure: 0.5 });
  }
  const known = new Set(people.flatMap((p) => [p, ...String(p).split(' ')]).map((s) => low(s))), out = [];
  for (const f of found.sort((a, b) => a.from - b.from)) {
    if (out.some((o) => f.from < o.to && f.to > o.from)) continue;
    const it = text.slice(f.from, f.to), said = f.i == null ? [] : maps.map((m) => bare(there(m, f.i, f.j))), kinds = [it, ...said.filter(Boolean)];
    let kind = f.kind;
    if (kind === 'text') {
      if (kinds.every((s) => readDate(s))) kind = 'date';
      else if (kinds.every((s) => /^\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]+){0,2}$/u.test(s)) && (kinds.some((s) => known.has(low(s)) || known.has(low(s.split(' ')[0]))) || (/\b(?:my colleague|contact|ask for|speak to|talk to|call|meet|regards,?|cheers,?|Mr\.?|Mrs\.?|Ms\.?|Dr\.?|(?:contact|customer|name|attn\.?|attention|signed|author|guest)(?: name)?:)\s*$/i.test(text.slice(Math.max(0, f.from - 24), f.from))))) kind = 'person';
      else if (kinds.every((s) => readAmount(s) !== null && /^[^\p{L}]*$/u.test(s) && !/:/.test(s)) && /\b(?:total|price|fee|rent|deposit|amount|cost)\b[^.\n]{0,24}$/i.test(text.slice(Math.max(0, f.from - 40), f.from))) kind = 'amount';
    }
    const values = [...new Set(kinds.map((s) => s.trim()))];
    const g = { from: f.from, to: f.to, kind, options: [], as: ['date', 'amount'].includes(kind) ? it : '', sure: f.sure, was: values.slice(0, 6) };
    // The same few words again and again are a choice.
    if (kind === 'text' && kinds.length >= 4 && values.length >= 2 && values.length <= Math.max(2, Math.floor(kinds.length / 2)) && values.every((v) => v.length < 60)) Object.assign(g, { kind: 'choice', options: values });
    g.long = kind === 'text' && it.length > 80;
    g.name = nameOf(text, { ...f, kind });
    out.push(g);
  }
  // The same words are the same gap, also where the comparison has not seen them; other words with that name get a number.
  const names = new Map();
  for (const g of out) {
    const it = low(text.slice(g.from, g.to)), twin = out.find((o) => o !== g && o.done && low(text.slice(o.from, o.to)) === it);
    if (twin) { g.name = twin.name; g.done = true; continue; }
    const n = (names.get(g.name) || 0) + 1;
    names.set(g.name, n);
    if (n > 1) g.name = `${g.name} ${n}`;
    g.done = true;
  }
  for (const g of [...out]) {
    const it = text.slice(g.from, g.to);
    if (it.length < 4 || (!/^\p{Lu}|\d{3}/u.test(it) && it.length < 8)) continue;
    for (let i = text.indexOf(it); i >= 0; i = text.indexOf(it, i + it.length)) if (!out.some((o) => i < o.to && i + it.length > o.from) && !/[\p{L}\p{N}]/u.test(text[i - 1] || '') && !/[\p{L}\p{N}]/u.test(text[i + it.length] || '')) out.push({ ...g, from: i, to: i + it.length });
  }
  return out.map(({ done, ...g }) => g).sort((a, b) => a.from - b.from);
}

/** A date that always lies as far behind the day of writing: "in two weeks". @param pairs [[date in the text, day it was written]] */
function distance(all) {
  const days = all.map(([a, b]) => Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5));
  if (days.length < 2 || Math.max(...days) - Math.min(...days) > 1) return '';
  const n = [...days].sort((a, b) => a - b)[days.length >> 1], word = (k) => ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][k] || String(k);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n < 2 || n > 120) return '';
  return n % 7 === 0 ? `in ${word(n / 7)} ${n === 7 ? 'week' : 'weeks'}` : `in ${word(n)} days`;
}

/** The text with ‹gaps› in the places of what changes. */
function put(text, gaps, write) {
  let out = '', at = 0;
  for (const g of [...gaps].sort((a, b) => a.from - b.from)) { if (g.from < at) continue; out += text.slice(at, g.from) + write(g); at = g.to; }
  return out + text.slice(at);
}

module.exports = { align, looks, distance, put, pairs, tokens };
