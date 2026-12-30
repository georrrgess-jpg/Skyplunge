'use strict';
// The drums, made from sums as well: skins that drop in pitch, wires, metal and hands. Each kit is a table of numbers, and no two
// hits are quite the same, as `rnd` differs from hit to hit (./engine.js keeps a few of each and takes turns).
const { SVF, ring, fadeOut, TAU } = require('./voices');

const noise = (rnd) => rnd() * 2 - 1;
const fall = (seconds, rate) => Math.exp(-1 / (seconds * rate));

/** A skin that begins high and drops to its note. f: where it ends, top: how many times higher it begins, dive: how fast. */
function kick({ f = 50, top = 5, dive = 0.03, decay = 0.35, click = 0.4, beater = 3200, drive = 1.2, wood = 0, air = 0, lp = 12000 }, { vel, rate, rnd }) {
  const n = Math.ceil((decay * 2.1 + 0.06) * rate), x = new Float32Array(n), k1 = fall(dive, rate), k2 = fall(0.0042, rate), kd = fall(decay * 0.42, rate), hold = decay * 0.12 * rate, kc = fall(0.0035, rate), hp = new SVF().set(beater, 0.9, rate), out = new SVF().set(lp, 0.65, rate);
  let p = 0, d1 = 1, d2 = 1, e = 1, c = click * (0.4 + 0.8 * vel);
  for (let i = 0; i < n; i++) {
    let y = 0;
    for (let s = 0; s < 2; s++) { p += (Math.PI * f * (1 + (top - 1) * 0.55 * d1 + top * 1.7 * d2 * vel)) / rate; const w = Math.sin(p) * e; y += Math.tanh(w * (1 + drive * 1.5)) * 0.5; }
    d1 *= k1; d2 *= k2; if (i > hold) e *= kd;
    hp.run(noise(rnd)); y += hp.bp * c; c *= kc;
    x[i] = y;
  }
  if (wood) ring(x, [[f * 2.3, 0.2 * wood, 0.09, 0], [f * 3.7, 0.16 * wood, 0.06, 1], [610, 0.05 * wood, 0.035, 2], [2350, 0.12 * wood, 0.012, 0]], rate);
  if (air) { const b = new SVF().set(480, 0.7, rate); let ea = air * 0.25; const ka = fall(0.05, rate); for (let i = 0; i < n; i++) { b.run(noise(rnd)); x[i] += b.bp * ea; ea *= ka; } }
  for (let i = 0; i < n; i++) x[i] = out.run(x[i]) * (0.3 + 0.7 * vel) * Math.min(1, i / 12);
  return [fadeOut(x, 600), x];
}

/** Two ways the skin swings, the wires beneath it, and the crack of the stick. */
function snare({ f = 185, decay = 0.13, tone = 0.6, wires = 0.7, ring: long = 0.17, bright = 5200, low = 900, crack = 0.6, drive = 0.8, rattle = 0, gated = 0, body = 1.63 }, { vel, rate, rnd }) {
  const n = Math.ceil((Math.max(decay, long, gated) * 2.6 + 0.05) * rate), l = new Float32Array(n), r = new Float32Array(n), x = new Float32Array(n);
  let p1 = rnd(), p2 = rnd(), d = 1, e = 1; const kd = fall(0.012, rate), ke = fall(decay * 0.45, rate);
  for (let i = 0; i < n; i++) { const w = f * (1 + 0.75 * d); p1 += w / rate; p2 += (w * body) / rate; x[i] = (Math.sin(TAU * p1) * 0.75 + Math.sin(TAU * p2) * 0.5 * e) * e * tone; d *= kd; e *= ke; }
  ring(x, [[f * 2.42, 0.1 * tone, decay * 1.1, 0], [f * 3.31, 0.07 * tone, decay * 0.8, 1]], rate);
  for (const [out, side] of [[l, 0], [r, 1]]) {
    const band = new SVF().set(bright * (0.75 + 0.35 * vel), 0.55, rate), hp = new SVF().set(low, 0.6, rate), snap = new SVF().set(3300, 0.8, rate);
    let w = 1, c = 1; const kw = fall(long * 0.42, rate), kc = fall(0.0028, rate);
    for (let i = 0; i < n; i++) {
      const nz = noise(rnd); band.run(nz); hp.run(band.bp * 1.5 + band.a * 0);
      const buzz = rattle ? 1 - rattle * 0.5 * (1 + Math.sin(TAU * f * 0.5 * i / rate)) : 1;
      let g = w; if (gated) g = i < gated * rate ? 0.55 + 0.45 * w : 0.55 * Math.exp(-(i / rate - gated) / 0.012);
      snap.run(noise(rnd));
      const y = x[i] + hp.hp * g * wires * buzz * 1.25 + snap.bp * c * crack * (0.4 + vel);
      out[i] = (Math.tanh(y * (1 + drive)) / (1 + drive * 0.45)) * (0.25 + 0.75 * vel);
      w *= kw; c *= kc;
    }
    void side; fadeOut(out, 400);
  }
  return [l, r];
}

