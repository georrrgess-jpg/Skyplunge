'use strict';
// Marks on the screen: smooth ink, and labels that cover nothing that matters.
const test = require('node:test');
const assert = require('node:assert/strict');

const dice = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const meet = (a, b) => a.x + a.w > b.x + 0.5 && b.x + b.w > a.x + 0.5 && a.y + a.h > b.y + 0.5 && b.y + b.h > a.y + 0.5;
const pts = (s) => s.split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => ({ x, y }));
const W = 1920, H = 1080, BAR = { x: W / 2 - 235, y: 0, w: 470, h: 84 };

test('labels cover neither what was marked nor each other, and stay on the screen', async () => {
  const { placeLabels } = await import('../src/renderer/marks.js');
  for (let seed = 1; seed <= 150; seed++) {
    const r = dice(seed * 104729), labels = [];
    for (let i = 0, n = 1 + Math.floor(r() * 9); i < n; i++) {
      for (let tries = 0; tries < 40; tries++) {
        const target = { w: 6 + r() * 220, h: 6 + r() * 60 };
        Object.assign(target, { x: r() * (W - target.w), y: r() * (H - target.h) });
        if (labels.some((l) => meet({ x: l.target.x - 70, y: l.target.y - 70, w: l.target.w + 140, h: l.target.h + 140 }, target))) continue;
        labels.push({ id: i, w: 90 + r() * 260, h: 48 + (r() < 0.3 ? 26 : 0), gap: 12, target });
        break;
      }
      // They come one after the other, and those that stand should not have to jump about.
      const spots = placeLabels(labels, { w: W, h: H, keep: [BAR] });
      for (const l of labels) l.was = spots.get(l.id);
    }
    const boxes = labels.map((l) => ({ id: l.id, ...l.was, w: l.w, h: l.h }));
    boxes.forEach((b, i) => {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H, `seed ${seed}: label ${i} leaves the screen`);
      labels.forEach((l) => assert.ok(!meet(b, l.target), `seed ${seed}: label ${i} covers what ${l.id} is about`));
      boxes.slice(0, i).forEach((o) => assert.ok(!meet(b, o), `seed ${seed}: labels ${i} and ${o.id} overlap`));
      assert.ok(!meet(b, BAR), `seed ${seed}: label ${i} is under Bob's bar`);
    });
  }
});

test('labels of a menu stand in one column, in the order of the menu', async () => {
  const { placeLabels } = await import('../src/renderer/marks.js');
  const labels = [];
  for (let i = 0; i < 6; i++) {
    labels.push({ id: i, w: 120 + i * 20, h: 50, gap: 12, target: { x: 10, y: 80 + i * 44, w: 220, h: 40 } });
    const spots = placeLabels(labels, { w: W, h: H, keep: [BAR] });
    for (const l of labels) l.was = spots.get(l.id);
  }
  assert.equal(new Set(labels.map((l) => l.was.x)).size, 1);
  labels.reduce((a, b) => (assert.ok(b.was.y >= a.was.y + a.h + 8), b));
});

test('a mark around a whole window has its label inside, and a corner is no problem', async () => {
  const { placeLabels } = await import('../src/renderer/marks.js');
  const one = (target, w = 300, h = 50) => placeLabels([{ id: 0, w, h, gap: 12, target }], { w: W, h: H, keep: [BAR] }).get(0);
  const s = one({ x: 4, y: 4, w: W - 8, h: H - 8 });
  assert.ok(s.x >= 10 && s.y >= 10 && s.x + 300 <= W - 10 && s.y + 50 <= H - 10 && !s.apart, 'inside, clear of the line');
  for (const [x, y] of [[0, 0], [W - 30, 0], [0, H - 30], [W - 30, H - 30]]) assert.ok(!meet({ ...one({ x, y, w: 30, h: 30 }), w: 300, h: 50 }, { x, y, w: 30, h: 30 }));
  assert.ok(Number.isFinite(one({ x: 900, y: 500, w: 6, h: 6 }, 1900, 1070).x), 'a label as big as the screen');
});

