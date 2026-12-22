'use strict';
const { SWATCHES } = require('../src/main/art/hand');

/** A piece of screen with a ribbon: `size` is that of a square, `step` from one to the next. */
function ribbon({ size = 18, step = 22, x: left = 545, y: top = 110, round = false, shade = 0, rows = 2, width = 900, height = 260 } = {}) {
  const data = new Uint8Array(width * height * 4);
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647), Math.round(((seed / 2147483647) * 2 - 1) * shade));
  const put = (x, y, w, h, rgb, circle) => {
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      if (circle && Math.hypot(u - w / 2, v - h / 2) > w / 2) continue;
      data.set([...rgb.map((c) => Math.max(0, Math.min(255, c + noise()))), 255], ((y + v) * width + x + u) * 4);
    }
  };
  put(0, 0, width, height, [245, 246, 247]);
  put(left - 70, top, 30, 30, [0, 0, 0]); // the colour in hand, which is not the way to choose one
  put(left - 35, top, 30, 30, [255, 255, 255]);
  put(20, top, 14, 14, [237, 28, 36]); // an icon in one of the colours
  for (let i = 0; i < 60; i++) put(left + 11 * step + i, top, 1, 30, [Math.round(255 - i * 4), Math.round(i * 4), 128]); // the rainbow of "Edit colors"
  if (rows) SWATCHES.slice(0, rows * 10).forEach((s, i) => put(left + (i % 10) * step, top + Math.floor(i / 10) * step, size, size, s.rgb, round));
  put(0, 200, width, 60, [255, 255, 255]);
  return { px: { width, height, data }, at: (i) => [left + (i % 10) * step + size / 2, top + Math.floor(i / 10) * step + size / 2] };
}

module.exports = { ribbon };
