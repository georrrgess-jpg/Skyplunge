'use strict';
// Unpacks a zip file into a new folder. What is in it comes from somewhere else, so no name gets out of that folder,
// none is one that Windows acts on, and what came from the internet keeps its mark, as with File Explorer.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { Transform } = require('stream');
const { clean, TAKEN } = require('../undo/pick');

const MOST = 50000; // files
const said = (message) => Object.assign(new Error(message), { said: true });

/** What is in it, from the list at its end. @returns [{ name, dir, method, size, packed, at, time, locked, crc }] */
async function contents(file, bytes = null) {
  const f = file || { read: async (b, o, n, at) => ({ bytesRead: bytes.copy(b, o, at, at + n) }), stat: async () => ({ size: bytes.length }) };
  const { size } = await f.stat(), tail = Buffer.alloc(Math.min(size, 65557 + 20));
  await f.read(tail, 0, tail.length, size - tail.length);
  let end = tail.length - 22;
  while (end >= 0 && tail.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw said('it is not a zip file inside, or it did not arrive whole');
  let many = tail.readUInt16LE(end + 10), long = tail.readUInt32LE(end + 12), from = tail.readUInt32LE(end + 16);
  if ((many === 0xffff || long === 0xffffffff || from === 0xffffffff) && end >= 20 && tail.readUInt32LE(end - 20) === 0x07064b50) { // more than 4 GB
    const more = Buffer.alloc(56);
    await f.read(more, 0, 56, Number(tail.readBigUInt64LE(end - 12)));
    if (more.readUInt32LE(0) === 0x06064b50) [many, long, from] = [32, 40, 48].map((o) => Number(more.readBigUInt64LE(o)));
  }
  if (long > 200 << 20 || from + long > size) throw said('it is damaged, or it did not arrive whole');
  const list = Buffer.alloc(long), out = [];
  await f.read(list, 0, long, from);
  for (let at = 0; out.length < many && at + 46 <= long && list.readUInt32LE(at) === 0x02014b50; ) {
    const [flags, method] = [8, 10].map((o) => list.readUInt16LE(at + o)), [n, x, c] = [28, 30, 32].map((o) => list.readUInt16LE(at + o)), t = list.readUInt16LE(at + 12), d = list.readUInt16LE(at + 14);
    const e = { method, locked: !!(flags & 1), crc: list.readUInt32LE(at + 16), packed: list.readUInt32LE(at + 20), size: list.readUInt32LE(at + 24), at: list.readUInt32LE(at + 42), time: new Date((d >> 9) + 1980, ((d >> 5) & 15) - 1, d & 31, t >> 11, (t >> 5) & 63, (t & 31) * 2).getTime() };
    const name = list.subarray(at + 46, at + 46 + n), utf = name.toString('utf8');
    e.name = (flags & 0x800 || !utf.includes('\ufffd') ? utf : name.toString('latin1')).replace(/\\/g, '/');
    for (let o = at + 46 + n, stop = o + x; o + 4 <= stop; o += 4 + list.readUInt16LE(o + 2)) {
      if (list.readUInt16LE(o) !== 1) continue;
      let k = o + 4;
      for (const key of ['size', 'packed', 'at']) if (e[key] === 0xffffffff) (e[key] = Number(list.readBigUInt64LE(k))), (k += 8);
    }
    e.dir = e.name.endsWith('/');
    out.push(e);
    at += 46 + n + x + c;
  }
  return out;
}

/** Where something from the zip goes below the new folder, or '' when it belongs nowhere. */
function inner(name) {
  const parts = name.split('/').filter((s) => s && s !== '.');
  if (!parts.length || parts[0] === '__MACOSX' || /^(?:\.ds_store|thumbs\.db|desktop\.ini)$/i.test(parts.at(-1))) return '';
  if (parts.includes('..') || /^[a-z]:$/i.test(parts[0])) return null;
  return parts.map((s) => { const c = clean(s) || '_'; return TAKEN.test(c) ? `_${c}` : c; }).join(path.sep);
}

/** Assign safe names before filtering. Skipping the first of two names
 * must not change the target of the second. Parent folders are implicit. */
function plan(all) {
  const files = all.filter((e) => !e.dir), left = [], used = new Set(), parents = new Set(), entries = [];
  if (files.length > MOST) throw said(`there are more than ${MOST.toLocaleString('en-US')} files in it`);
  if (files.length && files.every((e) => e.locked)) throw said('it has a password. Open it in File Explorer, which asks for it');
  for (const e of all) {
    let name = inner(e.name);
    if (name === null || e.locked || (!e.dir && ![0, 8].includes(e.method))) {
      left.push(e.name);
      continue;
    }
    if (!name) continue;
    const { dir, name: bare, ext } = path.parse(name);
    if (!e.dir) {
      for (let n = 2; used.has(name.toLowerCase()); n++) name = path.join(dir, `${bare} (${n})${ext}`);
      used.add(name.toLowerCase());
    }
    for (let parent = dir; parent && parent !== '.' && !parents.has(parent); parent = path.dirname(parent)) parents.add(parent);
    entries.push({ name, e });
  }
  return { entries: entries.filter(({ e, name }) => !e.dir || !parents.has(name)), left };
}

async function names(zipFile) {
  const f = await fs.promises.open(zipFile, 'r');
  try {
    return plan(await contents(f)).entries.map(({ name }) => name);
  } finally {
    await f.close();
  }
}

/**
 * @param dir a folder that is there and empty
 * @returns { files, bytes, left: names that were not unpacked, top: what lies at the top of it }
 */
async function unzip(zipFile, dir, { report = () => {}, stopped = () => false, only } = {}) {
  const f = await fs.promises.open(zipFile, 'r');
  try {
    const { entries, left } = plan(await contents(f));
    const chosen = only ? entries.filter(({ name }) => only.has(name)) : entries;
    if (only && chosen.length !== only.size) throw said('the archive changed during review');
    const files = chosen.filter(({ e }) => !e.dir), total = files.reduce((n, { e }) => n + e.size, 0);
    const disk = await fs.promises.statfs(dir).catch(() => null);
    if (disk && total > disk.bavail * disk.bsize * 0.98) throw said(`there is not enough room for it on the disk: it needs ${(total / 2 ** 30).toFixed(1)} GB`);
    const mark = process.platform === 'win32' ? await fs.promises.readFile(`${zipFile}:Zone.Identifier`).catch(() => null) : null;
    let done = 0, bytes = 0;
    for (const { name, e } of chosen) {
      if (stopped()) break;
      const to = path.join(dir, name);
      if (e.dir) {
        await fs.promises.mkdir(to, { recursive: true });
        continue;
      }
      await fs.promises.mkdir(path.dirname(to), { recursive: true });
      const head = Buffer.alloc(30);
      await f.read(head, 0, 30, e.at);
      if (head.readUInt32LE(0) !== 0x04034b50) throw said('it is damaged');
      const start = e.at + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
      let crc = 0, n = 0;
      const count = new Transform({ transform(b, _, next) {
        crc = zlib.crc32(b, crc);
        n += b.length;
        next(n > e.size ? said('it is damaged') : null, b); // more than it says it is: a trap
      } });
      const from = e.packed ? fs.createReadStream(null, { fd: f.fd, start, end: start + e.packed - 1, autoClose: false }) : require('stream').Readable.from([]);
      await pipeline(from, ...(e.method === 8 && e.packed ? [zlib.createInflateRaw()] : []), count, fs.createWriteStream(to, { flags: 'wx' })).catch((err) => {
        throw err.said || err.code === 'ENOSPC' ? err : said(`${path.basename(to)} in it is damaged`);
      });
      if (crc !== e.crc) throw said(`${path.basename(to)} in it is damaged`);
      if (e.time > 0) await fs.promises.utimes(to, new Date(), new Date(e.time)).catch(() => {});
      if (mark) await fs.promises.writeFile(`${to}:Zone.Identifier`, mark).catch(() => {});
      done++;
      bytes += n;
      report(done, files.length);
    }
    return { files: done, bytes, left, top: (await fs.promises.readdir(dir)).slice(0, 200) };
  } finally {
    await f.close();
  }
}

module.exports = { unzip, contents, inner, names };
