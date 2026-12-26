// What Bob does with his face and his things for everything he can be busy with. The things are in bob-things.js;
// which of these it is, is decided in the main process, see main/doing.js.
//
//   face    how it differs from his face at work, in the numbers of bob.js
//   gaze    where he looks, for a moment t; his own things are watched closely
//   back    behind him, skin: on the glass under his face, worn: on his head, front: before him
//   beat    how he moves with it: { up, squash, tilt }
//   tall    how far up it reaches, where there may be little room
//   grows   the size at which his right eye is seen
//   still   the moment that stands for all of it when nothing may move
//   sweep   how much of the light that runs round him at work is left; most things are clearer without
//   quiet   it stands still once it is there, so it needs no pictures
//   head    his head is free for the band that he ties on in a long job
import * as T from './bob-things.js';
import { glide, round, hump } from './bob-kit.js';

const TO = { low: { x: 0.2, y: 0.5 }, side: { x: 0.3, y: 0.45 } };
const HAPPY = { ew: 0.165, eh: 0.12, arc: 1, lid: 0, slant: 0, raise: 0, mw: 0.25, mc: 0.075, mo: 0.06, my: 0.12 };

export const ACTS = {
  maths: {
    face: { ew: 0.115, eh: 0.215, lid: 0, slant: 0.03, raise: 0.12, mw: 0.11, mc: 0.02, my: 0.165, lit: 0.72 },
    solved: { ...HAPPY, mw: 0.22, mo: 0.04, ey: -0.1, my: 0.05, lit: 1 },
    gaze: (t, v) => (v.answer && t > 0.6 ? { x: 0, y: 0.1 } : { x: Math.cos(T.orbitAt(t)) * 0.7, y: 0.1 + Math.sin(T.orbitAt(t)) * 0.4 }),
    back: (K) => T.sums(K, true), front: (K) => T.sums(K, false), still: 0.25, head: true,
  },
  write: {
    face: { eh: 0.17, ey: -0.085, lid: 0.16, slant: 0.05, mw: 0.1, mc: 0.03, my: 0.1, smirk: 0.012, lean: 0.05, lit: 0.72 },
    gaze: (t) => { const n = T.nib(t); return { x: 0.15 + n.x * 0.9, y: 0.5 + n.y * 0.3 }; },
    front: T.paper, still: 3.4, head: true,
  },
  read: {
    face: { ew: 0.105, eh: 0.17, ey: -0.05, gap: 0.172, lid: 0.1, slant: 0, mw: 0.12, mc: 0.03, my: 0.15, lit: 0.72 },
    gaze: (t) => { const k = round(t, 1.7); return { x: k < 0.84 ? -0.55 + (k / 0.84) * 1.1 : 0.55 - glide(k, 0.84, 1) * 1.1, y: 0.62 + (Math.floor(t / 1.7) % 3) * 0.1 }; },
    worn: T.glasses, front: T.book, still: 1, head: true,
  },
  search: {
    face: { ew: 0.112, eh: 0.2, lid: 0.04, raise: 0.12, mw: 0.12, mc: 0.03, my: 0.185, smirk: 0.01, lean: 0.03, lit: 0.6 },
    gaze: (t) => ({ x: Math.sin(t * 1.5) * 0.5 - 0.1, y: Math.sin(t * 2.3) * 0.28 }),
    skin: T.meridians, held: T.lens, grows: 1.32, still: 0.5, sweep: 0.5, head: true,
  },
  code: {
    face: { eh: 0.15, ey: -0.05, lid: 0.22, slant: 0.1, mw: 0.12, mc: 0.02, my: 0.15, smirk: 0.018, lit: 0.55 },
    gaze: (t) => ({ x: Math.sin(t * 5) * 0.28 + Math.sin(t * 1.3) * 0.2, y: 0.55 }),
    front: T.laptop, still: 2.5, head: true,
  },
  mail: {
    face: { eh: 0.2, lid: 0.02, slant: 0, mw: 0.18, mc: 0.06, my: 0.115, ey: -0.085, gap: 0.158, lean: 0.06, lit: 0.75 },
    gaze: (t) => ({ x: 0.2, y: 0.5 - 0.45 * glide(hump(round(t, 2.8)), 0.25, 0.85) }),
    front: T.envelope, still: 1.2, head: true,
  },
  calendar: {
    face: { eh: 0.19, lid: 0.06, slant: 0, raise: 0.1, mw: 0.14, mc: 0.045, my: 0.115, ey: -0.085, gap: 0.158, lean: 0.05, lit: 0.72 },
    gaze: () => TO.side, front: T.calendar, still: 0.4, head: true,
  },
  remind: {
    face: { ew: 0.118, eh: 0.22, lid: 0, slant: 0, raise: 0.1, mw: 0.17, mc: 0.06, mo: 0.03, my: 0.105, ey: -0.085, gap: 0.158, lean: 0.06, lit: 0.85 },
    gaze: () => TO.side, front: T.bell, still: 0.35, head: true,
  },
  timer: {
    tall: 1.38,
    face: { eh: 0.19, ey: -0.04, lid: 0.04, slant: 0, mw: 0.13, mc: 0.03, my: 0.15, lit: 0.66 },
    gaze: (t) => ({ x: Math.cos(T.handAt(t)) * 0.75, y: Math.sin(T.handAt(t)) * 0.7 }),
    back: T.watchCase, frame: T.watchFace, still: 2.3,
  },
  music: {
    face: { ew: 0.16, eh: 0.06, ey: -0.03, arc: -1, lid: 0, slant: 0, mw: 0.22, mc: 0.075, my: 0.15, lit: 0.85, sway: 0 },
    gaze: () => ({ x: 0, y: 0.05 }),
    beat: (t) => ({ up: Math.abs(Math.sin(t * 5.8)) * 0.07, squash: Math.cos(t * 11.6) * -0.018, tilt: Math.sin(t * 2.9) * 0.13 }),
    back: T.notes, worn: T.headphones, still: 1.5,
  },
  draw: {
    tall: 1.3,
    face: { ew: 0.11, eh: 0.18, ey: -0.02, gap: 0.16, slant: 0.04, mw: 0.09, mc: 0.03, my: 0.15, smirk: 0.012, lean: 0.06, lit: 0.8 },
    gaze: (t) => { const b = T.brushAt(t); return { x: b.x * 0.8, y: 0.5 + (b.y - 0.95) * 1.6 }; },
    worn: T.beret, front: T.brush, still: 0.5,
  },
  look: {
    face: { ew: 0.122, eh: 0.24, lid: 0, slant: 0, mw: 0.12, mc: 0.03, my: 0.17, lit: 0.62 },
    gaze: (t) => ({ x: Math.sin(t * 0.95) * 0.35, y: T.scanAt(t) * 0.6 }),
    skin: T.scan, front: T.finder, still: 1.9, head: true,
  },
  windows: {
    face: { eh: 0.18, lid: 0.08, slant: 0.05, mw: 0.16, mc: 0.05, my: 0.13, smirk: 0.014, ey: -0.06, lit: 0.72 },
    gaze: (t) => { const k = round(t, 2.6); return { x: k < 0.16 ? 0 : k < 0.5 ? -0.5 + glide(k, 0.2, 0.4) * 1 : 0.5 - glide(k, 0.6, 0.85) * 0.5, y: 0.6 }; },
    front: T.panes, still: 1.5, head: true,
  },
  open: {
    face: { eh: 0.2, lid: 0, slant: 0, mw: 0.19, mc: 0.07, my: 0.09, ey: -0.085, lit: 0.85 },
    gaze: () => ({ x: 0.05, y: 0.45 }), front: T.opening, still: 1, head: true,
  },
  files: {
    face: { eh: 0.185, lid: 0.06, slant: 0.03, mw: 0.15, mc: 0.045, my: 0.105, ey: -0.085, gap: 0.158, lean: 0.04, lit: 0.7 },
    gaze: (t) => ({ x: 0.35 - round(t, 1) * 0.2, y: -0.1 + glide(round(t, 1), 0.1, 0.6) * 0.6 }),
    front: T.folder, still: 0.42, head: true,
  },
  shop: {
    face: { eh: 0.2, lid: 0, slant: 0, raise: 0.18, mw: 0.17, mc: 0.05, my: 0.115, ey: -0.085, gap: 0.158, smirk: 0.02, lean: 0.05, lit: 0.78 },
    gaze: (t) => ({ x: 0.25 + Math.sin(t * 2.1) * 0.12, y: 0.42 }), front: T.bag, still: 0.4, head: true,
  },
  weather: {
    tall: 1.38,
    face: { eh: 0.205, lid: 0, slant: 0, mw: 0.2, mc: 0.07, my: 0.155, lit: 0.8 },
    gaze: (t, v) => (['rain', 'storm', 'snow'].includes(v.kind) ? { x: Math.sin(t * 1.3) * 0.4, y: -0.3 + Math.sin(t * 2) * 0.2 } : { x: 0.5, y: -0.5 }),
    back: T.skyBehind, front: T.skyBefore, still: 0.6,
  },
  remember: {
    face: { eh: 0.215, lid: 0, slant: 0, mw: 0.13, mc: 0.05, my: 0.155, lit: 0.7 },
    gaze: (t) => { const m = T.moteAt(t); return m.k < 0.6 ? { x: m.x * 0.75, y: m.y * 0.75 } : { x: 0, y: -0.5 + glide(m.k, 0.75, 1) * 0.5 }; },
    closes: (t) => { const k = T.moteAt(t).k; return hump((k - 0.58) / 0.3); },
    skin: T.thought, front: T.mote, still: 0.75,
  },
  teach: {
    tall: 1.3,
    face: { eh: 0.195, ey: -0.02, lid: 0, slant: 0, raise: 0.14, mw: 0.2, mc: 0.065, mo: 0.02, my: 0.165, lean: -0.03, lit: 0.85 },
    gaze: (t) => (round(t, 4.5) < 0.45 ? { x: 0.55, y: 0.3 } : { x: 0, y: 0.05 }),
    worn: T.cap, front: T.pointer, still: 0.5,
  },
  wait: {
    face: { eh: 0.18, lid: 0.24, slant: 0, raise: 0.12, mw: 0.12, mc: -0.004, my: 0.17, smirk: 0.022, lit: 0.5 },
    gaze: (t) => { const k = round(t, 5.4); return k < 0.3 ? { x: -0.65, y: -0.25 } : k < 0.52 ? { x: 0.1, y: -0.55 } : { x: 0.62, y: 0.6 }; },
    beat: (t) => ({ squash: -0.05 * (hump(round(t, 1.8) * 9) + hump(round(t, 1.8) * 9 - 1.5)), up: 0, tilt: 0 }),
    front: T.hourglass, still: 1.4, head: true,
  },
  stuck: {
    face: { eh: 0.18, lid: 0.12, slant: -0.24, raise: 0.12, mw: 0.12, mc: -0.022, my: 0.18, smirk: 0.018, lean: -0.05, lit: 0.55, warm: 0.18 },
    gaze: (t) => ({ x: Math.sin(t * 1.2) * 0.5, y: 0.3 }), front: (K) => (T.sweat(K), T.around(K)), still: 0.9,
  },
  long: {
    face: { eh: 0.165, ey: -0.02, lid: 0.18, slant: 0.2, mw: 0.17, mc: 0.03, my: 0.17, smirk: 0.02, lit: 0.85 },
    worn: T.headband, still: 0.3, sweep: 1,
  },
  translate: {
    face: { eh: 0.2, lid: 0, slant: 0, mw: 0.16, mc: 0.05, mo: 0.03, my: 0.12, ey: -0.07, lit: 0.78 },
    gaze: (t) => ({ x: round(t, 2.4) < 0.5 ? -0.55 : 0.55, y: 0.6 }), front: T.words, still: 0.4, head: true,
  },
  photo: {
    face: { eh: 0.21, ey: -0.07, lid: 0, slant: 0, mw: 0.2, mc: 0.07, my: 0.115, lit: 0.85 },
    gaze: () => ({ x: 0, y: 0.3 }), wink: 0.86, front: T.camera, still: 0.7, head: true,
  },
  list: {
    face: { eh: 0.19, lid: 0.06, slant: 0.02, mw: 0.15, mc: 0.05, my: 0.115, ey: -0.085, gap: 0.158, smirk: 0.01, lean: 0.05, lit: 0.74 },
    gaze: (t) => ({ x: 0.25, y: 0.2 + Math.min(2, Math.floor(round(t, 3.2) * 4.4)) * 0.18 }), front: T.checklist, still: 2.1, head: true,
  },
  build: {
    face: { eh: 0.2, lid: 0.02, slant: 0.03, raise: 0.14, mw: 0.14, mc: 0.04, my: 0.115, ey: -0.085, gap: 0.158, lean: 0.04, lit: 0.8 },
    gaze: (t) => ({ x: 0.28 + Math.sin(t * 0.9) * 0.1, y: 0.42 }), front: T.cube, still: 0.2, head: true,
  },
  chart: {
    face: { eh: 0.19, lid: 0.06, slant: 0.03, mw: 0.15, mc: 0.05, my: 0.115, ey: -0.085, gap: 0.158, lean: 0.05, lit: 0.75 },
    gaze: (t) => ({ x: 0.1 + round(t, 2.6) * 0.3, y: 0.5 - round(t, 2.6) * 0.25 }), front: T.bars, still: 2, head: true,
  },
  undo: {
    face: { eh: 0.185, lid: 0.08, slant: 0, raise: -0.1, mw: 0.13, mc: 0.03, my: 0.125, ey: -0.085, gap: 0.158, smirk: -0.014, lean: -0.05, lit: 0.7 },
    gaze: (t) => ({ x: 0.22 + Math.cos(-t * 3) * 0.12, y: 0.4 }), front: T.backwards, still: 0, head: true,
  },
  sound: {
    face: { eh: 0.2, lid: 0, slant: 0, mw: 0.17, mc: 0.06, my: 0.115, ey: -0.085, gap: 0.158, lean: 0.04, lit: 0.78 },
    gaze: () => TO.low, front: T.speaker, still: 0.5, head: true,
  },
  score: {
    face: { ew: 0.12, eh: 0.23, lid: 0, slant: 0, mw: 0.2, mc: 0.07, mo: 0.04, my: 0.09, ey: -0.085, gap: 0.158, lit: 0.9 },
    gaze: (t) => ({ x: 0.35, y: 0.5 - hump(round(t, 0.9)) * 0.7 }), front: T.ball, still: 0.45,
  },

  // --- how he feels about it. These last a moment and then he is himself again ---
  cheer: {
    tall: 1.36,
    face: { ...HAPPY, ew: 0.18, mw: 0.3, mc: 0.08, mo: 0.13, my: 0.1, lit: 1.1 },
    gaze: () => ({ x: 0, y: -0.12 }), burst: [16, 14, 10], hops: [6.5, 5.5, 4.5], still: 0,
    beat: (t) => ({ up: 0, squash: 0, tilt: Math.sin(t * 9) * 0.07 }),
  },
  proud: {
    face: { ...HAPPY, mw: 0.24, mo: 0, mc: 0.085, my: 0.13, smirk: 0.016, lean: -0.07, lit: 1 },
    gaze: () => ({ x: -0.12, y: -0.22 }), front: T.star, hops: [4.5], burst: [6], still: 0.4,
  },
  surprise: {
    tall: 1.36,
    face: { ew: 0.13, eh: 0.27, ey: -0.07, gap: 0.178, lid: 0, slant: 0, mw: 0.075, mc: 0.005, mo: 0.095, my: 0.165, lit: 1 },
    gaze: () => ({ x: 0, y: 0 }), front: T.strokes, hops: [6], still: 0.4,
  },
  confused: {
    tall: 1.27,
    face: { ew: 0.115, eh: 0.215, lid: 0, slant: -0.08, raise: 0.42, mw: 0.13, mc: -0.012, my: 0.185, smirk: 0.02, lean: 0.17, lit: 0.62 },
    gaze: () => ({ x: 0.3, y: -0.3 }), front: T.question, hops: [1.5], still: 0.4,
  },
  laugh: {
    face: { ...HAPPY, ew: 0.17, mw: 0.27, mo: 0.12, my: 0.1, lit: 1 },
    gaze: () => ({ x: 0, y: -0.15 }), worn: T.tears, still: 0.2,
    beat: (t) => ({ up: Math.abs(Math.sin(t * 9)) * 0.035, squash: Math.sin(t * 18) * 0.022, tilt: Math.sin(t * 4.5) * 0.06 }),
  },
  sorry: {
    face: { ew: 0.112, eh: 0.19, ey: 0.01, gap: 0.17, lid: 0.1, slant: -0.42, mw: 0.12, mc: -0.035, my: 0.21, lean: -0.08, lit: 0.45, warm: 0.45 },
    gaze: (t) => (round(t, 3.2) < 0.55 ? { x: -0.15, y: 0.6 } : { x: 0, y: -0.05 }), front: T.sweat, still: 0.9,
  },
  curious: {
    face: { ew: 0.122, eh: 0.24, ey: -0.05, lid: 0, slant: 0, raise: 0.34, mw: 0.07, mc: 0.02, mo: 0.012, my: 0.17, lean: 0.14, lit: 0.8 },
    gaze: (t) => ({ x: 0.3 + 0.25 * Math.sin(t * 1.6), y: -0.12 }), still: 0,
  },
  listen: {
    face: { ew: 0.122, eh: 0.25, ey: -0.05, gap: 0.172, lid: 0, slant: 0, raise: 0.1, mw: 0.12, mc: 0.035, my: 0.16, lean: 0.15, lit: 0.85, rest: 0.82 },
    gaze: () => ({ x: 0.42, y: -0.05 }), front: T.hark, still: 0.3,
  },
};

