'use strict';
// Which files a line is about, and what they will be called: "Pictures\*.jpg => {date} {n}".
const fs = require('fs');
const path = require('path');
const { PRIVATE, FOLDS, key, refuse } = require('./where');
const { takenAt } = require('./taken');
const { later } = require('../later');

const MOST = 2000; // files in one line
const DEEP = 6;
const SPAN = { h: 3600e3, d: 86400e3, w: 7 * 86400e3, m: 30 * 86400e3, y: 365 * 86400e3 };
const SIZE = { kb: 1 << 10, mb: 1 << 20, gb: 2 ** 30 };
const collator = later(() => new Intl.Collator('en', { numeric: true, sensitivity: 'base' }));
const natural = (a, b) => collator().compare(a, b);

/** "*.jpg" to a pattern that also catches what each star stood for. */
const glob = (s) => new RegExp(`^${s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '(.*)').replace(/\?/g, '(.)')}$`, FOLDS ? 'i' : '');
const wild = (s) => /[*?]/.test(s);

/** What a file is like now. `id` stays with it when it is renamed or moved on the same drive. */
async function look(file) {
  const s = await fs.promises.lstat(file, { bigint: true }).catch((e) => {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  });
  return s && { file, dir: s.isDirectory(), link: s.isSymbolicLink(), size: Number(s.size), time: Number(s.mtimeMs), id: s.ino ? `${s.dev}:${s.ino}` : '' };
}

/** What is in a folder, without what Windows and programs keep there: [{ file, name, dir, size, time, id }] */
async function inside(dir) {
  const names = (await fs.promises.readdir(dir)).filter((n) => !PRIVATE.test(n)).slice(0, 20000);
  const out = [];
  for (let i = 0; i < names.length; i += 64) out.push(...(await Promise.all(names.slice(i, i + 64).map((n) => look(path.join(dir, n)).catch(() => null)))));
  return out.filter(Boolean).map((f) => ({ ...f, name: path.basename(f.file) }));
}

/** "+older:30d +bigger:100mb" out of a line. */
function filters(text) {
  const tests = [];
  const rest = text.replace(/\s\+(older|newer|bigger|smaller):\s?(\d+(?:\.\d+)?)\s?([a-z]+)\b/gi, (all, what, n, unit) => {
    const w = what.toLowerCase(), u = unit.toLowerCase(), by = /old|new/.test(w) ? SPAN[u[0]] : SIZE[u.replace(/^([kmg])$/, '$1b')];
    if (!by) throw new Error(`"${all.trim()}" needs a unit: 30d, 2w, 6m, 1y or 100mb, 1gb`);
    const limit = n * by;
    tests.push({ older: (f) => Date.now() - f.time > limit, newer: (f) => Date.now() - f.time <= limit, bigger: (f) => f.size > limit, smaller: (f) => f.size < limit }[w]);
    return '';
  });
  return { rest, test: (f) => tests.every((t) => t(f)), any: tests.length > 0 };
}

/**
 * The files that a line names, each once.
 * @param said "Downloads\\*.pdf | Downloads\\scan.png +older:30d"
 * @returns [{ ...look, name, stars }], where `stars` is what the wildcards stood for
 */
async function pick(said, where, here) {
  const { rest, test, any } = filters(` ${said}`);
  const out = new Map();
  let folder = null;
  for (const part of rest.split('|').map((s) => s.trim()).filter(Boolean)) {
    const full = where.path(part, here), dir = path.dirname(full), name = path.basename(full);
    if (wild(path.basename(dir)) && path.basename(dir) !== '**') throw new Error('stars can only stand in the file name, or as a whole folder: Pictures\\**\\*.jpg');
    const deep = path.basename(dir) === '**', base = deep ? path.dirname(dir) : dir;
    if (wild(base)) throw new Error('stars can only stand in the last part of a path');
    await where.check(wild(name) ? base : full);
    where.last = folder = base;
    let found;
    if (!wild(name)) {
      const f = await look(full);
      if (!f) throw Object.assign(new Error(`there is no "${name}" in ${where.name(dir)}`), { missing: full });
      if (PRIVATE.test(name)) throw refuse(`${name} belongs to Windows or to a program`);
      // On Windows "report.PDF" may have been written for "Report.pdf".
      const real = FOLDS ? path.basename(await fs.promises.realpath(full).catch(() => full)) : name;
      found = [{ ...f, file: path.join(dir, key(real) === key(name) ? real : name), stars: [] }];
    } else {
      const re = glob(name), files = [];
      const walk = async (d, left) => {
        for (const f of await inside(d)) {
          if (f.link) continue;
          // A star means files. Whole folders are only meant when nothing else narrows it down to files, as in "Old*".
          if (f.dir && deep) left && (await walk(f.file, left - 1));
          else if (re.test(f.name) && (!f.dir || (!/\./.test(name) && !/^\*+$/.test(name)))) files.push({ ...f, stars: re.exec(f.name).slice(1) });
          if (files.length > MOST) throw new Error(`that is more than ${MOST} files; take fewer at a time`);
        }
      };
      await walk(base, deep ? DEEP : 0).catch((e) => {
        throw e.code === 'ENOENT' ? new Error(`there is no folder ${base}`) : e;
      });
      found = files.sort((a, b) => natural(a.file, b.file));
    }
    for (const f of found) if (!any || (!f.dir && test(f))) out.set(key(f.file), { ...f, name: path.basename(f.file) });
  }
  return Object.assign([...out.values()], { folder });
}

