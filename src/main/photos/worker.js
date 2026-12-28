'use strict';
// Keeps and searches what is known about the photos, in a process of its own: whatever happens here, Bob's bar goes on
// moving. It is told what to do by ./photos.js and never asks for anything itself.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('./store');
const { Places } = require('./places');
const { Finder } = require('./find');
const { refresh } = require('./scan');
const { lookOf } = require('./same');
const { understand, joined, nothing } = require('./ask');

const port = process.parentPort || require('worker_threads').parentPort;
const say = (m) => port.postMessage(m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LEAST_SIDE = 180; // dots: a smaller picture is a sign or a thumbnail

let store = null, finder = null, places = null, speech = null, dir = '', stop = false, scanning = null, been = null, worked = 0;

const priority = (low) => {
  try {
    if (process.parentPort) os.setPriority(low ? os.constants.priority.PRIORITY_LOW : os.constants.priority.PRIORITY_NORMAL);
  } catch {}
};
const map = () => (places ||= new Places());
/** The network for sentences. The usual things are put into directions once and kept beside it. */
async function speak() {
  return (speech ||= (async () => {
    const { Speech, unit } = require('./net'), s = await Speech.open(dir), file = path.join(dir, 'usual.bin'), list = require('./common');
    let b = await fs.promises.readFile(file).catch(() => null);
    if (b?.length !== list.length * 2048) {
      const { ways } = require('./find'), all = [];
      for (const c of list) all.push(await s.say(ways(c)));
      b = Buffer.concat(all.map((v) => Buffer.from(v.buffer)));
      await fs.promises.writeFile(file, b).catch(() => {});
    }
    const all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    finder.usual = list.map((_, i) => unit(all.subarray(i * 512, (i + 1) * 512)));
    if (finder.shelf) finder.shelf.common = null;
    return s;
  })().catch((e) => ((speech = null), Promise.reject(e))));
}

/** The towns and countries of their own photos: of two places with one name, theirs is meant. */
function mine() {
  if (been) return been;
  const { rows } = finder.open(), m = { country: new Map(), region: new Map(), spots: [], south: false }, seen = new Set();
  let south = 0, n = 0;
  for (const r of rows) {
    if (!r.country) continue;
    n++;
    south += r.lat < 0;
    m.country.set(r.country, (m.country.get(r.country) || 0) + 1);
    m.region.set(r.region, (m.region.get(r.region) || 0) + 1);
    const spot = `${r.lat.toFixed(1)} ${r.lon.toFixed(1)}`;
    if (!seen.has(spot)) seen.add(spot), m.spots.push([r.lat, r.lon]);
  }
  m.south = south > n / 2;
  return (been = m);
}
const changed = () => ((been = null), finder?.stale());

/** What the page is told about a photo. */
function shown(r, more = 0) {
  const at = r.country ? { town: r.town, region: r.region, country: r.country } : null;
  return { id: r.id, name: path.basename(r.path), folder: path.basename(path.dirname(r.path)), path: r.path, taken: r.taken, sure: !!r.sure, w: r.w, h: r.h, size: r.size, place: at ? map().told(at, { short: true }) : '', kind: r.kind, more };
}

/** Of these, only those that still lie on the disk as they were. A drive that is not plugged in is no reason to forget. */
async function there(rows) {
  const ok = await Promise.all(rows.map(async (r) => {
    const s = await fs.promises.stat(r.path).catch((e) => e);
    if (s.isFile?.()) return true;
    return (await fs.promises.stat(r.root || path.dirname(r.path)).catch(() => null)) ? null : false;
  }));
  const gone = rows.filter((_, i) => ok[i] === null).map((r) => r.id);
  if (gone.length) forget(gone);
  return rows.filter((_, i) => ok[i] !== null);
}
function forget(ids) {
  store.together(() => store.forget(ids));
  changed();
  say({ event: 'gone', ids });
}

const DO = {
  open({ file, models }) {
    dir = models;
    store = new Store(file);
    finder = new Finder({ store, say: async (list) => (await speak()).say(list) });
    return store.numbers();
  },
  numbers: () => store.numbers(),
  /** Gets ready for a question before it is asked. */
  async warm() {
    priority(false);
    finder.open();
    map().index();
    await speak();
  },
  /** @returns the numbers, or null when it was stopped before the end */
  async scan({ roots, skip, hurry }) {
    if (scanning) (stop = true), await scanning;
    stop = false;
    priority(!hurry);
    worked = Date.now();
    let told = 0;
    const known = new Set([...store.known().values()].map((p) => p.id));
    scanning = refresh(store, map(), {
      roots, skip, stopped: () => stop,
      pause: async () => { const took = Date.now() - worked; await sleep(hurry ? 0 : Math.min(500, took * 0.5)); worked = Date.now(); },
      report: (done, total) => Date.now() - told > 400 && ((told = Date.now()), say({ event: 'looking', done, total })),
    });
    let whole = false;
    try {
      whole = await scanning;
    } finally {
      scanning = null;
      changed();
      priority(false);
    }
    const now = new Set([...store.known().values()].map((p) => p.id)), gone = [...known].filter((id) => !now.has(id));
    if (gone.length) say({ event: 'gone', ids: gone });
    return whole ? store.numbers() : null;
  },
  halt: () => void (stop = true),
  next: ({ what, n }) => (what === 'faces' ? store.sql.faceless : store.sql.next).all(n),
  done({ id, seen }) {
    if (Math.min(seen.w, seen.h) < LEAST_SIDE) return void store.mark(id, 'small');
    store.done(id, { ...seen, look: lookOf(seen.gray) });
    changed();
  },
  mark: ({ id, state }) => void store.mark(id, state),
  faces({ id, n }) {
    store.sql.faces.run(n, id);
    changed();
  },
  faceless() {
    store.db.exec('UPDATE photos SET faces = NULL');
    changed();
  },
  again() {
    store.db.exec("UPDATE photos SET state = 'new' WHERE state IN ('failed', 'format')");
    return store.numbers();
  },
  /** What a sentence means, on its own or as one thing more about the wall that is there. */
  understand({ said, names, base }) {
    const q = understand(said, { places: map(), mine: mine(), names });
    return { q: base && !nothing(q) ? joined(base, q) : q, alone: q, nothing: nothing(q) };
  },
  /** @returns { photos: [for the page], all, sign, ms } */
  async search({ q, most, from }) {
    const t = performance.now(), { ids, more, all, sign } = await finder.search(q, { most, from });
    const rows = finder.rowsOf(ids), ms = performance.now() - t, still = await there(rows);
    return { photos: still.map((r) => shown(r, more[r.id]?.length || 0)), ids: still.flatMap((r) => [r.id, ...(more[r.id] || [])]), all: all - (rows.length - still.length), sign, ms };
  },
  async alike({ ids }) {
    const out = [];
    for (const g of finder.alike(ids).slice(0, 200)) {
      const rows = await there(finder.rowsOf(g));
      if (rows.length > 1) out.push(rows.map((r) => ({ ...shown(r), sharp: r.sharp })));
    }
    return out;
  },
  /** The photos of these numbers, for the page. */
  photos: async ({ ids }) => (await there(finder.rowsOf(ids))).map((r) => shown(r)),
  forget: ({ ids }) => forget(ids),
  /** Small ones, as they were kept. */
  pictures: ({ ids }) => ids.map((id) => [id, store.picture(id)]),
  where: ({ q }) => ({ label: q.where ? q.where.name : '' }),
  /** What could be asked: their own places and years, for the examples on an empty page. */
  ideas() {
    const m = mine(), { rows } = finder.open(), years = new Map();
    for (const r of rows) if (r.sure) { const y = new Date(r.taken).getUTCFullYear(); years.set(y, (years.get(y) || 0) + 1); }
    const top = (map) => [...map].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    return { countries: top(m.country).slice(0, 4).map((c) => map().countries.get(c)), years: top(years).slice(0, 4) };
  },
  drop() {
    stop = true;
    store.drop();
    store = finder = null;
  },
};

port.on('message', async (e) => {
  const { requestId, act, wish } = e.data || e;
  try {
    say({ requestId, value: await DO[act](wish || {}) });
  } catch (err) {
    say({ requestId, error: err.message });
  }
});