test('pen lines pass through every point, are soft where soft is meant, and keep their corners', async () => {
  const { curve, ribbon, path } = await import('../src/renderer/marks.js');
  const far = (line, p) => Math.min(...line.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
  // The sharpest turn between neighbouring points of the finished line, in degrees.
  const sharpest = ({ line }) => Math.max(...line.slice(2).map((c, i) => {
    const [a, b] = [line[i], line[i + 1]], d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3;
  }));
  const wave = pts('0,60 50,0 100,60 150,120 200,60 250,0 300,60'), star = pts('100,0 160,180 10,70 190,70 40,180 100,0'), square = pts('0,0 100,0 100,100 0,100 0,0'), tick = pts('0,60 40,100 120,0');
  const ring = Array.from({ length: 9 }, (_, i) => ({ x: 100 + 80 * Math.cos((i * Math.PI) / 4), y: 100 + 80 * Math.sin((i * Math.PI) / 4) }));
  for (const shape of [wave, star, square, tick, ring]) {
    const c = curve(shape);
    for (const p of shape) assert.ok(far(c.line, p) < 1, 'runs through what was given');
    assert.doesNotMatch(ribbon(c.line, 6) + path(c.line), /NaN|Infinity/);
  }
  assert.ok(sharpest(curve(wave)) < 40, 'a wave is round');
  assert.ok(sharpest(curve(ring)) < 15, 'a ring is round');
  assert.ok(sharpest(curve(star)) > 120 && sharpest(curve(square)) > 80 && sharpest(curve(tick)) > 80, 'corners stay');
  const r = curve(ring);
  assert.ok(r.closed && r.line.every((p) => Math.abs(Math.hypot(p.x - 100, p.y - 100) - 80) < 3), 'eight points make a real circle');
  for (const odd of [[], pts('5,5'), pts('5,5 5,5'), pts('0,0 1,0'), pts('0,0 0,0 0,0 90,90')]) assert.doesNotMatch(ribbon(curve(odd).line, 6), /NaN|Infinity/);
});

test('an arrow points at its target without covering it', async () => {
  const { arrow } = await import('../src/renderer/marks.js');
  for (const [x, y] of [[300, 0], [0, 300], [-300, 0], [0, -300], [200, -150], [9, 4]]) {
    const a = arrow({ x: 500, y: 500 }, { x: 500 + x, y: 500 + y }, 7), off = Math.hypot(a.tip.x - 500 - x, a.tip.y - 500 - y);
    assert.ok(off > 0.5 && off < 6);
    assert.doesNotMatch(a.head, /NaN/);
  }
});

test('ink that is still flowing already has the width it will keep', async () => {
  const { curve, ribbon, lengthOf } = await import('../src/renderer/marks.js');
  const { line } = curve(pts('0,0 200,40 400,0')), long = lengthOf(line);
  const first = (d) => d.slice(1).split('L').slice(0, 12).join();
  assert.equal(first(ribbon(line.slice(0, 40), 6, undefined, long)), first(ribbon(line, 6)));
  assert.doesNotMatch(ribbon(line.slice(0, 2), 6, undefined, long), /NaN/);
});

test('a label covers calm parts of the screen rather than words', async () => {
  const { placeLabels } = await import('../src/renderer/marks.js'), { busyMap } = require('../src/main/busy');
  // A page in grey: lines of text below the button, nothing on its right.
  const look = new Uint8Array(384 * 216).fill(250), text = (x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y++) if (y % 5 < 3) for (let x = x0; x < x1; x++) look[y * 384 + x] = (x * 7 + y * 3) % 5 < 2 ? 60 : 235;
  };
  text(60, 112, 200, 180);
  const busy = busyMap(look), target = { x: 420, y: 500, w: 120, h: 44 }, label = { id: 1, w: 230, h: 48, gap: 12, target };
  assert.deepEqual([busy.w, busy.h], [96, 54]);
  const at = (map) => placeLabels([label], { w: W, h: H, busy: map }).get(1);
  assert.equal(at(null).side, 'below', 'the usual side');
  const spot = at(busy), box = { ...spot, w: label.w, h: label.h };
  assert.ok(!meet(box, { x: 60 * 5, y: 112 * 5, w: 140 * 5, h: 68 * 5 }), `stands on the words, ${spot.side}`);
  assert.ok(Math.hypot(spot.x + 115 - 480, spot.y + 24 - 522) < 260, 'and still beside the button');
  // One short word counts as well, the line of a table does not.
  const table = new Uint8Array(384 * 216).fill(250), put = (x0, y0, x1, y1) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) table[y * 384 + x] = (x + y) % 3 ? 235 : 60;
  };
  for (let x = 20; x < 364; x++) table[112 * 384 + x] = 200;
  assert.equal(at(busyMap(table)).side, 'below');
  put(90, 115, 102, 119);
  const other = at(busyMap(table)), wide = { ...other, w: label.w, h: label.h };
  assert.ok(!meet(wide, { x: 450, y: 575, w: 60, h: 20 }), `covers the word, ${other.side}`);
  // Where everything is full, it stays where it belongs.
  text(0, 0, 384, 216);
  assert.equal(at(busyMap(look)).side, 'below');
  assert.equal(busyMap(new Uint8Array(10)), null, 'another size says nothing');
  // The labels of a menu stay one column, also when there are words beside some of its lines.
  const menu = new Uint8Array(384 * 216).fill(250);
  for (let y = 16; y < 60; y++) if (y % 9 < 4) for (let x = 55; x < 80; x++) menu[y * 384 + x] = (x + y) % 3 ? 235 : 60;
  const list = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i, w: 140 + (i % 3) * 60, h: 50, gap: 12, target: { x: 14, y: 83 + i * 44, w: 212, h: 40 } }));
  const places = [...placeLabels(list, { w: W, h: H, busy: busyMap(menu) }).values()];
  assert.equal(new Set(places.map((q) => q.x)).size, 1, places.map((q) => `${q.x} ${q.y}`).join(', '));
});

