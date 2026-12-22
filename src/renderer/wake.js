// While Bob rests: waits for his name. Most of the time nobody speaks, and then
// next to nothing runs. The speech detector says when somebody does, and only
// then the spotter listens closer. The last seconds are held in memory, so that
// “Hey Bob, open Chrome” works in one breath, and are gone unless he was called.
import { Downsampler } from './wake-spotter.js';

const BLOCK_S = 0.032;
const HELD = 94; // blocks, some 3 s
const RUN_UP = 16; // blocks from before speech was noticed, about half a second: “hey” starts softly
const HUSH = 0.0006; // an even quieter room is not worth a look
const STARTS = 0.4, GOES_ON = 0.25;
const OVER = 25; // quiet blocks after which nobody is speaking any more. “Hey... Bob” has a gap in it
const LEAD_S = 0.3; // sound from before his name that goes along, so that it is written down right
const LAG_S = 0.12; // the spotter's own clock is this much behind the sound

export class NameListener {
  /** @param detector { score(block), reset() }  @param spotter { push(samples), reset() } */
  constructor(detector, spotter) {
    Object.assign(this, { detector, spotter });
    this.reset();
  }

  reset({ midSentence = false } = {}) {
    this.held = [];
    this.quiet = OVER;
    this.fed = 0;
    this.close = false; // is the spotter listening?
    this.rate = new Downsampler();
    if (!midSentence) this.detector.reset();
  }

  /**
   * @param block 32 ms at 24 kHz
   * @returns null, or once he was called { blocks, after, quiet, score }: the sound from just before his
   *   name until now, how many blocks after the name have a voice in them, and for how many it has been quiet
   */
  async hear(block) {
    let sum = 0;
    for (const v of block) sum += v * v;
    const samples = this.rate.run(block), silent = !this.close && Math.sqrt(sum / block.length) < HUSH;
    const p = silent ? 0 : await this.detector.score(block);
    this.held.push({ block, samples, voice: p > GOES_ON });
    if (this.held.length > HELD) this.held.shift();
    this.quiet = p > GOES_ON ? 0 : this.quiet + 1;
    let feed = [];
    if (!this.close && p > STARTS) {
      this.close = true;
      this.spotter.reset();
      this.fed = 0;
      feed = this.held.slice(-RUN_UP - 1);
    } else if (this.close) feed = [this.held.at(-1)];
    for (const { samples: s } of feed) {
      this.fed++;
      const found = await this.spotter.push(s);
      if (found) return this.called(found);
    }
    if (this.quiet >= OVER) this.close = false;
    return null;
  }

  called({ score, from, to }) {
    const ago = (s) => this.fed - Math.floor((s + LAG_S) / BLOCK_S), start = Math.min(this.held.length, ago(from - LEAD_S)), end = Math.max(0, Math.min(start, ago(to)));
    const kept = this.held.slice(-start), after = end ? this.held.slice(-end) : [];
    const { quiet } = this;
    this.reset({ midSentence: true });
    return { score, quiet, blocks: kept.map((h) => h.block), after: after.filter((h) => h.voice).length };
  }
}
