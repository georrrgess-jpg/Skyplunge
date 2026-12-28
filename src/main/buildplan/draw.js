'use strict';
// A build plan as line drawings, for paper: each step as one sees it in the leaflet of a furniture shop, and the boards with
// the pieces on them. Made of the measures alone, so that they are sharp in print and need no graphics card.
const { turnBy, out: turned } = require('../holo/measure');
const { roomOf } = require('./bench');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const C = Math.cos(Math.PI / 6), S = 0.5;
/** Seen from the front right and above. @returns [x to the right, y down] */
const seen = ([x, y, z]) => [(x - z) * C * 0.98, (x + z) * S * 0.86 - y];
const AX = { x: 0, y: 1, z: 2 };
const EYE = [1, 0.95, 1];

/** Which way the length, width and thickness of a piece go in space, as a turn */
function lieOf(lie) {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  [...lie].forEach((a, i) => (m[AX[a]][i] = 1));
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  if (det < 0) for (const r of m) r[2] = -r[2]; // the same on both faces, so its back may as well be its front
  return m;
}
/** The faces of a piece in space: [{ at: [corners], n: which way it looks, holes }] */
function faces(p) {
  const lean = p.turn ? turnBy(p.turn) : null, place = (q) => (lean ? turned(lean, q) : q).map((v, i) => v + p.at[i]);
  const flat = p.points || [[-p.l / 2, -p.w / 2], [p.l / 2, -p.w / 2], [p.l / 2, p.w / 2], [-p.l / 2, p.w / 2]], m = lieOf(p.lie), h = p.t / 2, put = (x, y, z) => place(turned(m, [x, y, z])), way = (v) => { const q = turned(m, v); return lean ? turned(lean, q) : q; };
  let area = 0;
  flat.forEach(([x, y], i) => { const [u, v] = flat[(i + 1) % flat.length]; area += x * v - u * y; });
  const list = area > 0 ? flat : [...flat].reverse(), out = [];
  for (const z of [h, -h]) out.push({ at: list.map(([x, y]) => put(x, y, z)), n: way([0, 0, Math.sign(z)]), holes: (p.holes || []).map((q) => (Array.isArray(q[0]) ? q : Array.from({ length: 28 }, (_, i) => [q[0] + Math.cos((i / 28) * 2 * Math.PI) * q[2], q[1] + Math.sin((i / 28) * 2 * Math.PI) * q[2]])).map(([x, y]) => put(x, y, z))) });
  list.forEach(([x, y], i) => { const [u, v] = list[(i + 1) % list.length]; out.push({ at: [put(x, y, -h), put(u, v, -h), put(u, v, h), put(x, y, h)], n: way([v - y, x - u, 0]), holes: [] }); });
  return out;
}

/** From the furthest to the nearest, so that what is in front is drawn last */
function sorted(parts) {
  const rooms = parts.map(roomOf), n = parts.length, before = parts.map(() => new Set());
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j) continue;
    const [a, b] = [rooms[i], rooms[j]];
    // They only matter to each other where they cover each other in the picture.
    const box = (r) => { const q = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => seen([r[k & 1 ? 'max' : 'min'][0], r[k & 2 ? 'max' : 'min'][1], r[k & 4 ? 'max' : 'min'][2]])); return [Math.min(...q.map((v) => v[0])), Math.max(...q.map((v) => v[0])), Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[1]))]; };
    const [p, q] = [box(a), box(b)];
    if (p[1] <= q[0] || q[1] <= p[0] || p[3] <= q[2] || q[3] <= p[2]) continue;
    if ([0, 1, 2].some((k) => a.max[k] <= b.min[k] + 0.6)) before[j].add(i); // i lies behind, below or to the left of j
  }
  const done = [], left = new Set(parts.map((_, i) => i)), depth = (i) => EYE.reduce((s, e, k) => s + (e * (rooms[i].min[k] + rooms[i].max[k])) / 2, 0);
  while (left.size) {
    const free = [...left].filter((i) => ![...before[i]].some((k) => left.has(k) && !before[k].has(i)));
    const next = (free.length ? free : [...left]).sort((a, b) => depth(a) - depth(b))[0];
    left.delete(next);
    done.push(parts[next]);
  }
  return done;
}

