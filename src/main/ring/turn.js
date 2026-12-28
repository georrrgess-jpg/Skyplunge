'use strict';
// The way of the hand: where the ring stands, which place the pointer is going to, and what a press comes to. Only numbers.
const { PLACES } = require('./places');

const SIZE = 340; // of the window, in the pixels of the page
const NEAR = 26; // so far from the middle nothing is chosen yet
const TAP_MS = 260; // let go within that time, without having gone anywhere, is a tap, and the ring stays open
const STEP = 360 / PLACES;

/** Which place lies in this direction: 0 is up, then clockwise. -1 near the middle. */
function placeAt(dx, dy, near = NEAR) {
  if (Math.hypot(dx, dy) < near) return -1;
  const turn = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 up, 90 right
  return Math.round(((turn + 360) % 360) / STEP) % PLACES;
}
/** The middle of a place, for drawing: { x, y } at this distance. */
function spot(i, far) {
  const a = (i * STEP * Math.PI) / 180;
  return { x: Math.sin(a) * far, y: -Math.cos(a) * far };
}

/**
 * Where the ring goes. It stands around the pointer; at the edge of a screen it moves inwards, and the pointer with it, as
 * otherwise there would be no way to the places beyond the edge.
 * @param p the pointer  @param area { x, y, width, height } of the screen, both in the same pixels  @param size of the ring
 * @returns { x, y, width, height, middle: { x, y }, moved }
 */
function stand(p, area, size = SIZE) {
  const half = size / 2, inside = (v, from, room) => (room < size ? from + room / 2 : Math.min(from + room - half, Math.max(from + half, v)));
  const middle = { x: Math.round(inside(p.x, area.x, area.width)), y: Math.round(inside(p.y, area.y, area.height)) };
  return { x: Math.round(middle.x - half), y: Math.round(middle.y - half), width: size, height: size, middle, moved: Math.hypot(middle.x - p.x, middle.y - p.y) > 1 };
}

/**
 * One press, from the key going down to what comes of it. Feed it with what is seen; it says what to do.
 *   'stay'    a tap: the ring stays open and takes the keyboard
 *   'choose'  let go on a place
 *   'leave'   let go in the middle after a while, or Escape: nothing happens
 */
class Press {
  constructor({ at, middle, scale = 1, now = 0 }) {
    Object.assign(this, { at, middle, scale, from: now, place: -1, far: 0, over: '' });
  }

  /** @returns the place that lights up, or -1 */
  move(p) {
    if (this.over) return this.place;
    const dx = p.x - this.middle.x, dy = p.y - this.middle.y;
    this.far = Math.max(this.far, Math.hypot(dx, dy) / this.scale);
    return (this.place = placeAt(dx, dy, NEAR * this.scale));
  }

  up(now) {
    if (this.over) return this.over;
    if (this.place >= 0) return (this.over = 'choose');
    // Whoever went out and came back has thought better of it.
    return (this.over = now - this.from <= TAP_MS && this.far < NEAR ? 'stay' : 'leave');
  }

  cancel() {
    return (this.over ||= 'leave');
  }
}

/** The arrow keys go to the place in their direction, and round the ring from there; Home and End to the first and last. */
function step(place, key) {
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

module.exports = { SIZE, NEAR, TAP_MS, placeAt, spot, stand, Press, step };
