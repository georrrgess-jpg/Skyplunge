'use strict';
// A PDF as a Word document that can be worked on: paragraphs instead of lines, headings, lists, tables, pictures, and what
// stands on every page as a header and footer. How it lies on the paper is only kept as far as Word needs it to look alike.
const { Walker, every, bounds } = require('./walk');
const { notes } = require('./notes');
const { frame } = require('./frame');
const { runs, flows } = require('./lines');
const { make } = require('../rules/pages');

const right = (r) => r.x + r.w, foot = (r) => r.y + r.h, middle = (l, or = 0) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : or);
const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/g, (c) => (/[\ud800-\udfff]/.test(c) ? c : '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HAVE = [[/times|nimbusrom|tinos/i, 'Times New Roman'], [/courier|nimbusmon|cousine/i, 'Courier New'], [/arial ?narrow/i, 'Arial Narrow'], [/arial|helvetica|nimbussan|liberationsans|arimo/i, 'Arial'], [/calibri|carlito/i, 'Calibri'], [/cambria|caladea/i, 'Cambria'], [/georgia/i, 'Georgia'], [/verdana/i, 'Verdana'], [/tahoma/i, 'Tahoma'], [/segoe/i, 'Segoe UI'], [/garamond/i, 'Garamond'], [/trebuchet/i, 'Trebuchet MS'], [/consolas/i, 'Consolas'], [/century/i, 'Century'], [/bookantiqua|palatino/i, 'Book Antiqua']];
const fontOf = (f) => HAVE.find(([r]) => r.test(f.base.replace(/[ _-]/g, '')))?.[1] || (f.flags & 1 ? 'Courier New' : f.flags & 2 || /cmr|cmb|cmti|serif(?!.*sans)|roman|book|minion/i.test(f.base) ? 'Times New Roman' : 'Calibri');
const BULLET = /^(?:[•▪◦‣●○■□–·\uf0b7]|-(?=\s))\s*/, COUNT = /^(?:\(?\d{1,3}[.)]|\(?[a-z][.)]|[ivx]{1,4}[.)])\s+/i;

