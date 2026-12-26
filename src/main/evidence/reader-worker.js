'use strict';
// Read just the selected file, without an index, OCR, or a copy on disk.
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { parentPort, workerData } = require('node:worker_threads');
const { Reader, passages } = require('../library/passages');
const { decode, text, markdown, csv, rtf } = require('../library/texts');
const { docx, xlsx, pptx } = require('../library/office');
const { localCells, tableLines, textTables } = require('./match');

const CHARS = 500000;
const PLAIN = { txt: text, md: markdown, markdown, csv, tsv: csv };
const OFFICE = { docx, docm: docx, xlsx, xlsm: xlsx, pptx, pptm: pptx, rtf };
class Unreadable extends Error {}
const fail = (reason) => { throw new Unreadable(reason); };
const tooLong = () => fail('This document is too long. Choose a section with at most 500,000 characters.');
const changed = () => fail('The file changed while it was being read. Choose it again.');
const same = (a, b) => b.isFile() && a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;

// A final paragraph can exceed the library's soft limit without losing any text.
// Record the cutoff only when a decoder checks whether it can continue.
class DocumentReader extends Reader {
  // Outer delimiters keep a leading or trailing empty cell through whitespace trimming.
  rowText(row) {
    return '| ' + row.map((cell) => cell.replace(/\s+/g, ' ').trim()).join(' | ') + ' |';
  }

  get full() {
    if (!super.full) return false;
    this.truncated = true;
    return true;
  }
}

// Check folders from the root down, so even a junction on the way cannot send us off this PC.
// extract(path) would reopen it. Feed the same library decoders from the checked handle instead.
async function bytes(file, kind) {
  const checkedStat = () => new Promise((resolve) => {
    parentPort.once('message', resolve);
    parentPort.postMessage({ checkLocal: true });
  });
  const before = await checkedStat();
  if (!before.size) fail('This file is empty.');
  const mb = PLAIN[kind] ? 2 : 30;
  if (before.size > mb * 1024 * 1024) fail('This file is too large. Choose a file up to ' + mb + ' MB.');
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    if (!same(before, await handle.stat({ bigint: true }))) changed();
    const buf = Buffer.alloc(Number(before.size));
    for (let offset = 0; offset < buf.length;) {
      const { bytesRead } = await handle.read(buf, offset, buf.length - offset, offset);
      if (!bytesRead) changed();
      offset += bytesRead;
    }
    const after = await handle.stat({ bigint: true });
    if (!same(before, after) || !same(await checkedStat(), after)) changed();
    return buf;
  } finally {
    await handle.close();
  }
}

// The library's sentence splitter for long paragraphs can discard text before a decimal
// point. Give it short source lines, keeping long unbroken rows whole for exact citations.
function sources(blocks) {
  const parts = [];
  let pending = [], letters = 0;
  const add = ({ where, text }, rows) => {
    letters += text.length;
    if (letters > CHARS) tooLong();
    if (parts.length >= 4096) fail('This document has too many sections. Choose a smaller document.');
    parts.push({ where: where && where.length <= 160 ? where : 'passage ' + (parts.length + 1), text, rows });
  };
  const flush = () => {
    let start = 0;
    for (const part of passages(pending)) {
      // Structured rows are rendered as single lines. Keep their cell boundaries
      // local to the worker, including when one table fills several passages.
      const end = pending[0].cells ? start + part.text.split('\n').length : 0;
      add(part, end ? pending.slice(start, end) : undefined);
      start = end;
    }
    pending = [];
  };
  for (const block of blocks) {
    if (pending.length && !!block.cells !== !!pending[0].cells) flush();
    const source = block.text || block.head; // A heading may itself be a field.
    for (const text of source.length <= 700 ? [source] : source.split('\n')) {
      if (!text) continue;
      const line = { where: block.where, text, cells: block.cells };
      if (text.length <= 700) pending.push(line);
      else {
        flush();
        add(line, block.cells && [line]);
      }
    }
  }
  flush();
  return parts;
}

async function read({ file, kind, fields }) {
  const buf = await bytes(file, kind);
  const out = new DocumentReader(), scans = [], warnings = [];
  const sheet = OFFICE[kind] === xlsx, table = sheet || PLAIN[kind] === csv;
  let pages = 0, capped = false;
  if (table) out.table = (rows) => {
    if (rows.length >= (sheet ? 6000 : 20000)) capped = true;
    for (const entries of tableLines(rows, fields)) {
      if (out.full) break;
      if (!entries.length) continue;
      if (entries.length > 16) capped = true;
      const cells = entries.slice(0, 16), text = cells.map((cell) => cell.quote).join(' | ');
      out.para(text);
      out.blocks.at(-1).cells = cells;
    }
  };
  if (kind === 'pdf') {
    await require('../library/pdf').pdf(buf, out, { see: (n) => scans.push(n), pause: () => pages++ });
  } else if (PLAIN[kind]) {
    const source = decode(buf);
    if (source.length > CHARS) tooLong();
    if (source.includes('\0')) fail('This file contains binary data. Choose a text document.');
    if (table && source.split('\n', 20001).length > 20000) capped = true;
    const plain = table || !source.includes('\t') ? source :
      source.split('\n').map((line) => line.includes('\t') ? out.rowText(line.split('\t')) : line).join('\n');
    PLAIN[kind](plain, out);
  } else OFFICE[kind](buf, out);

  if (out.letters > CHARS) tooLong();
  if (out.truncated) warnings.push('The text limit was reached. Later passages may be missing.');
  if (pages >= 500) warnings.push('Only the first 500 PDF pages were checked.');
  if (scans.length) {
    const which = scans.length === 1 ? 'Possible scan on page ' + scans[0] : 'Possible scans on ' + scans.length + ' pages';
    warnings.push(which + '. Text in images was skipped.');
  }
  if (capped) warnings.push('The table may be truncated by the row or column limit.');
  const parts = sources(table ? out.blocks : textTables(out.blocks, fields));
  const pageNumbersOnly = scans.length && scans.length === pages &&
    parts.every((p) => /^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(p.text));
  if (pageNumbersOnly || !parts.some((p) => /[\p{L}\p{N}]/u.test(p.text))) {
    fail(scans.length ? 'No readable text was found. This PDF may be a scan. Choose a copy with selectable text.' : 'This file has no readable text.');
  }
  const cells = localCells(parts, fields);
  return { passages: parts.map(({ where, text }) => ({ where, text })), cells, ...(warnings.length && { warning: warnings.join(' ') }) };
}

read(workerData).then(
  (result) => parentPort.postMessage({ result }),
  (error) => {
    const message = error instanceof Unreadable ? error.message :
      error?.locked ? 'This document is locked with a password.' :
      error?.code === 'ENOENT' ? 'The file could not be found. Choose it again.' :
      'This document could not be read. Check that it is accessible and undamaged.';
    parentPort.postMessage({ error: message });
  }
);
