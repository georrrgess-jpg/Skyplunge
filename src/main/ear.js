'use strict';
// Whether all that was said has been written down yet. The words trail the voice by a
// time that nobody knows, so a sentence that looks complete may only be the beginning
// of a longer one: "turn it up" of "turn it up to fifty". Waiting for a while settles
// that, and costs that while each time. But the voice itself tells as well. He knows how
// long they have been talking and how fast they talk, so he knows when words are missing.

const BLOCK = 768; // samples, 32 ms at 24 kHz, as capture.js sends them
const BLOCK_MS = 32;
const PAUSE = 4; // blocks of quiet after which a sentence may be over, half of what ends a turn
const BEFORE = 12; // blocks from before the voice, see PREROLL in capture.js
const KNOWN = 3; // sentences until he knows how fast somebody talks
const KEPT = 9;
const PER = [90, 420]; // ms for a syllable, at the fastest and at the slowest that anybody talks
const ROOM = 1.17; // how much longer than usual the words may have taken; one more word would take more

/** About as many as are spoken. Numbers are said in full, so there is no telling, and that is null. */
function syllables(text) {
  if (/\d/.test(text)) return null;
  let n = 0;
  for (const word of text.toLowerCase().normalize('NFD').replace(/\p{M}|['’]/gu, '').match(/\p{L}+/gu) || []) {
    const bare = /[^aeiouy]le$/.test(word) ? word : word.replace(/e$/, '').replace(/([^aeiouydt])ed$/, '$1d');
    n += Math.max(1, (bare.match(/[aeiouy]+/g) || []).length);
  }
  return n || null;
}

class Ear {
  constructor() {
    this.paces = []; // ms for a syllable in the last sentences
    this.start();
  }

  /** Somebody begins to talk. */
  start() {
    Object.assign(this, { blocks: 0, loud: 0, first: -1, last: -1, quietFor: 0 });
  }

  /** A block of sound. @returns true when it has just been quiet for as long as a sentence may take to be over */
  hear(pcm) {
    const n = pcm.byteLength >> 1;
    if (!n) return false;
    const view = new DataView(pcm.buffer, pcm.byteOffset, n * 2);
    let sum = 0;
    for (let i = 0; i < n; i += 2) sum += view.getInt16(i * 2, true) ** 2;
    const level = Math.sqrt(sum / Math.ceil(n / 2));
    // The beginning of a sentence may be softer than the rest, so quiet is measured by the loudest so far.
    this.loud = Math.max(this.loud * 0.995, level);
    const at = this.blocks;
    this.blocks += n / BLOCK;
    if (level > Math.max(60, this.loud * 0.1)) {
      if (this.first < 0) this.first = at;
      this.last = this.blocks;
      this.quietFor = 0;
      return false;
    }
    const before = this.quietFor;
    this.quietFor += n / BLOCK;
    return this.first >= 0 && before < PAUSE && this.quietFor >= PAUSE;
  }

  /** Quiet for long enough, just now. */
  get paused() {
    return this.first >= 0 && this.quietFor >= PAUSE;
  }

  /** How long the voice has been heard, in ms, from its first sound to its last. */
  get voiced() {
    return this.first < 0 ? 0 : (this.last - this.first) * BLOCK_MS;
  }

  /** How long a syllable takes them, or null while he doesn't know. */
  get pace() {
    if (this.paces.length < KNOWN) return null;
    return [...this.paces].sort((a, b) => a - b)[this.paces.length >> 1];
  }

  /** A sentence is over, and this is all of it. */
  learn(text, voiced = this.voiced) {
    const n = syllables(text), per = n && voiced / n;
    // One word says little, and in a sentence with a pause in it the pause was no talking.
    if (n < 3 || per < PER[0] || per > PER[1]) return;
    this.paces.push(per);
    if (this.paces.length > KEPT) this.paces.shift();
  }

  /** Whether these words fill all of the time in which a voice was heard, so that none is still on its way. */
  complete(text, voiced = this.voiced) {
    const n = syllables(text), { pace } = this;
    return !!(n && pace && voiced > 0 && voiced <= n * pace * ROOM + BLOCK_MS / 2);
  }
}

module.exports = { Ear, syllables, BEFORE };
