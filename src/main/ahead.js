'use strict';
// Bob is ahead of the end of a sentence. The microphone calls a turn over after a
// quarter of a second of quiet, and the words need a while longer to be sure. When the
// words that are there fill all of the time somebody has talked (see ear.js), the
// sentence is over a good deal sooner than that. Then
//   - the bar shows what he has understood,
//   - a few things that can't go wrong are done: louder, a little further down, the next song,
//   - and once the microphone agrees, the rest does not wait for words that won't come.
// If they do go on, what has been done is a part of what they wanted.
const { Ear } = require('./ear');
const { careFor } = require('./local');

const STILL_MS = 35; // no new words for this long
const SHOWN_MS = 1500; // what is shown and then not done goes away again
// More of the same is all that can follow these: "turn it up", "a lot". Not "pause the
// music", "when it's nine", nor "mute", "my microphone".
const SEALED = new Set(['volumeup', 'volumedown', 'nexttrack', 'prevtrack']);
const sealed = (s) => s.kind === 'scroll' || (s.kind === 'key' && SEALED.has(s.combo));

class Ahead {
  constructor(talk) {
    this.talk = talk;
    this.ear = new Ear();
    this.text = '';
    const { stt } = talk;
    stt.whole = (text, voiced) => !talk.speaking && this.ear.complete(text, voiced);
    // From the finished transcript he learns how fast they talk.
    stt.on('heard', (text, voiced) => talk.gate || voiced === undefined || this.ear.learn(text, voiced));
  }

  start() {
    this.ear.start();
    this.over();
  }

  /** The turn is over, or something else has begun. */
  over() {
    clearTimeout(this.timer);
    this.text = '';
  }

  sound(pcm) {
    if (this.ear.hear(pcm)) this.look();
    else if (!this.ear.paused) this.all = false; // they go on
  }

  /** @param all it is known that no word is missing, so it need not be worked out */
  words(text, all = false) {
    this.text = text;
    this.all = all;
    this.look();
  }

  look() {
    clearTimeout(this.timer);
    const { talk } = this;
    if (!this.text || !this.ear.paused || !this.free() || !(this.all || this.ear.complete(this.text))) return;
    this.timer = setTimeout(() => {
      if (!this.ear.paused || !this.free() || talk.skillFor(this.text)) return;
      const p = talk.understand(this.text);
      if (!p.complete || !p.steps.length || careFor(p) !== 'now') return;
      if (p.steps.every(sealed)) {
        for (const step of p.steps) {
          step.ahead = true;
          talk.early.push(step);
          step.done = talk.run([step], { early: true }).then((r) => !r.error);
        }
      } else this.show(p.steps[0].doing || p.steps[0].note);
    }, this.all ? 0 : STILL_MS);
  }

  /** Nothing else is going on, and nothing has to be asked first. */
  free() {
    const { talk } = this;
    return talk.active && talk.speaking && !talk.spoken.length && !talk.early.length && !talk.held && !talk.gate && !(talk.busy > 0)
      && !talk.agent.running && !talk.agent.approval && !talk.heard?.overBob && talk.settings.get('approval') !== 'always';
  }

  /** On the bar, before it is done. */
  show(what) {
    const { talk } = this;
    if (!what) return;
    talk.setState('acting', what);
    clearTimeout(this.hide);
    const { epoch, request } = talk;
    this.hide = setTimeout(() => talk.epoch === epoch && talk.request === request && !talk.agent.running && !(talk.busy > 0) && talk.setState('ready'), SHOWN_MS);
    this.hide.unref?.();
  }
}

/** What is still to do of a step that he was ahead with: of "skip two songs" the second one. */
function rest(step, begun) {
  const left = remains(step, begun);
  begun.part = !!left; // which is told as one
  return left;
}
function remains(step, begun) {
  const more = (step.repeat || 1) - (begun.repeat || 1);
  if (step.kind === 'key') return more > 0 ? { ...step, repeat: more } : null;
  const further = step.kind === 'scroll' ? step.amount - begun.amount : 0;
  return further && Math.sign(further) === Math.sign(step.amount) ? { ...step, amount: further } : Math.sign(step.amount) !== Math.sign(begun.amount) ? step : null;
}

module.exports = { Ahead, rest };
