'use strict';
// Finds the two rows of colours in Paint by looking, for versions that do not
// tell Windows what the squares are called.
const { SWATCHES } = require('./hand');

const COLUMNS = 10, NEAR = 24; // a picture of the screen is a few shades off
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const off = (d, i, [r, g, b]) => Math.hypot(d[i] - r, d[i + 1] - g, d[i + 2] - b);

/**
 * @param px { width, height, data } four bytes for each dot, red first
 * @param part { x, y, w, h } where to look, else the whole picture
 * @returns Map from the name of a colour to { x, y }, empty when there is no such palette
 */
function palette({ width, height, data }, part = { x: 0, y: 0, w: width, h: height }) {
  const x0 = Math.max(0, Math.round(part.x)), y0 = Math.max(0, Math.round(part.y)), x1 = Math.min(width, Math.round(part.x + part.w)), y1 = Math.min(height, Math.round(part.y + part.h));
  // Greys, black and white are everywhere in a program, so the strong colours show where the rows are.
  const strong = SWATCHES.map((s, i) => ({ ...s, i, xs: [], ys: [] })).filter((s) => Math.max(...s.rgb) - Math.min(...s.rgb) > 60);
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const at = (y * width + x) * 4;
      if (Math.max(data[at], data[at + 1], data[at + 2]) - Math.min(data[at], data[at + 1], data[at + 2]) < 40) continue;
      let best = null, d = NEAR;
      for (const s of strong) { const e = off(data, at, s.rgb); if (e < d) (d = e), (best = s); }
      if (best) best.xs.push(x), best.ys.push(y);
    }
  }
  const found = strong.filter((s) => s.xs.length >= 12).map((s) => ({ col: s.i % COLUMNS, row: Math.floor(s.i / COLUMNS), x: middle(s.xs), y: middle(s.ys) }));
  if (found.length < 5) return new Map();
  // How far apart: what most pairs of colours agree on.
  const gaps = found.flatMap((a, i) => found.slice(i + 1).filter((b) => b.col !== a.col).map((b) => (b.x - a.x) / (b.col - a.col))), dx = middle(gaps);
  if (!(dx >= 8)) return new Map();
  const left = middle(found.map((f) => f.x - f.col * dx)), fits = found.filter((f) => Math.abs(f.x - left - f.col * dx) < dx * 0.4);
  const rows = [0, 1].map((r) => fits.filter((f) => f.row === r).map((f) => f.y)).map((ys) => (ys.length ? middle(ys) : null));
  if (fits.length < 5 || (rows[0] !== null && rows[1] !== null && rows[1] - rows[0] < 8)) return new Map();
  const out = new Map();
  SWATCHES.forEach((s, i) => {
    const x = Math.round(left + (i % COLUMNS) * dx), y = rows[Math.floor(i / COLUMNS)];
    if (y === null || x < 0 || x >= width) return;
    // Is it really there? Three of the five dots around the middle have to be right.
    const same = [[0, 0], [-3, 0], [3, 0], [0, -3], [0, 3]].filter(([u, v]) => off(data, ((y + v) * width + x + u) * 4, s.rgb) < NEAR);
    if (same.length >= 3) out.set(s.name, { x, y });
  });
  return out;
}

module.exports = { palette };
