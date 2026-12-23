'use strict';
// Looks at a picture and works out how a hand would draw it: which shapes, in
// which colours, in which order. Pure arithmetic on pixels, no model.
//   trace({ data, width, height }) returns { width, height, kind, strokes: [{ d, color, width, fill? }] }
// Large shapes are brushed in first, then smaller ones, then dark outlines and
// highlights. Line drawings are followed along the middle of their lines.
const { lab, hex, unlab } = require('./colour');

const r1 = (v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------ the pixels ---
/** Shrinks by averaging, so that thin lines fade instead of breaking. */
function shrink({ data, width, height }, most) {
  const k = Math.min(1, most / Math.max(width, height)), w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
  const out = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * height) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * width) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / w));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) {
        const i = (v * width + u) * 4, al = data[i + 3] / 255;
        r += data[i] * al; g += data[i + 1] * al; b += data[i + 2] * al; a += al; n++;
      }
      const o = (y * w + x) * 4;
      out[o] = a ? r / a : 255; out[o + 1] = a ? g / a : 255; out[o + 2] = a ? b / a : 255; out[o + 3] = a / n;
    }
  }
  return { px: out, w, h, k: width / w };
}

/** Three planes of a perceptual colour space; L up to 1. */
function planes({ px, w, h }) {
  const L = new Float32Array(w * h), A = new Float32Array(w * h), B = new Float32Array(w * h), on = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    [L[i], A[i], B[i]] = lab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    on[i] = px[i * 4 + 3] > 0.5 ? 1 : 0;
  }
  return { L, A, B, on, w, h };
}

/** How grainy it is: photos want calming before one can see shapes. */
function noise({ L, w, h }) {
  let sum = 0, n = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    const i = y * w + x, d = Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w]);
    if (d < 0.3) (sum += d), n++;
  }
  return n ? sum / n : 0;
}

/** Kuwahara: takes the calmest quarter around each pixel. Removes grain, keeps edges. */
function calm(p, r) {
  const { L, A, B, w, h } = p, W = w + 1, sat = [L, A, B].map(() => new Float64Array(W * (h + 1))), sq = new Float64Array(W * (h + 1));
  [L, A, B].forEach((c, k) => {
    for (let y = 0; y < h; y++) for (let x = 0, row = 0, row2 = 0; x < w; x++) {
      const v = c[y * w + x];
      row += v;
      sat[k][(y + 1) * W + x + 1] = sat[k][y * W + x + 1] + row;
      if (!k) (row2 += v * v), (sq[(y + 1) * W + x + 1] = sq[y * W + x + 1] + row2);
    }
  });
  const out = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  const box = (s, x0, y0, x1, y1) => s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = Infinity, q = null;
    for (let k = 0; k < 4; k++) {
      const x0 = Math.max(0, k & 1 ? x : x - r), x1 = Math.min(w, k & 1 ? x + r + 1 : x + 1), y0 = Math.max(0, k & 2 ? y : y - r), y1 = Math.min(h, k & 2 ? y + r + 1 : y + 1);
      const n = (x1 - x0) * (y1 - y0), m = box(sat[0], x0, y0, x1, y1) / n, v = box(sq, x0, y0, x1, y1) / n - m * m;
      if (v < best) (best = v), (q = [x0, y0, x1, y1, n]);
    }
    for (let c = 0; c < 3; c++) out[c][y * w + x] = box(sat[c], q[0], q[1], q[2], q[3]) / q[4];
  }
  return { ...p, L: out[0], A: out[1], B: out[2] };
}

// ------------------------------------------------------------ the colours ---
/** A palette for the picture: few colours, far apart, that lie where its pixels are. */
function palette({ L, A, B, on }, most, near = 0.028) {
  const bins = new Map();
  for (let i = 0; i < L.length; i++) {
    if (!on[i]) continue;
    const key = ((L[i] * 31) | 0) * 4096 + (((A[i] + 0.4) * 60) | 0) * 64 + (((B[i] + 0.4) * 60) | 0);
    let b = bins.get(key);
    if (!b) bins.set(key, (b = [0, 0, 0, 0]));
    b[0] += L[i]; b[1] += A[i]; b[2] += B[i]; b[3]++;
  }
  const list = [...bins.values()].map(([l, a, b, n]) => [l / n, a / n, b / n, n]);
  if (!list.length) return [];
  const gap = (p, q) => (p[0] - q[0]) ** 2 + 2.2 * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
  let set = [list.reduce((a, b) => (b[3] > a[3] ? b : a)).slice(0, 3)];
  const far = list.map((p) => gap(p, set[0])), total = list.reduce((n, p) => n + p[3], 0);
  while (set.length < most) {
    let pick = 0, top = -1, err = 0;
    list.forEach((p, i) => {
      const v = far[i] * p[3] ** 0.6;
      err += far[i] * p[3];
      if (v > top) (top = v), (pick = i);
    });
    if (Math.sqrt(err / total) < near && far[pick] < 0.012) break;
    set.push(list[pick].slice(0, 3));
    list.forEach((p, i) => (far[i] = Math.min(far[i], gap(p, set.at(-1)))));
  }
  for (let round = 0; round < 6; round++) {
    const sum = set.map(() => [0, 0, 0, 0]);
    for (const p of list) {
      let best = 0, d = Infinity;
      for (let k = 0; k < set.length; k++) { const g = gap(p, set[k]); if (g < d) (d = g), (best = k); }
      const s = sum[best];
      s[0] += p[0] * p[3]; s[1] += p[1] * p[3]; s[2] += p[2] * p[3]; s[3] += p[3];
    }
    set = set.map((c, k) => (sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c));
  }
  return set;
}

