'use strict';
// Create a new, verified Word review copy. The source is only ever opened for
// reading. Paragraph IDs belong to the exact bytes identified by sourceHash.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const safe = require('../safe-file');
const { check, walk, raw, child } = require('./revision-xml');
const { LIMIT, MAIN, MANIFEST, LINKS, COMMENTS, fromText, unpack, inspect, pack } = require('./revision-package');
const { paragraphs } = require('./revision-document');
const { plan, render } = require('./revision-plan');

const changed = 'The source changed since it was read. Review the document again.';
const damaged = 'The Word copy failed its integrity check. No copy was saved.';
const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

async function bytesOf(file, signal) {
  signal?.throwIfAborted();
  const f = await fs.promises.open(file, 'r');
  try {
    const stat = await f.stat();
    check(stat.isFile() && stat.size <= LIMIT, 'Choose a document of at most 64 MB.');
    const bytes = Buffer.alloc(stat.size);
    for (let at = 0; at < bytes.length; ) {
      signal?.throwIfAborted();
      const { bytesRead } = await f.read(bytes, at, Math.min(bytes.length - at, 1 << 20), at);
      check(bytesRead, changed);
      at += bytesRead;
    }
    check((await f.stat()).size === stat.size, changed);
    return bytes;
  } finally {
    await f.close();
  }
}

function processDocument({ bytes, format, request }) {
  const doc = inspect(format === 'txt' ? fromText(bytes) : unpack(bytes));
  const rows = paragraphs(doc);
  if (!request) return { paragraphs: rows.map((p) => p.info) };
  const proposed = plan(rows, request.edits, request), result = render(doc, proposed);
  const output = pack(doc, result.xml, result.comments);
  verify(doc, output, proposed, result);
  return { output, changes: proposed.changes, accepted: proposed.accepted };
}

// A compressed file can expand to many megabytes. Keep parsing, word matching
// and verification off Electron's main thread. Only the parent publishes files.
if (!isMainThread && workerData?.bobRevisions) {
  try {
    const job = workerData.bobRevisions;
    job.bytes = Buffer.from(job.bytes.buffer);
    const result = processDocument(job);
    if (result.output) result.output = Uint8Array.from(result.output);
    parentPort.postMessage(result, result.output ? [result.output.buffer] : []);
  } catch (e) {
    parentPort.postMessage({ error: e.message });
  }
}

function inWorker(job, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: { bobRevisions: job }, transferList: [job.bytes.buffer],
      resourceLimits: { maxOldGenerationSizeMb: 384 } });
    const done = (error, result) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.removeAllListeners('exit');
      worker.terminate().catch(() => {});
      if (error) reject(error);
      else resolve(result);
    };
    const stop = () => done(signal.reason || new Error('Stopped reading the document.'));
    const failed = () => done(new Error('This document is too large or complex to revise safely.'));
    const timer = setTimeout(failed, 60000);
    worker.once('message', (result) => {
      if (result.output) result.output = Buffer.from(result.output.buffer);
      done(result.error && new Error(result.error), result);
    });
    worker.once('error', failed);
    worker.once('exit', failed);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

async function load(file, signal, request, expected) {
  const format = path.extname(file).slice(1).toLowerCase();
  check(format === 'docx' || format === 'txt', 'Choose a .docx or UTF-8 .txt file.');
  const bytes = await bytesOf(file, signal), sourceHash = digest(bytes);
  if (expected !== undefined) check(expected === sourceHash, changed);
  signal?.throwIfAborted();
  const job = { bytes, format, request };
  const background = isMainThread && (signal || process.versions.electron || bytes.length >= 65536);
  const result = background ? await inWorker(job, signal) : processDocument(job);
  return { ...result, sourceHash, format };
}

/** IDs p1, p2, ... include blank lines and protected paragraphs in reading order.
 * Page numbers follow recorded page breaks. Word may repaginate on opening. */
async function read(file, { signal } = {}) {
  const { paragraphs, sourceHash, format } = await load(file, signal);
  return { paragraphs, sourceHash, hash: sourceHash, format };
}

function layout(doc) {
  const parts = [];
  for (const n of walk(doc.body)) {
    if (/^w:(?:sectPr|numPr|tbl|drawing|footnoteReference|endnoteReference|hyperlink|bookmarkStart|bookmarkEnd|fldChar|instrText|fldSimple|lastRenderedPageBreak|headerReference|footerReference)$/.test(n.name)) parts.push(raw(doc.xml, n));
  }
  return parts;
}

