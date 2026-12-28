'use strict';
// Scope every read to a chosen local file or an explicitly selected attachment.
// The parser and the alignment each have their own cancellable worker.
const fs = require('node:fs/promises');
const path = require('node:path');
const { constants } = require('node:fs');
const { Worker } = require('node:worker_threads');
const { safeStat } = require('../evidence/local');
const { layout } = require('../ocr/layout');
const { sense } = require('../ocr/sense');
const { kindOf } = require('../library/extract');

const extensions = ['pdf', 'docx', 'rtf', 'txt', 'md', 'markdown', 'xlsx', 'csv', 'tsv', 'png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp', 'bmp'];
const limit = (kind) => (['txt', 'md', 'markdown', 'csv', 'tsv'].includes(kind) ? 4 : 30) * 1024 * 1024;
function run(input, signal) {
  signal.throwIfAborted();
  const worker = new Worker(path.join(__dirname, 'worker.js'), {
    workerData: input, resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  return new Promise((resolve, reject) => {
    let done = false;
    const stop = () => finish(Error('Comparison stopped.'));
    const timer = setTimeout(() => finish(Error('That took too long. Please compare smaller sections.')), 35000);
    function finish(err, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      worker.terminate().catch(() => {});
      err ? reject(err) : resolve(value);
    }
    worker.once('message', ({ error, result }) => finish(error && Error(error), result));
    worker.once('exit', () => finish(Error('The reader stopped. Try a smaller file.')));
    worker.once('error', () => finish(Error('I couldn’t read this file. Try a smaller or undamaged copy.')));
    signal.addEventListener('abort', stop, { once: true });
  });
}

const stamp = (stat) => [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('-');
async function local(file, signal) {
  const kind = kindOf(file);
  if (!extensions.includes(kind)) throw Error('Choose a supported document, scan or sheet.');
  const stat = await safeStat(file, signal);
  if (!stat.size || stat.size > limit(kind)) throw Error('Choose a nonempty file up to ' + (limit(kind) >> 20) + ' MB.');
  return { file, name: path.basename(file), kind, stamp: stamp(stat), time: Number(stat.mtimeMs) };
}
const stale = () => { throw Error('One of the files was changed or moved. Choose the two versions again.'); };
async function current(source, signal) {
  signal.throwIfAborted();
  if (source.file && (stamp(await safeStat(source.file, signal)) !== source.stamp || source.allowed?.() === false)) stale();
  signal.throwIfAborted();
}
async function bytes(source, signal) {
  if (!source.file) return source.data;
  await current(source, signal);
  const handle = await fs.open(source.file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const stat = await handle.stat({ bigint: true });
    if (!stat.isFile() || stamp(stat) !== source.stamp) stale();
    const data = Buffer.alloc(Number(stat.size));
    for (let offset = 0; offset < data.length;) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (!bytesRead) stale();
      offset += bytesRead;
    }
    await current(source, signal);
    return data;
  } finally { await handle.close(); }
}

async function scan(source, pages, { signal, reader, progress }) {
  if (!reader || reader.able === false) throw Error('A scan needs Windows text recognition. Choose a copy with selectable text.');
  if (pages.length > 60) throw Error('Compare up to 60 scanned pages at a time.');
  let temp, file = source.file;
  const blocks = [];
  try {
    if (!file && source.kind === 'pdf') {
      // Windows can only render PDFs by path. Never use a mail-supplied filename.
      temp = await fs.mkdtemp(path.join(require('node:os').tmpdir(), 'bob-scan-'));
      file = path.join(temp, 'scan.pdf');
      await require('../safe-file').write(file, source.data, { signal });
    }
    for (const page of pages) {
      await current(source, signal);
      progress?.('Reading scan · page ' + page);
      const read = await reader.read({ ...(file ? { file } : { data: source.data }), page, signal });
      signal.throwIfAborted();
      const { unsure, doubts, blocks: found } = layout(read);
      const weak = read.missed > 0.15 || sense(read.lines).doubt;
      for (const p of found) {
        const hints = [...unsure, ...doubts].filter((s) => p.text.includes(s)).slice(0, 50);
        blocks.push({ text: p.text.replace(/\t/g, ' | '), page, where: 'Page ' + page, head: p.head,
          scan: true, doubt: weak || hints.length > 0, hints });
      }
    }
    return blocks;
  } finally {
    if (temp) {
      for (const suffix of ['', '.new']) await fs.unlink(file + suffix).catch(() => {});
      await fs.rmdir(temp).catch(() => {});
    }
  }
}

async function read(source, options) {
  const { signal } = options;
  const data = await bytes(source, signal);
  const result = await run({ kind: source.kind, data }, signal);
  const { scans, warnings } = result;
  if (scans.length) {
    const selectable = new Set(result.blocks.filter((b) => !/^(?:page\s*)?\d{1,4}$/i.test(b.text)).map((b) => b.page));
    // The library flags very short pages for OCR, including legitimate
    // single-line totals. Keep their selectable text if OCR is unavailable.
    const found = await scan(source, scans, options).catch((err) => {
      signal.throwIfAborted();
      if (scans.some((n) => !selectable.has(n))) throw err;
      return [];
    });
    const seen = new Set(found.map((b) => b.page));
    const missed = scans.filter((page) => !seen.has(page));
    if (missed.length) warnings.push('I couldn’t read ' + (missed.length === 1 ? 'one page' : missed.length + ' pages') + ' of the scan. Look at ' + (missed.length === 1 ? 'it' : 'them') + ' yourself.');
    result.blocks = [...result.blocks.filter((b) => !seen.has(b.page)), ...found].sort((a, b) => a.page - b.page);
  }
  if (!result.tables && !result.blocks.length) throw Error('I found no text in this file that I can read.');
  if (result.blocks.length > 6000 || result.blocks.reduce((n, b) => n + b.text.length, 0) > 1000000) throw Error('That is too long for one comparison. Up to 6,000 paragraphs work.');
  result.blocks.forEach((b, i) => { b.index = i; });
  await current(source, signal);
  return result;
}

module.exports = { local, read, current, bytes, stamp, extensions, run, limit };