/** Of the colours that a program offers, those with which the picture is told best: each one more has to be worth picking up. */
function fewInks(p, inks, most) {
  const own = palette(p, 24), n = new Float32Array(own.length), hits = label(p, own);
  for (const v of hits) if (v !== 255) n[v]++;
  const cost = own.map((c) => inks.map((q) => (c[0] - q[0]) ** 2 + 4 * ((c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2))), all = hits.length, set = [];
  const now = own.map(() => 0.5);
  while (set.length < Math.min(most, 10)) {
    let best = -1, top = 0;
    inks.forEach((_, k) => { const g = own.reduce((sum, _c, i) => sum + n[i] * Math.max(0, now[i] - cost[i][k]), 0) / all; if (g > top) (top = g), (best = k); });
    if (best < 0 || (set.length > 2 && top < 0.0012)) break;
    set.push(best);
    own.forEach((_, i) => (now[i] = Math.min(now[i], cost[i][best])));
  }
  return set.map((k) => inks[k]);
}

/** Which colour of the palette each pixel has; 255 where the picture is clear. */
function label({ L, A, B, on }, set) {
  const out = new Uint8Array(L.length).fill(255);
  for (let i = 0; i < L.length; i++) {
    if (!on[i]) continue;
    let d = Infinity;
    for (let k = 0; k < set.length; k++) {
      const c = set[k], g = (L[i] - c[0]) ** 2 + 2.2 * ((A[i] - c[1]) ** 2 + (B[i] - c[2]) ** 2);
      if (g < d) (d = g), (out[i] = k);
    }
  }
  return out;
}

/** Takes the fringe off the borders between colours: each pixel goes with the majority around it. */
function settle(labels, w, h, rounds) {
  for (; rounds > 0; rounds--) {
    const from = Uint8Array.from(labels), n = new Uint8Array(256);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x, me = from[i];
      if (me === 255 || (from[i - 1] === me && from[i + 1] === me && from[i - w] === me && from[i + w] === me)) continue;
      let best = me, top = 0;
      const seen = [];
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
        const c = from[i + v * w + u];
        if (c === 255) continue;
        if (!n[c]) seen.push(c);
        if (++n[c] > top) (top = n[c]), (best = c);
      }
      if (n[me] < top * 0.62) labels[i] = best;
      for (const c of seen) n[c] = 0;
    }
  }
  return labels;
}

/** Rounds off what pixels made ragged, along an outline. */
function smoothed(p, r) {
  const n = p.length / 2;
  if (!r || n < 24) return p;
  const out = new Array(p.length);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0;
    for (let j = -r; j <= r; j++) { const k = ((i + j + n) % n) * 2; x += p[k]; y += p[k + 1]; }
    out[i * 2] = x / (2 * r + 1);
    out[i * 2 + 1] = y / (2 * r + 1);
  }
  return out;
}

// ------------------------------------------------------------- the shapes ---
/** Connected areas of one colour. Small ones join the neighbour they resemble most. */
function regions(labels, p, smallest, most) {
  const { L, A, B, w, h } = p, id = new Int32Array(w * h).fill(-1), list = [];
  const stack = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (id[s] >= 0 || labels[s] === 255) continue;
    const me = list.length, c = labels[s], own = [];
    let top = 0, l = 0, a = 0, b = 0;
    stack[top++] = s;
    id[s] = me;
    while (top) {
      const i = stack[--top], x = i % w;
      own.push(i);
      l += L[i]; a += A[i]; b += B[i];
      if (x && id[i - 1] < 0 && labels[i - 1] === c) (id[i - 1] = me), (stack[top++] = i - 1);
      if (x < w - 1 && id[i + 1] < 0 && labels[i + 1] === c) (id[i + 1] = me), (stack[top++] = i + 1);
      if (i >= w && id[i - w] < 0 && labels[i - w] === c) (id[i - w] = me), (stack[top++] = i - w);
      if (i < w * (h - 1) && id[i + w] < 0 && labels[i + w] === c) (id[i + w] = me), (stack[top++] = i + w);
    }
    list.push({ px: own, sum: [l, a, b] });
  }
  const mean = (r) => r.sum.map((v) => v / r.px.length);
  const absorb = (limit) => {
    const order = list.map((r, i) => i).filter((i) => list[i] && list[i].px.length < limit).sort((a, b) => list[a].px.length - list[b].px.length);
    for (const me of order) {
      const r = list[me];
      if (!r || r.px.length >= limit) continue;
      const near = new Map(); // neighbours and the length of the border with them
      for (const i of r.px) {
        const x = i % w;
        for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && id[j] >= 0 && id[j] !== me) near.set(id[j], (near.get(id[j]) || 0) + 1);
      }
      if (!near.size) { if (r.px.length < 4) { for (const i of r.px) id[i] = -1; list[me] = null; } continue; }
      const m = mean(r);
      let best = -1, score = Infinity;
      for (const [o, border] of near) {
        const q = mean(list[o]), d = Math.sqrt((m[0] - q[0]) ** 2 + 2 * ((m[1] - q[1]) ** 2 + (m[2] - q[2]) ** 2)) + 0.05 / Math.sqrt(border);
        if (d < score) (score = d), (best = o);
      }
      // A small thing that stands out clearly (an eye, a window) is worth keeping, a speck is not.
      if (r.px.length >= Math.max(5, limit * 0.3) && score > 0.3) continue;
      const to = list[best];
      for (const i of r.px) (id[i] = best), to.px.push(i);
      to.sum = to.sum.map((v, k) => v + r.sum[k]);
      list[me] = null;
    }
  };
  absorb(smallest);
  for (let limit = smallest * 1.6; list.filter(Boolean).length > most && limit < w * h; limit *= 1.6) absorb(limit);
  return { id, list };
}