/** What is on one page, as it is seen: lines with their letters, pictures, rules. */
function sheet(walker, page) {
  const own = walker.page(page);
  // Answers in fields, notes that are written on the page and stamps lie on top of it.
  const tops = notes(page).filter((n) => n.look && !n.hidden && !n.empty && /^(?:Widget|FreeText|Stamp)$/.test(n.kind)).map((n) => walker.note(page, n)).filter(Boolean), all = (what) => [own, ...tops].flatMap((n) => [...every(n, what)]);
  const f = frame(page), lines = [], rules = [], pictures = [];
  const drawn = [...all('glyphs')].filter((g) => g.mode !== 3 && g.mode !== 7 && g.width > 0 && !/^\s+$/.test(g.text || '')), glyphs = [...all('glyphs')].filter((g) => g.text && g.mode !== 7 && Number.isFinite(g.quad[0][0]) && Number.isFinite(g.quad[2][1]));
  const inside = (r) => right(r) > 0 && r.x < f.w && foot(r) > 0 && r.y < f.h;
  const strokes = [];
  for (const p of all('paths')) {
    if (!p.fill && !p.stroke) continue;
    for (const s of p.subs) {
      const b = f.rectToView(bounds(s.points));
      if (!inside(b)) continue;
      if (!s.curves && (b.w <= 2 || b.h <= 2) && Math.max(b.w, b.h) > 6) rules.push(b);
      else if (!s.curves && (s.rect || s.lines <= 4) && b.w > 6 && b.h > 6) { if (p.stroke) for (const e of [{ ...b, h: 0.5 }, { ...b, y: foot(b), h: 0.5 }, { ...b, w: 0.5 }, { ...b, x: right(b), w: 0.5 }]) rules.push(e); } else if (s.curves || s.lines > 1 || (b.w > 2 && b.h > 2)) strokes.push(b);
    }
  }
  for (const im of all('images')) { const b = f.rectToView(bounds(im.quad)); if (inside(b) && b.w > 12 && b.h > 8) pictures.push({ ...b, image: true }); }
  // A drawing is many strokes close to each other.
  const heaps = [];
  if (strokes.length < 8000) for (const s of strokes) {
    const near = heaps.filter((h) => s.x < right(h) + 14 && right(s) > h.x - 14 && s.y < foot(h) + 14 && foot(s) > h.y - 14);
    const all = [s, ...near], x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y));
    for (const n of near) heaps.splice(heaps.indexOf(n), 1);
    heaps.push({ x, y, w: Math.max(...all.map(right)) - x, h: Math.max(...all.map(foot)) - y, n: all.reduce((n, r) => n + (r.n || 1), 0) });
  }
  for (const h of heaps) if (h.w > 30 && h.h > 24 && h.n > 3) pictures.push(h);
  // A ground behind the whole page is none of its pictures.
  if (glyphs.length > 30) for (let i = pictures.length - 1; i >= 0; i--) if (pictures[i].w * pictures[i].h > f.w * f.h * 0.8) pictures.splice(i, 1);
  // A drawing that has pictures in it, or two that touch, are one.
  for (let i = 0; i < pictures.length; i++) for (let k = pictures.length - 1; k > i; k--) {
    const p = pictures[i], q = pictures[k];
    if (p.image && q.image) continue;
    if (p.x < right(q) + 4 && right(p) > q.x - 4 && p.y < foot(q) + 4 && foot(p) > q.y - 4) { const x = Math.min(p.x, q.x), y = Math.min(p.y, q.y); pictures[i] = { x, y, w: Math.max(right(p), right(q)) - x, h: Math.max(foot(p), foot(q)) - y }; pictures.splice(k, 1); k = pictures.length; }
  }
  const shown = pictures.filter((p, i) => !pictures.some((q, k) => k !== i && q.x <= p.x + 1 && q.y <= p.y + 1 && right(q) >= right(p) - 1 && foot(q) >= foot(p) - 1 && (q.w * q.h > p.w * p.h || k < i)));
  const upright = ((f.angle % 360) + 360) % 360, sides = [];
  let lost = drawn.filter((g) => !g.text).length;
  for (const r of runs(glyphs)) {
    const b = f.rectToView(bounds(r.glyphs.flatMap((g) => g.quad)));
    if ((((r.dir - upright) % 360) + 360) % 360 !== 0) { // on its side; Word has no place for it in a line, so it comes as a picture
      lost += r.glyphs.length;
      if (inside(b) && r.dir % 90 === 0 && r.glyphs.length > 1 && !shown.some((p) => b.x > p.x - 3 && right(b) < right(p) + 3 && b.y > p.y - 3 && foot(b) < foot(p) + 3)) sides.push({ x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
      continue;
    }
    if (!inside(b) || !r.glyphs.some((g) => g.text.trim())) continue;
    const pic = shown.find((p) => !p.image && b.x > p.x - 3 && right(b) < right(p) + 3 && b.y > p.y - 3 && foot(b) < foot(p) + 3);
    if (pic) continue;
    lines.push({ ...b, size: middle(r.glyphs.map((g) => g.lay.size)), base: foot(b), glyphs: r.glyphs });
  }
  if (sides.length <= 12) shown.push(...sides);
  // Two cells close to each other look like one line; the rule between them says otherwise.
  const walls = rules.filter((r) => r.w <= 2 && r.h > 6);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], mid = l.y + l.h / 2, at = walls.filter((r) => r.y <= mid && foot(r) >= mid && r.x > l.x + 2 && r.x < right(l) - 2).map((r) => r.x).sort((a, b) => a - b);
    for (const x of at) {
      const seen = (g) => { const b = f.rectToView(bounds(g.quad)); return b.x + b.w / 2; }, a = l.glyphs.filter((g) => seen(g) <= x), b = l.glyphs.filter((g) => seen(g) > x);
      const put = (o, glyphs) => Object.assign(o, f.rectToView(bounds((glyphs.filter((g) => g.text.trim()).length ? glyphs.filter((g) => g.text.trim()) : glyphs).flatMap((g) => g.quad))), { glyphs });
      if (!a.some((g) => g.text.trim()) || !b.some((g) => g.text.trim())) continue;
      lines.push(put({ ...l }, b));
      put(l, a);
      break;
    }
  }
  // Small letters that stand higher or lower belong to the line beside them.
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i], home = lines.find((o) => o !== l && l.size < o.size * 0.82 && l.y + l.h / 2 > o.y - o.h * 0.3 && l.y + l.h / 2 < foot(o) + o.h * 0.2 && l.x >= o.x - o.size * 1.1 && l.x < right(o) + o.size * 0.7 && l.w < o.w);
    if (!home) continue;
    home.glyphs = [...home.glyphs, ...l.glyphs];
    const end = Math.max(right(home), right(l));
    home.x = Math.min(home.x, l.x);
    home.w = end - home.x;
    lines.splice(i, 1);
  }
  return { f, lines, rules, pictures: shown, lost, drawn: drawn.length };
}

