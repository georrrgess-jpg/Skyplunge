'use strict';
// Cuts a sentence into the pieces that the network for photos was taught with. The list of pieces is part of the
// download. What is in it was published by OpenAI together with CLIP.
const zlib = require('zlib');

const MERGES = 49152 - 256 - 2, LONGEST = 77;
const CUT = /'s|'t|'re|'ve|'m|'ll|'d|\p{L}+|\p{N}|[^\s\p{L}\p{N}]+/gu;

/** Every byte has a letter that can be seen. */
function letters() {
  const out = new Array(256), order = [];
  const plain = (b) => (b >= 33 && b <= 126) || (b >= 161 && b <= 172) || (b >= 174 && b <= 255);
  for (let b = 0; b < 256; b++) if (plain(b)) (out[b] = String.fromCharCode(b)), order.push(b);
  for (let b = 0, n = 0; b < 256; b++) if (!plain(b)) (out[b] = String.fromCharCode(256 + n++)), order.push(b);
  return { of: out, order };
}

class Words {
  /** @param packed the list as it was published */
  constructor(packed) {
    const lines = zlib.gunzipSync(packed, { maxOutputLength: 16 << 20 }).toString('utf8').split('\n').slice(1, MERGES + 1);
    const { of, order } = letters();
    this.byte = of;
    this.rank = new Map(lines.map((l, i) => [l, i]));
    const all = order.map((b) => of[b]);
    this.id = new Map([...all, ...all.map((c) => `${c}</w>`), ...lines.map((l) => l.replace(' ', ''))].map((w, i) => [w, i]));
    this.start = this.id.size;
    this.end = this.start + 1;
    this.had = new Map();
  }

  piece(word) {
    const had = this.had.get(word);
    if (had) return had;
    let parts = [...Buffer.from(word)].map((b) => this.byte[b]);
    parts[parts.length - 1] += '</w>';
    while (parts.length > 1) {
      let best = Infinity, pair = '';
      for (let i = 0; i + 1 < parts.length; i++) {
        const p = `${parts[i]} ${parts[i + 1]}`, r = this.rank.get(p) ?? Infinity;
        if (r < best) (best = r), (pair = p);
      }
      if (best === Infinity) break;
      const next = [];
      for (let i = 0; i < parts.length; i++) next.push(i + 1 < parts.length && `${parts[i]} ${parts[i + 1]}` === pair ? parts[i] + parts[++i] : parts[i]);
      parts = next;
    }
    const ids = parts.map((p) => this.id.get(p));
    if (this.had.size > 5000) this.had.clear();
    this.had.set(word, ids);
    return ids;
  }

  /** @returns the numbers of a sentence, with those for its beginning and its end */
  ids(sentence) {
    const words = String(sentence).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim().match(CUT) || [];
    return [this.start, ...words.flatMap((w) => this.piece(w)).slice(0, LONGEST - 2), this.end];
  }
}

module.exports = { Words };
