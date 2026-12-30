'use strict';
// How one note of each instrument is made, from sums alone: no samples, so nothing of anybody else's is in a song that Bob makes.
// Each gives one note as [left, right] (the same array twice when it is mono). Waves with corners are smoothed (polyBLEP), so
// that high notes do not whistle, and what is bent hard is bent at twice the rate.
//
//   VOICES[name](numbers, { freq, vel: 0..1, gate: seconds held, rate, rnd, bend: null | (t) => factor of the pitch }) => [l, r]
const TAU = Math.PI * 2;
const at = (cents) => 2 ** (cents / 1200);
const db = (x) => 10 ** (x / 20);

/** A filter that stays calm while its corner moves: low, band and high at once (TPT state variable). */
class SVF {
  constructor() { this.a = 0; this.b = 0; this.k = 1; this.g = 0; this.h = 0; }
  set(freq, q, rate) { this.g = Math.tan(Math.PI * Math.min(freq, rate * 0.45) / rate); this.k = 1 / q; this.h = 1 / (1 + this.g * (this.g + this.k)); return this; }
  run(x) { const hp = (x - (this.g + this.k) * this.a - this.b) * this.h, v = this.g * hp, bp = v + this.a, w = this.g * bp, lp = w + this.b; this.a = bp + v; this.b = lp + w; this.bp = bp; this.hp = hp; return lp; }
}

/** attack, decay, sustain level, release; the decay and release fall like real ones. */
function envelope([attack, decay, sustain, release], gate, rate, length) {
  const e = new Float32Array(length), up = Math.max(1, attack * rate), hold = Math.floor(gate * rate), d = Math.exp(-1 / Math.max(1, decay * rate * 0.4)), r = Math.exp(-1 / Math.max(1, release * rate * 0.28));
  let v = 0;
  for (let i = 0; i < length; i++) {
    if (i >= hold) v *= r;
    else if (i < up) v = 1 - Math.max(0, 1 - (i + 1) / up) ** 1.6;
    else v = sustain + (v - sustain) * d;
    e[i] = v;
  }
  return e;
}
const fadeOut = (x, n = 64) => { const l = x.length; for (let i = 0; i < n && i < l; i++) x[l - 1 - i] *= i / n; return x; };
/** A tilt in the ears' own way: how much brighter a note gets when it is played harder. */
const touch = (vel) => 0.45 + 0.75 * vel;

function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
/** Adds one oscillator to l and r. `pitch` is an array of factors for every 32 samples, or null. */
function oscillator(l, r, wave, freq, level, pan, rate, phase, pitch) {
  const n = l.length, gl = level * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, gr = level * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2, base = freq / rate, same = l === r;
  let p = phase, dt = base, tri = 0;
  if (wave === 'tri') tri = 1 - 4 * Math.abs(p - 0.5);
  for (let i = 0; i < n; i++) {
    if (pitch && !(i & 31)) dt = Math.min(0.45, base * pitch[i >> 5]);
    let y;
    if (wave === 'saw') y = 2 * p - 1 - blep(p, dt);
    else if (wave === 'sine') y = Math.sin(TAU * p);
    else {
      y = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt);
      if (wave === 'tri') { tri = tri * 0.9996 + 4 * dt * y; y = tri; }
    }
    if (same) l[i] += y * level; else { l[i] += y * gl; r[i] += y * gr; }
    if ((p += dt) >= 1) p -= 1;
  }
}
/** Pitch every 32 samples: vibrato that begins late, slow drift of an old instrument, a glide. */
function pitches(n, rate, { vib, drift = 0, bend, scoop = 0 }, rnd) {
  if (!vib && !drift && !bend && !scoop) return null;
  const out = new Float32Array((n >> 5) + 1), ph = rnd() * TAU, f1 = 0.23 + rnd() * 0.3, f2 = 0.61 + rnd() * 0.4, p1 = rnd() * TAU;
  for (let i = 0; i < out.length; i++) {
    const t = (i * 32) / rate;
    let cents = 0;
    if (vib) cents += vib[1] * Math.min(1, Math.max(0, (t - vib[2]) / 0.35)) * Math.sin(TAU * vib[0] * t + ph);
    if (drift) cents += drift * 3.2 * (Math.sin(TAU * f1 * t + p1) + 0.5 * Math.sin(TAU * f2 * t + ph));
    if (scoop) cents -= scoop * Math.exp(-t / 0.035);
    out[i] = at(cents) * (bend ? bend(t) : 1);
  }
  return out;
}