/** Several hands, a few thousandths apart, and the room they stand in. */
function clap({ f = 1150, q = 1.1, hands = 4, apart = 0.0105, decay = 0.12, room = 0.35, bright = 0.4 }, { vel, rate, rnd }) {
  const n = Math.ceil((decay * 3 + 0.12) * rate), l = new Float32Array(n), r = new Float32Array(n), starts = Array.from({ length: hands }, (_, k) => Math.floor((k * apart + (k ? (rnd() - 0.5) * 0.004 : 0)) * rate)), last = starts[hands - 1];
  for (const x of [l, r]) {
    const b = new SVF().set(f, q, rate), h = new SVF().set(f * 3.1, 0.8, rate), hp = new SVF().set(520, 0.7, rate);
    for (let i = 0; i < n; i++) {
      let e = 0; for (const s of starts) if (i >= s) e = Math.max(e, s === last ? Math.exp(-(i - s) / rate / (decay * 0.42)) : Math.exp(-(i - s) / rate / 0.0042) * 0.85);
      const tail = i > last ? Math.exp(-(i - last) / rate / (decay * 1.1)) * room * 0.5 : 0, nz = noise(rnd); b.run(nz); h.run(nz); hp.run(b.bp * 1.4 + h.bp * bright);
      x[i] = Math.tanh(hp.hp * (e + tail) * 1.7) * (0.3 + 0.7 * vel);
    }
    fadeOut(x, 400);
  }
  return [l, r];
}

const METAL = [205.3, 304.4, 369.6, 522.7, 635.2, 800.6]; // the six squares of the classic boxes
/** Six squares that fit no chord, and noise, above a steep edge. `real` adds the many small modes of hammered brass. */
function hat({ decay = 0.045, edge = 7200, metal = 0.55, dust = 0.5, pitch = 1, real = 0, soft = 0, tail = 0 }, { vel, rate, rnd }) {
  const n = Math.ceil((decay * 3.4 + 0.02) * rate), l = new Float32Array(n), r = new Float32Array(n), phases = METAL.map(() => rnd()), k = fall(decay * 0.5, rate), ks = fall(0.0032, rate), wob = 1 + (rnd() - 0.5) * 0.05, inc = METAL.map((f) => (f * pitch * wob * 6.1) / rate);
  let e = 1, s = 1;
  const m = new Float32Array(n);
  for (let i = 0; i < n; i++) { let y = 0; for (let j = 0; j < 6; j++) { let p = phases[j] + inc[j]; if (p >= 1) p -= Math.floor(p); phases[j] = p; y += Math.sin(TAU * p + 1.9 * Math.sin(TAU * phases[(j + 1) % 6] * 1.0)); } m[i] = (y / 4) * metal; }
  if (real) ring(m, Array.from({ length: 26 }, () => { const f = 3200 * 3.9 ** rnd(); return [f, (0.14 * real * noise(rnd)), decay * (3.4 - f / 6500), rnd() * 6]; }), rate);
  for (const x of [l, r]) {
    e = 1; s = 1;
    const hp = new SVF().set(edge * (1.12 - 0.17 * vel), 0.75, rate), hp2 = new SVF().set(edge * 0.8, 0.7, rate), top = new SVF().set(soft ? 9000 : 15500, 0.6, rate);
    for (let i = 0; i < n; i++) { hp.run(m[i] + noise(rnd) * dust); hp2.run(hp.hp); x[i] = top.run(hp2.hp) * (e * (1 - tail) + tail * Math.max(0, 1 - i / n) + s * 0.8) * (0.22 + 0.78 * vel) * Math.min(1, i / (soft ? 90 : 10)); e *= k; s *= ks; }
    fadeOut(x, 300);
  }
  return [l, r];
}

