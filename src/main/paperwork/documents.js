'use strict';
// Local documents for Paperwork. Preview and output use the same immutable snapshot.
// The caller chooses the file, keeps the preview private and publishes a new copy.
const { open, constants } = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { safeStat, UnsafeFile } = require('../evidence/local');

const extensions = Object.freeze(['pdf', 'png', 'jpg', 'jpeg', 'webp']);
const SIDE = 2200, MAX_BYTES = 20 << 20, IMAGES = 40 << 20;
const stamp = (s) => [s.dev, s.ino, s.size, s.ctimeNs, s.mtimeNs].join('/');
const problem = (s) => Object.assign(new Error(s), { shown: true });
const changed = () => { throw problem('The original changed. Open the form again before saving a copy.'); };

async function snapshot(file, signal) {
  const before = await safeStat(file, signal);
  if (!before.size || before.size > MAX_BYTES) throw problem('Choose a nonempty form up to 20 MB.');
  const source = stamp(before);
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    if (stamp(await handle.stat({ bigint: true })) !== source) changed();
    const bytes = Buffer.alloc(Number(before.size));
    for (let start = 0; start < bytes.length;) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, start, bytes.length - start, start);
      if (!bytesRead) changed();
      start += bytesRead;
    }
    if (stamp(await handle.stat({ bigint: true })) !== source || stamp(await safeStat(file, signal)) !== source) changed();
    return { source, bytes };
  } finally {
    await handle.close();
  }
}

// Parsing, inspecting pixels and writing a PDF are CPU-bound. Native Windows file
// checks and OCR stay outside the disposable worker so that it can stop mid-parse.
function work(op, data, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'doc-worker.js'), {
      workerData: { op, data }, resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    let done = false;
    const finish = (error, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      worker.terminate().catch(() => {});
      if (error) reject(error);
      else resolve(value);
    };
    const stop = () => finish(signal.reason);
    const failed = () => finish(problem('I couldn’t process this form. Try a simpler local copy.'));
    const timer = setTimeout(() => finish(problem('The form took too long to process. Try fewer pages.')), 30000);
    worker.once('message', ({ error, value }) => finish(error ? problem(error) : null, value));
    worker.once('error', failed);
    worker.once('exit', failed);
    signal.addEventListener('abort', stop, { once: true });
  });
}

