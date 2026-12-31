'use strict';
// The desk of ./desk.js with the source side as well: the real reader of files, a pretend one of pictures, windows with their
// words, Explorer with what is picked in it, and mails. Papers, names and numbers are made up.
const fs = require('node:fs');
const path = require('node:path');
const { desk } = require('./desk');
const { extract } = require('../../src/main/library/extract');
const { Found } = require('../../src/main/toolkit/found');
const { make } = require('../../src/main/rules/pages');

/** What the reader of pictures gives for these lines; a tab is a gap as wide as between columns. */
function picture(text, { unsure = [], missed = 0 } = {}) {
  let y = 40;
  const lines = text.split('\n').map((l) => {
    let x = 60;
    const words = [];
    for (const part of l.split('\t')) { for (const w of part.split(' ').filter(Boolean)) { words.push({ text: w, x, y, w: w.length * 14, h: 28, ...(unsure.includes(w) && { unsure: true }) }); x += w.length * 14 + 12; } x = Math.max(x + 160, 640); }
    y += 46;
    return words;
  }).filter((l) => l.length);
  return { w: 1240, h: Math.max(1700, y + 60), angle: 0, lang: 'en-US', pages: 1, lines, missed };
}
/** A PDF with these pages; a page of nothing is one that was scanned. */
function pdf(pages) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const [i, text] of pages.entries()) {
    const body = text ? `BT /F1 11 Tf 60 780 Td 16 TL ${text.split('\n').map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ')} ET` : '0 0 m 10 10 l S';
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const n = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; }), start = out.length;
  return Buffer.from(`${out}xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'latin1');
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const para = (s) => `<w:p><w:r><w:t xml:space="preserve">${esc(s)}</w:t></w:r></w:p>`;
/** @param parts texts, and tables as lists of rows */
const docx = (parts) => make({ '[Content_Types].xml': '<Types/>', 'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parts.map((p) => (Array.isArray(p) ? `<w:tbl>${p.map((r) => `<w:tr>${r.map((c) => `<w:tc>${para(c)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>` : para(p))).join('')}</w:body></w:document>` });

/** @returns the desk with `from`, and what the test sets: scans (file name or `name#page` to picture), explorer, words (window id to text), selected, shows (window id to file) */
async function reach(t, options = {}) {
  const d = await desk(t, options), set = { scans: {}, explorer: [], words: {}, selected: null, copied: null, shows: {}, hidden: new Set(), read: [] };
  d.parts.library = { library: { words: async (file, how) => extract(file, how) } };
  d.parts.ocr = { reader: { read: async ({ file, page = 1 }) => {
    set.read.push(`${path.basename(file)}#${page}`);
    const got = set.scans[`${path.basename(file)}#${page}`] ?? set.scans[path.basename(file)] ?? '';
    if (got instanceof Error) throw got;
    return typeof got === 'string' ? picture(got) : got;
  } } };
  const found = new Found({ files: d.ctx.files, get where() { return d.undo.where; }, last: () => null, windows: () => d.input.windows, shown: async (w) => set.shows[w.id] || '', explorer: async () => set.explorer });
  d.parts.toolkit = { inside: { found } };
  d.parts.text = { inside: { selected: { take: async () => set.selected, copiedLines: async () => set.copied } } };
  const was = d.uia.text;
  d.uia.text = async (hwnd, o) => set.words[hwnd] ?? (was ? was(hwnd, o) : '');
  d.uia.address = async (hwnd) => ({ address: 'https://example.com', hidden: set.hidden.has(hwnd) });
  /** Puts a file on the disk of the test. */
  const put = (at, data, age = 0) => { const file = d.at(at); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); if (age) { const time = Date.now() / 1000 - age; fs.utimesSync(file, time, time); } return file; };
  return Object.assign(d, { set, put, from: require('../../src/main/carry-over/from')(d.ctx) });
}
const from = (kind = '', name = '', more = {}) => ({ act: 'carry', from: { kind, name, what: '' }, to: { kind: 'excel', name: 'Expenses', sheet: '' }, want: 'one', only: [], folder: '', count: 0, ...more });
const INVOICE = 'Harbour Print Ltd\n12 Quay Street, Northwick NW9 9ZZ\nInvoice\nInvoice number: HP-2041\nInvoice date: 14 March 2026\nDue date: 13 April 2026\n500 flyers A5    165.50\nSubtotal    165.50\nVAT 20%    33.10\nTotal due    165.50 + 33.10 = 198.60\nTotal    198.60';

module.exports = { reach, from, picture, pdf, docx, INVOICE };
