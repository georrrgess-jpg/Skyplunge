'use strict';
// Prints a document, looks where things came to lie, and prints it again when that makes it better: three lines alone on a last
// page are taken back to the page before, a single page that is half empty gets larger letters and more air, "one page" becomes
// one page, and a table of contents gets its numbers. Where things lie stands in the PDF itself: ./page.js puts a mark at every
// heading and at the end.
const fs = require('fs');
const { print: paint, can } = require('../slides/print');
const { page, art, measures } = require('./page');

/** @returns { pages, where: { h12: 3 }, end: { page, y } } y from the bottom, in points */
async function look(file) {
  const { PDFDocument, PDFName, PDFArray } = require('pdf-lib/dist/pdf-lib.min.js'), pdf = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false }), refs = pdf.getPages().map((p) => String(p.ref)), dests = pdf.catalog.lookup(PDFName.of('Dests')), where = {};
  let end = null;
  for (const [name, to] of dests?.entries?.() || []) {
    const list = pdf.context.lookup(to, PDFArray), at = refs.indexOf(String(list.get(0))) + 1, key = name.decodeText();
    if (key === 'end') end = { page: at, y: list.lookup(3).asNumber() }; else if (at) where[key] = at;
  }
  return { pages: refs.length, where, end };
}

const GROWS = { cv: 1.16, programme: 1.22, newsletter: 1.16, handout: 1.14, recipes: 1.16, form: 1.1, plain: 1.12, report: 1.1, manual: 1.1, agreement: 1.06 };
/** @param want how many pages were asked for, 0 when nobody said  @returns { pages, last: how full the last page is, 0 to 1, tight } */
async function print(d, to, { want = 0, signal } = {}) {
  const [w, h] = d.size, size = { w: Math.ceil((w * 96) / 72), h: Math.ceil((h * 96) / 72) }, stop = () => { if (signal?.aborted) throw new Error('stopped'); };
  let got;
  const once = async (tight) => {
    stop();
    d.tight = tight;
    await paint('pdf', page(d), to, size);
    got = await look(to);
    const full = got.end ? 1 - (got.end.y - d.bottom) / (h - d.bottom - d.top) : 1;
    return (got = { ...got, tight, last: Math.max(0, Math.min(1, full)) });
  };
  const first = await once(1), cover = d.cover ? 1 : 0;
  let best = first;
  if (want && first.pages > want) { for (const t of [0.95, 0.9, 0.86, 0.82]) { best = await once(t); if (best.pages <= want) break; } if (best.pages > want && first.pages <= best.pages) best = first; }
  else if (!want && first.pages > 1 + cover && first.last < 0.24) { for (const t of [0.96, 0.92, 0.88]) { best = await once(t); if (best.pages < first.pages) break; } if (best.pages >= first.pages) best = first; }
  else if (first.pages === 1 && first.last < 0.72 && GROWS[d.type]) { for (const t of [Math.min(GROWS[d.type], Math.sqrt(0.86 / Math.max(0.2, first.last))), 1 + (GROWS[d.type] - 1) / 2]) { best = await once(t); if (best.pages === 1) break; } if (best.pages > 1) best = first; }
  const single = best.pages === 1;
  // The number of a page that is the only one, and the numbers in the contents, are known only now.
  if (best !== got || (single && !d.pagesSeen) || (d.contents && !d.where)) { d.pagesSeen = best.pages; d.where = d.contents ? best.where : null; best = await once(best.tight); }
  d.pagesSeen = best.pages;
  return best;
}

/** The band or the cover of the Word file is one picture behind the words. @returns the page that draws it, and how large it is */
function backdrop(d, high) {
  measures(d);
  const { look: k, size: [W, H] } = d, { address } = require('../pictures'), i = d.pictures?.[d.shots.findIndex((s) => s.for === 'head')], tall = d.cover ? H : high, inner = (w, h) => (i ? `<img src="${address(i)}" style="width:100%;height:100%;object-fit:cover;display:block">` : art(d, Math.round(w), Math.round(h))), fill = (x, y, w, h) => `<div style="position:absolute;left:${x}pt;top:${y}pt;width:${w}pt;height:${h}pt;overflow:hidden">${inner(w, h).replace('<svg ', '<svg style="width:100%;height:100%;display:block" ')}</div>`;
  return { w: W, h: tall, html: `<!doctype html><style>html,body{margin:0;background:#${k.deep}}</style>${d.cover ? fill(0, H / 2, W, H / 2) : fill(W * 0.64, 0, W * 0.36, tall)}` };
}

module.exports = { print, look, backdrop, can };
