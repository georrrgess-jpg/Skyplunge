'use strict';
// Orders that come from Windows: the names of files that were chosen in File Explorer, in a small file of its own in Bob's
// folder. They are data from another program, so only what he knows is taken, and only whole paths.
const fs = require('fs');
const path = require('path');
const { KNOWN } = require('./menu');

const MOST_BYTES = 16e6, MOST_FILES = 5000;
const OLD_MS = 2 * 60e3; // Bob has not been running for so long: whoever asked has gone on to something else
const FROM = new Set(['menu', 'send', 'share']);

/** @returns { id, files, from, text } or null */
function read(text, { win32 = process.platform === 'win32' } = {}) {
  let o;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const p = win32 ? path.win32 : path, from = FROM.has(o.from) ? o.from : 'send';
  const files = [...new Set((Array.isArray(o.files) ? o.files : []).filter((f) => typeof f === 'string' && f.length < 32768 && !/[\u0000-\u001f]/.test(f) && p.isAbsolute(f) && !/^\\\\[.?]\\/.test(f)))].slice(0, MOST_FILES);
  // Words and links only come from the share window.
  const said = from === 'share' && typeof o.text === 'string' ? o.text.trim().slice(0, 50000) : '';
  if (!files.length && !said) return null;
  return { id: KNOWN.has(o.do) && files.length ? o.do : 'else', files, from, text: said };
}

class Inbox {
  /** @param take(order) runs one */
  constructor(dir, take, { now = Date.now } = {}) {
    Object.assign(this, { dir, take, now });
  }

  open() {
    if (this.watcher) return;
    fs.mkdirSync(this.dir, { recursive: true });
    this.watcher = fs.watch(this.dir, () => this.look());
    this.watcher.on('error', () => this.close());
    this.look();
  }

  close() {
    this.watcher?.close();
    this.watcher = null;
  }

  look() {
    let names = [];
    try { names = fs.readdirSync(this.dir).sort(); } catch { return; }
    for (const name of names) {
      const file = path.join(this.dir, name);
      try {
        const { size, mtimeMs } = fs.statSync(file), old = this.now() - mtimeMs > OLD_MS;
        if (!/^\d+-\d+\.json$/.test(name)) {
          if (old) fs.rmSync(file, { force: true });
          continue;
        }
        const text = old || size > MOST_BYTES ? '' : fs.readFileSync(file, 'utf8');
        fs.rmSync(file, { force: true }); // this is also how the other side sees that it has arrived
        const order = text && read(text);
        if (order) this.take(order);
      } catch {} // it is still being written, or gone already
    }
  }
}

module.exports = { read, Inbox, OLD_MS, MOST_FILES };
