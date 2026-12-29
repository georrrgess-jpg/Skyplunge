'use strict';
// Ranking checks with invented directions. These measure no network or photo recognition accuracy.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Store, LONG } = require('../src/main/photos/store');
const { Finder } = require('../src/main/photos/find');
const { understand, joined } = require('../src/main/photos/ask');
const { pair, together } = require('../src/main/photos/pair');
const { unit } = require('../src/main/photos/net');

function direction(...parts) {
  const v = new Float32Array(LONG);
  v.set(parts);
  return unit(v);
}

function put(store, i, vector, kind = '') {
  const id = store.add({ file: `/test/${i}.jpg`, root: '/test', mtime: i, size: 1000, kind });
  store.done(id, { vector, w: 600, h: 400, sharp: 1, look: new Uint8Array(272), preview: new Uint8Array() });
  return id;
}

// Pairs outside photos-bench.json. The words don't decide which images contain both.
const pairs = [
  ['a violin', 'beside', 'a piano'], ['a canoe', 'on', 'a lake'],
  ['a parrot', 'in', 'a tree'], ['a windmill', 'behind', 'a barn'],
  ['a lantern', 'next to', 'a tent'], ['a fountain', 'in front of', 'a palace'],
  ['a towel', 'and', 'a sun hat'], ['a backpack', 'with', 'a water bottle'],
];

test('proxy for a caption dominated by either subject, a balanced caption and a strong relation', async (t) => {
  let seed = 1949;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = () => (random() + random() + random() + random() - 2) * 0.035;
  const results = [{ front: 0, wall: 0 }, { front: 0, wall: 0 }];
  let n = 0;
  for (const [a, link, b] of pairs) {
    const store = new Store(':memory:'), scores = new Map(), both = new Set();
    t.after(() => store.close());
    const text = `${a} ${link} ${b}`;
    scores.set(a, direction(1, 0, 0, 1));
    scores.set(b, direction(0, 1, 0, 1));
    // Each scene has its own background. Some show just one subject prominently.
    for (let i = 0; i < 320; i++) {
      const x = random() < 0.2, y = random() < 0.2;
      const signal = x && y ? 0.105 : 0.14;
      const detail = Float32Array.from({ length: LONG }, () => noise() * 2);
      detail.set([x * signal + noise(), y * signal + noise(), (x && y) * 0.06 + noise(), 0.2 + noise()]);
      const id = put(store, i, unit(detail));
      if (x && y) both.add(id);
    }
    const deps = { store, say: async ([s]) => scores.get(s) };
    const before = new Finder(deps), after = new Finder(deps);
    before.rankPair = async (_, score) => score; // original full-caption ranking
    before.usual = after.usual = Array(10).fill(direction(0, 0, 0, 1));
    for (const [x, y, context] of [[1, 0.3, 0.25], [0.3, 1, 0.25], [1, 1, 0.25], [0.5, 0.5, 1]]) {
      scores.set(text, direction(x, y, context, 1));
      // No free improvement from rephrasing in this proxy.
      scores.set(`a scene with both ${b} and ${a}`, scores.get(text));
      n++;
      for (const [i, finder] of [before, after].entries()) {
        const { ids } = await finder.search(understand(text));
        results[i].front += both.has(ids[0]);
        results[i].wall += ids.filter((id) => both.has(id)).length / Math.min(12, both.size);
      }
    }
  }
  t.diagnostic(`Synthetic only, ${n} searches, caption then pair. ${results.map((r) => `First ${r.front}/${n}, mean fraction on wall ${(r.wall / n).toFixed(3)}`).join(' → ')}`);
  assert.ok(results[1].front >= results[0].front);
  assert.ok(results[1].wall > results[0].wall);
});

test('only two short subjects, after the date, people and exclusions are understood', () => {
  const q = understand('show my photos of a striped scarf and a wool hat in 2020 without people');
  assert.deepEqual(pair(q.text), ['a striped scarf', 'a wool hat']);
  assert.equal(q.people, 'none');
  assert.ok(q.when);
  const same = understand('show me my photos of both a drum and a violin together in the same picture from 2022');
  assert.equal(same.when.label, '2022');
  assert.equal(same.text, 'both a drum and a violin together');
  assert.deepEqual(pair(same.text), ['a drum', 'a violin']);
  assert.deepEqual(pair(joined(understand('a sailboat'), understand('and a lighthouse')).text), ['a sailboat', 'a lighthouse']);
  for (const text of ['a sailboat', 'red and green balloons', 'a black and white portrait', 'tea or coffee',
    'a rug with no fringe', 'a cloud in front of it', 'a vase on a shelf by the door', 'salt and pepper and oil',
    'a woman who is holding a book', 'a bicycle and the bicycle', 'a small striped kitten on a wool blanket']) assert.equal(pair(text), null, text);
});

test('the full caption still decides strong matches, and a flat subject cannot perturb the order', () => {
  const sentence = Float32Array.of(0.23, 0.25, ...Array(20).fill(0.1));
  const a = Float32Array.of(0.32, 0.28, ...Array(20).fill(0.1));
  const b = Float32Array.of(0.14, 0.16, ...Array(20).fill(0.06));
  const rank = together(sentence, sentence, a, b);
  assert.ok(rank[1] > rank[0] && rank[0] > Math.max(...rank.slice(2)));
  assert.deepEqual(together(sentence, sentence, a, b.fill(0.15)), sentence);
});

