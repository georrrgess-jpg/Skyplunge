'use strict';
// A file to its passages, whatever kind it is.
const fs = require('fs');
const path = require('path');
const { Reader, passages } = require('./passages');
const { docx, pptx, xlsx } = require('./office');
const { decode, text, markdown, csv, html, rtf, eml } = require('./texts');

const MB = 1 << 20;
const KINDS = {
  txt: [text, 2], md: [markdown, 2], markdown: [markdown, 2], csv: [csv, 4], tsv: [csv, 4], html: [html, 4], htm: [html, 4],
  docx: [docx, 40, true], docm: [docx, 40, true], xlsx: [xlsx, 30, true], xlsm: [xlsx, 30, true], pptx: [pptx, 80, true], pptm: [pptx, 80, true],
  rtf: [rtf, 20, true], eml: [eml, 25, true],
  pdf: [(...args) => require('./pdf').pdf(...args), 80, true],
};
const kindOf = (file) => path.extname(file).slice(1).toLowerCase();
const canRead = (file) => Object.hasOwn(KINDS, kindOf(file));

/**
 * @param pause called now and then in long ones, so that others get their turn
 * @returns { title, passages: [{ where, head, text }], locked }
 */
async function extract(file, { pause } = {}) {
  const [read, most, whole] = KINDS[kindOf(file)];
  const out = new Reader();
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
  if (buf.length) await read(whole ? buf : decode(buf), out, { pause });
  return { title: out.title.slice(0, 200), passages: passages(out.blocks) };
}

module.exports = { extract, canRead, kindOf };
