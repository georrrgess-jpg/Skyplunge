'use strict';
// Drawings that are made of plain shapes and stay within their area: for the first page, for a side without a photograph, for
// pages between. They take the colours of the theme, differ from deck to deck (`seed`), and can be taken apart in PowerPoint.

/** The same words give the same drawing, so that a small change of the text does not change the look. */
function dice(seed) {
  let n = 2166136261;
  for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return () => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
}
const r1 = (n) => Math.round(n * 10) / 10;

/** Each: (box { x, y, w, h }, put(d in points of the box, { fill, line, wide }), rnd, colours of that ground) */
const ART = {
  /** Quarter rounds, halves, dots and bars in a strict grid. */
  tiles({ w, h }, put, rnd, c) {
    const s = w / Math.max(2, Math.round(w / Math.min(w, h) * 3)), nx = Math.round(w / s), ny = Math.ceil(h / s - 0.02), colors = [c.a1, c.a2, c.a3, c.a4, c.light], top = h - ny * s;
    let before = -1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * s, y = Math.max(0, top + j * s), t = top + (j + 1) * s - y;
      let k = Math.floor(rnd() * colors.length);
      if (k === before) k = (k + 1) % colors.length;
      before = k;
      const fill = colors[k], kind = t < s * 0.98 ? 3 : Math.floor(rnd() * 7), turn = Math.floor(rnd() * 4), X = x + s, Y = y + t;
      if (kind <= 1) put([`M${x} ${y}H${X}A${s} ${s} 0 0 1 ${x} ${Y}Z`, `M${X} ${y}V${Y}A${s} ${s} 0 0 1 ${x} ${y}Z`, `M${X} ${Y}H${x}A${s} ${s} 0 0 1 ${X} ${y}Z`, `M${x} ${Y}V${y}A${s} ${s} 0 0 1 ${X} ${Y}Z`][turn], { fill });
      else if (kind === 2) put([`M${x} ${y}H${X}A${s / 2} ${s / 2} 0 0 1 ${x} ${y}Z`, `M${x} ${Y}A${s / 2} ${s / 2} 0 0 1 ${X} ${Y}Z`, `M${x} ${y}A${s / 2} ${s / 2} 0 0 1 ${x} ${Y}Z`, `M${X} ${y}V${Y}A${s / 2} ${s / 2} 0 0 1 ${X} ${y}Z`][turn], { fill });
      else if (kind === 3) put(`M${x} ${y}H${X}V${Y}H${x}Z`, { fill });
      else if (kind === 4) put(`M${x + s * 0.2} ${y + s / 2}A${s * 0.3} ${s * 0.3} 0 1 1 ${x + s * 0.8} ${y + s / 2}A${s * 0.3} ${s * 0.3} 0 1 1 ${x + s * 0.2} ${y + s / 2}Z`, { fill });
      else if (kind === 5) put([`M${x} ${y}H${X}L${x} ${Y}Z`, `M${X} ${y}V${Y}L${x} ${y}Z`][turn % 2], { fill });
    }
  },
  /** Mountains, the nearer the darker. */
  peaks({ w, h }, put, rnd, c) {
    const R = Math.min(w, h) * 0.12, sx = w * (0.56 + rnd() * 0.2), sy = h * 0.27;
    put(`M${sx - R} ${sy}A${R} ${R} 0 1 1 ${sx + R} ${sy}A${R} ${R} 0 1 1 ${sx - R} ${sy}Z`, { fill: c.a2 });
    [[0.5, 0.13, c.a3, 0.45], [0.64, 0.12, c.a1, 0.75], [0.8, 0.1, c.a1, 1]].forEach(([base, high, col, alpha], layer) => {
      const n = 4 + layer, pts = Array.from({ length: n * 2 + 1 }, (_, i) => [(i / (n * 2)) * w, h * (base + (i % 2 ? -high * (0.5 + rnd()) : high * 0.35 * rnd()))]);
      put(`M0 ${h}${pts.map(([x, y]) => `L${r1(x)} ${r1(Math.min(h, y))}`).join('')}L${w} ${h}Z`, { fill: { ...col, alpha } });
    });
  },
  /** Long swells, filled, one before the other. */
  waves({ w, h }, put, rnd, c) {
    const from = rnd() * 6, curve = (base, high, shift) => Array.from({ length: 5 }, (_, i) => [w * i / 4, base + high * Math.sin(shift + i * 1.55)]);
    [[0.34, c.a3, 0.55], [0.5, c.a1, 0.75], [0.66, c.a1, 1], [0.83, c.a2, 1]].forEach(([base, col, alpha], k) => {
      const p = curve(h * base, h * 0.055, from + k * 1.3), d = [`M0 ${h}L0 ${r1(p[0][1])}`];
      for (let i = 1; i < p.length; i++) { const mx = (p[i][0] + p[i - 1][0]) / 2; d.push(`C${r1(mx)} ${r1(p[i - 1][1])} ${r1(mx)} ${r1(p[i][1])} ${r1(p[i][0])} ${r1(p[i][1])}`); }
      put(`${d.join('')}L${w} ${h}Z`, { fill: { ...col, alpha } });
    });
  },
  /** A low sun over a calm sea. */
  sea({ w, h }, put, rnd, c) {
    const R = Math.min(w, h) * 0.3, sx = w * (0.62 + rnd() * 0.14), sy = h * 0.6;
    put(`M${sx - R} ${sy}A${R} ${R} 0 0 1 ${sx + R} ${sy}Z`, { fill: c.a2 });
    put(`M0 ${sy}H${w}V${h}H0Z`, { fill: c.a1 });
    for (let i = 0; i < 5; i++) { const y = sy + (h - sy) * (0.14 + i * 0.18), half = R * (0.95 - i * 0.15) * (0.8 + rnd() * 0.4), t = Math.max(1.5, h * 0.011); put(`M${r1(sx - half)} ${r1(y)}H${r1(sx + half)}V${r1(y + t)}H${r1(sx - half)}Z`, { fill: { ...c.a3, alpha: 0.9 } }); }
  },
  /** Rings around a point outside the middle, like something that sends. */
  rings({ w, h }, put, rnd, c) {
    const R = Math.min(w, h) * 0.46, x = w - R - w * 0.04, y = h * 0.5;
    [1, 0.8, 0.6, 0.4].forEach((k, i) => put(`M${r1(x - R * k)} ${y}A${r1(R * k)} ${r1(R * k)} 0 1 1 ${r1(x + R * k)} ${y}A${r1(R * k)} ${r1(R * k)} 0 1 1 ${r1(x - R * k)} ${y}Z`, { line: { ...c.a1, alpha: 0.35 + i * 0.2 }, wide: 1.5 }));
    put(`M${r1(x - R * 0.2)} ${y}A${r1(R * 0.2)} ${r1(R * 0.2)} 0 1 1 ${r1(x + R * 0.2)} ${y}A${r1(R * 0.2)} ${r1(R * 0.2)} 0 1 1 ${r1(x - R * 0.2)} ${y}Z`, { fill: c.a1 });
    [1, 0.8, 0.6].forEach((k, i) => { const a = rnd() * 2 + i * 2.1, r = R * (0.045 - i * 0.006), px = x + R * k * Math.cos(a) * 0.999, py = y + R * k * Math.sin(a) * 0.999, X = Math.min(w - r, Math.max(r, px)), Y = Math.min(h - r, Math.max(r, py)); put(`M${r1(X - r)} ${r1(Y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(X + r)} ${r1(Y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(X - r)} ${r1(Y)}Z`, { fill: [c.a2, c.a3, c.a4][i] }); });
  },
  /** Dots that grow along a slope. */
  field({ w, h }, put, rnd, c) {
    const s = Math.max(20, Math.min(w, h) / 9), nx = Math.floor(w / s), ny = Math.floor(h / s), ox = (w - nx * s) / 2, oy = (h - ny * s) / 2, turn = rnd() * 3;
    const all = [[], []];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = 0.5 + 0.5 * Math.sin(i * (5.2 / nx) + turn + Math.sin(j * (3.4 / ny) + turn) * 1.4), r = s * (0.07 + 0.36 * v * v), x = ox + (i + 0.5) * s, y = oy + (j + 0.5) * s;
      all[v > 0.93 ? 1 : 0].push(`M${r1(x - r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(x + r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(x - r)} ${r1(y)}Z`);
    }
    put(all[0].join(''), { fill: c.a1 });
    if (all[1].length) put(all[1].join(''), { fill: c.a2 });
  },
  /** The lines of a map. */
  contours({ w, h }, put, rnd, c) {
    const n = 11, a = rnd() * 6;
    for (let k = 0; k < n; k++) {
      const base = h * (0.08 + 0.84 * k / (n - 1)), p = Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [w * u, Math.max(2, Math.min(h - 2, base + h * 0.1 * Math.sin(a + u * 5 + k * 0.32) * Math.sin(Math.PI * (0.15 + 0.7 * k / n))))]; });
      let d = `M0 ${r1(p[0][1])}`;
      for (let i = 1; i < p.length; i++) { const mx = (p[i][0] + p[i - 1][0]) / 2; d += `C${r1(mx)} ${r1(p[i - 1][1])} ${r1(mx)} ${r1(p[i][1])} ${r1(p[i][0])} ${r1(p[i][1])}`; }
      put(d, { line: k === 6 ? c.a2 : { ...c.a1, alpha: 0.45 + 0.05 * k }, wide: k === 6 ? 3 : 1.5 });
    }
  },
  /** Large arches that lean on each other. */
  arcs({ w, h }, put, rnd, c) {
    const s = Math.min(w, h * 0.75), cols = [c.a1, c.a2, c.a3, c.a4], from = Math.floor(rnd() * 2);
    [1, 0.74, 0.5, 0.27].forEach((k, i) => put(`M${r1(w - s * k)} ${h}V${r1(h - s * k * 0.62)}A${r1(s * k / 2)} ${r1(s * k / 2)} 0 0 1 ${r1(w)} ${r1(h - s * k * 0.62)}V${h}Z`, { fill: cols[(i + from) % 4] }));
  },
  /** Bars of a city or of a measurement. */
  blocks({ w, h }, put, rnd, c) {
    const n = Math.max(4, Math.round(w / 46)), g = w / n, marked = Math.floor(n * (0.45 + rnd() * 0.4));
    for (let i = 0; i < n; i++) { const t = h * (0.16 + 0.55 * (i / n) + 0.24 * rnd()); put(`M${r1(i * g)} ${r1(h - t)}H${r1((i + 1) * g - g * 0.22)}V${h}H${r1(i * g)}Z`, { fill: i === marked ? c.a1 : { ...c.ink, alpha: 0.16 + 0.5 * (i / n) } }); }
  },
  /** Points that belong together. */
  net({ w, h }, put, rnd, c) {
    const n = 13, p = Array.from({ length: n }, (_, i) => [w * (0.08 + 0.84 * ((i * 0.618) % 1)), h * (0.08 + 0.84 * ((i + 0.5) / n))]), lines = [];
    p.forEach(([x, y], i) => p.map(([a, b], k) => [Math.hypot(a - x, b - y), k]).filter(([, k]) => k > i).sort((q, z) => q[0] - z[0]).slice(0, 2).forEach(([, k]) => lines.push(`M${r1(x)} ${r1(y)}L${r1(p[k][0])} ${r1(p[k][1])}`)));
    put(lines.join(''), { line: { ...c.ink, alpha: 0.4 }, wide: 1.25 });
    p.forEach(([x, y], i) => { const r = Math.min(w, h) * (0.016 + 0.032 * rnd()); put(`M${r1(x - r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(x + r)} ${r1(y)}A${r1(r)} ${r1(r)} 0 1 1 ${r1(x - r)} ${r1(y)}Z`, { fill: [c.a1, c.a1, c.a2, c.a3][i % 4] }); });
  },
};

module.exports = { ART, dice };
