'use strict';
// Turns "these keys are down now" into what somebody did: characters typed,
// shortcuts, presses of the mouse. Looked at many times a second while Bob is
// being taught, and at no other time. Nothing here is kept or written anywhere.

const NAMES = {
  0x08: 'backspace', 0x09: 'tab', 0x0d: 'enter', 0x1b: 'esc', 0x20: 'space', 0x21: 'pageup', 0x22: 'pagedown', 0x23: 'end', 0x24: 'home', 0x25: 'left', 0x26: 'up', 0x27: 'right', 0x28: 'down',
  0x2c: 'printscreen', 0x2d: 'insert', 0x2e: 'delete', 0x5d: 'menu', 0xba: ';', 0xbb: '=', 0xbc: ',', 0xbd: '-', 0xbe: '.', 0xbf: '/', 0xc0: '`', 0xdb: '[', 0xdc: '\\', 0xdd: ']', 0xde: "'",
};
for (let i = 0; i < 10; i++) Object.assign(NAMES, { [0x30 + i]: String(i), [0x60 + i]: String(i) });
for (let i = 0; i < 26; i++) NAMES[0x41 + i] = String.fromCharCode(97 + i);
for (let i = 1; i <= 12; i++) NAMES[0x6f + i] = `f${i}`;
Object.assign(NAMES, { 0x6a: '*', 0x6b: '+', 0x6d: '-', 0x6e: '.', 0x6f: '/', 0xdf: '`', 0xe2: '\\' });

const MOUSE = { 1: 'left', 2: 'right', 4: 'middle' };
const SHIFT = 0x10, CTRL = 0x11, ALT = 0x12, CAPS = 0x14, WIN = [0x5b, 0x5c], RIGHT_ALT = 0xa5;
/** All that has to be looked at. */
const WATCHED = [1, 2, 4, SHIFT, CTRL, ALT, CAPS, ...WIN, RIGHT_ALT, ...Object.keys(NAMES).map(Number)];
const HELD_MS = 450; // from here on a key repeats itself, which can't be seen this way

// What a key such as ^ or ´ turns the next letter into.
const DEAD = { '`': '\u0300', '´': '\u0301', "'": '\u0301', '^': '\u0302', '~': '\u0303', '¨': '\u0308', '"': '\u0308', '˚': '\u030a', '°': '\u030a', 'ˇ': '\u030c', '¸': '\u0327', '˛': '\u0328', '˝': '\u030b' };
function join(dead, letter) {
  if (letter === ' ') return dead;
  const one = DEAD[dead] && (letter + DEAD[dead]).normalize('NFC');
  return one?.length === 1 ? one : dead + letter;
}

class Keys {
  /** @param charOf (vk, { shift, altgr, caps }) gives what the key writes on this keyboard, as { text, dead } */
  constructor(charOf, { caps = false } = {}) {
    Object.assign(this, { charOf, caps });
    this.down = null; // vk to the time it went down; null until the first look
    this.dead = '';
  }

  /**
   * @param look (vk) gives 2 when it is down, 1 when it was pressed and let go since the last look, else 0
   * @returns events: { kind: 'button', button, down }, { kind: 'key', name, char, mods }, { kind: 'held', name }
   */
  feed(look, now) {
    const state = new Map(WATCHED.map((vk) => [vk, look(vk)]));
    if (!this.down) { // what is down already belongs to the time before
      this.down = new Map([...state].filter(([, s]) => s === 2).map(([vk]) => [vk, -1]));
      return [];
    }
    const { down } = this, out = [];
    const is = (vk) => state.get(vk) === 2 || state.get(vk) === 1;
    const win = WIN.some(is), altgr = is(RIGHT_ALT) && is(CTRL);
    const mods = [is(CTRL) && !altgr && 'ctrl', is(ALT) && !altgr && 'alt', is(SHIFT) && 'shift', win && 'win'].filter(Boolean);
    for (const [vk, s] of state) {
      const was = down.has(vk);
      if (s && !was) {
        down.set(vk, now);
        if (WIN.includes(vk)) this.alone = true;
        else if (NAMES[vk] || MOUSE[vk]) this.alone = false;
        if (vk === CAPS) this.caps = !this.caps;
        if (MOUSE[vk]) out.push({ kind: 'button', button: MOUSE[vk], down: true, mods });
        else if (NAMES[vk]) out.push(this.pressed(vk, mods, altgr));
      }
      if (s !== 2 && down.has(vk)) {
        const since = down.get(vk);
        down.delete(vk);
        if (MOUSE[vk]) since >= 0 && out.push({ kind: 'button', button: MOUSE[vk], down: false, mods });
        else if (WIN.includes(vk)) this.alone && !win && out.push({ kind: 'key', name: 'win', char: '', mods: [] });
        else if (NAMES[vk] && since >= 0 && now - since > HELD_MS) out.push({ kind: 'held', name: NAMES[vk] });
      }
    }
    return out;
  }

  pressed(vk, mods, altgr) {
    const name = NAMES[vk];
    let char = '';
    if (!mods.some((m) => m !== 'shift') && !/^(?:enter|tab|esc|backspace)$/.test(name)) {
      const { text = '', dead = false } = this.charOf(vk, { shift: mods.includes('shift'), altgr, caps: this.caps }) || {};
      if (dead) {
        this.dead = text;
        return { kind: 'key', name, char: '', mods, waiting: true };
      }
      char = text && this.dead ? join(this.dead, text) : text;
      if (text) this.dead = '';
    }
    return { kind: 'key', name, char: /^[\u0000-\u001f\u007f]*$/.test(char) ? '' : char, mods };
  }
}

module.exports = { Keys, WATCHED, NAMES };
