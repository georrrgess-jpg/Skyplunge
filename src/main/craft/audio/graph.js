'use strict';
// How a recording looks, before and after: the wave and its loudness, with a line for each cut and chapter.
const { Sheet } = require('./png');
const { loudness, db } = require('./dsp');

const WIDE = 1100, HIGH = 210, LEFT = 60;
const stamp = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** All that is needed of a sound to draw it later, so that it need not be kept: the highest and lowest point, and the average, of each column. */
function outline(s) {
  const x = s.ch[0], per = x.length / WIDE, high = new Float64Array(WIDE), even = new Float64Array(WIDE);
  for (let i = 0; i < WIDE; i++) { let m = 0, q = 0; const a = Math.floor(i * per), b = Math.max(a + 1, Math.floor((i + 1) * per)); for (let k = a; k < b; k++) { const v = x[k] || 0; if (v > m) m = v; else if (-v > m) m = -v; q += v * v; } even[i] = db(Math.sqrt(q / (b - a))); high[i] = db(m); }
  return { total: x.length / s.hz, l: loudness(s), high, even };
}

/** @param rows [{ s: a sound or its outline, name, cuts: [[from, to]], marks: [seconds] }] */
function draw(file, rows) {
  const p = new Sheet(WIDE + LEFT + 20, rows.length * (HIGH + 50) + 10);
  rows.forEach(({ s, name, cuts = [], marks = [] }, r) => {
    const top = 34 + r * (HIGH + 50), { total, l, high, even } = s.ch ? outline(s) : s, y = (d) => top + Math.round((Math.min(0, Math.max(-60, d)) / -60) * HIGH);
    p.box(LEFT, top, WIDE, HIGH, [28, 31, 40]);
    p.text(LEFT, top - 22, `${name} ${stamp(total)}  ${l.lufs.toFixed(1)} LUFS`.trim(), [225, 225, 225]);
    for (const d of [0, -20, -40, -60]) { p.box(LEFT, Math.min(y(d), top + HIGH - 1), WIDE, 1, [52, 56, 68]); p.text(8, y(d) - (d ? 8 : 0), String(d), [130, 135, 150]); }
    for (const [a, b] of cuts) p.box(LEFT + (a / total) * WIDE, top, Math.max(1, ((b - a) / total) * WIDE), HIGH, [92, 40, 44]);
    for (let i = 0; i < WIDE; i++) { const lo = y(even[i]), hi = y(high[i]); p.box(LEFT + i, hi, 1, lo - hi, [58, 110, 165]); p.box(LEFT + i, lo, 1, top + HIGH - lo, [110, 190, 250]); }
    l.short.forEach((v, i) => { const at = LEFT + (((i + 15) / 10) / total) * WIDE; if (at < LEFT + WIDE) p.box(at, y(v), 2, 2, [255, 196, 70]); });
    for (const m of marks) p.box(LEFT + (m / total) * WIDE, top, 2, HIGH, [120, 230, 140]);
    for (let k = 0; k <= 4; k++) p.text(LEFT + (k / 4) * (WIDE - 50), top + HIGH + 6, stamp((k / 4) * total), [130, 135, 150]);
  });
  return p.save(file);
}

module.exports = { draw, outline, stamp };