/** The letters of a line as stretches of one look: [{ text, font, size, b, i, color, up }] */
function pieces(glyphs) {
  const out = [], list = [...glyphs].sort((a, b) => a.lay.from - b.lay.from || a.order - b.order), size = Math.max(...list.map((g) => g.lay.size)), main = list.filter((g) => g.lay.size > size * 0.85), foot = middle(main.map((g) => g.lay.foot));
  let now = null, last = null;
  for (const g of list) {
    if (last && g.text === last.text && Math.abs(g.lay.from - last.lay.from) < g.lay.size * 0.12) continue; // printed twice to look bold
    const gap = last ? g.lay.from - last.lay.to : 0, small = g.lay.size < size * 0.82, rise = g.lay.foot - foot, up = small && rise > size * 0.12 ? 1 : small && rise < -size * 0.06 ? -1 : 0;
    const style = { font: fontOf(g.font), size: up ? size : Math.round(g.lay.size * 2) / 2, b: /bold|black|heavy|semibold|demi/i.test(g.font.base) || !!(g.font.flags & 0x40000) || g.mode === 2, i: /italic|oblique|slanted/i.test(g.font.base) || !!(g.font.flags & 64), color: g.color, up };
    if (now && gap > size * 0.16 && !/\s$/.test(now.text) && g.text.trim()) now.text += ' ';
    if (!now || (g.text.trim() && (['font', 'b', 'i', 'color', 'up'].some((k) => now[k] !== style[k]) || Math.abs(now.size - style.size) > 0.6))) out.push((now = { text: '', ...style }));
    now.text += g.text;
    last = g;
  }
  return out.map((p) => ({ ...p, text: p.text.replace(/[\t\n ]+/g, ' ') }));
}

/** Rows of cells, where the text stands in columns. @returns { rows, from, to } or null */
function table(lines, at, rules) {
  const rows = [];
  let i = at;
  const next = () => { const first = lines[i], row = []; while (i < lines.length && Math.abs(lines[i].base - first.base) < first.size * 0.5) row.push(lines[i++]); return row.sort((a, b) => a.x - b.x); };
  while (i < lines.length) {
    const was = i, row = next(), prev = rows.at(-1);
    if (prev && row[0].y - foot(prev[0]) > row[0].size * 2.6) { i = was; break; }
    if (row.length < 2) {
      // A cell that goes on in the next line.
      const more = prev && row[0].y - foot(prev[0]) < row[0].size * 0.9 && rows.length > 1 && prev.some((c) => Math.abs(c.x - row[0].x) < 3) && lines[i] && row[0].x > Math.min(...rows.map((r) => r[0].x)) + 5;
      if (!more) { i = was; break; }
    }
    rows.push(row);
  }
  if (rows.filter((r) => r.length > 1).length < 2) return null;
  // Columns are what no row bridges.
  const all = rows.flat(), spans = all.map((c) => [c.x, right(c)]).sort((a, b) => a[0] - b[0]), cols = [];
  for (const [a, b] of spans) { const last = cols.at(-1); if (last && a < last[1] + 3) last[1] = Math.max(last[1], b); else cols.push([a, b]); }
  const drawn = rules.filter((r) => r.h <= 2 && r.w > 40 && r.y > rows[0][0].y - 12 && r.y < foot(rows.at(-1)[0]) + 12).length >= 2;
  const high = [rows[0][0].y - 14, foot(rows.at(-1)[0]) + 14], ups = rules.filter((r) => r.w <= 2 && r.h > 6 && r.y < high[1] && foot(r) > high[0]), xs = [];
  for (const u of ups.sort((a, b) => a.x - b.x)) if (!xs.length || u.x - xs.at(-1) > 6) xs.push(u.x);
  const lo = Math.min(...all.map((c) => c.x)), hi = Math.max(...all.map(right));
  // Lines between the columns say it better than the gaps do; where one is missing, two cells are one.
  if (xs.length >= 3 && xs[0] <= lo + 2 && xs.at(-1) >= hi - 2) {
    const grid = [];
    let edge = null;
    for (const row of rows) {
      const mid = row[0].y + row[0].h / 2, there = xs.filter((x, k) => !k || k === xs.length - 1 || ups.some((u) => Math.abs(u.x - x) < 4 && u.y <= mid && foot(u) >= mid)), cells = [];
      for (let k = 0; k + 1 < there.length; k++) cells.push({ span: xs.indexOf(there[k + 1]) - xs.indexOf(there[k]), at: xs.indexOf(there[k]), items: row.filter((c) => c.x + c.w / 2 > there[k] && c.x + c.w / 2 <= there[k + 1]) });
      // No line between two rows of text: they are one row of the table.
      const same = edge && !rules.some((r) => r.h <= 2 && r.w > 8 && r.y > edge - 1 && r.y < row[0].y + row[0].h * 0.4 && r.x < hi && right(r) > lo) && grid.at(-1).length === cells.length;
      if (same) grid.at(-1).forEach((c, k) => c.items.push(...cells[k].items));
      else grid.push(cells);
      edge = mid;
    }
    return { cols: xs.slice(0, -1).map((x, k) => [x + 5, xs[k + 1] - 5]), rows: grid, end: i, drawn: true };
  }
  if (cols.length < 2 || (rows.length < 3 && !drawn)) return null;
  // Two columns of running text are no table: their lines are full.
  const full = (k) => { const own = all.filter((c) => c.x >= cols[k][0] - 1 && right(c) <= cols[k][1] + 1), w = cols[k][1] - cols[k][0]; return own.length > 5 && w > 130 && own.filter((c) => right(c) > cols[k][1] - w * 0.12).length > own.length * 0.55; };
  if (!drawn && cols.some((_, k) => full(k))) return null;
  if (!drawn && cols.length === 2 && rows.length < 4 && rows.filter((r) => r.length > 1).length < 3) return null;
  const grid = [];
  for (const row of rows) {
    const cells = cols.map(([a, b]) => row.filter((c) => c.x >= a - 1 && right(c) <= b + 1)), prev = grid.at(-1);
    if (row.length === 1 && prev) prev.forEach((c, k) => c.push(...cells[k]));
    else grid.push(cells);
  }
  return { cols, rows: grid.map((r) => r.map((items, at) => ({ at, span: 1, items }))), end: i, drawn };
}

