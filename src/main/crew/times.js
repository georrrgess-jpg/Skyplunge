'use strict';
// What can honestly be said about how long a job will take and what it will cost: a range, from the jobs like it that were done
// on this PC, so wide that nine of ten end within it; "I can't tell yet" for something new; and while it goes on, the time that
// is left, worked out anew after every step. All of it is counted here, and no model is asked.
const { ENOUGH } = require('./pace');

// The logarithms of times are spread like a bell. With few of them behind it a range has to be wider, see Student's t.
const T90 = [0, 6.31, 2.92, 2.35, 2.13, 2.02, 1.94, 1.89, 1.86, 1.83, 1.81, 1.8, 1.78, 1.77, 1.76, 1.75, 1.75, 1.74, 1.73, 1.73, 1.72];
const t90 = (df) => T90[Math.min(Math.max(1, Math.round(df)), T90.length - 1)] ;
const USUAL_SPREAD = 0.35, WEIGHT = 2; // what is assumed of the spread before there is anything to go by, and how much that counts
const CLOSE = 1.25; // so far around it "about" is still true

const HOLD = 2; // so many jobs it takes until the effect of a program or a size counts half
const BIG = { s: -0.6, m: 0.1, l: 0.9, '': 0 }; // how much shorter or longer small and large ones are taken to be until it has been seen (as logarithms)
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;

/**
 * What a job like this one takes. Few jobs are the same in everything, so all of its kind are looked at together: how long the
 * kind takes, how much more or less a large one or one in Excel, each counted only as far as it has been seen. What the ones
 * before were off by with this says how wide the range has to be; one bad day among many does not blow it up.
 * @param all [{ y: a logarithm, program, size, other: of another kind }]  @returns { from, to, mid, m, s, n } or null
 */
function range(all, { program = '', size = '' } = {}) {
  const own = all.filter((x) => !x.other), n = own.length;
  if (!n) return null;
  const a = new Map(), kinds = [...new Set(all.map((x) => x.kind))], big = { ...BIG }, bigOwn = {}, prog = Object.create(null);
  // A size seen in several kinds is better evidence than a lone example of this kind.
  const pool = Math.min(8, HOLD + kinds.length - 1);
  for (const k of kinds) a.set(k, mean(all.filter((x) => x.kind === k).map((x) => x.y)));
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0), sizes = Object.keys(BIG), programs = [...new Set(own.map((x) => x.program))];
  const eb = (x) => (x.other ? big[x.size] : bigOwn[x.size] ?? big[x.size]), ep = (x) => (x.other ? 0 : prog[x.program] || 0);
  for (let round = 0; round < 6; round++) {
    for (const k of kinds) { const l = all.filter((x) => x.kind === k); a.set(k, mean(l.map((x) => x.y - eb(x) - ep(x)))); }
    for (const z of sizes) {
      const l = all.filter((x) => x.size === z), o = own.filter((x) => x.size === z);
      big[z] = (sum(l, (x) => x.y - a.get(x.kind) - ep(x)) + HOLD * BIG[z]) / (l.length + HOLD);
      bigOwn[z] = (sum(o, (x) => x.y - a.get(x.kind) - ep(x)) + pool * big[z]) / (o.length + pool);
    }
    for (const p of programs) { const l = own.filter((x) => x.program === p); prog[p] = sum(l, (x) => x.y - a.get(x.kind) - eb(x)) / (l.length + HOLD); }
  }
  const like = (z, p) => 1 / n + 0.5 / (own.filter((x) => x.size === z).length + pool) + (programs.length > 1 ? 0.5 / (own.filter((x) => x.program === p).length + HOLD) : 0);
  const residual = (x) => x.y - a.get(x.kind) - eb(x) - ep(x);
  const off = own.map((x) => Math.abs(residual(x)) / Math.sqrt(Math.max(0.25, 1 - like(x.size, x.program)))).sort((u, v) => u - v);
  // Two of three lie within one spread of a bell; what is far beyond the others counts as far as three spreads.
  const core = Math.max(0.05, off[Math.ceil(n * 0.68) - 1]), v = (sum(off, (o) => Math.min(o, 3 * core) ** 2) + WEIGHT * USUAL_SPREAD ** 2) / (n + WEIGHT);
  // A slow stretch can affect the whole PC. Compare recent jobs to their own
  // baselines so a run of large jobs doesn't by itself move the prediction.
  const recent = all.filter((x) => x.recent);
  const shift = sum(recent, (x) => Math.max(-0.8, Math.min(0.8, residual(x)))) / (recent.length + 5);
  const s = Math.sqrt(v * (1 + like(size, program))), half = t90(n - 1 + WEIGHT) * s;
  const m = a.get(own[0].kind) + (bigOwn[size] ?? 0) + (prog[program] || 0) + Math.max(-core, Math.min(core, shift));
  return { from: Math.exp(m - half), to: Math.exp(m + half), mid: Math.exp(m), m, s, n };
}

