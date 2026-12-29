'use strict';
// Optional offline test, separate from photos-bench.js. Run with:
// node test/photos-pairs-holdout.js COCO_FOLDER [PREPARED_MODEL_FOLDER] [--dev]
// Needs the remaining val2017 images, instances_val2017.json and the already unpacked
// TinyCLIP files. Nothing is downloaded. Use the same decoded images for both rankings.
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { Speech } = require('../src/main/photos/net');
const { Worker } = require('../src/main/photos/photos');
const { Models } = require('../src/main/photos/model');
const { Store, LONG } = require('../src/main/photos/store');
const { Finder } = require('../src/main/photos/find');
const { lookOf } = require('../src/main/photos/same');
const { understand } = require('../src/main/photos/ask');
const { Places } = require('../src/main/photos/places');
const { photos, pairs } = require('./photos-bench.json');

// Keep both images and queries disjoint between development and evaluation. The
// published benchmark is excluded from both. Never split on retrieval results.
const hash = (text) => [...text].reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
function reserve({ images, categories, annotations }, split = 'all') {
  const include = (n) => split === 'all' || (n % 3 === 0) === (split === 'dev');
  const used = new Set(photos.split(' ').map(Number));
  const labels = new Map(images.filter((r) => !used.has(r.id) && include(r.id)).map((r) => [r.id, new Set()]));
  const names = new Map(categories.map((r) => [r.id, r.name]));
  for (const a of annotations) labels.get(a.image_id)?.add(names.get(a.category_id));
  const known = new Set(pairs.map(([, names]) => names));
  const queries = [];
  const article = (s) => /^(?:skis|scissors)$/.test(s) ? s : `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
  const things = [...names.values()].filter((s) => s !== 'person').sort();
  for (const [i, a] of things.entries()) for (const b of things.slice(i + 1)) {
    if (known.has(`${a} ${b}`) || known.has(`${b} ${a}`)) continue;
    const text = `${article(a)} and ${article(b)}`;
    if (!include(hash(text))) continue;
    const right = new Set();
    for (const [id, tags] of labels) if (tags.has(a) && tags.has(b)) right.add(id);
    if (right.size >= 5) queries.push({ text, right });
  }
  return { ids: [...labels.keys()], queries };
}

async function main(root, dir = path.join(root, 'bob-bench', 'library', 'photo-models')) {
  if (!new Models({ dir }).has('photos')) throw new Error('Missing prepared photo models. This check never downloads them.');
  const split = process.argv.includes('--dev') ? 'dev' : 'test';
  const { ids, queries } = reserve(JSON.parse(fs.readFileSync(path.join(root, 'annotations', 'instances_val2017.json'), 'utf8')), split);
  if (!ids.length || !queries.length) throw new Error('No held-out data');
  const file = (id) => path.join(root, 'val2017', `${String(id).padStart(12, '0')}.jpg`);
  for (const id of ids) fs.accessSync(file(id), fs.constants.R_OK);
  const store = new Store(':memory:'), source = new Map(), places = new Places();
  const speech = await Speech.open(dir);
  const rig = require('./photos-rig'), dark = await rig.darkroom();
  try {
    // Give rows stable IDs before parallel encoding so ties never depend on speed.
    const queue = ids.map((id) => ({ id, row: store.add({ file: file(id), root, mtime: id, size: fs.statSync(file(id)).size }) }));
    const encode = async () => {
      const eyes = new Worker(rig.spawn, 'eyes');
      try {
        while (queue.length) {
          const { id, row } = queue.shift(), photo = await dark.photo({ bytes: fs.readFileSync(file(id)) });
          if (Math.min(photo.w, photo.h) < 180) continue;
          const vector = await eyes.ask('see', { dir, views: photo.views }, 60000);
          store.done(row, { ...photo, vector, look: lookOf(photo.gray) });
          source.set(row, id);
        }
      } finally {
        eyes.end();
      }
    };
    const workers = Math.max(1, Math.min(8, Number(process.env.BOB_PHOTO_WORKERS) || 1));
    await Promise.all(Array.from({ length: workers }, encode));
    const buf = fs.readFileSync(path.join(dir, 'usual.bin'));
    const all = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    const deps = { store, say: (list) => speech.say(list) };
    const before = new Finder(deps), after = new Finder(deps);
    before.usual = after.usual = Array.from({ length: all.length / LONG }, (_, i) => all.subarray(i * LONG, (i + 1) * LONG));
    before.rankPair = async (_, score) => score;
    console.log(`${split} images indexed ${source.size}/${ids.length}, new pairs ${queries.length}. Each line gives hits on the wall before and after.`);
    const totals = [{ name: 'caption', first: 0, wall: 0 }, { name: 'pair', first: 0, wall: 0 }];
    for (const { text, right } of queries) {
      const q = understand(text, { places }), hits = [], could = Math.min(12, right.size);
      for (const [i, finder] of [before, after].entries()) {
        const result = await finder.search(q), got = result.ids.map((row) => source.get(row));
        hits.push(got.filter((id) => right.has(id)).length);
        totals[i].first += right.has(got[0]);
        totals[i].wall += hits[i] / could;
      }
      console.log(text, hits.join(' -> '), 'of', could);
    }
    for (const r of totals) console.log(r.name, 'first', r.first / queries.length, 'mean fraction on wall', r.wall / queries.length);
  } finally {
    store.close();
    await speech.close();
    await dark.close();
  }
}

if (require.main === module) {
  if (!process.argv[2]) throw new Error('Supply the COCO benchmark folder');
  main(...process.argv.slice(2).filter((arg) => arg !== '--dev')).catch((err) => (console.error(err.message), process.exit(1)));
}
module.exports = { reserve };
