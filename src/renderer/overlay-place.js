// Where the parts of a guide stand: the light on a thing, the card beside it, the way
// the pointer takes. Only numbers go in and come out, so all of it can be tested without a window.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));

const EDGE = 16; // from the edge of the screen
const RIM = 4; // the ring itself, at the edge of the screen
const GAP = 24; // between the light and the card, with room for the beak
const BEAK = 26; // the beak stays this far from the corners of the card

/** The light around a thing: round for something small and about as wide as high, such as an icon, else with corners that follow it. It stays on the screen. */
export function lightOn({ x, y, w, h }, room = { w: Infinity, h: Infinity }) {
  const long = Math.max(w, h), short = Math.min(w, h), inside = (r) => r.x >= RIM && r.y >= RIM && r.x + r.w <= room.w - RIM && r.y + r.h <= room.h - RIM;
  if (long <= 72 && long / short < 1.35) {
    const d = Math.max(34, long * 1.22 + 10), r = { x: x + w / 2 - d / 2, y: y + h / 2 - d / 2, w: d, h: d, r: d / 2, round: true };
    if (inside(r)) return r;
  }
  const pad = long > 700 ? 4 : 8, l = Math.max(RIM, x - pad), t = Math.max(RIM, y - pad);
  const r = { x: l, y: t, w: Math.max(20, Math.min(room.w - RIM, x + w + pad) - l), h: Math.max(20, Math.min(room.h - RIM, y + h + pad) - t) };
  return { ...r, r: Math.min(18, r.w / 2, r.h / 2), round: false };
}

/**
 * The card beside the light, on the side where there is room, and its beak on the middle of the light.
 * @param r the light  @param c the card, { w, h }  @param room the screen, { w, h }, and how much of it his bar takes that hangs from the middle of the top, { bar, half }
 * @returns { x, y, side, beak } with side 'below', 'above', 'right', 'left' or 'in' where the light fills the screen,
 *   and beak: how far along that edge of the card
 */
export function cardBeside(r, c, room) {
  const { bar: BAR = 124, half = 280 } = room;
  const midX = r.x + r.w / 2, midY = r.y + r.h / 2;
  const x = clamp(midX - c.w / 2, EDGE, room.w - c.w - EDGE), y = clamp(midY - c.h / 2, EDGE, room.h - c.h - EDGE);
  const underBar = (top, left) => top < BAR && left < room.w / 2 + half && left + c.w > room.w / 2 - half;
  const flat = (side, top) => ({ x, y: top, side, beak: clamp(midX - x, BEAK, c.w - BEAK) }), tall = (side, left) => {
    const top = clear(y, left);
    return { x: left, y: top, side, beak: clamp(midY - top, BEAK, c.h - BEAK) };
  };
  const clear = (top, left) => (underBar(top, left) ? BAR : top); // a little further down, so that it is not under the bar
  const under = clear(r.y + r.h + GAP, x), over = r.y - GAP - c.h, right = r.x + r.w + GAP, left = r.x - GAP - c.w;
  const ways = {
    below: under + c.h <= room.h - EDGE && flat('below', under),
    above: over >= EDGE && !underBar(over, x) && flat('above', over),
    right: right + c.w <= room.w - EDGE && tall('right', right),
    left: left >= EDGE && tall('left', left),
  };
  // Beside something tall, such as a side panel or a long list, rather than under it.
  const order = r.h > r.w * 1.6 && r.h > c.h ? ['right', 'left', 'below', 'above'] : ['below', 'above', 'right', 'left'];
  const side = order.find((s) => ways[s]);
  if (side) return ways[side];
  // No side has room for all of it: where it hides the least of what is lit, and that at its rim rather than in its middle.
  const spots = [room.w - c.w - EDGE, EDGE, x].flatMap((l) => [room.h - c.h - EDGE, BAR, y].map((t) => ({ x: l, y: clear(t, l) }))).filter((s) => s.y + c.h <= room.h - EDGE || s.y === BAR);
  const hides = (s) => Math.max(0, Math.min(s.x + c.w, r.x + r.w) - Math.max(s.x, r.x)) * Math.max(0, Math.min(s.y + c.h, r.y + r.h) - Math.max(s.y, r.y));
  const near = (s) => Math.hypot(s.x + c.w / 2 - midX, s.y + c.h / 2 - midY);
  const best = spots.map((s) => ({ s, bad: hides(s) - near(s) })).sort((p, q) => p.bad - q.bad)[0].s;
  return { ...best, side: 'in', beak: 0 };
}

/** The pointer goes like a hand: in a soft bow, not along a ruler. @returns points from the start to the end */
export function bow(from, to, many = 16) {
  const dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy);
  if (long < 2) return [from, to];
  const bend = Math.min(90, long * 0.16) * (dx < 0 ? 1 : -1), mid = { x: (from.x + to.x) / 2 - (dy / long) * bend, y: (from.y + to.y) / 2 + (dx / long) * bend };
  return Array.from({ length: many + 1 }, (_, i) => {
    const t = i / many, u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * mid.x + t * t * to.x, y: u * u * from.y + 2 * u * t * mid.y + t * t * to.y };
  });
}
