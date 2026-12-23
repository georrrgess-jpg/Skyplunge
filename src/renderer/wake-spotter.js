// Hears one thing only: his name, called. A very small speech recogniser writes
// down what might be said, piece by piece, and this file weighs one question: how
// much worse is “hey Bob” than whatever it heard best? The ways to call him are in
// wake-calls.js. Nothing is kept and nothing leaves this page.
//
// The recogniser is a keyword model of sherpa-onnx (see assets/LICENSES.md). It
// takes the loudness in 80 bands, 100 times a second, and answers every 40 ms.
import { paths } from './wake-calls.js';

export const RATE = 16000;
const SIZE = 512, WINDOW = 400, HOP = 160, BANDS = 80;
const CHUNK = 45, STEP = 32; // rows that it reads at a time, and how far it then moves on
const FRAME_S = 0.04; // for each of its answers
const HEAR = 320, PIECES = 500; // how wide its picture of a moment is, and how many pieces of words it knows
const NOTHING = 0, UNKNOWN = 2;

const HOPELESS = -16; // so much worse that it need not be followed

export const SURE = -8; // how much less likely than the best guess it may be, as a natural logarithm
const PAUSE = 9600; // silence put behind a piece, so that its end is read too
const APART = 5; // two that begin with fewer answers between them are one
const STAY = 2; // how many answers ago that began, see `before`
// What goes on after “Bob” and makes him somebody or something else: b y s 's c ch ck ca co ce ci ber ed ing ies. Not all that
// can go on with a word: “Hey Bob, are you there?” would often count as one word then.
const INSIDE = new Set([34, 17, 3, 13, 23, 59, 122, 287, 176, 66, 149, 375, 18, 12, 191, 289]);
const LONGEST = 34; // answers, some 1.4 s: whoever calls him does not take longer. In talk something like “okay” and much later something like “Bob” is easily found

// ------------------------------------------------------------------ sound ---
const window_ = Float64Array.from({ length: WINDOW }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1))) ** 0.85);
const cos = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const sin = Float64Array.from({ length: SIZE / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / SIZE));
const flip = Uint16Array.from({ length: SIZE }, (_, i) => parseInt(i.toString(2).padStart(9, '0').split('').reverse().join(''), 2));

/** Which frequencies belong to which band: [first, weights] */
const bands = (() => {
  const mel = (f) => 1127 * Math.log(1 + f / 700), low = mel(20), wide = (mel(7600) - low) / (BANDS + 1);
  return Array.from({ length: BANDS }, (_, b) => {
    const from = low + b * wide, weights = [];
    let first = 0;
    for (let k = 0; k < SIZE / 2; k++) {
      const m = mel((k * RATE) / SIZE), w = Math.min((m - from) / wide, (from + 2 * wide - m) / wide);
      if (w <= 0) continue;
      if (!weights.length) first = k;
      weights.push(w);
    }
    return [first, weights];
  });
})();

const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
/** One row for the model: how loud each band is in the 25 ms from `at` on. */
export function loudness(samples, at, out, to) {
  let mean = 0;
  for (let i = 0; i < WINDOW; i++) mean += samples[at + i];
  mean /= WINDOW;
  re.fill(0);
  im.fill(0);
  let before = samples[at] - mean;
  for (let i = 0; i < WINDOW; i++) {
    const v = samples[at + i] - mean;
    re[flip[i]] = (v - 0.97 * before) * window_[i];
    before = v;
  }
  for (let half = 1; half < SIZE; half *= 2) {
    const turn = SIZE / 2 / half;
    for (let from = 0; from < SIZE; from += 2 * half) {
      for (let i = 0; i < half; i++) {
        const a = from + i, b = a + half, c = cos[i * turn], s = sin[i * turn];
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
    }
  }
  for (let b = 0; b < BANDS; b++) {
    const [first, weights] = bands[b];
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i] * (re[first + i] ** 2 + im[first + i] ** 2);
    out[to + b] = Math.log(Math.max(sum, 1.1920929e-7));
  }
}

/** 24 kHz, as the microphone is opened, down to 16 kHz. What the lower rate has no room for is taken out first. */
export class Downsampler {
  constructor() {
    const reach = 24, cut = 7400 / 48000; // on the grid of 48 kHz, where the two rates meet
    this.taps = Float32Array.from({ length: 2 * reach + 1 }, (_, i) => {
      const n = i - reach, ideal = n ? Math.sin(2 * Math.PI * cut * n) / (Math.PI * n) : 2 * cut;
      return 2 * ideal * (0.54 + 0.46 * Math.cos((Math.PI * n) / reach));
    });
    this.tail = new Float32Array(reach + 1);
  }