const dotLight = (n) => { const l = Math.hypot(...n) || 1; return Math.max(0, (n[1] / l) * 0.5 + (n[2] / l) * 0.3 + (n[0] / l) * 0.12); };
/**
 * One picture of the thing.
 * @param o { upTo: the last step that is there, or none for all of it, width, dims: with its measures, tint: of what is new }
 */
function picture(plan, { upTo = Infinity, width = 520, height = 380, dims = false, tint = '#f5b13d', names = true } = {}) {
  const parts = plan.parts.filter((p) => p.step <= upTo), fresh = new Set(parts.filter((p) => p.step === upTo).map((p) => p.id)), all = plan.parts.flatMap((p) => faces(p).flatMap((f) => f.at)).map(seen);
  const pad = dims ? 58 : 26, [x0, x1, y0, y1] = [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[1]))];
  const k = Math.min((width - 2 * pad) / (x1 - x0), (height - 2 * pad) / (y1 - y0)), ox = width / 2 - (k * (x0 + x1)) / 2, oy = height / 2 - (k * (y0 + y1)) / 2;
  const at = (q) => { const [x, y] = seen(q); return [x * k + ox, y * k + oy]; }, line = (pts) => pts.map((q, i) => `${i ? 'L' : 'M'}${at(q).map((v) => v.toFixed(1)).join(' ')}`).join('') + 'Z';
  const out = [];
  for (const p of sorted(parts)) for (const f of faces(p)) {
    if (f.n.reduce((s, v, i) => s + v * EYE[i], 0) <= 1e-6) continue;
    const lit = dotLight(f.n), white = Math.round(252 - (0.5 - lit) * 42);
    const fill = p.look === 'glass' ? '#dcecf6' : fresh.has(p.id) ? mix(tint, lit) : `rgb(${white},${white},${white - 3})`;
    out.push(`<path d="${line(f.at)}${f.holes.map(line).join('')}" fill="${fill}" fill-rule="evenodd" stroke="#23262d" stroke-width="1.1" stroke-linejoin="round"/>`);
  }
  // Which piece is which: one letter for each kind that is new here
  if (names && fresh.size) {
    const told = new Set(), taken = [];
    for (const p of sorted(parts).reverse().filter((q) => fresh.has(q.id) && q.letter)) { // the nearest of its kind, which nothing covers
      if (told.has(p.letter)) continue;
      told.add(p.letter);
      const front = faces(p).filter((f) => f.n.reduce((s, v, i) => s + v * EYE[i], 0) > 0).sort((a, b) => size2(b.at.map(at)) - size2(a.at.map(at)))[0], mid = front.at.reduce((s, q) => s.map((v, i) => v + q[i] / front.at.length), [0, 0, 0]);
      let [x, y] = at(mid);
      while (taken.some(([a, b]) => Math.hypot(a - x, b - y) < 22)) y += 22;
      taken.push([x, y]);
      out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="#fff" stroke="#23262d" stroke-width="1.1"/><text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="650">${p.letter}</text>`);
    }
  }
  if (dims) {
    const rooms = plan.parts.map(roomOf), lo = [0, 1, 2].map((i) => Math.min(...rooms.map((r) => r.min[i]))), hi = [0, 1, 2].map((i) => Math.max(...rooms.map((r) => r.max[i]))), far = 22 / k, u = plan.u;
    const span = (a, b, off, text) => {
      const [p, q] = [a, b].map((v) => at(v.map((x, i) => x + off[i]))), [m, n] = [at(a), at(b)], angle = Math.abs(p[0] - q[0]) < 1 ? -90 : (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI, w = text.length * 6.6 + 10, c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      out.push(`<path d="M${m.map((v) => v.toFixed(1)).join(' ')}L${p.map((v) => v.toFixed(1)).join(' ')}M${n.map((v) => v.toFixed(1)).join(' ')}L${q.map((v) => v.toFixed(1)).join(' ')}" stroke="#9aa0ac" stroke-width="0.8" fill="none"/><path d="M${p.map((v) => v.toFixed(1)).join(' ')}L${q.map((v) => v.toFixed(1)).join(' ')}" stroke="#4a4f5a" stroke-width="1" fill="none" marker-start="url(#tick)" marker-end="url(#tick)"/><g transform="translate(${c.map((v) => v.toFixed(1)).join(' ')}) rotate(${(Math.abs(angle) > 90.5 ? angle + 180 : angle).toFixed(1)})"><rect x="${(-w / 2).toFixed(1)}" y="-9" width="${w.toFixed(1)}" height="18" fill="#fff"/><text text-anchor="middle" y="4" font-size="12" font-weight="600">${esc(text)}</text></g>`);
    };
    span([lo[0], lo[1], hi[2]], [hi[0], lo[1], hi[2]], [0, 0, far * 1.5], u.len(u.round(hi[0] - lo[0])));
    span([hi[0], lo[1], hi[2]], [hi[0], lo[1], lo[2]], [far * 1.5, 0, 0], u.len(u.round(hi[2] - lo[2])));
    span([lo[0], lo[1], hi[2]], [lo[0], hi[1], hi[2]], [-far, 0, far * 0.2], u.len(u.round(hi[1] - lo[1])));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="Onest, 'Segoe UI', sans-serif" fill="#23262d"><defs><marker id="tick" viewBox="-4 -4 8 8" markerWidth="8" markerHeight="8" orient="auto"><path d="M-2.4 2.4L2.4 -2.4" stroke="#4a4f5a" stroke-width="1.3"/></marker></defs>${out.join('')}</svg>`;
}
const size2 = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0)) / 2;
const mix = (hex, lit) => { const k = 0.82 + lit * 0.42; return `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round((parseInt(hex.slice(i, i + 2), 16) * 0.62 + 255 * 0.38) * k))).join(',')})`; };