/** Oscillators, a filter with its own envelope, an amplifier: the classic synthesizer. */
function synth(o, { freq, vel, gate, rate, rnd, bend }) {
  const env = o.env, n = Math.ceil((gate + env[3] * 1.9 + 0.02) * rate), wide = o.osc.some(([, , x]) => x?.voices > 1), l = new Float32Array(n), r = wide ? new Float32Array(n) : l;
  for (const [wave, level, x = {}] of o.osc) {
    const k = x.voices || 1;
    for (let v = 0; v < k; v++) {
      // The middle voices lie closer together than the outer ones, which sounds fuller than even steps.
      const place = k === 1 ? 0 : (2 * v) / (k - 1) - 1, spread = Math.sign(place) * Math.abs(place) ** 1.35, f = freq * 2 ** (x.oct || 0) * at((x.cents || 0) * (k === 1 ? 1 : spread) + (rnd() - 0.5) * 1.5);
      oscillator(l, r, wave, f, (level / Math.sqrt(k)) * (k > 2 && Math.abs(place) > 0.7 ? 0.8 : 1), k === 1 ? 0 : (v % 2 ? 1 : -1) * Math.abs(place) * 0.85, rate, rnd(), pitches(n, rate, { vib: o.vib, drift: o.drift || (k > 1 ? 0.25 : 0), bend }, rnd));
    }
  }
  if (o.air) for (let i = 0; i < n; i++) { const x = (rnd() * 2 - 1) * o.air; l[i] += x; if (wide) r[i] += x * 0.7; }
  const e = envelope(env, gate, rate, n), hot = o.accent ? (vel > 0.9 ? 1.9 : 0.8) : touch(vel), track = (freq / 220) ** 0.45, sweep = (o.sweep || 0) * hot, q = (o.q || 0.7) * (o.accent && vel > 0.9 ? 1.4 : 1);
  const chain = wide ? [[l, new SVF(), new SVF()], [r, new SVF(), new SVF()]] : [[l, new SVF(), new SVF()]], drive = o.drive || 0;
  for (const [x, f1, f2] of chain) for (let i = 0; i < n; i++) {
    if (!(i & 15)) {
      const t = i / rate, c = Math.min(17000, (o.cut + sweep * (o.rise ? 1 - Math.exp(-t / o.rise) : Math.exp(-t / (o.fall || 0.3)))) * track);
      f1.set(c, 0.6, rate); f2.set(c, Math.max(0.5, q), rate);
    }
    let y = f2.run(f1.run(x[i]));
    if (drive) y = Math.tanh(y * (1 + drive * 1.6)) / (1 + drive * 0.7);
    x[i] = y * e[i] * (0.35 + 0.65 * vel);
  }
  fadeOut(l); if (wide) fadeOut(r);
  return [l, r];
}

/** The long bass of an 808: a sine that drops onto its note, bent until small speakers hear it as well. */
function sub808(o, { freq, vel, gate, rate, bend }) {
  const n = Math.ceil((gate + 0.09) * rate), x = new Float32Array(n), k = 1 + o.drive, down = Math.exp(-1 / (rate * 0.018)), fall = Math.exp(-1 / (rate * o.decay * 0.75)), hold = Math.floor(gate * rate), off = Math.exp(-1 / (rate * 0.018));
  let p = 0, drop = 1.7, e = 1, lp = 0;
  for (let i = 0; i < n; i++) {
    const f = freq * (1 + drop) * (bend ? bend(i / rate) : 1);
    drop *= down;
    // The second half step keeps what is bent below half the rate.
    let y = 0;
    for (let s = 0; s < 2; s++) { p += (Math.PI * f) / rate; const w = Math.sin(p); y += Math.tanh(k * e * w + 0.12 * k * e * w * w) * 0.5; }
    lp += (y - lp) * Math.min(1, 0.16 + 0.5 * e * vel);
    x[i] = (lp * 0.8 + Math.sin(p) * e * 0.35) * (0.5 + 0.5 * vel) * Math.min(1, i / 60);
    e *= i < hold ? fall : off;
  }
  return [fadeOut(x, 200), x];
}

/** Two or three saws far enough apart to beat against each other, a filter that wanders, and a still sine beneath. */
function reese(o, { freq, vel, gate, rate, rnd, bend }) {
  const n = Math.ceil((gate + 0.12) * rate), l = new Float32Array(n), r = new Float32Array(n), sub = new Float32Array(n), bent = bend ? pitches(n, rate, { bend }, rnd) : null;
  for (const [c, p] of [[-o.cents, -0.8], [o.cents, 0.8], [o.cents * 0.3, 0]]) oscillator(l, r, 'saw', freq * at(c), 0.5, p, rate, rnd(), bent);
  oscillator(sub, sub, 'sine', freq, 0.9, 0, rate, 0, bent);
  const e = envelope([0.006, 0.4, 0.9, 0.05], gate, rate, n), f = [new SVF(), new SVF()], hp = [new SVF(), new SVF()], notch = [new SVF(), new SVF()], ph = rnd() * 6;
  [l, r].forEach((x, c) => {
    hp[c].set(110, 0.7, rate);
    for (let i = 0; i < n; i++) {
      if (!(i & 31)) { const t = i / rate; f[c].set(o.cut * (0.8 + vel * 0.9) * (1 + 0.45 * Math.sin(TAU * 0.4 * t + ph)), 1.1, rate); notch[c].set(700 * 2 ** (1.2 * Math.sin(TAU * 0.31 * t + c * 0.6 + ph)), 1.2, rate); }
      let y = Math.tanh(x[i] * o.drive * 1.4);
      notch[c].run(y); y -= notch[c].bp * notch[c].k * 0.75;
      y = f[c].run(y); hp[c].run(y);
      x[i] = (hp[c].hp * 1.1 + sub[i] * 0.62) * e[i] * (0.5 + 0.5 * vel);
    }
    fadeOut(x);
  });
  return [l, r];
}

