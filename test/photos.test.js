'use strict';
// Photo search without its network: what a sentence means, what stands in a photo, what is kept, what is found, when it
// works and when it stops, and how all of it goes again. How well it finds things is measured by test/photos-bench.js.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { when } = require('../src/main/photos/when');
const { understand, joined, nothing } = require('../src/main/photos/ask');
const { command } = require('../src/main/photos/voice');
const { Places, fits } = require('../src/main/photos/places');
const { factsOf } = require('../src/main/photos/facts');
const { Store, LONG } = require('../src/main/photos/store');
const { Finder } = require('../src/main/photos/find');
const { lookOf, groups } = require('../src/main/photos/same');
const { refresh } = require('../src/main/photos/scan');
const { Faces } = require('../src/main/photos/faces');
const { Models, FILES, size } = require('../src/main/photos/model');
const { Photos } = require('../src/main/photos/photos');
const { withFacts, safe } = require('./photos-rig');

const NOW = Date.UTC(2026, 11, 28, 12), DAY = 864e5, places = new Places();
const tmp = (name) => fs.mkdtempSync(path.join(home, `photos-${name}-`));
const until = async (fn, ms = 4000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 5)); } return false; };
const ask = (said, more) => understand(said, { now: NOW, places, names: [{ id: 1, name: 'Anna' }, { id: 2, name: 'Rose' }], ...more });
const short = (q) => [q.text, q.not.join('+'), q.people, q.where?.name || '', q.when?.label || '', q.who.map((g) => g.name).join('+')].join(' | ');

test('a sentence is taken apart into what, where, when, who and what not', () => {
  for (const [said, want] of [
    ['show me my photos of a red kayak on a lake last summer', 'a red kayak on a lake |  |  |  | Summer 2026 | '],
    ['my photos from Italy', ' |  |  | Italy |  | '],
    ['find my pictures of the dog on the beach in Portugal in 2019', 'the dog on the beach |  |  | Portugal | 2019 | '],
    ['my photos of a surfer in the waves from Spain', 'a surfer in the waves |  |  | Spain |  | '],
    ['photos of a boat on the sea near the coast in Portugal without people', 'a boat on the sea near the coast |  | none | Portugal |  | '],
    ['photos with nobody on them', ' |  | none |  |  | '],
    ['photos of a Christmas tree', 'a Christmas tree |  |  |  |  | '],
    ['my photos from Christmas', ' |  |  |  | Christmas | '],
    ['photos of lavender in the south of France', 'lavender |  |  | France |  | '],
    ['photos of Anna at the pool', 'at the pool |  |  |  |  | Anna'],
    ['photos of a rose', 'a rose |  |  |  |  | '],
    ['my beach photos without people', 'beach |  | none |  |  | '],
    ['my photos from the Alps in July 2021', ' |  |  | Alps | July 2021 | '],
    ['photos of Santorini', 'Santorini |  |  | Santorini |  | '],
    ['my pictures of cakes without candles', 'cakes | candles |  |  |  | '],
  ]) assert.equal(short(ask(said)), want, said);
  assert.equal(ask('my photos of a turkey').where?.soft ?? true, true, 'a turkey may be a bird');
  assert.equal(ask('my newest photos').order, 'new');
  assert.equal(ask('my screenshots from May').kind, 'screenshot');
});

test('one thing more joins what is there already, and the same thing said anew takes its place', () => {
  let q = ask('my beach photos');
  q = joined(q, ask('only from Italy'));
  q = joined(q, ask('without people'));
  assert.equal(short(q), 'beach |  | none | Italy |  | ');
  q = joined(q, ask('only from Spain'));
  assert.equal(q.where.name, 'Spain');
  assert.equal(nothing(ask('show me my photos')), true);
});

