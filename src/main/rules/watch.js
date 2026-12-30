'use strict';
// Notices what a rule waits for: a new file in a folder, a program that opens or closes, a mail that comes in.
// A folder is compared with how it was when Bob last looked, so what arrives while he is closed is found too,
// and what has always been there never counts as new.
const fs = require('fs');
const path = require('path');
const { inside } = require('../undo/pick');
const { HELD } = require('../undo/hands');
const { findWindow } = require('../apps');

const LOOK_MS = 5000, GONE_MS = 60e3, // a folder that was missing for so long is told
  STILL_MS = 1500; // a file that has not grown for so long is complete
const SHUT_MS = 10 * 60e3; // so long he waits for a file that may not be read
const MAIL_MS = 4 * 60e3, MAILS = 20, KEPT = 400;
const COMING = /\.(?:crdownload|part|partial|download|tmp|temp|opdownload|!ut|aria2|filepart)$/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const print = (f) => f.id || `${f.name}|${f.size}|${f.time}`;

class Watch {
  /**
   * @param deps { store, where, input, mail() the connected mail or null, on: { file(path, id, rules), app(rule), mail(rule, mail), trouble(rule, text) }, may(id): not one that is through }
   */
  constructor(deps) {
    Object.assign(this, { times: {}, may: () => true }, deps);
    this.growing = new Map(); // file: { size, time, since }
    this.ears = new Map(); // folder: fs.watch
    this.open = new Map(); // rule: whether the program was there at the last look
    this.shut = new Map(); // file that nobody may read yet: since when
    this.missed = new Map();
    this.looks = new Set(); // timers for a file that is still growing
    this.gone = new Map(); // folder: since when it is missing
  }

  of(type) {
    return this.store.rules.filter((r) => (r.on || r.flood) && r.trigger.type === type);
  }
  /** folder: its rules */
  folders() {
    const out = new Map();
    for (const r of this.of('file')) {
      const dir = this.where.path(r.trigger.dir);
      out.set(dir, [...(out.get(dir) || []), r]);
    }
    return out;
  }

  start() {
    this.stopped = false;
    this.tune();
    this.store.on('changed', (this.tuned ||= () => this.tune()));
    return this.look();
  }
  stop() {
    this.stopped = true;
    if (this.tuned) this.store.off('changed', this.tuned);
    for (const k of ['timer', 'apps', 'post']) clearInterval(this[k]), (this[k] = null);
    for (const w of this.ears.values()) this.deafen(w);
    for (const t of this.looks) clearTimeout(t);
    this.looks.clear();
    this.ears.clear();
  }

  /** Each kind of look goes on only while there is a rule that needs it. */
  tune() {
    if (this.stopped) return;
    for (const [k, type, look, ms] of [['timer', 'file', () => this.look(), this.times.look || LOOK_MS], ['apps', 'app', () => this.programs(), this.times.apps || 2000], ['post', 'mail', () => this.mails(), this.times.mail || MAIL_MS]]) {
      const wanted = this.of(type).length > 0;
      if (wanted === !!this[k]) continue;
      if (wanted) (this[k] = setInterval(look, ms)), this[k].unref?.();
      else {
        this[k] = clearInterval(this[k]) || null;
        if (type === 'file') this.look(); // so that no folder is listened to any more
      }
    }
  }

  /** From now on: what is there already is not new. */
  async begin(rule) {
    const { type } = rule.trigger;
    if (type === 'app') return void this.open.set(rule.id, this.there(rule));
    if (type === 'mail') {
      delete this.store.mails[rule.id];
      return this.mails();
    }
    const dir = this.where.path(rule.trigger.dir);
    if (!this.of('file').some((r) => r !== rule && this.where.path(r.trigger.dir) === dir)) this.store.folders[dir] = (await inside(dir).catch(() => [])).filter((f) => !COMING.test(f.name)).map(print);
    this.store.save();
  }