/** One wave bends another: bells, glass, electric basses. */
function fm(o, { freq, vel, gate, rate, rnd, bend }) {
  const n = Math.ceil((gate + o.env[3] * 1.9 + 0.02) * rate), l = new Float32Array(n), wide = !!o.pair, r = wide ? new Float32Array(n) : l, e = envelope(o.env, gate, rate, n), bent = bend ? pitches(n, rate, { bend }, rnd) : null;
  const dark = Math.min(1, (900 / freq) ** 0.5), index = o.index * touch(vel) * dark, fall = Math.exp(-1 / (o.fall * rate));
  (wide ? [[l, -o.pair / 2], [r, o.pair / 2]] : [[l, 0]]).forEach(([x, cents]) => {
    let pc = 0, pm = Number.isInteger(o.ratio) ? 0 : rnd(), ps = 0, k = 1; // in step, or a whole ratio would leave a steady push to one side
    const c = (freq * at(cents)) / rate, m = c * o.ratio;
    for (let i = 0; i < n; i++) {
      const b = bent ? bent[i >> 5] : 1;
      pc += c * b; pm += m * b; k *= fall;
      const mod = Math.sin(TAU * pm) * index * (o.tone + (1 - o.tone) * k);
      let y = Math.sin(TAU * pc + mod);
      if (o.sub) { ps += c * b; y = y * (1 - o.sub * 0.4) + Math.sin(TAU * ps) * o.sub; }
      if (o.air) y += (rnd() - 0.5) * o.air;
      if (o.drive) y = Math.tanh(y * (1 + o.drive));
      x[i] = y * e[i] * (0.35 + 0.65 * vel) * 0.7;
    }
    fadeOut(x);
  });
  return [l, r];
}

/** Adds modes that each ring at their own pitch and die at their own speed. modes: [freq, level, seconds to -60 dB, phase] */
function ring(x, modes, rate, from = 0) {
  for (const [f, a, t60, ph = 0] of modes) {
    if (f > rate * 0.46 || !(a > 1e-6 || a < -1e-6)) continue;
    const w = (TAU * f) / rate, d = 10 ** (-3 / (t60 * rate)), c = 2 * d * Math.cos(w), d2 = d * d, n = Math.min(x.length, from + Math.ceil(t60 * rate * 1.3));
    let y1 = a * Math.sin(ph - w) / d, y2 = a * Math.sin(ph - 2 * w) / d2;
    for (let i = from; i < n; i++) { const y = c * y1 - d2 * y2; y2 = y1; y1 = y; x[i] += y; }
  }
  return x;
}
/** After the key is let go. */
function release(x, gate, seconds, rate) { const k = Math.exp(-1 / (seconds * rate * 0.3)); let g = 1; for (let i = Math.floor(gate * rate); i < x.length; i++) x[i] *= (g *= k); return fadeOut(x); }

/** Strings of steel are a little stiff, so their overtones lie too high; two or three for each key beat softly and ring on. */
function piano(o, { freq, vel, gate, rate, rnd }) {
  const felt = o.felt || 0, full = Math.min(13, 13.5 * (220 / freq) ** 0.6), len = Math.min(gate + 0.45, full), n = Math.ceil(len * rate), l = new Float32Array(n), r = new Float32Array(n);
  const B = 0.00022 * (freq / 220) ** 1.55 + 0.00004, most = Math.min(48, Math.floor(15500 / freq)), hard = o.bright * (0.35 + 0.95 * vel), strike = 0.118, ml = [], mr = [];
  for (let k = 1; k <= most; k++) {
    const f = k * freq * Math.sqrt(1 + B * k * k), roll = Math.exp(-((f / (900 + 5200 * hard)) ** 0.85)), a = (Math.abs(Math.sin(Math.PI * k * strike)) + 0.04) * roll / k ** 0.35 * (0.85 + rnd() * 0.3), t = full / (1 + 0.16 * k + 0.0016 * k * k), side = Math.sin(k * 2.4 + freq) * 0.2;
    for (const [c, gain, slow] of [[-0.55, 0.62, 0.34], [0.5, 0.38, 1]]) {
      const ph = rnd() * 0.6;
      ml.push([f * at(c), a * gain * (1 + side), t * slow, ph]); mr.push([f * at(c * 0.8 + 0.1), a * gain * (1 - side), t * slow, ph + 0.25]);
    }
  }
  ring(l, ml, rate); ring(r, mr, rate);
  // The hammer: felt on steel, and the wood behind it.
  const thump = new SVF().set(260 + 900 * hard, 0.8, rate), wood = [[96, 0.16, 0.16, 0], [178, 0.12, 0.12, 0.4], [311, 0.07, 0.09, 1]].map(([f, a, t, p]) => [f, a * (0.5 + felt * 0.9) * (0.3 + vel), t, p]);
  const knock = ring(new Float32Array(Math.min(n, Math.ceil(rate * 0.25))), wood, rate), rise = Math.max(2, (0.0009 + 0.004 * felt + 0.0012 * (1 - vel)) * rate);
  let e = 1; const ed = Math.exp(-1 / (rate * (0.006 + 0.012 * felt)));
  for (let i = 0; i < knock.length; i++) { const x = thump.run(rnd() * 2 - 1) * e * (0.35 + felt * 0.8) + knock[i]; e *= ed; l[i] += x; r[i] += x; }
  for (let i = 0; i < rise && i < n; i++) { const g = i / rise; l[i] *= g; r[i] *= g; }
  const g = (0.3 + 0.7 * vel) * 0.5;
  for (let i = 0; i < n; i++) { l[i] *= g; r[i] *= g; }
  return [release(l, gate, 0.22 + 0.2 * felt, rate), release(r, gate, 0.22 + 0.2 * felt, rate)];
}

