'use strict';
// Marks in a PDF: where every letter stands, and a copy with real highlights that any PDF program shows and can take out
// again. The original is only read.
const { load } = require('../library/pdf');

const PAGES = 300;
const MARGIN = 9; // points; how big the small sign beside a mark is
const COLOR = [[1, 0.88, 0.53], [0.72, 0.82, 1]]; // what matters, what speaks against it; the letters show through
const INK = [[0.54, 0.35, 0], [0.18, 0.38, 0.72]];
const SAID = ['Main point', 'Number or date', 'Answer to your question', 'Speaks against it'];

const middle = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 10);
/** How wide a letter is beside others, roughly. Lines are exact at both ends; this only counts where a sentence ends inside one. */
const width = (c) => (/[il.,:;'|!jI ’]/.test(c) ? 0.5 : /[ftr()\-]/.test(c) ? 0.65 : /[mwMW—]/.test(c) ? 1.5 : /[A-Z]/.test(c) ? 1.25 : 1);

/** One page as lines of letters, and each letter with its place: { text, at: [[item, index]], y, x, end, size }. */
function linesOf(items) {
  const lines = [];
  let now = null;
  for (const it of items) {
    if (typeof it.str !== 'string' || (it.str.trim() && Math.abs(it.transform[1]) > Math.abs(it.transform[0]) * 0.1)) continue; // written upwards, as in a margin
    const [, , , , x, y] = it.transform, size = it.height || Math.abs(it.transform[3]);
    if (now && it.str && Math.abs(now.y - y) > Math.max(2, now.size * 0.5) && !(size < now.size * 0.8 && Math.abs(now.y - y) < now.size)) now = null; // small and a little higher: a footnote's number
    if (!now && !it.str.trim()) continue;
    if (now && it.str.trim() && (x < now.end - now.size * 2 || x - now.end > size * 1.8)) now = null; // the next column
    if (!now) lines.push((now = { text: '', at: [], y, x, end: x, size: 0 }));
    if (it.str && now.text && x - now.end > size * 0.15 && !/\s$/.test(now.text) && !/^\s/.test(it.str)) now.text += ' ', now.at.push(null);
    for (let i = 0; i < it.str.length; i++) now.text += /\s/.test(it.str[i]) ? ' ' : it.str[i], now.at.push([it, i]);
    now.end = Math.max(now.end, x + it.width);
    if (it.str.trim()) now.size = Math.max(now.size, size);
    if (it.hasEOL) now = null;
  }
  return lines.filter((l) => l.text.trim());
}

/** Puts lines together to paragraphs. A paragraph may go on over the end of a column or of a page. */
function blocksOf(pages) {
  const all = pages.flat(), usual = middle(all.flatMap((l) => Array(Math.ceil(l.text.length / 20)).fill(Math.round(l.size * 2) / 2)));
  // The same line at the head or the foot of many pages, and the number of the page.
  const often = new Map(), key = (l) => `${Math.round(l.y / 4)} ${l.text.replace(/\d+/g, '#').trim()}`;
  for (const p of pages) for (const k of new Set(p.map(key))) often.set(k, (often.get(k) || 0) + 1);
  const blocks = [];
  let now = null, before = null;
  for (const [n, page] of pages.entries()) {
    const gaps = middle(page.slice(1).map((l, i) => page[i].y - l.y).filter((g) => g > 1 && g < usual * 4)), top = Math.max(...page.map((l) => l.y)), foot = Math.min(...page.map((l) => l.y));
    for (const l of page) {
      if (((often.get(key(l)) || 0) > Math.max(2, pages.length * 0.4) || /^\s*(?:page\s+)?\d{1,4}(?:\s*(?:\/|of)\s*\d+)?\s*$/i.test(l.text)) && (l.y > top - usual * 2 || l.y < foot + usual * 2)) continue;
      const text = l.text.trim(), head = (l.size > usual * 1.15 || /^(?:\d+(?:\.\d+)*\.?|§ ?\d+)\s+\p{Lu}[^.;]{2,60}$/u.test(text)) && text.length < 120 && !/[.;,]$/.test(text);
      const close = before && before.n === n && before.y - l.y > 0 && before.y - l.y < Math.max(gaps * 1.4, usual * 1.3) && l.x < before.end;
      const small = l.size < usual * 0.86;
      // The end of a line in the middle of a sentence, and it goes on in the next column or on the next page.
      const over = now && !now.head && !close && !small && /[\p{L},;(-]\s*$/u.test(now.text) && /^\s*[\p{Ll}(]/u.test(l.text) && Math.abs(l.size - before.size) < 1;
      const item = /^\s*(?:[•▪◦‣●–-]|\(?(?:\d{1,3}|[a-z]|[ivx]{2,4})[.)])\s/i.test(l.text);
      if (!now || head !== now.head || item || !(close || over) || (close && Math.abs(l.size - before.size) > usual * 0.2 && !head)) blocks.push((now = { text: '', at: [], head }));
      if (/\p{L}-\s*$/u.test(now.text) && /^\s*\p{Ll}/u.test(l.text)) while (/[\s-]$/.test(now.text)) now.text = now.text.slice(0, -1), now.at.pop();
      else if (now.text && !/\s$/.test(now.text)) now.text += ' ', now.at.push(null);
      now.text += l.text;
      for (const a of l.at) now.at.push(a && [n, l, ...a]);
      before = { ...l, n };
    }
  }
  return blocks;
}

/** @returns { title, blocks: [{ kind, text, at }], partly, scan } at: for each letter the page, its line, its piece and its place in that */
async function read(bytes) {
  const { getDocument, VerbosityLevel } = await load();
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: VerbosityLevel.ERRORS, disableFontFace: true, useSystemFonts: false, isOffscreenCanvasSupported: false, isImageDecoderSupported: false, useWasm: false, stopAtErrors: false });
  try {
    const doc = await task.promise, pages = [];
    const { info } = await doc.getMetadata().catch(() => ({}));
    for (let n = 1; n <= Math.min(doc.numPages, PAGES); n++) {
      const page = await doc.getPage(n);
      pages.push(linesOf((await page.getTextContent()).items));
      page.cleanup();
    }
    const blocks = blocksOf(pages).map((b) => ({ kind: b.head ? 'h' : 'p', text: b.text, at: b.at }));
    return { title: String(info?.Title || '').trim(), blocks, pages: doc.numPages, partly: doc.numPages > PAGES, scan: pages.flat().reduce((n, l) => n + l.text.length, 0) < pages.length * 40 };
  } catch (e) {
    throw e?.name === 'PasswordException' ? Error('That PDF is locked with a password.') : e;
  } finally {
    await task.destroy();
  }
}

/** The boxes round some letters of a block, one for each line: [{ page, x, y, w, h }]. */
function boxes(block, from, to) {
  const rows = new Map();
  for (let i = from; i < to; i++) {
    const at = block.at[i];
    if (!at || !block.text[i].trim()) continue;
    const [page, line, item, k] = at, all = item.str;
    let before = 0, whole = 0;
    for (let j = 0; j < all.length; j++) { const w = width(all[j]); if (j < k) before += w; whole += w; }
    const x = item.transform[4] + (item.width * before) / whole, end = x + (item.width * width(all[k])) / whole, row = rows.get(line);
    if (row) row.x = Math.min(row.x, x), row.end = Math.max(row.end, end);
    else rows.set(line, { page, x, end, left: line.x, y: line.y - line.size * 0.24, h: line.size * 1.2 });
  }
  return [...rows.values()].map(({ page, x, end, left, y, h }) => ({ page, left, x: x - 0.8, y, w: end - x + 1.6, h }));
}

const n2 = (n) => String(Math.round(n * 100) / 100);
/** The small sign beside a mark, drawn as in the page of a browser: a star, a hash, a tick, an exclamation mark. */
function sign(kind, x, y, ink) {
  const s = MARGIN / 16, p = (a, b) => `${n2(x + a * s)} ${n2(y + (16 - b) * s)}`, k = 4.42, line = (...pts) => pts.map(([a, b], i) => `${p(a, b)} ${i ? 'l' : 'm'}`).join(' ') + ' S';
  const disc = `${p(16, 8)} m ${p(16, 8 + k)} ${p(8 + k, 16)} ${p(8, 16)} c ${p(8 - k, 16)} ${p(0, 8 + k)} ${p(0, 8)} c ${p(0, 8 - k)} ${p(8 - k, 0)} ${p(8, 0)} c ${p(8 + k, 0)} ${p(16, 8 - k)} ${p(16, 8)} c f`;
  const inside = kind === 0 ? [[8, 3.2], [9.5, 6.2], [12.8, 6.7], [10.4, 9], [11, 12.3], [8, 10.7], [5, 12.3], [5.6, 9], [3.2, 6.7], [6.5, 6.2]].map(([a, b], i) => `${p(a, b)} ${i ? 'l' : 'm'}`).join(' ') + ' f'
    : kind === 1 ? [line([6.7, 3.5], [5.7, 12.5]), line([10.3, 3.5], [9.3, 12.5]), line([3.5, 6.3], [12.5, 6.3]), line([3.2, 9.7], [12.2, 9.7])].join(' ')
      : kind === 2 ? line([3.7, 8.3], [6.6, 11.2], [12.3, 5]) : `${line([8, 3.8], [8, 8.8])} ${line([8, 11.7], [8, 12])}`;
  return `q ${ink.map(n2).join(' ')} rg ${disc} 1 1 1 rg 1 1 1 RG ${n2(1.8 * s)} w 1 J 1 j ${inside} Q`;
}

/** @param marks [{ b, s, e, kind }]  @returns { bytes, signed, count } */
async function copy(bytes, blocks, marks) {
  const { PDFDocument, PDFName, PDFString, PDFHexString } = require('pdf-lib/dist/pdf-lib.min.js');
  let doc;
  try { doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }); } catch (e) {
    throw Error(/encrypted/i.test(e.message) ? 'That PDF is protected, so I can’t put marks into a copy of it.' : 'That PDF is damaged, so I can’t write a copy of it.');
  }
  const { context } = doc, pages = doc.getPages();
  let count = 0;
  for (const m of marks) {
    const all = boxes(blocks[m.b], m.s, m.e), against = m.kind === 3 ? 1 : 0;
    let first = true;
    for (const page of new Set(all.map((r) => r.page))) {
      const here = all.filter((r) => r.page === page), node = pages[page]?.node;
      if (!node) continue;
      const area = pages[page].getCropBox(), sx = here[0].left - MARGIN - 3, room = first && sx > area.x, sy = here[0].y + (here[0].h - MARGIN) / 2;
      const x = Math.min(...here.map((r) => r.x), ...(room ? [sx] : [])) - 1, y = Math.min(...here.map((r) => r.y), ...(room ? [sy] : [])) - 1;
      const rect = [x, y, Math.max(...here.map((r) => r.x + r.w)) + 1, Math.max(...here.map((r) => r.y + r.h), ...(room ? [sy + MARGIN] : [])) + 1];
      // The color multiplies with what is under it, so black letters stay black.
      const draw = `q /M gs ${COLOR[against].map(n2).join(' ')} rg ${here.map((r) => `${n2(r.x)} ${n2(r.y)} ${n2(r.w)} ${n2(r.h)} re`).join(' ')} f Q${room ? '\n' + sign(m.kind, sx, sy, INK[against]) : ''}`;
      const look = context.register(context.flateStream(draw, { Type: 'XObject', Subtype: 'Form', BBox: rect, Group: { S: 'Transparency', Type: 'Group' }, Resources: { ExtGState: { M: { Type: 'ExtGState', BM: 'Multiply' } } } }));
      const note = context.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: rect, C: COLOR[against], F: 4, CA: 1, AP: { N: look }, P: pages[page].ref,
        QuadPoints: here.flatMap((r) => [r.x, r.y + r.h, r.x + r.w, r.y + r.h, r.x, r.y, r.x + r.w, r.y]) });
      note.set(PDFName.of('Contents'), PDFHexString.fromText(SAID[m.kind]));
      note.set(PDFName.of('T'), PDFHexString.fromText('Bob'));
      note.set(PDFName.of('NM'), PDFString.of(`bob-${m.b}-${m.s}-${page}`));
      node.addAnnot(context.register(note));
      first = false;
    }
    if (!first) count++;
  }
  return { bytes: await doc.save({ useObjectStreams: true }), signed: Buffer.from(bytes).includes('/ByteRange'), count };
}

module.exports = { read, copy, boxes, blocksOf, linesOf, SAID };