/** @param pace of ./pace.js  @returns { n, ms: { from, to, mid }, cents: { from, to, mid } or 0 or null } or null when nobody can tell */
function estimate(pace, about) {
  // How long a beat takes says nothing about a model in Blender: of what is made, only the same tool counts.
  const all = pace.all().filter((x) => about.kind !== 'made' || x.kind !== 'made' || x.program === about.program), own = all.filter((x) => x.kind === about.kind);
  if (own.length < ENOUGH) return null;
  const logs = (list, field) => list.map((x) => ({ y: Math.log(x[field]), kind: x.kind, program: x.program, size: x.size, other: x.kind !== about.kind, recent: field === 's' && x.recent }));
  const r = range(logs(all, 's'), about), paid = own.filter((x) => x.cents !== null), dear = paid.filter((x) => x.cents > 0);
  const c = dear.length >= ENOUGH ? range(logs(dear, 'cents'), about) : null;
  return {
    n: own.length, ms: { from: r.from * 1000, to: r.to * 1000, mid: r.mid * 1000, m: r.m + Math.log(1000), s: r.s },
    cents: c ? { from: c.from, to: c.to, mid: c.mid } : paid.length >= ENOUGH && !dear.length ? 0 : null,
  };
}

// --- in words --------------------------------------------------------------------------------------------------------------
const down = (x, by) => Math.floor(x / by) * by, up = (x, by) => Math.ceil(x / by) * by;
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Round outwards, using a finer unit where a whole minute would swamp an endpoint. */
function spoken({ from, to, mid }) {
  const lo = from / 1000, hi = to / 1000, center = mid / 1000;
  if (hi <= 10 && (lo < 1 || hi > 3 * lo)) return { text: 'a few seconds', from: 0, to: 10000 };
  const unit = center < 10 ? 1 : center < 55 ? 5 : 60;
  const near = Math.round(center / unit) * unit;
  // Rounding the middle can itself move "about a minute" outside the prediction.
  if (near && lo >= near / CLOSE && hi <= near * CLOSE) {
    const what = near < 60 ? many(near, 'second') : near === 60 ? 'a minute' : many(near / 60, 'minute');
    return { text: 'about ' + what, from: near * 1000 / CLOSE, to: near * 1000 * CLOSE };
  }
  const a = down(lo, lo < 10 ? 1 : lo < 20 ? 2 : lo < 40 ? 5 : lo < 120 ? 10 : 30);
  const b = up(hi, hi <= 15 ? 1 : hi <= 30 ? 5 : hi <= 120 ? 10 : hi <= 180 ? 30 : 60);
  const duration = (s) => s < 120 ? many(s, 'second') : s % 60 ? Math.floor(s / 60) + ' and a half minutes' : many(s / 60, 'minute');
  const start = b < 120 ? a : a >= 120 && a % 60 === 0 && b % 60 === 0 ? a / 60 : duration(a);
  const text = a === 0 ? 'up to ' + duration(b) : start + ' to ' + duration(b);
  return { text, from: a * 1000, to: b * 1000 };
}
function price(c) {
  if (c === null || c === undefined) return '';
  if (c === 0 || c.to < 0.05) return 'no cost';
  if (c.to <= 1) return 'under a cent';
  const a = Math.floor(c.from), b = Math.ceil(c.to);
  if (c.from >= c.mid / CLOSE && c.to <= c.mid * CLOSE && c.mid >= 1) return `about ${many(Math.round(c.mid), 'cent')}`;
  return a < 1 ? `up to ${many(b, 'cent')}` : a === b ? `about ${many(a, 'cent')}` : `${a} to ${many(b, 'cent')}`;
}
/** "about 6 minutes, 4 cents" */
const both = (e) => [spoken(e.ms).text, price(e.cents)].filter((x) => x && x !== 'no cost').join(', ');

// --- while it goes on --------------------------------------------------------------------------------------------------------
/** How much of a bell lies below z, and the other way round (both to about three digits, which is more than a minute needs). */
const below = (z) => { const k = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp((-z * z) / 2), p = d * k * (0.3193815 + k * (-0.3565638 + k * (1.781478 + k * (-1.821256 + k * 1.330274)))); return z > 0 ? 1 - p : p; };
function at(p) {
  let a = -6, b = 6;
  for (let i = 0; i < 40; i++) below((a + b) / 2) < p ? (a = (a + b) / 2) : (b = (a + b) / 2);
  return (a + b) / 2;
}
const LATE = 1.5; // as he said it: half as long again
const WORTH_MS = 15e3; // what is left has to be at least this much, or telling takes longer than waiting
const JUMP = 1.2, JUMP_MS = 8000; // less than that is not worth a word

