'use strict';
// Which seconds of a tutorial are worth a still: where the speaker names something to do, and where a menu or a box
// comes up in the picture. Never more than 40, and none that shows the same as the one before. The small grey pictures
// that show a change are compared here and dropped.
const { hintsIn } = require('./hints');

const MOST = 40, APART = 1.6;
const SHOWN = 1.1; // a second after the words, what they name can be seen
const WORTH = { menu: 3, press: 3, choose: 3, right: 3, double: 2, turn: 2.6, set: 2.6, tool: 2.4, open: 2.2, type: 2, drag: 1.6, key: 1.2 };
const PROBES = 120, STEP = 4;

/** Seconds at which to look for a change, where nobody says anything that helps. */
function probesFor(length, hints, from = 0) {
  const step = Math.max(STEP, (length - from) / PROBES), out = [];
  for (let t = from + step / 2; t < length; t += step) if (!hints.some((h) => Math.abs(h.at + SHOWN - t) < step / 2)) out.push(Math.round(t * 10) / 10);
  return out;
}

const value = (s, i) => s.charCodeAt(i) - 65;
/**
 * What has changed between two small grey pictures: whether an upright box has come up, as menus and dialogs do. A film
 * that moves changes all over, and a pointer hardly at all.
 * @returns { share: of the picture that is another, box: true for a menu or a dialog }
 */
function changed(a, b) {
  if (!a || !b || a.w !== b.w || a.h !== b.h) return { share: 1, box: false };
  const { w, h } = a, on = new Uint8Array(w * h);
  let n = 0, x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < w * h; i++) {
    if (Math.abs(value(a.grey, i) - value(b.grey, i)) < 4) continue;
    on[i] = 1; n++;
    const x = i % w, y = (i / w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const share = n / (w * h);
  if (share < 0.004) return { share, box: false };
  // Rows and columns with only a few such spots, as the pointer leaves them, don't count for the box.
  const rows = [], cols = [];
  for (let y = y0; y <= y1; y++) { let k = 0; for (let x = x0; x <= x1; x++) k += on[y * w + x]; rows.push(k); }
  for (let x = x0; x <= x1; x++) { let k = 0; for (let y = y0; y <= y1; y++) k += on[y * w + x]; cols.push(k); }
  const top = Math.max(...rows), side = Math.max(...cols), tall = rows.filter((k) => k > top * 0.35).length, wide = cols.filter((k) => k > side * 0.35).length;
  const full = n / Math.max(1, wide * tall), size = (wide * tall) / (w * h);
  return { share, box: full > 0.45 && size > 0.008 && size < 0.6 && wide > 3 && tall > 3 };
}

/** @param shots [{ at, w, h, grey }] in order  @returns the seconds at which a menu or a box is new, and those at which the scene is another */
function newBoxes(shots) {
  const boxes = [], scenes = [];
  for (let i = 1; i < shots.length; i++) {
    const c = changed(shots[i - 1], shots[i]);
    if (c.box) boxes.push(shots[i].at);
    else if (c.share > 0.25) scenes.push(shots[i].at);
  }
  return { boxes, scenes };
}

/**
 * The seconds for the stills, in order: { at, why: 'said' | 'box' | 'scene', hint }.
 * @param hints from hints.js  @param boxes where the picture has changed to a menu or a dialog
 */
function pick({ hints, boxes = [], length, from = 0, to = length }, most = MOST) {
  const all = [
    ...hints.map((h) => ({ at: h.at + SHOWN, why: 'said', hint: h, worth: (WORTH[h.does] || 1) + (h.value ? 0.4 : 0) + (boxes.some((b) => Math.abs(b - h.at) < 3) ? 1 : 0) })),
    ...boxes.map((at) => ({ at: at + 0.3, why: 'box', worth: 2.5 })),
  ].filter((m) => m.at >= from && m.at < Math.max(to - 0.3, from + 0.1)).sort((a, b) => a.at - b.at);
  const near = [];
  for (const m of all) {
    const last = near.at(-1);
    if (last && m.at - last.at < APART) { if (m.worth > last.worth) near[near.length - 1] = { ...m, hint: m.hint || last.hint }; continue; }
    near.push({ ...m });
  }
  // Too many: the least worth goes first, and among equals the one that stands closest to its neighbour.
  while (near.length > most) {
    let least = 0, low = Infinity;
    near.forEach((m, i) => {
      const gap = Math.min(m.at - (near[i - 1]?.at ?? -30), (near[i + 1]?.at ?? length + 30) - m.at), n = m.worth + Math.min(gap, 20) / 12;
      if (n < low) { low = n; least = i; }
    });
    near.splice(least, 1);
  }
  return near.map((m) => ({ at: Math.round(m.at * 100) / 100, why: m.why, ...(m.hint ? { hint: m.hint } : {}) }));
}

module.exports = { pick, probesFor, changed, newBoxes, hintsIn, MOST };
