// While Bob rests: waits for his name. Most of the time nobody speaks, and then
// next to nothing runs. When the room gets louder the speech detector says
// whether that is somebody speaking, and only then the spotter listens closer.
// What it takes for a call it hears again, cut differently and as loud as from close by: chance
// likenesses fall apart then, and “Hey Bobby” shows how it goes on. The last
// seconds are held in memory, so that “Hey Bob, open Chrome” works in one breath,
// and are gone unless he was called.
import { Downsampler } from './wake-spotter.js';
import { EASE, GOES_FURTHER } from './wake-ease.js';

const BLOCK_S = 0.032;
const HELD = 94; // blocks, some 3 s
const RUN_UP = 16; // blocks from before speech was noticed, about half a second: “hey” starts softly
const HUSH = 0.0004; // an even quieter room is not worth a look
const LOUDER = 1.35; // than the room has been lately, be it a fan or the street
const FORGETS = 1.004; // for each block: a room that stays louder is the new normal within a minute
const LOOKS = 24; // blocks for which the detector stays on after that
const WARM_UP = 4; // blocks from before that it hears first, to find its feet
const STALE = 125; // blocks of music or noise without a voice, 4 s: after that it would miss one, so it starts afresh
const STARTS = 0.4, GOES_ON = 0.25;
const OVER = 25; // quiet blocks after which nobody is speaking any more. “Hey... Bob” has a gap in it
const LEAD_S = 0.3; // sound from before his name that goes along, so that it is written down right
const AGAIN = [[0.35, 1600], [0.6, 800], [0.35, 1600, 0.5], [0.6, 800, 0.5]]; // sound from before his name, silence before that in samples, and how loud it is made
const HUSHED = 14; // blocks before “Bob, …” in which nobody speaks
const LAG_S = 0.12; // the spotter's own clock is this much behind the sound

export class NameListener {
  /** @param detector { score(block), reset() }  @param spotter { push(samples), again(samples, gap), reset(), sure } */
  constructor(detector, spotter) {
    Object.assign(this, { detector, spotter });
    this.set();
    this.reset();
  }

  /** @param ease how easily he wakes, see EASE */
  set({ ease = 'balanced' } = {}) {
    const { sure, still } = EASE[ease] || EASE.balanced;
    this.still = still;
    this.spotter.sure = sure;
  }

  reset({ midSentence = false } = {}) {
    this.held = [];
    this.quiet = OVER;
    this.room = Infinity; // how loud it is when nothing happens
    this.looks = 0;
    this.last = 0;
    this.fed = 0;
    this.close = false; // is the spotter listening?
    this.rate = new Downsampler();
    if (!midSentence) this.detector.reset();
  }

  /**
   * @param block 32 ms at 24 kHz
   * @returns null, or once he was called { call, blocks, after, quiet, first, score }: what he was called by, the sound from
   *   just before his name until now, how many blocks after the name have a voice in them, and for how many it has been quiet
   */
  async hear(block) {
    const held = this.held; // reset() replaces the buffer, even on the same microphone
    const woken = this.stir(block) || (this.looks > 0 && this.quiet > 0 && this.quiet % STALE === 0);
    const samples = this.rate.run(block), p = this.close || this.looks ? await this.voice(block, woken) : 0;
    if (held !== this.held) return null;
    this.held.push({ block, samples, voice: p > GOES_ON });
    if (this.held.length > HELD) this.held.shift();
    this.quiet = p > GOES_ON ? 0 : this.quiet + 1;
    let feed = [];
    if (this.close) feed = this.held.slice(-1);
    else if (p > STARTS) {
      this.close = true;
      this.spotter.reset();
      this.fed = 0;
      feed = this.held.slice(-RUN_UP - 1);
    }
    this.fed += feed.length;
    for (const h of feed) {
      const found = await this.spotter.push(h.samples);
      if (held !== this.held) return null;
      const score = found && (await this.certain(found));
      if (held !== this.held) return null;
      if (score) return this.called({ ...found, ...score });
    }
    if (this.quiet >= OVER) this.close = false;
    return null;
  }

  /** Is it louder than usual? Then the detector has to look for a while. @returns true when it did not before */
  stir(block) {
    let sum = 0;
    // The differences: a hum has little of them, a voice a lot.
    for (const v of block) {
      sum += (v - 0.95 * this.last) ** 2;
      this.last = v;
    }
    const loud = Math.max(HUSH / 4, Math.sqrt(sum / block.length)), was = this.looks;
    if (loud > HUSH && loud > this.room * LOUDER) this.looks = LOOKS;
    else if (was) this.looks--;
    this.room = Math.min(loud, this.room * FORGETS);
    return !was && this.looks > 0 && !this.close;
  }

  async voice(block, woken) {
    if (woken) {
      this.detector.reset();
      const held = this.held;
      for (const h of held.slice(-WARM_UP)) {
        await this.detector.score(h.block);
        if (held !== this.held) return 0;
      }
    }
    return this.detector.score(block);
  }

  /** How many blocks ago that was, by the spotter's clock. */
  ago(s) {
    return Math.min(this.held.length, this.fed - Math.floor((s + LAG_S) / BLOCK_S));
  }

  /** @returns how near it came the first time and on average when heard again, or null when it was no call */
  async certain(found) {
    if (found.call === 'bob' && this.amid(found)) return null;
    const { near, further } = await this.again(found);
    return near > this.still && further < GOES_FURTHER ? { first: found.first, score: near } : null;
  }

  /** Did they speak just before it? Then “Bob” is a word like any other. */
  amid({ from }) {
    const start = this.held.length - this.ago(from);
    return this.held.slice(Math.max(0, start - HUSHED), Math.max(0, start - 1)).filter((h) => h.voice).length > 1;
  }

  /** Hears it a few times more. @returns how near it comes to his name, and to a word that goes on after it */
  async again({ from }) {
    const held = this.held;
    let near = 0, further = 0;
    for (const [lead, gap, loud] of AGAIN) {
      const part = held.slice(-this.ago(from - lead)), samples = new Float32Array(part.reduce((n, h) => n + h.samples.length, 0));
      let at = 0;
      for (const h of part) {
        samples.set(h.samples, at);
        at += h.samples.length;
      }
      if (loud) {
        const most = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
        for (let i = 0; i < samples.length; i++) samples[i] *= loud / most;
      }
      const { best, onward } = await this.spotter.again(samples, gap);
      if (held !== this.held) break;
      near += best / AGAIN.length;
      further += (onward - best) / AGAIN.length;
    }
    return { near, further };
  }

  called({ call, first, score, from, to }) {
    const start = this.ago(from - LEAD_S), end = Math.max(0, Math.min(start, this.ago(to)));
    const kept = this.held.slice(-start), after = end ? this.held.slice(-end) : [];
    const { quiet } = this;
    this.reset({ midSentence: true });
    return { call, first, score, quiet, blocks: kept.map((h) => h.block), after: after.filter((h) => h.voice).length };
  }
}