/** The outlines of a region along the pixel edges: the outer one runs one way, holes the other. */
function outlines(px, me, id, w, h) {
  // Edges with the region on the right hand: 0 right, 1 down, 2 left, 3 up.
  const from = new Map(), W = w + 1;
  const put = (a, dir) => { const e = from.get(a); if (e) e.push(dir); else from.set(a, [dir]); };
  for (const i of px) {
    const x = i % w, y = (i - x) / w;
    if (!y || id[i - w] !== me) put(y * W + x, 0);
    if (x === w - 1 || id[i + 1] !== me) put(y * W + x + 1, 1);
    if (y === h - 1 || id[i + w] !== me) put((y + 1) * W + x + 1, 2);
    if (!x || id[i - 1] !== me) put((y + 1) * W + x, 3);
  }
  const step = [1, W, -1, -W], loops = [];
  for (const [start, dirs] of from) {
    while (dirs.length) {
      let at = start, dir = dirs[0];
      const loop = [];
      for (;;) {
        const e = from.get(at);
        let k = 0;
        if (e.length > 1) k = Math.max(0, e.indexOf((dir + 1) % 4)); // turn right, so that areas touching at a corner stay apart
        const d = e[k];
        e.splice(k, 1);
        const x = at % W, y = (at - x) / W;
        loop.push(x + [0.5, 0, -0.5, 0][d], y + [0, 0.5, 0, -0.5][d]); // the middle of each edge takes the stairs out
        dir = d;
        at += step[d];
        if (at === start && !(from.get(start).length && from.get(start).includes((dir + 1) % 4) && false)) break;
        if (!from.get(at)?.length) break;
      }
      if (loop.length >= 8) loops.push(loop);
    }
  }
  const area = (l) => { let s = 0; for (let i = 0, n = l.length; i < n; i += 2) s += l[i] * l[(i + 3) % n] - l[(i + 2) % n] * l[i + 1]; return s / 2; };
  return loops.map((points) => ({ points, area: area(points) })).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
}

