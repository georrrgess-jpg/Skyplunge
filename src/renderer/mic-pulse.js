// Is the microphone alive? One that is muted by a switch still sends blocks, all of them nothing but zeros;
// one whose driver has hung after a sleep sends none at all. Neither says a word about it.
// What can be mended by starting it again is; for the rest somebody has to be told.
const EVERY = 1000; // ms between two looks
const STALLED = 3000; // no block for so long, where one comes every 32 ms
// Nothing but zeros for so long. A quiet room is never that quiet, but some programs cut out all that is not speech:
// one that comes back by itself twice is such a one, and is left in peace.
const SILENT = [5000, 20e3, Infinity];
const NOTHING = 1e-6; // -120 dB
const RETRY = [2000, 4000, 8000, 15000, 30000]; // until it is opened again, and from then on every so often

export class Pulse {
  /**
   * @param tell(state) 'ok' | 'silent' | 'stalled' | 'blocked' | 'none' | 'held' | 'failed', once for each change
   * @param again() opens the microphone anew
   */
  constructor({ tell, again, now = () => performance.now() }) {
    Object.assign(this, { tell, again, now, state: '', tries: 0, gated: 0 });
  }

  say(state) {
    if (state === this.state) return;
    this.state = state;
    this.tell(state);
  }

  /** It is open. */
  start() {
    this.stop();
    this.at = this.now();
    this.since = 0;
    this.timer = setInterval(() => this.look(), EVERY);
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.next);
    this.timer = this.next = null;
  }

  /** A block has come. */
  beat(block) {
    this.at = this.now();
    if (block.some((v) => v > NOTHING || v < -NOTHING)) {
      if (this.state === 'silent') this.gated = Math.min(this.gated + 1, SILENT.length - 1);
      this.since = this.tries = 0;
      this.say('ok');
    } else this.since ||= this.at;
  }

  look() {
    const now = this.now();
    if (now - this.at > STALLED) {
      if (this.tries > 1) this.say('stalled');
      this.stop();
      this.later(this.tries ? undefined : 0);
    } else if (this.since && now - this.since > SILENT[this.gated]) this.say('silent');
  }

  /** It would not open. Whatever it was may be over soon: a program that held it is closed, Windows allows it after all. */
  failed(state) {
    this.say(state);
    this.stop();
    this.later();
  }

  later(ms = RETRY[Math.min(this.tries, RETRY.length - 1)]) {
    this.tries++;
    clearTimeout(this.next);
    this.next = setTimeout(this.again, ms);
  }
}
