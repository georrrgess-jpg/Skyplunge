'use strict';
// The saved lists: a recipe with the rows of the last round, so that the next one can say what is new. One file for the
// recipes and one for the rows of each, so that a glance at the list does not read them all.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { read, write } = require('../safe-file');
const { sound } = require('./recipe');

const MOST = 40, ID = /^[\da-f-]{36}$/;

function store(dir) {
  const file = path.join(dir, 'lists.json'), rowsOf = (id) => path.join(dir, `${id}.json`);
  let all = null, busy = Promise.resolve();
  const load = () => {
    if (all) return all;
    try { all = (read(file)?.lists || []).filter((l) => ID.test(l?.id) && typeof l.name === 'string' && /^https?:/.test(l.url) && sound(l.recipe)); } catch { all = []; }
    return all;
  };
  const later = (fn) => (busy = busy.then(fn).catch((e) => console.error('Website tables:', e.message)));
  const save = () => { fs.mkdirSync(dir, { recursive: true }); return later(() => write(file, JSON.stringify({ lists: all }))); };
  const gone = (id) => later(() => fs.promises.rm(rowsOf(id), { force: true }));
  return {
    list: () => load().map(({ id, name, url, at, count, full, recipe }) => ({ id, name, url, at, count, full, columns: recipe.columns.map((c) => c.name) })),
    get: (id) => load().find((l) => l.id === id) || null,
    rows(id) { try { const r = read(rowsOf(id)); return Array.isArray(r?.rows) ? r : null; } catch { return null; } },
    named(name) {
      const want = String(name || '').toLowerCase().trim(), lists = load();
      if (!want) return lists[0] || null;
      return lists.find((l) => l.name.toLowerCase() === want) || lists.find((l) => l.name.toLowerCase().includes(want)) || lists.find((l) => new URL(l.url).hostname.includes(want.replace(/\s/g, ''))) || null;
    },
    /** @param rows [{ cells, from, at }] */
    async put({ id, name, url, recipe, rows, full }) {
      load();
      const old = id && this.get(id), it = { id: old?.id || randomUUID(), name: String(name || old?.name || new URL(url).hostname).replace(/\s+/g, ' ').trim().slice(0, 80), url, recipe, at: Date.now(), count: rows.length, full: !!full };
      all = [it, ...all.filter((l) => l !== old)];
      for (const l of all.splice(MOST)) gone(l.id);
      fs.mkdirSync(dir, { recursive: true });
      const text = JSON.stringify({ names: recipe.columns.map((c) => c.name), rows: rows.map((r) => r.cells), full: !!full, at: it.at });
      later(() => write(rowsOf(it.id), text));
      await save();
      return it;
    },
    rename(id, name) { const l = this.get(id), to = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (l && to) l.name = to, save(); return l; },
    /** @returns what is needed to bring it back */
    drop(id) {
      const l = this.get(id);
      if (!l) return null;
      const kept = { list: l, rows: this.rows(id), at: all.indexOf(l) };
      all = all.filter((x) => x !== l);
      gone(id);
      save();
      return kept;
    },
    restore({ list, rows, at }) {
      load();
      if (!sound(list?.recipe) || this.get(list.id)) return;
      all.splice(Math.min(at || 0, all.length), 0, list);
      if (rows) later(() => write(rowsOf(list.id), JSON.stringify(rows)));
      save();
    },
    saved: () => busy,
  };
}
module.exports = { store };
