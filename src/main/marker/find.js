'use strict';
// Finds sentences again in what the text recognition of Windows has read from a window. It reads single words with their
// places, makes mistakes, and sees only a part of the text. All in the pixels of one picture.

const word = (s) => String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const rect = ({ x, y, w, h }) => ({ x, y, w, h });
const union = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The words as rows, a wide gap begins another column, and the rows of a column below each other: [[row, …], …]. */
function columns(lines, frame, masks = []) {
  const rows = [];
  for (const line of lines) {
    let row = null;
    for (const b of Array.isArray(line) ? line : []) {
      if (!b?.text || ![b.x, b.y, b.w, b.h].every(Number.isFinite) || b.w <= 0 || b.h <= 0 || b.x < 0 || b.y < 0 || b.x + b.w > frame.w + 1 || b.y + b.h > frame.h + 1 || masks.some((m) => over(m, b))) { row = null; continue; }
      if (row && b.x - row.x - row.w > 2.3 * b.h) row = null;
      if (!row) rows.push(row = { ...rect(b), words: [] });
      else Object.assign(row, union(row, b));
      row.words.push(b);
    }
  }
  rows.sort((a, b) => a.y - b.y || a.x - b.x);
  const left = new Set(rows), out = [];
  for (const first of rows) {
    if (!left.delete(first)) continue;
    const list = [first];
    for (let at = first; ;) {
      const next = [...left].filter((r) => r.y > at.y + at.h * 0.4 && r.y < at.y + at.h * 3.4 && Math.min(r.x + r.w, at.x + at.w) - Math.max(r.x, at.x) > Math.min(r.w, at.w) * 0.5).sort((a, b) => a.y - b.y)[0];
      if (!next) break;
      left.delete(next);
      list.push(next);
      at = next;
    }
    out.push(list);
  }
  return out;
}

/** What is on the screen as paragraphs, when the program does not tell its text. Menus and buttons do not count as text. */
function paragraphs(cols) {
  const blocks = [];
  for (const rows of cols) {
    const high = [...rows].sort((a, b) => a.h - b.h)[rows.length >> 1].h;
    let now = null, before = null;
    for (const r of rows) {
      const text = r.words.map((w) => w.text).join(' ');
      if (!now || r.y - before.y > Math.max(before.h, r.h) * 2.1 || Math.abs(r.h - before.h) > high * 0.45) blocks.push(now = { text: '', rows: 0 });
      now.text = /\p{L}-$/u.test(now.text) && /^\p{Ll}/u.test(text) ? now.text.slice(0, -1) + text : now.text + (now.text && ' ') + text;
      now.rows++;
      before = r;
    }
  }
  return blocks.map(({ text, rows }) => ({ kind: rows < 2 && (text.split(' ').length < 7 || !/[.!?:;]["”’)]*$/.test(text)) ? 'h' : 'p', text }));
}

/** @param sentences [{ n, text }]  @returns Map n -> [boxes, one for each line, with where that line begins as `left`] of those that can be seen, at least in part */
function locate(sentences, cols) {
  const stream = [], places = new Map(), out = new Map(), taken = new Set();
  for (const rows of cols) for (const row of rows) for (const b of row.words) {
    const w = word(b.text);
    if (w) stream.push({ w, b, row });
  }
  // A word that is cut in two at the end of a line is read as two.
  stream.forEach(({ w }, i) => (places.get(w) || places.set(w, []).get(w)).push(i));
  for (const { n, text } of sentences) {
    const want = text.split(/\s+/).map(word).filter(Boolean), votes = new Map();
    want.forEach((w, j) => { const at = places.get(w); if (at && at.length < 60) for (const i of at) votes.set(i - j, (votes.get(i - j) || 0) + 1 / at.length); });
    let best = null;
    for (const [shift] of [...votes].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
      // Along this shift, and a little beside it: recognition joins words and cuts them.
      const hits = [];
      let slip = 0;
      for (let j = 0; j < want.length; j++) for (const d of [0, 1, -1, 2, -2]) {
        const i = j + shift + slip + d;
        if (stream[i]?.w !== want[j] || (hits.length && i <= hits.at(-1)[1])) continue;
        hits.push([j, i]);
        slip += d;
        break;
      }
      if (!best || hits.length > best.length) best = hits;
    }
    if (!best?.length) continue;
    const [j0, i0] = best[0], [j1, i1] = best.at(-1), seen = j1 - j0 + 1;
    // Only a part may be there: then it must end where the text on the screen ends.
    const whole = seen >= want.length - 2, cut = i0 - j0 <= 1 || i1 + (want.length - 1 - j1) >= stream.length - 2;
    if (best.length < Math.min(4, want.length) || best.length < seen * 0.6 || !(whole || cut || best.length >= want.length * 0.6)) continue;
    const from = Math.max(0, i0 - (j0 < 3 ? j0 : 0)), to = Math.min(stream.length - 1, i1 + (want.length - 1 - j1 < 3 ? want.length - 1 - j1 : 0)), rows = new Map();
    for (let i = from; i <= to; i++) {
      if (taken.has(i)) continue;
      taken.add(i);
      const { row, b } = stream[i];
      rows.set(row, { ...(rows.has(row) ? union(rows.get(row), b) : rect(b)), left: row.x });
    }
    if (rows.size) out.set(n, [...rows.values()]);
  }
  return out;
}

/** Whether these words stand on something dark. */
function dark(frame, b) {
  let sum = 0, count = 0;
  const { bits, w, h } = frame;
  for (let y = Math.max(0, Math.round(b.y - 1)); y < Math.min(h, b.y + b.h + 1); y += 3) for (let x = Math.max(0, Math.round(b.x)); x < Math.min(w, b.x + b.w); x += 5) {
    const i = (y * w + x) * 4;
    sum += bits[i] * 0.11 + bits[i + 1] * 0.59 + bits[i + 2] * 0.3;
    count++;
  }
  return count > 0 && sum / count < 128;
}

module.exports = { columns, paragraphs, locate, dark };
