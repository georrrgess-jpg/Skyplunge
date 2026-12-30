'use strict';
// Has lines read in Bob's voice without anybody hearing them: a voice of its own, whose sound goes into the film.
const { Voice, speakable } = require('../voice');

const LINE_MS = 30e3; // for one line, however long
const LETTERS_A_SECOND = 15, USD_A_SECOND = 20 * 20 / 1e6; // twenty pieces of sound, at $20 a million
const BYTES_A_SECOND = 48000; // 24 kHz, 16 bit

class Narrator {
  /** @param deps { getKey, dir: where the lines are that need no making, spend(usd, session), session: () => the one that is on now, Voice } */
  constructor({ getKey, dir, spend = () => {}, session, Voice: Kind = Voice }) {
    this.voice = new Kind({ getKey, mode: () => 'natural', dir });
    this.voice.session = session;
    this.voice.on('cost', (usd, asked) => spend(usd, asked));
  }

  /** What it is going to cost, about. */
  price(lines) {
    return lines.map(speakable).filter((l) => l && !this.voice.recall(l)).reduce((sum, l) => sum + (l.length / LETTERS_A_SECOND) * USD_A_SECOND, 0);
  }

  /** @returns 24 kHz sound in 16 bit, or null when it did not come */
  line(text, signal) {
    const line = speakable(text), { voice } = this;
    if (!line) return Promise.resolve(null);
    return new Promise((resolve) => {
      const chunks = [];
      const over = (pcm) => {
        clearTimeout(timer);
        voice.off('audio', audio).off('end', end).off('windows', none);
        signal?.removeEventListener('abort', none);
        voice.heardPlaying(false); // nobody hears it, so nothing has to be waited for
        resolve(pcm);
      };
      const audio = ({ pcm }) => chunks.push(pcm), end = () => over(chunks.length ? Buffer.concat(chunks) : null), none = () => over(null);
      const timer = setTimeout(none, LINE_MS);
      voice.on('audio', audio).on('end', end).on('windows', none);
      signal?.addEventListener('abort', none);
      voice.say(line, { urgent: true }); // in one piece
    });
  }

  /** @returns the sound of each line; all null when the voice does not work, so that half of a film is not silent */
  async lines(all, { signal, onLine = () => {} } = {}) {
    const out = [];
    for (const text of all) {
      let pcm = await this.line(text, signal);
      if (!pcm && text && !signal?.aborted) pcm = await this.line(text, signal);
      if (signal?.aborted || (!pcm && text)) return { sounds: all.map(() => null), failed: !signal?.aborted };
      out.push(pcm);
      onLine(out.length);
    }
    return { sounds: out, failed: false };
  }

  close() {
    this.voice.rest();
  }
}

module.exports = { Narrator, BYTES_A_SECOND, LETTERS_A_SECOND };
