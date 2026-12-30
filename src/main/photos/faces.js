'use strict';
// Which faces belong to one person, and what they are called. Only there while face groups are switched on; the names come
// from the user alone. All of it is in one file, encrypted for their account on this PC, and one press deletes it.
const fs = require('fs');
const path = require('path');
const { writeSync } = require('../safe-file');

const LONG = 128;
// Rather two groups of one person, which one name joins, than two people in one group.
const ALIKE = 0.5; // with the middle of a group
const MERGE = 0.6; // two groups that turn out to be one person
const SAVE_MS = 20e3;
const SLICE_MS = 12; // so long at a stretch, then whoever waits for Bob has a turn
const pack = (v) => Buffer.from(Int8Array.from(v, (x) => Math.max(-127, Math.min(127, Math.round(x * 254)))).buffer).toString('base64');
// A saved vector already has one signed byte per element. Keep the original
// spelling for the next save. Only group sums and newly measured faces need
// full vectors. Round each byte to Float32 exactly as the old decoder did.
const decoded = Float32Array.from({ length: 256 }, (_, i) => (i < 128 ? i : i - 256) / 254);
function accumulate(sum, v, sign) {
  if (typeof v === 'string') {
    const bytes = Buffer.from(v, 'base64');
    for (let i = 0; i < LONG; i++) sum[i] += sign * decoded[bytes[i]];
  } else {
    for (let i = 0; i < LONG; i++) sum[i] += sign * v[i];
  }
}
const dot = (a, b) => {
  let n = 0;
  for (let i = 0; i < LONG; i++) n += a[i] * b[i];
  return n;
};
const nameOf = (s) => String(s || '').replace(/[\p{Cc}<>|]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);

/** Deletes what it can. @returns the files that are still there, as when a virus scanner reads one */
const gone = (files) => files.filter((f) => {
  try {
    fs.rmSync(f, { force: true });
    return false;
  } catch {
    return true;
  }
});

class Faces {
  /** @param safe encrypts for the account of the user (Electron's safeStorage) */
  constructor({ file, safe }) {
    Object.assign(this, { file, safe });
    this.empty();
  }

  empty() {
    this.photos = new Map(); // number of a photo -> [{ box, v, group }]
    this.groups = new Map(); // number -> { id, name, sum, n, cover: [photo, box, how good] }
    this.apart = []; // [photo, group] that they said is somebody else
    this.next = 1;
    this.loaded = false;
  }