/** One job that somebody has asked about. Time left never goes up without a word on why, and the ring never goes back. */
class Ahead {
  /** @param said what he answered: { from, to, mid } in ms, or null when he couldn't tell  @param known what it rests on, see estimate() */
  constructor({ said = null, known = null } = {}) {
    Object.assign(this, { said, known, left: null, at: 0, far: 0, why: '', told: false, steps: null, stepAt: 0, longest: 0, of: 0 });
  }

  /** @param now { worked } ms at it, { n, of } steps that are done, { raw } what is left where it was worked out elsewhere  @returns { left, far, why, late } */
  look({ worked, n = 0, of = 0, raw = undefined }) {
    const grew = this.of && of > this.of;
    this.of = of;
    if (of && this.steps !== n) {
      if (this.steps !== null && n > this.steps) this.longest = (worked - this.stepAt) / (n - this.steps);
      if (this.steps === null || n > this.steps) Object.assign(this, { steps: n, stepAt: worked });
    }
    if (raw === undefined) raw = this.guess(worked, n, of);
    this.why = '';
    if (raw === null) return { left: null, far: of ? (this.far = Math.max(this.far, n / of)) : null, why: '', late: false };
    const hoped = this.left === null ? null : Math.max(0, this.left - (worked - this.at));
    let left = raw;
    if (hoped !== null && raw > hoped) {
      if (raw > hoped * JUMP && raw - hoped > JUMP_MS) {
        const each = this.stepAt / Math.max(1, this.steps || 0);
        this.why = grew ? 'There is more to do than it looked' : (of && this.longest > each * 1.3 ? 'The last step took longer' : of ? 'The steps take longer than I thought' : 'It takes longer than the ones before');
      } else left = Math.max(hoped, Math.min(raw, 1000)); // it was said, and it holds
    }
    Object.assign(this, { left, at: worked });
    this.far = Math.max(this.far, Math.min(0.97, worked / Math.max(1, worked + left), of ? Math.max(n / of, (n + 0.9) / of) : 1));
    const whole = worked + left, late = !!this.said && !this.told && whole >= LATE * this.said.mid && whole > this.said.to && left >= WORTH_MS;
    return { left, far: this.far, why: this.why, late };
  }

  /** How far the time that is left may be off: { from, to, mid } in ms, or null. The fewer steps are ahead and the more are behind, the closer. */
  span(worked, n, of) {
    const mid = this.guess(worked, n, of), k = this.known?.ms;
    if (mid === null) return null;
    if (of && n >= 1) {
      const off = 1.65 * Math.sqrt(0.3 / Math.max(1, of - n) + 0.35 / n);
      return { from: mid / Math.exp(off), to: mid * Math.exp(off), mid };
    }
    const p = below((Math.log(Math.max(1, worked)) - k.m) / k.s), to = (q) => Math.max(500, Math.exp(k.m + k.s * at(p + (1 - p) * q)) - worked);
    return worked < 1000 ? { from: k.from, to: k.to, mid } : { from: to(0.05), to: to(0.95), mid };
  }

  /** ms that are left, going by jobs like it, by its own steps, or by both; null when neither says anything */
  guess(worked, n, of) {
    const k = this.known?.ms;
    if (of && n >= of) return 1000;
    if (of && n >= 1 && this.stepAt > 0) { // those that were done before he began to count tell nothing
      // Its own steps tell more about it with every one that is done.
      const own = (this.stepAt / n) * of, w = n / (n + 1), whole = k ? Math.exp(w * Math.log(own) + (1 - w) * Math.log(Math.max(k.mid, worked))) : own;
      const each = whole / of, begun = worked - this.stepAt;
      return Math.max(each * 0.25, each - begun) + (of - n - 1) * each;
    }
    if (!k) return null;
    // Of all the jobs like it that took at least as long as this one by now, half were over by then.
    const p = below((Math.log(Math.max(1, worked)) - k.m) / k.s);
    if (p > 0.995) return null; // none of them ever took so long, so nobody knows
    return Math.max(1000, Math.exp(k.m + k.s * at(p + (1 - p) / 2)) - worked);
  }
}

/** The minutes on the ring: "6 min", "40 s". Rounded up, and in steps, so that it does not run like a stopwatch. */
const short = (ms) => (ms === null ? '' : ms < 10e3 ? 'soon' : ms < 55e3 ? `${up(ms / 1000, 10)} s` : `${Math.max(1, Math.ceil(ms / 60e3 - 0.1))} min`);

module.exports = { range, estimate, spoken, price, both, short, Ahead, LATE };
