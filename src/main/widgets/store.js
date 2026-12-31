'use strict';
// The widgets on the user's screen, and those they have put away, in a file that survives a crash.
//
// A widget: { id, kind, title, look, place, folded, open, used, data }
//   look    see ./look
//   place   { screen: { id, bounds }, h: 'l' | 'r', x, v: 't' | 'b', y } from the nearest corner, { corner: 'top left' }, or null
//   tucked  put away together with all the others, by "hide my widgets"
//   away    { monitor: place } where it stands on the other monitors it has been on, for when its own is unplugged
//   fit     { scale } or { width, height } when they pulled it to a size of its own
//   open    whether it is on the screen. One that is put away is kept, so that "show my shopping list" brings it back
//   data    by kind:
//     list       { items: [{ id, text, done }], daily, day }          daily: the ticks go every night
//     stopwatch  { from, sum, laps: [ms] }                            from: when it was last started, or 0
//     focus      { goal, work, rest, long, rounds, round, phase, ends, left, minutes: { day: n }, mode }   in minutes. long: the break after every fourth round.
//                mode 'interval' for sport and for a timer that comes round again and again (99 rounds, no rest)
//     countdown  { at, whole, from }                                  whole: a day, not a time of day. from: when they began to count
//     note       { text }
//     counter    { rows: [{ name, n }], goal, unit, daily, day }
//     habits     { rows: [{ id, name, days: ['2026-12-21'] }] }
//     clock      { zones: [{ name, zone }] }
//     pick       { mode: 'coin' | 'dice' | 'choice', options, result, at, stay }                           stay: it was asked for as a thing of its own and is kept
//     progress   { value, goal, unit }
//     table      { cols: [text], rows: [[text]], week }                                                   week: the first column holds the times
//     cards      { cards: [{ id, front, back, box }], at, turned }                                        box: how well it is known, 0 to 3
//     clips      { pins: [text] }                                     what was copied lately is in ./copied and never kept
//     convert    { group, from, to, value }                           see ./units
//     month      { at: '2026-12' or '' for this one }
//     pc, timer, day, score, music, weather: what they show comes from elsewhere and is not kept
const EventEmitter = require('events');
const { read, writeSync } = require('../safe-file');
const { dayKey } = require('../tasks/when');
const look = require('./look');

const KINDS = ['list', 'timer', 'stopwatch', 'focus', 'countdown', 'note', 'counter', 'habits', 'clock', 'pick', 'day', 'score', 'music', 'progress', 'table', 'cards', 'weather', 'clips', 'convert', 'pc', 'month', 'quick'];
const LIVE = new Set(['timer', 'pick', 'score', 'music', 'weather']); // nothing of these is kept
const passing = (w) => LIVE.has(w.kind) && !w.data?.stay;
const MOST = 60, ITEMS = 200, SAVE_MS = 400, DAYS = 60;

