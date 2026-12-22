'use strict';
// Where the screen is full of words and pictures, and where it is calm, so that
// Bob's labels need not cover what the user may want to read. It works on the
// small grey copy that comes with every screenshot.

const WIDE = 384, TALL = 216, CELL = 4; // the size of that copy, and of the squares it is judged by
const EDGE = 12; // steps between neighbours that are more than a soft shadow

/** @param look the grey copy, row by row  @returns { w, h, cells } with 0 for calm to 255 for full, or null */
function busyMap(look) {
  if (look?.length !== WIDE * TALL) return null;
  const w = WIDE / CELL, h = TALL / CELL, cells = new Uint8Array(w * h);
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      let across = 0, down = 0;
      for (let y = cy * CELL; y < (cy + 1) * CELL; y++) {
        for (let x = cx * CELL; x < (cx + 1) * CELL; x++) {
          const i = y * WIDE + x;
          if (x && Math.abs(look[i] - look[i - 1]) > EDGE) across++;
          if (y && Math.abs(look[i] - look[i - WIDE]) > EDGE) down++;
        }
      }
      // Letters and pictures change in both directions, the line of a table or the side of a box in one.
      cells[cy * w + cx] = Math.min(255, Math.min(across, down) * 64);
    }
  }
  return { w, h, cells };
}

const NEAR = [4, 3], GAP = 2, MOST = [110, 14]; // how far off a word may be, the space between two words, and what is no longer a line of writing

/**
 * The words that a point is on, such as an entry of a menu, so that a label can
 * point at their edge. All numbers are parts of the screen, 0 to 1.
 * @returns { x, y, w, h } or null when there is nothing there, or something large such as a picture
 */
function wordsAt(look, px, py) {
  if (look?.length !== WIDE * TALL || !(px >= 0 && px < 1 && py >= 0 && py < 1)) return null;
  const cx = Math.floor(px * WIDE), cy = Math.floor(py * TALL);
  const around = (dx, dy) => {
    const out = [];
    for (let y = Math.max(0, cy - dy); y <= Math.min(TALL - 1, cy + dy); y++) for (let x = Math.max(0, cx - dx); x <= Math.min(WIDE - 1, cx + dx); x++) out.push({ x, y, v: look[y * WIDE + x] });
    return out;
  };
  // The paper is what there is most of; the ink stands out from it at least a third as much as the darkest part.
  const count = new Array(33).fill(0), field = around(12, 5);
  for (const { v } of field) count[v >> 3]++;
  const most = count.indexOf(Math.max(...count)), same = field.filter(({ v }) => Math.abs((v >> 3) - most) < 2).map(({ v }) => v).sort((a, b) => a - b), paper = same[same.length >> 1];
  const close = around(...NEAR), strong = Math.max(18, Math.max(...close.map(({ v }) => Math.abs(v - paper))) / 3);
  const ink = (x, y) => x >= 0 && y >= 0 && x < WIDE && y < TALL && Math.abs(look[y * WIDE + x] - paper) > strong;
  const from = close.filter((p) => ink(p.x, p.y)).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
  if (!from) return null;
  let [x0, x1, y0, y1] = [from.x, from.x, from.y, from.y];
  const column = (x) => { for (let y = y0; y <= y1; y++) if (ink(x, y)) return true; };
  const row = (y) => { for (let x = x0; x <= x1; x++) if (ink(x, y)) return true; };
  for (let more = true; more; ) {
    more = false;
    for (let d = 1; d <= GAP; d++) {
      if (column(x0 - d)) (x0 -= d), (more = true);
      if (column(x1 + d)) (x1 += d), (more = true);
    }
    if (row(y0 - 1)) y0--, (more = true);
    if (row(y1 + 1)) y1++, (more = true);
    if (x1 - x0 >= MOST[0] || y1 - y0 >= MOST[1]) return null;
  }
  return { x: x0 / WIDE, y: y0 / TALL, w: (x1 - x0 + 1) / WIDE, h: (y1 - y0 + 1) / TALL };
}

module.exports = { busyMap, wordsAt };