test('reusing cached subjects preserves confidence, dated result count and chronological sorting', async (t) => {
  const store = new Store(':memory:'), calls = [];
  t.after(() => store.close());
  const ids = Array.from({ length: 40 }, (_, i) => {
    const x = 0.02 + i * 0.005, y = 0.22 - x, z = 0.17 + (i % 5) * 0.002;
    return put(store, i, direction(x, y, z, Math.sqrt(1 - x * x - y * y - z * z)));
  });
  const finder = new Finder({ store, say: async ([s]) => (calls.push(s), direction(0, 0, 1)) });
  finder.usual = require('../src/main/photos/common').map((s) =>
    s === 'a bird' ? direction(1) : s === 'a horse' ? direction(0, 1) : direction(0, 0, 0, 0, 1));
  const text = 'a bird beside a horse';
  const result = await finder.search({ text, order: 'new' }, { most: 40 });
  assert.deepEqual(calls, [text, 'a scene with both a horse and a bird']);
  assert.deepEqual(result.ids, [...ids].reverse());
  assert.equal(result.sign.doubt, undefined);
});

test('the same shelf serves all parts of a query, even while indexing, with exclusions and paging intact', async (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const ids = Array.from({ length: 8 }, (_, i) => put(store, i, direction(i, 8 - i, i === 5 ? 5 : 0, 10), i === 7 ? 'screenshot' : ''));
  const text = 'a harp beside a flute', calls = [];
  const finder = new Finder({ store, say: async ([s]) => {
    calls.push(s);
    if (s === 'a harp') finder.stale();
    return { [text]: direction(1, 1), 'a scene with both a flute and a harp': direction(1, 1), 'a harp': direction(1), 'a flute': direction(0, 1), boxes: direction(0, 0, 1) }[s];
  } });
  const q = { ...understand(text + ' without boxes'), among: ids.slice(1), who: [ids.slice(2)] };
  const full = await finder.search(q);
  assert.deepEqual(calls, [text, 'boxes', 'a scene with both a flute and a harp', 'a harp', 'a flute']);
  assert.deepEqual([...full.ids].sort(), [ids[2], ids[3], ids[4], ids[6]]);
  assert.deepEqual((await finder.search(q, { most: 2, from: 1 })).ids, full.ids.slice(1, 3));
  assert.equal(finder.shelf, null);
  calls.length = 0;
  await finder.search({ text: 'a harp', not: ['a harp beside a flute'] });
  assert.deepEqual(calls, ['a harp', text]);
});

test('a person with an object uses the person detector softly and retains the action', async () => {
  const finder = new Finder({});
  const shelf = { people: Float32Array.of(-2, 2, 2) };
  const calls = [];
  finder.fit = async (s) => (calls.push(s), Float32Array.of(0.2, 0.2, 0.2));
  const action = Float32Array.of(0.22, 0.21, 0.19);
  const rank = await finder.rankPair(pair('someone holding a kite'), action, shelf);
  assert.deepEqual(calls, ['a kite']);
  assert.ok(rank[1] > rank[2] && rank[2] > rank[0]);
  assert.ok(rank[0] > 0, 'a weak person score is not a hard exclusion');
  assert.deepEqual(await finder.rankPair(pair('a child and a woman'), action, shelf), action);
});

test('the optional COCO holdout excludes published images and pairs, including the reverse order', () => {
  const { reserve } = require('./photos-pairs-holdout');
  const used = Number(require('./photos-bench.json').photos.split(' ')[0]);
  const images = [used, 800001, 800002, 800003, 800004, 800005].map((id) => ({ id }));
  const categories = ['dog', 'couch', 'chair', 'person', 'horse'].map((name, id) => ({ id, name }));
  const annotations = images.flatMap(({ id }) => categories.filter((c) => c.name !== 'horse' || id !== 800005)
    .map((c) => ({ image_id: id, category_id: c.id })));
  const { ids, queries } = reserve({ images, categories, annotations });
  assert.deepEqual(ids, images.slice(1).map((r) => r.id));
  assert.deepEqual(queries.map((q) => q.text), ['a chair and a couch', 'a chair and a dog']);
  assert.deepEqual([...queries[0].right], ids);
});

test('calibration and evaluation have disjoint photos and phrases', () => {
  const { reserve } = require('./photos-pairs-holdout');
  const images = Array.from({ length: 30 }, (_, i) => ({ id: 900000 + i }));
  const categories = ['plate', 'bowl', 'spoon', 'cup', 'glass'].map((name, id) => ({ id, name }));
  const annotations = images.flatMap(({ id }) => categories.map((c) => ({ image_id: id, category_id: c.id })));
  const notes = { images, categories, annotations };
  const dev = reserve(notes, 'dev'), held = reserve(notes, 'test');
  assert.ok(dev.queries.length && held.queries.length);
  assert.equal(held.ids.length + dev.ids.length, images.length);
  assert.ok(!dev.ids.some((id) => held.ids.includes(id)));
  assert.ok(!dev.queries.some((q) => held.queries.some((other) => q.text === other.text)));
});
