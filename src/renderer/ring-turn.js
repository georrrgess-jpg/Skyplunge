// Which place of the ring lies where: for the hand in ../main/ring/turn.js, and for the page that draws it.
export const PLACES = 6;
export const NEAR = 26; // so far from the middle nothing is chosen yet
const STEP = 360 / PLACES;

/** Which place lies in this direction: 0 is up, then clockwise. -1 near the middle. */
export function placeAt(dx, dy, near = NEAR) {
  if (Math.hypot(dx, dy) < near) return -1;
  const turn = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 up, 90 right
  return Math.round(((turn + 360) % 360) / STEP) % PLACES;
}
/** The middle of a place, for drawing: { x, y } at this distance. */
export function spot(i, far) {
  const a = (i * STEP * Math.PI) / 180;
  return { x: Math.sin(a) * far, y: -Math.cos(a) * far };
}

/** The arrow keys go to the place in their direction, and round the ring from there; Home and End to the first and last. */
export function step(place, key) {
  const dirs = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }, d = dirs[key];
  if (key === 'Home') return 0;
  if (key === 'End') return PLACES - 1;
  if (!d) return place;
  if (place < 0) return { ArrowUp: 0, ArrowRight: 1, ArrowDown: 3, ArrowLeft: 5 }[key];
  // The neighbour that lies more in that direction; at the end of the way, the same place again.
  const here = spot(place, 1), along = (q) => (q.x - here.x) * d[0] + (q.y - here.y) * d[1];
  const next = [(place + 1) % PLACES, (place + PLACES - 1) % PLACES].map((i) => ({ i, a: along(spot(i, 1)) })).sort((a, b) => b.a - a.a)[0];
  return next.a > 0.1 ? next.i : place;
}
