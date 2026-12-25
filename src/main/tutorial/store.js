'use strict';
// The tutorials, each in a folder of its own beside the settings: tutorial.json and its pictures.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { writeSync } = require('../safe-file');

const GONE = '.gone', ID = /^t[a-z0-9]{6,30}$/, PICTURE = /^[a-z0-9]{4,20}\.jpg$/;

class Tutorials {
  constructor(dir) {
    this.dir = dir;
    this.items = new Map();
    let names = [];
    try {
      names = fs.readdirSync(dir);
    } catch {}
    for (const name of names) {
      // What was deleted before Bob was closed cannot be brought back any more.
      if (name.endsWith(GONE)) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
      else if (ID.test(name)) this.read(name);
    }
  }

  read(id) {
    try {
      const t = JSON.parse(fs.readFileSync(path.join(this.dir, id, 'tutorial.json'), 'utf8'));
      if (typeof t.title !== 'string' || !Array.isArray(t.steps)) return;
      t.steps = t.steps.filter((s) => s && typeof s.title === 'string' && (!s.pic || PICTURE.test(s.pic)));
      this.items.set(id, { ...t, id });
    } catch {}
  }

  list() {
    return [...this.items.values()].sort((a, b) => b.made - a.made);
  }
  get(id) {
    const t = this.items.get(id);
    if (!t) throw new Error('This tutorial is no longer there.');
    return t;
  }

  /** @param pictures the picture of each step, or null */
  add(t, pictures) {
    const id = `t${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`, dir = path.join(this.dir, id);
    try {
      fs.mkdirSync(dir, { recursive: true });
      const steps = t.steps.map((s, i) => {
        const pic = pictures[i] ? this.put(id, pictures[i].jpeg) : '';
        return { ...s, id: `s${i + 1}`, pic, w: pictures[i]?.w || 0, h: pictures[i]?.h || 0 };
      });
      const made = { ...t, id, made: Date.now(), steps };
      this.save(made);
      this.items.set(id, made);
      return made;
    } catch (e) {
      fs.rmSync(dir, { recursive: true, force: true }); // half a tutorial helps nobody
      throw e.code === 'ENOSPC' ? new Error('Your disk is full, so I couldn’t keep the tutorial. Make some room and do it once more.') : e;
    }
  }

  put(id, jpeg) {
    const name = `${crypto.randomBytes(5).toString('hex')}.jpg`;
    fs.writeFileSync(path.join(this.dir, id, name), jpeg, { mode: 0o600 });
    return name;
  }
  picture(id, name) {
    return PICTURE.test(name || '') ? path.join(this.dir, this.get(id).id, name) : '';
  }
  /** The covered picture takes the place of the one before, which is gone for good. */
  paint(id, name, jpeg) {
    fs.writeFileSync(this.picture(id, name), jpeg, { mode: 0o600 });
  }

  save(t) {
    writeSync(path.join(this.dir, t.id, 'tutorial.json'), JSON.stringify(t, null, 1));
  }

  remove(id) {
    const t = this.get(id), dir = path.join(this.dir, id);
    fs.renameSync(dir, dir + GONE);
    this.items.delete(id);
    this.last = t;
  }
  putBack() {
    const { last: t } = this, dir = t && path.join(this.dir, t.id);
    if (!t) return;
    fs.renameSync(dir + GONE, dir);
    this.items.set(t.id, t);
    this.last = null;
  }
}

module.exports = { Tutorials };