// --- names ----------------------------------------------------------------------
const two = (n) => String(n).padStart(2, '0');
const DATED = /\{(?:date|time|year|month|day)\}/i;
const TOKEN = /\{(date|time|year|month|day|name|lower|upper|ext|n+|\d+|\*|name\/([^/{}]*)\/([^{}]*))\}/gi;
// Endings that somebody may want to change to. Anything else after a dot is part of the name, as in "Notes v1.b".
const ENDING = /^\.(?:txt|md|markdown|csv|tsv|json|xml|ya?ml|log|html?|css|rtf|docx?|odt|pdf|xlsx?|ods|pptx?|odp|jpe?g|png|gif|webp|heic|tiff?|bmp|svg|mp[34]|m4[av]|mov|wav|zip|bak|old)$/i;
const TAKEN = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i; // Windows has these for itself
/** What Windows does not take in a name. */
const clean = (s) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '').trim();

/** What a pattern makes of one file. `n` is its number. */
function fill(pattern, f, { n = 1, taken = new Date(f.time) } = {}) {
  const ext = f.dir ? '' : path.extname(f.name), bare = ext ? f.name.slice(0, -ext.length) : f.name;
  // The dot and the ending are left out of what a star stood for at the end of "IMG_*".
  const star = (i) => (f.stars?.[i] ?? '').replace(new RegExp(`${ext.replace('.', '\\.')}$`, 'i'), '');
  return pattern.replace(TOKEN, (all, t, from, to) => {
    const k = t.toLowerCase();
    if (from !== undefined) return from ? bare.split(from).join(to) : bare;
    if (/^n+$/.test(k)) return String(n).padStart(k.length, '0');
    if (/^\d+$/.test(k)) return star(k - 1);
    return {
      date: () => `${taken.getFullYear()}-${two(taken.getMonth() + 1)}-${two(taken.getDate())}`, time: () => `${two(taken.getHours())}.${two(taken.getMinutes())}`,
      year: () => String(taken.getFullYear()), month: () => two(taken.getMonth() + 1), day: () => two(taken.getDate()),
      name: () => bare, lower: () => bare.toLowerCase(), upper: () => bare.toUpperCase(), ext: () => ext.slice(1), '*': () => star(0),
    }[k]();
  });
}

/** When the files were taken, but only if the pattern asks for it. */
const dates = async (files, pattern) => (DATED.test(pattern) ? Promise.all(files.map((f) => takenAt(f.file, f.time))) : files.map((f) => new Date(f.time)));

/** The new name of each file, in the order given. With a date in it, each date counts from 1, in the order of time. */
async function names(files, pattern) {
  const taken = await dates(files, pattern), count = new Map(), out = [];
  const stray = /\{[^{}]*\}/.exec(pattern.replace(TOKEN, ''));
  if (stray) throw new Error(`${stray[0]} means nothing in a name; there are {n} {nn} {date} {time} {year} {month} {day} {name} {name/old/new} {lower} {upper} {*}`);
  if (/[\\/]/.test(pattern.replace(TOKEN, ''))) throw new Error('a new name has no folder in it; use disk move for that');
  const order = files.map((f, i) => i);
  if (DATED.test(pattern)) order.sort((a, b) => taken[a] - taken[b]);
  const days = pattern.replace(/\{(?!date|year|month|day)[^}]*\}/gi, '');
  for (const i of order) {
    const f = files[i], ext = f.dir ? '' : path.extname(f.name);
    const day = fill(days, f, { taken: taken[i] }), n = (count.get(day) || 0) + 1;
    count.set(day, n);
    let name = clean(fill(pattern, f, { n, taken: taken[i] }));
    // The ending stays as it is unless another one is written down; "Notes v1.2" has none of its own.
    const wrote = path.extname(pattern.replace(TOKEN, 'x'));
    if (ext && !/\{ext\}$/i.test(pattern) && wrote.toLowerCase() !== ext.toLowerCase() && !ENDING.test(wrote)) name += ext;
    if (!name || name === ext) throw new Error(`"${pattern}" leaves nothing of the name of ${f.name}`);
    if (PRIVATE.test(name) || TAKEN.test(name)) throw new Error(`a file cannot be called "${name}"`);
    if (Buffer.byteLength(name) > 240) throw new Error('that name is too long');
    out[i] = name;
  }
  return out;
}

/** The folder each file goes to; "Pictures\\{year}\\{month}" gives each its own. */
async function folders(files, pattern) {
  if (!/\{/.test(pattern)) return files.map(() => pattern);
  const taken = await dates(files, pattern);
  return files.map((f, i) => fill(pattern, f, { taken: taken[i] }));
}

module.exports = { pick, look, inside, names, folders, clean, wild, natural, MOST, TAKEN };