test('times: a feast, a season on either side of the equator, a span', () => {
  const day = (x) => new Date(x).toISOString().slice(0, 10), span = (s, o) => when(s, NOW, o)?.spans.map((p) => p.map((x) => (x === Infinity ? '' : day(x))));
  assert.deepEqual(span('in 2019'), [['2019-01-01', '2020-01-01']]);
  assert.deepEqual(span('Christmas 2022'), [['2022-12-20', '2022-12-28']]);
  assert.deepEqual(span('easter 2024'), [['2024-03-28', '2024-04-02']]);
  assert.deepEqual(span('summer 2020'), [['2020-06-01', '2020-09-01']]);
  assert.deepEqual(span('summer 2020', { south: true }), [['2020-12-01', '2021-03-01']]);
  assert.deepEqual(span('from 2015 to 2017'), [['2015-01-01', '2018-01-01']]);
  assert.equal(when('a red car', NOW), null);
  for (const [said, from, to] of [['from 24.12.2019', '2019-12-24', '2019-12-25'], ['from 12/24/2019', '2019-12-24', '2019-12-25'], ['on the first of May 2020', '2020-05-01', '2020-05-02'], ['between June and August 2020', '2020-06-01', '2020-09-01'], ['from June and July 2021', '2021-06-01', '2021-08-01'],
    ['from December 2019 to February 2020', '2019-12-01', '2020-03-01'], ['from November to January 2020', '2019-11-01', '2020-02-01'], ['from June 3 to June 10, 2020', '2020-06-03', '2020-06-11'], ['from Q1 2020', '2020-01-01', '2020-04-01'], ['from the second quarter of 2020', '2020-04-01', '2020-07-01'], ['from 2019-12-24', '2019-12-24', '2019-12-25']]) assert.deepEqual(span(said), [[from, to]], said);
  assert.ok(span('from December 24').length > 30 && span('from December 24').some(([a]) => a === '2015-12-24'), 'without a year it is that day of every year');
  // None of it is looked for as if it were to be seen, and what stays unread is told.
  for (const said of ['my photos from 24.12.2019', 'my photos from December 24', 'my photos between June and August 2020', 'my photos from the first of May 2020', 'my photos from Q1 2020']) { const q = ask(said); assert.equal(short(q).replace(q.when.label, ''), ' |  |  |  |  | ', said); assert.equal(q.order, '', said); }
  for (const [said, left] of [['my photos from before my trip to Italy', 'before my trip to Italy'], ['my photos from 31.02.2019', 'from 31.02.2019']]) { const q = ask(said); assert.equal(q.unread, left, said); assert.equal(short(q), ' |  |  |  |  | ', said); }
  assert.equal(ask('my photos of a boeing 747').text, 'a boeing 747');
});

test('places: a position gets the name one would say, and a name its place', () => {
  const name = (lat, lon) => places.told(places.at(lat, lon), { short: true });
  assert.equal(name(43.7696, 11.2558), 'Florence, Italy');
  assert.equal(name(-33.86, 151.21), 'Sydney, Australia');
  assert.equal(places.at(0, -30), null, 'in the middle of the ocean');
  assert.deepEqual(['Tuscany', 'the USA', 'Bali', 'scandinavia'].map((n) => places.find(n).kind), ['region', 'country', 'region', 'country']);
  const p = { ...places.at(43.7696, 11.2558), lat: 43.77, lon: 11.25 };
  assert.deepEqual(['Italy', 'Tuscany', 'Florence', 'Europe', 'Rome', 'France'].map((n) => fits(p, places.find(n))), [true, true, true, true, false, false]);
});

test('date and place come from the file, a date in the name counts too, and a broken file is only a file', async () => {
  const dir = tmp('facts'), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xd9]), Buffer.alloc(64)]);
  const put = (n, b) => (fs.writeFileSync(path.join(dir, n), b), path.join(dir, n)), stat = { mtimeMs: NOW, birthtimeMs: NOW, size: 5000 };
  const a = await factsOf(put('a.jpg', withFacts(jpg, { when: '2019:07:14 18:30:05', lat: -33.8568, lon: 151.2153, model: 'Test' })), stat);
  assert.deepEqual([new Date(a.taken).toISOString(), a.sure, a.lat.toFixed(3), a.lon.toFixed(3)], ['2019-07-14T18:30:05.000Z', true, '-33.857', '151.215']);
  assert.equal(new Date((await factsOf(put('IMG-20180302-WA0007.jpg', jpg), stat)).taken).toISOString().slice(0, 10), '2018-03-02');
  for (let i = 0; i < 60; i++) { // nothing that stands in a file may bring it down
    const b = Buffer.from(withFacts(jpg, { when: '2019:07:14 18:30:05', lat: 1, lon: 2 }));
    for (let k = 0; k < 6; k++) b[4 + ((i * 31 + k * 17) % (b.length - 4))] = (i * 53 + k * 91) % 256;
    await factsOf(put('b.jpg', b.subarray(0, 20 + ((i * 7) % b.length))), stat);
  }
});

