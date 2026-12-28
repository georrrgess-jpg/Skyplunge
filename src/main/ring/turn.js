'use strict';
// The way of the hand: where the ring stands, which place the pointer is going to, and what a press comes to. Only numbers.
const { NEAR, placeAt, spot, step } = require('../../renderer/ring-turn.js'); // the page reckons in the same way

const SIZE = 340; // of the window, in the pixels of the page
const TAP_MS = 260; // let go within that time, without having gone anywhere, is a tap, and the ring stays open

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

module.exports = { SIZE, NEAR, TAP_MS, placeAt, spot, stand, Press, step };
