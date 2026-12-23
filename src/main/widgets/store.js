'use strict';
// The widgets on the user's screen, and those they have put away, in a file that survives a crash.
//
// A widget: { id, kind, title, look, place, folded, open, used, data }
//   look    see ./look
//   place   { screen: { id, bounds }, h: 'l' | 'r', x, v: 't' | 'b', y } from the nearest corner, { corner: 'top left' }, or null
//   tucked  put away together with all the others, by "hide my widgets"
//   open    whether it is on the screen. One that is put away is kept, so that "show my shopping list" brings it back
//   data    by kind:
//     list       { items: [{ id, text, done }], daily, day }          daily: the ticks go every night
//     stopwatch  { from, sum, laps: [ms] }                            from: when it was last started, or 0
//     focus      { goal, work, rest, rounds, round, phase, ends, left, minutes: { day: n } }
//     countdown  { at, whole }                                        whole: a day, not a time of day
//     note       { text }
//     counter    { rows: [{ name, n }], goal, unit, daily, day }
//     habits     { rows: [{ id, name, days: ['2026-12-21'] }] }
//     clock      { zones: [{ name, zone }] }
//     pick       { mode: 'coin' | 'dice' | 'choice', options, result, at }
//     timer, day, score, music: what they show comes from elsewhere and is not kept
const EventEmitter = require('events');
const fs = require('fs');
const { writeSync } = require('../safe-file');
const { dayKey } = require('../tasks/when');
const look = require('./look');

const KINDS = ['list', 'timer', 'stopwatch', 'focus', 'countdown', 'note', 'counter', 'habits', 'clock', 'pick', 'day', 'score', 'music'];
const LIVE = new Set(['timer', 'pick', 'score', 'music']); // nothing of these is kept
const MOST = 60, ITEMS = 200, SAVE_MS = 400, DAYS = 60;

const line = (s, n) => String(s ?? '').replace(/(?![\n\t])[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (n, lo, hi, otherwise = 0) => (Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : otherwise);
const some = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []);
let count = 0;
const newId = (letter) => `${letter}${Date.now().toString(36)}${(count++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 5)}`;
const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s);

const NAMES = { list: 'Checklist', stopwatch: 'Stopwatch', focus: 'Focus', countdown: 'Countdown', note: 'Note', counter: 'Counter', habits: 'Habits', clock: 'Clock', pick: 'Decider', day: 'Today', timer: 'Timer', score: 'Score', music: 'Now playing' };