/** A shelf with invented directions: `at` says what is on a photo, as numbers of the axes it points along. */
function shelf(list) {
  const store = new Store(':memory:');
  const ids = list.map((p, i) => {
    const v = Float32Array.from({ length: LONG }, (_, k) => (p.at?.[k] || 0) + (k === 100 + i ? (p.own ?? 0.35) : 0)), spot = p.lat === undefined ? null : places.at(p.lat, p.lon);
    const id = store.add({ file: `/p/${p.name || `${i}.jpg`}`, root: '/p', mtime: i, size: 1000 + i, kind: p.kind, facts: { taken: p.taken ?? NOW - i * 10 * DAY, sure: p.sure !== false, lat: p.lat, lon: p.lon }, place: spot });
    store.done(id, { w: p.w || 1600, h: p.h || 1200, vector: v, look: lookOf(Uint8Array.from({ length: 272 }, (_, k) => 128 + 100 * Math.sin(k * (0.05 + (p.look ?? i + 20) * 0.017)))), sharp: p.sharp || 1, preview: new Uint8Array([1, 2]) });
    return id;
  });
  const axes = { dog: 0, beach: 1, car: 2, giraffe: 9 };
  const say = async (ways) => { const v = new Float32Array(LONG); for (const [w, k] of Object.entries(axes)) if (ways[0].includes(w)) v[k] = 1; const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
  return { store, ids, finder: new Finder({ store, say }) };
}
const q = (more) => ({ text: '', not: [], people: '', when: null, where: null, who: [], kind: '', order: '', ...more });

test('the best stands in front, joined with time and place, and he says when nothing fits', async () => {
  const rome = { lat: 41.9, lon: 12.5 }, paris = { lat: 48.86, lon: 2.35 };
  const { finder, ids } = shelf([{ at: [1], ...rome }, { at: [0.5, 1], ...paris }, { at: [0, 1], ...rome }, { at: [0, 0, 1] }, { at: [0, 1], kind: 'screenshot' }]);
  const find = async (more) => { const r = await finder.search(q(more)); return { n: r.ids.map((id) => ids.indexOf(id)), sign: r.sign, all: r.all }; };
  assert.deepEqual((await find({ text: 'dog' })).n.slice(0, 2), [0, 1]);
  assert.deepEqual((await find({ text: 'beach' })).n.slice(0, 2), [2, 1], 'a screenshot is not in the way');
  assert.deepEqual((await find({ text: 'dog', where: places.find('Italy') })).n, [0, 2]);
  assert.deepEqual((await find({ text: 'beach', when: when('last month', NOW) })).sign.time ?? '', '');
  assert.equal((await find({ text: 'giraffe' })).sign.doubt, true);
  assert.equal((await find({ where: { ...places.find('Japan'), said: 'Japan' } })).sign.place, 'none');
  const none = await find({ where: { ...places.find('France'), said: 'France' }, when: when('in 2012', NOW) });
  assert.deepEqual([none.n, none.sign.time], [[], 'none']);
  const other = await find({ where: { ...places.find('France'), said: 'France' }, who: [[ids[0]]] });
  assert.deepEqual([other.n, other.sign.place], [[], 'other'], 'there are some from France, so nothing else is shown in their place');
  assert.deepEqual((await find({ text: 'beach', not: ['dog'] })).n.includes(1), false);
  assert.deepEqual((await find({ order: 'old' })).n, [3, 2, 1, 0]);
  assert.equal((await find({ like: 999 })).sign.gone, true);
});

test('nearly the same: one place on the wall, the best one stays, and a long series does not run together', async () => {
  const t = NOW - 5 * DAY, twin = { at: [1], own: 0.05, look: 9 };
  const { finder, ids } = shelf([{ ...twin, taken: t, sharp: 2 }, { ...twin, taken: t + 1000, sharp: 9 }, { ...twin, taken: t + 2000, w: 800, h: 600, sharp: 20 }, { at: [0, 1], look: 3 }, { ...twin, taken: t, w: 1200, h: 1600 }]);
  assert.deepEqual(finder.alike().map((g) => g.map((id) => ids.indexOf(id))), [[1, 0, 2]], 'more dots go first, then the sharper one; an upright one is another photo');
  const r = await finder.search(q({ text: 'dog' }));
  assert.ok(r.ids.includes(ids[1]), 'the best one hangs there');
  assert.equal(r.more[r.ids[0]].length, 2);
  // Each is like its neighbor, but the last is not like the first.
  const far = [0, 1, 2, 3].map((i) => ({ i, id: i, w: 100, h: 100, size: 1, sharp: 9 - i, taken: i * 1e9, sure: true, look: lookOf(Uint8Array.from({ length: 272 }, (_, k) => (k % 17) * (k < i * 25 ? 1 : -1) + 128)) }));
  for (const g of groups(far, () => 0.97)) for (const x of g.slice(1)) assert.ok(require('../src/main/photos/same').same(g[0], x, 0.97), 'whatever would go is the same as the one that stays');
});

test('going through the folders: new, changed, moved, gone, a drive that is not there, and folders that are left out', async () => {
  const dir = tmp('scan'), a = path.join(dir, 'a'), b = path.join(dir, 'b'), out = path.join(a, 'Albums from Bob'), store = new Store(':memory:');
  for (const d of [a, b, out]) fs.mkdirSync(d, { recursive: true });
  const put = (f, n = 1) => fs.writeFileSync(f, Buffer.alloc(13000 + n, n));
  put(path.join(a, '1.jpg')), put(path.join(a, '2.png'), 2), put(path.join(b, '3.jpg'), 3), put(path.join(out, '4.jpg'), 4), fs.writeFileSync(path.join(a, 'icon.png'), 'x'), put(path.join(a, 'text.docx'));
  const go = (roots = [a, b]) => refresh(store, places, { roots, skip: [out] }), known = () => [...store.known().values()].map((p) => `${path.basename(path.dirname(p.path))}/${path.basename(p.path)}`).sort();
  assert.equal(await go(), true);
  assert.deepEqual(known(), ['a/1.jpg', 'a/2.png', 'b/3.jpg']);
  const { id } = store.sql.by.get(path.join(a, '1.jpg'));
  store.done(id, { w: 10, h: 10, vector: new Float32Array(LONG).fill(0.1), look: new Uint8Array(272), sharp: 1, preview: new Uint8Array(1) });
  fs.renameSync(path.join(a, '1.jpg'), path.join(b, '1.jpg'));
  fs.rmSync(path.join(a, '2.png'));
  await go();
  assert.deepEqual([known(), store.get(id).state, path.dirname(store.get(id).path)], [['b/1.jpg', 'b/3.jpg'], 'ok', b], 'a moved one need not be looked at again');
  fs.renameSync(b, `${b}-away`);
  await go();
  assert.equal(known().length, 2, 'the drive is only not plugged in');
  await go([a]);
  assert.deepEqual(known(), [], 'the folder was taken out');
  let n = 0;
  assert.equal(await refresh(store, places, { roots: [a], stopped: () => n++ > 0 }), false);
});

test('faces: groups by likeness, names, somebody else, one press for all of it, and never in the open on the disk', () => {
  const file = path.join(tmp('faces'), 'faces.bin'), f = new Faces({ file, safe }), v = (k, turn = 0) => Float32Array.from({ length: 128 }, (_, i) => (i === k ? 1 : i === 60 + turn ? 0.3 : 0));
  const face = (k, turn) => ({ box: [0.1, 0.1, 0.2, 0.2], sure: 0.9, vector: v(k, turn) });
  f.add(1, [face(0), face(1)]), f.add(2, [face(0, 1)]), f.add(3, [face(0, 2), face(2)]);
  const [first] = f.list();
  assert.equal(first.n, 3);
  f.name(first.id, 'Anna Testname');
  assert.deepEqual(f.of(first.id).sort(), [1, 2, 3]);
  assert.doesNotMatch(fs.readFileSync(file, 'latin1'), /Anna|Testname/);
  const again = new Faces({ file, safe });
  assert.deepEqual(again.named().map((g) => g.name), ['Anna Testname']);
  again.notThem(2, first.id);
  assert.deepEqual(again.of(first.id).sort(), [1, 3]);
  again.forget([1]);
  assert.deepEqual(again.of(first.id), [3]);
  again.clear();
  assert.equal(fs.existsSync(file), false);
  assert.equal(new Faces({ file, safe: { isEncryptionAvailable: () => false } }).able, false);
});

/** Many faces: people who come up often, in two groups each that turn out to be one, and strangers. */
function crowd(n) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, some = () => unit(Array.from({ length: 128 }, () => rnd() + rnd() + rnd() - 1.5));
  const file = path.join(tmp('crowd'), 'faces.bin'), f = new Faces({ file, safe }), photos = [];
  const pack = (v) => Buffer.from(Int8Array.from(v, (x) => Math.round(x * 254)).buffer).toString('base64'), known = Array.from({ length: 20 }, some);
  const groups = [], one = (v, group) => photos.push([photos.length + 1, [[[0.1, 0.1, 0.2, 0.2], pack(v), group, 0.9]]]);
  known.forEach((v, i) => { for (const id of [i * 2 + 1, i * 2 + 2]) { groups.push([id, '']); for (let k = 0; k < 3; k++) one(v, id); } });
  while (photos.length < n) groups.push([groups.length + 1, '']), one(some(), groups.length);
  fs.writeFileSync(file, safe.encryptString(JSON.stringify({ next: groups.length + 1, apart: [], groups, photos })));
  return { f, file, known };
}

