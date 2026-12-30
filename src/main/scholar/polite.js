'use strict';
// Asking the open catalogues of science, politely: one line per site with the pause that site asks for, “later” is taken at
// its word, and no answer is waited for or read for ever. Only the address goes out, which holds the search words or a number.
const AGENT = 'desktop-research-lookup/1.0'; // says what it is and nothing of the user
const GAP = { 'api.crossref.org': 1000, 'api.openalex.org': 150, 'export.arxiv.org': 3000, 'eutils.ncbi.nlm.nih.gov': 350, 'api.semanticscholar.org': 1100, 'openlibrary.org': 700, 'doi.org': 700 };
const LIMIT_MS = 15e3, MOST = 8e6, PATIENCE_MS = 6e3;

const fail = (why, more) => Object.assign(new Error(why), more);

class Polite {
  /** @param fetch as in the browser  @param now, sleep, gaps for tests */
  constructor({ fetch, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), gaps = GAP, limit = LIMIT_MS, most = MOST } = {}) {
    Object.assign(this, { fetch, now, sleep, gaps, limit, most });
    this.lines = new Map(); // host -> { last: the end of the line, next: when it may be asked again, rest: closed until }
  }

  /** @returns { status, text } for 200 and 404; everything else is an error with kind: 'offline', 'busy', 'refused', 'slow', 'big' or 'stopped' */
  get(url, { signal, accept = 'application/json' } = {}) {
    const host = new URL(url).host, line = this.lines.get(host) || { last: Promise.resolve(), next: 0, rest: 0 };
    this.lines.set(host, line);
    const turn = line.last.then(async () => {
      const stopped = () => { if (signal?.aborted) throw fail('stopped', { kind: 'stopped' }); };
      stopped();
      for (let round = 0; ; round++) {
        if (line.rest - this.now() > PATIENCE_MS) throw fail(`${host} wants to be left alone for a while`, { kind: 'busy' });
        const wait = Math.max(line.next, line.rest) - this.now();
        if (wait > 0) await this.sleep(wait);
        stopped();
        line.next = this.now() + (this.gaps[host] ?? 1000);
        const r = await this.once(url, { signal, accept });
        if (r.status !== 429 && r.status !== 503) {
          if (r.status === 200 || r.status === 404 || r.status === 400) return r;
          throw fail(`${host} answered ${r.status}`, { kind: 'refused', status: r.status });
        }
        line.rest = this.now() + (r.later ?? 3000 * (round + 1));
        if (round) throw fail(`${host} is busy`, { kind: 'busy' });
      }
    });
    line.last = turn.catch(() => {});
    return turn;
  }

  async once(url, { signal, accept }) {
    const stop = new AbortController(), off = () => stop.abort();
    signal?.addEventListener('abort', off, { once: true });
    let late = false;
    const timer = setTimeout(() => { late = true; stop.abort(); }, this.limit);
    try {
      const r = await this.fetch(url, { headers: { Accept: accept, 'User-Agent': AGENT }, credentials: 'omit', signal: stop.signal });
      const said = r.headers?.get?.('retry-after'), later = !said ? undefined : /^\d+$/.test(said.trim()) ? Number(said) * 1000 : Math.max(0, Date.parse(said) - this.now()) || undefined;
      if (Number(r.headers?.get?.('content-length')) > this.most) throw fail('that answer is too big', { kind: 'big' });
      return { status: r.status, later, text: r.status === 200 ? await this.body(r, stop) : '' };
    } catch (e) {
      if (e.kind) throw e;
      if (signal?.aborted) throw fail('stopped', { kind: 'stopped' });
      throw late ? fail('no answer in time', { kind: 'slow' }) : fail('no connection', { kind: 'offline' });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', off);
    }
  }

  async body(r, stop) {
    if (!r.body?.getReader) { const t = await r.text(); if (t.length > this.most) throw fail('that answer is too big', { kind: 'big' }); return t; }
    const reader = r.body.getReader(), parts = [];
    for (let size = 0; ;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts).toString('utf8');
      if ((size += value.length) > this.most) { stop.abort(); throw fail('that answer is too big', { kind: 'big' }); }
      parts.push(Buffer.from(value));
    }
  }
}
module.exports = { Polite, AGENT, GAP };
