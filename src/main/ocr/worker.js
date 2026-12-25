'use strict';
// The thread where pictures are looked at and made easier to read (./improve.js), so that a full screen holds up nobody.
const { parentPort } = require('worker_threads');
const { decode, encode, fromRaw } = require('./pixels');
const { look, mend, upright, missed, clipped, solid } = require('./improve');

let last = null; // the picture that was looked at, until the next one or until it is let go

/** Only the part that is wanted. */
function cut(pic, { x, y, w, h }) {
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), wide = Math.min(pic.w, Math.round(x + w)) - x0, tall = Math.min(pic.h, Math.round(y + h)) - y0;
  if (wide < 8 || tall < 8) return null;
  const gray = new Uint8Array(wide * tall);
  for (let r = 0; r < tall; r++) gray.set(pic.gray.subarray((y0 + r) * pic.w + x0, (y0 + r) * pic.w + x0 + wide), r * wide);
  return { w: wide, h: tall, gray };
}

/** The letters as the reader has turned them. */
function straight(angle) {
  if (!angle) return last.about;
  if (last.angle !== angle) (last.angle = angle), (last.upright = upright(last.about, last.pic, angle));
  return last.upright;
}

/** @param angle how far the reader has turned the picture before it told where the `lines` are */
function run({ what, bytes, raw, rect, lines, most, angle = 0 }) {
  if (what === 'look') {
    const all = raw ? fromRaw(bytes, raw.w, raw.h, raw.per) : decode(bytes), pic = all && rect ? cut(all, rect) : all;
    last = pic && { pic, about: look(pic) };
    if (!last) return null;
    const { letters, high, contrast, dark, specks, grain, tilt } = last.about;
    return { w: pic.w, h: pic.h, letters: letters.length, high, contrast, dark, specks, grain, tilt };
  }
  if (what === 'missed') return last ? { gone: missed(straight(angle), lines), cut: clipped(straight(angle), lines) } : null;
  if (what === 'solid') return last && last.about.letters.length ? solid(straight(angle), lines) : lines;
  if (what === 'mend' && last) {
    const { gray, ...rest } = mend(last.pic, last.about, most);
    return { ...rest, png: encode({ gray, w: rest.w, h: rest.h }) };
  }
  if (what === 'wrap') return encode(fromRaw(bytes, raw.w, raw.h, raw.per)); // a picture of the screen as a PNG
  last = null;
  return null;
}
parentPort.on('message', ({ id, ...job }) => {
  try {
    parentPort.postMessage({ id, value: run(job) });
  } catch (e) {
    last = null;
    parentPort.postMessage({ id, error: e.message });
  }
});