  // --- folders ----------------------------------------------------------------------------------
  /** One look at a time; one that is asked for meanwhile comes after it. */
  look() {
    if (this.looking) return (this.again = true), this.looking;
    this.looking = this.round().catch((e) => console.error('Rules:', e.message)).finally(() => {
      this.looking = null;
      if (this.again && !this.stopped) (this.again = false), this.look();
    });
    return this.looking;
  }
  async round() {
    const folders = this.folders();
    for (const [dir, w] of this.ears) if (!folders.has(dir)) this.deafen(w), this.ears.delete(dir);
    for (const dir of Object.keys(this.store.folders)) if (!folders.has(dir)) delete this.store.folders[dir];
    for (const [dir, rules] of folders) {
      this.listen(dir);
      const files = await inside(dir).catch(() => null);
      if (!files) { // a drive that is not there just now, or a folder that was moved
        if (!this.gone.has(dir)) this.gone.set(dir, performance.now());
        if (performance.now() - this.gone.get(dir) >= (this.times.gone ?? GONE_MS)) for (const r of rules) if (!r.why) this.on.gone?.(r);
        continue;
      }
      this.gone.delete(dir);
      for (const r of rules) if (r.away) this.on.back?.(r);
      const known = this.store.folders[dir];
      if (!known) {
        this.store.folders[dir] = files.filter((f) => !COMING.test(f.name)).map(print);
        this.store.save();
        continue;
      }
      const seen = new Set(known), now = [];
      for (const f of files) {
        const id = print(f);
        if (seen.has(id)) now.push(id);
        else if (f.dir || f.link) now.push(id);
        else if (this.whole(f) && (await this.readable(f))) {
          now.push(id);
          if (this.may(id)) this.on.file(f.file, id, rules);
        }
      }
      if (now.length !== known.length || now.some((id) => !seen.has(id))) {
        this.store.folders[dir] = now;
        this.store.save();
      }
    }
    for (const [file] of this.growing) if (!folders.has(path.dirname(file))) this.growing.delete(file), this.shut.delete(file);
  }
  /** Whether a file has arrived in one piece. */
  whole(f) {
    if (COMING.test(f.name)) return false;
    const was = this.growing.get(f.file), still = this.times.still ?? STILL_MS;
    if (!was || was.size !== f.size || was.time !== f.time) this.growing.set(f.file, { size: f.size, time: f.time, since: performance.now() }); // not by the clock, which may be set back meanwhile
    else if (performance.now() - was.since >= still && (f.size > 0 || performance.now() - was.since > still * 8)) {
      this.growing.delete(f.file);
      return true;
    }
    const t = setTimeout(() => (this.looks.delete(t), !this.stopped && this.look()), still + 50);
    this.looks.add(t);
    t.unref?.();
    return false;
  }
  /** A scanner or an editor may let nobody read it yet. Then it would look empty, so it is not taken up before it can be read. */
  async readable({ file, size, time }) {
    try {
      await (await fs.promises.open(file, 'r')).close();
    } catch (e) {
      if (HELD.has(e.code)) {
        const since = this.shut.get(file) ?? performance.now();
        this.shut.set(file, since);
        if (performance.now() - since < SHUT_MS) return this.growing.set(file, { size, time, since: -Infinity }), false;
      }
    }
    this.shut.delete(file);
    return true;
  }
  deafen(w) {
    clearTimeout(w.soon);
    w.close();
  }
  listen(dir) {
    if (this.stopped || this.ears.has(dir)) return; // a look that was under way at the end opens nothing any more
    try {
      const w = fs.watch(dir, () => {
        clearTimeout(w.soon);
        w.soon = setTimeout(() => !this.stopped && this.look(), 200);
      });
      w.on('error', () => (this.deafen(w), this.ears.delete(dir))); // the regular look goes on
      this.ears.set(dir, w);
    } catch {}
  }

  // --- programs -----------------------------------------------------------------------------------
  there(rule) {
    return !!findWindow(this.input.listWindows(), rule.trigger.app, true);
  }
  programs() {
    for (const r of this.of('app')) {
      const now = this.there(r), was = this.open.get(r.id);
      if (was === undefined) this.open.set(r.id, now);
      else if (now === was) this.missed.delete(r.id);
      else if (!now && !this.missed.has(r.id)) this.missed.set(r.id, true); // a window may be gone for a moment while another opens
      else {
        this.missed.delete(r.id);
        this.open.set(r.id, now);
        if (now === (r.trigger.what === 'opens')) this.on.app(r);
      }
    }
  }

  // --- mail ---------------------------------------------------------------------------------------
  async mails() {
    const box = this.mail?.();
    if (!box || this.posting) return;
    this.posting = true;
    try {
      for (const r of this.of('mail')) {
        const { mails } = await box.list(r.trigger.from ? { from: r.trigger.from } : {}, { count: MAILS }), known = this.store.mails[r.id];
        this.store.mails[r.id] = [...new Set([...mails.map((m) => String(m.key)), ...(known || [])])].slice(0, KEPT);
        this.store.save();
        if (known) for (const m of mails.filter((x) => !known.includes(String(x.key))).reverse()) this.on.mail(r, await box.read(m.n).catch(() => m));
      }
    } catch (e) {
      console.error('Rules, mail:', e.message); // the connections page tells of it
    } finally {
      this.posting = false;
    }
  }
}

module.exports = { Watch, COMING, sleep, print };