  get able() {
    try {
      return !!this.safe?.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  load() {
    if (this.loaded) return this;
    this.loaded = true;
    let d;
    try {
      d = JSON.parse(this.safe.decryptString(fs.readFileSync(this.file)));
    } catch (e) {
      if (e.code !== 'ENOENT' && fs.existsSync(this.file)) this.unread = true; // made by another account, or damaged
      return this;
    }
    this.next = d.next;
    this.apart = d.apart || [];
    for (const [id, name] of d.groups) this.groups.set(id, { id, name, sum: new Float32Array(LONG), n: 0, cover: null });
    for (const [photo, list] of d.photos) {
      this.photos.set(photo, list.map(([box, v, group, sure]) => ({ box, v, group, sure })));
      for (const f of this.photos.get(photo)) this.into(f, this.groups.get(f.group), photo);
    }
    return this;
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.loaded || (!this.photos.size && !fs.existsSync(this.file))) return;
    const d = { next: this.next, apart: this.apart, groups: [...this.groups.values()].map((g) => [g.id, g.name]), photos: [...this.photos].map(([id, list]) => [id, list.map((f) => [f.box.map((x) => Math.round(x * 1e4) / 1e4), typeof f.v === 'string' ? f.v : (f.short ??= pack(f.v)), f.group, Math.round(f.sure * 100) / 100])]) };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    writeSync(this.file, this.safe.encryptString(JSON.stringify(d)));
  }

  soon() {
    this.timer ||= setTimeout(() => this.save(), SAVE_MS);
    this.timer.unref?.();
  }

  into(f, g, photo) {
    if (!g) return;
    f.group = g.id;
    accumulate(g.sum, f.v, 1);
    g.n++;
    const good = f.sure * Math.min(0.3, Math.sqrt(f.box[2] * f.box[3]));
    if (!g.cover || good > g.cover[2]) g.cover = [photo, f.box, good];
  }

  /** How alike a face is to a group: to its middle. */
  near(v, g) {
    return dot(v, g.sum) / (Math.sqrt(dot(g.sum, g.sum)) || 1);
  }

  /** The faces of one photo. @param list [{ box, sure, vector }] */
  add(photo, list) {
    this.load();
    this.forget([photo], true);
    const taken = new Set(this.apart.filter(([p]) => p === photo).map(([, g]) => g)), out = [];
    for (const { box, sure, vector } of [...list].sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])) {
      let best = null, how = ALIKE;
      for (const g of this.groups.values()) {
        const x = taken.has(g.id) ? -1 : this.near(vector, g); // nobody is on a photo twice
        if (x > how) (how = x), (best = g);
      }
      if (!best) this.groups.set(this.next, (best = { id: this.next++, name: '', sum: new Float32Array(LONG), n: 0, cover: null }));
      taken.add(best.id);
      const f = { box, sure, v: Float32Array.from(vector) };
      this.into(f, best, photo);
      out.push(f);
    }
    this.photos.set(photo, out);
    this.soon();
  }

  /** Groups that grew towards each other become one, unless both have a name. With thousands of faces that takes a while, so it stops for breath. */
  async tidy() {
    this.load();
    const { groups } = this, all = [...groups.values()].sort((a, b) => b.n - a.n), longs = new Map(), long = (g) => Math.sqrt(dot(g.sum, g.sum)) || 1;
    let since = performance.now();
    for (const a of all) {
      if (a.n < 2) continue;
      let own = long(a);
      for (const b of all) {
        if (a === b || a.n < b.n || groups.get(a.id) !== a || groups.get(b.id) !== b || (a.name && b.name) || (b.name && !a.name && a.n < 3)) continue;
        if (!longs.has(b)) longs.set(b, long(b));
        if (dot(b.sum, a.sum) / (longs.get(b) * own) <= MERGE || this.together(a.id, b.id)) continue;
        this.merge(a.id, b.id);
        longs.set(a, (own = long(a)));
      }
      if (performance.now() - since < SLICE_MS) continue;
      await new Promise(setImmediate);
      if (this.groups !== groups) return; // all of it was deleted meanwhile, and none of it may come back
      longs.clear(); // a photo may have come or gone
      since = performance.now();
    }
    this.soon();
  }

  /** Whether both are on one photo: then they are two people. */
  together(a, b) {
    for (const list of this.photos.values()) if (list.some((f) => f.group === a) && list.some((f) => f.group === b)) return true;
    return false;
  }

  merge(to, from) {
    const a = this.groups.get(to), b = this.groups.get(from);
    if (!a || !b || a === b) return;
    a.name ||= b.name;
    for (const [photo, list] of this.photos) for (const f of list) if (f.group === from) this.into(f, a, photo);
    this.groups.delete(from);
    this.apart = this.apart.map(([p, g]) => [p, g === from ? to : g]);
  }

  /** @returns the group. Two groups with one name are one person */
  name(id, said) {
    this.load();
    const g = this.groups.get(id), name = nameOf(said);
    if (!g) throw new Error('That group is no longer there.');
    const same = name && [...this.groups.values()].find((x) => x !== g && x.name.toLowerCase() === name.toLowerCase());
    g.name = name;
    if (same) this.merge(g.id, same.id);
    this.save();
    return g;
  }

  /** "This is somebody else": the photo leaves the group, and does not come back into it. */
  notThem(photo, id) {
    this.load();
    const f = this.photos.get(photo)?.find((x) => x.group === id), g = this.groups.get(id);
    if (!f || !g) return;
    this.apart.push([photo, id]);
    this.leave(f, g);
    const n = { id: this.next++, name: '', sum: new Float32Array(LONG), n: 0, cover: null };
    this.groups.set(n.id, n);
    this.into(f, n, photo);
    this.save();
  }

  leave(f, g) {
    accumulate(g.sum, f.v, -1);
    g.n--;
    if (g.n < 1 && !g.name) return void this.groups.delete(g.id);
    this.covers([g], f);
  }

  /** Looks for the best picture of these groups. One way through all photos for all of them. @param but a face that is just leaving */
  covers(list, but = null) {
    const some = new Map(list.map((g) => [g.id, g]));
    for (const g of list) g.cover = null;
    if (some.size) for (const [photo, faces] of this.photos) for (const x of faces) {
      const g = x !== but && some.get(x.group);
      if (!g) continue;
      const good = x.sure * Math.min(0.3, Math.sqrt(x.box[2] * x.box[3]));
      if (!g.cover || good > g.cover[2]) g.cover = [photo, x.box, good];
    }
  }

  /** The photos are gone, so what was known of the faces on them goes too. */
  forget(ids, again = false) {
    this.load();
    let n = 0;
    const left = new Set();
    for (const id of ids) {
      const list = this.photos.get(id);
      if (!list) continue;
      this.photos.delete(id);
      for (const f of list) {
        const g = this.groups.get(f.group);
        if (!g) continue;
        accumulate(g.sum, f.v, -1);
        if (--g.n < 1 && !g.name) this.groups.delete(g.id), left.delete(g);
        else left.add(g);
      }
      n++;
    }
    this.covers([...left]); // a whole folder may have gone, so not once for each face
    const out = !again && new Set(ids);
    if (out) this.apart = this.apart.filter(([p]) => !out.has(p));
    if (n) this.soon();
  }

  /** The photos on which somebody is. */
  of(id) {
    this.load();
    return [...this.photos].filter(([, list]) => list.some((f) => f.group === id)).map(([photo]) => photo);
  }

  /** Those with a name, for the search. */
  named() {
    return this.load() && [...this.groups.values()].filter((g) => g.name && g.n).map(({ id, name }) => ({ id, name }));
  }

  /** @returns [{ id, name, n, cover }], those with a name and those that come up most first */
  list({ least = 3, most = 60 } = {}) {
    this.load();
    return [...this.groups.values()].filter((g) => g.n && (g.name || g.n >= least)).sort((a, b) => !!b.name - !!a.name || b.n - a.n).slice(0, most).map(({ id, name, n }) => ({ id, name, n }));
  }

  cover(id) {
    return this.load().groups.get(id)?.cover || null;
  }

  get files() {
    return ['', '.tmp', '.bak'].map((end) => this.file + end);
  }

  /** Nothing of it stays, neither here nor on the disk. @returns the files that something else holds just now */
  clear() {
    clearTimeout(this.timer);
    this.timer = null;
    this.empty();
    this.unread = false;
    return gone(this.files);
  }
}

module.exports = { gone, Faces, ALIKE, nameOf };
