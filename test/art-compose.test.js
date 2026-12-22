'use strict';
// What Bob makes of simple words by himself: who is shown how, where, and how large.
const { test } = require('node:test');
const assert = require('node:assert');
const { compose } = require('../src/main/art/compose');
const { paint, readItem, PLACED, ALIASES } = require('../src/main/art/scene');
const { look } = require('../src/main/art/check');
const { commission } = require('../src/main/art/direct');
const { MOODS, SURPRISE } = require('../src/main/art/wish');

const of = (wish, o) => { const c = commission(`draw ${wish}`); return compose(c.subject || c.wish, { seed: wish, ...o }); };
/** The lines of a script that put one thing somewhere: [{ name, x, y, size, words }] */
const things = (script) => script.split(' | ').map((l) => ({ ...readItem(l), line: l })).filter((i) => PLACED.has(i.name)).map((i) => ({ name: i.name, x: i.n[0], y: i.n[1], size: i.n[2], words: i.words, line: i.line }));
const one = (script, name) => things(script).find((i) => i.name === name);

test('a pose, an age or a look is drawn, not dropped', () => {
  for (const [wish, line] of [
    ['a sleeping cat', /\| cat [^|]* asleep/], ['a koala sleeping in a tree', /\| branch [^|]*\| koala [^|]* asleep/], ['a fox lying in the snow', /\| fox [^|]* lying/], ['an owl asleep on a branch', /\| owl [^|]* asleep/],
    ['an old woman', /\| woman [^|]* old .*(?:grey|white) hair/], ['a portrait of an old man with a long white beard and glasses', /\| portrait [^|]*beard[^|]* old/], ['a man with curly black hair', /\| man [^|]*curly[^|]*black hair/],
    ['a cat sitting on a fence', /\| fence [^|]*\| cat /], ['a cat on a rooftop', /\| roof [^|]*\| cat /], ['two cats on a roof', /\| roof [^|]*\| cat [^|]*\| cat /], ['a frog on a lily pad', /\| oval [^|]*\| frog /], ['a butterfly on a sunflower', /\| sunflower [^|]*\| butterfly /],
  ]) {
    const r = of(wish);
    assert.ok(r.sure, `${wish}: ${r.missed}`);
    assert.match(r.script, line, wish);
  }
  // Closed eyes, and somebody grey: the pictures differ, too.
  const svg = (s) => paint(s, { w: 300, h: 200, seed: 'x' }).svg;
  for (const [a, b] of [['paper | cat 50 90 60', 'paper | cat 50 90 60 asleep'], ['paper | owl 50 90 60', 'paper | owl 50 90 60 asleep'], ['paper | portrait 50 100 80 man', 'paper | portrait 50 100 80 man old'], ['paper | man 50 90 60 red', 'paper | man 50 90 60 red beard']]) assert.notEqual(svg(a), svg(b), b);
});

test('what cannot be shown is missed, so that the model draws it', () => {
  for (const wish of ['a woman sleeping', 'a girl sitting on a bench', 'a bear standing', 'a horse lying down', 'an old car', 'a baby in the snow', 'a sad cat', 'a lonely man', 'a proud lion', 'a running horse', 'a cat in a box', 'a dog in a car', 'a fish in a bowl', 'a cat under an umbrella', 'a girl with a balloon', 'a birthday cake with balloons', 'a castle in the clouds',
    'a man on a horse', 'a cat in a boat', 'a cat holding a flower', 'a dog wearing a hat', 'a man with a red hat', 'a woman with blue eyes', 'a red and blue parrot', 'a lion in a cage', 'an elephant in a tree', 'a cat inside a pumpkin']) {
    const r = of(wish);
    assert.ok(!r?.sure, `${wish} -> ${r?.script}`);
  }
});

