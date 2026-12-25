'use strict';
// Reads a picture as it is, looks at it meanwhile, and only where something is in the way reads it a second time, made
// easier (./improve.js). Of the two the better one counts, and what only the other has found is added. Where they
// disagree, or a part has no words, Bob knows what he is not sure of.
const path = require('path');
const { Worker } = require('worker_threads');
const { back } = require('./improve');
const { sense, good, likely } = require('./sense');

const REST_MS = 30e3; // the thread goes when nothing is read
const LOOK_MS = 20e3; // and when it takes this long over one picture, which is then read as it is

/** The other thread. Whatever happens there, the picture is still read as it is. */
class Desk {
  constructor({ file = path.join(__dirname, 'worker.js'), ms = LOOK_MS } = {}) {
    Object.assign(this, { file, ms });
    this.jobs = new Map();
    this.id = 0;
  }

  ask(job, give = []) {
    clearTimeout(this.leave);
    if (!this.worker) {
      const mine = (this.worker = new Worker(this.file));
      const over = () => {
        if (this.worker === mine) this.worker = null;
        for (const [id, j] of this.jobs) if (j.worker === mine) this.jobs.delete(id), j.done(null);
      };
      mine.on('message', ({ id, value, error }) => {
        const j = this.jobs.get(id);
        this.jobs.delete(id);
        if (error) console.error('Looking at a picture:', error);
        j?.done(error ? null : value);
        if (!this.jobs.size && this.worker === mine) (this.leave = setTimeout(() => this.end(), REST_MS)).unref();
      });
      mine.on('error', (e) => (console.error('Looking at pictures:', e.message), over()));
      mine.on('exit', over);
    }
    const { worker } = this, id = ++this.id;
    worker.ref();
    let late;
    return new Promise((done) => {
      this.jobs.set(id, { worker, done });
      worker.postMessage({ id, ...job }, give);
      late = setTimeout(() => (console.error('Looking at a picture: it took too long'), worker.terminate()), this.ms);
    }).finally(() => (clearTimeout(late), this.jobs.size || worker.unref()));
  }

  end() {
    clearTimeout(this.leave);
    this.worker?.terminate();
    this.worker = null;
  }
}
const desk = new Desk();
let line = Promise.resolve(); // one picture at a time is on the desk

/** Why a second look is worth it, or ''. */
function why(seen, read, gone, cut = []) {
  if (!seen || !seen.letters) return '';
  const { high, contrast, tilt } = seen;
  if ((gone > 0.1 && seen.letters * gone > 8) || cut.length) return 'missing';
  if (Math.abs(tilt - (read.angle || 0)) >= 1.5) return 'crooked'; // the reader has not set it straight by itself
  if (contrast < 70) return 'faint';
  if (high <= 7 && seen.w * seen.h < 1.2e6) return 'small';
  return seen.letters > 8 && sense(read.lines).doubt ? 'doubtful' : '';
}

const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const bare = (t) => t.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');

/** Whether two readings do not lie on each other: the words that both have stand in different places. Mixed, they would say things twice. */
function astray(plain, again) {
  const where = new Map();
  for (const w of again.lines.flat()) where.set(bare(w.text), [...(where.get(bare(w.text)) || []), w]);
  const both = plain.lines.flat().filter((w) => bare(w.text).length > 3 && where.has(bare(w.text)));
  return both.length > 3 && both.filter((w) => where.get(bare(w.text)).some((o) => over(w, o))).length < both.length * 0.7;
}

