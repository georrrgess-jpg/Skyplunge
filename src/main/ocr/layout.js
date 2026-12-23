'use strict';
// From words with their places to text as one would read it: columns one after the other,
// lines that belong together joined to paragraphs, rows of a table kept as rows.

const middle = (list, or = 0) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : or);
const BROAD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u, BROAD_START = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const glue = (a, b) => (a && b ? a + (BROAD.test(a) && BROAD_START.test(b) ? '' : ' ') + b : a || b); // no spaces between the signs of Chinese and Japanese
const BULLET = /^(?:[•▪◦‣*·–—-]\s|\(?\d{1,3}[.)]\s|\(?[a-z][.)]\s|[☐☑☒✓]\s)/iu;

function bound(list) {
  const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
  return { x, y, w: Math.max(...list.map((b) => b.x + b.w)) - x, h: Math.max(...list.map((b) => b.y + b.h)) - y };
}

/**
 * A page that was put in crooked is set straight: only where the words are, not the picture.
 * How crooked is measured here. The reader tells an angle as well, but its places are mostly straight already.
 */
function straighten({ lines, w, h }) {
  const slopes = lines.filter((l) => l.length > 2).map((l) => {
    const [a, b] = [l[0], l.at(-1)];
    return Math.atan2(b.y + b.h / 2 - a.y - a.h / 2, b.x + b.w / 2 - a.x - a.w / 2);
  }).filter((s) => Math.abs(s) < 0.6);
  const a = -middle(slopes);
  if (Math.abs(a) < 0.008) return lines;
  const cos = Math.cos(a), sin = Math.sin(a);
  return lines.map((line) => line.map((b) => {
    const x = b.x + b.w / 2 - w / 2, y = b.y + b.h / 2 - h / 2;
    return { ...b, x: x * cos - y * sin + w / 2 - b.w / 2, y: x * sin + y * cos + h / 2 - b.h / 2 };
  }));
}

/** Runs of words with no wide gap in them. The reader takes what stands in one line for a line, over the gap between two columns as well. */
function runs(lines) {
  const out = [];
  for (const line of lines) {
    const words = [...line].sort((a, b) => a.x - b.x), high = middle(words.map((b) => b.h), 1);
    // The words of what is read from right to left come in their own order.
    const back = line.length > 1 && line[0].x > line.at(-1).x;
    let now = [];
    const close = () => now.length && out.push({ ...bound(now), size: middle(now.map((b) => b.h)), text: (back ? [...now].reverse() : now).reduce((t, b) => glue(t, b.text), '') });
    for (const b of words) {
      const last = now.at(-1);
      if (last && b.x - (last.x + last.w) > Math.max(high * 1.7, 14)) close(), (now = []);
      now.push(b);
    }
    close();
  }
  return out;
}

/** Runs side by side, from top to bottom. */
function rowsOf(list) {
  const rows = [];
  for (const b of [...list].sort((p, q) => p.y + p.h / 2 - (q.y + q.h / 2))) {
    const mid = b.y + b.h / 2, row = rows.findLast((r) => Math.abs(r.mid - mid) < Math.min(r.h, b.h) * 0.55);
    if (row) row.list.push(b), (row.mid = (row.mid * (row.list.length - 1) + mid) / row.list.length), (row.h = Math.max(row.h, b.h));
    else rows.push({ mid, h: b.h, list: [b] });
  }
  rows.forEach((r) => (r.list.sort((p, q) => p.x - q.x), Object.assign(r, { y: Math.min(...r.list.map((b) => b.y)), end: Math.max(...r.list.map((b) => b.y + b.h)) })));
  return rows.sort((p, q) => p.mid - q.mid);
}

/** The empty lanes from top to bottom of a group. @returns where to cut */
function lanes(list, high) {
  const cuts = [];
  let end = -Infinity;
  for (const b of [...list].sort((p, q) => p.x - q.x)) {
    if (end > -Infinity && b.x - end > high * 1.1) cuts.push((b.x + end) / 2);
    end = Math.max(end, b.x + b.w);
  }
  return cuts;
}
const cutAt = (list, cuts) => [...cuts, Infinity].map((c, i) => list.filter((b) => b.x + b.w / 2 < c && b.x + b.w / 2 >= (cuts[i - 1] ?? -Infinity))).filter((l) => l.length);

/** Short things that stand in rows: a table, a form, a receipt. Two columns of an article are not. */
function isTable(columns) {
  const rows = columns.map(rowsOf), least = rows.reduce((a, b) => (b.length < a.length ? b : a));
  const beside = least.filter((r) => rows.every((c) => c === least || c.some((o) => Math.abs(o.mid - r.mid) < Math.min(o.h, r.h) * 0.6))).length;
  if (beside < least.length * 0.6) return false;
  return columns.some((c) => middle(c.map((b) => b.text.length)) <= 18) || (columns.length > 2 && columns.every((c) => middle(c.map((b) => b.text.length)) <= 28));
}

