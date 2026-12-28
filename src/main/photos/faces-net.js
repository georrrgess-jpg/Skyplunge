'use strict';
// Finds faces and turns each into a direction: the same person comes out in nearly the same one. YuNet finds them with
// five points on each, SFace tells them apart (model.js says whose they are). Only for face groups, which are off by default.
const path = require('path');
const { ort, load, unit } = require('./net');

const SIDE = 640, FACE = 112, SURE = 0.75, OVERLAP = 0.3, MOST = 24;
const DOTS = 40; // and in dots: below that, strangers come out alike
const LEAST = 0.035; // of the longer side: smaller ones are people in the background
// Where the eyes, the nose and the corners of the mouth belong on a face that is compared.
const PLACE = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];

/** The turn, size and shift that bring five points nearest to where they belong: [a, -b, x; b, a, y] */
function align(points) {
  const mean = (l) => [0, 1].map((k) => l.reduce((n, p) => n + p[k], 0) / l.length), [px, py] = mean(points), [qx, qy] = mean(PLACE);
  let a = 0, b = 0, n = 0;
  points.forEach(([x, y], i) => {
    const [u, v, s, t] = [x - px, y - py, PLACE[i][0] - qx, PLACE[i][1] - qy];
    (a += u * s + v * t), (b += u * t - v * s), (n += u * u + v * v);
  });
  (a /= n || 1), (b /= n || 1);
  return [a, b, qx - a * px + b * py, qy - b * px - a * py];
}

/** The face as the second network wants it, 112 dots wide and upright. */
function upright({ w, h, rgb }, points) {
  const [a, b, tx, ty] = align(points), k = a * a + b * b || 1, x = new Float32Array(3 * FACE * FACE);
  for (let v = 0; v < FACE; v++) for (let u = 0; u < FACE; u++) {
    const s = u - tx, t = v - ty, fx = Math.min(w - 1.001, Math.max(0, (a * s + b * t) / k)), fy = Math.min(h - 1.001, Math.max(0, (a * t - b * s) / k));
    const x0 = fx | 0, y0 = fy | 0, dx = fx - x0, dy = fy - y0, at = (y0 * w + x0) * 3;
    for (let c = 0; c < 3; c++) x[c * FACE * FACE + v * FACE + u] = (rgb[at + c] * (1 - dx) + rgb[at + 3 + c] * dx) * (1 - dy) + (rgb[at + w * 3 + c] * (1 - dx) + rgb[at + w * 3 + 3 + c] * dx) * dy;
  }
  return x;
}

const shared = (a, b) => {
  const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
  return w <= 0 || h <= 0 ? 0 : (w * h) / (a[2] * a[3] + b[2] * b[3] - w * h);
};

class Finder {
  static async open(dir) {
    const [look, tell] = await Promise.all([load(path.join(dir, 'face-find.onnx')), load(path.join(dir, 'face-tell.onnx'))]);
    return Object.assign(new Finder(), { look, tell });
  }

  /** @param big { w, h, rgb } @returns [{ box: [x, y, w, h] as parts of the whole, sure, vector }] */
  async find({ w, h, rgb }) {
    const { Tensor } = ort(), k = SIDE / Math.max(w, h), x = new Float32Array(3 * SIDE * SIDE), W = Math.min(SIDE, Math.round(w * k)), H = Math.min(SIDE, Math.round(h * k));
    // Smaller by the middle of the dots that fall together; blue comes first, as both networks were taught.
    for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
      const x0 = Math.min(w - 1, (u / k) | 0), y0 = Math.min(h - 1, (v / k) | 0), x1 = Math.min(w, Math.max(x0 + 1, ((u + 1) / k) | 0)), y1 = Math.min(h, Math.max(y0 + 1, ((v + 1) / k) | 0)), n = (x1 - x0) * (y1 - y0);
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) s += rgb[(yy * w + xx) * 3 + 2 - c];
        x[c * SIDE * SIDE + v * SIDE + u] = s / n;
      }
    }
    const got = await this.look.run({ input: new Tensor('float32', x, [1, 3, SIDE, SIDE]) }), found = [];
    for (const step of [8, 16, 32]) {
      const [cls, obj, box, pts] = ['cls', 'obj', 'bbox', 'kps'].map((n) => got[`${n}_${step}`].data), cols = SIDE / step;
      for (let i = 0; i < cls.length; i++) {
        const sure = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i])));
        if (sure < SURE) continue;
        const c = i % cols, r = (i / cols) | 0, cx = (c + box[i * 4]) * step, cy = (r + box[i * 4 + 1]) * step, bw = Math.exp(box[i * 4 + 2]) * step, bh = Math.exp(box[i * 4 + 3]) * step;
        found.push({ sure, box: [cx - bw / 2, cy - bh / 2, bw, bh], points: Array.from({ length: 5 }, (_, j) => [((pts[i * 10 + j * 2] + c) * step) / k, ((pts[i * 10 + j * 2 + 1] + r) * step) / k]) });
      }
    }
    const kept = [];
    for (const f of found.sort((a, b) => b.sure - a.sure)) if (kept.length < MOST && Math.max(f.box[2], f.box[3]) >= Math.max(LEAST * SIDE, DOTS * k) && !kept.some((o) => shared(o.box, f.box) > OVERLAP)) kept.push(f);
    const out = [];
    for (const f of kept) {
      const { fc1 } = await this.tell.run({ data: new Tensor('float32', upright({ w, h, rgb }, f.points), [1, 3, FACE, FACE]) });
      out.push({ sure: f.sure, box: [f.box[0] / k / w, f.box[1] / k / h, f.box[2] / k / w, f.box[3] / k / h], vector: unit(fc1.data) });
    }
    return out;
  }
}

module.exports = { Finder, align };