test('thousands of faces are tidied up in slices: Bob has his turn meanwhile, and the groups of one person become one', async () => {
  const { f } = crowd(6000);
  f.load();
  let turns = 0, going = true;
  const tick = () => { turns++; if (going) setImmediate(tick); };
  setImmediate(tick);
  await f.tidy();
  going = false;
  assert.ok(turns >= 2, `${turns} turns`);
  assert.deepEqual(f.list().map((g) => g.n), Array(20).fill(6));
  assert.equal(f.groups.size, 20 + 6000 - 120);
  f.clear();
});

test('faces deleted in the middle of the tidying stay deleted', async () => {
  const { f, file } = crowd(6000), work = f.tidy();
  assert.deepEqual(f.clear(), []);
  await work;
  f.save();
  assert.equal(f.timer, null, 'nothing is waiting to be saved');
  assert.equal(f.photos.size + f.groups.size, 0);
  assert.equal(fs.existsSync(file), false);
});

test('a folder of photos that is gone takes its faces along in one go, and each group keeps the best picture that is left', () => {
  const { f } = crowd(200);
  f.load();
  let ways = 0;
  const { photos } = f, walk = photos[Symbol.iterator].bind(photos);
  photos[Symbol.iterator] = () => (ways++, walk());
  photos.get(6)[0].box = [0.1, 0.1, 0.3, 0.3];
  f.forget([1, 2, 4, 5, 7, 8, 10, 11]);
  assert.ok(ways <= 1, `${ways} ways through all photos`);
  assert.deepEqual([1, 2, 3, 4].map((id) => [f.groups.get(id).n, f.cover(id)[0]]), [[1, 3], [1, 6], [1, 9], [1, 12]]);
  f.clear();
});