  /** @param block 768 samples, or any other multiple of 3 */
  run(block) {
    const { taps, tail } = this, x = new Float32Array(tail.length + block.length), out = new Float32Array((block.length * 2) / 3);
    x.set(tail);
    x.set(block, tail.length);
    for (let i = 0; i < out.length; i++) {
      const top = i * 3 + 2 * (tail.length - 1); // where the newest sample that counts stands, at 48 kHz
      let sum = 0;
      for (let k = top % 2; k < taps.length; k += 2) sum += taps[k] * x[(top - k) >> 1];
      out[i] = sum;
    }
    this.tail = x.slice(-tail.length);
    return out;
  }
}

// ----------------------------------------------------------------- weighing ---
/** Scores of one moment to logarithms of likelihoods, where it is the row's turn. */
function level(scores, row) {
  const at = row * PIECES;
  let top = -Infinity, best = 0, sum = 0;
  for (let i = 0; i < PIECES; i++) if (scores[at + i] > top) [top, best] = [scores[at + i], i];
  for (let i = 0; i < PIECES; i++) sum += Math.exp(scores[at + i] - top);
  const off = top + Math.log(sum);
  return { best, of: (piece) => scores[at + piece] - off, inside: () => {
    let more = 0;
    for (const i of INSIDE) more += Math.exp(scores[at + i] - off);
    return Math.log(more);
  } };
}

/** Follows the ways to call him through what is heard, next to the best guess at everything that is said. */
export class Weigher {
  constructor(tree = paths(), sure = SURE) {
    this.tree = tree;
    this.sure = sure;
    this.hopeless = HOPELESS;
    this.said = [0, 0]; // the last two pieces of the best guess
    this.odds = tree.map(() => -Infinity); // of having got that far, against the best guess
    this.from = tree.map(() => 0);
    this.ends = tree.flatMap((n, i) => (n.call ? [i] : []));
    this.best = -Infinity; // how near it ever came, and stayed there
    this.onward = -Infinity; // the same for “Hey Bobby”, “Hey Bob's” and whatever else goes on
    this.before = [-Infinity, -Infinity];
    this.at = -1;
    this.since = -Infinity; // when the one began that `best` is about
  }

  /** The pairs of pieces that it needs to know the next moment for. The best guess comes first. */
  asks() {
    const pairs = [this.said], row = new Map();
    this.live = [];
    this.tree.forEach(({ after }, i) => {
      if (i && (this.odds[i] < this.hopeless || this.at - this.from[i] >= LONGEST)) return;
      const key = after[0] * PIECES + after[1];
      if (!row.has(key)) row.set(key, pairs.push(after) - 1);
      this.live.push([i, row.get(key)]);
    });
    return pairs;
  }

  /** @returns { call, first: how near, from, to: in seconds } each time that it comes nearer to a call, and is near enough */
  hear(scores) {
    this.at++;
    const free = level(scores, 0), gone = free.of(free.best), rows = [];
    if (free.best !== NOTHING && free.best !== UNKNOWN) this.said = [this.said[1], free.best];
    const odds = this.tree.map(() => -Infinity), from = [...this.from];
    let onward = -Infinity;
    for (const [i, row] of this.live) {
      const here = (rows[row] ||= level(scores, row)), now = i ? this.odds[i] : 0, { next, call } = this.tree[i];
      const take = (to, p, start) => p > odds[to] && ([odds[to], from[to]] = [p, start]);
      if (i) take(i, now + here.of(NOTHING) - gone, this.from[i]);
      for (const [to, piece, cost] of next) take(to, now + here.of(piece) + cost - gone, i ? this.from[i] : this.at);
      if (call) onward = Math.max(onward, now + here.inside() - gone);
    }
    [this.odds, this.from] = [odds, from];
    const end = this.ends.reduce((a, b) => (odds[b] > odds[a] ? b : a)), stays = Math.min(...this.before, odds[end]);
    this.now = { score: odds[end], more: onward, end };
    this.before = [this.before[1], odds[end]]; // for STAY answers it must stay so. “Hey body” starts out the same
    this.onward = Math.max(this.onward, onward);
    if (stays > this.sure && Math.abs(from[end] - this.since) > APART) {
      this.best = -Infinity; // another one
      this.since = from[end];
    }
    if (stays <= this.best) return null;
    this.best = stays;
    return stays > this.sure ? { call: this.tree[end].call, first: stays, from: from[end] * FRAME_S, to: (this.at - STAY) * FRAME_S } : null;
  }
}

