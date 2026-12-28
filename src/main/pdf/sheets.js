'use strict';
// The pages themselves: another order, turned, some of them gone. And scans: laid straight, and with their words behind the
// picture, so that they can be found and copied.
const { pdfLib, said } = require('./open');
const { N, mul } = require('./walk');
const { frame } = require('./frame');
const { notes, takeOff } = require('./notes');
const { sweep } = require('./tidy');
const { read, number } = require('./content');
const { contentsOf } = require('./walk');
const { Pen } = require('./pen');
const { common } = require('./typeface');

/** @param list [{ page, turn }] the pages in their new order, `turn` clockwise and on top of how it lies now */
function arrange(doc, list) {
  const { PDFNumber, PDFDict } = pdfLib(), { context } = doc, old = doc.getPages();
  if (!list.length) throw said('At least one page has to stay', 'none');
  if (list.some(({ page }) => !old[page - 1])) throw said(`It only has ${old.length} page${old.length === 1 ? '' : 's'}`, 'none');
  // What a page has from the group it was in goes with it.
  for (const p of old) for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) if (!p.node.has(N(k))) { const v = p.node.getInheritableAttribute(N(k)); if (v) p.node.set(N(k), v); }
  const keep = new Set(list.map((l) => l.page));
  old.forEach((p, i) => { if (!keep.has(i + 1)) { const all = notes(p); if (all.length) takeOff(doc, p, all); } });
  const used = new Set(), refs = list.map(({ page, turn = 0 }) => {
    const p = old[page - 1];
    let { node, ref } = p;
    if (used.has(page)) { node = p.node.clone(context); node.delete(N('Annots')); ref = context.register(node); }
    used.add(page);
    if (turn) node.set(N('Rotate'), PDFNumber.of((((frame(p).angle + turn) % 360) + 360) % 360));
    return [ref, node];
  });
  const root = context.register(context.obj({ Type: 'Pages', Kids: refs.map(([r]) => r), Count: refs.length }));
  for (const [, node] of refs) node.set(N('Parent'), root);
  doc.catalog.set(N('Pages'), root);
  doc.catalog.delete(N('PageLabels'));
  doc.catalog.delete(N('StructTreeRoot'));
  // A document of pdf-lib keeps its list of pages.
  doc.pageCache?.invalidate?.();
  doc.pageCount = undefined;
  const marks = doc.catalog.lookup(N('Outlines'));
  if (marks instanceof PDFDict && keep.size < old.length) prune(doc, marks, new Set(refs.map(([r]) => r.tag)));
  sweep(doc);
  return doc;
}
/** Chapters whose page is gone would lead nowhere, and keep that page in the file. */
function prune(doc, top, pages) {
  const { PDFDict, PDFArray, PDFRef } = pdfLib(), seen = new Set();
  const dead = (d) => { const a = d.lookup(N('A')), dest = d.lookup(N('Dest')) || (a instanceof PDFDict ? a.lookup(N('D')) : null); return dest instanceof PDFArray && dest.size() && dest.get(0) instanceof PDFRef && !pages.has(dest.get(0).tag); };
  const walk = (parent) => {
    for (let d = parent.lookup(N('First')); d instanceof PDFDict && !seen.has(d); d = d.lookup(N('Next'))) { seen.add(d); if (dead(d)) d.delete(N('Dest')), d.delete(N('A')); walk(d); }
  };
  walk(top);
}

/** @param tilts [{ page, degrees }] how far the lines go down to the right */
function straighten(doc, tilts) {
  const pages = doc.getPages();
  let count = 0;
  for (const { page: nr, degrees } of tilts) {
    const page = pages[nr - 1];
    if (!page || !(Math.abs(degrees) >= 0.15 && Math.abs(degrees) < 20)) continue;
    const f = frame(page), { PDFArray, PDFRef } = pdfLib(), { context } = doc, a = (degrees * Math.PI) / 180, cx = f.box.x + f.box.w / 2, cy = f.box.y + f.box.h / 2;
    const m = mul(mul([1, 0, 0, 1, -cx, -cy], [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), [1, 0, 0, 1, cx, cy]);
    let depth = 0;
    for (const { op } of read(contentsOf(page).bytes).ops) if (op === 'q') depth++; else if (op === 'Q') depth = Math.max(0, depth - 1);
    const old = page.node.get(N('Contents')), there = old instanceof PDFRef ? context.lookup(old) : old, list = there instanceof PDFArray ? there.asArray() : old ? [old] : [];
    page.node.set(N('Contents'), context.obj([context.register(context.stream(`q\n${m.map((v) => number(v)).join(' ')} cm\n`)), ...list, context.register(context.stream(`${'\nQ'.repeat(depth + 1)}\n`))]));
    count++;
  }
  return count;
}

/** @param sheets [{ page, lines: [[{ x, y, w, h, text }]] }] in points as it is seen */
function searchable(doc, sheets) {
  const pen = new Pen(doc), pages = doc.getPages(), all = sheets.flatMap((s) => s.lines.flat().map((w) => w.text)), odd = all.filter((t) => !common(t)), join = [...new Set(odd.join(''))].join('');
  let count = 0;
  for (const { page: nr, lines } of sheets) for (const line of lines) {
    const foot = [...line].map((w) => w.y + w.h).sort((a, b) => a - b)[line.length >> 1], tall = Math.max(...line.map((w) => w.h));
    line.forEach((w, i) => {
      const text = w.text.trim(), next = line[i + 1];
      if (!text || !(w.w > 0)) return;
      const letters = common(text) ? text : [...text].filter((c) => { try { pen.face({}, common(c) ? c : join); return true; } catch { return common(c); } }).join('');
      if (!letters) return;
      // The gap belongs to the word before it, so that a copied line keeps its spaces.
      const gap = next && next.x > w.x + w.w && next.x - w.x - w.w < tall * 1.5, size = Math.max(3, Math.min(60, tall * 0.95));
      pen.text(pages[nr - 1], { text: letters + (gap ? ' ' : ''), x: w.x, y: foot - tall * 0.18, size, wide: gap ? next.x - w.x : w.w, hidden: true, all: common(letters) ? '' : `${join} ` });
      count++;
    });
  }
  pen.finish();
  return count;
}

module.exports = { arrange, straighten, searchable };
