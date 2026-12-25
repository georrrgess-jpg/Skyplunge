'use strict';
// "Got it. You drink oat milk." The third answer in a row that begins with "Got it." sounds like a machine, so
// an opening that they have just heard is left out, and what follows says it all.
const OPENS = /^(got it|okay|done|sure|of course|all right|noted)[.,!:] (?=\S+ \S)/i; // not "Right.", which is what the study coach says of an answer
const STILL_MS = 3 * 60e3;

class Opener {
  constructor() {
    this.last = '';
    this.at = 0;
  }

  /** @returns [text, voice], without an opening that is worn out */
  next(text, voice) {
    const word = OPENS.exec(text || '')?.[1].toLowerCase() || '', worn = !!word && word === this.last && Date.now() - this.at < STILL_MS;
    if (text && (word || Date.now() - this.at > STILL_MS)) [this.last, this.at] = [word, Date.now()];
    const bare = (s) => (worn && typeof s === 'string' && OPENS.exec(s)?.[1].toLowerCase() === word ? s.replace(OPENS, '').replace(/^[“]?./u, (c) => c.toUpperCase()) : s);
    return [bare(text), bare(voice)];
  }
}

module.exports = { Opener };
