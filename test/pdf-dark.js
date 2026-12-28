'use strict';
// The hidden page for pictures (src/renderer/darkroom.js) without a window: the same code, on a canvas for Node. And a second
// reader of the text. For the tests and the measurements of PDFs only.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const canvas = require('@napi-rs/canvas');

const ROOT = path.dirname(require.resolve('pdfjs-dist/package.json'));
let loading = null;
const TYPE = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
const pack = async (c, type = 'image/png', quality = 0.9) => new Blob([await c.encode(TYPE[type], Math.round(quality * 100))], { type });

async function load() {
  return (loading ??= (async () => {
    const { DOMMatrix, Path2D, ImageData } = canvas;
    Object.assign(globalThis, { DOMMatrix, Path2D, ImageData });
    const make = (w, h) => {
      const c = canvas.createCanvas(w, h);
      c.toBlob = (fn, type, quality) => pack(c, type, quality).then(fn);
      c.convertToBlob = ({ type, quality } = {}) => pack(c, type, quality);
      return c;
    };
    const at = (p) => pathToFileURL(path.join(ROOT, p)).href, folder = (p) => path.join(ROOT, p) + '/';
    globalThis.pdfjsWorker ??= await import(at('legacy/build/pdf.worker.min.mjs'));
    const lib = await import(at('legacy/build/pdf.min.mjs'));
    const code = fs.readFileSync(path.join(__dirname, '../src/renderer/darkroom.js'), 'utf8')
      .replace("globalThis.pdfjsWorker = await import('/pdfjs/legacy/build/pdf.worker.min.mjs');", '')
      .replace("import('/pdfjs/legacy/build/pdf.min.mjs')", 'Promise.resolve(lib)')
      .replaceAll("'/pdfjs/wasm/'", JSON.stringify(folder('wasm'))).replaceAll("'/pdfjs/standard_fonts/'", JSON.stringify(folder('standard_fonts'))).replaceAll("'/pdfjs/cmaps/'", JSON.stringify(folder('cmaps')));
    const holder = {};
    new Function('lib', 'document', 'OffscreenCanvas', 'createImageBitmap', 'globalThis', code)(
      lib, { createElement: () => make(1, 1) },
      function OffscreenCanvas(w, h) { return make(w, h); },
      async (x) => (x instanceof ImageData ? (() => { const c = make(x.width, x.height); c.getContext('2d').putImageData(x, 0, 0); return c; })() : canvas.loadImage(Buffer.from(await x.arrayBuffer())).catch(() => { throw new Error('unreadable'); })),
      holder);
    return { room: holder.darkroom, lib };
  })());
}
/** As ask(name, args) of the worker. @returns also `room` with all it can do */
async function dark() {
  const { room } = await load();
  // A message to another process takes a copy along.
  const ask = async (name, args) => room[name]({ ...args, ...(args.bytes && { bytes: new Uint8Array(args.bytes) }) });
  return { ask, room, canvas };
}

module.exports = { dark, load };
