'use strict';
// A quick critical look at a finished drawing, by arithmetic: is there
// anything to see, does it stand out, is something cut off?
const luma255 = (r, g, b) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/**
 * @param image { data: RGBA, width, height }, a small copy will do
 * @returns { faults: ['blank' | 'pale' | 'cut' | 'empty'], spread, cover, box } `box` is where a loose drawing lies, 0 to 1
 */
function look({ data, width, height }) {
  const hist = new Uint32Array(64), colours = new Map();
  let seen = 0, x0 = width, y0 = height, x1 = -1, y1 = -1, edge = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    if (data[i + 3] < 40) continue;
    seen++;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (!x || !y || x === width - 1 || y === height - 1) edge++;
    hist[Math.min(63, (luma255(data[i], data[i + 1], data[i + 2]) * 64) | 0)]++;
    const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    colours.set(key, (colours.get(key) || 0) + 1);
  }
  const all = width * height, cover = seen / all, faults = [];
  const at = (share) => { let n = 0; for (let i = 0; i < 64; i++) if ((n += hist[i]) >= seen * share) return i / 63; return 1; };
  const spread = seen ? at(0.995) - at(0.005) : 0;
  const most = Math.max(0, ...colours.values());
  if (cover < 0.004 || (cover > 0.5 && most / seen > 0.994)) faults.push('blank');
  else if (spread < 0.2 && colours.size < 60) faults.push('pale');
  // Something loose should not touch the frame; a full picture always does.
  if (cover < 0.9 && edge > (width + height) * 0.03) faults.push('cut');
  // Something in every part of a full picture: a large half with nothing going on is a hole.
  if (cover >= 0.9 && !faults.length) {
    // Outlines count, the grain of the paper and soft shades of the sky do not.
    const at = (i) => luma255(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]), rows = new Uint32Array(height);
    for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) { const i = y * width + x, l = at(i); if (Math.abs(l - at(i - 1)) + Math.abs(l - at(i - width)) > 0.1) rows[y]++; }
    const sum = (from, to) => rows.subarray(Math.round(height * from), Math.round(height * to)).reduce((a, b) => a + b, 0), total = sum(0, 1);
    if (total && (sum(0.55, 1) < total * 0.02 || sum(0, 0.5) < total * 0.02)) faults.push('empty');
  }
  return { faults, spread, cover, box: x1 < 0 ? null : [x0 / width, y0 / height, (x1 + 1) / width, (y1 + 1) / height] };
}

/** How hard the hardest edges of a picture are, 0 to 1. A picture that is still coming has none, and its blurs would be traced as blots. */
function sharpness({ data, width, height }) {
  const hist = new Uint32Array(256);
  const at = (i) => (data[i * 4] * 54 + data[i * 4 + 1] * 183 + data[i * 4 + 2] * 19) >> 8;
  for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) { const i = y * width + x, l = at(i); hist[Math.max(Math.abs(l - at(i - 1)), Math.abs(l - at(i - width)))]++; }
  let left = (width - 1) * (height - 1) * 0.004;
  for (let v = 255; v > 0; v--) if ((left -= hist[v]) <= 0) return v / 255;
  return 0;
}

/** How much is going on in any part of a grey picture. */
function busyness(grey, w, h) {
  const W = w + 1, sum = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    const i = y * w + x, gx = x < w - 1 ? Math.abs(grey[i + 1] - grey[i]) : 0, gy = y < h - 1 ? Math.abs(grey[i + w] - grey[i]) : 0;
    row += Math.min(60, gx + gy);
    sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row;
  }
  return (x, y, width, height) => (sum[(y + height) * W + x + width] - sum[y * W + x + width] - sum[(y + height) * W + x] + sum[y * W + x]) / (width * height);
}

/** The quietest place on the screen for a picture of this shape. @param look 384x216 grey values */
function calmPlace(grey, w, h, { width, height, step = 8, top = 0.09 }) {
  const busyAt = busyness(grey, w, h);
  let best = null, least = Infinity;
  for (let y = Math.round(h * top); y + height <= h * 0.95; y += step) for (let x = step; x + width <= w - step; x += step) {
    const busy = busyAt(x, y, width, height);
    // Of two quiet places the one nearer to the middle is seen sooner.
    const score = busy + 1.6 * Math.hypot((x + width / 2) / w - 0.5, (y + height / 2) / h - 0.5);
    if (score < least) (least = score), (best = { x, y, busy });
  }
  return best;
}

/** The place they have named. @param where from wish.js; "in the corner" is the quietest of those that fit */
function namedPlace(grey, w, h, { width, height }, { across, down, corner }) {
  const edge = Math.round(w * 0.02), busyAt = corner ? busyness(grey, w, h) : null;
  const at = (a, d) => ({ x: a < 0 ? edge : a > 0 ? w - width - edge : Math.round((w - width) / 2), y: d < 0 ? Math.round(h * 0.09) : d > 0 ? h - height - Math.round(h * 0.07) : Math.round((h - height) / 2) });
  if (!corner) return at(across, down);
  // Bottom right first: when all are alike, least is lost there.
  const free = [[1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([a, d]) => (!across || a === across) && (!down || d === down)).map(([a, d]) => at(a, d));
  return free.map((p) => ({ ...p, busy: busyAt(p.x, p.y, width, height) })).reduce((a, b) => (b.busy < a.busy - 0.01 ? b : a));
}

module.exports = { look, sharpness, calmPlace, namedPlace };
