'use strict';
// What he does out there, written down as steps for the page that draws him. Pure sums: a place, how he gets there, how long
// it takes and what his face says to it. The page plays them without a gap; here it is known when they are over.
//
//   { x, y, how, ms, hold, high, turns, feel, eyes, heavy }
//     how    squeeze (out of the bar), leap (back into it), hop, flip, fall, dash, roll, spin, dance, bow, sway, slide, stay
//     high   how far above the higher end of a hop he goes at the least
//     eyes   where he looks one after the other, -1 to 1 across
//     heavy  he comes down hard: more squash and more dust
//     say    a word of his at that moment
//     clip   { hide, at }: the edge that he is behind, see corners() in stage.js
const { R, clamp } = require('./stage');

const HEAD = 78; // from his feet to the top of the room that he needs above him
const total = (steps) => steps.reduce((n, s) => n + s.ms + (s.hold || 0), 0);
const across = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) * 0.6;
const FALL = 20.5; // milliseconds in the air for each root of a pixel: he always falls equally fast. play-flight.js has it too.
/** A hop: the crouch and the landing, and in between as long as it takes to go up there and come down */
const hopMs = (a, b, { high = 0, heavy, brisk, how } = {}) => {
  const top = how === 'fall' ? a.y : Math.min(a.y, b.y) - high;
  return Math.round(Math.min(1300, FALL * (Math.sqrt(Math.max(0, a.y - top)) + Math.sqrt(Math.max(0, b.y - top)))) + (brisk ? 170 : heavy ? 400 : 290));
};

/** Builds a row of steps, each from where the last one ended. */
class Steps {
  constructor(room, from, { calm = false } = {}) {
    Object.assign(this, { room, calm, at: { x: from.x, y: from.y }, list: [] });
  }

  add(how, to = {}, more = {}) {
    const { room } = this, x = Math.round(clamp(to.x ?? this.at.x, room.left + R + 4, room.right - R - 4)), y = Math.round(to.y ?? this.at.y);
    const step = { x, y, how, ...more };
    step.ms ??= how === 'dash' ? Math.round(clamp(260 + across(this.at, step) * 0.5, 320, 1100)) : how === 'roll' ? Math.round(clamp(320 + across(this.at, step) * 0.8, 420, 1500)) : hopMs(this.at, step, step);
    this.list.push(step);
    this.at = { x, y };
    return this;
  }

  hop(to, high = 60, more) {
    // Never through the top of the screen
    const top = Math.min(this.at.y, to.y ?? this.at.y), room = Math.max(0, top - this.room.top - HEAD);
    return this.add('hop', to, { high: Math.round(Math.min(this.calm ? Math.min(high, 22) : high, room)), ...more });
  }

  /** Several hops one after the other, as a ball goes across a floor. */
  hops(x, n, high, more) {
    const from = this.at.x;
    for (let i = 1; i <= n; i++) this.hop({ x: from + ((x - from) * i) / n, y: this.room.bottom }, high * (i % 2 ? 1 : 0.72), { brisk: true, ...more });
    return this;
  }
}

/** The part of a rail that he lands on, coming from x */
const on = (rail, x) => ({ x: clamp(x ?? rail.x, rail.from ?? rail.x, rail.to ?? rail.x), y: rail.y });
const wide = (room) => room.right - room.left;
const floorAt = (room, k) => ({ x: Math.round(room.left + wide(room) * k), y: room.bottom });

/**
 * Out of the bar, and at once all over the screen.
 * @param from his place in the bar, or null when that is on another monitor: then he comes in from above
 * @param rails the title bars he can stand on, best first @param end where he sits down afterwards
 */
