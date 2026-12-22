'use strict';
// What Bob learned about a program by getting something wrong there: which
// button or key did not work, and which one did. The model gets such a line only
// while that program is in front, so that it takes the right way at once.
// Only names from the fixed lists in routines.js and keys are kept, never anything
// else that was on the screen: that may be private, and it must not be able to
// tell Bob what to do later on.
const fs = require('fs');
const { harmless, SPELLED } = require('./routines');
const { write } = require('./safe-file');

const MOST = 60;
const OLD_MS = 120 * 24 * 3600e3;
const AT_ONCE = 2; // lessons told about one program
const NOBODY = new Set();

/** "press Save As" or "key ctrl+shift+s", or '' when it is not something to keep. */
function keep(line) {
  const [, op, rest] = /^\s*(press|key)\s+(.+?)\s*$/i.exec(line) || [];
  if (!op || rest.length > 60) return '';
  if (op.toLowerCase() === 'key') return !SPELLED.test(rest) && /^(?:(?:(?:ctrl|alt|shift|win)\+)+\S+|f\d+|esc|enter|tab|delete|home|end)(?: \S+)?$/i.test(rest) ? `key ${rest.toLowerCase()}` : '';
  const name = rest.replace(/["“”]/g, '');
  return /^#?\d+$/.test(name) || !harmless(name, NOBODY) ? '' : `press ${name}`;
}

class Lessons {
  constructor(file = null) {
    this.list = [];
    if (file) this.load(file);
  }

  load(file) {
    this.file = file;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      // Checked like something new: whatever is in this file reaches the model.
      this.list = (saved.version === 1 && Array.isArray(saved.list) ? saved.list : [])
        .filter((l) => l && /^[\w.-]{1,40}$/.test(l.app) && keep(l.not) === l.not && keep(l.but) === l.but && l.not && l.but && Date.now() - l.at < OLD_MS)
        .slice(-MOST);
    } catch {}
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => write(this.file, JSON.stringify({ version: 1, list: this.list })).catch((e) => console.error('Could not save what was learned:', e.message)), 300);
    this.timer.unref?.();
  }

  /**
   * In this program one thing did not work and another did.
   * @param app see placeOf in routines.js; '' for a page nobody knows, about which nothing is kept
   * @param sure true when the one was tried right in place of the other
   */
  saw({ app, not, but, sure = false }) {
    const [a, b] = [keep(not || ''), keep(but || '')];
    if (!app || !a || !b || a === b) return null;
    const old = this.list.find((l) => l.app === app && l.not === a && l.but === b);
    const lesson = { app, not: a, but: b, n: (old?.n || 0) + (sure ? 2 : 1), at: Date.now() };
    // The other way round was a lesson once, so by now neither is one.
    const back = this.list.find((l) => l.app === app && l.not === b);
    this.list = [...this.list.filter((l) => l !== old && l !== back), ...(back ? [] : [lesson])].slice(-MOST);
    this.save();
    return back ? null : lesson;
  }

  /** Something worked, so whatever says that it does not is out of date. */
  works(app, line) {
    const kept = app && keep(line), left = kept ? this.list.filter((l) => l.app !== app || l.not !== kept) : this.list;
    if (left.length === this.list.length) return;
    this.list = left;
    this.save();
  }

  /** What to tell about a program: only what has shown itself twice, or was tried in place of the other. */
  about(app) {
    if (!app) return [];
    return this.list.filter((l) => l.app === app && l.n > 1).slice(-AT_ONCE).map((l) => ({ key: `lesson ${app} ${l.not}`, text: `[Learned here: \`${l.not}\` does not work, \`${l.but}\` does.]` }));
  }

  forget() {
    const n = this.list.length;
    this.list = [];
    clearTimeout(this.timer);
    if (this.file) fs.rmSync(this.file, { force: true });
    return n;
  }
}

module.exports = { Lessons };