/** A page in grey, 384 by 216, on which words are written: [left, top, right, bottom] in pixels of the screen. */
const pageWith = (...words) => {
  const look = new Uint8Array(384 * 216).fill(250);
  for (const box of words) {
    const [x0, y0, x1, y1] = box.map((v) => Math.round(v / 5));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) look[y * 384 + x] = (x + y) % 3 ? 90 : 215;
  }
  return look;
};
// A menu on the left; beside it a caption, a large figure and the first column of a table.
const MENU = [[30, 180, 115, 195], [30, 225, 105, 240], [30, 270, 70, 285], [30, 315, 70, 330], [30, 360, 95, 380]];
const FIGURE = [295, 190, 430, 215], BESIDE = [[295, 160, 400, 175], [300, 315, 385, 330], [300, 365, 415, 380], [300, 415, 400, 430], [300, 465, 395, 480], [705, 190, 820, 215]];
const boxOf = ([x0, y0, x1, y1]) => ({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });

test('the words that a point is on are found, and nothing is made up where there are none', () => {
  const { wordsAt } = require('../src/main/busy'), look = pageWith(...MENU, FIGURE, ...BESIDE), r = dice(7);
  for (let y = 60; y < 180; y++) for (let x = 180; x < 300; x++) look[y * 384 + x] = r() * 255; // a photograph
  const at = (x, y, l = look) => {
    const b = wordsAt(l, x / W, y / H);
    return b && [b.x * W, b.y * H, (b.x + b.w) * W, (b.y + b.h) * H].map(Math.round);
  };
  for (const box of [...MENU, FIGURE]) assert.deepEqual(at((box[0] + box[2]) / 2, (box[1] + box[3]) / 2), box);
  assert.deepEqual(at(72, 172), MENU[0], 'also a little beside it');
  assert.equal(at(180, 230), null, 'nothing there');
  assert.equal(at(1200, 600), null, 'a picture is no word');
  // An entry with a colour behind it, in a dark window.
  const dark = pageWith(MENU[1]).map((v) => 255 - v);
  for (let y = 43; y < 50; y++) for (let x = 3; x < 45; x++) dark[y * 384 + x] += 14;
  assert.deepEqual(at(70, 232, dark), MENU[1]);
  assert.equal(at(70, 232, new Uint8Array(9)), null);
  assert.equal(at(-5, 2000), null);
});