const line = (s, n) => String(s ?? '').replace(/(?![\n\t])[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (n, lo, hi, otherwise = 0) => (Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : otherwise);
const some = (list, n) => (Array.isArray(list) ? list.slice(0, n) : []);
let count = 0;
const newId = (letter) => `${letter}${Date.now().toString(36)}${(count++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 5)}`;
const isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s);

const NAMES = { list: 'Checklist', stopwatch: 'Stopwatch', focus: 'Focus', countdown: 'Countdown', note: 'Note', counter: 'Counter', habits: 'Habits', clock: 'Clock', pick: 'Decider', day: 'Today', timer: 'Timer', score: 'Score', music: 'Now playing', progress: 'Progress', table: 'Table', cards: 'Flashcards', weather: 'Weather', clips: 'Copied', convert: 'Converter', pc: 'This PC', month: 'Calendar', quick: 'Desktop tools' };

/** What a kind keeps, made sound. */
const DATA = {
  quick: (d) => ({ pins: require('../daily/desktop').preferences(d).pins }),
  list: (d) => ({
    items: some(d.items, ITEMS).map((i) => (typeof i === 'string' ? { text: i } : i || {})).map((i) => ({ id: /^i\w{4,20}$/.test(i.id) ? i.id : newId('i'), text: line(i.text, 200), done: num(i.done === true ? Date.now() : i.done, 0, 1e14) })).filter((i) => i.text),
    daily: !!d.daily, ...(d.apart ? { apart: true } : {}), day: isDay(d.day) ? d.day : '', made: isDay(d.made) ? d.made : '',
  }),
  stopwatch: (d) => ({ from: num(d.from, 0, 1e14), sum: num(d.sum, 0, 1e12), laps: some(d.laps, 200).map((n) => num(n, 0, 1e12)) }),
  focus: (d) => ({
    goal: line(d.goal, 120), work: num(d.work, 1 / 60, 1440, 25), rest: num(d.rest, 0, 60, 5), long: num(d.long, 0, 60, 0), rounds: num(d.rounds, 1, 99, 4), round: num(d.round, 1, 99, 1), mode: d.mode === 'interval' ? 'interval' : '',
    phase: ['work', 'rest', 'done'].includes(d.phase) ? d.phase : 'work', ends: num(d.ends, 0, 1e14), left: num(d.left, 0, 1e9),
    minutes: Object.fromEntries(Object.entries(d.minutes || {}).filter(([k, v]) => isDay(k) && v > 0).slice(-DAYS)),
  }),
  countdown: (d) => ({ at: num(d.at, 0, 1e14), whole: !!d.whole, from: num(d.from, 0, 1e14) }),
  note: (d) => ({ text: String(d.text ?? '').replace(/(?![\n\t])[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').slice(0, 4000) }),
  counter: (d) => ({ rows: some(d.rows, 8).map((r) => ({ name: line(r?.name, 40), n: num(r?.n, -99999, 99999) })), goal: num(d.goal, 0, 9999), unit: line(d.unit, 30), daily: !!d.daily, day: isDay(d.day) ? d.day : '' }),
  habits: (d) => ({ rows: some(d.rows, 12).map((r) => ({ id: /^h\w{4,20}$/.test(r?.id) ? r.id : newId('h'), name: line(r?.name, 40), days: some([...new Set(some(r?.days, 1000))].filter(isDay).sort().slice(-370), 370) })).filter((r) => r.name) }),
  clock: (d) => ({ zones: some(d.zones, 6).map((z) => ({ name: line(z?.name, 40), zone: /^[\w+/-]{0,40}$/.test(z?.zone || '') ? z.zone || '' : '' })) }),
  pick: (d) => ({ mode: ['coin', 'dice', 'choice'].includes(d.mode) ? d.mode : 'choice', options: some(d.options, 24).map((o) => line(o, 60)), result: some([].concat(d.result ?? []), 6).map((r) => (typeof r === 'number' ? r : line(r, 60))), sides: num(d.sides, 2, 100, 6), at: num(d.at, 0, 1e14), ...(d.stay ? { stay: true, n: num(d.n, 1, 6, 1) } : {}) }),
  progress: (d) => {
    const goal = num(d.goal, 1, 1e6, 100);
    return { value: num(d.value, 0, goal), goal, unit: line(d.unit, 30) };
  },
  table: (d) => {
    const cols = some(d.cols, 8).map((c) => line(c, 40)), wide = Math.max(1, cols.length);
    return { cols: cols.length ? cols : [''], rows: some(d.rows, 40).map((r) => Array.from({ length: wide }, (_, i) => line(r?.[i], 80))), week: !!d.week };
  },
  clips: (d) => ({ pins: some([...new Set(some(d.pins, 20).map((t) => String(t ?? '').slice(0, 5000)))].filter((t) => t.trim()), 12) }),
  convert: (d) => ({ group: line(d.group, 20) || 'length', from: line(d.from, 20), to: line(d.to, 20), value: num(d.value, -1e12, 1e12, 1) }),
  month: (d) => ({ at: /^\d{4}-\d\d$/.test(d.at) ? d.at : '' }),
  pc: () => ({}),
  cards: (d) => {
    const cards = some(d.cards, 100).map((c) => ({ id: /^c\w{4,20}$/.test(c?.id) ? c.id : newId('c'), front: line(c?.front, 240), back: line(c?.back, 240), box: num(c?.box, 0, 3) })).filter((c) => c.front || c.back);
    return { cards, at: num(d.at, 0, Math.max(0, cards.length - 1)), turned: !!d.turned };
  },
};

const CORNER = /^(?:top|bottom|middle) (?:left|right|middle)$/;
function placed(p) {
  if (!p || typeof p !== 'object') return null;
  if (CORNER.test(p.corner)) return { corner: p.corner, ...(p.screen ? { screen: p.screen } : {}) };
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return p.auto && p.screen ? { auto: true, screen: p.screen } : null; // wherever there is room on it
  return { screen: p.screen || null, h: p.h === 'r' ? 'r' : 'l', x: Math.round(p.x), v: p.v === 'b' ? 'b' : 't', y: Math.round(p.y), ...(p.auto ? { auto: true } : {}), ...(p.loose ? { loose: true } : {}) };
}

const SCALE = { s: 0.84, m: 1, l: 1.24, xl: 1.55 }; // as in widgets.css
/** The size they pulled it to, or null for the usual one. */
const fitted = (f) => (f?.scale > 0 ? { scale: num(f.scale, 0.7, 2.6, 1) } : f?.width > 0 ? { width: Math.round(num(f.width, 200, 900)), ...(f.height > 0 ? { height: Math.round(num(f.height, 100, 1200)) } : {}) } : null);
const elsewhere = (a) => Object.fromEntries(Object.entries(a || {}).map(([k, p]) => [k.slice(0, 40), placed(p)]).filter(([, p]) => p).slice(-6));

/** A widget as it may be, or null when there is nothing to show. */
function sound(w) {
  if (!KINDS.includes(w?.kind)) return null;
  const data = DATA[w.kind] ? DATA[w.kind](w.data || {}) : w.data || {};
  if (w.kind === 'counter' && !data.rows.length) data.rows.push({ name: '', n: 0 });
  if (w.kind === 'countdown' && !data.at) return null;
  return {
    id: /^w\w{4,24}$/.test(w.id) ? w.id : newId('w'), kind: w.kind, title: line(w.title, 80) || NAMES[w.kind], look: look.sound(w.look), place: placed(w.place), away: elsewhere(w.away), fit: fitted(w.fit),
    folded: !!w.folded, open: w.open !== false, tucked: w.open === false && !!w.tucked, used: num(w.used, 0, 1e14, 0) || Date.now(), key: w.kind === 'quick' ? 'desktop-tools' : line(w.key, 60), foreign: !!w.foreign, data,
  };
}

/** Events: change(why) */
class Store extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, now, items: [], base: look.sound({}), gone: [] });
    const kept = read(file, { copy: true });
    if (kept) {
      this.base = look.sound(kept.base);
      this.items = some(kept.items, MOST).map(sound).filter((w) => w && !passing(w))
        .filter((w, i, all) => w.kind !== 'quick' || i === all.findIndex((x) => x.kind === 'quick'));
    }
    this.fresh();
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, JSON.stringify({ base: this.base, items: this.items.filter((w) => !passing(w)) }));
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
    if (kind === 'quick') {
      const existing = this.of(kind)[0];
      if (existing) return this.edit(existing.id, { open: true, folded: false, data });
      if (this.items.length >= MOST && this.items.every((w) => w.open)) return null;
    }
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

  /** @param patch any of title, look (changes), place, away, fit, folded, open, data (whole parts of it) */
  edit(id, patch) {
    const w = this.get(id);
    if (!w) return null;
    if (patch.look && 'size' in patch.look) patch = { fit: null, ...patch }; // "make it large" is a size as well
    const next = sound({ ...w, ...patch, look: patch.look ? look.change(w.look, patch.look) : w.look, data: patch.data ? { ...w.data, ...patch.data } : w.data });
    if (!next) return null;
    Object.assign(w, next, { used: this.now() });
    this.changed();
    return w;
  }

  /** One size up or down from what it is now, also when it was pulled to a size of its own. @param by 1, 2, -1 or one of the sizes by name */
  grow(id, by) {
    const w = this.get(id);
    if (!w) return null;
    if (typeof by !== 'number') return this.edit(id, { look: { size: by } });
    const wide = w.fit?.width ? w.fit : null, now = w.fit?.scale || SCALE[w.look.size] || 1, to = num(now * 1.26 ** by, 0.7, 2.6, 1);
    const named = Object.keys(SCALE).find((s) => Math.abs(SCALE[s] / to - 1) < 0.07);
    if (named) return this.edit(id, { look: { size: named }, fit: wide });
    return wide ? this.edit(id, { look: { size: by > 0 ? 'xl' : 's' }, fit: wide }) : this.edit(id, { fit: { scale: Math.round(to * 100) / 100 } });
  }

  /** Off for good, though for a while it can be brought back. */
  remove(...ids) {
    const out = this.items.filter((w) => ids.includes(w.id));
    if (!out.length) return [];
    this.items = this.items.filter((w) => !ids.includes(w.id));
    this.gone.push({ at: this.now(), items: out.filter((w) => !passing(w)) });
    this.gone = this.gone.filter((g) => g.items.length).slice(-10);
    this.changed();
    return out;
  }
  /** Brings back what was removed last. */
  restore(id = '') {
    const at = id ? this.gone.findLastIndex((g) => g.items.some((w) => w.id === id)) : this.gone.length - 1;
    const [last] = at < 0 ? [] : this.gone.splice(at, 1);
    if (!last) return [];
    const back = last.items.filter((w) => !this.get(w.id) && (w.kind !== 'quick' || !this.of('quick').length));
    back.forEach((w) => (w.open = true));
    this.items.push(...back);
    this.changed();
    return back;
  }

  /** How everything is just now, for takeBack(). */
  kept() {
    return structuredClone(this.items.filter((w) => !passing(w)));
  }
  /** @param was from kept(). @returns whether anything had changed since */
  takeBack(was) {
    const old = new Map(was.map((w) => [w.id, w])), same = (a, b) => JSON.stringify({ ...a, used: 0 }) === JSON.stringify({ ...b, used: 0 });
    let n = 0;
    this.remove(...this.items.filter((w) => !passing(w) && !old.has(w.id) && ++n).map((w) => w.id));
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

  // --- tables and cards -------------------------------------------------------------------
  /** Writes into a table. Row -1 holds the headings. */
  cell(id, row, col, text) {
    const w = this.get(id);
    if (w?.kind !== 'table' || !Number.isInteger(row) || !Number.isInteger(col) || col < 0 || col >= w.data.cols.length || row < -1 || row >= w.data.rows.length) return null;
    return this.edit(id, { data: row < 0 ? { cols: w.data.cols.map((c, i) => (i === col ? text : c)) } : { rows: w.data.rows.map((r, i) => (i === row ? r.map((c, j) => (j === col ? text : c)) : r)) } });
  }
  /** Learning: what was not known comes again soon, what was comes later, until all are known twice over. */
  card(id, how) {
    const w = this.get(id), c = w?.kind === 'cards' && w.data.cards[w.data.at];
    if (!c) return null;
    const { cards, at } = w.data;
    if (how === 'turn') return this.edit(id, { data: { turned: !w.data.turned } });
    if (how === 'back') return this.edit(id, { data: { at: (at + cards.length - 1) % cards.length, turned: false } });
    if (how === 'next') return this.edit(id, { data: { at: (at + 1) % cards.length, turned: false } });
    if (how === 'afresh') return this.edit(id, { data: { cards: cards.map((x) => ({ ...x, box: 0 })), at: 0, turned: false } });
    if (how !== 'knew' && how !== 'again') return null;
    const now = cards.map((x, i) => (i === at ? { ...x, box: how === 'knew' ? Math.min(3, x.box + 1) : 0 } : x));
    // The next that is known least, going round from here, but never the same one twice while there are others.
    const least = Math.min(...now.filter((_, i) => i !== at || now.length === 1).map((x) => x.box));
    const step = now.findIndex((_, i) => (i > 0 || now.length === 1) && now[(at + i) % now.length].box === least);
    return this.edit(id, { data: { cards: now, at: (at + Math.max(0, step)) % now.length, turned: false } });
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

module.exports = { Store, KINDS, LIVE, NAMES, line, sound, passing };
