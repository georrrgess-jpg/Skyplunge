'use strict';
// Parts of a monitor as frames, in real pixels. Edges are worked out and not sizes, so that
// neighbours always meet: no gap and no overlap, whatever the monitor measures.

const PARTS = {
  left: [0, 0, 1 / 2, 1], right: [1 / 2, 0, 1, 1], top: [0, 0, 1, 1 / 2], bottom: [0, 1 / 2, 1, 1],
  topleft: [0, 0, 1 / 2, 1 / 2], topright: [1 / 2, 0, 1, 1 / 2], bottomleft: [0, 1 / 2, 1 / 2, 1], bottomright: [1 / 2, 1 / 2, 1, 1],
  left13: [0, 0, 1 / 3, 1], middle13: [1 / 3, 0, 2 / 3, 1], right13: [2 / 3, 0, 1, 1], left23: [0, 0, 2 / 3, 1], right23: [1 / 3, 0, 1, 1],
  left14: [0, 0, 1 / 4, 1], right14: [3 / 4, 0, 1, 1], left34: [0, 0, 3 / 4, 1], right34: [1 / 4, 0, 1, 1],
  top13: [0, 0, 1, 1 / 3], mid13: [0, 1 / 3, 1, 2 / 3], bottom13: [0, 2 / 3, 1, 1],
};
const CALLED = {
  left: 'on the left', right: 'on the right', top: 'in the top half', bottom: 'in the bottom half', topleft: 'top left', topright: 'top right', bottomleft: 'bottom left', bottomright: 'bottom right',
  left13: 'in the left third', middle13: 'in the middle third', right13: 'in the right third', left23: 'on the left two thirds', right23: 'on the right two thirds', left14: 'in the left quarter', right14: 'in the right quarter',
  left34: 'on the left three quarters', right34: 'on the right three quarters', centre: 'in the middle', max: 'at full size', min: 'out of the way',
};
const OPPOSITE = { left: 'right', right: 'left', top: 'bottom', bottom: 'top', left13: 'right23', right13: 'left23', left23: 'right13', right23: 'left13', left14: 'right34', right14: 'left34', left34: 'right14', right34: 'left14' };

const clamp = (n, low, high) => Math.min(Math.max(n, low), Math.max(low, high));

/** The frame of a part of the work area, or null when there is no such part. */
function part(spot, work) {
  const p = PARTS[spot];
  if (!p) return null;
  const x = Math.round(work.w * p[0]), y = Math.round(work.h * p[1]);
  return { x: work.x + x, y: work.y + y, w: Math.round(work.w * p[2]) - x, h: Math.round(work.h * p[3]) - y };
}

/** In the middle, at the size it has. What fills the monitor is made smaller first, or there would be nothing to see of it. */
function centred(at, work) {
  const big = at.w > work.w * 0.92 && at.h > work.h * 0.92;
  const w = big ? Math.round(work.w * 0.7) : Math.min(at.w, work.w), h = big ? Math.round(work.h * 0.8) : Math.min(at.h, work.h);
  return { x: work.x + Math.round((work.w - w) / 2), y: work.y + Math.round((work.h - h) / 2), w, h };
}

/** Larger or smaller about its middle, and never off the monitor. @param way bigger | smaller | wider | narrower | taller | shorter */
function sized(at, work, way, much = 1.25) {
  const k = /bigger|wider|taller/.test(way) ? much : 1 / much;
  const w = /taller|shorter/.test(way) ? at.w : clamp(Math.round(at.w * k), Math.min(360, work.w), work.w), h = /wider|narrower/.test(way) ? at.h : clamp(Math.round(at.h * k), Math.min(240, work.h), work.h);
  // One that stands against an edge stays there: a left half that is made wider is still on the left.
  const along = (a, size, was, from, room) => {
    if (Math.abs(a - from) <= 8) return from;
    if (Math.abs(a + was - from - room) <= 8) return from + room - size;
    return clamp(Math.round(a + (was - size) / 2), from, from + room - size);
  };
  return { x: along(at.x, w, at.w, work.x, work.w), y: along(at.y, h, at.h, work.y, work.h), w, h };
}

/** The parts for two, three or four windows side by side: under each other on an upright monitor. */
function split(n, work) {
  const tall = work.h > work.w;
  if (n === 2) return tall ? ['top', 'bottom'] : ['left', 'right'];
  // Three thirds of a usual monitor are too narrow for most programs.
  if (n === 3) return tall ? ['top13', 'mid13', 'bottom13'] : work.w / work.h > 2 ? ['left13', 'middle13', 'right13'] : ['left', 'topright', 'bottomright'];
  return ['topleft', 'topright', 'bottomleft', 'bottomright'];
}

/**
 * Two windows that share a monitor, of which one will not be as small as it should: the other gets what is left.
 * @param got the frames that they really have  @returns new frames, or null when both cannot be shown whole
 */
function yielding(got, work, tall) {
  const [at, size] = tall ? ['y', 'h'] : ['x', 'w'], [a, b] = got, room = work[size];
  const half = Math.round(room / 2), wide = a[size] > half + 3 ? a[size] : b[size] > room - half + 3 ? room - b[size] : half;
  if (wide < room * 0.2 || wide > room * 0.8) return null;
  return [{ ...a, [at]: work[at], [size]: wide }, { ...b, [at]: work[at] + wide, [size]: room - wide }];
}

/** Moves a frame that came out larger than it was meant to be back onto the monitor. */
const inside = (r, work) => ({ ...r, x: r.w > work.w ? work.x : clamp(r.x, work.x, work.x + work.w - r.w), y: r.h > work.h ? work.y : clamp(r.y, work.y, work.y + work.h - r.h) });

/** Which part of the monitor a window fills, if it is one. */
const partOf = (at, work, near = 12) => Object.keys(PARTS).find((k) => {
  const p = part(k, work);
  return ['x', 'y', 'w', 'h'].every((i) => Math.abs(p[i] - at[i]) <= near);
}) || null;

module.exports = { PARTS, CALLED, OPPOSITE, part, centred, sized, split, yielding, inside, partOf };
