'use strict';
// The comments in a PDF with the words they stand on. A PDF is only read: the list, the text beside it and the answers
// are for the eye, and nothing is written into the file.
const { open } = require('../library/pdf');
const { linesOf, width } = require('../library/pdf-lines');
const { sentences } = require('../text/demands');
const { fail } = require('./docx');

const PAGES = 400, KINDS = new Set(['Text', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'FreeText', 'Caret', 'Square', 'Circle', 'Ink', 'Line', 'Polygon', 'PolyLine', 'Stamp', 'FileAttachment']), MARKS = new Set(['Highlight', 'Underline', 'StrikeOut', 'Squiggly']);
const when = (s) => { const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s || ''); return m ? `${m[1]}-${m[2] || '01'}-${m[3] || '01'}T${m[4] || '00'}:${m[5] || '00'}:00` : ''; };

/** The lines of a page as paragraphs, and where each piece of text stands in them. */
function paragraphs({ items, styles = {} }, page, rows) {
  const lines = linesOf(items).map((l) => {
    const parts = [];
    l.at.forEach((at, i) => { const it = at?.[0]; if (it?.str.trim() && it !== parts.at(-1)?.it) parts.push({ it, from: i - at[1], text: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height || l.size, even: styles[it.fontName]?.fontFamily === 'monospace' }); });
    return { ...l, parts };
  });
  const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter((g) => g > 0).sort((a, b) => a - b), gap = gaps[Math.floor((gaps.length - 1) * 0.4)] || 14, spots = [];
  let row = null;
  lines.forEach((l, i) => {
    const up = lines[i - 1], fresh = !up || up.y - l.y > gap * 1.45 || up.y < l.y - 1 || Math.abs(up.size - l.size) > 1.5 || /^\s*(?:[•▪◦–-]|\d+[.)]) /.test(l.text);
    if (fresh) rows.push(row = { i: rows.length, text: '', page });
    const text = l.text.trimEnd();
    if (/\p{L}-$/u.test(row.text) && /^\s*\p{Ll}/u.test(text)) row.text = row.text.slice(0, -1); else if (row.text) row.text += ' ';
    const at = row.text.length;
    row.text += text;
    for (const p of l.parts) spots.push({ ...p, row, from: at + p.from, to: Math.min(row.text.length, at + p.from + p.text.length) });
  });
  return spots;
}
/** The words under a mark. A letter counts when more than half of it lies inside. */
function under(quads, spots) {
  const hits = [];
  for (const q of quads) for (const s of spots) {
    const mid = s.y + s.h * 0.3;
    if (mid < q.y1 - 1 || mid > q.y2 + 1 || s.x + s.w < q.x1 || s.x > q.x2) continue;
    // The file tells how wide the piece is and not where each letter ends, so a word that is all but one letter inside is meant whole.
    const wide = [...Array(s.text.length)].map((_, i) => (s.even ? 1 : width(s.text[i]))), step = s.w / Math.max(1, wide.reduce((n, w) => n + w, 0));
    let a = s.text.length, b = 0, x = s.x;
    wide.forEach((w, i) => { const mid = x + (w * step) / 2; x += w * step; if (mid > q.x1 && mid < q.x2) { a = Math.min(a, i); b = i + 1; } });
    const letter = (i) => /[\p{L}\p{N}]/u.test(s.text[i] || '');
    if (b - a > 2) {
      if (letter(a) && letter(a - 1) && !letter(a - 2)) a--;
      if (letter(b - 1) && letter(b) && !letter(b + 1)) b++;
      while (/\s/.test(s.text[a] || '')) a++;
      while (/\s/.test(s.text[b - 1] || '')) b--;
    }
    if (b > a) hits.push({ row: s.row, from: s.from + a, to: s.from + b });
  }
  return hits;
}
function boxes(a) {
  const q = a.quadPoints ? Array.from(a.quadPoints).flatMap((v) => (typeof v === 'number' ? [v] : [...v].flatMap((p) => (typeof p === 'number' ? [p] : [p.x, p.y])))) : [], out = [];
  for (let i = 0; i + 7 < q.length; i += 8) { const xs = [0, 2, 4, 6].map((k) => q[i + k]), ys = [1, 3, 5, 7].map((k) => q[i + k]); out.push({ x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) }); }
  if (!out.length && a.rect) out.push({ x1: a.rect[0], y1: a.rect[1], x2: a.rect[2], y2: a.rect[3] });
  return out;
}

