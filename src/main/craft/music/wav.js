'use strict';
// Reads and writes WAV files, for the finished mix, its stems and what the user has recorded themselves. All sound in Bob's
// music is a list of channels, each a Float32Array from -1 to 1.
const fs = require('fs');

const BLOCK = 1 << 16; // frames written at a time, so that a long song never needs its whole size in memory a second time
const plain = (text) => Object.assign(new Error(text), { plain: true });
const OTHERS = [[/^ID3|^\xff[\xe0-\xff]/, 'an MP3'], [/^fLaC/, 'a FLAC'], [/^OggS/, 'an Ogg'], [/^....ftyp/s, 'an M4A or MP4'], [/^FORM....AIF/s, 'an AIFF'], [/^caff/, 'a CAF'], [/^\x1aE\xdf\xa3/, 'a WebM'], [/^MThd/, 'a MIDI'], [/^\x30\x26\xb2\x75/, 'a WMA']];

/** @returns { rate, channels: [Float32Array…], bits, float, seconds } */
function read(from) {
  const b = Buffer.isBuffer(from) ? from : from instanceof Uint8Array ? Buffer.from(from.buffer, from.byteOffset, from.byteLength) : fs.readFileSync(from);
  const head = b.toString('latin1', 0, 12), tag = head.slice(0, 4);
  if (b.length < 12) throw plain('This sound file is empty or cut off.');
  if (!/^(RIFF|RF64|BW64)$/.test(tag) || head.slice(8) !== 'WAVE') {
    const other = OTHERS.find(([pattern]) => pattern.test(head));
    throw plain(`This is ${other ? `${other[1]} file` : 'not a WAV file'}. I need it as a WAV; most music programs and recorders can export one.`);
  }
  let at = 12, format = null, data = null, big = 0;
  while (at + 8 <= b.length && !(format && data)) {
    const id = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4), body = at + 8;
    if (id === 'ds64' && body + 16 <= b.length) big = Number(b.readBigUInt64LE(body + 8)); // the true length of a file over 4 GB
    if (id === 'fmt ' && size >= 16 && body + 16 <= b.length) {
      format = { kind: b.readUInt16LE(body), count: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), frame: b.readUInt16LE(body + 12), bits: b.readUInt16LE(body + 14) };
      if (format.kind === 0xfffe && size >= 40 && body + 26 <= b.length) format.kind = b.readUInt16LE(body + 24); // "extensible": the kind proper stands further back
    }
    // A recorder that was switched off in mid-recording leaves a length of 0 or of 4 GB: then it goes on to the end of the file.
    if (id === 'data') data = { start: body, end: Math.min(b.length, size === 0xffffffff ? (big ? body + big : b.length) : size === 0 ? b.length : body + size) };
    at = body + size + (size & 1); // chunks begin at even places
  }
  if (!format) throw plain('This WAV file has no description of its sound, so it can’t be read. Export it again as WAV, 16 or 24 bit.');
  if (!data) throw plain('This WAV file has no sound in it.');
  const { kind, count, rate, bits } = format, wide = Math.ceil(bits / 8), frame = format.frame || wide * count;
  const known = (kind === 1 && [8, 16, 24, 32].includes(wide * 8)) || (kind === 3 && [32, 64].includes(bits));
  if (!known) throw plain('This WAV file is packed in a way I can’t read. Export it again as WAV, 16 or 24 bit PCM.');
  if (!count || !rate || rate > 768000 || frame < wide * count) throw plain('This WAV file is damaged. Export it again as WAV, 16 or 24 bit.');
  const n = Math.max(0, Math.floor((data.end - data.start) / frame));
  if (!n) throw plain('This WAV file has no sound in it.');
  const channels = Array.from({ length: count }, () => new Float32Array(n));
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let c = 0; c < count; c++) {
    const out = channels[c];
    let p = data.start + c * wide;
    if (kind === 3 && bits === 32) for (let i = 0; i < n; i++, p += frame) { const v = view.getFloat32(p, true); out[i] = v === v ? v : 0; }
    else if (kind === 3) for (let i = 0; i < n; i++, p += frame) { const v = view.getFloat64(p, true); out[i] = v === v ? v : 0; }
    else if (wide === 1) for (let i = 0; i < n; i++, p += frame) out[i] = (b[p] - 128) / 128;
    else if (wide === 2) for (let i = 0; i < n; i++, p += frame) out[i] = view.getInt16(p, true) / 32768;
    else if (wide === 3) for (let i = 0; i < n; i++, p += frame) out[i] = ((b[p] | (b[p + 1] << 8) | (b[p + 2] << 16)) << 8 >> 8) / 8388608;
    else for (let i = 0; i < n; i++, p += frame) out[i] = view.getInt32(p, true) / 2147483648;
  }
  return { rate, channels, bits, float: kind === 3, seconds: n / rate };
}

/**
 * Writes a WAV and gives back its path. One channel is mono, two are stereo.
 * @param o bits: 16, 24 or 32 (32 is float)  dither: a little noise that hides the rounding; on for 16 bit unless told otherwise
 */
function write(path, channels, { rate = 44100, bits = 16, dither = bits === 16 } = {}) {
  if (![16, 24, 32].includes(bits)) throw new Error(`A WAV is written with 16, 24 or 32 bits, not ${bits}.`);
  if (!channels?.length) throw new Error('There is no sound to write.');
  const count = channels.length, n = Math.min(...channels.map((c) => c.length)), wide = bits / 8, frame = wide * count, size = n * frame, float = bits === 32;
  if (size > 0xffffff00) throw new Error('That is too long for one WAV file.');
  // 24 bit and more than two channels would ask for the "extensible" header; the plain one is what every program reads.
  const head = Buffer.alloc(float ? 58 : 44);
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(head.length - 8 + size + (size & 1), 4); head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(float ? 18 : 16, 16); head.writeUInt16LE(float ? 3 : 1, 20); head.writeUInt16LE(count, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * frame, 28); head.writeUInt16LE(frame, 32); head.writeUInt16LE(bits, 34);
  if (float) { head.write('fact', 38, 'latin1'); head.writeUInt32LE(4, 42); head.writeUInt32LE(n, 46); }
  head.write('data', head.length - 8, 'latin1'); head.writeUInt32LE(size, head.length - 4);
  const file = fs.openSync(path, 'w');
  try {
    fs.writeSync(file, head);
    const room = Buffer.allocUnsafe(BLOCK * frame), view = new DataView(room.buffer, room.byteOffset, room.byteLength);
    let seed = 0x2545f491; // its own noise, so that the same score gives the same file
    const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
    const top = 2 ** (bits - 1);
    for (let from = 0; from < n; from += BLOCK) {
      const many = Math.min(BLOCK, n - from);
      for (let c = 0; c < count; c++) {
        const x = channels[c];
        let p = c * wide;
        for (let i = from; i < from + many; i++, p += frame) {
          const v = x[i] === x[i] ? x[i] : 0;
          if (float) { view.setFloat32(p, v, true); continue; }
          const s = Math.max(-top, Math.min(top - 1, Math.round(v * top + (dither && v !== 0 ? noise() - noise() : 0)))); // digital silence stays silent
          if (wide === 2) view.setInt16(p, s, true);
          else { room[p] = s & 255; room[p + 1] = (s >> 8) & 255; room[p + 2] = (s >> 16) & 255; }
        }
      }
      for (let done = 0; done < many * frame;) done += fs.writeSync(file, room, done, many * frame - done);
    }
    if (size & 1) fs.writeSync(file, Buffer.alloc(1));
  } finally { fs.closeSync(file); }
  return path;
}

module.exports = { read, write };