/** Text in columns is read one column after the other. */
function columns(lines, w) {
  if (lines.length < 12) return [lines];
  const left = Math.min(...lines.map((l) => l.x)), end = Math.max(...lines.map(right));
  let best = null;
  for (let x = left + (end - left) * 0.25; x < left + (end - left) * 0.75; x += 2) {
    const cross = lines.filter((l) => l.x < x - 4 && right(l) > x + 4), a = lines.filter((l) => right(l) <= x + 4), b = lines.filter((l) => l.x >= x - 4);
    if (cross.length > lines.length * 0.2 || a.length < 6 || b.length < 6) continue;
    if (!best || cross.length < best.cross.length) best = { x, cross, a, b };
  }
  if (!best) return [lines];
  const { cross, a, b } = best, even = (list) => { const e = Math.max(...list.map(right)), s = middle(list.map((l) => l.x)), wide = e - s; return wide > w * 0.2 && list.filter((l) => right(l) > e - wide * 0.15).length > list.length * 0.45; };
  if (!even(a) && !even(b)) return [lines];
  // What goes across both parts the page into bands.
  const out = [], bars = cross.sort((p, q) => p.y - q.y), cut = [-Infinity, ...bars.map((l) => l.y), Infinity];
  for (let k = 0; k + 1 < cut.length; k++) {
    if (k) out.push([bars[k - 1]]);
    for (const list of [a, b]) { const part = list.filter((l) => l.y > cut[k] && l.y < cut[k + 1]); if (part.length) out.push(...columns(part, w)); }
  }
  // Lone lines that go across, one after the other, are one block again.
  return out.reduce((acc, l) => { const p = acc.at(-1); if (l.length === 1 && p?.across && bars.includes(l[0])) p.push(l[0]); else { if (l.length === 1 && bars.includes(l[0])) l.across = true; acc.push(l); } return acc; }, []);
}

/** Lines to paragraphs and tables, from top to bottom. */
function blocks(lines, rules, w) {
  const out = [];
  for (const col of columns(lines, w)) {
    const list = col.sort((a, b) => a.base - b.base || a.x - b.x), left = Math.min(...list.map((l) => l.x)), end = Math.max(...list.map(right));
    let now = null, i = 0;
    while (i < list.length) {
      const t = table(list, i, rules);
      if (t) { out.push({ kind: 'table', ...t, y: list[i].y, left }); i = t.end; now = null; continue; }
      const l = list[i], row = [l];
      while (list[i + 1] && Math.abs(list[i + 1].base - l.base) < l.size * 0.5) row.push(list[++i]);
      i++;
      row.sort((a, b) => a.x - b.x);
      const line = { x: row[0].x, y: Math.min(...row.map((r) => r.y)), base: l.base, size: Math.max(...row.map((r) => r.size)), end: Math.max(...row.map(right)), parts: row }, prev = now?.lines.at(-1);
      const text = flows(row[0].glyphs).at(-1).text.trim(), gap = prev ? line.base - prev.base : 0, step = now?.step || (prev ? prev.size * 1.35 : 0);
      const fresh = !prev || BULLET.test(text) || (COUNT.test(text) && (Math.abs(line.x - now.lines[0].x) < 3 || prev.end < end - (end - left) * 0.1)) || Math.abs(line.size - prev.size) > 1 || gap > Math.max(step * 1.35, prev.size * 1.75) || gap <= 0 ||
        (prev.end < end - (end - left) * 0.18 && !now.mid) || (now.lines.length > 1 && line.x > now.lines[1].x + line.size * 0.8 && !now.mid) || row.length > 1 || prev.parts.length > 1 ||
        (prev && bold(prev) !== bold(line)) || (now.mid && Math.abs((line.x + line.end) / 2 - (prev.x + prev.end) / 2) > 3);
      if (fresh) out.push((now = { kind: 'text', lines: [], left, end, y: line.y, before: prev ? gap - step : 0 }));
      else now.step = now.step ? Math.min(now.step, gap) : gap;
      now.lines.push(line);
      const c = (line.x + line.end) / 2, m = (left + end) / 2;
      if (now.lines.length === 1) now.mid = Math.abs(c - w / 2) < 4 && line.x > left + line.size && Math.abs(c - m) < 40 && line.x - Math.min(left, w * 0.15) > line.size * 2;
      now.size = Math.max(now.size || 0, line.size);
    }
  }
  return out;
}
const bold = (l) => l.parts.every((r) => r.glyphs.every((g) => !g.text.trim() || /bold|black|heavy|semibold/i.test(g.font.base)));

