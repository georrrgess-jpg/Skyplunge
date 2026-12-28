'use strict';
// A signature as a picture without paper. From a photo or a scan of one, only the ink is kept: paper is never quite white and
// has shadows, so each point is compared with the paper around it.
const zlib = require('zlib');
const { said } = require('./open');

const chunk = (name, body) => {
  const all = Buffer.alloc(body.length + 12);
  all.writeUInt32BE(body.length, 0);
  all.write(name, 4, 'latin1');
  body.copy(all, 8);
  all.writeUInt32BE(zlib.crc32(all.subarray(4, 8 + body.length)), 8 + body.length);
  return all;
};
/** A PNG of one color that is more or less see-through. @param alpha one number for each point */
function png(w, h, alpha, [r, g, b]) {
  const head = Buffer.alloc(13), raw = Buffer.alloc((w * 4 + 1) * h);
  head.writeUInt32BE(w, 0), head.writeUInt32BE(h, 4), (head[8] = 8), (head[9] = 6);
  for (let y = 0, o = 0; y < h; y++) {
    o++;
    for (let x = 0; x < w; x++) (raw[o++] = r), (raw[o++] = g), (raw[o++] = b), (raw[o++] = alpha[y * w + x]);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** How bright the paper is around each point: the middle of a large square, by sums. */
function around({ w, h, gray }, r) {
  const sums = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) (row += gray[y * w + x]), (sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), d = Math.min(h, y + r + 1);
    out[y * w + x] = (sums[d * (w + 1) + b] - sums[c * (w + 1) + b] - sums[d * (w + 1) + a] + sums[c * (w + 1) + a]) / ((b - a) * (d - c));
  }
  return out;
}

/** The table under the paper: what is dark and comes in from the edge of the photo. A stroke that only touches the edge is none. */
function table({ w, h, gray }) {
  const some = [];
  for (let i = 0; i < gray.length; i += 97) some.push(gray[i]);
  const level = some.sort((a, b) => a - b)[Math.floor(some.length * 0.75)] * 0.66, rim = [];
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  const stack = rim.filter((i) => gray[i] < level);
  if (stack.length < rim.length * 0.06) return null;
  const out = new Uint8Array(w * h), rest = new Uint8Array(w * h);
  for (const i of stack) out[i] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    for (const j of [x && i - 1, x < w - 1 && i + 1, i - w, i + w]) if (j !== false && j >= 0 && j < out.length && !out[j] && gray[j] < level) (out[j] = 1), stack.push(j);
  }
  const r = Math.max(3, Math.round(Math.max(w, h) / 160));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[y * w + x]) for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j += r) for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) rest[j * w + i] = 1;
  return rest;
}