/** Hundreds of modes that no ear can count, the high ones first to go. */
function cymbal({ decay = 1.6, low = 420, bell = 0, wash = 0.6, edge = 380 }, { vel, rate, rnd }) {
  const n = Math.ceil(decay * 1.7 * rate), l = new Float32Array(n), r = new Float32Array(n), set = (x) => ring(x, Array.from({ length: 64 }, (_, i) => { const f = low * 30 ** ((i + rnd()) / 64); return [f, 0.05 * noise(rnd) * (f > 6000 ? 1.3 : 0.9), decay * (1.5 - 1.05 * Math.min(1, f / 13000)), rnd() * 6]; }), rate);
  set(l); set(r);
  if (bell) for (const x of [l, r]) ring(x, [[985, 0.12 * bell, decay * 0.8, 0], [1562, 0.1 * bell, decay * 0.7, 1], [2730, 0.09 * bell, decay * 0.5, 2], [4120, 0.07 * bell, decay * 0.4, 0]], rate);
  for (const x of [l, r]) {
    const hp = new SVF().set(edge, 0.6, rate), h2 = new SVF().set(3800, 0.6, rate), top = new SVF().set(14500, 0.6, rate);
    for (let i = 0; i < n; i++) { const t = i / rate; h2.run(noise(rnd)); const bloom = 1 - 0.45 * Math.exp(-t / 0.03); hp.run(x[i] * bloom + h2.hp * wash * (0.32 * Math.exp(-t / (decay * 0.2)) + 0.3 * Math.exp(-t / 0.012) + 0.05 * Math.exp(-t / (decay * 0.5)))); x[i] = top.run(hp.hp) * (0.25 + 0.75 * vel) * Math.min(1, i / 20); }
    fadeOut(x, 3000);
  }
  return [l, r];
}

/** A drum with a tune: toms, congas, a taiko. */
function skin({ f = 110, decay = 0.32, bend = 0.45, slap = 0.3, modes = [[1, 1], [1.59, 0.42], [2.14, 0.24], [2.65, 0.13]], tone = 2200, drive = 0.4 }, { vel, rate, rnd }) {
  const n = Math.ceil((decay * 2.4 + 0.03) * rate), x = new Float32Array(n), sl = new SVF().set(tone, 0.8, rate), ks = fall(0.007, rate), kb = fall(0.02 + decay * 0.05, rate);
  const ph = modes.map(() => rnd()), es = modes.map(() => 1), kk = modes.map((_, j) => fall((decay * 0.42) / (1 + j * 0.85), rate)); let b = 1, s = slap * (0.4 + vel);
  for (let i = 0; i < n; i++) { let y = 0; const w = (f * (1 + bend * b * vel)) / rate; for (let j = 0; j < modes.length; j++) { ph[j] += w * modes[j][0]; y += Math.sin(TAU * ph[j]) * modes[j][1] * es[j] * (j ? 0.4 + 0.7 * vel : 1); es[j] *= kk[j]; } b *= kb; sl.run(noise(rnd)); y = y * 0.62 + sl.bp * s; s *= ks; x[i] = (Math.tanh(y * (1 + drive)) / (1 + drive * 0.5)) * (0.25 + 0.75 * vel) * Math.min(1, i / 14); }
  return [fadeOut(x, 500), x];
}

function shaker({ f = 6800, attack = 0.016, decay = 0.04, q = 0.8 }, { vel, rate, rnd }) {
  const n = Math.ceil((attack + decay * 3) * rate), l = new Float32Array(n), r = new Float32Array(n), a = attack * (1.3 - 0.6 * vel);
  for (const x of [l, r]) { const b = new SVF().set(f * (0.92 + rnd() * 0.16), q, rate), hp = new SVF().set(3600, 0.7, rate); for (let i = 0; i < n; i++) { const t = i / rate, e = t < a ? (t / a) ** 2 : Math.exp(-(t - a) / (decay * 0.5)); b.run(noise(rnd) * (rnd() < 0.55 ? 1.35 : 0.35)); hp.run(b.bp); x[i] = hp.hp * e * (0.25 + 0.75 * vel); } fadeOut(x, 100); }
  return [l, r];
}
function tamb({ decay = 0.13 }, { vel, rate, rnd }) {
  const n = Math.ceil(decay * 2.8 * rate), l = new Float32Array(n), r = new Float32Array(n);
  for (const x of [l, r]) { for (let k = 0; k < 4; k++) ring(x, Array.from({ length: 9 }, () => [4300 + rnd() * 8800, 0.1 * noise(rnd), decay * (0.5 + rnd()), rnd() * 6]), rate, Math.floor(k * 0.007 * rate + rnd() * 90)); for (let i = 0; i < n; i++) x[i] = (x[i] + noise(rnd) * 0.1 * Math.exp(-i / rate / 0.02)) * (0.25 + 0.75 * vel); fadeOut(x, 200); }
  return [l, r];
}
/** Wood, bells and rims: a few modes and a tick. */
function struck({ set, tick = 0.25, at = 4200, len = 0.25, bend = 0 }, { vel, rate, rnd }) {
  const n = Math.ceil(len * rate), x = new Float32Array(n), t = new SVF().set(at, 0.9, rate), k = fall(0.0018, rate), tune = 1 + (rnd() - 0.5) * 0.008 + bend; let c = tick;
  ring(x, set.map(([f, a, d]) => [f * tune, a, d, 0]), rate);
  for (let i = 0; i < n; i++) { t.run(noise(rnd)); x[i] = Math.tanh((x[i] + t.bp * c) * 1.2) * (0.25 + 0.75 * vel) * Math.min(1, i / 5); c *= k; }
  return [fadeOut(x, 200), x];
}
/** A finger snap: a dry click with a hollow hand around it. */
const snap = (_, o) => clap({ f: 2100, q: 2.4, hands: 2, apart: 0.014, decay: 0.055, room: 0.6, bright: 0.25 }, o);