/**
 * With nothing to do he has habits of his own. Each lasts a moment, and none comes twice in a row.
 *   face   for how he looks meanwhile, look: where to, one place after the other, hop, wink and burst do what they say
 *   after  only at this hour of the day or this tired: 'late', 'tired', or 'awake'
 */
export const WHIMS = [
  { name: 'round', time: 2.2, look: [{ x: -0.75, y: -0.1 }, { x: 0.8, y: 0.05 }, null] },
  { name: 'wink', wink: true, time: 0.4, when: 'awake' },
  { name: 'hop', hop: 2.6, time: 0.5, when: 'awake' },
  { name: 'glow', turn: true, time: 1.85, face: { mw: 0.093, mo: 0.039, mc: 0.022, lean: 0.055, lit: 0.74 } },
  {
    name: 'breathe', time: 2.4, face: { arc: -1, eh: 0.05, ew: 0.186, ey: -0.021, mw: 0.166, mc: 0.055, lean: -0.045, lit: 0.52 },
    beat: (t) => {
      const inhale = hump(t / 2.4) ** 2;
      return { up: 0.046 * inhale, squash: -0.036 * inhale, tilt: -0.064 * inhale };
    },
  },
  { name: 'tilt', time: 1.8, face: { lean: 0.2, raise: 0.3 }, look: [{ x: 0.35, y: -0.2 }], when: 'awake' },
  { name: 'up', time: 1.7, face: { mw: 0.1, mc: 0.01, smirk: 0.012 }, look: [{ x: 0.1, y: -0.8 }, { x: -0.3, y: -0.8 }, null] },
  { name: 'smile', time: 1.8, face: { ew: 0.165, eh: 0.12, arc: 1, mw: 0.26, mc: 0.095, lit: 0.8 }, when: 'awake' },
  { name: 'whistle', time: 2.2, face: { mw: 0.045, mc: 0.004, mo: 0.04, my: 0.17, ew: 0.13, eh: 0.15, lid: 0.3 }, look: [{ x: -0.5, y: -0.5 }], thing: (K) => T.notes(K, 1), when: 'awake' },
  { name: 'stretch', time: 1.7, face: { ew: 0.155, eh: 0.06, arc: -1, ey: -0.07, mw: 0.17, mc: 0.05 }, hop: -3.4, end: 3.2 },
  { name: 'firefly', time: 3.2, look: Array.from({ length: 13 }, (_, i) => { const p = T.flyAt((i / 12) * 3.2); return { x: p.x * 0.8, y: p.y * 0.8 }; }), thing: T.firefly },
  { name: 'peek', time: 1.6, face: { lid: 0.42, slant: 0.1, mw: 0.16, smirk: 0.02 }, look: [{ x: 0.85, y: 0.2 }, { x: 0.85, y: 0.2 }, null], when: 'awake' },
  { name: 'hum', time: 2.4, face: { ew: 0.155, eh: 0.05, arc: -1, mw: 0.18, mc: 0.07 }, beat: (t) => ({ up: 0, squash: 0, tilt: Math.sin(t * 4) * 0.1 }) },
  { name: 'yawn', time: 2.6, face: { ew: 0.15, eh: 0.05, arc: -1, ey: -0.09, mw: 0.1, mc: 0, mo: 0.17, my: 0.15 }, hop: -1.6, when: 'tired' },
  { name: 'nod', time: 2.2, face: { lid: 0.86, ey: 0.03, my: 0.19, lean: 0.12, lit: 0.3 }, end: 2.4, when: 'tired' },
  { name: 'doze', time: 3.4, face: { ew: 0.155, eh: 0.05, arc: -1, ey: 0.01, mw: 0.09, mc: 0.02, lit: 0.26 }, thing: T.zed, when: 'tired' },
];
/** @param last what he did before that, newest first @param mood 'awake', 'late' or 'tired' @param dice a number from 0 to 1 */
export function whimFor(dice, last = [], mood = 'awake') {
  const fit = WHIMS.filter((w) => (!w.when || w.when === (mood === 'tired' ? 'tired' : 'awake')) && !last.slice(0, 3).includes(w.name) && (mood !== 'tired' || !['firefly'].includes(w.name)));
  return fit[Math.min(fit.length - 1, Math.floor(dice * fit.length))];
}
