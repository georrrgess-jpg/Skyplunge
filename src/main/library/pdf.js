'use strict';
// The words in a PDF, page by page. pdf.js would like to paint as well, for which
// it wants a canvas; Bob has none here and needs none, so it gets bare stand-ins.
const path = require('path');
const { pathToFileURL } = require('url');
const { printed } = require('./lines');

const PAGES = 500;
const FEW = 12; // letters; the number of a page, or a stamp
const DIR = path.dirname(require.resolve('pdfjs-dist/legacy/build/pdf.min.mjs'));
let loading = null;

function load() {
  return (loading ??= (async () => {
    globalThis.DOMMatrix ??= class DOMMatrix {
      constructor(m = [1, 0, 0, 1, 0, 0]) {
        [this.a, this.b, this.c, this.d, this.e, this.f] = m;
      }
    };
    globalThis.Path2D ??= class Path2D {};
    globalThis.ImageData ??= class ImageData {};
    const at = (name) => pathToFileURL(path.join(DIR, name)).href;
    globalThis.pdfjsWorker ??= await import(at('pdf.worker.min.mjs')); // in this very process, which is a worker already
    return import(at('pdf.min.mjs'));
  })());
}

/** Opens a PDF for its words and nothing else: no fonts, no pictures, no scripts. Whoever opens it destroys the task. */
async function open(bytes, password = '') {
  const { getDocument, VerbosityLevel } = await load();
  return getDocument({ data: new Uint8Array(bytes), ...(password && { password }), verbosity: VerbosityLevel.ERRORS, disableFontFace: true, useSystemFonts: false, isOffscreenCanvasSupported: false, isImageDecoderSupported: false, useWasm: false, stopAtErrors: false });
}

const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1] || 10;

/** Puts lines together again: a gap ends a paragraph, large short ones are headings. */
function page(items, out) {
  const lines = [];
  let now = null;
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const y = it.transform[5], x = it.transform[4], size = it.height || Math.abs(it.transform[3]);
    if (now && it.str && Math.abs(now.y - y) > Math.max(2, size * 0.5)) now = null;
    if (!now && !it.str.trim()) continue;
    if (!now) lines.push((now = { text: '', y, size: 0, end: x }));
    if (it.str && now.text && x - now.end > size * 1.8) now.text += ' | '; // columns of a table
    else if (it.str && now.text && x - now.end > size * 0.15 && !/\s$/.test(now.text) && !/^\s/.test(it.str)) now.text += ' ';
    now.text += it.str;
    now.end = x + it.width;
    if (it.str.trim()) now.size = Math.max(now.size, size);
    if (it.hasEOL) now = null;
  }
  const usual = middle(lines.map((l) => l.size)), gap = middle(lines.slice(1).map((l, i) => lines[i].y - l.y).filter((g) => g > 0));
  let para = '';
  const end = () => (out.para(para), (para = ''));
  lines.forEach((l, i) => {
    const text = l.text.trim(), before = lines[i - 1];
    if (l.size > usual * 1.18 && text.length < 100 && /\p{L}{2}/u.test(text)) return end(), out.head(text);
    if (before && (before.y - l.y > gap * 1.45 || before.y < l.y - gap)) end();
    para = /\p{L}-$/u.test(para) && /^\p{Ll}/u.test(text) ? para.slice(0, -1) + text : para + (para && (text.includes(' | ') || /^(?:[•▪◦–-]|\d+[.)]) /.test(text) ? '\n' : ' ')) + text;
  });
  end();
}

async function pdf(buf, out, { pause, see } = {}) {
  // Copies from Paperwork can land inside an indexed folder. Before PDF.js
  // reads the contents, omit text, metadata and any requests for OCR. The
  // comment travels with the document even after a move or a rename.
  const end = Buffer.from(buf.subarray(-128)).toString('latin1');
  if (/(?:^|[\r\n])%BobPrivateForm\r?\nstartxref\s+\d+\s+%%EOF\s*$/.test(end)) {
    out.privateForm = true;
    return;
  }
  const task = await open(buf);
  try {
    const doc = await task.promise;
    const { info } = await doc.getMetadata().catch(() => ({}));
    if (info?.Title && !/^(?:untitled|microsoft word|document\d*$)|\.\w{2,4}$/i.test(info.Title)) out.title = info.Title.trim();
    for (let n = 1; n <= Math.min(doc.numPages, PAGES) && !out.full; n++) {
      const p = await doc.getPage(n);
      const { items } = await p.getTextContent();
      out.where(`page ${n}`);
      // Next to no letters: most likely a scan, or a drawing.
      if (see && items.reduce((n, it) => n + (it.str?.trim().length || 0), 0) < FEW) see(n);
      if (out.lines) printed(items).forEach((l) => out.para(l));
      else page(items, out);
      p.cleanup();
      await pause?.();
    }
  } catch (e) {
    throw e?.name === 'PasswordException' ? Object.assign(new Error('it is locked with a password'), { locked: true }) : e;
  } finally {
    await task.destroy();
  }
}

module.exports = { pdf, open };