const RIM = { set: [[1720, 0.5, 0.045], [2460, 0.32, 0.03], [480, 0.38, 0.05], [890, 0.22, 0.04]], tick: 0.5, len: 0.14 }, CLAVE = { set: [[2480, 0.75, 0.075], [4960, 0.1, 0.03]], tick: 0.12, len: 0.16 }, COWBELL = { set: [[562, 0.42, 0.2], [845, 0.4, 0.16], [1690, 0.2, 0.09], [2530, 0.15, 0.06], [3380, 0.08, 0.05]], tick: 0.3, len: 0.32 };
const CONGA = { f: 228, decay: 0.2, bend: 0.1, slap: 0.42, tone: 1900, modes: [[1, 1], [1.53, 0.3], [2.04, 0.22], [2.9, 0.12]] };
const TOMS = (f, decay, more) => ({ tomlow: [skin, { f, decay, ...more }], tommid: [skin, { f: f * 1.42, decay: decay * 0.88, ...more }], tomhigh: [skin, { f: f * 1.92, decay: decay * 0.76, ...more }] });
const REST = { snare: [snare, {}], clap: [clap, {}], snap: [snap, {}], rim: [struck, RIM], clave: [struck, CLAVE], cowbell: [struck, COWBELL], shaker: [shaker, {}], tamb: [tamb, {}], conga: [skin, CONGA], congalow: [skin, { ...CONGA, f: 168, decay: 0.28 }], perc: [struck, { set: [[1180, 0.5, 0.06], [1770, 0.25, 0.04], [620, 0.3, 0.06]], tick: 0.3, len: 0.16 }],
  hat: [hat, {}], openhat: [hat, { decay: 0.3, tail: 0.08 }], ride: [cymbal, { decay: 1.5, low: 700, bell: 1, wash: 0.35, edge: 700 }], crash: [cymbal, {}], ...TOMS(92, 0.36) };