test('the labels of five entries of a menu leave the large figure free, and no tail ends on a word', async () => {
  const { placeLabels, reach } = await import('../src/renderer/marks.js'), { busyMap } = require('../src/main/busy');
  const busy = busyMap(pageWith(...MENU, FIGURE, ...BESIDE)), labels = [];
  for (const [i, box] of MENU.entries()) {
    labels.push({ id: i, w: [170, 243, 202, 280, 180][i], h: 52, gap: 19, sides: ['above', 'below', 'right', 'left'], target: { ...boxOf(box), off: 4 } });
    const spots = placeLabels(labels, { w: W, h: H, keep: [BAR], busy });
    for (const l of labels) l.was = spots.get(l.id);
  }
  const boxes = labels.map((l) => ({ ...l.was, w: l.w, h: l.h })), say = boxes.map((b) => `${Math.round(b.x)} ${Math.round(b.y)}`).join(', ');
  assert.equal(new Set(boxes.map((b) => b.x)).size, 1, `one column: ${say}`);
  boxes.reduce((a, b) => (assert.ok(b.y >= a.y + a.h + 8, 'in order'), b));
  const words = [...MENU, FIGURE, BESIDE.at(-1)].map(boxOf);
  boxes.forEach((b, i) => {
    for (const word of words) assert.ok(!meet(b, word), `label ${i} covers a word: ${say}`);
    assert.ok(b.y + b.h > MENU[0][1] - 90 && b.y < MENU[4][3] + 130, `not far from the menu: ${say}`);
    const end = reach(labels[i].target, b);
    for (const word of words) assert.ok(!meet({ x: end.x, y: end.y, w: 0, h: 0 }, { x: word.x - 2, y: word.y - 2, w: word.w + 4, h: word.h + 4 }), `tail ${i} ends on a word`);
  });
});

test('a tail ends at the edge that faces the label, an arrow at the edge of the words it points at', async () => {
  const { reach, stopAt } = await import('../src/renderer/marks.js'), thing = { x: 100, y: 100, w: 90, h: 20, off: 4 };
  const from = (x, y, t = thing) => Object.values(reach(t, { x, y, w: 200, h: 50 })).map(Math.round);
  assert.deepEqual(from(400, 85), [194, 110], 'right');
  assert.deepEqual(from(-250, 85), [96, 110], 'left');
  assert.deepEqual(from(45, 160), [145, 124], 'below');
  assert.deepEqual(from(45, 20), [145, 96], 'above');
  assert.deepEqual(from(300, 0, { x: 97, y: 97, w: 6, h: 6 }), [100, 100], 'a bare point is pointed at itself');
  const [x, y] = from(400, 300, { x: 100, y: 100, w: 80, h: 80, round: true });
  assert.ok(Math.abs(Math.hypot(x - 140, y - 140) - 40) < 1.5, 'on the line of a circle');
  const tip = (a, b, box = thing) => Object.values(stopAt(a, b, box)).map(Math.round);
  assert.deepEqual(tip({ x: 145, y: 400 }, { x: 145, y: 110 }), [145, 125]);
  assert.deepEqual(tip({ x: 400, y: 110 }, { x: 145, y: 110 }), [195, 110]);
  const [, low] = tip({ x: 0, y: 300 }, { x: 145, y: 110 });
  assert.equal(low, 125, 'slanting in from below');
  for (const [a, b, box] of [[{ x: 0, y: 0 }, { x: 700, y: 500 }], [{ x: 0, y: 0 }, { x: 145, y: 110 }, null], [{ x: 110, y: 105 }, { x: 170, y: 110 }]]) assert.deepEqual(tip(a, b, box), [b.x, b.y], 'nothing to stop at');
});

test('no tail runs through another label', async () => {
  const { placeLabels, reach } = await import('../src/renderer/marks.js');
  // Three entries of a menu at the top, each with a label wider than itself.
  const labels = [[110, 145], [172, 205], [232, 275]].map(([a, b], i) => ({ id: i, w: 230, h: 52, gap: 19, sides: ['above', 'below', 'right', 'left'], target: { x: a, y: 20, w: b - a, h: 15, off: 4 } }));
  const spots = placeLabels(labels, { w: W, h: H, keep: [BAR] });
  for (const l of labels) {
    const s = { ...spots.get(l.id), w: l.w, h: l.h }, end = reach(l.target, s), from = { x: Math.max(s.x, Math.min(end.x, s.x + s.w)), y: Math.max(s.y, Math.min(end.y, s.y + s.h)) };
    for (const o of labels) for (let t = 0; o !== l && t <= 1; t += 0.02) {
      const p = { x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t, w: 0, h: 0 };
      assert.ok(!meet(p, { ...spots.get(o.id), w: o.w, h: o.h }), `${l.id} through ${o.id}`);
    }
  }
});
