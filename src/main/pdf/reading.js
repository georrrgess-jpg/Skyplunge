'use strict';
// The words on a scanned page, through the reader of pictures of this PC, with their places back on the page as it lies. The
// worker of a job cannot reach that reader, so it asks for this (see ../parts/toolkit.js).
const { sense } = require('../ocr/sense');
const { decode } = require('../ocr/pixels');

/** The reader tells places on a picture that it has set straight by itself; here they go back onto the one it was given. */
function placed({ w, h, angle = 0, lines }) {
  const a = (((angle + 540) % 360) - 180) * (Math.PI / 180), cos = Math.cos(a), sin = Math.sin(a), slant = Math.abs(sin);
  return lines.map((l) => l.map((b) => {
    if (!a) return b;
    const x = b.x + (b.w - w) / 2, y = b.y + (b.h - h) / 2;
    // A word that lies aslant needs a higher box to be inside of it.
    return { ...b, x: w / 2 + x * cos - y * sin - b.w / 2, y: h / 2 + y * cos + x * sin - b.h / 2 - (b.w * slant) / 2, h: b.h + b.w * slant };
  }));
}

/**
 * A box that cuts through a letter would leave half of it standing when something is blacked out, so each one grows until it has
 * white around it, though never further than to the next word.
 * @param pic { w, h, gray }  @param b in its points  @param before, after its neighbours on the line
 */
function snug({ w, h, gray }, b, before, after) {
  let x0 = Math.max(0, Math.floor(b.x)), x1 = Math.min(w, Math.ceil(b.x + b.w)), y0 = Math.max(0, Math.floor(b.y)), y1 = Math.min(h, Math.ceil(b.y + b.h));
  const wide = Math.max(2, Math.round(b.h * 0.14)), tall = Math.max(1, Math.round(b.h * 0.05)), far = b.h * 0.8, up = b.h * 0.45, from = [x0, y0, x1, y1];
  const column = (x) => { if (x < 0 || x >= w) return false; for (let y = y0; y < y1; y++) if (gray[y * w + x] < 150) return true; return false; };
  const row = (y) => { if (y < 0 || y >= h) return false; for (let x = x0; x < x1; x++) if (gray[y * w + x] < 150) return true; return false; };
  const next = (is, at, step, gap) => { for (let i = 0; i < gap; i++) if (is(at + step * i)) return i + 1; return 0; };
  for (let n; x0 > 0 && from[0] - x0 < far && (n = next(column, x0 - 1, -1, wide));) x0 = Math.max(0, x0 - n);
  for (let n; x1 < w && x1 - from[2] < far && (n = next(column, x1, 1, wide));) x1 = Math.min(w, x1 + n);
  for (let n; y0 > 0 && from[1] - y0 < up && (n = next(row, y0 - 1, -1, tall));) y0 = Math.max(0, y0 - n);
  for (let n; y1 < h && y1 - from[3] < up && (n = next(row, y1, 1, tall));) y1 = Math.min(h, y1 + n);
  if (before) x0 = Math.max(x0, Math.min(b.x, before.x + before.w));
  if (after) x1 = Math.min(x1, Math.max(b.x + b.w, after.x));
  return { ...b, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * @param darkroom, reader  see ../toolkit/darkroom.js and ../ocr/recogniser.js
 * @returns ({ key, page, most, upright }) => { lines, quarter }: lines of words, their places as shares of the page. `quarter` is how far it
 *   has to be turned, clockwise, to be read; it is only looked for with `upright`. null when this PC cannot read pictures
 */
const reading = ({ darkroom, reader }) => async ({ key, page, most = 3000, upright = false }) => {
  const by = reader();
  if (!by?.read) return null;
  const pic = await darkroom.pdfpage({ key, page, dpi: 260, most, to: 'png' });
  const look = async (data, turn) => {
    const got = await by.read({ data: Buffer.from(data), full: false }).catch((e) => { if (['none', 'failed', 'slow', 'tongue'].includes(e.code)) throw e; return { w: 1, h: 1, lines: [] }; });
    return { got, turn, ...sense(got.lines) };
  };
  try {
    let best = await look(pic.bytes, 0);
    if (upright && (best.doubt || best.words < 4 || best.got.turned)) for (const turn of [90, 270, 180]) {
      const { bytes } = await darkroom.picture({ bytes: pic.bytes, to: 'png', turn }), now = await look(bytes, turn);
      if (now.score > best.score * 1.3 + 2 && !now.got.turned) best = now;
    }
    const { got } = best;
    if (best.turn || got.turned) return { lines: [], quarter: best.turn }; // it has to be turned first
    const dots = decode(pic.bytes), k = dots ? dots.w / got.w : 1;
    return { quarter: 0, lines: placed(got).map((l) => l.map((b, i) => (dots && k === 1 ? snug(dots, b, l[i - 1], l[i + 1]) : b)).map((b) => ({ text: b.text, x: b.x / got.w, y: b.y / got.h, w: b.w / got.w, h: b.h / got.h }))) };
  } catch (e) {
    if (e.code === 'none') return null;
    throw e;
  }
};

module.exports = { reading, placed, snug };