/** Fewer points for the same line (Douglas and Peucker). */
function simplify(p, eps, closed) {
  const n = p.length / 2;
  if (n < 4) return p;
  const keep = new Uint8Array(n), todo = [];
  if (closed) {
    let far = 0, top = 0;
    for (let i = 1; i < n; i++) { const d = (p[i * 2] - p[0]) ** 2 + (p[i * 2 + 1] - p[1]) ** 2; if (d > top) (top = d), (far = i); }
    keep[0] = keep[far] = 1;
    todo.push([0, far], [far, n]);
  } else (keep[0] = keep[n - 1] = 1), todo.push([0, n - 1]);
  while (todo.length) {
    const [a, b] = todo.pop(), ax = p[a * 2], ay = p[a * 2 + 1], bx = p[(b % n) * 2], by = p[(b % n) * 2 + 1], len = Math.hypot(bx - ax, by - ay);
    let far = -1, top = eps;
    for (let i = a + 1; i < b; i++) {
      const d = len ? Math.abs((bx - ax) * (p[i * 2 + 1] - ay) - (by - ay) * (p[i * 2] - ax)) / len : Math.hypot(p[i * 2] - ax, p[i * 2 + 1] - ay);
      if (d > top) (top = d), (far = i);
    }
    if (far > 0) (keep[far] = 1), todo.push([a, far], [far, b]);
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

/** Curves through points; sharp turns stay corners. */
function curve(p, closed, k = 1, ox = 0, oy = 0) {
  const n = p.length / 2, X = (i) => p[((i + n) % n) * 2], Y = (i) => p[((i + n) % n) * 2 + 1], c = (v, o) => r1(v * k + o);
  if (n < 2) return '';
  if (n < 3) return `M${c(X(0), ox)} ${c(Y(0), oy)}L${c(X(1), ox)} ${c(Y(1), oy)}`;
  const tangent = (i) => {
    if (!closed && (i === 0 || i === n - 1)) return [0, 0];
    const ax = X(i) - X(i - 1), ay = Y(i) - Y(i - 1), bx = X(i + 1) - X(i), by = Y(i + 1) - Y(i), la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
    const turn = (ax * bx + ay * by) / la / lb;
    if (turn < 0.42) return [0, 0];
    // The longer side has more say, so that a straight edge stays straight up to its corner.
    const tx = ax + bx, ty = ay + by, t = Math.hypot(tx, ty) || 1;
    return [tx / t, ty / t];
  };
  let d = `M${c(X(0), ox)} ${c(Y(0), oy)}`, t0 = tangent(0);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const t1 = tangent((i + 1) % n), len = Math.hypot(X(i + 1) - X(i), Y(i + 1) - Y(i)) / 3;
    if (!t0[0] && !t0[1] && !t1[0] && !t1[1]) d += `L${c(X(i + 1), ox)} ${c(Y(i + 1), oy)}`;
    else d += `C${c(X(i) + t0[0] * len, ox)} ${c(Y(i) + t0[1] * len, oy)} ${c(X(i + 1) - t1[0] * len, ox)} ${c(Y(i + 1) - t1[1] * len, oy)} ${c(X(i + 1), ox)} ${c(Y(i + 1), oy)}`;
    t0 = t1;
  }
  return closed ? `${d}Z` : d;
}

/** How deep inside its region each pixel lies (3-4 chamfer, in pixels). */
function depth(id, w, h) {
  const d = new Float32Array(w * h).fill(1e6);
  const see = (i, j, c) => { const v = j < 0 || id[j] !== id[i] ? c * 0.5 : d[j] + c; if (v < d[i]) d[i] = v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; see(i, x ? i - 1 : -1, 1); see(i, y ? i - w : -1, 1); if (x && y) see(i, i - w - 1, 1.36); if (y && x < w - 1) see(i, i - w + 1, 1.36); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; see(i, x < w - 1 ? i + 1 : -1, 1); see(i, y < h - 1 ? i + w : -1, 1); if (x < w - 1 && y < h - 1) see(i, i + w + 1, 1.36); if (x && y < h - 1) see(i, i + w - 1, 1.36); }
  return d;
}

/**
 * Brushes a region in: long strokes to and fro, along its longer side, that stay inside it.
 * @returns lists of points, one per stroke
 */
function brushIn(px, me, id, deep, w, h, brush) {
  let cx = 0, cy = 0, xx = 0, yy = 0, xy = 0;
  for (const i of px) (cx += i % w), (cy += (i / w) | 0);
  cx /= px.length;
  cy /= px.length;
  for (let k = 0; k < px.length; k += 7) { const dx = (px[k] % w) - cx, dy = ((px[k] / w) | 0) - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
  // Nobody shades exactly level: lean a little.
  const turn = 0.5 * Math.atan2(2 * xy, xx - yy) - 0.14, ux = Math.cos(turn), uy = Math.sin(turn);
  const reach = Math.hypot(w, h), inside = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && id[Y * w + X] === me && deep[Y * w + X] >= Math.min(brush * 0.45, 40); };
  const done = [];
  let live = [];
  const span = px.reduce((m, i) => { const v = ((i % w) - cx) * -uy + (((i / w) | 0) - cy) * ux; return [Math.min(m[0], v), Math.max(m[1], v)]; }, [0, 0]);
  for (let v = span[0]; v <= span[1]; v += brush * 0.78) {
    const runs = [];
    let a = null;
    for (let u = -reach; u <= reach; u += 2) {
      const ok = inside(cx + u * ux - v * uy, cy + u * uy + v * ux);
      if (ok && a === null) a = u;
      if (!ok && a !== null) {
        if (u - a > brush * 0.5) runs.push([a, u - 2]);
        a = null;
      }
    }
    const next = [];
    for (const [s, e] of runs) {
      const go = live.find((l) => !l.taken && l.run[0] < e && l.run[1] > s && Math.min(e, l.run[1]) - Math.max(s, l.run[0]) > 0.35 * Math.min(e - s, l.run[1] - l.run[0]));
      const l = go || { points: [], right: true };
      l.taken = true;
      const [p, q] = l.right ? [s, e] : [e, s];
      for (const u of [p, q]) l.points.push(cx + u * ux - v * uy, cy + u * uy + v * ux);
      next.push({ points: l.points, right: !l.right, run: [s, e] });
    }
    for (const l of live) if (!l.taken) done.push(l.points);
    live = next;
  }
  return done.concat(live.map((l) => l.points)).filter((p) => p.length >= 4);
}

/**
 * Colours a region as with a felt-tip: slanting lines to and fro, without
 * lifting the pen as long as the way to the next line lies inside.
 */
function toAndFro(px, me, id, w, h, gap) {
  let x0 = w, x1 = 0, n0 = Infinity, n1 = -Infinity;
  const slant = 0.42;
  for (const i of px) {
    const x = i % w, n = (((i / w) | 0) + x * slant) / gap;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (n < n0) n0 = n;
    if (n > n1) n1 = n;
  }
  const inside = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && id[Y * w + X] === me; };
  const rows = [];
  for (let n = Math.ceil(n0 + 0.2); n <= n1; n++) {
    const runs = [];
    let run = null;
    for (let x = x0; x <= x1 + 1; x++) {
      const y = n * gap - x * slant;
      if (inside(x, y)) (run ||= [x, x])[1] = x;
      else if (run && !inside(x + 1, y - slant)) {
        const pad = Math.min(gap * 0.3, (run[1] - run[0]) / 3);
        if (run[1] - run[0] >= 1.5) runs.push([[run[0] + pad, n * gap - (run[0] + pad) * slant], [run[1] - pad, n * gap - (run[1] - pad) * slant]]);
        run = null;
      }
    }
    rows.push(runs);
  }
  const out = [];
  for (let r = 0; r < rows.length; r++) for (const first of rows[r]) {
    if (first.used) continue;
    first.used = true;
    const line = [...first[0], ...first[1]];
    for (let k = r + 1, right = true; k < rows.length; k++, right = !right) {
      const x = line.at(-2), y = line.at(-1);
      let best = null, d = gap * 3.6;
      for (const o of rows[k]) {
        if (o.used) continue;
        const to = o[right ? 1 : 0], e = Math.hypot(to[0] - x, to[1] - y);
        if (e < d && inside((to[0] + x) / 2, (to[1] + y) / 2)) (d = e), (best = o);
      }
      if (!best) break;
      best.used = true;
      line.push(...best[right ? 1 : 0], ...best[right ? 0 : 1]);
    }
    out.push(line);
  }
  return out;
}