// Whole-paragraph changes add a revision to the paragraph mark. Ignore that
// one annotation when comparing the original spacing, style, indents, etc.
function properties(doc, row) {
  const props = child(row.node, 'w:pPr');
  if (!props) return '';
  return props.children.map((n) => {
    if (n.name !== 'w:rPr') return raw(doc.xml, n);
    return n.children.filter((r) => !['w:ins', 'w:del'].includes(r.name)).map((r) => raw(doc.xml, r)).join('');
  }).join('');
}

function verify(doc, output, request, result) {
  const copy = inspect(unpack(output));
  check(copy.xml === result.xml, damaged);
  const amended = new Set([MAIN]);
  if (result.comments.length) {
    amended.add(COMMENTS);
    if (!doc.files[COMMENTS]) amended.add(MANIFEST), amended.add(LINKS);
  }
  for (const [name, bytes] of Object.entries(doc.files)) {
    if (!amended.has(name)) check(copy.files[name]?.equals(bytes), damaged);
  }
  for (const [id, link] of doc.docLinks) {
    const next = copy.docLinks.get(id);
    check(link.type === next?.type && link.target === next.target, damaged);
  }
  const original = layout(doc), revised = layout(copy);
  check(original.length === revised.length && original.every((s, i) => s === revised[i]), damaged);
  for (const final of [true, false]) {
    const view = paragraphs(copy, final ? Infinity : doc.maxId), wanted = request.expected(final);
    check(wanted.length === view.length, damaged);
    for (let i = 0; i < view.length; i++) {
      const { row, text } = wanted[i], actual = view[i];
      check(actual.info.text === text, damaged);
      if (!row) {
        if (wanted[i].heading) check(actual.info.heading === wanted[i].heading, damaged);
        continue;
      }
      if (row.hard) check(raw(doc.xml, row.node) === raw(copy.xml, actual.node), damaged);
      else check(properties(doc, row) === properties(copy, actual), damaged);
    }
  }
}

async function publish(file, destination, sourceHash, output, signal) {
  const dir = path.dirname(path.resolve(destination));
  const staging = await fs.promises.mkdtemp(path.join(dir, '.bob-review-'));
  const tmp = path.join(staging, 'copy.docx');
  try {
    await safe.write(tmp, output, { signal });
    check((await bytesOf(tmp, signal)).equals(output), damaged);
    check(digest(await bytesOf(file, signal)) === sourceHash, changed);
    signal?.throwIfAborted();
    // A rename could overwrite the original via a case alias, symlink or a
    // racing save. A hard link publishes the complete file only if absent.
    try {
      fs.linkSync(tmp, destination);
    } catch (e) {
      if (!['EXDEV', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'ENOSYS', 'EINVAL'].includes(e.code)) throw e;
      await fs.promises.copyFile(tmp, destination, fs.constants.COPYFILE_EXCL);
    }
  } finally {
    await fs.promises.unlink(tmp).catch(() => {});
    await fs.promises.unlink(tmp + '.new').catch(() => {});
    await fs.promises.rmdir(staging).catch(() => {});
  }
}

/** {id,text,kind,reason} replaces a paragraph ('' removes it). Use afterId in
 * place of id to add a paragraph, with null for the beginning and an optional
 * heading level from 1 through 9 for a chapter or section. order is a full
 * permutation of source IDs. acceptKinds applies selected groups in this copy. */
async function write(file, destination, edits, options = {}) {
  const { signal, order, orderReason, orderKind, acceptKinds, allowProtected } = options;
  signal?.throwIfAborted();
  const target = path.resolve(destination), relative = target.slice(path.parse(target).root.length);
  check(path.extname(target).toLowerCase() === '.docx' && !relative.includes(':') && path.resolve(file).toLowerCase() !== target.toLowerCase(),
    'Choose a new .docx destination, separate from the source.');
  const request = { edits, order, orderReason, orderKind, acceptKinds, allowProtected };
  const { output, changes, accepted, sourceHash } = await load(file, signal, request, options.sourceHash ?? options.expectedHash ?? options.hash);
  signal?.throwIfAborted();
  await publish(file, destination, sourceHash, output, signal);
  return { file: destination, destination, sourceHash, changes, accepted, tracked: changes - accepted, verified: true };
}

module.exports = { read, write };
