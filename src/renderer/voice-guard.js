// The voice of Windows says when it begins and when it is done, or it does neither: without a voice installed, or with
// speakers that were pulled out in the middle of a word. Bob would stay deaf for ever, as he does not listen while it speaks.
const BEGINS = 5000; // ms it may take to begin. The first time after a start Windows loads it
const A_LETTER = 150, SPARE = 5000; // a slow voice takes about 90 ms for a letter
const LONGEST = 60e3;
const STANDS = 2500; // ms in which the clock of the sound has to have moved

export class VoiceGuard {
  /** @param over() he is not speaking any more, whatever it says  @param lost(why) nothing was heard at all */
  constructor({ over, lost, now = () => performance.now() }) {
    Object.assign(this, { over, lost, now, until: 0, timer: null });
  }

  /** @param more it comes after what is still being said */
  begins(words, more = false) {
    const now = this.now(), waits = more && this.until > now;
    this.until = (waits ? this.until : now + SPARE) + words.length * A_LETTER;
    if (!waits) this.set(() => this.gives('it never began'), BEGINS);
  }

  begun() {
    const left = this.until - this.now();
    this.set(() => this.over(), left > 0 ? left : LONGEST); // the end of the line before may have been told after this one began
  }

  failed(why) {
    if (/interrupted|canceled/.test(why)) return; // by him
    this.gives(why);
  }

  gives(why) {
    this.done();
    this.over();
    this.lost(why);
  }

  done() {
    clearTimeout(this.timer);
    this.timer = null;
    this.until = 0;
  }

  set(fn, ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(fn, ms);
  }
}

/** A sound that is played, but whose clock stands still: after a sleep, or with the speakers gone. @returns true when it does */
export const standsStill = (() => {
  let at = -1, since = 0;
  return (clock, now = performance.now()) => {
    if (clock !== at) [at, since] = [clock, now];
    return now - since > STANDS;
  };
})();