/**
 * The light pencil sketch that comes before the paint: borders where one really
 * sees an edge, not the steps within a soft sky.
 */
function pencil(shapes, id, w, h, k, most = 110) {
  const means = new Map(shapes.map((s) => [s.me, s.mean])), runs = [];
  const other = (x, y, me) => {
    // Points lie in the middle of pixel edges: look on both sides of the edge.
    const up = Number.isInteger(x), a = up ? [x - 1, Math.floor(y)] : [Math.floor(x), y - 1], b = up ? [x, Math.floor(y)] : [Math.floor(x), y];
    for (const [u, v] of [a, b]) if (u >= 0 && v >= 0 && u < w && v < h && id[v * w + u] !== me) return id[v * w + u];
    return -2; // the frame
  };
  for (const s of shapes) for (const l of s.loops) {
    const n = l.points.length / 2, sees = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = other(l.points[i * 2], l.points[i * 2 + 1], s.me);
      if (o === -2 || (o >= 0 && o < s.me)) continue; // every border once
      const m = means.get(o);
      sees[i] = m ? Math.hypot(s.mean[0] - m[0], 1.6 * (s.mean[1] - m[1]), 1.6 * (s.mean[2] - m[2])) : 0.3;
    }
    let run = null, gap = 0;
    for (let i = 0; i < n; i++) {
      if (sees[i] > 0.095) {
        run ||= { p: [], sum: 0 };
        run.sum += sees[i];
        gap = 0;
      } else if (run && ++gap > 4) {
        if (run.p.length > 24) runs.push(run);
        run = null;
      }
      run?.p.push(l.points[i * 2], l.points[i * 2 + 1]);
    }
    if (run && run.p.length > 24) runs.push(run);
  }
  const some = runs.sort((a, b) => b.sum - a.sum).slice(0, most), out = [];
  for (const part of [some.slice(0, 24), some.slice(24)]) {
    let at = [w * 0.4, h * 0.2];
    while (part.length) {
      let best = 0, d = Infinity;
      part.forEach((r, i) => { const e = Math.hypot(r.p[0] - at[0], r.p[1] - at[1]); if (e < d) (d = e), (best = i); });
      const [r] = part.splice(best, 1), soft = r.p.map((v, i) => (i > 3 && i < r.p.length - 4 ? (r.p[i - 4] + r.p[i - 2] + v + r.p[i + 2] + r.p[i + 4]) / 5 : v)), p = simplify(soft, 0.8, false);
      at = p.slice(-2);
      out.push({ d: curve(p, false, k), color: '#8f8794', width: r1(Math.max(1, 1.15 * k)), pts: p.map((v) => v * k), pencil: true });
    }
  }
  return out;
}

// ------------------------------------------------------------ line drawing ---
/** Mostly paper, with thin dark lines and little colour? */
function isLineArt({ L, A, B, on, w, h }, sure = false) {
  let paper = 0, dark = 0, tint = 0, edge = 0, n = 0;
  const hist = new Uint32Array(26);
  for (let i = 0; i < L.length; i++) if (on[i]) (hist[Math.min(25, (L[i] * 25) | 0)]++), n++;
  const clear = 1 - n / L.length;
  if (n < 40) return null;
  const light = hist.indexOf(Math.max(...hist)) / 25 + 0.02;
  // Chalk on a board counts as well: then the lines are the light ones.
  const night = light < 0.45 && clear < 0.2, mark = new Uint8Array(w * h);
  for (let i = 0; i < L.length; i++) {
    if (!on[i]) continue;
    if (Math.hypot(A[i], B[i]) > 0.055) tint++;
    if (night ? L[i] > light + 0.22 : L[i] < Math.min(0.62, (clear > 0.4 ? 1 : light) - 0.2)) (mark[i] = 1), dark++;
    else if (Math.abs(L[i] - light) < 0.07) paper++;
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (mark[i] && (!mark[i - 1] || !mark[i + 1] || !mark[i - w] || !mark[i + w])) edge++; }
  const thick = (2 * dark) / Math.max(1, edge);
  if (sure) return dark > 30 ? { mark, thick: Math.min(thick, 6), night } : null;
  const ok = dark > 30 && dark / L.length < 0.24 && (paper + clear * L.length) / L.length > 0.62 && tint / n < 0.1 && thick < 0.017 * Math.max(w, h) + 2.4;
  return ok ? { mark, thick, night } : null;
}

