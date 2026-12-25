'use strict';
// Finds the tables on the pages of a PDF, which knows nothing of tables but only where each word stands:
// words on one height are a row, and what stands below each other all the way down is a column.

/** Words that stand close together are one cell. @param items [{ s, x, y, w, h }], y from the top @returns [{ y, h, cells: [{ s, x, end }] }] */
function lines(items) {
  const rows = [];
  for (const it of items.filter((i) => i.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const near = rows.slice(-6).find((r) => Math.abs(r.y - it.y) < Math.max(2, Math.min(r.h, it.h || r.h) * 0.45));
    if (near) near.items.push(it);
    else rows.push({ y: it.y, h: it.h || 10, items: [it] });
  }
  return rows.map((r) => {
    const cells = [];
    for (const it of r.items.sort((a, b) => a.x - b.x)) {
      const c = cells.at(-1), gap = c ? it.x - c.end : 0, em = it.h || r.h;
      if (c && gap < em * 0.6) (c.s += `${gap > em * 0.14 && !/\s$/.test(c.s) && !/^\s/.test(it.s) ? ' ' : ''}${it.s}`), (c.end = Math.max(c.end, it.x + it.w));
      else cells.push({ s: it.s, x: it.x, end: it.x + it.w });
    }
    return { y: r.y, h: r.h, cells: cells.map((c) => ({ ...c, s: c.s.replace(/\s+/g, ' ').trim() })) };
  });
}

/** Where the columns are: the stretches that hardly any row leaves empty of ink. */
function columns(rows) {
  const full = rows.filter((r) => r.cells.length > 1), edges = [];
  for (const r of full) for (const c of r.cells) edges.push([c.x, 1], [Math.max(c.x + 1, c.end), -1]);
  edges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const stray = Math.floor(full.length * 0.08), out = []; // a heading over two columns must not make one of them
  let on = 0, from = null;
  for (const [x, d] of edges) {
    on += d;
    if (on > stray && from === null) from = x;
    else if (on <= stray && from !== null) (out.push([from, x]), (from = null));
  }
  return out.filter(([a, b], i) => b - a > 1.5 || !i);
}

const share = (c, [a, b]) => Math.min(c.end, b) - Math.max(c.x, a);
/** The cells of a row, each under its column. */
function placed(row, cols) {
  const out = cols.map(() => '');
  for (const c of row.cells) {
    let best = 0;
    cols.forEach((col, i) => share(c, col) > share(c, cols[best]) && (best = i));
    out[best] = out[best] ? `${out[best]} ${c.s}` : c.s;
  }
  return out;
}

/** The tables of one page: [{ rows: [[text]] }] */
function onPage(items) {
  const all = lines(items), blocks = [];
  let now = [], loose = []; // lines with one cell belong to a table only when it goes on below them
  const end = () => (now.length && blocks.push(now), ([now, loose] = [[], []]));
  for (const [i, r] of all.entries()) {
    const before = all[i - 1];
    if (before && r.y - before.y > Math.max(r.h, before.h) * 3.4) end();
    if (r.cells.length > 1) (now.push(...loose, r), (loose = []));
    else if (now.length && r.cells[0].x > now[0].cells[0].x + 4 && loose.length < 6) loose.push(r); // more of a cell
    else if (now.length && all[i + 1]?.cells.length > 1 && all[i + 1].y - r.y < r.h * 3.4 && r.y - before.y < r.h * 3.4 && r.cells[0].s.length < 60) loose.push(r);
    else end();
  }
  now.push(...(now.length ? loose.filter((r) => r.y - now.at(-1).y < r.h * 1.7) : []));
  end();
  return blocks.map((block) => {
    while (block.length && block.at(-1).cells.length < 2 && block.at(-1).cells[0].x <= block[0].cells[0].x + 4) block.pop();
    return { rows: joined(block, columns(block)) };
  }).filter(({ rows }) => rows.length > 1 && rows[0].length > 1 && rows.filter((r) => r.filter(Boolean).length > 1).length >= Math.max(2, rows.length * 0.5) && !prose(rows));
}

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] || 0;
/** Lines to rows: words that ran on to another line of their cell go back into it, whether they stand below it or, in a cell that is centred, above. */
function joined(block, cols) {
  const list = block.map((r) => ({ y: r.y, h: r.h, cells: placed(r, cols) })), size = (r) => r.cells.filter(Boolean).length, most = Math.max(...list.map(size));
  const main = list.map((r) => size(r) >= Math.max(2, Math.ceil(most * 0.6)) || (size(r) > 1 && !!r.cells[0])), gaps = [];
  for (let i = 1, last = main[0] ? 0 : -1; i < list.length; i++) if (main[i]) (last === i - 1 && gaps.push(list[i].y - list[last].y), (last = i));
  const usual = middle(gaps) || Infinity, belongs = list.map((_, i) => i);
  const close = (a, b) => Math.abs(list[a].y - list[b].y) < Math.min(usual * 0.86, Math.max(list[a].h, list[b].h) * 1.75);
  list.forEach((r, i) => {
    if (main[i] || !i) return;
    const only = r.cells.map((s, k) => (s ? k : -1)).filter((k) => k >= 0), figures = only.every((k) => NUMBER.test(r.cells[k]));
    let down = i, up = i;
    while (down < list.length - 1 && !main[down] && close(down, down + 1)) down++;
    while (up > 0 && !main[up] && close(up, up - 1)) up--;
    const above = main[up] && up !== i ? up : -1, below = main[down] && down !== i ? down : -1;
    if (figures) return;
    // Nearer to the row above or to the one below; without any room between the rows it is the one above, as text runs downwards.
    if (above >= 0 && (below < 0 || r.y - list[above].y <= list[below].y - r.y)) belongs[i] = above;
    else if (below >= 0) belongs[i] = below;
    else if (!r.cells[0] && list[i].y - list[i - 1].y < r.h * 1.75) belongs[i] = belongs[i - 1];
  });
  return list.map((_, i) => i).filter((i) => belongs[i] === i).map((i) => {
    const parts = list.filter((_, k) => belongs[k] === i);
    return cols.map((_, c) => parts.map((r) => r.cells[c]).filter(Boolean).join(' '));
  });
}

