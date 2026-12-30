'use strict';
// What Bob keeps about the photos: the directions that stand for what is on them, when and where they were taken, and a
// small preview. It is a file of its own beside the index of the documents (../library), so that each can be switched
// off and deleted alone. The photos themselves are never changed.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const VERSION = 1; // of what is in the file; another one is built anew
const LONG = 512;

/** A direction in one byte for each number, and what they are to be multiplied with. */
function packed(vector) {
  let most = 0;
  for (const x of vector) most = Math.max(most, Math.abs(x));
  const scale = most / 127 || 1, out = new Int8Array(vector.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.round(vector[i] / scale);
  return out;
}
const bytesOf = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

class Store {
  constructor(file) {
    this.file = file;
    try {
      this.open();
    } catch (e) {
      // Only what cannot be used is thrown away; a busy disk is no reason to begin again.
      if (e.code !== 'PHOTOS_VERSION' && ![11, 26].includes(e.errcode & 255)) {
        this.close();
        throw e;
      }
      this.drop();
      this.open();
    }
  }

  open() {
    if (this.file !== ':memory:') {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.closeSync(fs.openSync(this.file, 'a', 0o600));
    }
    const db = (this.db = new DatabaseSync(this.file));
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -8000; PRAGMA secure_delete = ON');
    const { user_version: has } = db.prepare('PRAGMA user_version').get();
    if (has && has !== VERSION) throw Object.assign(new Error('made by another version'), { code: 'PHOTOS_VERSION' });
    // A number is never given twice, since what is known of faces hangs on it.
    // state: new (waits to be looked at), ok, failed, format (Windows cannot open this kind yet), cloud (only there), later (something had it), small (an icon, no photo)
    db.exec(`
      CREATE TABLE IF NOT EXISTS photos (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT UNIQUE, root TEXT, mtime REAL, size INTEGER, state TEXT, taken REAL, sure INTEGER, lat REAL, lon REAL, country TEXT, region INTEGER, town TEXT, camera TEXT,
        kind TEXT, w INTEGER, h INTEGER, vector BLOB, look BLOB, sharp REAL, faces INTEGER);
      CREATE TABLE IF NOT EXISTS previews (id INTEGER PRIMARY KEY, webp BLOB);
      PRAGMA user_version = ${VERSION}`);
    this.sql = {
      by: db.prepare('SELECT id, path, mtime, size, state, faces FROM photos WHERE path = ?'),
      add: db.prepare('INSERT INTO photos (path, root, mtime, size, state, taken, sure, lat, lon, country, region, town, camera, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
      done: db.prepare("UPDATE photos SET state = 'ok', w = ?, h = ?, vector = ?, look = ?, sharp = ? WHERE id = ?"),
      state: db.prepare('UPDATE photos SET state = ? WHERE id = ?'),
      faces: db.prepare('UPDATE photos SET faces = ? WHERE id = ?'),
      preview: db.prepare('INSERT OR REPLACE INTO previews (id, webp) VALUES (?, ?)'),
      picture: db.prepare('SELECT webp FROM previews WHERE id = ?'),
      one: db.prepare('SELECT * FROM photos WHERE id = ?'),
      gone: db.prepare('DELETE FROM photos WHERE id = ?'),
      wipe: db.prepare('DELETE FROM previews WHERE id = ?'),
      moved: db.prepare('UPDATE photos SET path = ?, root = ?, mtime = ? WHERE id = ?'),
      next: db.prepare("SELECT id, path, mtime, size FROM photos WHERE state = 'new' ORDER BY taken DESC LIMIT ?"),
      faceless: db.prepare("SELECT id, path, mtime, size FROM photos WHERE state = 'ok' AND faces IS NULL AND kind = '' ORDER BY taken DESC LIMIT ?"),
    };
  }

  close() {
    try {
      this.db?.close();
    } catch {}
    this.db = null;
  }

  drop() {
    this.close();
    if (this.file !== ':memory:') for (const end of ['', '-wal', '-shm', '-journal']) fs.rmSync(this.file + end, { force: true, recursive: true, maxRetries: 8, retryDelay: 30 });
  }

  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }

  together(work) {
    this.db.exec('BEGIN');
    try {
      const got = work();
      this.db.exec('COMMIT');
      return got;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  known() {
    return new Map(this.all('SELECT id, path, mtime, size, state FROM photos').map((p) => [p.path, p]));
  }

  add({ file, root, mtime, size, state = 'new', kind = '', facts = {}, place = null }) {
    const { sql } = this;
    this.forget([sql.by.get(file)?.id].filter(Boolean));
    return Number(sql.add.run(file, root, mtime, size, state, facts.taken ?? mtime, facts.sure ? 1 : 0, facts.lat ?? null, facts.lon ?? null, place?.country ?? null, place?.region ?? null, place?.town ?? null, facts.camera || null, kind).lastInsertRowid);
  }

  /** It has been looked at. @param seen { w, h, vector: Float32Array, look: Uint8Array, sharp, preview: Uint8Array } */
  done(id, { w, h, vector, look, sharp, preview }) {
    return this.together(() => {
      const { changes } = this.sql.done.run(w, h, bytesOf(packed(vector)), look, sharp, id);
      if (changes) this.sql.preview.run(id, preview); // it may have been taken out meanwhile
      return changes > 0;
    });
  }

  mark(id, state) {
    this.sql.state.run(state, id);
  }

  forget(ids) {
    for (const id of ids) this.sql.gone.run(id), this.sql.wipe.run(id);
  }

  /** The numbers for the page. */
  numbers() {
    const n = this.db.prepare(`SELECT count(*) AS photos, coalesce(sum(state = 'ok'), 0) AS ready, coalesce(sum(state IN ('new', 'later')), 0) AS waiting, coalesce(sum(state = 'failed'), 0) AS failed, coalesce(sum(state = 'format'), 0) AS format,
      coalesce(sum(state = 'cloud'), 0) AS cloud, coalesce(sum(state = 'ok' AND country IS NOT NULL), 0) AS placed, coalesce(sum(state = 'ok' AND faces IS NULL AND kind = ''), 0) AS faceless FROM photos WHERE state <> 'small'`).get();
    return { ...n, roots: Object.fromEntries(this.all("SELECT root, count(*) AS n FROM photos WHERE state <> 'small' GROUP BY root").map((r) => [r.root, r.n])) };
  }

  picture(id) {
    return this.sql.picture.get(id)?.webp || null;
  }

  get(id) {
    return this.sql.one.get(id) || null;
  }

  /** Everything that searching needs, at hand in memory: the rows, and all directions in one piece. */
  shelf() {
    const rows = this.all("SELECT id, path, taken, sure, lat, lon, country, region, town, kind, w, h, size, look, sharp, faces, vector FROM photos WHERE state = 'ok' ORDER BY id");
    const vectors = new Int8Array(rows.length * LONG), sizes = new Float32Array(rows.length);
    rows.forEach((r, i) => {
      const v = new Int8Array(r.vector.buffer, r.vector.byteOffset, LONG);
      let sum = 0;
      for (let k = 0; k < LONG; k++) sum += v[k] * v[k];
      vectors.set(v, i * LONG);
      sizes[i] = 1 / Math.sqrt(sum || 1);
      delete r.vector;
    });
    return { rows, vectors, sizes, at: new Map(rows.map((r, i) => [r.id, i])) };
  }
}

module.exports = { Store, packed, LONG };