/** A tine or a reed before a pickup: a mellow tone with a short bright ping, which growls when it is hit hard. */
function epiano(o, { freq, vel, gate, rate, rnd }) {
  const life = 5.5 * (220 / freq) ** 0.5, n = Math.ceil(Math.min(gate + 0.3, life) * rate), x = new Float32Array(n), w = freq / rate, k = Math.exp(-1 / (life * 0.32 * rate)), ki = Math.exp(-1 / (0.55 * rate)), kt = Math.exp(-1 / (0.09 * rate)), hard = vel ** 1.6;
  let p = 0, e = 1, ei = 1, et = 1;
  const tineF = Math.min(w * (o.reed ? 5.02 : 13.7), 0.4), body = new SVF().set(o.reed ? 3400 : 5200, 0.6, rate); let pt = 0;
  for (let i = 0; i < n; i++) {
    p += w; pt += tineF;
    const idx = o.index * (0.25 + 1.1 * hard) * (0.3 + 0.7 * ei), a = TAU * p;
    let y = Math.sin(a + idx * Math.sin(a)) * e + 0.18 * Math.sin(2 * a) * e * ei;
    // The pickup sees more on one side, which adds even overtones to loud notes.
    y = y + 0.35 * hard * (y * y - 0.35 * e * e);
    y += o.tine * (0.2 + 0.7 * hard) * Math.sin(TAU * pt + 0.4 * Math.sin(a)) * et * 0.55;
    e *= k; ei *= ki; et *= kt;
    x[i] = body.run(y) * (0.35 + 0.65 * vel) * 0.55 * Math.min(1, i / 40);
  }
  void rnd;
  release(x, gate, 0.16, rate);
  return [x, x];
}

function organ(o, { freq, vel, gate, rate }) {
  const n = Math.ceil((gate + 0.05) * rate), x = new Float32Array(n), ratios = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8], e = envelope([0.005, 0.1, 1, 0.03], gate, rate, n);
  ratios.forEach((k, j) => { let f = freq * k; while (f > 5900) f /= 2; oscillator(x, x, 'sine', f * (1 + (j - 4) * 0.00012), o.bars[j] * 0.3, 0, rate, (j * 0.37) % 1, null); });
  let click = 1; const down = Math.exp(-1 / (rate * 0.004)); let s = 7;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const perc = Math.sin(TAU * 3 * freq * i / rate) * Math.exp(-i / rate / 0.11) * 0.25 * vel; x[i] = (x[i] + perc + (s / 1073741824 - 1) * click * 0.12) * e[i] * (0.6 + 0.4 * vel) * 0.55; click *= down; }
  return [fadeOut(x), x];
}

