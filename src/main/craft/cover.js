'use strict';
// The cover of a song: its own sound as a wave, in colors that stay with it. What a tool draws of a sound is a sheet for the
// critic, full of curves and numbers; on a card among pictures one wants to see at a glance which song it is.
const fs = require('fs');
const zlib = require('zlib');

const W = 800, H = 500, BARS = 48, SPOTS = 6, SPOT = 1536;
// Two colors of the ground, from one corner to the other, and two of the wave, from left to right.
const COLORS = [
  [[38, 24, 74], [12, 12, 28], [255, 176, 92], [255, 106, 136]], [[14, 48, 72], [10, 14, 32], [122, 224, 232], [124, 142, 255]],
  [[70, 22, 58], [20, 10, 30], [255, 142, 178], [196, 132, 255]], [[18, 56, 52], [8, 18, 28], [150, 236, 170], [84, 200, 224]],
  [[74, 36, 22], [24, 12, 22], [255, 208, 110], [255, 128, 92]], [[34, 36, 84], [12, 12, 30], [178, 164, 255], [110, 208, 255]],
];

/** How loud each of `n` pieces of a WAV is, 0 to 1, from a few looks into it and not the whole of it. @returns null for what is no WAV */
function peaks(file, n = BARS) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(4096), got = fs.readSync(fd, head, 0, head.length, 0), size = fs.fstatSync(fd).size;
    if (got < 44 || head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 12) !== 'WAVE') return null;
    let float = false, bits = 0, frame = 0, from = 0, long = 0;
    for (let at = 12; at + 8 <= got;) {
      const name = head.toString('latin1', at, at + 4), len = head.readUInt32LE(at + 4), body = at + 8;
      if (name === 'fmt ' && body + 16 <= got) {
        const kind = head.readUInt16LE(body);
        float = kind === 3 || (kind === 0xfffe && body + 26 <= got && head.readUInt16LE(body + 24) === 3);
        frame = head.readUInt16LE(body + 12);
        bits = head.readUInt16LE(body + 14);
      } else if (name === 'data') { from = body; long = Math.min(len, size - body); break; }
      at = body + len + (len & 1);
    }
    const wide = bits / 8;
    if (!from || !frame || ![2, 3, 4].includes(wide) || long < frame * n * 4) return null;
    const value = float ? (b, i) => b.readFloatLE(i) : (b, i) => b.readIntLE(i, wide) / 2 ** (bits - 1), piece = long / n, spot = Buffer.alloc(Math.max(frame, Math.floor(SPOT / frame) * frame));
    const all = Array.from({ length: n }, (_, i) => {
      let sum = 0, count = 0;
      for (let s = 0; s < SPOTS; s++) {
        const at = from + Math.floor((piece * (i + (s + 0.5) / SPOTS)) / frame) * frame, read = fs.readSync(fd, spot, 0, Math.min(spot.length, from + long - at), at);
        for (let k = 0; k + wide <= read; k += frame) { const v = value(spot, k); if (Number.isFinite(v)) sum += v * v, count++; }
      }
      return count ? Math.sqrt(sum / count) : 0;
    });
    const top = Math.max(...all);
    return top > 1e-5 ? all.map((v) => Math.min(1, v / top)) : null;
  } finally { fs.closeSync(fd); }
}

/** @param wave from peaks()  @returns a PNG */
function draw(wave) {
  const [near, far, left, right] = COLORS[Math.round(wave.reduce((sum, v, i) => sum + v * (i + 7), 0) * 10) % COLORS.length];
  const n = wave.length, step = (W * 0.8) / n, half = step * 0.31, middle = H / 2, raw = Buffer.alloc((W * 3 + 1) * H);
  // What is loudest reaches over most of the cover, and what is silent is still a dot.
  const tall = wave.map((v) => half + v ** 1.4 * H * 0.33);
  // This runs where the windows are looked after, so nothing is made anew for each of the points.
  for (let y = 0, at = 0; y < H; y++) {
    at++;
    const gy = ((y - middle) / (H * 0.5)) ** 2, off = Math.abs(y + 0.5 - middle);
    for (let x = 0; x < W; x++) {
      const across = (x / W + y / H) / 2, far2 = ((x - W / 2) / (W * 0.55)) ** 2 + gy, glow = far2 < 1 ? (1 - Math.sqrt(far2)) ** 2 * 0.16 : 0, i = Math.floor((x - W * 0.1) / step);
      let inside = 0;
      if (i >= 0 && i < n && off < tall[i] + 1) {
        // Bars with round ends: how far this point is from the line in the middle of its bar.
        const dx = x + 0.5 - (W * 0.1 + (i + 0.5) * step), dy = Math.max(0, off - (tall[i] - half));
        inside = Math.min(1, Math.max(0, half - Math.sqrt(dx * dx + dy * dy) + 0.5));
      }
      for (let k = 0; k < 3; k++) {
        const ground = near[k] + (far[k] - near[k]) * across, lit = ground + (left[k] - ground) * glow;
        raw[at++] = inside ? lit + (left[k] + (right[k] - left[k]) * (i / (n - 1)) - lit) * inside : lit;
      }
    }
  }
  const chunk = (type, body) => {
    const b = Buffer.alloc(body.length + 12);
    b.writeUInt32BE(body.length, 0);
    b.write(type, 4, 'latin1');
    body.copy(b, 8);
    b.writeUInt32BE(zlib.crc32 ? zlib.crc32(b.subarray(4, body.length + 8)) : crc(b.subarray(4, body.length + 8)), body.length + 8);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** Draws the cover of a WAV into a file. @returns where it is, or '' if nothing can be seen in the sound */
function cover(wav, to) {
  try {
    const wave = peaks(wav);
    if (!wave) return '';
    fs.writeFileSync(to, draw(wave));
    return to;
  } catch { return ''; }
}

module.exports = { cover, peaks, draw };
