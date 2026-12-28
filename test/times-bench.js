'use strict';
// How honest the times are: jobs one after the other, of which each is guessed from the ones before it, and then compared with
// how long it really took. Run it with: node test/times-bench.js
// Two kinds of data. "played": jobs of seven kinds and three sizes with the spread, the drift and the odd bad day of real ones;
// the spread that the range assumes was chosen on the seeds called tuned, and what counts is the held-out ones. "real": work that
// is really done here and timed (packing, sorting, reading, small programs), in milliseconds and scaled up a thousand times.
const { Pace, KINDS } = require('../src/main/crew/pace');
const { estimate, spoken, Ahead, LATE } = require('../src/main/crew/times');

function random(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  r.of = (list) => list[Math.floor(r() * list.length)];
  return r;
}
const SIZES = { '': 1.3, s: 0.6, m: 1.5, l: 4 }, PROGRAMS = { office: ['word', 'excel', 'powerpoint'], files: ['files'], windows: ['notepad', 'chrome', 'spotify'], hands: ['chrome', 'outlook', ''] };
/** Somebody's jobs over some months. */
function played(seed, n = 240) {
  const r = random(seed), base = Object.fromEntries(KINDS.map((k) => [k, 15 * Math.exp(r() * 2.2)])), spread = Object.fromEntries(KINDS.map((k) => [k, 0.15 + r() * 0.45])), quick = {};
  return Array.from({ length: n }, (_, i) => {
    const kind = r.of(KINDS), size = r.of(['', '', 's', 'm', 'l']), program = r.of(PROGRAMS[kind] || ['']);
    quick[program] ??= 0.7 + r() * 0.8;
    const slow = r() < 0.04 ? 2 + r() * 3 : 1, drift = 1 + 0.3 * Math.sin(i / 60);
    const s = Math.min(3500, Math.max(1, base[kind] * SIZES[size] * quick[program] * drift * slow * Math.exp(spread[kind] * r.bell())));
    return { kind, size, program, ms: s * 1000, usd: ['files', 'windows'].includes(kind) && r() < 0.5 ? 0 : s * 0.0002 * (0.6 + r()) };
  });
}
/** Work of four kinds and three sizes that is done here and timed. */
function real(n = 150, seed = 5) {
  const zlib = require('node:zlib'), crypto = require('node:crypto'), { spawnSync } = require('node:child_process'), r = random(seed), text = 'the quick brown fox jumps over the lazy dog, twice. '.repeat(24000);
  const work = {
    files: (k) => zlib.gzipSync(text.slice(0, 180000 * k), { level: 9 }), writing: (k) => { let h = text.slice(0, 90000 * k); for (let i = 0; i < 12; i++) h = crypto.createHash('sha512').update(h).digest('hex') + h.slice(128); },
    office: (k) => Array.from({ length: 16000 * k }, (_, i) => `${(i * 7919) % 100003}`).sort((a, b) => a.localeCompare(b)), windows: (k) => { for (let i = 0; i < k; i++) spawnSync(process.execPath, ['-e', '0']); },
  };
  return Array.from({ length: n }, () => {
    const kind = r.of(Object.keys(work)), size = r.of(['s', 'm', 'l']), k = { s: 1, m: 3, l: 6 }[size], from = process.hrtime.bigint();
    work[kind](k);
    return { kind, size, program: '', ms: Number(process.hrtime.bigint() - from) / 1e6 * 1000, usd: 0 };
  });
}

/** @returns how many he named a range for, how many ended within it, how wide it was, and how many he couldn't tell */
function judge(jobs) {
  const pace = new Pace(), r = { jobs: jobs.length, said: 0, within: 0, dear: 0, dearWithin: 0, widths: [], silent: 0 };
  for (const j of jobs) {
    const e = estimate(pace, j);
    if (!e) r.silent++;
    else {
      const w = spoken(e.ms);
      r.said++;
      r.within += j.ms >= w.from && j.ms <= w.to;
      r.widths.push(w.to / Math.max(1000, w.from));
      if (e.cents && j.usd) r.dear++, (r.dearWithin += j.usd * 100 >= Math.floor(e.cents.from) && j.usd * 100 <= Math.ceil(e.cents.to));
    }
    pace.learn(j.kind, j.ms, j);
  }
  return r;
}
/** The time left while a job of several steps goes on: how far off it is halfway, and whether it ever went up without a word. */
function going(seed, n = 300) {
  const r = random(seed), off = [], late = { should: 0, told: 0, wrong: 0, early: [] };
  let silent = 0, back = 0;
  for (let i = 0; i < n; i++) {
    const of = 3 + Math.floor(r() * 12), each = 4000 + r() * 30000, slowFrom = r() < 0.25 ? Math.floor(of * (0.2 + r() * 0.5)) : of, times = Array.from({ length: of }, (_, k) => each * Math.exp(0.35 * r.bell()) * (k >= slowFrom ? 3 : 1));
    const whole = times.reduce((a, b) => a + b, 0), usual = each * of, known = { ms: { from: usual / 2, to: usual * 2, mid: usual, m: Math.log(usual), s: 0.42 } };
    const a = new Ahead({ said: { from: usual / 1.4, to: usual * 1.4, mid: usual }, known });
    let t = 0, shown = null, ring = 0, half = null, toldAt = 0;
    for (let k = 0, end = times[0]; t < whole; t += 1000) {
      while (k < of && t >= end) end += times[++k] || Infinity;
      const v = a.look({ worked: t, n: k, of });
      if (shown !== null && v.left > shown + 1 && !v.why) silent++;
      if (v.far < ring) back++;
      (shown = v.left), (ring = v.far);
      if (half === null && t >= whole / 2) half = Math.abs(v.left - (whole - t)) / (whole - t);
      if (v.late && !toldAt) (toldAt = t), (a.told = true);
    }
    off.push(half);
    const should = whole >= LATE * usual;
    late.should += should;
    if (should && toldAt) late.told++, late.early.push(1 - toldAt / whole);
    if (!should && toldAt) late.wrong++;
  }
  const mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1];
  return { jobs: n, silent, back, off: mid(off), should: late.should, told: late.told, wrong: late.wrong, early: mid(late.early) };
}

const pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`, mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] || 0;
const add = (rs) => rs.reduce((a, b) => ({ jobs: a.jobs + b.jobs, said: a.said + b.said, within: a.within + b.within, dear: a.dear + b.dear, dearWithin: a.dearWithin + b.dearWithin, widths: [...a.widths, ...b.widths], silent: a.silent + b.silent }));
const TUNED = [1, 2, 3, 4, 5, 6, 7, 8], HELD = Array.from({ length: 24 }, (_, i) => 100 + i * 7);
module.exports = { judge, played, real, going, add, TUNED, HELD };
if (require.main === module) {
  for (const [name, r] of [['played, tuned', add(TUNED.map((s) => judge(played(s))))], ['played, held out', add(HELD.map((s) => judge(played(s))))], ['real work', judge(real())]])
    console.log(`${name}: ${r.jobs} jobs, a range for ${r.said}, the real time within it ${pct(r.within, r.said)}, cost ${r.dear ? pct(r.dearWithin, r.dear) : 'none'}, middle range 1 : ${mid(r.widths).toFixed(1)}, could not tell ${r.silent}`);
  const g = going(77);
  console.log(`going on: ${g.jobs} jobs, halfway the time left was off by ${(100 * g.off).toFixed(0)}% in the middle; up without a word ${g.silent}, ring back ${g.back}; half as long again ${g.should}, told ${g.told}, with ${(100 * g.early).toFixed(0)}% of it still ahead, for nothing ${g.wrong}`);
}