/**
 * @param seen Map(page => words of a scan in points as it is seen)  @param crop (page, rect) => { bytes, w, h } as PNG or JPEG
 * @returns { bytes, pages, tables, pictures, scans }, `scans` the pages that had no words and stand in it as pictures
 */
async function word(doc, { title = '', seen = new Map(), crop = null, report = () => {} } = {}) {
  const walker = new Walker(doc), pages = doc.getPages(), sheets = [], scans = [], media = [];
  for (const [i, page] of pages.entries()) {
    report(i, pages.length);
    walker.budget = 3e6;
    const s = sheet(walker, page), words = seen.get(i + 1);
    if (!s.lines.length && words?.length) {
      const { scanned } = require('./find'), list = runs(scanned(words, (p) => [p[0], s.f.h - p[1]]).map((g) => Object.assign(g, { font: { base: '', flags: 0 }, color: 0 })));
      s.lines = list.map((r) => { const b = bounds(r.glyphs.flatMap((g) => g.quad)); return { x: b.x0, y: s.f.h - b.y1, w: b.x1 - b.x0, h: b.y1 - b.y0, size: middle(r.glyphs.map((g) => g.lay.size)) * 0.95, base: s.f.h - b.y0, glyphs: r.glyphs }; });
      s.pictures = [];
    }
    // Letters that only the eye can read, as the file doesn't say what they mean: the page comes as it looks.
    if (s.lost > 10 && s.lost > s.drawn * 0.5 && !words?.length) Object.assign(s, { lines: [], rules: [], pictures: [{ x: 0, y: 0, w: s.f.w, h: s.f.h }] });
    if (!s.lines.length && s.pictures.length) scans.push(i + 1);
    sheets.push(s);
  }
  // What is the same at the top or the foot of most pages is said once.
  const key = (l) => (flows(l.glyphs).at(-1)?.text || '').trim().replace(/\d+/g, '#'), often = new Map(), edge = { top: [], foot: [] };
  for (const s of sheets) for (const l of s.lines) if (l.y < s.f.h * 0.09 || foot(l) > s.f.h * 0.92) { const k = `${l.y < s.f.h * 0.5 ? 'top' : 'foot'}|${Math.round(l.base / 6)}|${key(l)}`; often.set(k, [...(often.get(k) || []), l]); }
  // Only what repeats word for word, or counts the pages, and only where the page has more than that on it.
  const digits = (l) => ((flows(l.glyphs).at(-1)?.text || '').match(/\d+/g) || []).map(Number), at = new Map(sheets.flatMap((s, i) => s.lines.map((l) => [l, i])));
  const steady = (list) => { const [a] = list, d = digits(a); return list.every((l) => digits(l).every((v, i) => v === d[i] || v - d[i] === at.get(l) - at.get(a))); };
  const more = (list) => list.filter((l) => { const s = sheets[at.get(l)]; return s.pictures.length || s.lines.some((o) => o.y > s.f.h * 0.09 && foot(o) < s.f.h * 0.92); }).length > list.length * 0.5;
  for (const [k, list] of often) if (list.length >= Math.max(3, pages.length * 0.45) && steady(list) && more(list)) edge[k.split('|')[0]].push(list), list.forEach((l) => (l.edge = true));
  for (const s of sheets) s.lines = s.lines.filter((l) => !l.edge);

  const sizes = new Map();
  for (const s of sheets) for (const l of s.lines) { const k = Math.round(l.size * 2) / 2; sizes.set(k, (sizes.get(k) || 0) + l.glyphs.length); }
  const usual = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 11, big = [...sizes.keys()].filter((k) => k > usual * 1.12).sort((a, b) => b - a), level = (z) => { const steps = big.filter((k, i) => !i || big[i - 1] / k > 1.06); return Math.min(3, Math.max(1, 1 + steps.findIndex((k) => z >= k - 0.3))); };
  const first = sheets[0].f, tw = (pt) => Math.round(pt * 20), all = sheets.flatMap((s) => s.lines), margin = { l: Math.max(28, Math.min(...all.map((l) => l.x), first.w * 0.15)), r: Math.max(28, Math.min(first.w - Math.max(...all.map(right), first.w * 0.85), first.w * 0.15)), t: Math.max(36, Math.min(...all.map((l) => l.y), first.h * 0.12)), b: Math.max(36, first.h * 0.06) };
  if (!Number.isFinite(margin.l)) Object.assign(margin, { l: 54, r: 54, t: 54, b: 54 });
  const wide = first.w - margin.l - margin.r;
  let faces = new Map();
  for (const l of all) for (const g of l.glyphs) { const n = fontOf(g.font); faces.set(n, (faces.get(n) || 0) + 1); }
  const main = [...faces].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Calibri';

  const run = (p, m = {}) => { const o = `${p.font !== main ? `<w:rFonts w:ascii="${p.font}" w:hAnsi="${p.font}" w:cs="${p.font}"/>` : ''}${p.b && !m.head ? '<w:b/>' : ''}${p.i ? '<w:i/>' : ''}${p.color && p.color !== 0 ? `<w:color w:val="${p.color.toString(16).padStart(6, '0')}"/>` : ''}${Math.abs(p.size - (m.size || usual)) > 0.4 ? `<w:sz w:val="${Math.round(p.size * 2)}"/><w:szCs w:val="${Math.round(p.size * 2)}"/>` : ''}${p.up ? `<w:vertAlign w:val="${p.up > 0 ? 'superscript' : 'subscript'}"/>` : ''}`; return p.text ? `<w:r>${o ? `<w:rPr>${o}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(p.text)}</w:t></w:r>` : ''; };
  // Word wants these in one order only.
  const ORDER = ['pStyle', 'numPr', 'tabs', 'spacing', 'ind', 'jc'], sorted = (props) => (props.match(/<w:(pStyle|spacing|ind|jc) [^>]*\/>|<w:(numPr|tabs)>.*?<\/w:\2>/g) || []).sort((a, b) => ORDER.indexOf(/<w:(\w+)/.exec(a)[1]) - ORDER.indexOf(/<w:(\w+)/.exec(b)[1])).join('');
  const para = (body, props = '') => `<w:p>${props ? `<w:pPr>${sorted(props)}</w:pPr>` : ''}${body}</w:p>`;
  let tables = 0, pictures = 0, plain = 0;
  /** The lines of a paragraph as one, without the hyphens at their ends. */
  const joined = (lines) => {
    const out = [];
    for (const [i, l] of lines.entries()) {
      l.parts.forEach((part, k) => {
        const p = pieces(part.glyphs);
        if (!p.length) return;
        const last = out.at(-1);
        if (k) out.push({ ...p[0], text: '\t', tab: true });
        else if (i && last) { if (/\p{L}[-\u00ad\u2010]$/u.test(last.text) && /^\p{Ll}/u.test(p[0].text) && !/\p{Lu}[-\u2010]$/u.test(last.text)) last.text = last.text.slice(0, -1); else if (!/\s$/.test(last.text)) last.text += ' '; }
        out.push(...p);
      });
    }
    for (const p of out) plain += p.text.length;
    return out.reduce((acc, p) => { const q = acc.at(-1); if (q && !p.tab && !q.tab && q.font === p.font && q.b === p.b && q.i === p.i && q.up === p.up && q.color === p.color && Math.abs(q.size - p.size) <= 0.6) q.text += p.text; else acc.push({ ...p }); return acc; }, []);
  };
  const runsOf = (list, m) => list.map((p) => (p.tab ? '<w:r><w:tab/></w:r>' : run(p, m))).join('');
  const image = async (nr, r) => {
    const x = Math.max(0, r.x), y = Math.max(0, r.y), rect = { x, y, w: Math.min(sheets[nr - 1].f.w, right(r)) - x, h: Math.min(sheets[nr - 1].f.h, foot(r)) - y };
    const got = crop && (await crop(nr, rect).catch(() => null));
    if (!got) return '';
    const id = media.push(got.bytes), k = Math.min(1, wide / rect.w, (first.h - margin.t - margin.b) * 0.92 / rect.h), cx = Math.round(rect.w * k * 12700), cy = Math.round(rect.h * k * 12700);
    pictures++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="Picture from page ${nr}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rPic${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };

  const body = [];
  let open = null; // a paragraph that may go on on the next page
  for (const [i, s] of sheets.entries()) {
    const list = [...blocks(s.lines, s.rules, s.f.w), ...s.pictures.map((p) => ({ kind: 'picture', ...p }))];
    // Pictures come where they stand, between the paragraphs above and below them.
    const text = list.filter((b) => b.kind !== 'picture');
    for (const p of list.filter((b) => b.kind === 'picture')) { let at = text.findIndex((b) => b.kind !== 'picture' && b.y > p.y + p.h * 0.5 && (b.left ?? 0) < right(p)); if (at < 0) at = text.length; text.splice(at, 0, p); }
    if (!text.length) { body.push(para(i < sheets.length - 1 ? '<w:r><w:br w:type="page"/></w:r>' : '')); open = null; continue; }
    for (const [k, b] of text.entries()) {
      if (b.kind === 'picture') { const r = await image(i + 1, b); if (r) body.push(para(r, Math.abs(b.x + b.w / 2 - s.f.w / 2) < 12 ? '<w:jc w:val="center"/>' : '')); open = null; continue; }
      if (b.kind === 'table') {
        tables++;
        const { cols, rows, drawn } = b, edges = cols.map(([a], n) => (n ? (cols[n - 1][1] + a) / 2 : a - 5)), end = cols.at(-1)[1] + 5, w = edges.map((e, n) => tw((edges[n + 1] ?? end) - e)), sum = w.reduce((a, c) => a + c, 0), fit = Math.min(1, tw(wide) / sum), border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => `<w:${e} w:val="${drawn ? 'single' : 'nil'}" w:sz="4" w:space="0" w:color="808080"/>`).join('');
        const flush = cols.map(([, z], n) => { const own = rows.flatMap((r) => r.filter((c) => c.at === n && c.span === 1 && c.items.length === 1).map((c) => c.items[0])); return own.length > 1 && own.filter((c) => Math.abs(right(c) - Math.max(...own.map(right))) < 1.5).length > own.length * 0.7 && z && own.filter((c) => Math.abs(c.x - Math.min(...own.map((o) => o.x))) < 1.5).length < own.length * 0.7; });
        body.push(`<w:tbl><w:tblPr><w:tblW w:w="${Math.round(sum * fit)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map((v) => `<w:gridCol w:w="${Math.round(v * fit)}"/>`).join('')}</w:tblGrid>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc><w:tcPr><w:tcW w:w="${Math.round(w.slice(c.at, c.at + c.span).reduce((a, v) => a + v, 0) * fit)}" w:type="dxa"/>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}</w:tcPr>${para(runsOf(joined(c.items.map((x) => ({ parts: [x] })))), `<w:spacing w:before="20" w:after="20"/>${c.span > 1 ? '<w:jc w:val="center"/>' : flush[c.at] ? '<w:jc w:val="right"/>' : ''}`)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`, para('', '<w:spacing w:after="0" w:line="120" w:lineRule="exact"/>'));
        open = null;
        continue;
      }
      const parts = joined(b.lines);
      if (!parts.length) continue;
      const said = parts.map((p) => p.text).join(''), l0 = b.lines[0], short = said.length < 140 && b.lines.length < 4, head = short && /\p{L}/u.test(said) && (b.size > usual * 1.12 || (b.lines.every(bold) && b.lines.length < 3 && said.length < 90 && !/[.:;,]$/.test(said.trim()) && !b.lines.some((l) => l.parts.length > 1))), mark = !head && BULLET.exec(said), count = !head && COUNT.exec(said), lead = mark || count;
      // The sentence that a page breaks in two is one again.
      if (!k && open && !head && !lead && /^\s*\p{Ll}/u.test(said) && !/[.!?:;]\s*$/.test(open.said)) { body[open.at] = body[open.at].replace(/<\/w:p>$/, `${run({ ...parts[0], text: ' ' })}${runsOf(parts)}</w:p>`); open = { at: open.at, said }; continue; }
      let props = head ? `<w:pStyle w:val="Heading${b.size > usual * 1.12 ? level(b.size) : 3}"/>` : '';
      if (lead) {
        if (mark) props = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>', cut(parts, mark[0].length);
        const hang = 18, from = Math.max(0, Math.min(l0.x - b.left, 160));
        if (count) props += `<w:ind w:left="${tw(from + hang)}" w:hanging="${tw(hang)}"/>`;
        else if (from > 4) props += `<w:ind w:left="${tw(from + hang)}" w:hanging="${tw(hang)}"/>`;
      }
      const tabs = b.lines.length === 1 ? l0.parts.slice(1).map((p) => { const r = p === l0.parts.at(-1) && right(p) > b.end - 3; return `<w:tab w:val="${r ? 'right' : 'left'}" w:pos="${tw(Math.max(20, (r ? right(p) : p.x) - b.left))}"/>`; }).join('') : '';
      if (tabs) props += `<w:tabs>${tabs}</w:tabs>`;
      // As far from the next one as it was.
      const below = text[k + 1], room = below?.kind === 'text' && below.y > b.y ? Math.max(0, Math.min(36, below.y - foot(b.lines.at(-1).parts[0]) - b.lines.at(-1).size * 0.16)) : usual * 0.45;
      if (!head) props += `<w:spacing w:after="${tw(room)}"/>`;
      if (!lead && !b.mid && l0.x - b.left > 8) { const second = b.lines[1]; const left = second ? second.x - b.left : l0.x - b.left, firstIn = second ? l0.x - second.x : 0; const flushed = !second && Math.abs(l0.end - (s.f.w - margin.r)) < 4 && l0.x > s.f.w * 0.45 && l0.parts.length === 1; if (flushed) props += '<w:jc w:val="right"/>'; else if (left > 4 || Math.abs(firstIn) > 4) props += `<w:ind w:left="${tw(Math.max(0, Math.min(left, wide * 0.6)))}"${firstIn > 4 ? ` w:firstLine="${tw(firstIn)}"` : firstIn < -4 ? ` w:hanging="${tw(-firstIn)}"` : ''}/>`; }
      if (b.mid) props += '<w:jc w:val="center"/>';
      else if (b.lines.length > 3 && b.lines.slice(0, -1).filter((l) => Math.abs(l.end - b.end) < 2).length > b.lines.length * 0.7) props += '<w:jc w:val="both"/>';
      body.push(para(runsOf(parts, head ? { head: true, size: b.size } : {}), props));
      open = { at: body.length - 1, said };
    }
  }

  const field = (name) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const strip = (lists) => [...new Map(lists.map((l) => [Math.round(l[0].base), lists.filter((x) => Math.abs(x[0].base - l[0].base) < 4)])).values()].map((row) => {
    const mids = row.sort((a, b) => a[0].x - b[0].x), one = mids.length === 1 && Math.abs(mids[0][0].x + mids[0][0].w / 2 - first.w / 2) < 14, last = mids.at(-1)[0], flush = !one && right(last) > first.w * 0.8 && last.x > first.w * 0.5;
    const inner = mids.map((l, i) => { const t = (flows(l[0].glyphs).at(-1).text || '').trim(); const moves = new Set(l.map((x) => flows(x.glyphs).at(-1).text.trim())).size > 1, m = moves && /\d+/.exec(t), piece = (x) => run({ text: x, font: main, size: l[0].size, color: 0 }); return (i || flush ? '<w:r><w:tab/></w:r>' : '') + (m ? piece(t.slice(0, m.index)) + field('PAGE') + piece(t.slice(m.index + m[0].length)) : piece(t)); }).join('');
    return para(inner, `${one ? '' : `<w:tabs><w:tab w:val="right" w:pos="${tw(wide)}"/></w:tabs>`}<w:spacing w:after="0"/>${one ? '<w:jc w:val="center"/>' : ''}`);
  }).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/package/2006/relationships', OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const part = (p, t) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`, top = strip(edge.top), end = strip(edge.foot), kind = (b) => (b[0] === 0xff ? 'jpg' : 'png');
  const heading = (n) => { const z = Math.round((big.filter((k, i) => !i || big[i - 1] / k > 1.06)[n - 1] || usual * (n === 3 ? 1 : 1.2)) * 2); return `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${tw(usual * 0.9)}" w:after="${tw(usual * 0.35)}"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${z}"/><w:szCs w:val="${z}"/></w:rPr></w:style>`; };
  const bytes = make({
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${part('/word/document.xml', 'document.main')}${part('/word/styles.xml', 'styles')}${part('/word/numbering.xml', 'numbering')}${top ? part('/word/header1.xml', 'header') : ''}${end ? part('/word/footer1.xml', 'footer') : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${body.join('')}<w:sectPr>${top ? '<w:headerReference w:type="default" r:id="rId3"/>' : ''}${end ? '<w:footerReference w:type="default" r:id="rId4"/>' : ''}<w:pgSz w:w="${tw(first.w)}" w:h="${tw(first.h)}"${first.w > first.h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(margin.t)}" w:right="${tw(margin.r)}" w:bottom="${tw(margin.b)}" w:left="${tw(margin.l)}" w:header="${tw(Math.min(30, margin.t * 0.5))}" w:footer="${tw(24)}" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${main}" w:hAnsi="${main}" w:eastAsia="${main}" w:cs="${main}"/><w:sz w:val="${Math.round(usual * 2)}"/><w:szCs w:val="${Math.round(usual * 2)}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${tw(usual * 0.45)}"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3].map(heading).join('')}</w:styles>`,
    'word/numbering.xml': `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    ...(top && { 'word/header1.xml': `${HEAD}<w:hdr ${W}>${top}</w:hdr>` }), ...(end && { 'word/footer1.xml': `${HEAD}<w:ftr ${W}>${end}</w:ftr>` }),
    'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE}/numbering" Target="numbering.xml"/>${top ? `<Relationship Id="rId3" Type="${OFFICE}/header" Target="header1.xml"/>` : ''}${end ? `<Relationship Id="rId4" Type="${OFFICE}/footer" Target="footer1.xml"/>` : ''}${media.map((b, i) => `<Relationship Id="rPic${i + 1}" Type="${OFFICE}/image" Target="media/${i + 1}.${kind(b)}"/>`).join('')}</Relationships>`,
    'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(title)}</dc:title></cp:coreProperties>`,
    ...Object.fromEntries(media.map((b, i) => [`word/media/${i + 1}.${kind(b)}`, Buffer.from(b)])),
  });
  return { bytes, pages: pages.length, tables, pictures, letters: plain, scans };
}
/** Takes the sign off the front of a list. */
function cut(parts, n) { while (n > 0 && parts.length) { const p = parts[0]; if (p.text.length <= n) { n -= p.text.length; parts.shift(); } else { p.text = p.text.slice(n); n = 0; } } }

module.exports = { word };
