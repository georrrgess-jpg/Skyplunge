'use strict';
// What belongs together in a text that is being typed: whole sentences, headings, points of a list, tables. The live
// typing changes its mind only between two of these, never in the middle of one. And how the new words are fitted in
// behind those that stand there already, so that nobody sees the seam.
const { sentences } = require('../text/demands');

const HEAD = /^\s{0,3}#{1,6}\s/, ITEM = /^\s*(?:[-*•◦▪+]|\(?\d{1,3}[.)])\s+\S/, ROW = /^\s*\|/, FENCE = /^\s*```/;
const END = /[.!?…:;][*_"”’')\]]*$/, ENDS = /[.!?…][*_"”’')\]]*$/;
const PART = 2400; // letters of a rest from which on it is done in parts at the same time
const FIRST = 500, EACH = 900; // the first part is small, as he is waiting for it

/** Whether every mark that was opened in a piece of a line is closed again. */
function shut(piece) {
  const t = piece.replace(/^\s*[*+-]\s+/, '');
  if ((t.match(/`/g) || []).length % 2) return false;
  const plain = t.replace(/`[^`]*`/g, '');
  if ((plain.match(/\*\*/g) || []).length % 2 || (plain.replace(/\*\*/g, '').match(/\*/g) || []).length % 2) return false;
  return plain.lastIndexOf('[') <= plain.lastIndexOf(']') && !/\]\([^)]*$/.test(plain);
}

/** @returns [{ from, to, kind: 'sentence' | 'heading' | 'item' | 'block' }] without the space between them */
function units(text) {
  const out = [], lines = text.split('\n');
  let at = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], from = at + /^\s*/.exec(line)[0].length, to = at + line.trimEnd().length;
    at += line.length + 1;
    if (!line.trim()) continue;
    if (FENCE.test(line) || ROW.test(line)) {
      const more = FENCE.test(line) ? (k) => !FENCE.test(lines[k - 1]) || k === i + 1 : (k) => ROW.test(lines[k]);
      let end = to;
      while (i + 1 < lines.length && more(i + 1)) (i++, (end = at + lines[i].trimEnd().length), (at += lines[i].length + 1));
      out.push({ from, to: end, kind: 'block' });
    } else if (HEAD.test(line) || ITEM.test(line)) out.push({ from, to, kind: HEAD.test(line) ? 'heading' : 'item' });
    else {
      const base = at - line.length - 1, all = sentences(line), whole = shut(line);
      if (!all.length) out.push({ from, to, kind: 'sentence' });
      // Marks and brackets behind a sentence belong to it, and sentences that are bold together stay together.
      let start = from;
      all.forEach((_, k) => {
        const end = k === all.length - 1 ? to : base + line.slice(0, all[k + 1][0]).trimEnd().length;
        if (end !== to && whole && !shut(text.slice(start, end))) return;
        out.push({ from: start, to: end, kind: 'sentence' });
        start = base + (all[k + 1]?.[0] ?? line.length);
      });
    }
  }
  return out;
}

/** The unit that a place is in, with `begun`: letters of it before that place. Between two of them it is the next one. */
function unitAt(all, at) {
  const i = all.findIndex((u) => u.to > at);
  return i < 0 ? null : { ...all[i], i, begun: Math.max(0, at - all[i].from) };
}

/** The last sentences before a place: what the new words have to go on from. */
function before(text, n = 2, most = 400) {
  const all = units(text).slice(-n);
  return all.length ? text.slice(all[0].from).trim().slice(-most) : '';
}

const wordsOf = (t) => t.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || [];
const bare = (t) => wordsOf(t).join(' ');

/**
 * New words behind those that stand there. A sentence that is said already, and one that lost its capital, are seen here.
 * @param stands what was typed or is certain to be  @param old what it takes the place of
 */
function seam(stands, text, old = '') {
  let t = text.trim();
  const said = units(stands).slice(-2).map((u) => bare(stands.slice(u.from, u.to))).filter((b) => b.length > 8);
  for (let all = units(t); all.length > 1 && said.includes(bare(t.slice(all[0].from, all[0].to))); all = units(t)) t = t.slice(all[1].from);
  if (said.length && bare(t) === said.at(-1) && bare(old).slice(0, 40) !== bare(t).slice(0, 40)) return '';
  const end = stands.trimEnd(), closed = !end || ENDS.test(end) || /\n\s*$/.test(stands) || END.test(end);
  if (closed && (!old.trim() || !/^[*_"“‘'(]*\p{Ll}/u.test(old.trim()))) t = t.replace(/^([*_"“‘'(]*)(\p{Ll})(?!\p{Lu})/u, (_, a, c) => a + c.toUpperCase());
  else if (!closed) {
    const last = wordsOf(end).at(-1), first = /^[\p{L}\p{N}'’]+/u.exec(t)?.[0];
    if (last && first && last === first.toLowerCase() && !/^(?:that|had)$/i.test(first)) t = t.slice(first.length).trimStart();
  }
  return t;
}

const stem = (w) => w.replace(/(?:ing|ed|es|s|e|ly)$/, '');
const EVERY = new Set('the a an and or but so of to in on at by for from with as is are was were be been it its this that these those they them their he she his her we our you your i my not no do does did have has had will would can could there then than if when who which what into out up all one'.split(' '));
const telling = (t) => wordsOf(t).filter((w) => !EVERY.has(w)).map(stem);

/**
 * How much of the old text these new sentences already say, when the rest of them never came. @returns letters of the old text,
 * at the end of one of its units. Numbers and names that are said already are never said again.
 */
function covers(old, given) {
  const all = units(old);
  if (!given.trim() || !all.length) return 0;
  const has = telling(given), numbers = new Set(given.match(/\d[\d.,:]*\d|\d/g) || []);
  let best = 0, score = -Infinity, mine = [];
  all.forEach((u, i) => {
    mine = mine.concat(telling(old.slice(u.from, u.to)));
    const left = [...has];
    let both = 0;
    for (const w of mine) {
      const k = left.indexOf(w);
      if (k >= 0) (both++, left.splice(k, 1));
    }
    const s = (2 * both) / (mine.length + has.length || 1) - Math.abs(Math.log((old.slice(0, u.to).trim().length + 20) / (given.trim().length + 20))) * 0.15;
    if (s > score) (score = s), (best = i + 1);
  });
  while (best < all.length && (old.slice(all[best].from, all[best].to).match(/\d[\d.,:]*\d/g) || []).some((n) => numbers.has(n))) best++;
  return all[best - 1].to;
}

/** A long rest in parts that can be reworded at the same time, each a few whole paragraphs. They join to the same text. */
function portions(text) {
  if (text.length <= PART) return [text];
  const out = [], all = units(text);
  let from = 0;
  for (let i = 0; i + 1 < all.length; i++) {
    const a = all[i], b = all[i + 1], gap = text.slice(a.to, b.from), long = a.to - from;
    const apart = /\n/.test(gap) && !(a.kind === b.kind && a.kind === 'item') && a.kind !== 'heading';
    if (long < (out.length ? EACH : FIRST) || !(apart || (!out.length && a.kind === 'sentence') || long > PART)) continue;
    out.push(text.slice(from, a.to));
    from = a.to;
  }
  out.push(text.slice(from));
  return out;
}

module.exports = { shut, units, unitAt, before, seam, covers, portions, wordsOf, bare, ENDS, ITEM };