// ------------------------------------------------------------------ hearing ---
export class Spotter {
  /** @param ort onnxruntime-web  @param read (file name) => what the runtime makes a model from */
  static async load(ort, read, tree = paths()) {
    const s = new Spotter(), make = async (name) => ort.InferenceSession.create(await read(name), { executionProviders: ['wasm'], intraOpNumThreads: 1 });
    Object.assign(s, { ort, tree });
    [s.ears, s.pair, s.join] = [await make('hey-ears.onnx'), await make('hey-pair.onnx'), await make('hey-join.onnx')];
    s.pairs = new Map();
    for (const { after } of tree) await s.picture(after);
    s.reset();
    return s;
  }

  /** @param calls what he may be called by, see wake-calls.js */
  async follow(calls) {
    this.tree = paths(calls);
    for (const { after } of this.tree) await this.picture(after);
  }

  /** Forgets everything, for a new stretch of speech. */
  reset() {
    this.sound = new Float32Array(0);
    this.rows = new Float32Array(0);
    this.weigher = new Weigher(this.tree, this.sure);
    this.state = null;
  }

  fresh() {
    const { Tensor } = this.ort, state = {};
    for (const m of this.ears.inputMetadata.slice(1)) {
      const shape = m.shape.map((v) => (typeof v === 'number' ? v : 1)), n = shape.reduce((a, b) => a * b, 1);
      state[m.name] = m.type === 'int64' ? new Tensor('int64', new BigInt64Array(n), shape) : new Tensor('float32', new Float32Array(n), shape);
    }
    return state;
  }

  /** What it makes of the last two pieces. There are few of them, so each is worked out once. */
  async picture(two) {
    const key = two.join();
    if (!this.pairs.has(key)) {
      const out = await this.pair.run({ y: new this.ort.Tensor('int64', BigInt64Array.from(two, BigInt), [1, 2]) });
      if (this.pairs.size > 400) this.pairs.clear();
      this.pairs.set(key, out.decoder_out.data.slice());
    }
    return this.pairs.get(key);
  }

  /** @returns what Weigher.hear does, as soon as he has been called */
  async push(samples) {
    const all = new Float32Array(this.sound.length + samples.length);
    all.set(this.sound);
    all.set(samples, this.sound.length);
    const more = Math.max(0, Math.floor((all.length - WINDOW) / HOP) + 1), rows = new Float32Array(this.rows.length + more * BANDS);
    rows.set(this.rows);
    for (let i = 0; i < more; i++) loudness(all, i * HOP, rows, this.rows.length + i * BANDS);
    this.sound = all.slice(more * HOP);
    this.rows = rows;
    let found = null;
    while (this.rows.length >= CHUNK * BANDS) {
      const x = this.rows.slice(0, CHUNK * BANDS);
      this.rows = this.rows.slice(STEP * BANDS);
      found = (await this.listen(x)) || found;
    }
    return found;
  }

  /**
   * Hears a short piece again on its own, a little shifted, without losing the thread.
   * @returns { best, onward } how near it comes to his name then: what really was his name still does
   */
  async again(samples, gap) {
    const { sound, rows, weigher, state } = this, padded = new Float32Array(gap + samples.length + PAUSE);
    padded.set(samples, gap);
    this.reset();
    this.weigher.sure = Infinity;
    await this.push(padded);
    const { best, onward } = this.weigher;
    Object.assign(this, { sound, rows, weigher, state });
    return { best, onward };
  }

  async listen(x) {
    const { Tensor } = this.ort, names = this.ears.inputNames, given = this.ears.outputNames;
    this.state ||= this.fresh();
    const out = await this.ears.run({ x: new Tensor('float32', x, [1, CHUNK, BANDS]), ...this.state });
    names.slice(1).forEach((name, i) => (this.state[name] = out[given[i + 1]]));
    const heard = out[given[0]].data, moments = heard.length / HEAR;
    let found = null;
    for (let t = 0; t < moments; t++) {
      const asks = this.weigher.asks(), n = asks.length, a = new Float32Array(n * HEAR), b = new Float32Array(n * HEAR);
      for (let i = 0; i < n; i++) {
        a.set(heard.subarray(t * HEAR, (t + 1) * HEAR), i * HEAR);
        b.set(await this.picture(asks[i]), i * HEAR);
      }
      const { logit } = await this.join.run({ encoder_out: new Tensor('float32', a, [n, HEAR]), decoder_out: new Tensor('float32', b, [n, HEAR]) });
      found = this.weigher.hear(logit.data) || found;
    }
    return found;
  }
}
