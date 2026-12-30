'use strict';
// What letters-worker.js has to work out about keys by itself, since the keys go to another program and not to it:
// whether Caps Lock is on, and which letter a half-typed accent and the key after it make together.

/** Caps Lock. Windows keeps this for a thread only as it reads keys of its own, so where none come it stays as it was at the start. */
class CapsLock {
  constructor(on = false) { this.on = !!on; this.held = false; }
  /** Holding it down repeats the key, but turns it only once. */
  key(down) {
    if (down && !this.held) this.on = !this.on;
    this.held = down;
  }
}

// The accent that a key gives by itself, and the same as one that joins the letter before it.
const ACCENTS = { '´': '\u0301', "'": '\u0301', '`': '\u0300', '^': '\u0302', '¨': '\u0308', '"': '\u0308', '~': '\u0303', '¸': '\u0327', '˛': '\u0328', 'ˇ': '\u030c', '°': '\u030a', '˚': '\u030a', '˘': '\u0306', '˙': '\u0307', '˝': '\u030b', '¯': '\u0304', '΄': '\u0301' };

/** @param accent what the half-typed key gives by itself  @param c the letter of the next  @returns what the program gets: "é", or both where they don't join */
function compose(accent, c) {
  if (c === ' ') return accent;
  const joins = ACCENTS[accent];
  if (!joins || !c) return accent + c;
  if (c.normalize('NFD').includes(joins)) return c; // Windows has put them together already
  if (accent === "'" && /c/i.test(c)) return c === 'c' ? 'ç' : 'Ç'; // so on the international keyboard of the US
  const one = (c + joins).normalize('NFC');
  return one.length === 1 ? one : accent + c;
}

/** Follows the keys with their half-typed accents. */
class Accents {
  constructor() { this.waits = ''; }
  clear() { this.waits = ''; }
  /** @param key { text } or { accent } or null, as Windows says what a key gives  @returns the letters that came of it, '' while an accent waits, or null for a key that is no letter */
  next(key) {
    const { waits } = this;
    this.waits = '';
    if (key?.accent && !waits) return (this.waits = key.accent), '';
    const c = key?.text || key?.accent;
    if (!c || c.length > 1 || /\p{Cc}/u.test(c)) return null;
    return waits ? compose(waits, c) : c;
  }
}

module.exports = { CapsLock, Accents, compose };
