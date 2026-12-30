'use strict';
// Reads and writes WAV files, so that sound can be worked on where neither ffmpeg nor Audacity is. A sound is { hz, ch: [Float32Array, …] }.
const fs = require('fs');

const MOST = 360e6; // samples of all channels together: about two hours of one voice, or one hour in stereo
const bad = (why) => Object.assign(new Error(why), { said: true });
const plain = (seconds) => `${Math.round(seconds / 60)} minutes`;

/** Where things are in it, from its first pages only. @returns { hz, channels, bits, float, at, frames, seconds } */
function head(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, b = Buffer.alloc(64), get = (at, n) => { b.fill(0); return fs.readSync(fd, b, 0, n, at); };
    get(0, 12);
    const id = b.toString('latin1', 0, 4);
    if (!/^(?:RIFF|RF64)$/.test(id) || b.toString('latin1', 8, 12) !== 'WAVE') throw bad('That is no WAV file.');
    let at = 12, fmt = null, big = 0;
    while (at + 8 <= size) {
      get(at, 48);
      const kind = b.toString('latin1', 0, 4);
      let len = b.readUInt32LE(4);
      if (kind === 'ds64') big = Number(b.readBigUInt64LE(16));
      if (kind === 'fmt ') {
        const tag = b.readUInt16LE(8), code = tag === 0xfffe ? b.readUInt16LE(32) : tag;
        fmt = { channels: b.readUInt16LE(10), hz: b.readUInt32LE(12), bits: b.readUInt16LE(22), float: code === 3, code };
      }
      if (kind === 'data') {
        if (!fmt || ![1, 3].includes(fmt.code) || ![8, 16, 24, 32, 64].includes(fmt.bits) || !fmt.channels || fmt.channels > 32 || fmt.hz < 2000 || fmt.hz > 768000) throw bad('That WAV file is packed in a way I can’t read without another program.');
        if (len === 0xffffffff && big) len = big;
        const step = (fmt.bits / 8) * fmt.channels;
        const frames = Math.floor(Math.min(len || Infinity, size - at - 8) / step); // a recording that was cut off says 0 or too much
        return { ...fmt, at: at + 8, frames, seconds: frames / fmt.hz };
      }
      at += 8 + len + (len & 1);
    }
    throw bad('That WAV file has no sound in it.');
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * @param o { from, to } seconds, for a part of it. one: true gives one channel made of all; 'same' does so only when both sides are equal, as
 *   with nearly every voice (then it is { twin: true }): an hour of sound is large, and need not be held twice.
 */
function read(file, { from = 0, to = Infinity, one: single = false } = {}) {
  const h = head(file), { channels, bits, float, hz } = h, first = Math.min(h.frames, Math.max(0, Math.round(from * hz))), frames = Math.max(0, Math.min(h.frames, Math.round(Math.min(to, 1e6) * hz)) - first);
  if (channels === 1 || (single === 'same' && channels !== 2)) single = false;
  if (frames * (single ? 1 : channels) > MOST) throw bad(`That recording is ${plain(h.seconds)} long, which is more than I can hold at once. Split it in two and I’ll do both.`);
  const ch = Array.from({ length: single ? 1 : channels }, () => new Float32Array(frames)), step = (bits / 8) * channels, BLOCK = 65536;
  const buf = Buffer.alloc(BLOCK * step), fd = fs.openSync(file, 'r');
  const one = float ? (bits === 64 ? (p) => buf.readDoubleLE(p) : (p) => buf.readFloatLE(p)) : { 8: (p) => (buf[p] - 128) / 128, 16: (p) => buf.readInt16LE(p) / 32768, 24: (p) => buf.readIntLE(p, 3) / 8388608, 32: (p) => buf.readInt32LE(p) / 2147483648 }[bits];
  let apart = 0, power = 0;
  try {
    for (let i = 0; i < frames; ) {
      const n = Math.floor(fs.readSync(fd, buf, 0, Math.min(BLOCK, frames - i) * step, h.at + (first + i) * step) / step);
      if (!n) break;
      if (single) {
        const all = ch[0], wide = bits / 8;
        for (let c = 0; c < channels; c++) for (let k = 0; k < n; k++) { const v = Math.fround(one(k * step + c * wide)); all[i + k] += (v === v ? v : 0) / channels; }
        if (single === 'same') for (let k = 0; k < n; k++) { const a = one(k * step) || 0, b = one(k * step + wide) || 0; apart += (a - b) ** 2; power += a * a + b * b; }
      } else for (let c = 0; c < channels; c++) { const to = ch[c], off = (c * bits) / 8; for (let k = 0; k < n; k++) { const v = one(k * step + off); to[i + k] = v === v ? v : 0; } }
      i += n;
    }
  } finally {
    fs.closeSync(fd);
  }
  if (single === 'same') return apart < power * 1e-6 || !power ? { hz, ch, twin: true } : read(file, { from, to });
  return { hz, ch };
}

/** @param bits 16 (with a breath of noise that hides the steps) or 24 */
function write(file, { hz, ch }, { bits = 16, from = 0, to = ch[0].length } = {}) {
  const frames = to - from, wide = bits / 8, step = wide * ch.length, data = frames * step, top = 2 ** (bits - 1) - 1, BLOCK = 65536;
  if (data > 0xfffffff0 - 44) throw bad('That is too long for one WAV file.');
  const h = Buffer.alloc(44), buf = Buffer.alloc(BLOCK * step);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(ch.length, 22);
  h.writeUInt32LE(hz, 24); h.writeUInt32LE(hz * step, 28); h.writeUInt16LE(step, 32); h.writeUInt16LE(bits, 34); h.write('data', 36); h.writeUInt32LE(data, 40);
  const fd = fs.openSync(file, 'w');
  try {
    fs.writeSync(fd, h);
    let seed = 1;
    const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < frames; i += BLOCK) {
      const n = Math.min(BLOCK, frames - i);
      for (let c = 0; c < ch.length; c++) for (let k = 0; k < n; k++) {
        const x = ch[c][from + i + k], v = Math.max(-top - 1, Math.min(top, Math.round(x * top + (bits === 16 && x !== 0 ? chance() - chance() : 0))));
        bits === 16 ? buf.writeInt16LE(v, k * step + c * 2) : buf.writeIntLE(v, k * step + c * 3, 3);
      }
      fs.writeSync(fd, buf, 0, n * step);
    }
  } finally {
    fs.closeSync(fd);
  }
  return file;
}

module.exports = { read, write, head, MOST };