function entrance({ room, rails = [], from, end, calm = false }) {
  const start = from || { x: end.x, y: room.top - 40 }, go = new Steps(room, start, { calm }), mid = (room.left + room.right) / 2;
  const side = start.x < mid ? 1 : -1, near = start.x - side * wide(room) * 0.06, below = start.y > room.bottom - 220;
  const down = { x: near, y: room.bottom };
  if (calm) {
    if (from) go.list.push({ ...start, how: 'squeeze', ms: 420 });
    go.add(below ? 'hop' : 'fall', down, { high: below ? 22 : 0 }).add('stay', {}, { ms: 800, feel: 'curious', eyes: [-1, 1] });
    return go.hops(near + side * 170, 2, 22).hop(end, 22).add('sway', {}, { ms: 1000, feel: 'wave', say: 'Hi!' }).list;
  }
  if (from) go.list.push({ ...start, how: 'squeeze', ms: 820 });
  if (below) go.hop(down, room.bottom * 0.5, { heavy: true });
  else go.add('fall', down, { heavy: true });
  go.add('stay', {}, { ms: 620, feel: 'curious', eyes: [-side, side] });
  // Across the screen in long hops, up onto a window, and off it head over heels
  const rail = [...rails].sort((a, b) => Math.abs(b.x - near) - Math.abs(a.x - near)).find((r) => r.y < room.bottom - 90), far = side > 0 ? 0.86 : 0.14;
  if (rail) {
    const before = clamp(rail.x - side * 150, room.left + 60, room.right - 60);
    go.hops(before, clamp(Math.round(Math.abs(before - near) / 240), 1, 3), 120);
    go.hop(on(rail, rail.x), 74).add('spin', {}, { ms: 560, turns: 1 }).add('flip', floorAt(room, far), { turns: 2, heavy: true, high: Math.min(150, Math.max(0, rail.y - room.top - HEAD)) });
  } else {
    go.hops(room.left + wide(room) * far, 3, 130);
    go.add('flip', floorAt(room, 0.5), { turns: 2, heavy: true, high: Math.min(300, room.bottom - room.top - HEAD) });
  }
  const back = go.at.x > mid ? 0.24 : 0.76;
  go.add('roll', floorAt(room, back)).hop({ y: room.bottom }, 190, { heavy: true });
  go.hops((go.at.x + end.x) / 2, 1, 120).hop(end, 90, { hold: 60 });
  return go.add('sway', {}, { ms: 1150, feel: 'wave', say: 'Hi!' }).list;
}

/** Back into the bar: a wave, a crouch, and up. @param to his place in it, or null */
function farewell({ room, seat, to, calm = false }) {
  const goal = to || { x: seat.x, y: room.top - 50 }, go = new Steps(room, seat, { calm });
  go.add('sway', {}, { ms: calm ? 420 : 560, feel: 'wave' });
  go.list.push({ x: Math.round(goal.x), y: Math.round(goal.y), how: 'leap', ms: calm ? 520 : 760 });
  return go.list;
}

/**
 * One move of his. @param what see wishes.js
 * @param about { room, seat, rails, calm, dice: a number from 0 to 1, height: how high he jumped last, 0 to 1 }
 * @returns { steps, seat: where he is afterwards, height } or null when there is nothing to it
 */
function move(what, { room, seat, rails = [], calm = false, dice = 0.5, height = 0 }) {
  const go = new Steps(room, seat, { calm }), down = { kind: 'floor', x: seat.x, y: room.bottom };
  let up = seat.y - room.top - HEAD;
  const low = up < 110 && seat.y !== room.bottom; // under the top of the screen there is no room to jump
  const mid = (room.left + room.right) / 2, other = seat.x > mid ? 0.1 : 0.9;
  const land = () => { if (seat.y !== room.bottom) go.hop({ x: seat.x, y: room.bottom }, 40); }; // from a window he comes down first
  let end = seat;
  switch (what) {
    case 'jump':
      if (low) land(), end = down;
      for (const high of [90, 150, 230]) go.hop({}, high, { brisk: high < 200 });
      break;
    case 'high': {
      if (low) land(), end = down, up = room.bottom - room.top - HEAD;
      height = height ? Math.min(1, height + 0.22) : 0.6;
      go.hop({}, up * height, { heavy: true });
      break;
    }
    case 'flip':
      if (low) go.add('flip', down, { turns: 2, heavy: true, high: Math.max(0, up) }), end = down; // off the edge with it
      else go.add('flip', {}, { turns: 1, heavy: true, high: Math.min(230, up) });
      break;
    case 'spin': go.add('spin', {}, { ms: 1300, turns: 3 }); break;
    case 'dance': go.add('dance', {}, { ms: 1680 }).add('dance', {}, { ms: 1680 }).add('spin', {}, { ms: 620, turns: 1, feel: 'cheer' }); break;
    case 'roll': land(); go.add('roll', floorAt(room, other)); end = null; break;
    case 'race': land(); go.add('dash', floorAt(room, other), { heavy: true }).add('dash', floorAt(room, 1 - other), { heavy: true }).add('stay', {}, { ms: 500, feel: 'proud' }); end = null; break;
    case 'bounce': {
      const rail = [...rails].sort((a, b) => Math.abs(b.x - seat.x) - Math.abs(a.x - seat.x))[0];
      land();
      go.hops(room.left + wide(room) * other, 3, 150);
      if (rail) go.hop(on(rail), 90).hop({ x: mid, y: room.bottom }, 90);
      go.hops(room.left + wide(room) * (1 - other), 2, 170, { heavy: true });
      end = null;
      break;
    }
    case 'wave': go.add('sway', {}, { ms: 1300, feel: 'wave' }); break;
    case 'bow': go.add('bow', {}, { ms: 1250, feel: 'proud' }); break;
    case 'look': go.add('stay', {}, { ms: 1100, feel: 'curious', eyes: [-1, 1, 0] }); break;
    case 'funny': {
      const pick = Math.floor(dice * 4);
      if (pick === 0) { // slips, and looks round whether anybody saw it
        land();
        go.add('dash', floorAt(room, 0.5)).add('flip', { x: room.left + wide(room) * 0.5 + (other > 0.5 ? 150 : -150) }, { turns: 1, heavy: true, high: 90, feel: 'surprise' }).add('stay', {}, { ms: 1000, feel: 'curious', eyes: [-1, 1] }).add('stay', {}, { ms: 800, feel: 'laugh' });
        end = null;
      } else if (pick === 1) go.add('spin', {}, { ms: 1500, turns: 4 }).add('sway', {}, { ms: 1300, feel: 'confused' }).add('stay', {}, { ms: 700, feel: 'laugh' });
      else if (pick === 2) { // plays a cannonball
        land();
        go.add('bow', {}, { ms: 520 }).add('flip', {}, { turns: 3, heavy: true, high: Math.max(0, room.bottom - room.top - HEAD) * 0.8 }).add('stay', {}, { ms: 800, feel: 'proud' });
        end = down;
      } else go.add('dance', {}, { ms: 1680 }).add('bow', {}, { ms: 900 }).add('stay', {}, { ms: 700, feel: 'laugh' });
      break;
    }
    default: return null;
  }
  return { steps: go.list, seat: end === null ? { kind: 'floor', ...go.at } : end, height };
}

