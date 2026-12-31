'use strict';
// A file to its passages, whatever kind it is.
const fs = require('fs');
const path = require('path');
const { Reader, passages } = require('./passages');
const { docx, pptx, xlsx } = require('./office');
const { Lines } = require('./lines');
const { decode, text, markdown, csv, html, rtf, eml } = require('./texts');

const MB = 1 << 20;
const KINDS = {
  txt: [text, 2], md: [markdown, 2], markdown: [markdown, 2], csv: [csv, 4], tsv: [csv, 4], html: [html, 4], htm: [html, 4],
  docx: [docx, 40, true], docm: [docx, 40, true], xlsx: [xlsx, 30, true], xlsm: [xlsx, 30, true], pptx: [pptx, 80, true], pptm: [pptx, 80, true],
  rtf: [rtf, 20, true], eml: [eml, 25, true],
  pdf: [(...args) => require('./pdf').pdf(...args), 80, true],
};
// Their text comes from the reader of pictures (../ocr), later and one at a time.
const PICTURE = /\.(?:png|jpe?g|webp|bmp|tiff?|heic)$/i;
const kindOf = (file) => path.extname(file).slice(1).toLowerCase();
const canRead = (file) => Object.hasOwn(KINDS, kindOf(file));

/**
 * @param pause called now and then in long ones, so that others get their turn
 * @param seen what the reader of pictures found: page to [{ text, head }]
 * @param lines as it stands on the page, for who takes values out of it: `tables` as well, [{ where, rows }]
 * @returns { title, passages: [{ where, head, text }], scans: the pages without words that `seen` does not have }
 */
async function extract(file, { pause, seen, lines = false } = {}) {
  if (PICTURE.test(file)) {
    const out = new Reader();
    see(out, seen?.get(1));
    return { title: '', passages: passages(out.blocks), scans: seen ? [] : [1] };
  }
  const [read, most, whole] = KINDS[kindOf(file)];
  const out = lines ? new Lines() : new Reader(), scans = [];
  const { size } = await fs.promises.stat(file);
  if (whole && size > most * MB) return { title: '', passages: [], large: true };
  let buf;
  if (whole || size <= most * MB) buf = await fs.promises.readFile(file);
  else {
    const f = await fs.promises.open(file);
    try {
      buf = Buffer.alloc(most * MB);
      await f.read(buf, 0, buf.length, 0);
    } finally {
      await f.close();
    }
  }
  if (buf.length) await read(whole ? buf : decode(buf), out, { pause, see: (n) => (seen ? see(out, seen.get(n)) : scans.push(n)) });
  if (out.privateForm) return { privateForm: true, title: '', passages: [], scans: [] };
  if (lines) return { title: out.title.slice(0, 200), passages: out.pages(), tables: out.tables, scans };
  return { title: out.title.slice(0, 200), passages: passages(out.blocks), scans };
}

/** Puts what was read from a picture where the words of a page would be. */
function see(out, blocks = []) {
  for (const b of blocks) b.head ? out.head(b.text) : out.para(b.text.replace(/\t/g, ' | '));
}

module.exports = { extract, canRead, kindOf, PICTURE };
