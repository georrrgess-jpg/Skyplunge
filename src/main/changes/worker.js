'use strict';
// Use the library's decoders before passage indexing folds the original paragraphs.
const { workerData, parentPort } = require('node:worker_threads');
const { createHash } = require('node:crypto');
const { decode, text, markdown, csv, rtf } = require('../library/texts');
const { xlsx, docx } = require('../library/office');
const { compare } = require('./compare');
class Problem extends Error {}

async function parse({ data, kind }) {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const blocks = [], scans = [], warnings = [], tables = [];
  let page = 0, where = '', length = 0, cells = 0, tableRow = false;
  function add(value, head = false) {
    length += value.length;
    if (length > 1000000) throw new Problem('That is too long for one comparison. Up to one million characters for each file work.');
    for (const line of value.split(/\r?\n/)) {
      if (!line.trim()) continue;
      if (blocks.length >= 6000) throw new Problem('That is too long for one comparison. Up to 6,000 paragraphs for each file work.');
      blocks.push({ text: line, head, page, where: where || 'Paragraph ' + (blocks.length + 1), tableRow });
    }
    tableRow = false;
  }
  const out = {
    exactValues: true,
    para: add, head: (s) => add(s, true),
    where(s) {
      page = Number(/^page (\d+)/.exec(s)?.[1] || 0);
      where = s[0].toUpperCase() + s.slice(1);
    },
    rowText(row) {
      tableRow = true;
      return row.map((v) => v.replace(/\s+/g, ' ').trim()).join(' | ');
    },
    table(rows, rowNumbers) {
      if (rows.length > 6000 || tables.length >= 64) throw new Problem('That table is too large for one comparison. Up to 6,000 rows on 64 sheets work.');
      if (!rows.some((r) => r.some(Boolean))) return;
      const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
      cells += width * rows.length;
      if (cells > 75000 || width > 300) throw new Problem('That table is too large for one comparison. Up to 75,000 cells in 300 columns work.');
      length += rows.reduce((n, row) => n + row.join('').length, 0);
      if (length > 1000000) throw new Problem('That is too long for one comparison. Up to one million characters for each file work.');
      tables.push({ name: where.replace(/^sheet /i, ''), rows, rowNumbers });
    },
  };
  if (kind === 'pdf') {
    await require('../library/pdf').pdf(buf, out, { see: (n) => scans.push(n) });
    if (out.privateForm) throw new Problem('This is a form I filled in for you, so I leave its answers alone. Compare the empty form instead.');
    if (page >= 500) warnings.push('I read the first 500 pages. The rest is not in this comparison.');
  } else if (['xlsx', 'docx', 'rtf'].includes(kind)) ({ xlsx, docx, rtf })[kind](buf, out);
  else if (['csv', 'tsv', 'txt', 'md', 'markdown'].includes(kind)) {
    const s = decode(buf);
    if (s.includes('\0')) throw new Problem('That isn’t really a text file, so I can’t read it.');
    ({ csv, tsv: csv, txt: text, md: markdown, markdown })[kind](s, out);
  } else scans.push(1);
  if (['csv', 'tsv', 'xlsx'].includes(kind) && !tables.length) throw new Problem('I found no rows in this table that I can read.');
  return { blocks, warnings, scans, tables: tables.length ? tables : undefined,
    hash: createHash('sha256').update(buf).digest('hex'), kind };
}

async function main(input) {
  if (!input.before) return parse(input);
  const result = compare(input.before, input.after, input.key);
  result.tracked = false;
  // A readable Word file need not be safe to revise. Preflight the same IDs
  // and protections used by Save before offering the tracked option.
  if (input.original && result.changes.length) {
    try {
      const doc = await require('../library/revisions').read(input.original);
      if (doc.sourceHash === input.before.hash) {
        const { edits, order } = require('./output').operations(doc, result, []);
        result.tracked = !!(edits.length || order);
      }
    } catch { /* The portable reading copy still works. */ }
  }
  return result;
}
main(workerData).then((result) => parentPort.postMessage({ result }), (err) => {
  const error = err instanceof Problem || workerData.before ? err.message :
    err.locked ? 'Unlock this document before comparing it.' : 'I couldn’t read that file. Please check the format and try another copy.';
  parentPort.postMessage({ error });
});