test('a new face is written down small once, not anew with every save', () => {
  const f = new Faces({ file: path.join(tmp('once'), 'faces.bin'), safe }), from = Int8Array.from;
  f.add(1, [{ box: [0.1, 0.1, 0.2, 0.2], sure: 0.9, vector: Float32Array.from({ length: 128 }, (_, i) => (i ? 0 : 1)) }]);
  let n = 0;
  Int8Array.from = function (...a) { n++; return from.apply(this, a); };
  try { f.save(), f.save(); } finally { Int8Array.from = from; }
  assert.equal(n, 1);
  f.clear();
});

test('the download goes on where it broke off, and a file that is not the known one is thrown away', async () => {
  const dir = tmp('models'), real = { ...FILES }, asked = [];
  const body = { find: crypto.randomBytes(5000), tell: crypto.randomBytes(9000) };
  for (const k of ['find', 'tell']) FILES[k] = { ...real[k], size: body[k].length, sha: crypto.createHash('sha256').update(body[k]).digest('hex') };
  try {
    let mode = 'break';
    const fetch = async (url, { headers = {} } = {}) => {
      const k = /yunet/.test(url) ? 'find' : 'tell', from = Number(/bytes=(\d+)/.exec(headers.Range || '')?.[1] || 0);
      asked.push([k, from]);
      const all = mode === 'wrong' ? crypto.randomBytes(body[k].length) : body[k];
      return { ok: true, status: from ? 206 : 200, url, body: (async function* () { for (let i = from; i < all.length; i += 1000) { if (mode === 'break' && i >= from + 3000) throw new Error('gone'); yield all.subarray(i, i + 1000); } })() };
    };
    const m = new Models({ dir, fetch, unpack: async () => {} }), parts = [];
    await assert.rejects(m.get('faces'), /already is kept/);
    mode = 'fine';
    await m.get('faces', { report: (r) => parts.push(r.part) });
    assert.ok(asked.some(([, from]) => from === 3000), JSON.stringify(asked));
    assert.equal(m.has('faces'), true);
    assert.equal(parts.at(-1), 1);
    await m.drop('faces');
    assert.deepEqual([m.has('faces'), fs.readdirSync(dir)], [false, []]);
    mode = 'wrong';
    await assert.rejects(m.get('faces'), /not the file that I know/);
    assert.deepEqual(fs.readdirSync(dir), []);
    const lost = new Models({ dir, fetch: async (url) => ({ ok: true, status: 200, url: 'https://elsewhere.example/x', body: [] }), unpack() {} });
    await assert.rejects(lost.get('faces'), /somewhere else/);
  } finally {
    Object.assign(FILES, real);
  }
  assert.deepEqual([size('photos'), size('faces')], ['179 MB', '39 MB']);
  for (const f of Object.values(FILES)) assert.match(f.sha, /^[0-9a-f]{64}$/);
});

/** Bob's side with pretend processes: what is asked of them is noted, and answered as the real ones would. */
function world({ on = true, faces = false, photos = 3 } = {}) {
  const dir = tmp('world'), w = { idle: 0, plugged: true, may: true, on, faces, seen: [], begun: [], alive: new Set(), slow: 0, left: photos, dark: 0 };
  const ASK = {
    worker: { open: () => numbers(), numbers: () => numbers(), scan: () => numbers(), halt: () => {}, warm: () => {}, drop: () => {}, mark: ({ state }) => (w.left--, w.seen.push(state)), done: ({ id }) => (w.left--, w.seen.push(id)),
      next: ({ n }) => Array.from({ length: Math.min(n, w.left) }, (_, i) => ({ id: photos - w.left + i + 1, path: path.join(dir, 'Pictures', `${photos - w.left + i + 1}.jpg`), size: 5, mtime: 1000 })) },
    eyes: { see: async () => (await new Promise((r) => setTimeout(r, w.slow)), new Float32Array(LONG)) },
  };
  const numbers = () => ({ photos, ready: photos - w.left, waiting: w.left, faceless: 0, roots: {} });
  fs.mkdirSync(path.join(dir, 'Pictures'));
  for (let i = 1; i <= photos; i++) fs.writeFileSync(path.join(dir, 'Pictures', `${i}.jpg`), 'photo'), fs.utimesSync(path.join(dir, 'Pictures', `${i}.jpg`), 1, 1);
  const p = new Photos({ dir: path.join(dir, 'library'), usual: () => [path.join(dir, 'Pictures')], safe, wanted: () => w.on, faces: () => w.faces, idle: () => w.idle, plugged: () => w.plugged, may: () => w.may, fetch: async () => { throw new Error('no net'); },
    darkroom: { photo: async () => ({ w: 1000, h: 800, gray: new Uint8Array(272), sharp: 1, preview: new Uint8Array(3), views: [new Float32Array(1)] }), end: () => w.dark++ },
    spawn(name) {
      const c = new EventEmitter();
      w.begun.push(name), w.alive.add(name);
      c.postMessage = async ({ requestId, act, wish }) => { const value = await ASK[name][act](wish || {}); w.alive.has(name) && c.emit('message', { requestId, value }); };
      c.kill = () => w.alive.delete(name);
      return c;
    } });
  p.models.has = (what) => what === 'photos';
  return Object.assign(w, { p, dir });
}

