'use strict';
// The comments in a PDF with the words they stand on. A PDF is only read: the list, the text beside it and the answers
// are for the eye, and nothing is written into the file.
const { load } = require('../library/pdf');
const { sentences } = require('../text/demands');
const { fail } = require('./docx');

const PAGES = 400, KINDS = new Set(['Text', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'FreeText', 'Caret', 'Square', 'Circle', 'Ink', 'Line', 'Polygon', 'PolyLine', 'Stamp', 'FileAttachment']), MARKS = new Set(['Highlight', 'Underline', 'StrikeOut', 'Squiggly']);
const when = (s) => { const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s || ''); return m ? `${m[1]}-${m[2] || '01'}-${m[3] || '01'}T${m[4] || '00'}:${m[5] || '00'}:00` : ''; };

/** The lines of a page as paragraphs, and where each piece of text stands in them. */
function paragraphs(items, page, rows) {
  const lines = [];
  let now = null;
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const [, , , d, x, y] = it.transform, size = it.height || Math.abs(d) || 10;
    if (now && it.str && Math.abs(now.y - y) > Math.max(2, size * 0.5)) now = null;
    if (!now && !it.str.trim()) continue;
    if (!now) lines.push(now = { y, size, x, end: x, parts: [], text: '' });
    if (it.str && now.text && x - now.end > size * 0.15 && !/\s$/.test(now.text) && !/^\s/.test(it.str)) now.text += ' ';
    if (it.str.trim()) { now.parts.push({ from: now.text.length, text: it.str, x, y, w: it.width, h: size }); now.size = Math.max(now.size, size); }
    now.text += it.str;
    now.end = x + it.width;
    if (it.hasEOL) now = null;
  }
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
    const step = s.w / Math.max(1, s.text.length), a = Math.max(0, Math.round((q.x1 - s.x) / step)), b = Math.min(s.text.length, Math.round((q.x2 - s.x) / step));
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
  const { getDocument, VerbosityLevel } = await load(), rows = [], notes = [], threads = [];
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: VerbosityLevel.ERRORS, disableFontFace: true, useSystemFonts: false, isOffscreenCanvasSupported: false, isImageDecoderSupported: false, useWasm: false, isEvalSupported: false });
  let bare = 0, pages = 0, title = '';
  try {
    const pdf = await task.promise;
    pages = pdf.numPages;
    title = (await pdf.getMetadata().catch(() => ({}))).info?.Title || '';
    for (let n = 1; n <= Math.min(pages, PAGES); n++) {
      const page = await pdf.getPage(n), spots = paragraphs((await page.getTextContent()).items, n, rows);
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
