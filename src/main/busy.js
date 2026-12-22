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

module.exports = { busyMap };