test('who sits on something touches it', () => {
  for (const [wish, seat, who] of [['a cat sitting on a fence', 'fence', 'cat'], ['a koala in a tree', 'branch', 'koala'], ['a black cat on a pumpkin', 'pumpkin', 'cat'], ['a rabbit on a mushroom', 'mushroom', 'rabbit']]) for (const ratio of [1.5, 1, 0.67]) {
    const { script } = of(wish, { ratio }), a = one(script, seat), b = one(script, who);
    assert.ok(b.y <= a.y && b.y > a.y - a.size, `${wish}: feet at ${b.y}, ${seat} from ${a.y - a.size} to ${a.y}`);
    assert.ok(b.x > 3 && b.x < 97 && b.y - b.size > 0, `${wish} at ${ratio}: ${b.line}`);
  }
});

test('what the picture is about is the largest thing in it, and near the middle', () => {
  const real = [['a windmill with a tulip', 'tulip', 0.35], ['a christmas tree with gifts in front of a cabin', 'gift', 0.6], ['a cat and a mouse', 'mouse', 0.6], ['a mouse and an elephant', 'mouse', 0.35], ['a woman with a dog', 'dog', 0.75], ['a house with a flower', 'flower', 0.4]];
  for (const wish of [...real.map((x) => x[0]), 'a cat in front of a house', 'a fox next to a tree', 'a dog and a car', 'a bird and a castle', 'a snowman with a penguin and a cabin', 'a tulip and a windmill']) for (const seed of ['a', 'b', 'c']) {
    const r = of(wish, { seed }), list = things(r.script), kinds = wish.replace(/christmas tree/, 'christmastree').split(' ').map((w) => (PLACED.has(w) ? w : ALIASES[w] || w)).filter((w) => PLACED.has(w)).slice(0, 1);
    const lead = wish.startsWith('a mouse and') ? 'elephant' : wish.startsWith('a woman') ? 'person' : kinds[0], main = one(r.script, lead);
    const named = list.filter((i) => i.line !== main.line && new RegExp(`\\b(?:${i.name}s?)\\b`).test(wish.replace('woman', 'person')) && !/scatter/.test(i.line));
    assert.ok(main && named.length, `${wish}: ${r.script}`);
    for (const i of named) assert.ok(i.size < main.size, `${wish}: ${i.line} is not smaller than ${main.line}`);
    assert.ok(Math.abs(main.x - 50) < 22, `${wish}: ${main.line}`);
    for (const i of [main, ...named]) assert.ok(i.x > 2 && i.x < 98, `${wish}: ${i.line}`);
  }
  for (const [wish, small, most] of real) { const l = things(of(wish).script), big = Math.max(...l.map((i) => i.size)); assert.ok(l.find((i) => i.name === small).size <= big * most, `${wish}: ${l.map((i) => i.line)}`); }
});

test('a field is a field: small ones far away, large ones near', () => {
  for (const [wish, kind] of [['a tulip field', 'tulip'], ['a windmill with tulips', 'tulip'], ['a girl in a sunflower field', 'sunflower'], ['sunflowers', 'sunflower']]) {
    const rows = of(wish).script.split(' | ').filter((l) => new RegExp(`^scatter \\d+ ${kind} `).test(l)).map((l) => l.split(' ').map(Number));
    assert.ok(rows.length >= 4, wish);
    assert.ok(rows.reduce((n, r) => n + r[1], 0) > 120, `${wish}: enough of them`);
    const near = [...rows].sort((a, b) => a[4] - b[4]);
    assert.ok(near[0][7] * 3 < near.at(-1)[7], `${wish}: ${near.map((r) => r[7])}`);
  }
});

test('no sun over a Christmas tree at night, and what stands behind it can be seen', () => {
  const { script } = of('a christmas tree with gifts in front of a cabin'), tree = one(script, 'christmastree'), cabin = one(script, 'cabin');
  assert.doesNotMatch(script, /\| sun /);
  assert.ok(Math.abs(tree.x - cabin.x) > 12, script);
});