async function read(bytes) {
  if (bytes.subarray(0, 1024).indexOf('%PDF-') < 0) fail('This is not a PDF. Choose another file.');
  const rows = [], notes = [], threads = [];
  const task = await open(bytes);
  let bare = 0, pages = 0, title = '';
  try {
    const pdf = await task.promise;
    pages = pdf.numPages;
    title = (await pdf.getMetadata().catch(() => ({}))).info?.Title || '';
    for (let n = 1; n <= Math.min(pages, PAGES); n++) {
      const page = await pdf.getPage(n), spots = paragraphs(await page.getTextContent(), n, rows);
      for (const a of await page.getAnnotations({ intent: 'any' })) {
        if (!KINDS.has(a.subtype)) continue;
        const text = (a.contentsObj?.str || (a.subtype === 'FreeText' ? (a.textContent || []).join('\n') : '') || '').trim();
        notes.push({ id: a.id, page: n, kind: a.subtype, who: (a.titleObj?.str || '').trim() || 'Somebody', date: when(a.modificationDate || a.creationDate), text, to: a.inReplyTo, state: a.stateModel ? String(a.state || '') : '', spots, quads: boxes(a), rect: a.rect });
      }
      page.cleanup();
    }
  } catch (e) {
    if (e.said) throw e;
    fail(/password/i.test(e.name + e.message) ? 'This PDF has a password. Save a copy without one first.' : 'I can’t read this PDF. It may be damaged.');
  } finally { await task.destroy(); }
  const by = new Map(notes.map((n) => [n.id, n])), top = (n) => { const seen = new Set(); while (n.to && by.has(n.to) && !seen.has(n)) { seen.add(n); n = by.get(n.to); } return n; }, out = new Map();
  for (const n of notes) if (top(n) === n) {
    if (!n.text && n.kind !== 'StrikeOut' && !notes.some((r) => r.to === n.id && r.text)) { bare++; continue; }
    const t = { id: n.id, who: n.who, date: n.date, text: n.text || (n.kind === 'StrikeOut' ? 'Struck out' : 'Marked, without a word'), page: n.page, replies: [], done: false, gone: '', wide: false, all: [] };
    out.set(n, Object.assign(t, passage(n)));
    threads.push(t);
  }
  for (const n of notes) {
    const t = top(n) !== n && out.get(top(n));
    if (!t) continue;
    if (n.state) t.done = /^(?:accepted|completed)$/i.test(n.state); else if (n.text) t.replies.push({ who: n.who, date: n.date, text: n.text });
  }
  for (const t of threads) t.replies.sort((a, b) => a.date.localeCompare(b.date));
  threads.sort((a, b) => a.page - b.page || (a.spans[0]?.p ?? 0) - (b.spans[0]?.p ?? 0) || (a.spans[0]?.from ?? 0) - (b.spans[0]?.from ?? 0));
  return { rows, threads, pages, title, bare, most: PAGES, fixed: 'I only read a PDF. Make the changes in the document it was made from.' };
}
function passage(n) {
  let hits = MARKS.has(n.kind) ? under(n.quads, n.spots) : [];
  if (!hits.length && n.rect && n.spots.length) { // a note at the edge belongs to the line beside it
    const y = n.kind === 'Text' ? n.rect[3] - 6 : (n.rect[1] + n.rect[3]) / 2, near = n.spots.reduce((a, b) => (Math.abs(b.y + b.h / 3 - y) < Math.abs(a.y + a.h / 3 - y) ? b : a));
    if (Math.abs(near.y - y) > 60) return { words: '', spans: [], place: null, beside: true };
    hits = [{ row: near.row, from: near.from, to: near.to, beside: true }];
  }
  if (!hits.length) return { words: '', spans: [], place: null };
  const beside = !!hits[0].beside, spans = [], rows = [...new Set(hits.map((h) => h.row))].sort((a, b) => a.i - b.i), words = [];
  let from = 0, to = 0;
  rows.forEach((row, i) => {
    const own = hits.filter((h) => h.row === row), a = Math.min(...own.map((h) => h.from)), b = Math.max(...own.map((h) => h.to)), cut = sentences(row.text).filter(([x, z]) => x < b && z > a);
    if (!i) from = a;
    to = b;
    words.push(row.text.slice(a, b));
    spans.push({ p: row.i, from: cut[0]?.[0] ?? 0, to: cut.at(-1)?.[1] ?? row.text.length });
  });
  return { words: beside ? '' : words.join('\n').trim(), beside, spans, place: [{ p: rows[0].i, at: from }, { p: rows.at(-1).i, at: to }] };
}
module.exports = { read };