const BODY = { // where wood and pickups ring: [Hz, q, level]
  guitar: { dry: 0.62, peaks: [[104, 9, 0.6], [212, 8, 0.5], [390, 6, 0.28], [2600, 1.6, 0.3]], top: 9000 }, bass: { dry: 1, peaks: [[82, 2, 0.25], [780, 1.2, 0.2], [2300, 2, 0.22]], top: 1700 }, upright: { dry: 0.7, peaks: [[62, 5, 0.5], [108, 6, 0.5], [230, 4, 0.4], [900, 2, 0.15]], top: 2600 },
  electric: { dry: 0.8, peaks: [[640, 0.9, 0.2], [2900, 1.4, 0.55]], top: 6800 }, none: { dry: 1, peaks: [[1500, 1.4, 0.5]], top: 9500 },
};
/** A plucked string (Karplus-Strong): a short noise goes round and round, and loses its brightness first. */
function string(o, { freq, vel, gate, rate, rnd }) {
  const sustain = o.sustain * (196 / freq) ** 0.5, tail = Math.min(gate + 0.16, sustain * 1.6), n = Math.ceil(tail * rate), x = new Float32Array(n), damp = 0.5 * (1 - o.bright) * (1.15 - 0.4 * vel), period = rate / freq, delay = period - damp, size = Math.floor(delay - 0.2), frac = delay - size;
  const ap = (1 - frac) / (1 + frac), lineLength = Math.max(2, size), buf = new Float32Array(lineLength), loss = 10 ** (-3 / (sustain * freq));
  // The pick: noise that is brighter when it is hit harder, with gaps in its overtones where the string is plucked.
  const ex = new Float32Array(lineLength), soft = 0.12 + 0.75 * o.bright * touch(vel); let lp = 0, mean = 0;
  for (let i = 0; i < lineLength; i++) { lp += ((rnd() * 2 - 1) - lp) * Math.min(1, soft); ex[i] = lp; mean += lp / lineLength; }
  const comb = Math.max(1, Math.round(lineLength * o.pick)); let energy = 0;
  for (let i = 0; i < lineLength; i++) { buf[i] = (ex[i] - mean) - (ex[(i - comb + lineLength) % lineLength] - mean) * 0.9; energy += buf[i] ** 2; }
  const norm = 0.32 / (Math.sqrt(energy / lineLength) || 1);
  let pos = 0, z = 0, apx = 0, apy = 0;
  const hold = Math.floor(gate * rate), mute = 10 ** (-3 / (0.11 * freq));
  for (let i = 0; i < n; i++) {
    const y = buf[pos], f = (1 - damp) * y + damp * z; z = y;
    const w = ap * f + apx - ap * apy; apx = f; apy = w;
    buf[pos] = w * (i < hold ? loss : mute * 0.985);
    if (++pos >= lineLength) pos = 0;
    x[i] = y * norm;
  }
  // The finger on the string: read a little faster and slower in turns.
  if (o.vib) { const v = pitches(n, rate, { vib: [5.3, 20, 0.35] }, rnd), dry = x.slice(); let p2 = 0; for (let i = 0; i < n; i++) { const j = p2 | 0; x[i] = j + 1 < n ? dry[j] + (dry[j + 1] - dry[j]) * (p2 - j) : 0; p2 += v[i >> 5]; } }
  if (o.noise) { const f = new SVF().set(1800 + 1500 * o.bright, 1.2, rate); let e = o.noise * vel; const k = Math.exp(-1 / (rate * 0.007)); for (let i = 0; i < Math.min(n, rate * 0.05); i++) { f.run(rnd() * 2 - 1); x[i] += f.bp * e; e *= k; } }
  if (o.sub) { let p = 0, e = o.sub * 0.5; const k = Math.exp(-1 / (rate * sustain * 0.3)); for (let i = 0; i < n; i++) { p += freq / rate; x[i] += Math.sin(TAU * p) * e * Math.min(1, i / 200) * (i < hold ? 1 : Math.exp(-(i - hold) / rate / 0.03)); e *= k; } }
  const body = BODY[o.body], fs = body.peaks.map(([f, q]) => new SVF().set(f, q, rate)), top = new SVF().set((o.top || body.top) * (0.6 + 0.5 * vel), 0.7, rate);
  for (let i = 0; i < n; i++) { let y = x[i] * body.dry; for (let k = 0; k < fs.length; k++) { fs[k].run(x[i]); y += fs[k].bp * fs[k].k * body.peaks[k][2] * 1.4; } if (o.drive) y = Math.tanh(y * (1 + o.drive * 2)) * 0.6; x[i] = top.run(y) * (0.35 + 0.65 * vel); }
  return [fadeOut(x, 200), x];
}

