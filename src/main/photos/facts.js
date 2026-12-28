'use strict';
// What a photo says about itself, without its picture being opened: when it was taken, where, and with what.
// Times are those on the clock of the camera. They are kept as if that clock had shown universal time, so that
// "in the evening" and "on July 14" stay true wherever the PC is.
const fs = require('fs');
const path = require('path');
const { piece } = require('../toolkit/exif');

const HEAD = 256 << 10, WHOLE = 60 << 20;
const YEAR = (y) => y >= 1990 && y <= new Date().getFullYear() + 1; // a camera without a set clock says 1970 or 1980

/** Finds the table with the facts, whatever kind of picture it is in. */
function table(b, ext) {
  if (/^\.(?:jpe?g|jfif)$/.test(ext)) {
    const p = piece(b);
    return p && b.subarray(p.from + 10, p.to);
  }
  if (/^\.tiff?$/.test(ext)) return b;
  if (ext === '.png') {
    const at = b.indexOf('eXIf', 8, 'latin1');
    return at > 0 ? b.subarray(at + 4) : null;
  }
  if (ext === '.webp') {
    const at = b.indexOf('EXIF', 12, 'latin1');
    return at > 0 ? b.subarray(b.toString('latin1', at + 8, at + 12) === 'Exif' ? at + 14 : at + 8) : null;
  }
  for (const mark of ['Exif\0\0MM\0*', 'Exif\0\0II*\0']) { // HEIC and AVIF keep it as a piece of its own
    const at = b.indexOf(mark, 0, 'latin1');
    if (at >= 0) return b.subarray(at + 6);
  }
  return null;
}

/** Reads the entries that matter. Anything odd in the file leaves out that entry, nothing more. */
function read(t) {
  const little = t.toString('latin1', 0, 2) === 'II', out = {};
  if (!little && t.toString('latin1', 0, 2) !== 'MM') return out;
  const u16 = (o) => (little ? t.readUInt16LE(o) : t.readUInt16BE(o)), u32 = (o) => (little ? t.readUInt32LE(o) : t.readUInt32BE(o));
  const SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
  const dir = (at, take) => {
    if (!at || at + 2 > t.length) return;
    for (let i = 0, n = Math.min(400, u16(at)); i < n && at + 14 + i * 12 <= t.length; i++) {
      const e = at + 2 + i * 12, kind = u16(e + 2), many = u32(e + 4), room = (SIZE[kind] || 1) * many, from = room > 4 ? u32(e + 8) : e + 8;
      if (from + room > t.length) continue;
      take(u16(e), {
        text: () => t.toString('latin1', from, from + Math.min(room, 80)).replace(/\0[^]*$/, '').trim(),
        number: () => (kind === 3 ? u16(from) : u32(from)),
        parts: () => Array.from({ length: Math.min(3, many) }, (_, k) => u32(from + k * 8) / (u32(from + k * 8 + 4) || NaN)),
      });
    }
  };
  let more = 0, gps = 0;
  dir(u32(4), (tag, v) => {
    if (tag === 0x0132) out.changed = v.text();
    else if (tag === 0x010f) out.maker = v.text();
    else if (tag === 0x0110) out.model = v.text();
    else if (tag === 0x8769) more = v.number();
    else if (tag === 0x8825) gps = v.number();
  });
  dir(more, (tag, v) => {
    if (tag === 0x9003) out.taken = v.text();
    else if (tag === 0x9004) out.made = v.text();
  });
  const at = {};
  dir(gps, (tag, v) => (tag === 1 || tag === 3 ? (at[tag] = v.text()) : tag === 2 || tag === 4 ? (at[tag] = v.parts()) : 0));
  const angle = (p, side) => p && ((p[0] || 0) + (p[1] || 0) / 60 + (p[2] || 0) / 3600) * (/^[SW]/i.test(side) ? -1 : 1);
  const lat = angle(at[2], at[1]), lon = angle(at[4], at[3]);
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (Math.abs(lat) > 1e-4 || Math.abs(lon) > 1e-4)) Object.assign(out, { lat, lon });
  return out;
}

const time = (y, mo, d, h = 12, mi = 0, s = 0) => {
  const [Y, M, D, H, I, S] = [y, mo, d, h, mi, s].map(Number), at = Date.UTC(Y, M - 1, D, H, I, S);
  return YEAR(Y) && M >= 1 && M <= 12 && D >= 1 && new Date(at).getUTCDate() === D && H < 24 && I < 60 ? at : null;
};
const written = (s) => {
  const m = /^(\d{4})[:\-/.](\d\d)[:\-/.](\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?/.exec(s || '');
  return m && time(...m.slice(1));
};
const NAMED = /(?<!\d)((?:19|20)\d\d)[-_. ]?(0[1-9]|1[0-2])[-_. ]?(0[1-9]|[12]\d|3[01])(?!\d)(?:(?:[ _T-]|\bat\b){1,4}([01]\d|2[0-3])[-_.:h ]?([0-5]\d)(?:[-_.:m ]?([0-5]\d))?)?/;
/** Phones and messengers write the day into the name: IMG_20230714_183055.jpg, IMG-20230714-WA0003.jpg */
const named = (name) => {
  const m = NAMED.exec(name);
  return m && time(...m.slice(1));
};
/** A time of this PC as its clock shows it. */
const wall = (ms) => ms - new Date(ms).getTimezoneOffset() * 60e3;

/** @returns { taken, sure: whether the photo or its name says so, lat, lon, camera } */
async function factsOf(file, stat) {
  const ext = path.extname(file).toLowerCase(), s = stat || (await fs.promises.stat(file));
  let t = {};
  if (/^\.(?:jpe?g|jfif|png|webp|tiff?|hei[cf]|avif)$/.test(ext) && s.size <= WHOLE) {
    const most = /^\.(?:jpe?g|jfif)$/.test(ext) ? Math.min(HEAD, s.size) : s.size, f = await fs.promises.open(file, 'r');
    try {
      const { buffer, bytesRead } = await f.read(Buffer.alloc(most), 0, most, 0), found = table(buffer.subarray(0, bytesRead), ext);
      if (found) t = read(found);
    } catch {} finally {
      await f.close();
    }
  }
  const taken = written(t.taken) ?? written(t.made) ?? named(path.basename(file)) ?? written(t.changed);
  const model = (t.model || '').replace(/[^\x20-\x7e]/g, ''), maker = (t.maker || '').replace(/[^\x20-\x7e]/g, '').split(' ')[0];
  return { taken: taken ?? wall(Math.min(s.mtimeMs, s.birthtimeMs || Infinity)), sure: taken != null, ...(t.lat !== undefined && { lat: t.lat, lon: t.lon }), camera: model && maker && !model.toLowerCase().startsWith(maker.toLowerCase()) ? `${maker} ${model}` : model };
}

module.exports = { factsOf, read, table, named, wall };