// The hidden canvas and the Windows reader have their own time limits. Release
// the foreground immediately on dismissal, even if Windows is still answering.
async function wait(signal, pending) {
  let stop;
  try {
    return await Promise.race([pending, new Promise((_, reject) => {
      stop = () => reject(signal.reason);
      if (signal.aborted) stop();
      else signal.addEventListener('abort', stop, { once: true });
    })]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
}

async function labels({ darkroom, reader, signal, image, at, meta, scale }) {
  const words = at ? await wait(signal, darkroom.pdfwords(at).catch(() => [])) : [];
  if (words.length > 12000) throw problem('There is too much text on this page. Choose a shorter form.');
  // PDF.js returns baselines. Windows OCR returns the top of each word.
  const typed = words.map(({ s, x, y, w, h }) => ({
    text: s, x: x * scale, y: (y - h * 0.82) * scale, w: w * scale, h: h * scale,
  }));
  // A selectable page number or heading tells us nothing about the labels
  // inside an image. Read that image locally even on an otherwise typed PDF.
  if (!meta.scan && words.some((w) => /\p{L}{2}/u.test(w.s))) return typed;
  if (reader?.read) {
    let scan;
    try {
      scan = await wait(signal, reader.read({ data: image, full: false, plain: true, signal }));
    } catch (e) {
      signal.throwIfAborted();
      if (e.code === 'none' && !meta.fields?.length && !typed.length) throw problem('This page needs Windows text recognition. Add a recognition language and try again.');
    }
    if (scan?.lines?.length) {
      // Windows reports the words on a straightened copy. Even a level scan
      // can get a few degrees of correction, so put each centre back first.
      const angle = ((scan.angle || 0) + 540) % 360 - 180;
      if (scan.turned || Math.abs(angle) > 12) throw problem('Straighten the scanned page and open it again so the boxes line up.');
      const r = angle * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
      const seen = scan.lines.flat().map((word) => {
        if (!angle) return word;
        const x = word.x + (word.w - scan.w) / 2, y = word.y + (word.h - scan.h) / 2;
        return { ...word, x: word.x + x * (cos - 1) - y * sin, y: word.y + y * (cos - 1) + x * sin };
      });
      // Retain a selectable caption once. Do not let a hidden text layer
      // suppress the visible words of a scanned label.
      if (seen.length > 12000) throw problem('There is too much text on this page.');
      if (!typed.length || typed.length * seen.length > 1000000) return seen;
      const names = typed.filter((t) => !seen.some((w) => w.x + w.w / 2 >= t.x &&
        w.x + w.w / 2 <= t.x + t.w && Math.abs(w.y + w.h / 2 - t.y - t.h / 2) < Math.max(w.h, t.h)));
      return [...seen, ...names];
    }
  }
  if (!meta.fields?.length && !reader?.read && !typed.length) throw problem('This page needs Windows text recognition. Add a recognition language and try again.');
  return typed;
}

// Bound the uncompressed frame before a decoder allocates it. The preview's
// long-side limit applies only after decoding the original dimensions.
function dimensions(bytes, kind) {
  if (bytes.length < 30) return [];
  if (kind === 'png' && bytes.toString('latin1', 12, 16) === 'IHDR') {
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
  if (kind === 'webp') {
    const chunk = bytes.toString('latin1', 12, 16);
    if (chunk === 'VP8X' && !(bytes[20] & 2)) return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
    if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const size = bytes.readUInt32LE(21);
      return [1 + (size & 0x3fff), 1 + ((size >>> 14) & 0x3fff)];
    }
    if (chunk === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
  }
  if (kind === 'jpg') {
    // JPEG segments include their two-byte length, but not the marker.
    let i = 2;
    for (let n = 0; n < 4096 && i + 9 < bytes.length && bytes[i] === 0xff; n++) {
      const marker = bytes[++i];
      if (marker === 0xff) continue;
      if (marker === 0xda || marker === 0xd9) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return [bytes.readUInt16BE(i + 6), bytes.readUInt16BE(i + 4)];
      }
      const length = bytes.readUInt16BE(++i);
      if (length < 2) break;
      i += length;
    }
  }
  return [];
}

function checkImage(bytes, ext) {
  const header = bytes.toString('latin1', 0, 600);
  const is = header.startsWith('\x89PNG\r\n\x1a\n') ? 'png' :
    header.startsWith('\xff\xd8\xff') ? 'jpg' : /^RIFF....WEBP/s.test(header) ? 'webp' : '';
  if (!is || is !== (ext === 'jpeg' ? 'jpg' : ext) || /<svg[\s>]/i.test(header)) throw problem('Choose a PNG, JPEG or WebP scan.');
  const [w, h] = dimensions(bytes, is);
  if (!(w > 0 && h > 0 && w * h <= 40e6 && Math.max(w, h) <= 16384)) {
    throw problem('Choose a still scan up to 40 megapixels and 16,384 pixels per side.');
  }
}

/**
 * @param file absolute path from the native chooser
 * @param options { ctx, signal } or { darkroom, reader, signal } for a local fixture
 * @returns pages and fields in preview pixels, with zero-based page numbers.
 * render({ [id]: text or true }) returns a fresh PDF. No call writes the source.
 */
async function openDocument(file, { ctx, darkroom = ctx?.parts?.toolkit?.inside?.darkroom, reader = ctx?.parts?.ocr?.reader, signal: outside } = {}) {
  const life = new AbortController(), signal = outside ? AbortSignal.any([outside, life.signal]) : life.signal;
  signal.throwIfAborted();
  const ext = typeof file === 'string' && path.extname(file).slice(1).toLowerCase();
  if (!extensions.includes(ext)) throw problem('Choose a PDF or a PNG, JPEG or WebP scan.');
  if (!darkroom) throw problem('The local preview is unavailable. Reopen Paperwork and try again.');
  const pdf = ext === 'pdf', key = randomUUID();
  let opened = false;
  try {
    let { bytes, source } = await snapshot(file, signal);
    const pages = [], fields = [], bindings = [];
    let size = 0, info = [{}];
    if (pdf) {
      info = await work('inspect', { bytes }, signal);
      opened = true;
      const result = await wait(signal, darkroom.pdfopen({ key, bytes }));
      if (result.pages !== info.length) throw problem('The pages don’t match this preview. Choose a fresh copy.');
    } else checkImage(bytes, ext);
    for (const [page, meta] of info.entries()) {
      signal.throwIfAborted();
      const at = pdf ? { key, page: page + 1 } : null;
      const dpi = pdf && Math.min(180, (SIDE - 1) * 72 / Math.max(meta.width, meta.height));
      const shot = await wait(signal, pdf ? darkroom.pdfpage({ ...at, dpi, to: 'png' })
        : darkroom.picture({ bytes, most: SIDE, to: 'png' }));
      const { bytes: image, w: width, h: height } = shot, scale = pdf ? dpi / 72 : 1;
      if (width < 24 || height < 24 || width > SIDE || height > SIDE ||
          (pdf && (Math.abs(width - meta.width * scale) > 1 || Math.abs(height - meta.height * scale) > 1))) {
        throw problem('The page size doesn’t match its preview. Choose a plain copy.');
      }
      if ((size += image.length) > IMAGES) throw problem('The previews are too large. Try a smaller scan or fewer pages.');
      if (!pdf) bytes = image;
      const words = await labels({ darkroom, reader, signal, image, at, meta, scale });
      const found = await work('locate', { image, width, height, scale, words, native: meta.fields, scanned: meta.scan }, signal);
      for (const { index, ...field } of found) {
        if (fields.length >= 200) throw problem('This form has more than 200 boxes. Try fewer pages.');
        const item = Object.freeze({ ...field, id: 'box-' + (fields.length + 1), page });
        fields.push(item);
        bindings.push({ ...item, scale, index });
      }
      pages.push(Object.freeze({ width, height, image: 'data:image/png;base64,' + Buffer.from(image).toString('base64') }));
    }
    signal.throwIfAborted();
    const close = () => { life.abort(); bytes = null; };
    const render = async (values, { signal: saving } = {}) => {
      const active = saving ? AbortSignal.any([signal, saving]) : signal;
      active.throwIfAborted();
      if (!values || typeof values !== 'object' || Array.isArray(values)) throw problem('Review the boxes first.');
      const selections = [];
      for (const [id, value] of Object.entries(values)) {
        if (value === '' || value === false || value == null) continue;
        const field = bindings.find((f) => f.id === id);
        if (!field || field.blocked || (field.kind === 'text' ? typeof value !== 'string' || value.length > 240 : value !== true)) {
          throw problem('A box can’t be filled. Review your choices first.');
        }
        selections.push({ ...field, value });
      }
      if (!selections.length) throw problem('Choose at least one blank box to fill.');
      const original = async () => {
        active.throwIfAborted();
        if (stamp(await safeStat(file, active).catch(() => ({}))) !== source) changed();
      };
      await original();
      const copy = await work('write', { bytes, pdf, selections }, active);
      await original();
      return copy;
    };
    return { pages: Object.freeze(pages), fields: Object.freeze(fields), render, close };
  } catch (e) {
    signal.throwIfAborted();
    if (e.shown || e instanceof UnsafeFile) throw e;
    throw problem('I couldn’t open the form. Check that it’s a readable local file.');
  } finally {
    if (opened) darkroom.pdfclose({ key }).catch(() => {});
  }
}

module.exports = { openDocument, extensions };
