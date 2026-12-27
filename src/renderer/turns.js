// When somebody begins to talk to Bob, and when they are done. The speech
// detector says for every 32 ms how sure it is that it hears a voice; this says
// what to make of it. No two people pause alike, so it goes by how they talk.

export const BLOCK_S = 0.032;
const PREROLL = 12; // blocks kept from before speech was detected (~380 ms)
const START_AT = 0.55, KEEP_AT = 0.35, STARTS = 3;
const AFTER_NAME = 28; // “Hey Bob” and a breath, ~900 ms: what they want is still to come
export const MIN_BLOCKS = 5; // with a voice in them, or it was a cough
const MAX_BLOCKS = 940; // 30 s
// While Bob talks through the speakers, only a clear, sustained voice counts.
const BARGE_AT = 0.85, BARGE_HITS = 7, DOUBT = 0.5;
const HINT_HITS = 3; // the first ~100 ms of what may be a voice: enough for him to speak more softly, not to stop
const FIRM = 16; // that many blocks with a voice in them (~510 ms) are no cough and no “uh-huh”

// Quiet that ends a turn, ~260 ms. That only means that what was said can be written down: whether they are done is
// decided with the words, see main/over.js. A last bit of a word or two is hard to make out by itself, so it gets longer.
const SOON = 8, LATER = 12, BIT = 10; // the last: blocks with a voice in them
const PAUSE = 5; // blocks of quiet that are a stop inside a sentence, and not one between two words
const GOES_ON = 80; // whoever says something that soon after may only say "to"
// A television goes on when they are done, but it is not as loud as they were.
const FAINT = 0.17, FAINT_FOR = 9; // of how loud they talk, and how many blocks longer that takes to end a turn
const SMOOTH = 0.35, SINKS = 0.992;
const LINE = 6; // blocks of quiet after which it is shown how much is left, for those he waits longer for

export class Turns {
  /**
   * @param out what is to happen: start(), audio(block, voice), end(valid, quiet) with for how many ms it has been quiet
   *   by then; if they are there, firm() once they talk for longer than one does by the way, stirs() when somebody may
   *   be about to begin, hint(on) when they may have begun while Bob talks, and false when that was nothing, and
   *   pause(ms) with the quiet that is left before the turn ends, for those he waits longer for; 0 when they go on
   */
  constructor(out) {
    this.out = out;
    this.on = false;
    this.hinted = false;
    this.since = Infinity; // blocks since the last turn ended
    this.floor = 0; // see wait()
    this.fresh();
  }

  fresh() {
    Object.assign(this, { hits: 0, quiet: 0, blocks: 0, voiced: 0, called: false, after: 0, pre: [], paused: 0, bit: 0, loud: 0, now: 0, faint: 0 });
  }

  /** A turn that began with his name, of which some has been heard already. */
  join(call) {
    this.least = MIN_BLOCKS;
    Object.assign(this, { on: true, called: true, after: call.after, quiet: call.quiet, blocks: call.blocks.length, voiced: MIN_BLOCKS });
    this.out.start();
    call.blocks.forEach((b) => this.out.audio(b));
  }

  /** Somebody who needs longer gets it: no pause shorter than this ends a turn, and nobody is cut off after half a minute. @param ms */
  wait(ms) {
    this.floor = Math.round((ms || 0) / 1000 / BLOCK_S);
  }

  /** How many blocks of quiet mean that they are done. */
  patience() {
    return Math.max(this.floor, this.usual());
  }
  usual() {
    if (this.called && this.after < MIN_BLOCKS) return AFTER_NAME;
    return this.paused >= PAUSE && this.bit < BIT ? LATER : SOON;
  }

  /** @param p how likely there is a voice in it  @param over does Bob talk? */
  hear(block, p, over = false, loud = volume(block)) {
    if (!this.on) {
      this.since++;
      this.pre.push(block);
      if (this.pre.length > PREROLL) this.pre.shift();
      if (p > (over ? BARGE_AT : START_AT)) this.hits++;
      else if (!over || p < DOUBT) this.hits = 0; // from across the room a voice has weak moments
      if (this.hits === 1 && !over) this.out.stirs?.();
      this.hint(over && (this.hits >= HINT_HITS || (this.hinted && this.hits > 0)));
      if (this.hits < (over ? BARGE_HITS : STARTS)) return;
      this.hinted = false; // from here on it is no guess
      this.on = true;
      this.least = this.since < GOES_ON && !over ? MIN_BLOCKS - 1 : MIN_BLOCKS;
      this.voiced = this.hits;
      this.out.start();
      this.pre.forEach((b) => this.out.audio(b));
      this.pre = [];
      return;
    }
    this.out.audio(block, p > KEEP_AT);
    this.blocks++;
    this.now += (loud - this.now) * SMOOTH;
    if (p > KEEP_AT) {
      if (this.after || !this.called) this.paused = Math.max(this.paused, this.quiet); // the breath after his name says nothing
      if (this.floor && this.quiet) this.out.pause?.(0);
      if (this.quiet >= PAUSE) this.bit = 0;
      this.bit++;
      this.quiet = 0;
      if (++this.voiced === FIRM) this.out.firm?.();
      this.after++;
      this.loud = Math.max(this.now, this.loud * SINKS);
    } else if (++this.quiet === LINE && this.floor > LINE) this.out.pause?.((this.patience() - LINE) * BLOCK_S * 1000);
    this.faint = this.now < this.loud * FAINT ? this.faint + 1 : 0;
    const enough = this.patience();
    if (this.quiet >= enough || this.faint >= enough + FAINT_FOR || this.blocks >= (this.floor ? MAX_BLOCKS * 4 : MAX_BLOCKS)) this.end();
  }

  hint(on) {
    if (on !== this.hinted) this.out.hint?.((this.hinted = on));
  }

  /** A different mic or mode cannot continue the previous turn. */
  reset() {
    this.end();
    this.since = Infinity;
  }

  end() {
    this.hint(false);
    if (!this.on) {
      if (this.pre.length) this.fresh(); // interrupted before the third hit
      return;
    }
    this.on = false;
    const valid = this.voiced >= (this.least || MIN_BLOCKS), quiet = Math.round(this.quiet * BLOCK_S * 1000);
    this.since = valid ? 0 : Infinity;
    if (this.floor) this.out.pause?.(0);
    this.fresh();
    this.out.end(valid, quiet);
  }
}

function volume(block) {
  let sum = 0;
  for (const v of block) sum += v * v;
  return Math.sqrt(sum / block.length);
}
