'use strict';
// The cut as an editor sees it: every track over the seconds, small enough to stand above the pictures of the film. The judge sees at one
// look whether the shots are of different lengths, a title stays long enough and the music goes on to the end.
const { stamp } = require('./list');

const LEFT = 84, ROW = 24, GAP = 4;
const HUES = [[70, 120, 190], [170, 100, 60], [80, 150, 90], [150, 80, 150], [170, 140, 50], [60, 150, 160], [180, 80, 90], [110, 110, 180]];
const GREY = [130, 135, 150], INK = [240, 240, 240];

/** Steps for the seconds underneath, so that they never touch: 1, 2, 5, 10, 15, 30 … */
const stepOf = (sec, most) => [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => sec / s <= most) || 7200;

/**
 * @param cut from ./edit
 * @param wave the loudest point of each column of the finished sound, 0 to 1, or nothing
 * @returns { high, draw(sheet, y) } for ./look.sheet
 */
function strip(cut, wave = []) {
  const sec = cut.frames / cut.fps, ids = Object.keys(cut.media), hue = (id) => HUES[ids.indexOf(id) % HUES.length];
  const block = (list, name, colour) => list.map((v) => ({ a: v.at / cut.fps, b: (v.at + v.frames) / cut.fps, name: name(v), colour: colour(v), cross: v.cross ? v.cross.frames / cut.fps : 0 }));
  const rows = [
    ['TITLES', block(cut.titles, (t) => t.text.replace(/\s+/g, ' '), () => [120, 100, 40])],
    ['OVER', block(cut.over, (v) => v.media, (v) => hue(v.media))],
    ['CLIPS', block(cut.video, (v) => v.media, (v) => hue(v.media))],
    ['WORDS', cut.captions.map((c) => ({ a: c.from, b: c.to, name: '', colour: [150, 150, 160] }))],
    ['MUSIC', block(cut.music, (m) => m.media, () => [50, 110, 80])],
  ].filter(([, list]) => list.length);
  const tall = wave.length ? 40 : 0;
  return {
    high: rows.length * (ROW + GAP) + (tall ? tall + GAP : 0) + 30,
    draw(p, top) {
      const wide = p.width - LEFT - 8, x = (t) => LEFT + (Math.min(t, sec) / sec) * wide;
      let y = top;
      for (const [name, list] of rows) {
        p.text(6, y + 5, name, GREY).box(LEFT, y, wide, ROW, [30, 33, 42]);
        for (const b of list) {
          const from = x(b.a), w = Math.max(1, x(b.b) - from - (x(b.b) - from > 3 ? 1 : 0));
          p.box(from, y, w, ROW, b.colour);
          if (b.cross) p.box(from, y, Math.max(2, x(b.a + b.cross) - from), 4, INK); // how long it blends in
          const room = Math.floor((w - 6) / 12);
          if (room >= Math.min(2, b.name.length) && b.name) p.text(from + 4, y + 6, b.name.slice(0, room), INK);
        }
        y += ROW + GAP;
      }
      if (tall) {
        p.text(6, y + 13, 'SOUND', GREY).box(LEFT, y, wide, tall, [30, 33, 42]);
        for (let i = 0; i < wide; i++) { const h = Math.round(tall * Math.min(1, wave[Math.min(wave.length - 1, Math.floor((i / wide) * wave.length))] || 0)); if (h) p.box(LEFT + i, y + (tall - h) / 2, 1, h, [110, 190, 250]); }
        y += tall + GAP;
      }
      for (const m of cut.markers) p.box(x(m.at / cut.fps), top, 2, y - top, [120, 230, 140]);
      const step = stepOf(sec, 14);
      for (let t = 0; t < sec - step * 0.4; t += step) p.box(x(t), y, 1, 5, GREY).text(x(t) + 3, y + 4, t < 60 ? String(t) : stamp(t), GREY);
    },
  };
}

module.exports = { strip };