/** What a kind keeps, made sound. */
const DATA = {
  list: (d) => ({
    items: some(d.items, ITEMS).map((i) => (typeof i === 'string' ? { text: i } : i || {})).map((i) => ({ id: /^i\w{4,20}$/.test(i.id) ? i.id : newId('i'), text: line(i.text, 200), done: num(i.done === true ? Date.now() : i.done, 0, 1e14) })).filter((i) => i.text),
    daily: !!d.daily, day: isDay(d.day) ? d.day : '', made: isDay(d.made) ? d.made : '',
  }),
  stopwatch: (d) => ({ from: num(d.from, 0, 1e14), sum: num(d.sum, 0, 1e12), laps: some(d.laps, 200).map((n) => num(n, 0, 1e12)) }),
  focus: (d) => ({
    goal: line(d.goal, 120), work: num(d.work, 1, 240, 25), rest: num(d.rest, 0, 60, 5), rounds: num(d.rounds, 1, 12, 4), round: num(d.round, 1, 12, 1),
    phase: ['work', 'rest', 'done'].includes(d.phase) ? d.phase : 'work', ends: num(d.ends, 0, 1e14), left: num(d.left, 0, 1e9),
    minutes: Object.fromEntries(Object.entries(d.minutes || {}).filter(([k, v]) => isDay(k) && v > 0).slice(-DAYS)),
  }),
  countdown: (d) => ({ at: num(d.at, 0, 1e14), whole: !!d.whole }),
  note: (d) => ({ text: String(d.text ?? '').replace(/(?![\n\t])[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').slice(0, 4000) }),
  counter: (d) => ({ rows: some(d.rows, 8).map((r) => ({ name: line(r?.name, 40), n: num(r?.n, -99999, 99999) })), goal: num(d.goal, 0, 9999), unit: line(d.unit, 30), daily: !!d.daily, day: isDay(d.day) ? d.day : '' }),
  habits: (d) => ({ rows: some(d.rows, 12).map((r) => ({ id: /^h\w{4,20}$/.test(r?.id) ? r.id : newId('h'), name: line(r?.name, 40), days: some([...new Set(some(r?.days, 1000))].filter(isDay).sort().slice(-370), 370) })).filter((r) => r.name) }),
  clock: (d) => ({ zones: some(d.zones, 6).map((z) => ({ name: line(z?.name, 40), zone: /^[\w+/-]{0,40}$/.test(z?.zone || '') ? z.zone || '' : '' })) }),
  pick: (d) => ({ mode: ['coin', 'dice', 'choice'].includes(d.mode) ? d.mode : 'choice', options: some(d.options, 24).map((o) => line(o, 60)), result: some([].concat(d.result ?? []), 6).map((r) => (typeof r === 'number' ? r : line(r, 60))), sides: num(d.sides, 2, 100, 6), at: num(d.at, 0, 1e14) }),
};

const CORNER = /^(?:top|bottom|middle) (?:left|right|middle)$/;
function placed(p) {
  if (!p || typeof p !== 'object') return null;
  if (CORNER.test(p.corner)) return { corner: p.corner, ...(p.screen ? { screen: p.screen } : {}) };
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  return { screen: p.screen || null, h: p.h === 'r' ? 'r' : 'l', x: Math.round(p.x), v: p.v === 'b' ? 'b' : 't', y: Math.round(p.y), ...(p.auto ? { auto: true } : {}) };
}

/** A widget as it may be, or null when there is nothing to show. */
function sound(w) {
  if (!KINDS.includes(w?.kind)) return null;
  const data = DATA[w.kind] ? DATA[w.kind](w.data || {}) : w.data || {};
  if (w.kind === 'counter' && !data.rows.length) data.rows.push({ name: '', n: 0 });
  if (w.kind === 'countdown' && !data.at) return null;
  return {
    id: /^w\w{4,24}$/.test(w.id) ? w.id : newId('w'), kind: w.kind, title: line(w.title, 80) || NAMES[w.kind], look: look.sound(w.look), place: placed(w.place),
    folded: !!w.folded, open: w.open !== false, tucked: w.open === false && !!w.tucked, used: num(w.used, 0, 1e14, 0) || Date.now(), key: line(w.key, 60), foreign: !!w.foreign, data,
  };
}

/** Events: change(why) */
class Store extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, now, items: [], base: look.sound({}), gone: [] });
    let kept = null;
    try {
      kept = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      // One that cannot be read is set aside, not written over.
      if (e.code !== 'ENOENT') {
        try {
          fs.copyFileSync(file, `${file}.broken`);
        } catch {}
      }
    }
    if (kept) {
      this.base = look.sound(kept.base);
      this.items = some(kept.items, MOST).map(sound).filter((w) => w && !LIVE.has(w.kind));
    }
    this.fresh();
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, JSON.stringify({ base: this.base, items: this.items.filter((w) => !LIVE.has(w.kind)) }));
    } catch (e) {
      console.error('Could not save the widgets:', e.message);
    }
  }
  flush() {
    if (this.timer) this.save();
  }
  changed(why = '') {
    if (!this.timer) (this.timer = setTimeout(() => this.save(), SAVE_MS)).unref?.();
    this.emit('change', why);
  }

  get(id) {
    return this.items.find((w) => w.id === id) || null;
  }
  shown() {
    return this.items.filter((w) => w.open);
  }
  of(kind) {
    return this.items.filter((w) => w.kind === kind);
  }

  add({ kind, title, data, look: own = {}, place = null, key = '', foreign = false }) {
    const w = sound({ kind, title, data, look: look.change(this.base, own), place, key, foreign, used: this.now() });
    if (!w) return null;
    if (['list', 'counter'].includes(kind)) w.data.day ||= dayKey(new Date(this.now()));
    this.items.push(w);
    // The oldest that were put away make room.
    while (this.items.length > MOST) {
      const old = this.items.filter((x) => !x.open && x !== w).sort((a, b) => a.used - b.used)[0] || this.items[0];
      this.items = this.items.filter((x) => x !== old);
    }
    this.changed();
    return w;
  }

  /** @param patch any of title, look (changes), place, folded, open, data (whole parts of it) */
  edit(id, patch) {
    const w = this.get(id);
    if (!w) return null;
    const next = sound({ ...w, ...patch, look: patch.look ? look.change(w.look, patch.look) : w.look, data: patch.data ? { ...w.data, ...patch.data } : w.data });
    if (!next) return null;
    Object.assign(w, next, { used: this.now() });
    this.changed();
    return w;
  }

  /** Off for good, though for a while it can be brought back. */
  remove(...ids) {
    const out = this.items.filter((w) => ids.includes(w.id));
    if (!out.length) return [];
    this.items = this.items.filter((w) => !ids.includes(w.id));
    this.gone.push({ at: this.now(), items: out.filter((w) => !LIVE.has(w.kind)) });
    this.gone = this.gone.filter((g) => g.items.length).slice(-10);
    this.changed();
    return out;
  }
  /** Brings back what was removed last. */
  restore(id = '') {
    const at = id ? this.gone.findLastIndex((g) => g.items.some((w) => w.id === id)) : this.gone.length - 1;
    const [last] = at < 0 ? [] : this.gone.splice(at, 1);
    if (!last) return [];
    const back = last.items.filter((w) => !this.get(w.id));
    back.forEach((w) => (w.open = true));
    this.items.push(...back);
    this.changed();
    return back;
  }

  /** How everything is just now, for takeBack(). */
  kept() {
    return structuredClone(this.items.filter((w) => !LIVE.has(w.kind)));
  }
  /** @param was from kept(). @returns whether anything had changed since */
  takeBack(was) {
    const old = new Map(was.map((w) => [w.id, w])), same = (a, b) => JSON.stringify({ ...a, used: 0 }) === JSON.stringify({ ...b, used: 0 });
    let n = 0;
    this.remove(...this.items.filter((w) => !LIVE.has(w.kind) && !old.has(w.id) && ++n).map((w) => w.id));
    for (const w of was) {
      const now = this.get(w.id);
      if (now && same(now, w)) continue;
      n++;
      if (now) Object.assign(now, { tucked: false }, w);
      else this.items.push(w);
    }
    if (n) this.changed();
    return n > 0;
  }

  /** All out of the way for now, and back as they were. */
  hide(on = true) {
    if (on) this.items.forEach((w) => w.open && Object.assign(w, { open: false, tucked: true }));
    else {
      const tucked = this.items.filter((w) => w.tucked);
      (tucked.length ? tucked : this.items).forEach((w) => Object.assign(w, { open: true, tucked: false }));
    }
    this.changed();
  }
  get hidden() {
    return this.items.some((w) => w.tucked);
  }
  setBase(patch) {
    this.base = look.change(this.base, patch);
    this.changed();
  }

  // --- lists --------------------------------------------------------------------------
  put(id, texts, { first = false } = {}) {
    const w = this.get(id);
    if (w?.kind !== 'list') return [];
    const has = new Set(w.data.items.filter((i) => !i.done).map((i) => i.text.toLowerCase()));
    const items = DATA.list({ items: texts }).items.filter((i) => !has.has(i.text.toLowerCase()) && has.add(i.text.toLowerCase()));
    // One that is already ticked and wanted once more is opened again instead of standing there twice.
    const again = items.filter((i) => w.data.items.some((o) => o.done && o.text.toLowerCase() === i.text.toLowerCase()));
    for (const i of again) w.data.items.find((o) => o.done && o.text.toLowerCase() === i.text.toLowerCase()).done = 0;
    const added = items.filter((i) => !again.includes(i));
    this.edit(id, { data: { items: first ? [...added, ...w.data.items] : [...w.data.items, ...added] } });
    return items;
  }
  tick(id, ids, done = true) {
    const w = this.get(id);
    if (w?.kind !== 'list') return;
    for (const i of w.data.items) if (ids.includes(i.id)) i.done = done ? i.done || this.now() : 0;
    w.used = this.now();
    this.changed();
  }
  drop(id, ids) {
    const w = this.get(id);
    if (w?.kind !== 'list') return;
    this.edit(id, { data: { items: w.data.items.filter((i) => !ids.includes(i.id)) } });
  }
  move(id, item, before) {
    const w = this.get(id), it = w?.kind === 'list' && w.data.items.find((i) => i.id === item);
    if (!it || item === before) return;
    const rest = w.data.items.filter((i) => i !== it), at = rest.findIndex((i) => i.id === before);
    rest.splice(at < 0 ? rest.length : at, 0, it);
    this.edit(id, { data: { items: rest } });
  }

  // --- counting -------------------------------------------------------------------------
  count(id, row, by, { to = null } = {}) {
    const w = this.get(id), r = w?.kind === 'counter' && w.data.rows[row];
    if (!r) return null;
    r.n = num(to ?? r.n + by, -99999, 99999);
    w.used = this.now();
    this.changed();
    return r.n;
  }
  habit(id, row, day = dayKey(new Date(this.now())), on = null) {
    const w = this.get(id), r = w?.kind === 'habits' && w.data.rows.find((x) => x.id === row);
    if (!r || !isDay(day)) return null;
    const has = r.days.includes(day), want = on ?? !has;
    if (want !== has) r.days = want ? [...r.days, day].sort() : r.days.filter((d) => d !== day);
    w.used = this.now();
    this.changed();
    return want;
  }

  // --- the stopwatch ----------------------------------------------------------------------
  watch(id, how) {
    const w = this.get(id);
    if (w?.kind !== 'stopwatch') return null;
    const d = w.data, now = this.now(), total = d.sum + (d.from ? now - d.from : 0);
    if (how === 'start' && !d.from) d.from = now;
    else if (how === 'stop' && d.from) Object.assign(d, { sum: total, from: 0 });
    else if (how === 'reset') Object.assign(d, { sum: 0, from: d.from ? now : 0, laps: [] });
    else if (how === 'zero') Object.assign(d, { sum: 0, from: 0, laps: [] });
    else if (how === 'lap' && total) d.laps.push(total);
    w.used = now;
    this.changed();
    return total;
  }

  /** A new day: what is daily starts afresh. */
  fresh() {
    const day = dayKey(new Date(this.now()));
    let any = false;
    for (const { kind, data: d } of this.items) {
      if (!['list', 'counter'].includes(kind) || d.day === day) continue;
      if (d.daily && d.day) {
        if (kind === 'list') d.items.forEach((i) => (i.done = 0));
        else d.rows.forEach((r) => (r.n = 0));
        any = true;
      }
      d.day = day;
    }
    if (any) this.changed();
    return any;
  }
}

module.exports = { Store, KINDS, LIVE, NAMES, line, sound };
