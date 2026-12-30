'use strict';
// The clipboard shelf: what was copied lately, to be had again with a click. It only looks while the shelf
// is on the screen, keeps everything in memory and never on the disk, except what is pinned, and leaves alone
// what a password manager marks as private, what looks like a password, key or card number, and what Bob himself
// puts there for a moment.
const { isSecret } = require('../memory/secrets');
const isWin = process.platform === 'win32';
const MOST = 20, LONG = 100000, PICTURES = 6, HEAVY = 12 << 20;
let count = 0;

/** A number that changes with every copy, read without touching the clipboard. */
function counter() {
  if (!isWin) return null;
  try {
    return require('koffi').load('user32.dll').func('uint32 __stdcall GetClipboardSequenceNumber()');
  } catch {
    return null;
  }
}

class Copied {
  /**
   * @param clip as in ../clip.js  @param clipboard Electron's  @param thumb (png buffer) => a small data address
   * @param heard () => called when there is something new
   */
  constructor({ clip, clipboard, thumb = () => '', heard = () => {}, now = Date.now, number = counter() }) {
    Object.assign(this, { clip, clipboard, thumb, heard, now, number, items: [], held: false, last: null, words: null, timer: null });
  }

  watch(on) {
    if (on === !!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    if (!on) return;
    this.last = null; // what is there now belongs on it
    this.timer = setInterval(() => this.look(), 600);
    this.timer.unref?.();
    this.look();
  }

  async look() {
    if (this.looking || this.clip?.saved) return; // Bob has borrowed it, and gives it back
    const n = this.number ? this.number() : null;
    if (n !== null && n === this.last) return;
    this.looking = true;
    try {
      if (await this.clip?.isSecret?.()) return void (this.last = n);
      const text = String((await this.clipboard.readText()) || '');
      if (this.clip?.saved || (n !== null && this.number() !== n)) return; // copied anew in the meantime, and that may be a password
      this.last = n;
      if (text.trim()) {
        if (text === this.words || text === this.clip?.mine) return;
        this.words = text;
        return this.put({ text: text.slice(0, LONG) });
      }
      if (n === null) return; // without the number a picture would be fetched every time
      const [item] = await this.clipboard.read().catch(() => []);
      if (!item?.types?.includes('image/png')) return;
      const png = Buffer.from(await (await item.getType('image/png')).arrayBuffer());
      if (png.length && png.length <= HEAVY) this.words = null, this.put({ png, thumb: this.thumb(png) });
    } catch {
      this.last = null; // another program holds it; the next look will do
    } finally {
      this.looking = false;
    }
  }

  /** The newest first, each once. A secret stays off, so that it can neither be read off the screen nor be pinned to the disk. */
  put(one) {
    this.held = one.text !== undefined && isSecret(one.text);
    if (this.held) return this.heard();
    const same = (x) => (one.text !== undefined ? x.text === one.text : !!x.png && x.png.equals(one.png));
    const old = this.items.find(same);
    this.items = [{ id: old?.id || `p${++count}`, at: this.now(), ...one }, ...this.items.filter((x) => x !== old)].slice(0, MOST);
    // Pictures are heavy, so only a few of them.
    this.items.filter((x) => x.png).slice(PICTURES).forEach((x) => (this.items = this.items.filter((y) => y !== x)));
    this.heard();
  }
  get(id) {
    return this.items.find((x) => x.id === id) || null;
  }
  drop(id) {
    this.items = this.items.filter((x) => x.id !== id);
  }
  clear() {
    this.held = false;
    this.items = [];
  }
  /** What the page shows: beginnings, and what sort of thing it is. */
  view() {
    return this.items.map(({ id, at, text, thumb }) => ({ id, at, ...(text !== undefined ? { text: text.slice(0, 240), sort: sortOf(text), more: text.length > 240 } : { thumb, sort: 'picture' }) }));
  }
}
const sortOf = (t) => (/^https?:\/\/\S+$/i.test(t.trim()) ? 'link' : /^#[0-9a-f]{6}$/i.test(t.trim()) ? 'colour' : /^[^\s@]+@[^\s@]+\.\w+$/.test(t.trim()) ? 'mail' : 'text');

module.exports = { Copied, sortOf };