/** @param pic { w, h, gray } a photo  @returns { bytes, w, h }: the ink of it, cut to its size */
function lift(pic, color = [22, 30, 84]) {
  const { w, h } = pic, gone = table(pic), gray = Uint8Array.from(pic.gray);
  if (gone) { const bright = [...gray].filter((_, i) => !gone[i] && i % 13 === 0).sort((a, b) => a - b), mid = bright[bright.length >> 1] || 255; for (let i = 0; i < gray.length; i++) if (gone[i]) gray[i] = mid; }
  const paper = around({ w, h, gray }, Math.max(12, Math.round(Math.max(w, h) / 24))), alpha = new Uint8Array(w * h);
  // How strong the ink is here: a pencil needs less than a marker.
  const deep = [];
  for (let i = 0; i < gray.length; i++) { const d = paper[i] - gray[i]; if (d > 26) deep.push(d); }
  if (deep.length < 40) throw said('I see no signature on that picture. Write it with a dark pen on white paper, and take the photo in good light', 'blank');
  deep.sort((a, b) => a - b);
  const full = Math.max(44, deep[Math.floor(deep.length * 0.7)]), low = Math.max(16, full * 0.3);
  for (let i = 0; i < gray.length; i++) alpha[i] = Math.max(0, Math.min(255, ((paper[i] - gray[i] - low) / (full - low)) * 255));
  // Specks, the edge of the paper and shadows are no writing: what hangs together is looked at as one.
  const seen = new Int32Array(w * h), parts = [null];
  for (let s = 0; s < alpha.length; s++) {
    if (seen[s] || alpha[s] < 90) continue;
    const part = { n: 0, x0: w, y0: h, x1: 0, y1: 0 }, stack = [s], id = parts.push(part) - 1;
    seen[s] = id;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w;
      part.n++;
      if (x < part.x0) part.x0 = x;
      if (x > part.x1) part.x1 = x;
      if (y < part.y0) part.y0 = y;
      if (y > part.y1) part.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, j = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[j] && alpha[j] >= 90) (seen[j] = id), stack.push(j); }
    }
  }
  const most = Math.max(...parts.slice(1).map((p) => p.n), 0), long = Math.max(w, h);
  const keep = parts.map((p) => p && p.n >= Math.max(6, most * 0.004) && !((p.x0 <= 1 || p.y0 <= 1 || p.x1 >= w - 2 || p.y1 >= h - 2) && Math.max(p.x1 - p.x0, p.y1 - p.y0) > long * 0.5));
  const kept = parts.filter((p, i) => keep[i]);
  if (!kept.length || !(most > 20)) throw said('I see no signature on that picture. Write it with a dark pen on white paper, and take the photo in good light', 'blank');
  // Something small that is far away from all the rest is not part of it.
  const main = kept.filter((p) => p.n > most * 0.08), box = main.reduce((a, p) => ({ x0: Math.min(a.x0, p.x0), y0: Math.min(a.y0, p.y0), x1: Math.max(a.x1, p.x1), y1: Math.max(a.y1, p.y1) }), { x0: w, y0: h, x1: 0, y1: 0 }), near = Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.12;
  const wanted = parts.map((p, i) => keep[i] && p.x1 > box.x0 - near && p.x0 < box.x1 + near && p.y1 > box.y0 - near && p.y0 < box.y1 + near), all = parts.filter((p, i) => wanted[i]);
  if (all.reduce((n, p) => n + p.n, 0) > w * h * 0.3) throw said('That is a picture, and not a signature on white paper', 'blank');
  const x0 = Math.max(0, Math.min(...all.map((p) => p.x0)) - 3), y0 = Math.max(0, Math.min(...all.map((p) => p.y0)) - 3), x1 = Math.min(w, Math.max(...all.map((p) => p.x1)) + 4), y1 = Math.min(h, Math.max(...all.map((p) => p.y1)) + 4), W = x1 - x0, H = y1 - y0, out = new Uint8Array(W * H);
  const belongs = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && wanted[seen[ny * w + nx]]) return true; } return false; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[(y + y0) * w + x + x0] && belongs(x + x0, y + y0)) out[y * W + x] = alpha[(y + y0) * w + x + x0];
  if (W < 24 || H < 8) throw said('That is too small to be a signature. Take the photo from nearer', 'blank');
  return { bytes: png(W, H, out, color), w: W, h: H };
}

/**
 * Drawn with the mouse or a pen.
 * @param strokes [[[x, y, pressure], …], …]  @param size how large the field was
 */
function drawn(strokes, color = [22, 30, 84]) {
  const all = strokes.filter((s) => s.length).map((s) => s.map(([x, y, p = 0.5]) => [Number(x), Number(y), Math.max(0.1, Math.min(1, Number(p) || 0.5))])), flat = all.flat();
  if (!flat.length || flat.length > 60000 || !flat.every((p) => p.every(Number.isFinite))) throw said('Draw your signature first', 'blank');
  const xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]), min = (v) => v.reduce((a, b) => Math.min(a, b)), max = (v) => v.reduce((a, b) => Math.max(a, b)), x0 = min(xs), y0 = min(ys), wide = max(xs) - x0, high = max(ys) - y0;
  if (Math.max(wide, high) < 12) throw said('Draw your whole signature, not just a dot', 'blank');
  const k = Math.min(4, 1100 / Math.max(wide, high * 2)), line = Math.max(2.6, Math.max(wide, high * 2) / 95) * k, edge = Math.ceil(line * 1.6), W = Math.ceil(wide * k) + edge * 2, H = Math.ceil(high * k) + edge * 2, alpha = new Uint8Array(W * H);
  const dot = (x, y, r) => {
    for (let j = Math.max(0, Math.floor(y - r - 1)); j <= Math.min(H - 1, Math.ceil(y + r + 1)); j++) for (let i = Math.max(0, Math.floor(x - r - 1)); i <= Math.min(W - 1, Math.ceil(x + r + 1)); i++) {
      const v = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(i - x, j - y))) * 255;
      if (v > alpha[j * W + i]) alpha[j * W + i] = v;
    }
  };
  for (const s of all) {
    const p = s.map(([x, y, f]) => [(x - x0) * k + edge, (y - y0) * k + edge, f]);
    if (p.length === 1) { dot(p[0][0], p[0][1], line * 0.7); continue; }
    // A hand is quicker than a mouse tells: the way between the points is a curve through their middles, thinner where it was fast.
    let r = line * 0.5;
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]], far = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(far / 0.8)), to = line * (0.34 + 0.36 * ((b[2] + c[2]) / 2)) * Math.max(0.62, 1.12 - far / (90 * k));
      for (let t = 0; t <= n; t++) {
        const u = t / n, u2 = u * u, u3 = u2 * u, at = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u3);
        dot(at(0), at(1), r + (to - r) * u);
      }
      r = to;
    }
  }
  return { bytes: png(W, H, alpha, color), w: W, h: H };
}

module.exports = { lift, drawn, png };
