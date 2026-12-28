'use strict';
// What a job is not to blame for: the internet is gone, or the PC was asleep. The first is waited out, by one knock at the
// door for all of them, which costs nothing. The second is not counted as time that the job has taken.

const TIMES = {
  first: 1500, // until the first knock
  most: 30000, // from then on twice as long each time, but no longer than this
  tries: 24, // knocks, which is about ten minutes. They are counted and not the clock, as the PC may sleep in between
  say: 8000, // a short gap is nobody's business
  beat: 5000,
  asleep: 30000, // a beat that comes so late has not been late, the PC has slept
};

class Line {
  /** @param knock () => Promise, which fails with the code 'network' as long as there is no way out  @param on { gone(), back() } */
  constructor(knock, on = {}) {
    Object.assign(this, { knock, on, times: { ...TIMES }, down: false, waiting: null });
  }

  /** Whether there is no way out at all just now, which is something else than a reply that broke off. */
  async gone() {
    if (this.down) return true;
    return this.knock().then(() => false, (e) => e?.code === 'network');
  }

  /** @returns whether the line is back, or false when it stayed away for too long */
  back() {
    return (this.waiting ||= this.wait().finally(() => (this.waiting = null)));
  }

  async wait() {
    const { times } = this, from = Date.now();
    this.down = true;
    let told = false, wait = times.first;
    try {
      for (let n = 0; n < times.tries; n++) {
        await new Promise((r) => setTimeout(r, wait).unref?.());
        wait = Math.min(times.most, wait * 2);
        try {
          await this.knock();
          return true;
        } catch (e) {
          if (e?.code !== 'network') return true; // there is an answer, so there is a line. What is wrong with it is told by whoever asks something
        }
        if (!told && Date.now() - from >= times.say) (told = true), this.on.gone?.();
      }
      return false;
    } finally {
      this.down = false;
      setImmediate(() => this.on.back?.(told));
    }
  }
}

/** One slow tick for everything that is under way, and none when nothing is. */
class Beat {
  /** @param on () => whether there is still anything to look after */
  constructor(on) {
    Object.assign(this, { on, times: { ...TIMES }, slept: 0, at: 0, timer: null });
  }

  /** Takes in for how long the PC was away since it last looked. */
  look(now = Date.now()) {
    const late = this.timer ? now - this.at - this.times.beat : 0;
    if (late > this.times.asleep) this.slept += late;
    this.at = now;
    return this.slept;
  }

  go() {
    if (this.timer) return;
    this.at = Date.now();
    this.timer = setInterval(() => {
      this.look();
      if (!this.on()) this.stop();
    }, this.times.beat);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { Line, Beat };
