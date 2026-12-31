'use strict';
// Writes FLAC: the same samples as in a WAV, to the bit, in a half to a tenth of the room. The stems of a song are kept so, since
// ten of them as WAV fill 100 MB. FL Studio, Ableton Live and REAPER read it; silence costs next to nothing.
const fs = require('fs');
const { createHash } = require('crypto');

const SIZE = 4096, MOST = 8; // samples in a frame, and the longest predictor
const table = (bits, poly) => Uint16Array.from({ length: 256 }, (_, i) => { let c = i << (bits - 8); for (let k = 0; k < 8; k++) c = c & (1 << (bits - 1)) ? (c << 1) ^ poly : c << 1; return c & ((1 << bits) - 1); });
const CRC8 = table(8, 0x07), CRC16 = table(16, 0x8005);

/** Bits one after another into a buffer that grows. */
class Bits {
  constructor() { this.b = Buffer.alloc(1 << 16); this.at = 0; this.held = 0; this.n = 0; }

  put(value, bits) { // at most 24 at once
    this.held = (this.held << bits) | (value & (2 ** bits - 1)); this.n += bits;
    while (this.n >= 8) { this.n -= 8; if (this.at === this.b.length) this.b = Buffer.concat([this.b, Buffer.alloc(this.b.length)]); this.b[this.at++] = (this.held >>> this.n) & 255; }
    this.held &= (1 << this.n) - 1;
  }

  zeros(n) { for (; n > 16; n -= 16) this.put(0, 16); if (n) this.put(0, n); }
  even() { if (this.n) this.put(0, 8 - this.n); }
}

const WINDOW = new Map();
const windowOf = (n) => { if (!WINDOW.has(n)) WINDOW.set(n, Float64Array.from({ length: n }, (_, i) => 1 - ((2 * i - n + 1) / (n + 1)) ** 2)); return WINDOW.get(n); };
/** Whole coefficients that foretell each sample from the ones before it, by the way of Levinson and Durbin. */
function predictor(x) {
  const n = x.length, w = windowOf(n), y = new Float64Array(n), r = new Float64Array(MOST + 1);
  for (let i = 0; i < n; i++) y[i] = x[i] * w[i];
  for (let k = 0; k <= MOST; k++) { let s = 0; for (let i = k; i < n; i++) s += y[i] * y[i - k]; r[k] = s; }
  if (!r[0]) return null;
  let a = [], e = r[0] * (1 + 1e-9);
  for (let i = 0; i < MOST; i++) {
    let k = r[i + 1]; for (let j = 0; j < i; j++) k -= a[j] * r[i - j];
    k /= e; const b = a.slice(); for (let j = 0; j < i; j++) b[j] = a[j] - k * a[i - 1 - j]; b[i] = k; a = b; e *= 1 - k * k;
    if (!(e > 0)) return null;
  }
  const top = Math.max(...a.map(Math.abs)); if (!(top > 0)) return null;
  const shift = Math.max(0, Math.min(15, 13 - Math.ceil(Math.log2(top)))), q = a.map((v) => Math.max(-16384, Math.min(16383, Math.round(v * 2 ** shift))));
  return { q, shift };
}
const FIXED = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]];
/** What is left over when the predictor has said its part, folded so that it is never negative; null where that is too much for 31 bits. */
function rest(x, q, shift) {
  const p = q.length, out = new Uint32Array(x.length), div = 2 ** shift;
  for (let i = p; i < x.length; i++) { let s = 0; for (let j = 0; j < p; j++) s += q[j] * x[i - 1 - j]; const d = x[i] - Math.floor(s / div); if (d > 1e9 || d < -1e9) return null; out[i] = d >= 0 ? 2 * d : -2 * d - 1; }
  return out;
}
/** The cheapest way to write the rest: into how many parts it falls, and the parameter of each. */
function rice(u, p) {
  const n = u.length; let best = null, order = n % 64 || n >> 6 <= p ? 0 : 6, len = n >> order, sums = new Float64Array(1 << order);
  for (let i = p; i < n; i++) sums[Math.floor(i / len)] += u[i];
  for (; order >= 0; order--) {
    const ks = []; let bits = 0;
    for (let part = 0; part < 1 << order; part++) { // the size is reckoned from the sum, which is close enough to choose by
      const many = (n >> order) - (part ? 0 : p), sum = sums[part], k = Math.max(0, Math.min(14, Math.floor(Math.log2(Math.max(1, sum / many))))), cost = (t) => (t + 1) * many + Math.max(0, (sum - many * (2 ** t - 1) / 2) / 2 ** t), use = k < 14 && cost(k + 1) < cost(k) ? k + 1 : k;
      ks.push(use); bits += cost(use) + 4;
    }
    if (!best || bits < best.bits) best = { order, ks, bits };
    sums = Float64Array.from({ length: sums.length >> 1 }, (_, i) => sums[2 * i] + sums[2 * i + 1]);
  }
  return best;
}
/** One channel of a frame, in whichever way it is smallest. */
function plan(x, bits) {
  let same = true; for (let i = 1; i < x.length && same; i++) same = x[i] === x[0];
  if (same) return { kind: 'same', x, bits, cost: 8 + bits };
  let best = { kind: 'plain', x, bits, cost: 8 + bits * x.length };
  const tries = x.length > 32 ? FIXED.map((q) => ({ q, shift: 0, fixed: true })) : [], lpc = x.length > 32 && predictor(x); if (lpc) tries.push(lpc);
  // Of the fixed ones only the likeliest is worked out in full.
  let least = Infinity, chosen = null;
  for (const t of tries) { const u = rest(x, t.q, t.shift); if (!u) continue; let s = 0; for (let i = MOST; i < u.length; i++) s += u[i]; if (t.fixed && s >= least) continue; if (t.fixed) { least = s; chosen = { ...t, u }; } else for (const c of [chosen, { ...t, u }]) if (c) { const r = rice(c.u, c.q.length), cost = 14 + c.q.length * bits + (c.fixed ? 0 : 9 + 15 * c.q.length) + r.bits; if (cost < best.cost) best = { kind: 'told', x, bits, cost, ...c, r }; } }
  if (!lpc && chosen) { const r = rice(chosen.u, chosen.q.length), cost = 14 + chosen.q.length * bits + r.bits; if (cost < best.cost) best = { kind: 'told', x, bits, cost, ...chosen, r }; }
  return best;
}
function lay(w, s) {
  if (s.kind === 'same') { w.put(0, 8); return w.put(s.x[0], s.bits); }
  if (s.kind === 'plain') { w.put(2, 8); for (const v of s.x) w.put(v, s.bits); return undefined; }
  const p = s.q.length; w.put((s.fixed ? 8 + p : 32 + p - 1) << 1, 8);
  for (let i = 0; i < p; i++) w.put(s.x[i], s.bits);
  if (!s.fixed) { w.put(14, 4); w.put(s.shift, 5); for (const c of s.q) w.put(c, 15); }
  w.put(0, 2); w.put(s.r.order, 4);
  const len = s.x.length >> s.r.order;
  s.r.ks.forEach((k, part) => { w.put(k, 4); for (let i = part ? part * len : p; i < (part + 1) * len; i++) { const v = s.u[i]; w.zeros(Math.floor(v / 2 ** k)); w.put(1, 1); if (k) w.put(v, k); } });
  return undefined;
}

