'use strict';
// Work on flat outlines: which contour is a hole in which, and cutting a face into triangles. Every point of an outline is
// used and none is added, so that faces which share an edge still share it afterwards: that is what keeps a solid closed.

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; return s / 2; };
function within([x, y], ring) {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) is = !is;
  }
  return is;
}

/**
 * Follows directed edges to closed rings, the inside on their left. Where rings touch in a point they are kept apart.
 * @param edges [[from, to], …] as numbers of points  @param at number => [x, y]
 */
function rings(edges, at) {
  const out = new Map();
  for (const [a, b] of edges) (out.get(a) || out.set(a, []).get(a)).push(b);
  const found = [];
  for (const [start, nexts] of out) while (nexts.length) {
    const ring = [start];
    let from = start, to = nexts.pop();
    while (to !== start || ring.length > 1e6) {
      ring.push(to);
      const all = out.get(to);
      if (!all?.length) return null; // not closed
      let pick = 0;
      if (all.length > 1) {
        const p = at(to), q = at(from), back = Math.atan2(q[1] - p[1], q[0] - p[0]);
        let best = Infinity;
        all.forEach((n, i) => { const r = at(n), turn = (((back - Math.atan2(r[1] - p[1], r[0] - p[0])) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI; if (turn < best) (best = turn), (pick = i); });
      }
      from = to;
      to = all.splice(pick, 1)[0];
    }
    // A ring that comes through one of its points twice is taken apart there.
    const seen = new Map();
    let line = [];
    for (const v of ring) {
      if (seen.has(v)) { const cut = line.splice(seen.get(v)); for (const c of cut) seen.delete(c); if (cut.length > 2) found.push(cut); }
      seen.set(v, line.length);
      line.push(v);
    }
    if (line.length > 2) found.push(line);
  }
  return found;
}

/** Rings as faces: [{ outer, holes }] */
function nest(list, at) {
  const all = list.map((ring) => { const p = ring.map(at); return { ring, p, a: area(p) }; });
  const outer = all.filter((r) => r.a > 0).sort((x, y) => x.a - y.a), faces = outer.map((r) => ({ outer: r.ring, holes: [] }));
  for (const h of all.filter((r) => r.a <= 0)) {
    // A point of the hole may lie on the outline as well, so the middle of an edge, moved a little into the hole, is asked.
    const i = outer.findIndex((o) => o.a >= -h.a - 1e-9 && h.p.every(([x, y], k) => { const [bx, by] = h.p[(k + 1) % h.p.length]; return k > 2 || within([(x + bx) / 2 + (by - y) * 1e-7, (y + by) / 2 - (bx - x) * 1e-7], o.p); }));
    if (i >= 0) faces[i].holes.push(h.ring);
  }
  return faces;
}

const inside = (p, a, b, c, e) => cross(a, b, p) >= -e && cross(b, c, p) >= -e && cross(c, a, p) >= -e;
const same = (p, q) => p[0] === q[0] && p[1] === q[1];

/** @returns triangles as [a, b, c], counter-clockwise. All points of the rings are corners of some triangle. */
function triangles({ outer, holes }, at) {
  let line = outer.map((id) => ({ id, p: at(id) }));
  // Each hole is joined to what is outside it by a cut there and back, the one farthest to the right first.
  for (const h of holes.map((ring) => { const q = ring.map((id) => ({ id, p: at(id) })); let k = 0; q.forEach((v, i) => { if (v.p[0] > q[k].p[0]) k = i; }); return [...q.slice(k), ...q.slice(0, k)]; }).sort((a, b) => b[0].p[0] - a[0].p[0])) {
    const [hx, hy] = h[0].p;
    let x = Infinity, m = -1;
    for (let i = 0; i < line.length; i++) {
      const a = line[i].p, b = line[(i + 1) % line.length].p;
      if (a[1] > hy === b[1] > hy && a[1] !== hy && b[1] !== hy) continue;
      if (a[1] === b[1]) continue;
      const cut = a[0] + ((hy - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
      if ((hy - a[1]) * (hy - b[1]) <= 0 && cut >= hx - 1e-9 && cut < x && b[1] >= a[1]) (x = cut), (m = a[0] > b[0] ? i : (i + 1) % line.length);
    }
    if (m < 0) m = 0;
    else { // the nearest corner that can be seen from the hole
      const M = [x, hy], P = line[m].p;
      let best = Infinity, tie = -Infinity, pick = m;
      for (let i = 0; i < line.length; i++) {
        const p = line[i].p;
        if (p[0] < hx || (!same(p, P) && !inside(p, ...(cross([hx, hy], M, P) > 0 ? [[hx, hy], M, P] : [[hx, hy], P, M]), 1e-12))) continue;
        const l = Math.abs(hy - p[1]) / Math.max(1e-12, p[0] - hx), a = line[(i - 1 + line.length) % line.length].p, b = line[(i + 1) % line.length].p;
        const sees = cross(a, p, b) >= 0 ? cross(a, p, [hx, hy]) >= 0 && cross(p, b, [hx, hy]) >= 0 : cross(a, p, [hx, hy]) >= 0 || cross(p, b, [hx, hy]) >= 0;
        if (sees && (l < best - 1e-12 || (l < best + 1e-12 && -p[0] > tie))) (best = l), (tie = -p[0]), (pick = i);
      }
      m = pick;
    }
    line = [...line.slice(0, m + 1), ...h, h[0], ...line.slice(m)];
  }
  const out = [], n = line.length;
  line = line.map((v) => ({ ...v }));
  line.forEach((v, i) => { v.next = line[(i + 1) % n]; v.prev = line[(i - 1 + n) % n]; });
  const turn = (v) => cross(v.prev.p, v.p, v.next.p), bends = new Set(line.filter((v) => turn(v) <= 0));
  const size = Math.max(1e-12, ...outer.map((id) => Math.abs(at(id)[0]) + Math.abs(at(id)[1])));
  const ear = (v, slack) => {
    const a = v.prev.p, b = v.p, c = v.next.p;
    if (cross(a, b, c) <= slack) return false;
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
    for (const q of bends) {
      const p = q.p;
      if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1 || q === v || q === v.prev || q === v.next) continue;
      if (same(p, a) || same(p, b) || same(p, c)) continue;
      if (inside(p, a, b, c, 0)) return false;
    }
    return true;
  };
  let v = line[0], left = n, tries = 0, slack = size * size * 1e-13;
  while (left > 3) {
    if (ear(v, slack) || tries > 2 * left) {
      if (tries > 2 * left) { // only thin or touching ones are left: the flattest corner goes, which changes nothing that can be seen
        let q = v, best = v;
        for (let i = 0; i < left; i++, q = q.next) if (Math.abs(turn(q)) < Math.abs(turn(best))) best = q;
        v = best;
      }
      out.push([v.prev.id, v.id, v.next.id]);
      v.prev.next = v.next; v.next.prev = v.prev;
      bends.delete(v);
      for (const q of [v.prev, v.next]) turn(q) <= 0 ? bends.add(q) : bends.delete(q);
      v = v.next.next; // leaving one out makes fans of long thin triangles rarer
      left--;
      tries = 0;
    } else { v = v.next; if (++tries === left + 1) slack = 0; }
  }
  out.push([v.prev.id, v.id, v.next.id]);
  return out;
}

module.exports = { rings, nest, triangles, area, within, cross };
