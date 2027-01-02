'use strict';
// Keep the specific sources and destinations shown to the user. A wildcard is never expanded twice.
const { identical } = require('../save-once');
const fs = require('fs/promises');
const path = require('path');
const { look } = require('./pick');
const { key, same, refuse } = require('./where');

// A folder move, copy or recycle is one indivisible job. Never offer another
// checkbox for an object that the filesystem would include with that folder.
async function independent(files, directories = []) {
  if (!files.some((f) => f.dir)) return;
  const roots = new Set();
  for (let i = 0; i < files.length; i += 32) {
    const paths = await Promise.all(files.slice(i, i + 32).map((f) => fs.realpath(f.file)));
    for (const p of paths) {
      if (roots.has(key(p))) throw refuse('Two paths refer to the same item. Choose it only once.');
      roots.add(key(p));
    }
  }
  const inside = (p) => {
    for (let d = key(p); ; d = path.dirname(d)) {
      if (roots.has(d)) return true;
      if (path.dirname(d) === d) return false;
    }
  };
  for (const p of roots) {
    if (inside(path.dirname(p))) throw refuse('A folder and something inside it were both selected. Choose the whole folder or just the items inside it.');
  }
  // A destination can also be reached through a junction. Check its closest
  // existing parent so a new output folder can't land inside an unchecked source.
  for (const dir of new Set(directories)) {
    let d = dir;
    while (true) {
      const real = await fs.realpath(d).catch((e) => {
        if (e.code !== 'ENOENT' || path.dirname(d) === d) throw e;
        return null;
      });
      if (real) {
        if (inside(real)) throw refuse('Choose a destination outside the selected folders.');
        break;
      }
      d = path.dirname(d);
    }
  }
}

const changed = () => Object.assign(new Error('The files changed during review. Please start a new preview.'), { said: true, pushedBack: true });
const MAX_CONTENTS = 20000;

// Count even hidden entries: unlike wildcard selection, a whole-folder
// operation includes them. Recheck the exact tree after review, since a
// change two levels down need not change the outer folder's timestamp.
async function contents(root, limit, signal) {
  const queue = [root], found = new Map();
  for (const dir of queue) {
    signal?.throwIfAborted();
    const names = await fs.readdir(dir);
    if (names.length + found.size > limit) throw refuse('Too many items to check in these folders. Choose a smaller group.');
    for (let i = 0; i < names.length; i += 32) {
      signal?.throwIfAborted();
      const entries = await Promise.all(names.slice(i, i + 32).map(async (name) => {
        const file = path.join(dir, name);
        const s = await fs.lstat(file, { bigint: true });
        if (!s.isFile() && !s.isDirectory()) throw refuse('This folder contains a link or special item. Choose the files directly.');
        if (s.isDirectory()) queue.push(file);
        return [file, `${s.dev}:${s.ino}:${s.mode}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`];
      }));
      for (const [file, stamp] of entries) found.set(file, stamp);
    }
  }
  return found;
}

async function snapshotFolders(files) {
  let remaining = MAX_CONTENTS;
  for (const f of files) {
    if (!f.dir) continue;
    f.contents = await contents(f.file, remaining);
    remaining -= f.contents.size;
  }
}

/** What is in a folder that is to go, in a few words: how much, and what was worked on lately, as that is what would be missed. */
function inside(f, now = Date.now()) {
  const all = [...(f.contents || [])].map(([file, stamp]) => { const [, , mode, , ns] = stamp.split(':'); return { file, at: Number(ns) / 1e6, dir: (Number(mode) & 0o170000) === 0o040000 }; }).filter((x) => !x.dir && !/^(?:desktop\.ini|thumbs\.db|\.ds_store)$/i.test(path.basename(x.file)));
  const lately = all.filter((x) => now - x.at < 30 * 864e5).sort((a, b) => b.at - a.at);
  return { count: all.length, lately: lately.length < all.length || all.length <= 3 ? lately.map((x) => path.basename(x.file)) : [], fresh: lately.length };
}

const affected = (files) => files.reduce((n, f) => n + 1 + (f.contents?.size || 0), 0);

async function sameFolder(from, to, budget = { left: 10000 }) {
  const names = await fs.readdir(from);
  if (names.length !== (await fs.readdir(to)).length) return false;
  if ((budget.left -= names.length) < 0) throw new Error('Too many files to check for duplicate folders. Choose a smaller group.');
  for (const name of names) {
    const [a, b] = await Promise.all([look(path.join(from, name)), look(path.join(to, name))]);
    if (!a || !b || a.dir !== b.dir || a.link || b.link) return false;
    if (a.dir ? !(await sameFolder(a.file, b.file, budget)) : !(await identical(b.file, a.file, a.size))) return false;
  }
  return true;
}

// Index numbered siblings once per target folder. A gap does not mean later copies were removed.
async function matching(wanted, source, cache = new Map()) {
  const { dir, base } = path.parse(wanted);
  let versions = cache.get(dir);
  if (!versions) {
    const names = await fs.readdir(dir).catch((e) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    versions = new Map();
    for (const leaf of names) {
      const part = path.parse(leaf), stem = part.name.replace(/ \(\d{1,3}\)$/, '');
      if (stem === part.name) continue;
      const k = key(stem + part.ext);
      if (!versions.has(k)) versions.set(k, []);
      versions.get(k).push(path.join(dir, leaf));
    }
    cache.set(dir, versions);
  }
  for (const p of [wanted, ...(versions.get(key(base)) || [])]) {
    if (source.file && same(source.file, p)) continue;
    if (!source.dir) {
      if (await identical(p, source.file || source.bytes, source.size)) return p;
    } else {
      const there = await look(p);
      if (there?.dir && !there.link && await sameFolder(source.file, p)) return p;
    }
  }
  return null;
}

function choices(jobs, action, where, subset) {
  return {
    items: jobs.map(({ f, to, entry }) => ({
      title: `${action[0].toUpperCase() + action.slice(1)} ${where.short(f.file)}`,
      detail: (f.contents ? `Whole folder including ${f.contents.size} ${f.contents.size === 1 ? 'item' : 'items'} · ` : '') +
        (to ? where.short(to) + (entry ? ` → ${entry}` : '') : 'Move to the Recycle Bin'),
    })),
    choose(indices) {
      const selected = new Set(indices), picked = jobs.filter((_, i) => selected.has(i));
      if (!picked.length) throw new Error('Select a change first.');
      const plan = picked.length === jobs.length ? this : subset(picked);
      const run = plan.run;
      return { ...plan, run: async (signal, resolved) => {
        for (const { f, to } of picked) {
          signal?.throwIfAborted();
          await where.check(f.file);
          if (to) await where.check(to);
          const now = await look(f.file);
          if (!now || now.link || now.dir !== f.dir || now.id !== f.id || now.size !== f.size || now.time !== f.time) throw changed();
          if (f.contents) {
            const tree = await contents(f.file, MAX_CONTENTS, signal).catch(() => {
              signal?.throwIfAborted();
              throw changed();
            });
            if (tree.size !== f.contents.size) throw changed();
            for (const [file, stamp] of tree) if (stamp !== f.contents.get(file)) throw changed();
          }
        }
        return run(signal, resolved);
      } };
    },
  };
}

module.exports = { matching, choices, independent, snapshotFolders, affected, inside };