/** A board from the shop with the pieces on it, all in one scale. @param o { long: how long the longest of all boards is, in mm, width: of the picture, dark } */
function board(b, plan, { long, width = 640, dark = false } = {}) {
  const [L, W] = b.size, k = width / long, stick = b.stock === 'stick', high = Math.max(W * k, stick ? 22 : 24), u = plan.u, w = L * k;
  const ink = dark ? '#f6f5f2' : '#23262d', quiet = dark ? 'rgba(255,255,255,0.4)' : '#8b909b', wood = plan.wood.colour, id = `off${Math.round(L)}x${Math.round(W)}${dark ? 'd' : ''}`, out = [`<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V7" stroke="${quiet}" stroke-width="0.8" opacity="0.7"/></pattern></defs><rect x="0.5" y="0.5" width="${(w - 1).toFixed(1)}" height="${(high - 1).toFixed(1)}" rx="3" fill="url(#${id})" stroke="${quiet}"/>`];
  for (const p of b.placed) {
    const [x, y, l, h] = [p.x * k, stick ? 0 : p.y * k, p.l * k, stick ? high : p.w * k], small = Math.min(l, h), text = `${u.inches ? `${u.fraction(p.l / 25.4)} × ${u.fraction(p.w / 25.4)}` : `${Number((p.l / 10).toFixed(1))} × ${Number((p.w / 10).toFixed(1))}`}`, up = h > l * 1.3 && h > 60;
    out.push(`<g><rect x="${(x + 0.5).toFixed(1)}" y="${(y + 0.5).toFixed(1)}" width="${Math.max(1, l - 1).toFixed(1)}" height="${Math.max(1, h - 1).toFixed(1)}" rx="2" fill="${wood}" fill-opacity="${dark ? 0.9 : 0.62}" stroke="${dark ? '#15161c' : '#23262d'}" stroke-width="1"/>`);
    const cx = x + l / 2, cy = y + h / 2;
    if (small >= 7) out.push(`<text x="${cx.toFixed(1)}" y="${(cy + (small > 40 && !up && l > text.length * 6 ? -3 : small > 12 ? 4.5 : small * 0.36)).toFixed(1)}" text-anchor="middle" font-size="${small > 24 ? 14 : Math.min(11, small + 1).toFixed(0)}" font-weight="700" fill="#1b1c20">${p.letter}</text>`);
    if (small > 40 && l > text.length * 6) out.push(`<text x="${cx.toFixed(1)}" y="${(cy + 13).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="#1b1c20">${text}</text>`);
    out.push('</g>');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(high)}" width="${Math.ceil(w)}" height="${Math.ceil(high)}" font-family="Onest, 'Segoe UI', sans-serif" fill="${ink}">${out.join('')}</svg>`;
}

module.exports = { picture, board, faces, lieOf, sorted, esc };
