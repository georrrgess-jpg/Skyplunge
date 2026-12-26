'use strict';
// What Bob learned about a program by getting something wrong there: which
// button or key did not work, and which one did. The model gets such a line only
// while that program is in front, so that it takes the right way at once.
// Only names from the fixed lists in routines.js and keys are kept, never anything
// else that was on the screen: that may be private, and it must not be able to
// tell Bob what to do later on.
// The ways through menus that worked are kept in the same manner: `press Word wrap` was no use, `menu Format > Word wrap` was.
const fs = require('fs');
const { harmless, SPELLED } = require('./routines');
const { read, write } = require('./safe-file');
const { common, key: same } = require('./menus/names');

const MOST = 60, MOST_WAYS = 40;
const OLD_MS = 120 * 24 * 3600e3;
const AT_ONCE = 2; // lessons told about one program
const NOBODY = new Set();

/** Whether every PC has something of this name. */
const fit = (name) => harmless(name, NOBODY) || common(name);

/** "press Save As" or "key ctrl+shift+s", or '' when it is not something to keep. */
function keep(line) {
  const [, op, rest] = /^\s*(press|key|menu)\s+(.+?)\s*$/i.exec(line) || [];
  if (!op || rest.length > (op.toLowerCase() === 'menu' ? 120 : 60)) return '';
  if (op.toLowerCase() === 'menu') {
    const steps = rest.replace(/["“”]/g, '').split(/\s*>\s*/); // "on NAME" is somebody's file, and no list has it
    return steps.length <= 6 && steps.every((n) => n && !/^#?\d+$/.test(n) && fit(n)) ? `menu ${steps.join(' > ')}` : '';
  }
  if (op.toLowerCase() === 'key') return !SPELLED.test(rest) && /^(?:(?:(?:ctrl|alt|shift|win)\+)+\S+|f\d+|esc|enter|tab|delete|home|end)(?: \S+)?$/i.test(rest) ? `key ${rest.toLowerCase()}` : '';
  const name = rest.replace(/["“”]/g, '');
  return /^#?\d+$/.test(name) || !fit(name) ? '' : `press ${name}`;
}

class Lessons {
  constructor(file = null) {
    this.list = [];
    if (file) this.load(file);
  }

  load(file) {
    this.file = file;
    try {
      const saved = read(file) || {};
      // Checked like something new: whatever is in this file reaches the model.
      this.list = (saved.version === 1 && Array.isArray(saved.list) ? saved.list : [])
        .filter((l) => l && /^[\w.-]{1,40}$/.test(l.app) && keep(l.not) === l.not && keep(l.but) === l.but && l.not && l.but && Date.now() - l.at < OLD_MS)
        .slice(-MOST - MOST_WAYS);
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
    const old = this.list.find((l) => !l.way && l.app === app && l.not === a && l.but === b);
    const lesson = { app, not: a, but: b, n: (old?.n || 0) + (sure ? 2 : 1), at: Date.now() };
    // The other way round was a lesson once, so by now neither is one.
    const back = this.list.find((l) => !l.way && l.app === app && l.not === b);
    this.list = [...this.list.filter((l) => l !== old && l !== back), ...(back ? [] : [lesson])].slice(-MOST - MOST_WAYS);
    this.save();
    return back ? null : lesson;
  }

  /** The way through the menus to something, as it went well. @param steps the names on it, the last being what was wanted */
  went(app, steps) {
    const but = app && steps.length > 1 && keep(`menu ${steps.join(' > ')}`), not = but && keep(`press ${steps.at(-1)}`);
    if (!not) return;
    const old = this.list.find((l) => l.way && l.app === app && l.not === not);
    if (old?.but === but && Date.now() - old.at < 24 * 3600e3) return; // known, and no need to write it down again
    const ways = this.list.filter((l) => l.way && l !== old).slice(1 - MOST_WAYS);
    this.list = [...this.list.filter((l) => !l.way), ...ways, { app, not, but, n: old?.but === but ? old.n + 1 : 1, at: Date.now(), way: true }];
    this.save();
  }

  /** The names on the way to something that is called one of these, or null. */
  wayTo(app, names) {
    const wanted = names.map(same), way = app && this.list.findLast((l) => l.way && l.app === app && wanted.includes(same(l.not.slice(6))));
    return way ? way.but.slice(5).split(' > ') : null;
  }

  /** That way is there no more: the program looks different by now. */
  lost(app, steps) {
    const but = `menu ${steps.join(' > ')}`, left = this.list.filter((l) => !(l.way && l.app === app && l.but === but));
    if (left.length === this.list.length) return;
    this.list = left;
    this.save();
  }

  /** Something worked, so whatever says that it does not is out of date. */
  works(app, line) {
    const kept = app && keep(line), left = kept ? this.list.filter((l) => l.way || l.app !== app || l.not !== kept) : this.list;
    if (left.length === this.list.length) return;
    this.list = left;
    this.save();
  }

  /**
   * What to tell about a program: only what has shown itself twice, or was tried in place of the other. A way through its
   * menus only when that is what the wish is about: he finds it by himself when it is asked for, see menus/walk.js.
   */
  about(app, wish = '') {
    if (!app) return [];
    const asked = ` ${same(wish)} `, about = (l) => asked.includes(` ${same(l.not.slice(6))} `);
    const ways = this.list.filter((l) => l.way && l.app === app && l.not.length > 9 && about(l)).slice(-AT_ONCE).map((l) => ({ key: `way ${app} ${l.but}`, text: `[Worked here before: \`${l.but}\`.]` }));
    return ways.concat(this.list.filter((l) => !l.way && l.app === app && l.n > 1).slice(-AT_ONCE).map((l) => ({ key: `lesson ${app} ${l.not}`, text: `[Learned here: \`${l.not}\` does not work, \`${l.but}\` does.]` })));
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