const KITS = {
  trap: { ...REST, kick: [kick, { f: 47, top: 6, dive: 0.02, decay: 0.3, click: 0.75, drive: 1.9 }], snare: [snare, { f: 205, decay: 0.1, wires: 0.95, ring: 0.17, bright: 6400, crack: 0.9, drive: 1.3 }], clap: [clap, { f: 1300, hands: 4, decay: 0.15, room: 0.5, bright: 0.65 }], hat: [hat, { decay: 0.034, edge: 8200, metal: 0.4, dust: 0.6 }], openhat: [hat, { decay: 0.26, edge: 7600, metal: 0.4, dust: 0.6, tail: 0.1 }], perc: [struck, { set: [[1480, 0.5, 0.05], [2190, 0.25, 0.04]], tick: 0.35, len: 0.13 }] },
  dusty: { ...REST, kick: [kick, { f: 58, top: 3.4, dive: 0.024, decay: 0.24, click: 0.42, beater: 1700, drive: 1.5, wood: 0.9, air: 0.7, lp: 5200 }], snare: [snare, { f: 196, decay: 0.12, tone: 0.75, wires: 0.75, ring: 0.15, bright: 3900, low: 600, crack: 0.7, drive: 1.1, rattle: 0.25 }], hat: [hat, { decay: 0.042, edge: 5600, metal: 0.3, dust: 0.55, real: 0.7, soft: 1 }], openhat: [hat, { decay: 0.22, edge: 5200, metal: 0.3, dust: 0.5, real: 0.8, soft: 1 }] },
  909: { ...REST, kick: [kick, { f: 49, top: 5.2, dive: 0.028, decay: 0.42, click: 0.6, beater: 3600, drive: 1.7 }], snare: [snare, { f: 176, decay: 0.12, wires: 0.8, ring: 0.18, bright: 5600, crack: 0.5 }], clap: [clap, { f: 1080, decay: 0.16, room: 0.55 }], hat: [hat, { decay: 0.045, edge: 7600, metal: 0.6, dust: 0.45 }], openhat: [hat, { decay: 0.27, edge: 7000, metal: 0.65, dust: 0.42, tail: 0.12 }], ...TOMS(98, 0.34, { bend: 0.7 }) },
  break: { ...REST, kick: [kick, { f: 54, top: 5, dive: 0.018, decay: 0.21, click: 0.85, beater: 2900, drive: 2, wood: 0.7 }], snare: [snare, { f: 212, decay: 0.12, tone: 0.8, wires: 0.95, ring: 0.17, bright: 5600, low: 700, crack: 1, drive: 1.6, rattle: 0.15 }], hat: [hat, { decay: 0.038, edge: 6800, metal: 0.35, dust: 0.5, real: 0.6 }] },
  '80s': { ...REST, kick: [kick, { f: 52, top: 4.4, dive: 0.026, decay: 0.3, click: 0.6, beater: 2600, drive: 1.3, wood: 0.4 }], snare: [snare, { f: 178, decay: 0.16, tone: 0.65, wires: 0.95, bright: 4600, low: 650, crack: 0.6, drive: 1.1, gated: 0.2 }], ...TOMS(86, 0.42, { bend: 0.9, slap: 0.35 }) },
  pop: { ...REST, kick: [kick, { f: 53, top: 4.6, dive: 0.024, decay: 0.27, click: 0.65, beater: 3400, drive: 1.4, wood: 0.5 }], snare: [snare, { f: 190, decay: 0.14, wires: 0.85, ring: 0.19, bright: 5400, crack: 0.75, drive: 1 }], hat: [hat, { decay: 0.045, edge: 6900, metal: 0.4, dust: 0.45, real: 0.5 }] },
  rock: { ...REST, kick: [kick, { f: 57, top: 3.6, dive: 0.018, decay: 0.24, click: 0.9, beater: 3900, drive: 1.3, wood: 1, air: 0.5 }], snare: [snare, { f: 182, decay: 0.19, tone: 0.95, wires: 0.8, ring: 0.21, bright: 4700, low: 480, crack: 0.9, drive: 1.1, rattle: 0.2, body: 1.55 }], hat: [hat, { decay: 0.075, edge: 5400, metal: 0.25, dust: 0.45, real: 1 }], openhat: [hat, { decay: 0.42, edge: 4900, metal: 0.25, dust: 0.5, real: 1.1, tail: 0.15 }], crash: [cymbal, { decay: 1.9, wash: 0.75 }], ...TOMS(84, 0.42, { slap: 0.45 }) },
  latin: { ...REST, kick: [kick, { f: 50, top: 4.6, dive: 0.024, decay: 0.33, click: 0.5, drive: 1.5 }], snare: [snare, { f: 224, decay: 0.09, wires: 0.75, ring: 0.12, bright: 5600, crack: 0.8, drive: 1 }] },
  cinematic: { ...REST, kick: [skin, { f: 46, decay: 1.1, bend: 0.5, slap: 0.35, tone: 900, drive: 0.9 }], ...TOMS(62, 0.95, { slap: 0.55, tone: 1300, drive: 0.8, bend: 0.35 }), crash: [cymbal, { decay: 3, low: 300, wash: 0.7 }] },
  jazz: { ...REST, kick: [kick, { f: 62, top: 2.4, dive: 0.02, decay: 0.26, click: 0.25, beater: 1300, drive: 0.5, wood: 0.7, air: 0.5, lp: 3800 }], snare: [snare, { f: 205, decay: 0.12, tone: 0.45, wires: 0.7, ring: 0.2, bright: 4200, low: 900, crack: 0.3, drive: 0.4, rattle: 0.2 }], hat: [hat, { decay: 0.055, edge: 5000, metal: 0.2, dust: 0.45, real: 0.9, soft: 1 }], ride: [cymbal, { decay: 2, low: 520, bell: 0.7, wash: 0.42, edge: 480 }] },
};
const hit = (kit, voice, o) => { const [make, numbers] = (KITS[kit] || KITS.pop)[voice] || REST.perc; return make(o.decay && o.decay !== 1 && numbers ? { ...numbers, decay: (numbers.decay || { hat: 0.045, clap: 0.12, snare: 0.13, cymbal: 1.6, tamb: 0.13, shaker: 0.04 }[make.name] || 0.3) * o.decay } : numbers, o); };

module.exports = { KITS, hit };
