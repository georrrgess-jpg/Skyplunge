'use strict';
// Finds places for labels next to points, so that they cover neither points nor each other.

const cover = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * @param points [{ x, y, r, w, h }] a point and the size of its label  @param area { x, y, w, h } to stay in  @param solid other boxes in the way
 * @returns for each point the box { x, y, w, h, a } of its label, `a` being the side its words start from
 */
function labelSpots(points, area, solid = []) {
  const options = points.map((p) => {
    const r = p.r + 5, { x, y, w, h } = p;
    const at = (bx, by, a, cost) => ({ x: bx, y: by, w, h, a, cost });
    return [
      at(x + r, y - h / 2, 'start', 0), at(x - w / 2, y - r - h, 'middle', 1), at(x - r - w, y - h / 2, 'end', 1.5), at(x - w / 2, y + r, 'middle', 1.5),
      at(x + r * 0.7, y - r * 0.7 - h, 'start', 2), at(x + r * 0.7, y + r * 0.7, 'start', 2.4), at(x - r * 0.7 - w, y - r * 0.7 - h, 'end', 2.6), at(x - r * 0.7 - w, y + r * 0.7, 'end', 2.8),
      at(x + r + 3, y - h * 1.4, 'start', 3), at(x + r + 3, y + h * 0.4, 'start', 3.2),
      at(x - w * 0.8, y - r - h, 'end', 3.4), at(x - w * 0.8, y + r, 'end', 3.6), at(x - w * 0.2, y + r, 'start', 3.6), at(x - w * 0.2, y - r - h, 'start', 3.4),
    ];
  });
  const dots = points.map((p) => ({ x: p.x - p.r - 2, y: p.y - p.r - 2, w: p.r * 2 + 4, h: p.r * 2 + 4 }));
  const pick = options.map((o) => o[0]);
  const price = (o, i) => {
    let c = o.cost * 6 + (o.w * o.h - cover(o, area)) * 4;
    dots.forEach((d) => (c += cover(o, d) * 3));
    solid.forEach((d) => (c += cover(o, d) * 3));
    pick.forEach((q, j) => j !== i && (c += cover(o, q) * 3));
    return c;
  };
  for (let round = 0; round < 6; round++) {
    let moved = false;
    options.forEach((list, i) => {
      const best = list.map((o) => [price(o, i), o]).sort((a, b) => a[0] - b[0])[0][1];
      if (best !== pick[i]) (pick[i] = best), (moved = true);
    });
    if (!moved) break;
  }
  // Two that stand in each other's way, neither of which finds a better place alone, look for one together.
  for (let i = 0; i < pick.length; i++) {
    for (let j = i + 1; j < pick.length; j++) {
      if (!cover(pick[i], pick[j])) continue;
      const both = () => price(pick[i], i) + price(pick[j], j);
      let best = [both(), pick[i], pick[j]];
      for (const a of options[i]) for (const b of options[j]) {
        (pick[i] = a), (pick[j] = b);
        const c = both();
        if (c < best[0] - 0.01) best = [c, a, b];
      }
      [, pick[i], pick[j]] = best;
    }
  }
  return pick;
}

module.exports = { labelSpots, cover };