/** Thins lines to one pixel (Zhang and Suen). */
function thin(mark, w, h) {
  const m = Uint8Array.from(mark);
  for (let x = 0; x < w; x++) m[x] = m[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) m[y * w] = m[y * w + w - 1] = 0;
  let live = [];
  for (let i = 0; i < w * h; i++) if (m[i]) live.push(i);
  for (let round = 0, changed = true; changed && round < 60; round++) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const off = [];
      for (const i of live) {
        const p = [m[i - w], m[i - w + 1], m[i + 1], m[i + w + 1], m[i + w], m[i + w - 1], m[i - 1], m[i - w - 1]];
        const n = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + p[7];
        if (n < 2 || n > 6) continue;
        let turns = 0;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) turns++;
        if (turns !== 1) continue;
        if (pass ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue;
        off.push(i);
      }
      for (const i of off) m[i] = 0;
      if (off.length) (changed = true), (live = live.filter((i) => m[i]));
    }
  }
  return m;
}

/** Walks along thinned lines, straight on at crossings, as a pen would. */
function walk(skeleton, w) {
  const m = Uint8Array.from(skeleton), around = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1], lines = [];
  const next = (i) => around.filter((d) => m[i + d]);
  const follow = (start) => {
    const line = [start];
    m[start] = 0;
    for (let at = start; ; ) {
      const ways = next(at);
      if (!ways.length) return line;
      const back = line[Math.max(0, line.length - 7)], dx = (at % w) - (back % w), dy = ((at / w) | 0) - ((back / w) | 0), len = Math.hypot(dx, dy) || 1;
      let best = ways[0], top = -Infinity;
      for (const d of ways) {
        const j = at + d, ex = (j % w) - (at % w), ey = ((j / w) | 0) - ((at / w) | 0), s = (dx * ex + dy * ey) / len / Math.hypot(ex, ey) - (Math.abs(ex) + Math.abs(ey) > 1 ? 0.01 : 0);
        if (s > top) (top = s), (best = d);
      }
      if (line.length > 6 && top < -0.35) return line; // a turn on the spot is another line
      at += best;
      m[at] = 0;
      line.push(at);
    }
  };
  const ends = [];
  for (let i = 0; i < m.length; i++) if (m[i] && next(i).length === 1) ends.push(i);
  for (const i of ends) if (m[i]) lines.push(follow(i));
  for (let i = 0; i < m.length; i++) if (m[i]) {
    const one = follow(i);
    // A loop, or a line begun in its middle: the other half belongs to it.
    const rest = next(i).length ? follow(i + next(i)[0]) : [];
    const loop = one.length > 8 && Math.hypot((one[0] % w) - (one.at(-1) % w), ((one[0] / w) | 0) - ((one.at(-1) / w) | 0)) < 3;
    lines.push(rest.length ? rest.reverse().concat(one) : loop ? one.concat(one[0]) : one);
  }
  return lines;
}

