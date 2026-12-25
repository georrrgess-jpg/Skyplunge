'use strict';
// From words with their places to text as one would read it: columns one after the other,
// lines that belong together joined to paragraphs, rows of a table kept as rows.

const { mend } = require('./mend');

const middle = (list, or = 0) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : or);
const BROAD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u, BROAD_START = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const glue = (a, b) => (a && b ? a + (BROAD.test(a) && BROAD_START.test(b) ? '' : ' ') + b : a || b); // no spaces between the signs of Chinese and Japanese
const BULLET = /^(?:[•▪◦‣*·–—-]\s|\(?\d{1,3}[.)]\s|\(?[a-z][.)]\s|[☐☑☒✓]\s)/iu;

function bound(list) {
  const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
  return { x, y, w: Math.max(...list.map((b) => b.x + b.w)) - x, h: Math.max(...list.map((b) => b.y + b.h)) - y };
}

// How far letters reach over and under the line they stand on, as shares of the size of the type. A word without
// a tall letter is a third lower than its neighbour, and "a" and "A" of one line must not look like two sizes.
const TALL = /[\p{Lu}\p{N}bdfhijklt|$€£%&()[\]{}/@•]/u, DEEP = /[gjpqyçQ,;()[\]{}|/@$]/, FLAT = /^[-–—=_.,:;·•*'"“”‘’~]+$/;
const reach = (t) => [TALL.test(t) || BROAD.test(t) ? 0.72 : 0.53, DEEP.test(t) || BROAD.test(t) ? 0.21 : 0];
/** What a word says about its line: where it stands, and how large its type is. */
function stand(b) {
  if (stands.has(b)) return stands.get(b);
  const [up, down] = reach(b.text), out = FLAT.test(b.text) ? { foot: b.y + b.h / 2, size: 0 } : { foot: b.y + (b.h * up) / (up + down), size: b.h / (up + down) };
  stands.set(b, out);
  return out;
}
const stands = new WeakMap(); // a screen has thousands of words, and each is asked about several times

/**
 * A page that was put in crooked is set straight: only where the words are, not the picture.
 * How crooked is measured here. The reader tells an angle as well, but its places are mostly straight already.
 */
function straighten({ lines, w, h }) {
  const slopes = lines.filter((l) => l.length > 2).map((l) => {
    const [a, b] = [l[0], l.at(-1)], p = stand(a), q = stand(b);
    return p.size && q.size ? Math.atan2(q.foot - p.foot, b.x + b.w / 2 - a.x - a.w / 2) : NaN;
  }).filter((s) => Math.abs(s) < 0.6);
  const a = -(slopes.length > 2 || lines.length < 5 ? middle(slopes) : lean(lines.flat()));
  if (Math.abs(a) < 0.008) return lines;
  const cos = Math.cos(a), sin = Math.sin(a);
  return lines.map((line) => line.map((b) => {
    const x = b.x + b.w / 2 - w / 2, y = b.y + b.h / 2 - h / 2;
    return { ...b, x: x * cos - y * sin + w / 2 - b.w / 2, y: x * sin + y * cos + h / 2 - b.h / 2 };
  }));
}
/** The same for a page of short pieces, as of a table: at the right angle they stand on few lines. */
function lean(words) {
  const all = words.map((b) => ({ x: b.x + b.w / 2, ...stand(b) })).filter((b) => b.size), bin = middle(all.map((b) => b.size), 12) * 0.3;
  if (all.length < 6) return 0;
  const even = (a) => {
    const on = new Map(), s = Math.sin(a), c = Math.cos(a);
    for (const b of all) for (const half of [0, 0.5]) {
      const k = `${half} ${Math.floor((b.foot * c - b.x * s) / bin + half)}`;
      on.set(k, (on.get(k) || 0) + 1);
    }
    return [...on.values()].reduce((n, v) => n + v * v, 0);
  };
  let best = 0, most = even(0) * 1.15;
  for (let d = -20; d <= 20; d += 0.25) {
    const n = even((d * Math.PI) / 180);
    if (n > most) (most = n), (best = (d * Math.PI) / 180);
  }
  return best;
}

/**
 * The empty lanes between columns that stand close together. A gap in one line is a space; the same gap in four lines
 * one below the other is none. @returns gaps, as `${line} ${word}` before which a new run begins
 */
function gutters(lines) {
  const sorted = lines.map((l) => [...l].sort((a, b) => a.x - b.x)), space = middle(sorted.flatMap((l) => l.slice(1).map((b, k) => b.x - l[k].x - l[k].w))); // type of one width has wide spaces
  const all = sorted.map((words, i) => {
    const size = middle(words.map((b) => stand(b).size).filter(Boolean), 12), gaps = [];
    words.forEach((b, k) => k && b.x - words[k - 1].x - words[k - 1].w > Math.max(size * 0.42, space * 1.4) && gaps.push({ from: words[k - 1].x + words[k - 1].w, to: b.x, key: `${i} ${b.x}` }));
    return { gaps, size, foot: middle(words.map((b) => stand(b).foot)) };
  }).sort((a, b) => a.foot - b.foot), cuts = new Set();
  let open = [];
  const close = (g) => g.keys.length > 3 && g.keys.forEach((k) => cuts.add(k));
  for (const line of all) {
    const next = [];
    for (const gap of line.gaps) {
      const g = open.find((o) => !o.used && Math.min(o.to, gap.to) - Math.max(o.from, gap.from) > line.size * 0.4 && line.foot - o.foot < line.size * 2.6);
      if (g) (g.used = true), next.push({ from: Math.max(g.from, gap.from), to: Math.min(g.to, gap.to), foot: line.foot, keys: [...g.keys, gap.key] });
      else next.push({ from: gap.from, to: gap.to, foot: line.foot, keys: [gap.key] });
    }
    for (const o of open) if (!o.used) line.foot - o.foot > line.size * 0.5 ? close(o) : next.push(o); // lines at one height
    open = next.map((o) => ({ ...o, used: false }));
  }
  open.forEach(close);
  return cuts;
}

/** Runs of words with no wide gap in them. The reader takes what stands in one line for a line, over the gap between two columns as well. */
function runs(lines) {
  const out = [], cuts = gutters(lines);
  lines.forEach((line, i) => {
    const words = [...line].sort((a, b) => a.x - b.x), high = middle(words.map((b) => b.h), 1);
    // The words of what is read from right to left come in their own order.
    const back = line.length > 1 && line[0].x > line.at(-1).x;
    let now = [];
    const close = () => {
      if (!now.length) return;
      const about = now.map(stand), sizes = about.map((s) => s.size).filter(Boolean), box = bound(now);
      out.push({ ...box, line: i, size: middle(sizes, box.h), foot: sizes.length ? middle(about.filter((s) => s.size).map((s) => s.foot)) : box.y + box.h / 2 + 4, first: now[0].w, words: now, text: (back ? [...now].reverse() : now).reduce((t, b) => glue(t, b.text), '') });
    };
    for (const b of words) {
      const last = now.at(-1);
      if (last && (b.x - (last.x + last.w) > Math.max(high * 1.7, 14) || cuts.has(`${i} ${b.x}`)) && !(now.length === 1 && BULLET.test(`${last.text} `))) close(), (now = []);
      now.push(b);
    }
    close();
  });
  return out;
}

/** Runs side by side, from top to bottom: what stands on one line, however tall its letters are. */
function rowsOf(list) {
  const rows = [];
  for (const b of [...list].sort((p, q) => p.foot - q.foot)) {
    // Boxes are now and then too tall, so what the reader told as one line may stand a little further apart.
    const row = rows.findLast((r) => Math.abs(r.foot - b.foot) < Math.min(r.size, b.size) * 0.45 || (Math.abs(r.foot - b.foot) < Math.min(r.size, b.size) * 0.9 && r.list.some((o) => o.line === b.line)));
    if (row) row.list.push(b), (row.foot = (row.foot * (row.list.length - 1) + b.foot) / row.list.length), (row.size = Math.max(row.size, b.size));
    else rows.push({ foot: b.foot, size: b.size, list: [b] });
  }
  rows.forEach((r) => (r.list.sort((p, q) => p.x - q.x), Object.assign(r, { y: Math.min(...r.list.map((b) => b.y)), end: Math.max(...r.list.map((b) => b.y + b.h)) })));
  return rows.sort((p, q) => p.foot - q.foot);
}

/** The breadths that are taken, from left to right, with some more things put in. What stands closer than a small gap is one. */
function taken(spans, list, high) {
  const out = [];
  for (const s of [...spans, ...list.map((b) => ({ from: b.x, to: b.x + b.w }))].sort((p, q) => p.from - q.from)) {
    const last = out.at(-1);
    if (last && s.from - last.to <= high * 0.45) last.to = Math.max(last.to, s.to);
    else out.push({ ...s });
  }
  return out;
}
const between = (spans) => spans.slice(1).map((s, i) => (s.from + spans[i].to) / 2);
/** The empty lanes from top to bottom of a group. @returns where to cut */
const lanes = (list, high) => between(taken([], list, high));
const column = (b, cuts) => cuts.filter((c) => b.x + b.w / 2 >= c).length;
/** Where two things stand beside each other that have nothing to do with one another, as an address and the number of an invoice. */
function strangers(list, cuts) {
  if (cuts.length !== 2) return null;
  const wide = cuts.map((_, i) => Math.min(...list.filter((b) => column(b, cuts) === i + 1).map((b) => b.x)) - Math.max(...list.filter((b) => column(b, cuts) === i).map((b) => b.x + b.w)));
  const left = list.filter((b) => column(b, cuts) === 0), values = list.filter((b) => column(b, cuts) === 2);
  return wide[0] > 3 * wide[1] && wide[0] > 6 * middle(list.map((b) => b.size)) && left.some((b) => /\s/.test(b.text)) && values.filter((b) => /\d/.test(b.text)).length > values.length / 2 ? cuts.slice(0, 1) : null;
}
const cutAt = (list, cuts) => [...cuts, 0].map((_, i) => list.filter((b) => column(b, cuts) === i)).filter((l) => l.length);

/** Whether a column is a text that runs on from line to line: long lines, many of which begin in the middle of a sentence. */
function flows(list) {
  if (list.length < 3 || middle(list.map((b) => b.text.length)) < 17) return false;
  return list.filter((b) => /^\p{Ll}/u.test(b.text) || BROAD.test(b.text)).length >= list.length * 0.3 || middle(list.map((b) => b.text.length)) > 34;
}
/** Short things that stand in rows: a table, a form, a receipt. Two columns of an article are not. */
function isTable(columns, rows) {
  if (rows.filter((r) => r.list.length > 1).length < rows.length * 0.6 && !wraps(rows)) return false;
  return columns.filter(flows).length < 2;
}
/** Cells that go on below themselves: such a line begins in no first column and is closer to the one above. */
const wraps = (rows) => rows.length > 2 && rows.filter((r) => r.list.length > 1).length >= rows.length * 0.45 && rows.every((r, i) => r.list.length > 1 || (i && /^\p{Ll}/u.test(r.list[0].text) && r.list[0].x > rows[i - 1].list[0].x + r.size));

/** The rows of a group in bands: what goes over the whole width, and what stands side by side in the same lanes. */
function bands(rows, high) {
  const out = [];
  for (const row of rows) {
    const now = out.at(-1), side = row.list.length > 1;
    if (now?.side) {
      const spans = taken(now.spans, row.list, high), cuts = between(spans), far = row.foot - now.rows.at(-1).foot > Math.max(4.5 * high, 3 * (now.step || Infinity));
      // A row without a second cell belongs to it when it keeps to one lane, and stands no further down than the others.
      if (!far && cuts.length >= now.cuts.length && (side || now.rows.length > 1 || row.foot - now.rows.at(-1).foot < high * 2.2) && (side || row.list[0].w < (now.right - now.x) * 0.6)) {
        now.step = now.step ? Math.min(now.step, row.foot - now.rows.at(-1).foot) : row.foot - now.rows.at(-1).foot;
        Object.assign(now, { spans, cuts, x: Math.min(now.x, row.list[0].x), right: Math.max(now.right, ...row.list.map((b) => b.x + b.w)) });
        now.rows.push(row), now.list.push(...row.list);
        continue;
      }
    } else if (now && !side) {
      now.rows.push(row), now.list.push(...row.list);
      continue;
    }
    const spans = taken([], row.list, high);
    out.push({ side, rows: [row], list: [...row.list], spans, cuts: side ? between(spans) : [], x: row.list[0].x, right: row.list.at(-1).x + row.list.at(-1).w });
  }
  return out;
}

/** Of several lanes the one that parts more than the others: wide, and with lines on both sides that do not stand beside each other. */
function widest(list, cuts, rows) {
  const parts = cuts.map((c) => {
    const over = (b) => b.x + b.w / 2 >= c, right = list.filter(over), left = list.filter((b) => !over(b)), both = rows.filter((r) => r.list.some(over) && !r.list.every(over)).length;
    return { c, worth: (Math.min(...right.map((b) => b.x)) - Math.max(...left.map((b) => b.x + b.w))) * (1.3 - both / rows.length) };
  });
  return parts.reduce((a, b) => (b.worth > a.worth ? b : a)).c;
}

/** Splits a group into parts that are read one after the other. */
function order(list, high, deep = 0) {
  if (list.length < 2 || deep > 12) return [{ list }];
  const rows = rowsOf(list), cuts = lanes(list, high), whole = cuts.length && cutAt(list, cuts);
  const parts = bands(rows, high), grid = parts.length > 1 && parts.some((p) => p.rows.length > 2 && p.cuts.length > cuts.length && isTable(cutAt(p.list, p.cuts), p.rows));
  // Lanes from top to bottom, and no table: columns, which may stand on lines of their own.
  if (whole && !grid && whole.length > 1 && !isTable(whole, rows) && whole.every((c) => rowsOf(c).length > 1 || whole.length === 2)) return cutAt(list, [widest(list, cuts, rows)]).flatMap((c) => order(c, high, deep + 1));
  if (parts.length === 1) {
    if (!parts[0].side) return [{ list }];
    const two = strangers(list, parts[0].cuts);
    if (two) return cutAt(list, two).flatMap((c) => order(c, high, deep + 1));
    const columns = cutAt(list, parts[0].cuts);
    // A first or last row with a cell of its own kind is no part of the table: the date and the hour over a receipt.
    const odd = rows.length > 4 && columns.length > 2 && [rows[0], rows.at(-1)].find((r) => columns.some((c) => c.length === 1 && r.list.includes(c[0])));
    if (odd) return (odd === rows[0] ? [[odd], rows.slice(1)] : [rows.slice(0, -1), [odd]]).flatMap((g) => order(g.flatMap((r) => r.list), high, deep + 1));
    return columns.length < 2 || isTable(columns, rows) ? [{ list, table: parts[0].cuts }] : columns.flatMap((c) => order(c, high, deep + 1));
  }
  return parts.flatMap((p) => order(p.list, high, deep + 1));
}

const LOW = /^\p{Ll}[\p{L}'’-]*[,.;:!?)]*(?:\s|$)/u; // the middle of a sentence, and no address
const DOT = /^(?:[•▪◦‣«»°¤¢©®►▶*]|[eo](?= \p{Lu}))\s+(?=\p{L})/u;
const CUT = /\p{L}[-\u00ad]$/u;
// "well-" and "known" are one word with its line, "instru-" and "ments" are not.
const KEEPS = /(?:^|[\s(])(?:well|self|non|half|high|low|long|short|ex|all|co|pre|post|anti|multi|semi|cross|part|full|re|e|x|mid|user|open|old|new|[a-z]|[\w]+-[\w]+)-$/iu;
/** Two lines of a paragraph as one. */
const join = (a, b) => (CUT.test(a) && /^\p{Ll}/u.test(b) ? (KEEPS.test(a) ? a + b : a.slice(0, -1) + b) : glue(a, b));

/** The lines of one column as paragraphs. @returns [{ text, size, y, head }] */
function paragraphs(list, usual) {
  const rows = rowsOf(list).map((r) => ({ ...bound(r.list), foot: r.foot, size: middle(r.list.map((b) => b.size)), first: r.list[0].first, words: r.list.flatMap((b) => b.words), text: r.list.reduce((t, b) => glue(t, b.text), '') }));
  // The dots before the things of a list are read as all sorts of signs.
  const dots = rows.filter((r) => DOT.test(r.text));
  if (dots.length > 1) for (const r of dots) r.text = r.text.replace(DOT, '• ');
  const left = Math.min(...rows.map((r) => r.x)), right = Math.max(...rows.map((r) => r.x + r.w)), wide = right - left;
  // Short lines that all begin anew are a list of things, not a text.
  const prose = rows.slice(1).some((r) => LOW.test(r.text)) || middle(rows.map((r) => r.text.length)) > 40 || rows.some((r) => BROAD.test(r.text));
  const steps = rows.slice(1).map((r, i) => (r.foot - rows[i].foot) / ((r.size + rows[i].size) / 2)), step = Math.min(middle(steps, 1.4), 2.7);
  const out = [];
  rows.forEach((r, i) => {
    const last = rows[i - 1], p = out.at(-1), many = (t) => (t.match(/[\p{L}\p{N}]/gu) || []).length > 2;
    const apart = !last || steps[i - 1] > Math.max(step * 1.3, step + 0.3) || (Math.max(r.size / last.size, last.size / r.size) > 1.28 && many(r.text) && many(last.text)) || BULLET.test(r.text);
    if (apart) return void out.push({ text: r.text, size: r.size, y: r.y, lines: 1, words: r.words });
    // Whoever wrote it began a new line where the next word would still have had room.
    const room = right - (last.x + last.w) - last.size * 0.25 - r.first, ends = /[.!?:;{}]$/.test(last.text), low = LOW.test(r.text);
    const on = prose && last.text.length > 12 && !(ends && r.w < wide * 0.5 && !low) && (room < last.size * 0.4 || (low && /[\p{L},-]$/u.test(last.text) && last.w > wide * 0.55 && room < wide * 0.3));
    p.text = on ? join(p.text, r.text) : `${p.text}\n${r.text}`;
    p.lines++;
    p.words = p.words.concat(r.words);
  });
  return out.map((p) => ({ ...p, head: p.size > usual * 1.28 && p.lines < 3 && p.text.length < 100 }));
}

/** The rows of a table, their cells apart by a tab. What a cell has below itself belongs to it. */
function cells(list, cuts) {
  const rows = rowsOf(list), firm = rows.filter((r) => column(r.list[0], cuts) === 0), steps = firm.slice(1).map((r, i) => r.foot - firm[i].foot), usual = middle(steps), size = middle(rows.map((r) => r.size)), out = [];
  rows.forEach((r, i) => {
    const row = Array(cuts.length + 1).fill('');
    for (const b of r.list) row[column(b, cuts)] = glue(row[column(b, cuts)], b.text);
    const last = out.at(-1), near = i && r.foot - rows[i - 1].foot;
    const more = last && !row[0] && near < usual * 0.75 && row.every((t, c) => !t || last.row[c].length > 8);
    if (more) row.forEach((t, c) => t && (last.row[c] = join(last.row[c], t))), last.words.push(...r.list.flatMap((b) => b.words));
    else out.push({ row, words: r.list.flatMap((b) => b.words), gap: !!last && near > Math.max((usual || near) * 1.55, size * 2.2) });
  });
  return out.map(({ row, words, gap }) => ({ text: row.join('\t').replace(gap ? /^\t+|\t+$/g : /\t+$/, ''), head: false, row: true, gap, words }));
}

/**
 * @param read { w, h, lines } from the recogniser
 * @param only a part of the picture, { x, y, w, h }
 * @returns { blocks: [{ text, head, row }], text, unsure, doubts } where the cells of a row are apart by a tab; `unsure` are words that
 *   two readings did not agree on, `doubts` account numbers whose check digits do not fit
 */
function layout(read, { only } = {}) {
  const inside = (b) => !only || (b.x + b.w / 2 >= only.x && b.x + b.w / 2 < only.x + only.w && b.y + b.h / 2 >= only.y && b.y + b.h / 2 < only.y + only.h);
  const list = runs(straighten(read).map((l) => l.filter(inside)).filter((l) => l.length)).filter((b) => b.text.trim());
  if (!list.length) return { blocks: [], text: '', unsure: [], doubts: [] };
  const usual = middle(list.flatMap((b) => Array(Math.ceil(b.text.length / 5)).fill(b.size)), 10), found = [];
  for (const part of order(list, usual)) {
    const now = part.table ? cells(part.list, part.table) : paragraphs(part.list, usual);
    if (part.table && found.at(-1)?.row) now[0].gap = true;
    found.push(...now);
  }
  // A sign that stands all alone is an arrow or a speck.
  const kept = found.filter((b) => b.row || /[\p{L}\p{N}$€£%]/u.test(b.text) || b.text.length > 3), unsure = [], doubts = [], english = !read.lang || /^en/i.test(read.lang);
  const blocks = kept.map(({ text: was, head, row, gap, words = [] }) => {
    const { text, doubts: wrong } = mend(was, { english });
    doubts.push(...wrong);
    for (const w of words) if (w.unsure && text.includes(w.text)) unsure.push(w.text);
    return { text, head, ...(row ? { row } : {}), ...(gap ? { gap } : {}) };
  });
  const text = blocks.reduce((t, b, i) => t + (i ? (b.row && blocks[i - 1].row && !b.gap ? '\n' : '\n\n') : '') + b.text, '');
  return { blocks, text, unsure: [...new Set(unsure)], doubts };
}

/** Whether it says anything: the leaves of a tree are read as letters too. */
function worth(text) {
  const all = text.split(/\s+/).filter(Boolean), words = all.filter((w) => /^\p{P}*\p{L}[\p{Ll}\p{Lo}]{2,}\p{P}*$/u.test(w) || /^\p{P}*\p{Lu}{3,}\p{P}*$/u.test(w) || BROAD.test(w));
  return words.length >= 3 && words.length >= all.length * 0.35;
}

module.exports = { layout, worth };