test('“something …” is always something he can draw at once', () => {
  for (const [, list] of MOODS) for (const wish of list) assert.ok(of(wish)?.sure, `${wish}: ${of(wish)?.missed}`);
  for (const wish of SURPRISE) assert.ok(of(wish)?.sure, `${wish}: ${of(wish)?.missed}`);
});

test('skin and hair are not the colour of the clothes', () => {
  const { colours, words } = readItem('woman 40 90 60 blue dark skin grey hair');
  assert.equal(colours.length, 1);
  assert.ok(words.includes('dark') && words.includes('skin') && words.includes('grey'));
});

test('a scene from the model: no lone giant bird, no grass on the sea, no head in the air', () => {
  const svg = (s) => paint(s, { w: 600, h: 400, seed: 's' }).svg, count = (s, w) => svg(s).split(w).length - 1;
  assert.ok(count('sky day | birds', '<g transform="translate(') >= count('sky day', '<g transform="translate(') + 6, 'a flock');
  assert.equal(svg('sky day | sea 60 | grass 70'), svg('sky day | sea 60'), 'nothing grows on water');
  assert.notEqual(svg('sky day | sea 60 | blob #555 0 60 40 55 50 100 0 100 | grass 70'), svg('sky day | sea 60 | blob #555 0 60 40 55 50 100 0 100'), 'but on the cliff in it');
  assert.notEqual(svg('sky day | hills 60 | grass 90'), svg('sky day | hills 60'));
  assert.equal(svg('paper | portrait 50 55 85 man'), svg('paper | portrait 50 100 85 man'));
  // Straight is straight: a frame has corners.
  assert.match(svg('paper | line 1 10 10 50 10 50 50 straight'), /M[\d. ]+L/);
});

test('the critical look sees a half with nothing in it', () => {
  const W = 120, H = 80, picture = (fn) => { const data = new Uint8Array(W * H * 4).fill(255); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set(fn(x, y), (y * W + x) * 4); return { data, width: W, height: H }; };
  const sky = (y) => [120 + y, 180, 250 - y], box = (x, y, a, b) => x > 30 && x < 90 && y > a && y < b && (((x >> 2) + (y >> 2)) % 2 ? [40, 30, 60] : [220, 90, 40]);
  assert.deepEqual(look(picture((x, y) => box(x, y, 8, 40) || sky(y))).faults, ['empty']);
  assert.deepEqual(look(picture((x, y) => box(x, y, 60, 76) || sky(y))).faults, ['empty']);
  assert.deepEqual(look(picture((x, y) => box(x, y, 20, 74) || sky(y))).faults, []);
});

test('water runs pale in a watercolour by day and hardly at all in the dark, where it would be smoke', () => {
  const pale = (sky) => +/values="0 0 0 0 1  0 0 0 0 \.99  0 0 0 0 \.95  (\S+) 0 0 0/.exec(paint(`sky ${sky}\ncat 50 90 40`, { w: 600, h: 400, medium: 'watercolour' }).svg)[1];
  assert.ok(pale('day') > 1);
  for (const sky of ['night', 'storm', 'space']) assert.ok(pale(sky) < 0.3, sky);
});

test('what stands alone on the screen has air below it, and a bough comes without its tree', () => {
  for (const wish of ['a sleeping cat', 'a fox', 'a bicycle', 'a turtle']) {
    const [, y, size] = / \S+ (\S+) (\S+)/.exec(compose(wish, { alone: true, ratio: 1, seed: wish }).script.split(' | ').at(-1)).map(Number);
    assert.ok(y <= 92 && size <= 82, `${wish}: ${y} ${size}`);
  }
  const trunk = (clear) => paint('branch 60 70 40', { w: 600, h: 600, medium: 'flat', clear }).svg.includes('V170Z');
  assert.deepEqual([trunk(false), trunk(true)], [true, false]);
});