const MODES = { // [times the pitch, level, how long it rings against the lowest]
  bell: [[0.5, 0.25, 1.1], [1, 1, 1], [1.002, 0.4, 0.8], [2, 0.6, 0.62], [2.41, 0.32, 0.5], [3.01, 0.38, 0.42], [4.17, 0.24, 0.3], [5.43, 0.2, 0.22], [6.8, 0.12, 0.16], [8.2, 0.08, 0.1]],
  kalimba: [[1, 1, 1], [2.0, 0.12, 0.5], [5.42, 0.22, 0.16], [6.1, 0.1, 0.12], [11.2, 0.06, 0.06]], marimba: [[1, 1, 1], [3.93, 0.28, 0.22], [9.24, 0.12, 0.09], [16.1, 0.04, 0.04]],
  vibes: [[1, 1, 1], [3.98, 0.2, 0.32], [10.6, 0.1, 0.08], [17, 0.03, 0.03]], steel: [[1, 1, 1], [1.004, 0.5, 0.7], [2.003, 0.75, 0.75], [3.01, 0.4, 0.4], [4.02, 0.3, 0.3], [5.98, 0.12, 0.2]],
  timpani: [[1, 1, 1], [1.5, 0.65, 0.75], [1.98, 0.45, 0.55], [2.44, 0.3, 0.42], [2.89, 0.18, 0.3], [0.85, 0.3, 0.12]],
};
function modes(o, { freq, vel, gate, rate, rnd }) {
  const life = o.decay * (440 / freq) ** 0.35 * 2.2, low = o.set === 'timpani', ringing = /bell|kalimba|marimba|timpani|steel/.test(o.set), hold = ringing ? Math.max(gate, life * 0.6) : gate, n = Math.ceil(Math.min(life * 1.15, hold + 0.5) * rate), l = new Float32Array(n), r = new Float32Array(n), hard = 0.4 + 0.8 * vel;
  const set = MODES[o.set].map(([k, a, t], i) => [freq * k * (1 + (rnd() - 0.5) * 0.0008), a * (i ? hard ** (0.7 + i * 0.15) : 1), life * t]);
  ring(l, set.map(([f, a, t]) => [f, a, t, 0]), rate); ring(r, set.map(([f, a, t], i) => [f * (1 + (i % 2 ? 1 : -1) * 0.0006), a * (1 + (i % 2 ? 0.25 : -0.2) * (i ? 1 : 0)), t, 0]), rate);
  // The mallet itself
  const f = new SVF().set(low ? 320 : Math.min(7000, freq * 5), 0.9, rate); let e = (low ? 0.5 : 0.16) * vel; const k = Math.exp(-1 / (rate * (low ? 0.014 : 0.003)));
  for (let i = 0; i < Math.min(n, rate * 0.06); i++) { f.run(rnd() * 2 - 1); l[i] += f.bp * e; r[i] += f.bp * e; e *= k; }
  for (let i = 0; i < n; i++) { const g = (0.35 + 0.65 * vel) * 0.45 * Math.min(1, i / 24); l[i] *= g; r[i] *= g; }
  return [release(l, hold, 0.3, rate), release(r, hold, 0.3, rate)];
}

/** Players who are never quite together: each with a pitch, a vibrato and a beginning of its own. */
function bowed(o, { freq, vel, gate, rate, rnd, bend }) {
  const n = Math.ceil((gate + 0.42) * rate), l = new Float32Array(n), r = o.players > 1 ? new Float32Array(n) : l, solo = o.players === 1;
  for (let k = 0; k < o.players; k++) {
    const pan = solo ? 0 : ((k * 2) / (o.players - 1) - 1) * 0.8, wait = Math.floor(rnd() * (o.short ? 0.006 : 0.03) * rate), tl = l.subarray(wait), tr = r === l ? tl : r.subarray(wait);
    oscillator(tl, tr, 'saw', freq * at(solo ? 0 : (rnd() - 0.5) * 17), 0.55 / Math.sqrt(o.players), pan, rate, rnd(), pitches(n, rate, { vib: o.short ? null : [5.2 + rnd() * 0.9, solo ? 17 : 9 + rnd() * 6, solo ? 0.22 : 0.15], drift: 0.6, bend, scoop: solo ? 12 : 0 }, rnd));
  }
  const attack = o.attack * (1.25 - 0.5 * vel), e = envelope([attack, o.short ? 0.3 : 0.8, o.short ? 0.45 : 0.88, o.short ? 0.12 : 0.26], gate, rate, n), wide = r !== l;
  const bright = (1300 + 8200 * o.bright * touch(vel)) * (freq / 300) ** 0.25;
  for (const x of wide ? [l, r] : [l]) {
    const lp = new SVF(), peaks = [[290, 2.2, 0.5], [520, 2.5, 0.4], [1150, 1.6, 0.35], [2900, 1.5, 0.4]].map(([f, q, a]) => [new SVF().set(f, q, rate), a]), rub = new SVF().set(3800, 0.8, rate), air = new SVF().set(7200, 0.6, rate), hiss = 0.012 + 0.03 * o.bright * touch(vel), hp = new SVF().set(Math.min(170, freq * 0.75), 0.7, rate);
    for (let i = 0; i < n; i++) {
      if (!(i & 31)) lp.set(bright * (0.35 + 0.65 * e[i]), 0.6, rate);
      const noise = rnd() * 2 - 1; rub.run(noise); air.run(noise);
      const v = x[i] + rub.bp * (0.055 + (i < rate * 0.05 ? 0.14 * vel : 0));
      let y = v * 0.55; for (const [f, a] of peaks) { f.run(v); y += f.bp * f.k * a; }
      // The hair on the string is heard above all the tones, and more while the bow bites.
      y = lp.run(y) + air.bp * hiss * (0.6 + 0.4 * Math.abs(x[i])); hp.run(y);
      x[i] = hp.hp * e[i] * (0.4 + 0.6 * vel);
    }
    fadeOut(x, 200);
  }
  return [l, r];
}