test('closing during index startup cannot bring the worker back for a late photo request', async () => {
  const w = world(), { p } = w;
  p.once('status', () => p.close());
  await assert.rejects(p.ask('numbers'), /switched off/);
  await assert.rejects(p.ask('numbers'), /switched off/);
  assert.deepEqual(w.begun, ['worker']);
  assert.equal(w.alive.size, 0);
});

test('he looks only while they are away and the PC is plugged in, and stops at once when one of the two ends', async () => {
  const w = world({ photos: 40 }), { p } = w;
  p.tick();
  assert.deepEqual([p.going, p.held(), w.begun], [undefined, 'here', []], 'somebody is at the PC');
  w.idle = 999, w.plugged = false, p.tick();
  assert.equal(p.held(), 'battery');
  w.plugged = true, w.may = false, p.tick();
  assert.equal(p.held(), 'busy');
  assert.deepEqual(w.begun, []);
  w.may = true, w.slow = 30, p.tick();
  assert.ok(await until(() => w.seen.length > 2));
  const t = Date.now();
  w.idle = 0; // they are back
  await p.going;
  assert.ok(Date.now() - t < 900, `${Date.now() - t} ms`);
  assert.deepEqual([w.alive.has('eyes'), w.dark > 0, w.left > 0], [false, true, true]);
  const had = w.seen.length;
  p.hurry(true); // "do it now"
  assert.ok(await until(() => w.seen.length > had + 1));
  w.plugged = false;
  await p.going;
  assert.ok(w.left > 0, 'the plug is out: also then');
  w.plugged = true, w.slow = 0, p.tick();
  await p.going;
  assert.deepEqual([w.left, p.hurried, w.seen.length], [0, false, 40]);
  p.close();
  assert.deepEqual([...w.alive], []);
});

test('switched off he starts nothing, and clearing leaves nothing on the disk but the photos', async () => {
  const w = world(), { p } = w;
  w.idle = 999, p.tick();
  await p.going;
  fs.writeFileSync(p.file, 'x'), fs.writeFileSync(`${p.file}-wal`, 'x'), fs.mkdirSync(p.models.dir, { recursive: true }), fs.writeFileSync(path.join(p.models.dir, 'sight.onnx'), 'x');
  w.on = false;
  assert.equal(await p.clear(), true);
  assert.deepEqual(fs.readdirSync(p.dir), ['photos.json']);
  assert.equal(fs.readdirSync(path.join(w.dir, 'Pictures')).length, 3);
  p.tick();
  assert.equal(p.going, null);
  await assert.rejects(p.ask('numbers'), /switched off/);
  p.close();
});