/** @param wav a WAV of 16 bit that ./wav.js wrote @param to the FLAC @returns its path */
function fromWav(wav, to) {
  const b = fs.readFileSync(wav), count = b.readUInt16LE(22), rate = b.readUInt32LE(24), data = b.subarray(44, 44 + b.readUInt32LE(40)), n = data.length / (2 * count);
  if (b.readUInt16LE(34) !== 16 || b.toString('latin1', 36, 40) !== 'data' || count > 2) throw new Error('Only a plain WAV of 16 bit becomes a FLAC here.');
  const all = new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)), w = new Bits(), CODE = { 44100: 9, 48000: 10 }[rate] || 0;
  if (!CODE) throw new Error(`No FLAC at ${rate} Hz.`);
  w.put(0x664c, 16); w.put(0x6143, 16);
  w.put(0x80, 8); w.put(34, 24); w.put(SIZE, 16); w.put(SIZE, 16); w.put(0, 24); w.put(0, 24);
  w.put(rate, 20); w.put(count - 1, 3); w.put(15, 5); w.put(Math.floor(n / 2 ** 32), 4); w.put(Math.floor(n / 65536) & 65535, 16); w.put(n & 65535, 16);
  for (const x of createHash('md5').update(data).digest()) w.put(x, 8);
  for (let from = 0, frame = 0; from < n; from += SIZE, frame++) {
    const long = Math.min(SIZE, n - from), ch = Array.from({ length: count }, (_, c) => Int32Array.from({ length: long }, (__, i) => all[(from + i) * count + c]));
    let subs = ch.map((x) => plan(x, 16)), how = count - 1;
    if (count === 2) { // two sides that are alike cost less as their middle and their difference
      const mid = plan(Int32Array.from(ch[0], (v, i) => (v + ch[1][i]) >> 1), 16), side = plan(Int32Array.from(ch[0], (v, i) => v - ch[1][i]), 17), ways = [[1, subs], [8, [subs[0], side]], [9, [side, subs[1]]], [10, [mid, side]]].sort((p, q) => p[1][0].cost + p[1][1].cost - q[1][0].cost - q[1][1].cost);
      [how, subs] = ways[0];
    }
    const start = w.at; w.put(0xfff8, 16); w.put(long === SIZE ? 12 : 7, 4); w.put(CODE, 4); w.put(how, 4); w.put(4, 3); w.put(0, 1);
    for (const x of Buffer.from(String.fromCodePoint(frame))) w.put(x, 8);
    if (long !== SIZE) w.put(long - 1, 16);
    let c8 = 0; for (let i = start; i < w.at; i++) c8 = CRC8[c8 ^ w.b[i]]; w.put(c8, 8);
    for (const s of subs) lay(w, s);
    w.even(); let c = 0; for (let i = start; i < w.at; i++) c = ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ w.b[i]]; w.put(c, 16);
  }
  fs.writeFileSync(to, w.b.subarray(0, w.at));
  return to;
}

module.exports = { fromWav };