const VOWELS = { a: [[730, 1, 7], [1090, 0.6, 9], [2440, 0.3, 11], [3400, 0.2, 12]], o: [[450, 1, 7], [800, 0.55, 9], [2830, 0.14, 11], [3500, 0.12, 12]] };
/** Voices without words: a source like vocal cords, and the hollows of mouth and throat. */
function choir(o, { freq, vel, gate, rate, rnd, bend }) {
  const tail = o.chop ? 0.12 : 0.5, n = Math.ceil((gate + tail) * rate), l = new Float32Array(n), r = new Float32Array(n);
  for (let k = 0; k < o.singers; k++) oscillator(l, r, 'saw', freq * at((rnd() - 0.5) * (o.chop ? 9 : 22)), 0.5 / Math.sqrt(o.singers), o.singers > 1 ? ((k * 2) / (o.singers - 1) - 1) * 0.75 : 0, rate, rnd(), pitches(n, rate, { vib: [5 + rnd(), o.chop ? 12 : 16, 0.25], drift: 0.8, bend, scoop: o.chop ? 60 : 25 }, rnd));
  const e = envelope(o.chop ? [0.015, 0.5, 0.75, tail] : [0.28, 1, 0.9, tail], gate, rate, n);
  for (const x of [l, r]) {
    const f = VOWELS[o.vowel].map(([hz, a, q]) => [new SVF().set(hz * (freq > 400 ? 1.12 : 1), q, rate), a]), lp = new SVF().set(5200, 0.6, rate), low = new SVF().set(Math.max(180, freq * 1.1), 0.8, rate);
    for (let i = 0; i < n; i++) { const v = x[i] + (rnd() - 0.5) * 0.09; let y = low.run(v) * 0.3; for (const [s, a] of f) { s.run(v); y += s.bp * s.k * a * 1.5; } x[i] = lp.run(y) * e[i] * (0.4 + 0.6 * vel); }
    fadeOut(x, 200);
  }
  return [l, r];
}

/** The louder brass is blown, the brighter it gets: the filter follows the breath. */
function brass(o, { freq, vel, gate, rate, rnd, bend }) {
  const n = Math.ceil((gate + 0.2) * rate), l = new Float32Array(n), r = new Float32Array(n);
  for (let k = 0; k < o.players; k++) { const wait = Math.floor(rnd() * 0.012 * rate); oscillator(l.subarray(wait), r.subarray(wait), 'saw', freq * at((rnd() - 0.5) * 11), 0.6 / Math.sqrt(o.players), ((k * 2) / (o.players - 1) - 1) * 0.6, rate, rnd(), pitches(n, rate, { vib: [5.1 + rnd() * 0.5, 7, 0.35], drift: 0.4, scoop: 45, bend }, rnd)); }
  const e = envelope([o.attack || 0.03, 0.18, 0.78, 0.11], gate, rate, n);
  for (const x of [l, r]) {
    const a = new SVF(), b = new SVF(), bell = new SVF().set(o.bright > 0.5 ? 1500 : 620, 1.4, rate);
    for (let i = 0; i < n; i++) { if (!(i & 15)) { const c = 260 + (600 + 6600 * o.bright * touch(vel)) * e[i] ** 1.7; a.set(c, 0.7, rate); b.set(c * 1.3, 0.6, rate); } let y = b.run(a.run(x[i])); bell.run(y); y += bell.bp * 0.5; x[i] = Math.tanh(y * 1.3) * e[i] * (0.35 + 0.65 * vel) * 0.8; }
    fadeOut(x, 200);
  }
  return [l, r];
}

function flute(o, { freq, vel, gate, rate, rnd, bend }) {
  const n = Math.ceil((gate + 0.14) * rate), x = new Float32Array(n), p = pitches(n, rate, { vib: [5.1, 13, 0.28], drift: 0.5, scoop: 28, bend }, rnd), e = envelope([0.055, 0.3, 0.86, 0.09], gate, rate, n), tube = new SVF().set(Math.min(9000, freq * 2), 3.2, rate), hiss = new SVF().set(3600, 0.8, rate);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    ph += (freq * p[i >> 5]) / rate;
    const a = TAU * ph, wob = 1 + 0.14 * Math.sin(TAU * 5.1 * i / rate) * Math.min(1, i / rate / 0.5), hard = e[i] * touch(vel), nz = rnd() * 2 - 1;
    tube.run(nz); hiss.run(nz);
    const chiff = Math.exp(-i / rate / 0.028) * 1.6;
    x[i] = ((Math.sin(a) + 0.34 * hard * Math.sin(2 * a + 0.3) + 0.2 * hard * Math.sin(3 * a) + 0.07 * hard * hard * Math.sin(4 * a)) * wob * 0.6 + (tube.bp * 0.3 + hiss.bp * 0.22) * o.breath * (1 + chiff)) * e[i] * (0.4 + 0.6 * vel);
  }
  return [fadeOut(x), x];
}

