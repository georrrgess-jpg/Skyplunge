'use strict';
// Writes an ordinary zip file: names, sizes and times as every program reads them.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');

const deflate = promisify(zlib.deflateRaw);
const LARGEST = 1 << 30; // one file; beyond that the old kind of zip and the memory of this PC are not up to it
const TOTAL = 3 * 2 ** 30;

const dos = (ms) => {
  const d = new Date(ms), y = Math.max(1980, Math.min(2107, d.getFullYear()));
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
};

/**
 * @param entries [{ file, name, time, dir }], `name` as it is called in the zip
 * @param target a path where nothing is yet
 */
async function zip(entries, target, signal) {
  const out = await fs.promises.open(target, 'wx');
  const index = [];
  let at = 0;
  const put = async (b) => {
    await out.writeFile(b); // goes on from where it is
    at += b.length;
  };
  try {
    for (const e of entries) {
      if (signal?.aborted) throw new Error('stopped');
      const raw = e.dir ? Buffer.alloc(0) : await fs.promises.readFile(e.file);
      if (raw.length > LARGEST || at + raw.length > TOTAL) throw new Error(`${path.basename(e.file)} is too big for this; use File Explorer`);
      const small = raw.length ? await deflate(raw) : raw, packed = small.length < raw.length;
      const data = packed ? small : raw, name = Buffer.from(e.name.split(path.sep).join('/') + (e.dir ? '/' : '')), { time, date } = dos(e.time);
      const about = Buffer.alloc(26); // what both places say about the file
      [[20, 0], [0x800, 2], [packed ? 8 : 0, 4], [time, 6], [date, 8], [name.length, 22]].forEach(([v, o]) => about.writeUInt16LE(v, o));
      about.writeUInt32LE(zlib.crc32(raw), 10);
      about.writeUInt32LE(data.length, 14);
      about.writeUInt32LE(raw.length, 18);
      const offset = Buffer.alloc(14);
      offset.writeUInt32LE(e.dir ? 0x10 : 0, 6);
      offset.writeUInt32LE(at, 10);
      index.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), about, offset, name]));
      await put(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), about, name]));
      await put(data);
    }
    const start = at, end = Buffer.alloc(22);
    await put(Buffer.concat(index));
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(at - start, 12);
    end.writeUInt32LE(start, 16);
    await put(end);
    await out.close();
  } catch (e) {
    await out.close().catch(() => {});
    await fs.promises.unlink(target).catch(() => {}); // half a zip is of no use
    throw e;
  }
}

module.exports = { zip };
