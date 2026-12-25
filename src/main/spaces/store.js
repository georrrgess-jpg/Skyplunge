'use strict';
// The setups that the user has saved, in a file of their own on this PC. Whatever is
// in that file is looked at again when it is read: it says what is to be started.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { randomUUID } = require('crypto');
const { writeSync } = require('../safe-file');
const { norm, closest } = require('../names');
const { cleanUrl } = require('./safe');

const MOST = 40; // setups
const MOST_ITEMS = 40; // windows of one
const MOST_TABS = 60; // of one window
const KINDS = new Set(['program', 'browser', 'folder', 'file']);
const STATES = new Set(['normal', 'max', 'min']);

const str = (v, most = 300) => (typeof v === 'string' ? v.replace(/[\x00-\x1f]/g, ' ').slice(0, most) : '');
const num = (v) => (Number.isFinite(v) ? Math.round(v) : 0);
const box = (r) => (r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0 ? { x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h) } : null);
/** "school", from "My School setup." */
const tidyName = (s) => str(s, 60).replace(/\s+/g, ' ').trim().replace(/^["“'](.*)["”']$/, '$1').replace(/[.!?,\s]+$/, '');
const keyOf = (name) => norm(tidyName(name).replace(/^(?:my|the|our) /i, '').replace(/ (?:set-?up|workspace|layout)$/i, ''));
/** Folders of Windows itself, such as “This PC”, have a number for a path. */
const isPath = (p) => typeof p === 'string' && p.length < 1000 && !/[\x00-\x1f"]/.test(p) && (path.isAbsolute(p) || /^[a-z]:\\/i.test(p) || /^::\{[0-9a-f-]+\}(?:\\::\{[0-9a-f-]+\})*$/i.test(p));

function item(raw, screens) {
  if (!raw || !KINDS.has(raw.kind)) return null;
  const at = box(raw.at);
  const out = {
    id: str(raw.id, 40) || randomUUID().slice(0, 8), kind: raw.kind, name: str(raw.name, 80), exe: str(raw.exe, 80).toLowerCase(), title: str(raw.title),
    screen: Math.min(Math.max(0, num(raw.screen)), Math.max(0, screens.length - 1)), at, state: STATES.has(raw.state) ? raw.state : 'normal', ...(raw.front === true ? { front: true } : {}),
  };
  if (/\.exe$/i.test(raw.path || '') && isPath(raw.path)) out.path = raw.path;
  if (raw.file && isPath(raw.file)) out.file = raw.file;
  if (raw.kind === 'browser') {
    out.tabs = (Array.isArray(raw.tabs) ? raw.tabs : []).slice(0, MOST_TABS).map((t) => ({ title: str(t?.title, 200), url: cleanUrl(t?.url) })).filter((t) => t.url);
    out.unseen = Math.max(0, num(raw.unseen));
    if (/^[\w .-]{1,60}$/.test(raw.profile || '')) out.profile = raw.profile;
  }
  if (['folder', 'file'].includes(raw.kind) && !out.file) return null;
  return out.name || out.exe ? out : null;
}

/** A setup as it may be used, or null when there is nothing to it. */
function setup(raw) {
  const name = tidyName(raw?.name);
  if (!name) return null;
  const screens = (Array.isArray(raw.screens) ? raw.screens : []).slice(0, 12).map((s) => box(s) && box(s.work) && { ...box(s), work: box(s.work), main: s.main === true }).filter(Boolean);
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, MOST_ITEMS).map((i) => item(i, screens)).filter(Boolean);
  const music = raw.music && str(raw.music.name, 80) ? { id: num(raw.music.id), name: str(raw.music.name, 80) } : null;
  return { id: str(raw.id, 40) || randomUUID(), name, made: num(raw.made) || Date.now(), changed: num(raw.changed) || Date.now(), used: num(raw.used), screens, items, music };
}

class Store extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.items = [];
    this.gone = []; // what was deleted or changed since Bob was started: { was, at }
    let saved = null;
    try {
      saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
    if (Array.isArray(saved?.setups)) this.items = saved.setups.map(setup).filter(Boolean).slice(0, MOST);
  }

  save() {
    writeSync(this.file, JSON.stringify({ format: 1, setups: this.items }, null, 1));
    this.emit('change');
  }

  get(id) {
    return this.items.find((s) => s.id === id) || null;
  }

  /** By the name as it was said. @param loose also one that sounds like it */
  find(name, loose = true) {
    const key = keyOf(name);
    if (!key) return null;
    const exact = this.items.find((s) => keyOf(s.name) === key);
    if (exact || !loose) return exact || null;
    const near = key.length > 3 && closest(key, this.items, { nameOf: (s) => [keyOf(s.name)] });
    return near && !near.rival ? near.item : null;
  }

  /** Keeps a setup under its name. One that has the name already makes way, and can be had back. */
  put(name, what) {
    const old = this.find(name, false);
    const made = setup({ ...what, name: old?.name || name, id: old?.id, made: old?.made, used: old?.used, changed: Date.now() });
    if (!made) throw new Error('A setup needs a name.');
    if (!old && this.items.length >= MOST) throw new Error(`You have ${MOST} setups already. Delete one first.`);
    this.keep(old);
    if (old) this.items[this.items.indexOf(old)] = made;
    else this.items.unshift(made);
    this.save();
    return made;
  }

  /** Changes one of them. */
  edit(id, patch) {
    const at = this.items.findIndex((s) => s.id === id);
    if (at < 0) return null;
    const next = setup({ ...this.items[at], ...patch, changed: Date.now() });
    if (!next) return null;
    this.keep(this.items[at]);
    this.items[at] = next;
    this.save();
    return next;
  }

  rename(id, name) {
    const other = this.find(name, false);
    if (other && other.id !== id) throw new Error(`You have a setup called ${other.name} already.`);
    if (!keyOf(name)) throw new Error('A setup needs a name.');
    return this.edit(id, { name: tidyName(name) });
  }

  used(id) {
    const s = this.get(id);
    if (s) (s.used = Date.now()), this.save();
  }

  remove(id) {
    const s = this.get(id);
    if (!s) return null;
    this.keep(s);
    this.items = this.items.filter((x) => x !== s);
    this.save();
    this.emit('removed', structuredClone(s));
    return s;
  }

  /** Puts one back that was deleted, also after a new start. */
  bring(was) {
    const s = setup(was);
    if (!s || this.get(s.id)) return null;
    if (this.find(s.name, false)) s.name = `${s.name} (before)`;
    this.items.unshift(s);
    this.save();
    return s;
  }

  keep(was) {
    if (was) this.gone = [...this.gone, { was: structuredClone(was), at: Date.now() }].slice(-20);
  }

  /** Brings the setup back as it was before the last change to it. */
  restore(id) {
    const at = this.gone.findLastIndex((g) => g.was.id === id);
    if (at < 0) return null;
    const [{ was }] = this.gone.splice(at, 1), here = this.items.findIndex((s) => s.id === id);
    if (here >= 0) this.items[here] = was;
    else {
      const twin = this.find(was.name, false);
      if (twin) was.name = `${was.name} (before)`;
      this.items.unshift(was);
    }
    this.save();
    return was;
  }
}

module.exports = { Store, setup, tidyName, keyOf };