function lineStrokes(p, art, k) {
  const { w, h } = p, bones = thin(art.mark, w, h), deep = depth(art.mark, w, h);
  const shortest = Math.max(4, art.thick * 1.3);
  // A dot by itself is meant; a crumb left beside a line at a bend is not.
  const crumb = (l) => l.some((i) => [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1].some((d) => bones[i + d] && !l.includes(i + d)));
  let lines = walk(bones, w).filter((l) => l.length >= shortest || (l.length <= 3 && !crumb(l))).map((l) => {
    let c = [0, 0, 0], wide = 0;
    for (const i of l) (c = [c[0] + p.L[i], c[1] + p.A[i], c[2] + p.B[i]]), (wide += deep[i]);
    const pts = [], half = 2;
    for (let i = 0; i < l.length; i++) {
      let x = 0, y = 0, n = 0;
      const r = Math.min(half, i, l.length - 1 - i);
      for (let j = i - r; j <= i + r; j++) (x += l[j] % w), (y += (l[j] / w) | 0), n++;
      pts.push(x / n + 0.5, y / n + 0.5);
    }
    return { pts, len: l.length, wide: Math.max(1, (2 * wide) / l.length + 0.7), color: tint(c.map((v) => v / l.length)) };
  });
  lines = lines.map((l) => ({ ...l, pts: simplify(l.pts, 0.55, false), x: l.pts[0], y: l.pts[1] }));
  // The long lines first, then the small ones, always going on nearby.
  const long = Math.max(w, h) * 0.12, out = [];
  for (const some of [lines.filter((l) => l.len >= long), lines.filter((l) => l.len < long)]) {
    let at = [w * 0.4, h * 0.3];
    while (some.length) {
      let best = 0, d = Infinity;
      some.forEach((l, i) => { const e = Math.hypot(l.pts[0] - at[0], l.pts[1] - at[1]), f = Math.hypot(l.pts.at(-2) - at[0], l.pts.at(-1) - at[1]); if (Math.min(e, f) < d) (d = Math.min(e, f)), (best = i), (l.turned = f < e); });
      const l = some.splice(best, 1)[0];
      if (l.turned) { const r = []; for (let i = l.pts.length - 2; i >= 0; i -= 2) r.push(l.pts[i], l.pts[i + 1]); l.pts = r; }
      at = l.pts.slice(-2);
      out.push({ d: l.pts.length < 4 ? `M${r1(l.pts[0] * k)} ${r1(l.pts[1] * k)}l0.1 0` : curve(l.pts, false, k), color: l.color, width: r1(l.wide * k), pts: l.pts.map((v) => v * k) });
    }
  }
  return out;
}
/** Solid spots such as eyes have no middle line to follow: they are gone round and filled in. Takes them out of the lines. */
function filledSpots(art, { w, h, k }, gap) {
  const { mark } = art, id = new Int32Array(w * h).fill(-1), out = [];
  let me = 0;
  for (let i = 0; i < mark.length; i++) {
    if (!mark[i] || id[i] >= 0) continue;
    const px = [i];
    id[i] = me;
    for (let q = 0; q < px.length; q++) for (const j of [px[q] - 1, px[q] + 1, px[q] - w, px[q] + w]) if (mark[j] && id[j] < 0 && Math.abs((j % w) - (px[q] % w)) < 2) (id[j] = me), px.push(j);
    const loops = px.length > art.thick * art.thick * 2.5 && px.length < w * h * 0.02 ? outlines(px, me, id, w, h) : [];
    const around = loops.reduce((n, l) => n + l.points.length / 2, 0);
    if (around && (2 * px.length) / around > art.thick * 0.8 && loops.length < 4 && px.length > Math.abs(loops[0].area) * 0.7) {
      for (const j of px) mark[j] = 0;
      const edge = simplify(smoothed(loops[0].points, 1), 0.7, true), full = (p) => ({ d: '', color: '#000000', width: r1(gap * k), pts: p.map((v) => v * k) });
      out.push(full(edge.concat(edge.slice(0, 2))), ...toAndFro(px, me, id, w, h, gap).map(full));
    }
    me++;
  }
  return out;
}
const tint = ([l, a, b]) => hex(...unlab(l, a, b));

// ------------------------------------------------------------ all together ---
/**
 * @param image { data: RGBA bytes, width, height }
 * @param options lines true to take only the dark lines, false to look for shapes, else it decides; colours, most (shapes), size (pixels looked at), brush false for shapes only, points to keep the plain points as well
 */
function trace(image, { colours = 18, most = 700, size = 460, brush = true, hatch = 0, lines, inks = null } = {}) {
  const small = shrink(image, size);
  let p = planes(small);
  const art = lines === false ? null : isLineArt(planes(shrink(image, Math.max(size, 760))), lines === true);
  if (art) {
    const big = shrink(image, Math.max(size, 760));
    if (hatch) return { width: image.width, height: image.height, kind: 'lines', strokes: filledSpots(art, big, hatch / big.k).concat(lineStrokes(planes(big), art, big.k)), paper: null };
    return { width: image.width, height: image.height, kind: 'lines', strokes: lineStrokes(planes(big), art, big.k), paper: art.night ? paperOf(p) : null };
  }
  const grain = noise(p), { w, h } = p, k = small.k;
  if (grain > 0.012) p = calm(p, grain > 0.05 ? 3 : 2);
  const set = inks ? fewInks(p, inks, colours) : palette(p, colours);
  const rough = grain > 0.012 ? 2 : 0;
  const { id, list } = regions(settle(label(p, set), w, h, rough), p, Math.max(6, (w * h) / 9000), most);
  const deep = brush ? depth(id, w, h) : null;
  const shapes = [];
  list.forEach((r, me) => {
    if (!r) return;
    const loops = outlines(r.px, me, id, w, h);
    if (!loops.length) return;
    const mean = r.sum.map((v) => v / r.px.length), around = loops.reduce((n, l) => n + l.points.length / 2, 0), thick = (2 * r.px.length) / around;
    const whole = Math.abs(loops[0].area);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (const i of r.px) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const late = thick < 5 && whole > r.px.length * 1.5 || (thick < 4 && mean[0] < 0.4) ? 1 : mean[0] > 0.86 && whole < w * h * 0.004 ? 2 : 0;
    shapes.push({ me, r, loops, whole, mean, thick, late, box: [x0, y0, x1, y1], c: [(x0 + x1) / 2, (y0 + y1) / 2] });
  });

  // First all that lies underneath, larger before smaller and one thing after the
  // other where it can be; then the dark lines, and the lights at the very end.
  const strokes = brush ? pencil(shapes, id, w, h, k) : [], holds = (a, b) => a.box[0] <= b.box[0] && a.box[1] <= b.box[1] && a.box[2] >= b.box[2] && a.box[3] >= b.box[3];
  for (const late of [0, 1, 2]) {
    const rest = shapes.filter((s) => s.late === late).sort((a, b) => b.whole - a.whole);
    let at = [w / 2, 0];
    while (rest.length) {
      const level = rest[0].whole * 0.3, some = [];
      while (rest.length && (rest[0].whole >= level || some.length < 3)) some.push(rest.shift());
      while (some.length) {
        let best = 0, d = Infinity;
        for (let i = 0; i < some.length; i++) {
          const e = Math.hypot(some[i].c[0] - at[0], some[i].c[1] - at[1]);
          if (e < d && !some.slice(0, i).some((o) => holds(o, some[i]))) (d = e), (best = i);
        }
        const s = some.splice(best, 1)[0];
        at = s.c;
        strokes.push(...paintShape(s, { id, deep, w, h, k, brush, late, rough, hatch: hatch / k }));
      }
    }
  }
  return { width: image.width, height: image.height, kind: 'shapes', strokes, colours: set.map(tint) };
}