function riser(_o, { freq, vel, gate, rate, rnd }) {
  const n = Math.ceil((gate + 0.05) * rate), l = new Float32Array(n), r = new Float32Array(n), f = [new SVF(), new SVF()], g = [new SVF(), new SVF()];
  const rise = new Float32Array((n >> 5) + 1).map((_, i) => 2 ** (((i * 32) / rate / gate) * 2)); // two octaves up
  for (const [c, p] of [[-9, -0.8], [8, 0.8], [0, 0]]) oscillator(l, r, 'saw', (freq / 2) * at(c), 0.1, p, rate, rnd(), rise);
  [l, r].forEach((x, c) => { for (let i = 0; i < n; i++) { const u = Math.min(1, i / rate / gate); if (!(i & 31)) { f[c].set(300 * 2 ** (u * 5), 1.6, rate); g[c].set(400 * 2 ** (u * 4.4), 0.7, rate); } f[c].run(rnd() * 2 - 1); const pump = u > 0.5 ? 0.72 + 0.28 * Math.cos(TAU * (u ** 2) * gate * 4) : 1; x[i] = (f[c].bp * 0.55 + g[c].run(x[i])) * u ** 1.7 * vel * pump * (i > n - rate * 0.045 ? (n - i) / (rate * 0.045) : 1); } });
  return [l, r];
}
function downlifter(_o, { vel, gate, rate, rnd }) {
  const n = Math.ceil(gate * rate), l = new Float32Array(n), r = new Float32Array(n);
  for (const x of [l, r]) { const f = new SVF(); for (let i = 0; i < n; i++) { const u = i / n; if (!(i & 31)) f.set(7000 * 2 ** (-u * 5), 1.1, rate); f.run(rnd() * 2 - 1); x[i] = f.bp * (1 - u) ** 1.8 * vel * 0.6; } }
  return [l, r];
}
function impact(_o, { freq, vel, rate, rnd }) {
  const n = Math.ceil(2.8 * rate), l = new Float32Array(n), r = new Float32Array(n), base = Math.max(32, Math.min(58, freq));
  let p = 0;
  for (let i = 0; i < n; i++) { const t = i / rate; p += (base * (1 + 2.6 * Math.exp(-t / 0.05))) / rate; const y = Math.tanh(Math.sin(TAU * p) * 2 * Math.exp(-t / 0.7)) * 0.75; l[i] = r[i] = y; }
  for (const x of [l, r]) { const f = new SVF(); for (let i = 0; i < n; i++) { const t = i / rate; if (!(i & 31)) f.set(350 + 5200 * Math.exp(-t / 0.22), 0.6, rate); x[i] = (x[i] + f.run(rnd() * 2 - 1) * (0.7 * Math.exp(-t / 0.06) + 0.22 * Math.exp(-t / 0.75))) * vel; } fadeOut(x, 4000); }
  return [l, r];
}
/** Dust on a record: few loud cracks, many soft ones, and a breath of hiss. */
function vinyl(_o, { gate, rate, rnd }) {
  const n = Math.ceil(gate * rate), l = new Float32Array(n), r = new Float32Array(n);
  for (const [x, own] of [[l, 1], [r, 1]]) { const f = new SVF().set(1300, 0.6, rate), lo = new SVF().set(90, 0.8, rate); for (let i = 0; i < n; i++) { const nz = rnd() * 2 - 1; f.run(nz); x[i] = (f.bp * 0.05 + lo.run(nz) * 0.18) * own; } }
  for (let k = 0, m = Math.round(gate * 26); k < m; k++) { const i = Math.floor(rnd() * (n - 300)), a = 0.06 + 0.75 * rnd() ** 7, pan = rnd(), len = 12 + Math.floor(rnd() * 60), f = 0.12 + rnd() * 0.5; for (let j = 0; j < len; j++) { const y = a * Math.sin(j * f * 3) * Math.exp(-j / len * 4); l[i + j] += y * pan; r[i + j] += y * (1 - pan); } }
  return [fadeOut(l, 2000), fadeOut(r, 2000)];
}
function rain(_o, { gate, rate, rnd }) {
  const n = Math.ceil(gate * rate), l = new Float32Array(n), r = new Float32Array(n), ph = rnd() * 6;
  for (const x of [l, r]) { const f = new SVF().set(2600, 0.5, rate), g = new SVF().set(500, 0.6, rate); for (let i = 0; i < n; i++) { const t = i / rate, nz = rnd() * 2 - 1; f.run(nz); x[i] = (f.bp * (0.28 + 0.07 * Math.sin(t * 0.7 + ph)) + g.run(nz) * 0.2) * Math.min(1, t / 1.5, (gate - t) / 1.5); } }
  for (let k = 0, m = Math.round(gate * 60); k < m; k++) { const i = Math.floor(rnd() * (n - 900)), a = 0.03 + 0.22 * rnd() ** 4, f = 1400 + rnd() * 5000, pan = rnd(), len = 120 + rnd() * 600; for (let j = 0; j < len; j++) { const y = a * Math.sin(TAU * f * (1 + j * 0.0002) * j / rate) * Math.exp(-j / len * 5); l[i + j] += y * pan; r[i + j] += y * (1 - pan); } }
  return [l, r];
}

module.exports = { VOICES: { synth, sub808, reese, fm, piano, epiano, organ, string, modes, bowed, choir, brass, flute, riser, downlifter, impact, vinyl, rain }, SVF, ring, envelope, fadeOut, oscillator, at, db, TAU };