/** Over to another place: a run along the floor, a hop, or down from a window and on. */
function travel({ room, seat, to, calm = false, quick = false }) {
  const go = new Steps(room, seat, { calm }), far = Math.abs(to.x - seat.x);
  if (seat.y === room.bottom && to.y === room.bottom && far > 260 && !calm) go.add('dash', { x: to.x, y: to.y }, { heavy: true });
  else if (far > 420 && !quick && !calm && (seat.y === room.bottom || to.y === room.bottom)) {
    const below = seat.x + (to.x - seat.x) * (to.y === room.bottom ? 0.35 : 0.7);
    if (seat.y === room.bottom) go.hops(below, Math.max(1, Math.round(Math.abs(below - seat.x) / 280)), 90);
    else go.hop({ x: below, y: room.bottom }, 50);
    go.hop(to, 70);
  } else go.hop(to, 60);
  return go.list;
}

/** Behind the edge, with an eye out */
const peeks = (spot) => Math.round(spot.back + (spot.x - spot.back) * 0.78);

/** Out from behind the edge of a window or from under the taskbar: only his eyes, then more of him, and back. @param stays he keeps on looking */
function peek({ room, seat, spot, stays = false }) {
  const go = new Steps(room, seat), hidden = { x: spot.back, y: spot.y }, clip = { hide: spot.hide, at: spot.at };
  go.list.push({ x: spot.x, y: spot.y, how: 'hop', high: Math.max(0, Math.min(46, Math.min(seat.y, spot.y) - room.top - HEAD)), ms: hopMs(seat, spot, { high: 46 }) }, { ...hidden, how: 'slide', ms: 240, hold: 260, clip });
  go.list.push({ x: peeks(spot), y: spot.y, how: 'slide', ms: 420, hold: 800, feel: 'curious', eyes: [spot.hide === 'left' ? 1 : -1], clip });
  if (!stays) go.list.push({ ...hidden, how: 'slide', ms: 240, hold: 260, clip }, { x: spot.x, y: spot.y, how: 'slide', ms: 260, hold: 620, feel: 'laugh', clip });
  return go.list;
}

/** Under the taskbar he goes down, and only the top of his head shows. */
function duck({ room, seat, x, stays = false }) {
  const go = new Steps(room, seat), clip = { hide: 'below', at: room.bottom };
  if (Math.abs(x - seat.x) > 30 || seat.y !== room.bottom) go.list.push(...travel({ room, seat, to: { x, y: room.bottom } }));
  go.list.push({ x, y: room.bottom + 2 * R + 6, how: 'slide', ms: 360, hold: 420, clip }, { x, y: room.bottom + R + 4, how: 'slide', ms: 320, hold: stays ? 0 : 900, feel: 'curious', clip });
  if (!stays) go.list.push({ x, y: room.bottom, how: 'hop', high: 60, ms: 620, feel: 'laugh' });
  return go.list;
}

module.exports = { HEAD, total, hopMs, peeks, entrance, farewell, move, travel, peek, duck, on };
