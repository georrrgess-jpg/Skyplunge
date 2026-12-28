'use strict';
// What the ready models are written with: rows of numbers, curves, and lines of ../parse.js with what a line cannot say.
const { readPart } = require('../parse');

const f = (v) => Number(v.toFixed(3));
const round = (n, r, fn, from = 0) => Array.from({ length: n }, (_, i) => fn(f(Math.cos(from + (i / n) * 2 * Math.PI) * r), f(Math.sin(from + (i / n) * 2 * Math.PI) * r), i, (360 * i) / n));
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, n > 1 ? i / (n - 1) : 0));
const pts = (list) => list.map((q) => q.map(f).join(' ')).join(', ');
const mix = (a, b, t) => a + (b - a) * t;

/** A smooth line through points, at t from 0 to 1. Any number of values in each point. */
function through(points, t) {
  const k = Math.min(0.99999, Math.max(0, t)) * (points.length - 1), i = Math.floor(k), u = k - i, at = (j) => points[Math.max(0, Math.min(points.length - 1, j))], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return b.map((_, n) => 0.5 * (2 * b[n] + (c[n] - a[n]) * u + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * u * u + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * u ** 3));
}
/** The line of a part that is joined to another in one piece */
const piece = (line) => { const p = readPart(`Piece: ${line}`); if (typeof p === 'string') throw new Error(p); return p; };
const join = (...lines) => ({ join: lines.map(piece) });

module.exports = { f, round, many, pts, mix, through, piece, join };
