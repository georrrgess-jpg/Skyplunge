'use strict';
// Photos for the scenes of an explanation, from the free collections that the reference board uses (parts/refs.js), each with
// who took it and under which licence. Without that part, without a connection or when nothing fits, there is none, and the
// drawing stays in its place. Nothing is asked of the model, and nothing is kept on the disk.
//
//   const photos = photosOf(() => ctx.parts.refs, () => redraw())
//   photos.want(['Blue whale'])   looks for it, once      photos.get('blue whale')  { image, w, h, credit } or undefined
const { keyOf } = require('../drawing/parse');

const MOST = 24, HEAVY = 3 << 20, WAIT_MS = 12000, SEE = /^data:image\/(?:png|webp|jpeg);base64,/;

/** The size of a picture, from its first bytes. A thumbnail has another one than its collection says. */
function sizeOf(image) {
  const b = Buffer.from(image.slice(image.indexOf(',') + 1), 'base64');
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('latin1', 0, 4) === 'RIFF') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; }
    return null;
  }
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) {
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  return null;
}
const by = (x) => [x.author ? `Photo: ${x.author}` : 'Photo', x.licence, x.from].filter(Boolean).join(', ');

/** @param refs() the part with the reference board, if there is one  @param changed(name) a photo has come */
function photosOf(refs, changed = () => {}) {
  const had = new Map(); // by name: { image, w, h, credit }, or null while it is looked for and when there is none
  const look = async (name, signal) => {
    const part = refs();
    // The part may offer it by itself; else what it is made of does.
    if (part?.photo) return part.photo(name, { signal });
    const { finder, pictures } = part?.inside || {};
    if (!finder || !pictures) return null;
    const { list = [] } = await finder.find(require('../refs/words').plan(name, 'photo'), { how: 'look', kind: 'photo', signal });
    for (const x of list.slice(0, 3)) {
      const image = await pictures.get(x.large || x.small, { large: true, signal }).catch(() => (signal.aborted ? null : pictures.get(x.small, { signal }).catch(() => null)));
      if (image && image.length < HEAVY) return { ...x, image };
    }
    return null;
  };
  return {
    get: (name) => had.get(keyOf(name)) || undefined,
    want(names) {
      for (const name of names) {
        const key = keyOf(name);
        if (!key || had.has(key) || !refs()) continue;
        had.set(key, null);
        if (had.size > MOST) had.delete(had.keys().next().value);
        look(String(name).slice(0, 80), AbortSignal.timeout(WAIT_MS)).then((x) => {
          const size = x?.image && SEE.test(x.image) ? sizeOf(x.image) : null;
          if (!size || !(size[0] > 40 && size[1] > 40)) return;
          had.set(key, { image: x.image, w: size[0], h: size[1], credit: x.credit || by(x) });
          changed(key);
        }).catch(() => {}); // then the drawing stays
      }
    },
  };
}

module.exports = { photosOf, sizeOf };