/** One reading out of two of the same picture. */
function together(plain, again, reason) {
  const a = sense(plain.lines), b = sense(again.lines);
  if (astray(plain, again)) return b.score > a.score * 1.2 ? { lines: again.lines, mended: true } : { lines: plain.lines, mended: false };
  const mended = b.score > a.score * (reason === 'crooked' ? 0.96 : reason === 'small' ? 1 : 0.985); // in doubt the one that was made easier
  const [best, other] = mended ? [again, plain] : [plain, again], rest = other.lines.flat();
  const lines = best.lines.map((l) => l.map((w) => {
    const there = rest.filter((o) => over(w, o) > 0.45 * Math.min(w.w * w.h, o.w * o.h));
    if (there.length !== 1 || bare(there[0].text) === bare(w.text)) return there.length === 1 && good(w.text) < 0.8 && good(there[0].text) >= 0.8 ? { ...w, text: there[0].text } : w.cut ? { ...w, unsure: true } : w;
    // They read it differently: the one that is a word, else the better reading, and it is remembered as not sure.
    const [o] = there, whole = (x, y) => x.cut && !y.cut && bare(y.text).length > bare(x.text).length && bare(y.text).endsWith(bare(x.text)), a = whole(w, o) ? -1 : likely(w.text), b = whole(o, w) ? -1 : likely(o.text);
    return { ...w, text: b > a ? o.text : w.text, unsure: a === b };
  }));
  // What only the other one has seen: whole pieces of a line that make sense.
  const all = best.lines.flat();
  for (const l of other.lines) {
    const new_ = l.filter((o) => !all.some((w) => over(w, o) > 0.15 * Math.min(w.w * w.h, o.w * o.h)));
    if (new_.length && new_.filter((o) => good(o.text) >= 0.8 && bare(o.text).length > 1).length >= Math.max(1, new_.length * 0.6) && !sense([new_]).doubt) lines.push(new_);
  }
  return { lines, mended };
}

/**
 * @param bytes a PNG, or the bare points with `raw` { w, h, per }
 * @param ask (PNG) => { w, h, lines }, the reader
 * @param first the reading of the picture as it is, when that is under way  @param rect the part of it that is wanted
 * @param view how the places in `first` lie on it: { x, y } is where it begins, `k` how much smaller it is
 * @param most how large a picture the reader takes  @param calm only when it is likely to say something
 * @returns what it has read, with `unsure` at words that are not certain, and `missed`, the share of the letters that no word lies on
 */
async function read(bytes, ask, { first = ask(bytes), raw = null, rect = null, view = { x: 0, y: 0, k: 1 }, most, calm = false } = {}) {
  const before = line;
  let free;
  line = new Promise((r) => (free = r));
  try {
    first.catch(() => {}); // it is waited for below
    const own = Uint8Array.from(bytes), seen = await before.then(() => desk.ask({ what: 'look', bytes: own, raw, rect }, [own.buffer])), was = await first;
    const { k } = view, angle = was.angle || 0, plain = { ...was, lines: was.lines.map((l) => l.map((b) => ({ ...b, x: (b.x - view.x) * k, y: (b.y - view.y) * k, w: b.w * k, h: b.h * k }))) };
    // What is missing, as a share of all, and which numbers have lost a figure.
    const lacks = async (lines) => {
      const { gone = 0, cut = [] } = (seen && !was.turned && (await desk.ask({ what: 'missed', lines, angle }))) || {};
      for (const [i, j] of cut) lines[i][j].cut = true;
      return { gone, cut };
    };
    const { gone, cut } = await lacks(plain.lines), reason = was.turned ? '' : why(seen, plain, gone, cut);
    if (!reason || (calm && plain.lines.flat().length < 5)) return { ...was, missed: gone || 0 };
    const better = await desk.ask({ what: 'mend', most }), again = better && (await Promise.resolve(ask(Buffer.from(better.png))).catch(() => null));
    if (!again) {
      for (const [i, j] of cut) was.lines[i][j].unsure = true;
      return { ...was, missed: gone, reason };
    }
    const real = async (lines) => (await desk.ask({ what: 'solid', lines, angle })) || lines;
    const fresh = async (lines) => {
      const mine = await real(lines);
      await lacks(mine);
      return mine;
    };
    // Both readings have to lie as the first one does: turned straight by the reader, or crooked as the picture is.
    const turn = better.turn + (((again.angle || 0) - angle) * Math.PI) / 180;
    const both = together({ lines: await real(plain.lines) }, { lines: await fresh(back(again.lines, seen, { ...better, turn })) }, reason);
    return { ...was, reason, mended: both.mended, missed: (await lacks(both.lines)).gone, lines: both.lines.map((l) => l.map(({ cut: lost, ...b }) => ({ ...b, ...(lost ? { unsure: true } : {}), x: b.x / k + view.x, y: b.y / k + view.y, w: b.w / k, h: b.h / k }))) };
  } finally {
    desk.ask({ what: 'done' }).catch(() => {});
    free();
  }
}

module.exports = { Desk, read, wrap: (bytes, w, h) => desk.ask({ what: 'wrap', bytes, raw: { w, h, per: 4 } }), together, why, end: () => desk.end() };
