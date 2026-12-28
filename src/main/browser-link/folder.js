'use strict';
// Where the browser finds the extension. A browser remembers the exact folder
// an unpacked extension was loaded from, so this one lies with the user's own
// data and stays there when an update of Bob moves or replaces his program.
// Its contents are compared with the files that came with this copy of Bob,
// byte by byte, and only what differs is written again.
const fs = require('node:fs');
const path = require('node:path');
const { writeSync, drop } = require('../safe-file');

const MOST = 200, LARGEST = 4 * 1024 * 1024; // the extension is a handful of small files; anything else is a mistake

/** Every file below a folder, as { 'img/a.png': bytes }. Links are never followed. */
function contents(folder) {
  const out = new Map();
  let room = LARGEST;
  const walk = (at, before) => {
    for (const item of fs.readdirSync(at, { withFileTypes: true })) {
      const name = before + item.name, file = path.join(at, item.name);
      if (item.isDirectory()) walk(file, name + '/');
      else if (item.isFile()) {
        room -= fs.statSync(file).size;
        if (out.size >= MOST || room < 0) throw new Error('The browser files are not what they should be.');
        out.set(name, fs.readFileSync(file));
      } else out.set(name, null);
    }
  };
  walk(folder, '');
  return out;
}

const version = (folder) => {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8')).version;
    return /^\d{1,5}(?:\.\d{1,5}){0,3}$/.test(v) ? v : '';
  } catch { return ''; }
};

/** Whether version a came before version b. False when either is unknown. */
function older(a, b) {
  if (!a || !b) return false;
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}

/** @param source where the files came with Bob  @param root a folder of his own for the copies */
function keeper(source, root) {
  const target = (browser) => (browser === 'firefox' ? 'firefox' : 'chromium');
  const at = (browser) => path.join(root, target(browser));
  const from = (browser) => path.join(source, target(browser));

  /** A folder that is really there, and not a link to some other place. */
  function own(folder) {
    for (const dir of [root, folder]) {
      const it = fs.lstatSync(dir, { throwIfNoEntry: false });
      if (it && !it.isDirectory()) throw new Error('Something else is where Bob keeps his browser files.');
    }
    return fs.existsSync(folder);
  }

  function same(browser) {
    try {
      if (!own(at(browser))) return false;
      const want = contents(from(browser)), have = contents(at(browser));
      return want.size > 0 && want.size === have.size && [...want].every(([name, bytes]) => bytes && have.get(name)?.equals(bytes));
    } catch { return false; }
  }

  /** Puts the copy right. @returns 'same', 'new' for the first time, or 'changed' */
  function refresh(browser) {
    const to = at(browser), had = own(to), want = contents(from(browser)), have = had ? contents(to) : new Map();
    let wrote = 0;
    // What the browser starts with comes last: until then the old one still fits together.
    const names = [...want.keys()].sort((a, b) => (a === 'manifest.json') - (b === 'manifest.json'));
    for (const name of names) {
      if (!want.get(name)) throw new Error('The browser files are not what they should be.');
      if (have.get(name)?.equals(want.get(name))) continue;
      writeSync(path.join(to, name), want.get(name));
      wrote++;
    }
    for (const name of have.keys()) if (!want.has(name)) (drop(path.join(to, name)), wrote++);
    if (!same(browser)) throw new Error('The browser files could not be verified.');
    return !wrote ? 'same' : had && have.size ? 'changed' : 'new';
  }

  /** Takes the copy away. Only for a browser that nobody needs it for any more. */
  function remove(browser) {
    if (own(at(browser))) fs.rmSync(at(browser), { recursive: true, force: true });
    try { fs.rmdirSync(root); } catch {} // the other one may still be in it
  }

  return { at, from, same, refresh, remove, version: (browser) => version(at(browser)), latest: (browser) => version(from(browser)) };
}

module.exports = { keeper, older };