const all = { wall: true, seen: true };
test('which sentences are about their own photos, and what they ask for', () => {
  const act = (s, o) => { const c = command(s, o); return c && c.act + (c.n ? c.n : '') + (c.name ? `:${c.name}` : ''); };
  for (const s of ['show me my photos from Italy', 'find my pictures of the red kayak', 'find the photo where the kids jump into the lake', 'photos of my dog in the snow', 'which photos do I have of red cars', 'the pictures I took in Rome', 'search my photos for a white church',
    'Bob, can you show me our wedding photos please', 'show me photos from last summer', 'do I have any photos of sunsets', 'where is the picture of my daughter on a swing', 'look for a birthday cake in my photos', 'show me photos from Spain', 'my photos without people']) assert.equal(act(s), 'find', s);
  for (const [s, want] of [['more like this one', 'like'], ['more like the third one', 'like3'], ['show me similar photos', 'like'], ['without people', 'narrow'], ['only from Italy', 'narrow'], ['just the ones from 2019', 'narrow'], ['and only at night', 'narrow'], ['make an album of these', 'album'],
    ['make an album of these called Our Summer', 'album:Our Summer'], ['turn these into an album', 'album'], ['which of these are nearly the same?', 'same'], ['are any of these duplicates', 'same'], ['show me more', 'more'], ['go back', 'back'], ['open the second one', 'open2'], ['where is that one', 'folder']]) assert.equal(act(s, all), want, s);
  // Short ones, said to the wall that hangs there
  for (const s of ['only Italy', 'in Italy', '2019 only', 'no people', 'no people please', 'with snow', 'the ones with snow', 'only landscape', 'only screenshots', 'newest first', 'oldest first', 'what about Spain', 'with people', 'ones without people', 'any without people']) assert.equal(act(s, all), 'narrow', s);
  for (const [s, want] of [['make an album with these photos', 'album'], ['similar photos', 'like'], ['when was this taken', 'taken'], ['where was the second one taken', 'taken2']]) assert.equal(act(s, all), want, s);
  for (const s of ['in English please', 'in German', 'only joking', 'what about lunch', 'what about you', 'with pleasure', 'in Word', 'no thanks', 'with me', 'add them too']) assert.equal(act(s, all), null, s);
  for (const s of ['only Italy', 'newest first', 'no people', 'when was this taken']) assert.equal(act(s), null, `${s}: without a wall`);
  assert.equal(act('add them too', { ...all, left: true }), 'also');
  assert.equal(act('chuck the doubles in the bin', { ...all, same: true }), 'bin');
  assert.equal(act('open the page Your photos'), 'page');
  for (const s of ['have you got any photos of my dog', 'dig out the photos from last Christmas']) assert.equal(act(s), 'find', s);
  assert.equal(act('put the doubles in the recycle bin', { ...all, same: true }), 'bin');
  assert.equal(act('put the doubles in the recycle bin', all), null, 'only while they are in front of them');
  for (const [s, want] of [['turn on photo search', 'on'], ['turn off photo search', 'off'], ['switch photo search off', 'off'], ['stop looking through my photos', 'off'], ['turn off face groups', 'offFaces'], ['open my photos', 'page'], ['how many photos do I have', 'far'], ['delete everything you know about my photos', 'clear'], ['delete all face groups', 'clearFaces'], ['go through my photos now', 'go'], ['which of my photos are nearly the same', 'same'], ['who are the people in my photos', 'people']]) assert.equal(act(s), want, s);
  // About something else, with a wall or without one
  for (const s of ['show me pictures of whales', 'show me photos of golden retrievers', 'make these photos small enough to email', 'rename these photos to Holiday 1, 2, 3', 'open the photos app', 'take a photo', 'print my photos', 'copy my photos to the USB stick', 'delete my photos', 'open my pictures folder', 'use this picture as wallpaper',
    'send my photos to Dana', 'back up my photos', 'what is in this picture', 'upload my photos to Google Photos', 'my photo', 'resize my photos', 'draw a picture of my dog and me on a boat for me']) assert.equal(command(s), null, s);
  for (const s of ['turn the volume down', 'only for ten minutes', 'open Chrome', 'open the second tab', 'what time is it', 'set a timer for ten minutes', 'write an email without errors', 'play some music', 'in 20 minutes remind me to call', 'not now', 'not really', 'just now', 'just a second', 'go back to the last tab', 'more light', 'close this window', 'without sugar', 'scroll down', 'read it to me', 'stop'])
    assert.equal(command(s, all), null, s);
});

test('with photo search on, no sentence of another part goes to it', () => {
  const corpus = require('./corpus/parts'), took = [];
  for (const [part, list] of Object.entries(corpus.PARTS || corpus)) if (Array.isArray(list) && !/photos/.test(part)) for (const line of list) {
    if (typeof line !== 'string') continue;
    const s = line.replace(/^(?:\[[^\]]*\] ?)+/, '');
    if (command(s)) took.push(`${part}: ${s}`);
  }
  assert.deepEqual(took, []);
});

test('the wall: nothing cut, nothing over the edge, the first one largest, and the arrows find their way', async () => {
  const { hang, beside } = await import('../src/renderer/home/photos-wall.js');
  let luck = 3;
  const next = () => ((luck = (luck * 16807) % 2147483647) / 2147483647);
  for (const width of [320, 388, 460, 640, 852, 1100, 1500]) for (let n = 1; n <= 30; n++) {
    const photos = Array.from({ length: n }, () => [{ w: 4, h: 3 }, { w: 3, h: 4 }, { w: 16, h: 9 }, { w: 1, h: 1 }][Math.floor(next() * 4)]), { boxes, height } = hang(photos, width);
    assert.equal(boxes.length, n);
    boxes.forEach((b, i) => {
      assert.ok(b.x >= -0.01 && b.x + b.w <= width + 0.5 && b.y >= 0 && b.y + b.h <= height + 0.5, `${width} px, ${n} photos: ${JSON.stringify(b)}`);
      assert.ok(b.w > 40 && b.h > 40, `${width} px, ${n} photos: ${JSON.stringify(b)}`);
      if (i) assert.ok(Math.abs(b.w / b.h - photos[i].w / photos[i].h) < 0.02, 'it keeps its shape');
      for (const o of boxes.slice(i + 1)) assert.ok(b.x + b.w <= o.x + 0.01 || o.x + o.w <= b.x + 0.01 || b.y + b.h <= o.y + 0.01 || o.y + o.h <= b.y + 0.01, 'no two lie on each other');
    });
    if (n >= 12 && width >= 640) assert.ok(boxes.slice(1, 12).every((b) => b.w * b.h <= boxes[0].w * boxes[0].h * 1.001), `${width}, ${n}: the best one is the largest`);
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) assert.ok(beside(boxes, Math.floor(n / 2), key) in boxes);
  }
});

