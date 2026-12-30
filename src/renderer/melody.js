// How a voice sounds where it stops: does it fall, does it fade, is the last sound drawn out? Whoever is done lets
// it sink; whoever only looks for the next word holds it. A few numbers from the blocks that are there anyway,
// worked out in this page. No sound and no words are kept.

const RATE = 6000, STEP = 4; // every fourth sample will do for the pitch
const LOW = 70, HIGH = 420; // Hz
const WINDOW = 384; // samples of those, 64 ms: two blocks
const CLIP = 0.3;
const CLEAR = 0.45; // how much it has to repeat itself to be a tone
const LEVEL = 1.6; // semitones within which a voice is held
const KEPT = 160; // blocks, ~5 s
const BLOCK_MS = 32;

export class Melody {
  constructor() {
    this.near = new Float32Array(WINDOW);
    this.cut = new Float32Array(WINDOW);
    this.like = new Float32Array(Math.ceil(RATE / LOW) + 1);
    this.fresh();
  }

  fresh() {
    this.line = []; // { tone: in semitones or null, loud: in dB }
    this.near.fill(0);
    this.was = null; // the tone a moment ago
    this.still = 0;
  }

  hear(block) {
    const n = Math.floor(block.length / STEP);
    this.near.copyWithin(0, n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = 0; k < STEP; k++) v += block[i * STEP + k];
      this.near[WINDOW - n + i] = v / STEP;
    }
    for (const v of block) sum += v * v;
    const loud = 10 * Math.log10(sum / block.length + 1e-10);
    const tone = loud > -62 ? this.tone() : null;
    this.still = tone === null ? this.still + 1 : 0;
    this.was = tone ?? (this.still > 5 ? null : this.was);
    this.line.push({ tone, loud });
    if (this.line.length > KEPT) this.line.shift();
  }

  /** The pitch of the last 64 ms, or null when it is none. */
  tone() {
    const x = this.cut, from = Math.floor(RATE / HIGH), to = Math.ceil(RATE / LOW), half = WINDOW - to;
    let top = 0;
    for (const v of this.near) top = Math.max(top, Math.abs(v));
    if (top < 0.002) return null;
    // Only what sticks out: the rest is how the mouth is shaped, not how high the voice is.
    for (let i = 0; i < WINDOW; i++) x[i] = this.near[i] > top * CLIP ? this.near[i] - top * CLIP : this.near[i] < -top * CLIP ? this.near[i] + top * CLIP : 0;
    const c = this.like;
    let own = 0, best = 0;
    for (let i = 0; i < half; i++) own += x[i] ** 2;
    for (let lag = from; lag <= to; lag++) {
      let dot = 0, other = 0;
      for (let i = 0; i < half; i++) (dot += x[i] * x[i + lag]), (other += x[i + lag] ** 2);
      c[lag] = dot / Math.sqrt(own * other + 1e-12);
    }
    for (let lag = from + 1; lag < to; lag++) if (c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1] && c[lag] > best) best = c[lag];
    if (best < CLEAR) return null;
    let found = [];
    for (let lag = from + 1; lag < to; lag++) if (c[lag] > best * 0.85 && c[lag] >= c[lag - 1] && c[lag] >= c[lag + 1]) found.push([12 * Math.log2(RATE / lag / 100), c[lag]]);
    // Of those that are nearly as good, the one that goes on from where the voice just was. By itself, the highest that is good enough.
    const { was } = this;
    if (was !== null) return found.reduce((a, b) => (Math.abs(b[0] - was) < Math.abs(a[0] - was) ? b : a))[0];
    return found.find((f) => f[1] > best * 0.94)[0];
  }

  /**
   * How it ended.
   * @returns null when there was too little of a voice, or
   *   { sinks: semitones by which the end lies under how they usually talk, bends: by how many it moved over the end, fades: dB that the end is softer, held: ms of the last sound,
   *     loud: dB of what was voiced, tone: how high the voice usually lies, in semitones }
   */
  end() {
    const top = Math.max(...this.line.map((b) => b.loud)), on = (b) => b.loud > top - 26;
    let last = this.line.length - 1;
    while (last >= 0 && !on(this.line[last])) last--;
    const said = this.line.slice(0, last + 1), sung = said.filter((b) => b.tone !== null && on(b));
    if (sung.length < 6) return null;
    const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1], mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
    const usual = middle(sung.map((b) => b.tone));
    // An octave off is a mistake of the measuring, not of the voice.
    const near = said.slice(-14).filter((b) => b.tone !== null && on(b) && Math.abs(b.tone - usual) < 11).map((b) => b.tone);
    if (near.length < 3) return null;
    const cut = Math.max(1, Math.ceil(near.length / 3));
    // “The…”, “um…”: one sound, drawn out at the same height.
    let held = 0;
    for (let i = said.length - 1, low = Infinity, high = -Infinity; i >= 0; i--) {
      const { tone, loud } = said[i];
      if (tone === null ? held || i < said.length - 3 : Math.max(high, tone) - Math.min(low, tone) > LEVEL) break;
      if (tone === null) continue;
      if (held && loud < said[i + 1].loud - 9) break;
      [low, high, held] = [Math.min(low, tone), Math.max(high, tone), held + 1];
    }
    const voice = said.filter(on).map((b) => b.loud);
    return {
      sinks: usual - mean(near.slice(-cut)),
      bends: mean(near.slice(-cut)) - mean(near.slice(0, cut)),
      fades: mean(voice) - mean(voice.slice(-4)),
      held: held * BLOCK_MS,
      loud: mean(voice),
      tone: usual,
    };
  }
}
