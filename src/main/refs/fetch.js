'use strict';
// Brings the pictures of a board here: the small ones first, a few at a time, each with a limit, and only when the bytes
// are those of a picture. The page gets them from this process and never opens an address of its own.
const { kindOf } = require('../art/sources');
const { WHO } = require('./shelves');

const AT_ONCE = 6, SMALL_MOST = 3 << 20, LARGE_MOST = 14 << 20, SMALL_MS = 9000, LARGE_MS = 20e3;
const HOSTS = /^(?:upload\.wikimedia\.org|api\.openverse\.org)$/;

const fromThem = (url) => { const { protocol, hostname } = new URL(url); return protocol === 'https:' && HOSTS.test(hostname); };

async function bytesOf(r, most) {
  const long = Number(r.headers?.get?.('content-length'));
  if (long > most) throw new Error('too large');
  if (!r.body?.getReader) {
    const all = Buffer.from(await r.arrayBuffer());
    if (all.length > most) throw new Error('too large');
    return all;
  }
  // Not every server says how much is coming.
  const parts = [], reader = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(parts);
    if ((n += value.length) > most) throw await reader.cancel().then(() => new Error('too large'), () => new Error('too large'));
    parts.push(value);
  }
}

class Pictures {
  constructor({ fetch }) {
    this.fetch = fetch;
    this.kept = new Map(); // address -> data address, the newest last
  }

  /** @returns the picture as a data address */
  async get(url, { large = false, signal } = {}) {
    const had = this.kept.get(url);
    if (had) return this.kept.delete(url), this.kept.set(url, had), had;
    if (!fromThem(url)) throw new Error('not one of the collections');
    const stop = AbortSignal.any([AbortSignal.timeout(large ? LARGE_MS : SMALL_MS), ...(signal ? [signal] : [])]);
    const r = await this.fetch(url, { signal: stop, credentials: 'omit', headers: { 'User-Agent': WHO, 'Api-User-Agent': WHO } });
    // A redirect may have led to a stranger, who is not to have a say about what stands on the board.
    if (r.url && !fromThem(r.url)) {
      Promise.resolve(r.body?.cancel?.()).catch(() => {});
      throw new Error('sent on to somebody else');
    }
    if (!r.ok) throw new Error(`answered ${r.status}`);
    const bytes = await bytesOf(r, large ? LARGE_MOST : SMALL_MOST), kind = kindOf(bytes);
    if (!kind) throw new Error('not a picture');
    const image = `data:image/${kind};base64,${bytes.toString('base64')}`;
    this.kept.set(url, image);
    // A board and a half of small ones, and the few that were looked at closely.
    for (let sum = [...this.kept.values()].reduce((n, s) => n + s.length, 0); sum > 60 << 20 && this.kept.size > 1; ) {
      const [[old, was]] = this.kept;
      this.kept.delete(old);
      sum -= was.length;
    }
    return image;
  }

  /** All of a list, the first ones first. @param on(x, image or null) as each arrives */
  async all(list, on, signal) {
    const queue = [...list];
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      for (let x; !signal?.aborted && (x = queue.shift()); ) {
        const image = await this.get(x.small, { signal }).catch(() => null);
        if (!signal?.aborted) on(x, image);
      }
    }));
  }
}

module.exports = { Pictures };