/** Two columns of running text look like a table with two long cells in each row. */
const prose = (rows) => {
  const words = rows.flat().filter(Boolean).map((s) => s.split(' ').length);
  return rows[0].length <= 3 && words.reduce((a, b) => a + b, 0) / words.length > 6.5;
};

const face = (row) => row.join('|').toLowerCase().replace(/\s+/g, '');
/**
 * The tables of a document. One that goes on on the next page stays one table, and its heading is there once.
 * @param pages [[{ s, x, y, w, h }]] @returns [{ page, rows }]
 */
function tables(pages) {
  const out = [];
  pages.forEach((items, i) => {
    onPage(items).forEach((t, k) => {
      const last = out.at(-1), again = last && face(last.rows[0]) === face(t.rows[0]);
      if (last && !k && last.to === i && last.rows[0].length === t.rows[0].length && (again || !heading(t.rows))) {
        last.rows.push(...(again ? t.rows.slice(1) : t.rows));
        last.to = i + 1;
      } else out.push({ page: i + 1, to: i + 1, rows: t.rows });
    });
  });
  return out.map(({ page, rows }) => ({ page, rows }));
}

const NUMBER = /^[-+(]?\s?[$€£¥]?\s?[-+]?\d[\d.,\s']*\s?[$€£%)]?$/;
/** Whether the first row says what the columns are. */
const heading = (rows) => rows[0].filter(Boolean).length > 1 && rows[0].every((s) => !NUMBER.test(s)) && rows.slice(1).some((r) => r.some((s) => NUMBER.test(s)));

module.exports = { tables, onPage, lines, heading, NUMBER };