function paperOf(p) {
  const set = palette(p, 2);
  return set.length ? tint(set[0]) : null;
}

function paintShape(s, { id, deep, w, h, k, brush, late, rough, hatch }) {
  const out = [], color = tint(s.mean), whole = w * h;
  if (brush && !late && s.r.px.length > whole * 0.008) {
    const width = Math.max(5, Math.min(Math.max(w, h) * 0.075, Math.sqrt(s.r.px.length) / 4.5));
    brushIn(s.r.px, s.me, id, deep, w, h, width).slice(0, 24).forEach((p, i) => {
      // Each stroke of the brush holds a little more or less paint.
      const c = tint([s.mean[0] + (i % 2 ? 0.012 : -0.01), s.mean[1], s.mean[2]]);
      out.push({ d: curve(p.map((v) => v + 0.5), false, k), color: c, width: r1(width * k * 0.94), pts: p.map((v) => (v + 0.5) * k), brush: true });
    });
  }
  // Shaded with a felt-tip of a fixed width instead: every part that is wide enough for it.
  // Small dark things, eyes above all, are filled in solid.
  const solid = s.mean[0] < 0.42 && s.r.px.length < whole * 0.012, gap = solid ? hatch * 0.42 : hatch;
  if (hatch && s.thick > gap * 0.5) for (const p of toAndFro(s.r.px, s.me, id, w, h, gap)) out.push({ d: '', color, width: gap * k, solid, pts: p.map((v) => (v + 0.5) * k), brush: true, shape: s.me, size: s.r.px.length / whole });
  const eps = s.whole > whole * 0.02 ? 0.95 : 0.7;
  // Dark lines keep their openings; under everything else the holes are painted over later.
  const loops = late ? s.loops : s.loops.filter((l) => l.area > 0).slice(0, 1);
  const fitted = loops.map((l) => simplify(smoothed(l.points, s.whole > whole * 0.004 ? 1 + rough : rough ? 1 : 0), eps, true)).filter((l) => l.length >= 6);
  if (fitted.length) out.push({ d: fitted.map((l) => curve(l, true, k)).join(''), color, width: r1(Math.max(0.6, 1.1 * k)), fill: color, pts: fitted[0].map((v) => v * k), size: s.r.px.length / whole, shape: s.me });
  return out;
}

/** How long a hand should take: enough to follow, never a wait. */
const timeFor = (traced) => Math.round(Math.max(2800, Math.min(8000, 2000 + traced.strokes.length * 11)));

const BASE_COLUMNS = 16;
/**
 * What lies under the strokes while a picture is painted: its colours as a few soft patches, or the plain paper of a line drawing.
 * Without it the white of the board shines through between the strokes until the very end.
 * @returns { w, h, colors: ['#rrggbb', ...] } row by row, or null for a picture without a background
 */
function base({ data, width, height }, kind = 'shapes') {
  const w = kind === 'lines' ? 1 : BASE_COLUMNS, h = kind === 'lines' ? 1 : Math.max(4, Math.min(32, Math.round((w * height) / width)));
  const step = Math.max(1, Math.floor(Math.min(width, height) / 160)), sums = Array.from({ length: w * h }, () => [0, 0, 0, 0]), often = new Map();
  let clear = 0, all = 0;
  for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) {
    const i = (y * width + x) * 4, rgb = [data[i], data[i + 1], data[i + 2]];
    all++;
    if (data[i + 3] < 200) { clear++; continue; }
    let sum = sums[Math.floor((y * h) / height) * w + Math.floor((x * w) / width)];
    if (kind === 'lines') {
      const key = (rgb[0] >> 4) * 256 + (rgb[1] >> 4) * 16 + (rgb[2] >> 4);
      sum = often.get(key) || often.set(key, [0, 0, 0, 0]).get(key);
    }
    rgb.forEach((v, c) => (sum[c] += v));
    sum[3]++;
  }
  if (clear > all * 0.02) return null;
  const list = kind === 'lines' ? [[...often.values()].sort((a, b) => b[3] - a[3])[0]] : sums;
  return list.every((s) => s?.[3]) ? { w, h, colors: list.map(([r, g, b, n]) => `#${[r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}`) } : null;
}

module.exports = { base, trace, timeFor, simplify, curve, shrink, planes, calm, palette, noise, thin, walk, label, settle, regions, outlines, smoothed, isLineArt, lineStrokes, pencil };
