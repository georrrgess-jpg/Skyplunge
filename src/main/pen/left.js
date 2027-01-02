'use strict';
// A text that was not typed to its end outlives a restart of Bob: the rest of it and the words it goes on
// after are kept on this PC, until it is typed, forgotten, or a week old. The same for a text of theirs that is being
// rewritten where it stands (`own`): if Bob is gone in the middle of it, it is not.
const fs = require('fs');
const { clean } = require('../manner/lists');
const { read, write, writeSync, forget } = require('../safe-file');

const KEEP_MS = 7 * 86400e3;
const LONGEST = 200000; // letters

/** Only what is such a rest, as it was kept. */
function sound(x) {
  if (!x || typeof x.rest !== 'string' || !x.rest.trim() || x.rest.length > LONGEST || !Number.isFinite(x.at) || Date.now() - x.at > KEEP_MS || x.at > Date.now() + 60e3) return null;
  const text = (v, most) => (typeof v === 'string' ? v.slice(-most) : '');
  return {
    rest: x.rest, inside: !!x.inside, list: x.list && typeof x.list === 'object' ? x.list : null, bold: !!x.bold, italic: !!x.italic, ends: text(x.ends, 120), stray: text(x.stray, 40), wrong: Number(x.wrong) || 0,
    words: x.rest.split(/\s+/).filter(Boolean).length, app: text(x.app, 40), title: text(x.title, 200), at: x.at,
    ...(x.own && { own: true }), ...(x.cut && { cut: true }), ...(Object.keys(clean(x.choice)).length && { choice: clean(x.choice) }),
  };
}

class Left {
  /** @param o { file, secret: () => whether what they do now is to leave no trace } */
  constructor({ file, secret = () => false }) {
    Object.assign(this, { file, secret, line: Promise.resolve(), there: fs.existsSync(file) });
  }

  load() {
    if (!this.there) return null;
    const left = sound(read(this.file));
    if (!left) this.drop();
    return left;
  }

  keep(left) {
    if (!left || this.secret()) return this.drop();
    this.there = true;
    this.last = left;
    this.line = this.line.then(() => write(this.file, JSON.stringify(left))).catch((e) => console.error('The unfinished typing:', e.message));
    return this.line;
  }

  /** He is being closed: what was only just stopped has no time to be written in peace. */
  flush() {
    if (this.there && this.last) writeSync(this.file, JSON.stringify(this.last));
  }

  drop() {
    if (!this.there) return this.line;
    this.there = false;
    this.last = null;
    this.line = this.line.then(async () => {
      if (this.there) return; // another one was kept meanwhile
      await fs.promises.rm(this.file, { force: true });
      forget(this.file);
    }).catch((e) => console.error('The unfinished typing:', e.message));
    return this.line;
  }
}

module.exports = { Left, sound };
