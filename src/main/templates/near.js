'use strict';
// Whether two texts are nearly the same, told from numbers that are made of their words. The numbers can't be turned back into
// words: they are kept to notice that something is written again and again, and the text itself never is.
const { createHmac, randomBytes } = require('node:crypto');

const SIZE = 48, LEAST = 14, DAYS = 30 * 864e5, MOST = 600, LIKE = 0.4;
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).map((w) => (/\d/.test(w) ? '0' : w));

/** @returns the numbers of a text, or null when it is too short to say anything */
function print(text, salt) {
  const w = words(text);
  if (w.length < LEAST) return null;
  const out = new Array(SIZE).fill(0xffffffff);
  // Two words side by side, so that a changed name spoils two of them and not the text.
  for (const s of new Set(w.slice(0, 1500).map((x, i) => (i ? `${w[i - 1]} ${x}` : x)))) {
    const h = createHmac('sha256', salt).update(s).digest();
    let a = h.readUInt32LE(0), b = h.readUInt32LE(4) | 1;
    for (let k = 0; k < SIZE; k++) { const v = (a ^ (a >>> 15)) >>> 0; if (v < out[k]) out[k] = v; a = Math.imul(a + b, 2654435761) >>> 0; b = (b + 0x9e3779b9) >>> 0; }
  }
  return out;
}
const like = (a, b) => a.reduce((n, x, i) => n + (x === b[i]), 0) / SIZE;

/** What has been written, as numbers with a day. */
class Often {
  constructor(state = {}) {
    this.salt = typeof state.salt === 'string' && state.salt.length >= 32 ? state.salt : randomBytes(24).toString('hex');
    this.all = (Array.isArray(state.all) ? state.all : []).filter((x) => Array.isArray(x?.p) && x.p.length === SIZE && x.at > 0);
  }
  /** @returns how often something like it was written, this time included; 0 when it is too short or was already offered */
  saw(text, now = Date.now()) {
    this.all = this.all.filter((x) => now - x.at < DAYS).slice(-MOST);
    const p = print(text, this.salt);
    if (!p) return 0;
    const same = this.all.filter((x) => like(x.p, p) >= LIKE);
    this.all.push({ p, at: now, ...(same.some((x) => x.off) && { off: true }) });
    return same.some((x) => x.off) ? 0 : same.length + 1;
  }
  /** They have been asked about it: once is enough. */
  done(text) { const p = print(text, this.salt); if (p) for (const x of this.all) if (like(x.p, p) >= LIKE) x.off = true; }
  clear() { this.all = []; this.salt = randomBytes(24).toString('hex'); }
  get state() { return { salt: this.salt, all: this.all }; }
}

module.exports = { Often, print, like, words, LIKE, LEAST };
