// How loud somebody is. A soft voice, or one from across the room, reaches the speech detector at a level at which it
// is not sure, and then the first words are gone before it is. So it gets to hear them louder. Only the detector does:
// what is sent stays as the microphone gave it. How much louder goes by the loudest of the last seconds and by what
// the room sounds like when nobody speaks, so that a fan does not become a voice.

const AIM = 0.05; // about how loud somebody is who sits at the microphone
const MOST = 12; // times
const FLOOR = 0.0035; // the room must not get louder than this
const SINKS = 0.9975; // of the loudest, a block: half of it after some nine seconds
const RISES = 1.006, FALLS = 0.75; // of what the room sounds like

export class Level {
  constructor() {
    this.reset();
  }

  reset() {
    this.peak = 0;
    this.room = 0.0006;
    this.gain = 1;
  }

  /** @returns the block for the detector, the same one when it is loud enough */
  hear(block) {
    let sum = 0;
    for (const v of block) sum += v * v;
    const now = Math.sqrt(sum / block.length);
    this.room = Math.max(0.00005, now < this.room ? this.room + (now - this.room) * FALLS : this.room * RISES);
    this.peak = Math.max(now, this.peak * SINKS);
    const wanted = Math.max(1, Math.min(MOST, AIM / Math.max(this.peak, 1e-4), FLOOR / this.room));
    // Down at once, as too loud is no better, and up a little at a time.
    this.gain = wanted < this.gain ? wanted : Math.min(wanted, this.gain * 1.25);
    if (this.gain < 1.05) return block;
    const out = new Float32Array(block.length);
    for (let i = 0; i < block.length; i++) out[i] = Math.max(-1, Math.min(1, block[i] * this.gain));
    return out;
  }
}