test('the model may put up a wall too, and hears only how it went', async () => {
  const pack = require('../src/main/packs/photos'), { photos: op } = pack.ops, asked = [], batch = { notes: [] };
  const was = pack.photos;
  try {
    pack.photos = null;
    assert.equal(pack.when.test('make something of my photos'), false);
    pack.photos = { on: () => true, find: async (w) => (asked.push(w), { answer: '9 photos from Italy.' }), line: () => '' };
    for (const [s, want] of [['put my photos of the lake on the wall', true], ['open the photos app', false], ['find me pictures of whales on the web', false], ['write to my boss', false]]) assert.equal(pack.when.test(s), want, s);
    assert.throws(() => op.parse('  '), /needs words/);
    await op.run({}, op.parse('"the lake in Italy"'), { batch });
    assert.deepEqual([asked, batch.notes], [['the lake in Italy'], ['The wall is up in Bob’s window. 9 photos from Italy.']]);
    pack.photos.on = () => false;
    await assert.rejects(op.run({}, { said: 'x' }, { batch }), /switched off/);
  } finally {
    pack.photos = was;
  }
});

/** A drawn face on a plain wall, `size` dots wide, with its eyes open or closed. */
function portrait({ open = true, light = 1, noise = 0, w = 320, h = 240, size = 60 } = {}) {
  const rgb = new Uint8Array(w * h * 3), cx = w / 2, cy = h / 2;
  let luck = 7;
  const put = (x, y, v) => rgb.fill(Math.max(0, Math.min(255, v * light + ((luck = (luck * 16807) % 2147483647) / 2147483647 - 0.5) * noise)), (y * w + x) * 3, (y * w + x) * 3 + 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const eye = Math.abs(Math.abs(x - cx) - size * 0.2) < size * 0.08 && Math.abs(y - cy + size * 0.1) < (open ? size * 0.05 : size * 0.01);
    put(x, y, eye ? 40 : ((x - cx) / size) ** 2 + ((y - cy) / size) ** 2 < 0.25 ? 190 : 90 + 40 * Math.sin(x / 30));
  }
  return { w, h, rgb };
}
test('closed eyes make it another photo, and a copy that is paler or saved again stays a copy', () => {
  const { differs } = require('../src/main/photos/same'), first = portrait();
  assert.equal(differs(first, portrait({ open: false })), true);
  assert.equal(differs(portrait({ noise: 8 }), portrait({ open: false, light: 0.8, noise: 8 })), true);
  for (const how of [{}, { noise: 14 }, { light: 0.8 }, { light: 1.15, noise: 6 }]) assert.equal(differs(first, portrait(how)), false, JSON.stringify(how));
  assert.equal(differs(first, portrait({ w: 240, h: 320 })), true);
});
test('of two shots of the same people he lets none go by himself, but a mere copy may go', async () => {
  const w = world(), { p } = w, shot = (id, people, more) => ({ id, path: path.join(w.dir, 'Pictures', `${id}.jpg`), w: 4000, h: 3000, size: 10, people, ...more });
  let asked = 0;
  p.ask = async () => [[shot(1, true), shot(2, true), shot(3, true, { w: 1600, h: 1200 })], [shot(4, false), shot(5, false)], [shot(6, true), shot(7, true)]];
  for (const id of [1, 2, 3]) fs.writeFileSync(shot(id).path, String(id)); // 6 and 7 cannot be read any more
  p.darkroom.photo = async ({ bytes, faces, only }) => (asked++, assert.deepEqual([faces, only], [640, 'faces']), { big: portrait({ open: Buffer.from(bytes).toString() !== '2' }) });
  const got = await p.alike(null);
  assert.deepEqual(got.map((g) => [g.keep, g.unsure]), [[[1, 2], true], [[4], false], [[6, 7], true]]);
  assert.equal(asked, 3, 'each is opened once');
  assert.deepEqual((await p.alike(null, { stopped: () => true })).map((g) => g.keep), [[1, 2, 3], [4], [6, 7]], 'what was not looked at stays');
  p.close();
});
test('a file that is held for a moment is deleted a little later, and a page that could not delete says so', async (t) => {
  const w = world({ faces: true }), { p } = w, real = fs.rmSync;
  fs.mkdirSync(path.dirname(p.people.file), { recursive: true });
  fs.writeFileSync(p.people.file, 'x');
  let held = 3;
  t.after(() => { fs.rmSync = real; p.close(); });
  fs.rmSync = (f, how) => { if (f === p.people.file && held-- > 0) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return real(f, how); };
  assert.equal(await p.clearFaces({ models: false }), true);
  assert.equal(fs.existsSync(p.people.file), false);
  fs.writeFileSync(p.people.file, 'x');
  held = 1e9;
  assert.equal(await p.clearFaces({ models: false }), false);
  assert.match(p.at.issue, /couldn’t delete/);
});
