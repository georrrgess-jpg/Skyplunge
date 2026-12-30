'use strict';
// Reads the short way of writing a line drawing (M L H V C Q A Z, large letters only) into steps that PowerPoint knows:
// { move | line: [x, y] }, { cubic: [x1, y1, x2, y2, x, y] }, { close: true }.

/** A piece of an ellipse as curves, after the usual way of the SVG standard. */
function arc(x0, y0, rx, ry, large, sweep, x, y) {
  if (!rx || !ry) return [{ line: [x, y] }];
  const dx = (x0 - x) / 2, dy = (y0 - y) / 2, over = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (over > 1) { rx *= Math.sqrt(over); ry *= Math.sqrt(over); }
  const q = (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx), k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, q));
  const mx = (k * rx * dy) / ry, my = (-k * ry * dx) / rx, cx = mx + (x0 + x) / 2, cy = my + (y0 + y) / 2;
  const from = Math.atan2((dy - my) / ry, (dx - mx) / rx);
  let turn = Math.atan2((-dy - my) / ry, (-dx - mx) / rx) - from;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-6)), step = turn / n, t = (4 / 3) * Math.tan(step / 4), out = [];
  for (let i = 0; i < n; i++) {
    const a = from + i * step, b = a + step;
    out.push({ cubic: [cx + rx * (Math.cos(a) - t * Math.sin(a)), cy + ry * (Math.sin(a) + t * Math.cos(a)), cx + rx * (Math.cos(b) + t * Math.sin(b)), cy + ry * (Math.sin(b) - t * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b)] });
  }
  return out;
}

function steps(d) {
  const out = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  for (const [, c, rest] of d.matchAll(/([MLHVCQAZ])([^MLHVCQAZ]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number), size = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 }[c];
    if (c === 'Z') { out.push({ close: true }); x = sx; y = sy; continue; }
    for (let i = 0; i + size <= n.length; i += size) {
      const p = n.slice(i, i + size);
      if (c === 'M' && !i) { [x, y] = p; [sx, sy] = p; out.push({ move: [x, y] }); continue; }
      if (c === 'H') out.push({ line: [(x = p[0]), y] });
      else if (c === 'V') out.push({ line: [x, (y = p[0])] });
      else if (c === 'C') { out.push({ cubic: p }); [x, y] = p.slice(4); }
      else if (c === 'Q') { out.push({ cubic: [x + (2 / 3) * (p[0] - x), y + (2 / 3) * (p[1] - y), p[2] + (2 / 3) * (p[0] - p[2]), p[3] + (2 / 3) * (p[1] - p[3]), p[2], p[3]] }); [x, y] = p.slice(2); }
      else if (c === 'A') { out.push(...arc(x, y, p[0], p[1], p[3], p[4], p[5], p[6])); [x, y] = p.slice(5); }
      else { [x, y] = p; out.push({ line: [x, y] }); }
    }
  }
  return out;
}

module.exports = { steps };