/** Splits a group into parts that are read one after the other. */
function order(list, high, deep = 0) {
  if (list.length < 2 || deep > 12) return [{ list }];
  const cuts = lanes(list, high);
  if (cuts.length) {
    const columns = cutAt(list, cuts);
    if (isTable(columns)) return [{ list, table: cuts }];
    if (columns.every((c) => rowsOf(c).length > 1)) return columns.flatMap((c) => order(c, high, deep + 1));
  }
  // What goes over the whole width hides the columns below or above it, so it is taken off.
  const rows = rowsOf(list), wide = (r) => r.list.length === 1;
  if (!rows.some((r) => !wide(r))) return [{ list }];
  const some = (from, to) => rows.slice(from, to).flatMap((r) => r.list);
  let best = null;
  for (let i = 0; i < rows.length; i++) {
    if (wide(rows[i]) && i && !best) continue;
    let to = i;
    while (to < rows.length && lanes(some(i, to + 1), high).length) to++;
    if (to - i > (best ? best.to - best.from : 0)) best = { from: i, to };
    if (to > i) i = to - 1;
  }
  if (!best || (best.from === 0 && best.to === rows.length)) return [{ list }];
  const { from, to } = best;
  return [some(0, from), some(from, to), some(to)].filter((p) => p.length).flatMap((p) => order(p, high, deep + 1));
}

/** The lines of one column as paragraphs. @returns [{ text, size, y, head }] */
function paragraphs(list, usual) {
  const rows = rowsOf(list).map((r) => ({ ...bound(r.list), size: middle(r.list.map((b) => b.size)), text: r.list.reduce((t, b) => glue(t, b.text), '') }));
  const left = Math.min(...rows.map((r) => r.x)), right = Math.max(...rows.map((r) => r.x + r.w)), wide = right - left;
  const gap = middle(rows.slice(1).map((r, i) => r.y - (rows[i].y + rows[i].h)).filter((g) => g > -usual), usual * 0.4);
  const out = [];
  rows.forEach((r, i) => {
    const last = rows[i - 1], p = out.at(-1);
    const apart = !last || r.y - (last.y + last.h) > Math.max(gap * 1.8, gap + usual * 0.35) || Math.max(r.size / last.size, last.size / r.size) > 1.35 || BULLET.test(r.text);
    // A line that stops well before the edge was ended by whoever wrote it.
    const full = last && last.x + last.w > right - Math.max(wide * 0.16, usual * 3) && last.text.length > 24 && !(/[.!?:]$/.test(last.text) && r.w < wide * 0.5);
    if (apart) return void out.push({ text: r.text, size: r.size, y: r.y, lines: 1 });
    if (full && /\p{L}[-\u00ad]$/u.test(p.text) && /^\p{Ll}/u.test(r.text)) p.text = p.text.slice(0, -1) + r.text;
    else p.text = full ? glue(p.text, r.text) : `${p.text}\n${r.text}`;
    p.lines++;
  });
  return out.map((p) => ({ ...p, head: p.size > usual * 1.35 && p.lines < 3 && p.text.length < 100 }));
}

/**
 * @param read { w, h, lines } from the recogniser
 * @param only a part of the picture, { x, y, w, h }
 * @returns { blocks: [{ text, head, row }], text } where the cells of a row are apart by a tab
 */
function layout(read, { only } = {}) {
  const inside = (b) => !only || (b.x + b.w / 2 >= only.x && b.x + b.w / 2 < only.x + only.w && b.y + b.h / 2 >= only.y && b.y + b.h / 2 < only.y + only.h);
  const list = runs(straighten(read).map((l) => l.filter(inside)).filter((l) => l.length)).filter((b) => b.text.trim());
  if (!list.length) return { blocks: [], text: '' };
  const usual = middle(list.flatMap((b) => Array(Math.ceil(b.text.length / 5)).fill(b.size)), 10), blocks = [];
  for (const part of order(list, usual)) {
    if (part.table) {
      const rows = rowsOf(part.list).map((r) => ({ text: [...part.table, Infinity].map((c, i) => r.list.filter((b) => b.x + b.w / 2 < c && b.x + b.w / 2 >= (part.table[i - 1] ?? -Infinity)).reduce((t, b) => glue(t, b.text), '')).join('\t').replace(/\t+$/, ''), head: false, row: true }));
      blocks.push(...rows);
    } else blocks.push(...paragraphs(part.list, usual).map(({ text, head }) => ({ text, head })));
  }
  const text = blocks.reduce((t, b, i) => t + (i ? (b.row && blocks[i - 1].row ? '\n' : '\n\n') : '') + b.text, '');
  return { blocks, text };
}

/** Whether it says anything: the leaves of a tree are read as letters too. */
function worth(text) {
  const all = text.split(/\s+/).filter(Boolean), words = all.filter((w) => /^\p{P}*\p{L}[\p{Ll}\p{Lo}]{2,}\p{P}*$/u.test(w) || /^\p{P}*\p{Lu}{3,}\p{P}*$/u.test(w) || BROAD.test(w));
  return words.length >= 3 && words.length >= all.length * 0.35;
}

module.exports = { layout, worth };
