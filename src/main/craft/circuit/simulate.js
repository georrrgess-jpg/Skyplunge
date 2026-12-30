'use strict';
// Runs a sketch against its circuit for the first seconds: a walker over the tree of ./cpp.js (or ./python.js) with a clock of
// its own, so five seconds take a moment. Pins are read through ./solve.js, so a button without a pull-up really gives nonsense
// here, and a voltage divider the right number. What it does not know ends it with `not: 'why'`; it never makes up a result.
//
//   simulate(circuit, { seconds }) => { ok, not, line, seconds, pins: { 13: [[t, volts, duty, hertz]] }, uses: Map pin -> Set of ways it is used,
//     serial: [{ t, text }], servo: { id: [[t, degrees]] }, screens: { id: [[t, 'text']] }, pixels: { id: [[t, [colours]]] }, states: [states for solve], inputs: ['what happened to the inputs'], hits }
const cpp = require('./cpp');
const { Electric } = require('./solve');
const { boardPin } = require('./parse');

const LIMIT = { seconds: 5, most: 30, wall: 20000, states: 160, log: 6000 };
const { NotKnown } = cpp;
class Over extends Error {}

const INT = { bool: [8, false], char: [8, true], i8: [8, true], u8: [8, false], i16: [16, true], u16: [16, false], i32: [32, true], u32: [32, false], i64: [53, true] };
const RANK = { bool: 0, char: 0, i8: 0, u8: 0, i16: 1, u16: 2, i32: 3, u32: 4, i64: 5, float: 6 };
const cut = { bool: (v) => (v ? 1 : 0), char: (v) => v << 24 >> 24, i8: (v) => v << 24 >> 24, u8: (v) => v & 255, i16: (v) => v << 16 >> 16, u16: (v) => v & 65535, i32: (v) => v | 0, u32: (v) => v >>> 0, i64: (v) => Math.trunc(v), float: Math.fround };
const whole = (v) => (Number.isFinite(v) ? Math.trunc(v) : 0);
/** A number as a value of that type; what is too large wraps round, as on the board. */
const as = (t, v) => { if (typeof v === 'string') return t === 'str' ? v : v.charCodeAt(0) || 0; if (t === 'float') return Math.fround(v); if (t === 'bool') return v ? 1 : 0; const w = whole(v); return cut[t] ? cut[t](Math.abs(w) > 2147483648 ? w % 4294967296 : w) : w; };

/** What a class of a library can do. Each is made with (rt, args) and has methods; `cost` in microseconds. */
const CLASSES = require('./libraries');

class Machine {
  constructor(c, { seconds, wall = LIMIT.wall } = {}) {
    this.c = c;
    this.b = c.board;
    this.e = new Electric(c);
    this.avr = this.b.cpu === 'avr';
    this.now = 0;
    this.end = 0;
    this.wall = Date.now() + wall;
    this.modes = {}; // pin -> { mode: 'out' | 'in' | 'pull' | 'down', drive, duty, hertz }
    this.inputs = {};
    this.outs = {};
    this.version = 0;
    this.seen = -1;
    this.log = { pins: {}, serial: [], servo: {}, screens: {}, pixels: {}, inputs: [], calls: [] };
    this.uses = new Map();
    this.states = new Map();
    this.isr = new Map();
    this.unwired = new Set();
    this.typed = [];
    this.line = '';
    this.sent = 0;
    this.seed = 1;
    this.adcBits = Math.log2(this.b.adcMax + 1);
    const chips = c.parts.filter((p) => p.type === '74hc595');
    if (chips.length) { this.registers = chips; for (const p of chips) p.bits = Array(8).fill(0); }
    this.plan(seconds);
  }

  // ----- the hands at the inputs -----

  plan(seconds) {
    const events = [], own = new Set(), put = (t, id, change, text) => events.push({ t: Math.max(0, t) * 1e6, id, change, text });
    let most = 0;
    for (const { text } of this.c.sims) {
      const run = /^run\s+(?:for\s+)?(\d+(?:\.\d+)?)/i.exec(text);
      if (run) { most = Number(run[1]); continue; }
      const serial = /^serial\s+["“]?(.*?)["”]?(?:\s+at\s+([\d.]+)\s*s?)?$/i.exec(text);
      if (serial) { events.push({ t: Number(serial[2] || 1) * 1e6, serial: serial[1], text: `“${serial[1]}” is typed` }); continue; }
      const part = text.split(/[\s.:=]+/).map((w) => this.c.byId.get(w.toLowerCase())).find(Boolean);
      if (!part) continue;
      own.add(part.id);
      const at = Number(/\bat\s+([\d.]+)/i.exec(text)?.[1] ?? 0), last = Number(/\bfor\s+([\d.]+)/i.exec(text)?.[1] ?? 0.2), n = (re) => { const m = re.exec(text); return m ? Number(m[1]) : null; }, plain = n(/[\s=.](-?\d+(?:\.\d+)?)\s*(?:%|cm|lux|°?C)?(?=\s|$)(?!.*\bat\s+\1$)/i);
      this.happens(part, { at, last, text, n, plain, put });
    }
    // Where nothing was said, each input is tried once, one after the other, so that one sees what the sketch does with it.
    let t = 1;
    const tries = this.c.parts.filter((p) => !own.has(p.id));
    for (const p of tries) {
      const next = () => { const x = t; t += 0.9; return x; };
      if (p.type === 'button') { const at = next(); put(at, p.id, { pressed: true }, `${p.id} pressed`); put(at + 0.25, p.id, { pressed: false }, `${p.id} let go`); } else if (p.type === 'switch') put(next(), p.id, { right: true }, `${p.id} moved to the right`);
      else if (p.type === 'pot' || p.type === 'soil') { put(0, p.id, { at: 0.5 }); put(next(), p.id, { at: 0.9 }, `${p.id} at 90 %`); put(next(), p.id, { at: 0.1 }, `${p.id} at 10 %`); } else if (p.type === 'joystick') { put(next(), p.id, { x: 1 }, `${p.id} to the right`); put(next(), p.id, { x: 0.5, y: 1 }, `${p.id} up`); } else if (p.type === 'sonar') { put(0, p.id, { distance: 100 }, `${p.id}: 100 cm`); put(next(), p.id, { distance: 15 }, `${p.id}: 15 cm`); put(next() + 0.6, p.id, { distance: 5 }, `${p.id}: 5 cm`); } else if (p.type === 'ldr') { put(0, p.id, { light: 100 }, `${p.id}: bright`); put(next(), p.id, { light: 1 }, `${p.id}: dark`); } else if (p.type === 'pir') { const at = next(); put(at, p.id, { motion: true }, `${p.id}: motion`); put(at + 1.5, p.id, { motion: false }, `${p.id}: quiet`); } else if (p.type === 'keypad') { const at = next(); put(at, p.id, { key: ['R1', 'C1'] }, `${p.id}: first key`); put(at + 0.2, p.id, { key: null }); }
    }
    this.events = events.sort((a, b) => a.t - b.t);
    const last = Math.max(0, ...events.map((e) => e.t / 1e6));
    this.end = Math.min(LIMIT.most, most || seconds || Math.max(LIMIT.seconds, last + 1.5)) * 1e6;
  }

  /** Light in percent: 0 is 1 lux, 50 a room in the evening, 100 daylight at the window. */
  happens(p, { at, last, text, n, plain, put }) {
    const t = p.type, value = (k, re) => n(re) ?? plain ?? 0, say = `${p.id}: `;
    if (t === 'button') { put(at, p.id, { pressed: true }, `${p.id} pressed`); put(at + last, p.id, { pressed: false }, `${p.id} let go`); } else if (t === 'switch') put(at, p.id, { right: !/left|off/i.test(text) }, `${p.id} moved to the ${/left|off/i.test(text) ? 'left' : 'right'}`);
    else if (t === 'pot' || t === 'soil') { const v = value('at', /(-?\d+(?:\.\d+)?)\s*%/); put(at, p.id, { at: v > 1 ? v / 100 : v }, `${say}${v > 1 ? v : v * 100} %`); } else if (t === 'sonar') { const v = value('distance', /(?:distance|to)\s*=?\s*(\d+(?:\.\d+)?)/i); put(at, p.id, { distance: v }, `${say}${v} cm`); } else if (t === 'ldr') { const share = n(/(\d+(?:\.\d+)?)\s*%/), v = share !== null ? 10 ** (3 * Math.min(100, share) / 100) : /dark/i.test(text) ? 1 : /bright|light on/i.test(text) ? 100 : value('light', /light\s*=?\s*(\d+(?:\.\d+)?)/i); put(at, p.id, { light: v }, `${say}${share !== null ? `${share} % light` : `${v} lux`}`); } else if (/^dht|tmp36|thermistor|ds18b20/.test(t)) { const h = n(/hum(?:idity)?\s*(?:=|to)?\s*(\d+(?:\.\d+)?)/i), v = n(/temp(?:erature)?\s*(?:=|to)?\s*(-?\d+(?:\.\d+)?)/i) ?? (h === null ? plain : null); put(at, p.id, { ...(v !== null ? { degrees: v } : {}), ...(h !== null ? { damp: h } : {}) }, `${say}${v !== null ? `${v} °C` : ''}${h !== null ? ` ${h} %` : ''}`); } else if (t === 'pir') { const off = /\b(?:off|no|none|quiet|false|0)\b(?=\s*(?:at\b|$))/i; if (off.test(text.replace(/\bat\s+[\d.]+.*$/i, ''))) put(at, p.id, { motion: false }, `${say}quiet`); else { put(at, p.id, { motion: true }, `${say}motion`); if (/\bfor\s/i.test(text) || !this.c.sims.some((s) => s.text.includes(p.id) && off.test(s.text.replace(/\bat\s+[\d.]+.*$/i, '')))) put(at + Math.max(last, 0.5), p.id, { motion: false }, `${say}quiet`); } } else if (t === 'joystick') { const x = n(/x\s*(?:=|to)?\s*(\d+)/i) ?? (/right/i.test(text) ? 100 : /left/i.test(text) ? 0 : /cent(?:er|re)|middle/i.test(text) ? 50 : null), y = n(/y\s*(?:=|to)?\s*(\d+)/i) ?? (/\bup\b/i.test(text) ? 100 : /\bdown\b/i.test(text) ? 0 : /cent(?:er|re)|middle/i.test(text) ? 50 : null); put(at, p.id, { ...(x !== null ? { x: x / 100 } : {}), ...(y !== null ? { y: y / 100 } : {}), ...(/press/i.test(text) ? { pressed: true } : {}) }, `${say}moved`); if (/press/i.test(text)) put(at + last, p.id, { pressed: false }); }
    else if (t === 'keypad') { const k = /(?:\bkey[\s=]+|\s)['"]?([0-9A-D*#])['"]?(?=\s|$)/i.exec(text)?.[1] || '1', i = '123A456B789C*0#D'.indexOf(k.toUpperCase()); put(at, p.id, { key: [`R${(i >> 2) + 1}`, `C${i % 4 + 1}`] }, `${say}key ${k}`); put(at + last, p.id, { key: null }); }
  }

  /** The clock goes on; what happens meanwhile at the inputs happens at its time, with its interrupts. */
  pass(us) {
    const to = this.now + us;
    while (this.events.length && this.events[0].t <= to) {
      const e = this.events.shift();
      this.now = Math.max(this.now, e.t);
      if (e.serial !== undefined) this.typed.push(...`${e.serial}\n`);
      else { this.inputs = { ...this.inputs, [e.id]: { ...this.inputs[e.id], ...e.change } }; this.changed(); this.asked(); }
      if (e.text) this.log.inputs.push([this.now / 1e6, e.text]);
    }
    if (to > this.now) this.now = to;
    if (this.now >= this.end) { this.now = this.end; throw new Over(); }
  }
  /** A sketch that only looks at the clock again and again, while nothing changes: a quarter of a millisecond is skipped each time.
   *  At the end of loop() only where nothing is counted, since a count of the rounds would come out wrong. */
  idle() {
    if (this.fine === undefined) this.fine = /\bmicros\s*\(|ticks_us/.test(this.c.sketch);
    this.waits = this.version === this.wait && this.sent === this.said ? (this.waits || 0) + 1 : 0;
    this.wait = this.version;
    this.said = this.sent;
    if (this.waits > 8 && !this.fine) this.pass(250);
  }
  asked() { // pins with an interrupt
    if (this.inside) return;
    for (const [n, w] of this.isr) {
      const v = this.level(n);
      if (v === w.was) continue;
      w.was = v;
      if (w.on === 'CHANGE' || (w.on === 'RISING' && v) || (w.on === 'FALLING' && !v)) { this.inside = true; try { w.run(); } finally { this.inside = false; } }
    }
  }

  // ----- the pins -----

  name(n) { return typeof n === 'string' && this.b.pins[n] ? n : boardPin(this.b, String(n)); }
  use(n, how) { const p = this.name(n); if (p) { if (!this.uses.has(p)) this.uses.set(p, new Set()); this.uses.get(p).add(how); } return p; }
  state() {
    const pins = {};
    for (const [n, m] of Object.entries(this.modes)) { if (m.mode === 'out') pins[n] = { drive: m.drive }; else if (m.mode === 'pull') pins[n] = { pull: true }; else if (m.mode === 'down') pins[n] = { down: true }; }
    return { pins, inputs: this.inputs, outs: this.outs };
  }
  changed() { this.version++; }
  solved() {
    if (this.seen === this.version) return this.result;
    this.result = this.e.solve(this.state());
    this.seen = this.version;
    return this.result;
  }
  keep() { // the states the circuit was really in, for ./check.js
    if (this.states.size >= LIMIT.states) return;
    const s = this.state(), k = JSON.stringify(s);
    if (!this.states.has(k)) this.states.set(k, { ...s, at: this.now / 1e6 });
  }
  volts(n) { return this.solved().volts(`board.${n}`); }
  level(n) { const v = this.volts(n); if (v === null) { this.unwired.add(n); return this.modes[n]?.mode === 'pull' ? 1 : 0; } return v > this.b.volts / 2 ? 1 : 0; }
  set(n, change) {
    const m = (this.modes[n] ||= { mode: 'in', drive: 0, duty: 0, hertz: 0 }), was = `${m.mode}${m.drive}${m.duty}${m.hertz}`;
    Object.assign(m, change);
    if (was === `${m.mode}${m.drive}${m.duty}${m.hertz}`) return;
    this.changed();
    if (m.mode === 'out') {
      const list = (this.log.pins[n] ||= []), row = [this.now / 1e6, m.drive, m.duty, m.hertz];
      if (list.length && list[list.length - 1][0] === row[0]) list.pop();
      if (list.length < LIMIT.log) list.push(row);
    }
    this.keep();
    this.asked();
  }
  mode(n, how) {
    const p = this.use(n, { OUTPUT: 'out', INPUT: 'in', INPUT_PULLUP: 'pull', INPUT_PULLDOWN: 'down' }[how] || 'in');
    if (!p) return;
    if (how === 'OUTPUT') this.set(p, { mode: 'out', drive: this.modes[p]?.latch ? this.b.volts : this.modes[p]?.drive || 0, duty: this.modes[p]?.latch ? 1 : this.modes[p]?.duty || 0 }); else this.set(p, { mode: { INPUT_PULLUP: 'pull', INPUT_PULLDOWN: 'down' }[how] || 'in', drive: 0, duty: 0, hertz: 0 });
  }
  write(n, v) {
    const p = this.use(n, 'write');
    if (!p) return;
    const m = this.modes[p];
    if (m?.mode === 'out') { this.set(p, { drive: v ? this.b.volts : 0, duty: v ? 1 : 0, hertz: 0 }); if (v) this.fire(p); if (this.registers) this.shift(p, v); } else { this.modes[p] = { ...(m || { mode: 'in', drive: 0, duty: 0, hertz: 0 }), latch: !!v }; if (this.avr) this.set(p, { mode: v ? 'pull' : 'in' }); }
  }
  read(n) { const p = this.use(n, 'read'); return p ? this.level(p) : 0; }
  pwm(n, share, how = 'pwm') { const p = this.use(n, how); if (!p) return; const able = this.b.pins[p].does.has('pwm') || how !== 'pwm'; const d = Math.min(1, Math.max(0, share)); this.set(p, { mode: 'out', drive: (able ? d > 0 : d >= 0.5) ? this.b.volts : 0, duty: able ? d : d >= 0.5 ? 1 : 0, hertz: 0 }); }
  analog(n) {
    const p = this.use(this.avr && n < 8 && typeof n === 'number' ? `A${n}` : n, 'adc');
    if (!p) return 0;
    const v = this.volts(p);
    if (v === null) { this.unwired.add(p); return 0; }
    const full = 2 ** this.adcBits - 1;
    return Math.max(0, Math.min(full, Math.floor(v / this.b.volts * (full + 1))));
  }
  tone(n, hertz) { const p = this.use(n, 'tone'); if (p) this.set(p, hertz ? { mode: 'out', drive: this.b.volts, duty: 0.5, hertz } : { drive: 0, duty: 0, hertz: 0 }); }
  /** The part whose pin is joined with this pin of the board. */
  partAt(n, type, pin) { const p = this.name(n), net = p && this.c.netOf.get(`board.${p}`); if (!net) return null; for (const x of net.pins) { const [id, q] = x.split('.'), part = this.c.byId.get(id.toLowerCase()); if (part && type.test(part.type) && (!pin || q === pin)) return part; } return null; }
  /** Through a resistor or a divider as well: is the voltage at `ref` the one that this pin makes? */
  follows(ref, n) { const p = this.name(n), was = this.modes[p]; if (!p) return false; this.modes[p] = { mode: 'out', drive: this.b.volts }; const s = this.state(); const high = this.e.solve(s).volts(ref); s.pins[p] = { drive: 0 }; const low = this.e.solve(s).volts(ref); if (was) this.modes[p] = was; else delete this.modes[p]; return high !== null && high - low > 1.5; }
  powered(part) { const r = this.solved(), plus = part.lib.pins.find((x) => x.role === '+')?.n, minus = part.lib.pins.find((x) => x.role === '-')?.n, a = r.volts(`${part.id}.${plus}`), z = r.volts(`${part.id}.${minus}`); return a !== null && z !== null && a - z > 2.4; }

  /** The sensors whose TRIG hangs on this pin send their sound. */
  fire(n) { const net = this.c.netOf.get(`board.${this.name(n)}`); for (const p of this.c.parts) if (p.type === 'sonar' && net && this.c.netOf.get(`${p.id}.TRIG`) === net) p.fired = this.now; }
  /** Shift registers take a bit with each beat, and show all of them when the latch goes up. */
  shift(n, v) {
    const net = this.c.netOf.get(`board.${n}`), of = (p, q) => this.c.netOf.get(`${p.id}.${q}`);
    if (!v || !net) return;
    const beaten = this.registers.filter((p) => of(p, 'SHCP') === net), r = beaten.length && this.solved(), last = new Map(beaten.map((p) => [p, p.bits[7]])); // the bits of a chain move on together
    for (const p of beaten) { const from = beaten.find((o) => of(o, 'Q7S') && of(o, 'Q7S') === of(p, 'DS')); p.bits = [from ? last.get(from) : r.volts(`${p.id}.DS`) > 2 ? 1 : 0, ...p.bits.slice(0, 7)]; }
    for (const p of this.registers) if (of(p, 'STCP') === net) { this.outs = { ...this.outs, [p.id]: p.bits.reduce((a, b, i) => a | b << i, 0) }; this.changed(); this.keep(); }
  }

  /** How long a pulse at this pin lasts: the echo of a distance sensor, the only pulse that comes from outside here. */
  pulse(n, high, wait) {
    const p = this.use(n, 'read'), sonar = this.c.parts.find((x) => x.type === 'sonar' && this.powered(x) && x.fired > this.now - 3000 && this.hears(p, `${x.id}.ECHO`));
    if (!sonar || !high) { this.pass(Math.min(wait, this.end)); return 0; }
    const cm = this.inputs[sonar.id]?.distance ?? 100, us = Math.round(cm * 58.31);
    if (cm < 2 || cm > 400 || us > wait) { this.pass(wait); return 0; }
    this.pass(us + 450);
    return us;
  }
  hears(p, ref) { const s = this.state(), a = this.e.solve({ ...s, outs: { ...s.outs, [ref]: 5 } }).volts(`board.${p}`), z = this.e.solve({ ...s, outs: { ...s.outs, [ref]: 0 } }).volts(`board.${p}`); return a !== null && a > this.b.volts * 0.6 && z < this.b.volts * 0.3; }

  print(text) {
    // The serial line is slow: once its small store is full, the sketch waits.
    const each = 1e7 / (this.baud || 9600), s = String(text);
    this.sent = Math.max(this.sent, this.now) + s.length * each;
    this.pass(s.length * (this.avr ? 9 : 1) + Math.max(0, this.sent - this.now - 64 * each));
    if (this.baud === undefined) this.silent = true;
    this.line += s;
    let e;
    while ((e = this.line.indexOf('\n')) >= 0) { if (this.log.serial.length < 400) this.log.serial.push({ t: this.now / 1e6, text: this.line.slice(0, e).replace(/\r$/, '') }); this.line = this.line.slice(e + 1); }
  }
  random(lo, hi) { this.seed = (this.seed * 48271) % 2147483647; return hi > lo ? lo + Math.floor(this.seed / 2147483647 * (hi - lo)) : lo; }
}

// ---------- the sketch as closures ----------

function compile(tree, rt) {
  const { avr } = rt, INTT = avr ? 'i16' : 'i32', UINT = avr ? 'u16' : 'u32';
  const NAMES = { void: 'void', bool: 'bool', boolean: 'bool', char: 'char', byte: 'u8', int: INTT, word: 'u16', short: 'i16', long: 'i32', float: 'float', double: 'float', String: 'str', uint8_t: 'u8', int8_t: 'i8', uint16_t: 'u16', int16_t: 'i16', uint32_t: 'u32', int32_t: 'i32', int64_t: 'i64', uint64_t: 'i64', size_t: UINT, unsigned: UINT, signed: INTT, 'unsigned int': UINT, 'unsigned long': 'u32', 'long int': 'i32', 'unsigned long int': 'u32', 'long unsigned int': 'u32', 'unsigned char': 'u8', 'signed char': 'i8', 'unsigned short': 'u16', 'long long': 'i64', 'unsigned long long': 'i64', 'signed int': INTT, 'signed long': 'i32', auto: 'auto' };
  const globals = new Map(), funcs = new Map(), structs = new Map(), assigned = new Set(), G = [];
  const not = (what, line) => { throw new NotKnown(what, line); };
  const wrong = (what, line) => { throw Object.assign(new Error(what), { mend: true, line }); };
  let scope = null, slots = 0, ret = 'void';

  // Names that are never written to count as constants, whether "const" was written or not.
  (function walk(n) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(walk); if (n.kind === 'assign' || n.kind === 'post' || (n.kind === 'un' && (n.op === '++' || n.op === '--'))) { let a = n.a; while (a && a.kind !== 'name') a = a.a; if (a) assigned.add(a.name); } for (const v of Object.values(n)) if (typeof v === 'object') walk(v); }(tree.items));

  const typeOf = (t, line) => { const n = NAMES[t.base]; if (t.pointer && n !== 'char') not('a pointer (*)', line); if (t.ref && scope) { /* see params */ } return t.pointer ? 'str' : n || (structs.has(t.base) ? `struct:${t.base}` : enums.has(t.base) ? INTT : CLASSES[t.base] ? `obj:${t.base}` : null); };
  const enums = new Set();
  const isNum = (t) => t in RANK;
  const E = (t, f, k) => ({ t, f, k });
  const K = (t, v) => E(t, () => v, v);
  const num = (e, line) => { if (!isNum(e.t)) wrong(e.t === 'str' ? 'A text is used here as a number.' : 'This can’t be used as a number.', line); return e; };
  const conv = (e, t) => {
    if (e.t === t || t === 'auto') return e;
    if (t === 'str') { const f = e.f; return e.t === 'char' ? E('str', (r) => String.fromCharCode(f(r) & 255), e.k !== undefined ? String.fromCharCode(e.k & 255) : undefined) : e.t === 'buf' ? E('str', (r) => f(r).s) : isNum(e.t) ? E('str', (r) => text(f(r), e.t)) : e; }
    if (isNum(t) && isNum(e.t)) { const f = e.f; if (e.k !== undefined) return K(t, as(t, e.k)); if (t === 'float') return E(t, (r) => Math.fround(f(r))); if (e.t !== 'float' && RANK[e.t] < 6 && cut[t] && t !== 'i64') { const c = cut[t]; return E(t, (r) => c(f(r))); } return E(t, (r) => as(t, f(r))); }
    if (t === 'bool' && e.t.startsWith('obj')) return K('bool', 1);
    return e;
  };
  const text = (v, t, digits = 2) => (t === 'float' ? (Number.isNaN(v) ? 'nan' : !Number.isFinite(v) ? 'inf' : v.toFixed(digits)) : String(v));
  const wider = (a, b) => { const x = RANK[a] < 1 ? INTT : a, y = RANK[b] < 1 ? INTT : b; return RANK[x] >= RANK[y] ? x : y; };

  const find = (name) => { for (let s = scope; s; s = s.up) if (s.names.has(name)) return s.names.get(name); return globals.get(name); };

  // ----- expressions -----

  function expr(n) {
    const { line } = n;
    switch (n.kind) {
      case 'num': return K(n.float ? 'float' : n.long ? (n.unsigned ? 'u32' : 'i32') : n.v > (avr ? 32767 : 2147483647) ? (avr && n.v <= 65535 && n.unsigned ? 'u16' : n.v > 2147483647 ? 'u32' : 'i32') : n.unsigned && !avr ? INTT : INTT, n.float ? Math.fround(n.v) : n.v);
      case 'str': return K('str', n.v);
      case 'chr': return K('char', n.v.charCodeAt(0) || 0);
      case 'name': return name(n);
      case 'comma': { const a = expr(n.a), b = expr(n.b); return E(b.t, (r) => { a.f(r); return b.f(r); }); }
      case 'cond': { const c = num(expr(n.test), line), a0 = expr(n.a), b0 = expr(n.b), t = isNum(a0.t) && isNum(b0.t) ? wider(a0.t, b0.t) : 'str', a = conv(a0, t), b = conv(b0, t); return c.k !== undefined ? (c.k ? a : b) : E(t, (r) => (c.f(r) ? a.f(r) : b.f(r))); }
      case 'cast': { const t = typeOf(n.type, line); if (!t) not(`the type ${n.type.base}`, line); if (t === 'str') { const a = expr(n.a), d = n.more?.[0] ? num(expr(n.more[0]), line) : null; return a.t === 'float' ? E('str', (r) => text(a.f(r), 'float', d ? d.f(r) : 2)) : isNum(a.t) && a.t !== 'char' && d ? E('str', (r) => a.f(r).toString(d.f(r)).toUpperCase()) : conv(a, 'str'); } return conv(num(expr(n.a), line), t); }
      case 'sizeof': { if (n.a.kind === 'type') return K(UINT, ({ float: 4, bool: 1, char: 1 }[NAMES[n.a.type.base]] || (INT[NAMES[n.a.type.base]]?.[0] || 16) / 8)); const v = n.a.kind === 'name' && find(n.a.name), el = v?.t?.startsWith('arr:') ? v.t.slice(4) : null; if (el && v.length !== undefined) return K(UINT, v.length * size(el)); const a = expr(n.a); if (a.t === 'buf') return E(UINT, (r) => a.f(r).n || 0); return K(UINT, a.t.startsWith('arr:') ? not('sizeof of this', line) : size(a.t)); }
      case 'un': return unary(n);
      case 'post': { const l = place(n.a), d = n.op === '++' ? 1 : -1; num(l, line); return E(l.t, (r) => { const v = l.get(r); l.set(r, as(l.t, v + d)); return v; }); }
      case 'assign': return assign(n);
      case 'bin': return binary(n);
      case 'index': case 'member': { if (n.kind === 'member' && n.a.kind === 'name' && n.a.name === 'Serial') not('this use of Serial', line); const l = place(n); return E(l.t, l.get, l.k); }
      case 'call': return call(n);
      case 'list': return not('a list in this place', line);
      default: return not(`this (${n.kind})`, line);
    }
  }
  const size = (t) => ({ float: 4, str: avr ? 6 : 16 }[t] || (INT[t] ? Math.ceil(INT[t][0] / 8) : not('sizeof of this')));

  function name(n) {
    const v = find(n.name);
    if (v) { if (v.k !== undefined) return K(v.t, v.k); return v.local ? E(v.t, (r) => r[v.i]) : E(v.t, () => G[v.i], undefined); }
    const k = constant(n.name);
    if (k !== undefined) return typeof k === 'number' ? K(k > 32767 ? 'i32' : INTT, k) : K('str', k);
    if (n.name === 'Serial' || n.name === 'Wire' || n.name === 'SPI') return K('obj:none', null);
    if (funcs.has(n.name)) return E('func', null, funcs.get(n.name));
    return nobody(n.name, n.line);
  }
  /** A name that is nowhere: a mistake, unless a library that is not known here could bring it. */
  const LIBS = new Set(['Arduino.h', 'Wire.h', 'SPI.h', 'Adafruit_GFX.h', 'Adafruit_Sensor.h', 'ESP32Servo.h', 'stdlib.h', 'math.h', 'string.h', 'stdint.h', 'pitches.h', ...Object.values(CLASSES).map((x) => x.head)]);
  function nobody(name0, line) { const strange = tree.includes.find((x) => !LIBS.has(x)); if (strange) not(`the library ${strange}`, line); if (/^(?:WiFi|EEPROM|ESP|PORT[A-D]|DDR[A-D]|PIN[A-D]|TCCR\w+|OCR\w+|TIMSK\w*|[A-Z][A-Z\d]+_?[A-Z\d_]*|Serial\w*|Keyboard|Mouse|Bridge)$/.test(name0)) not(`“${name0}”`, line); return wrong(`“${name0}” was never declared.`, line); }
  function constant(n) {
    const pin = /^A(\d+)$/.exec(n);
    if (pin) { const { b } = rt, hit = b.pins[n] ? n : b.alias[n.toLowerCase()]; if (!hit && b.cpu !== 'esp32') return undefined; return b.key === 'esp32' ? { 0: 36, 3: 39, 4: 32, 5: 33, 6: 34, 7: 35, 10: 4, 11: 0, 12: 2, 13: 15, 14: 13, 15: 12, 16: 14, 17: 27, 18: 25, 19: 26 }[pin[1]] : b.key === 'pico' ? 26 + Number(pin[1]) : b.key === 'mega' ? 54 + Number(pin[1]) : 14 + Number(pin[1]); }
    if (n === 'LED_BUILTIN') return rt.b.led ? Number(rt.b.led) : 2;
    if (n === 'SDA' || n === 'SCL') return { uno: [18, 19], nano: [18, 19], mega: [20, 21], esp32: [21, 22], pico: [4, 5] }[rt.b.key][n === 'SDA' ? 0 : 1];
    return { HIGH: 1, LOW: 0, true: 1, false: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 9, CHANGE: 1, FALLING: 2, RISING: 3, LSBFIRST: 0, MSBFIRST: 1, DEC: 10, HEX: 16, OCT: 8, BIN: 2, PI: Math.PI, TWO_PI: Math.PI * 2, HALF_PI: Math.PI / 2, NULL: 0, nullptr: 0, DHT11: 11, DHT22: 22, AM2302: 22, SSD1306_SWITCHCAPVCC: 2, SSD1306_WHITE: 1, SSD1306_BLACK: 0, WHITE: 1, BLACK: 0, NEO_GRB: 82, NEO_RGB: 6, NEO_KHZ800: 0, NEO_KHZ400: 256, SERIAL_8N1: 6, NO_KEY: 0, ADC_11db: 3 }[n];
  }

  function unary(n) {
    const { line, op } = n;
    if (op === '&') return expr(n.a); // only where a library wants an address: &Wire
    if (op === '*') not('a pointer (*)', line);
    if (op === '++' || op === '--') { const l = place(n.a), d = op === '++' ? 1 : -1; num(l, line); return E(l.t, (r) => { const v = as(l.t, l.get(r) + d); l.set(r, v); return v; }); }
    const a = expr(n.a);
    if (op === '!') { const f = a.t.startsWith('obj') ? () => 1 : num(a, line).f; return a.k !== undefined ? K('bool', a.k ? 0 : 1) : E('bool', (r) => (f(r) ? 0 : 1)); }
    num(a, line);
    const t = a.t === 'float' ? 'float' : wider(a.t, 'bool'), f = a.f, g = { '-': (v) => as(t, -v), '+': (v) => v, '~': (v) => as(t, ~v) }[op];
    return a.k !== undefined ? K(t, g(a.k)) : E(t, (r) => g(f(r)));
  }

  function binary(n) {
    const { op, line } = n, a = expr(n.a), b = expr(n.b);
    if (a.t === 'str' || b.t === 'str' || a.t === 'buf' || b.t === 'buf') {
      const x = conv(a, 'str').f, y = conv(b, 'str').f;
      if (op === '+') { rt.pass; return E('str', (r) => x(r) + y(r)); }
      const f = { '==': (p, q) => p === q, '!=': (p, q) => p !== q, '<': (p, q) => p < q, '>': (p, q) => p > q, '>=': (p, q) => p >= q, '<=': (p, q) => p <= q }[op];
      if (!f) wrong(`Texts can’t be joined with “${op}”.`, line);
      return E('bool', (r) => (f(x(r), y(r)) ? 1 : 0));
    }
    num(a, line); num(b, line);
    const x = a.f, y = b.f;
    if (op === '&&') return E('bool', (r) => (x(r) && y(r) ? 1 : 0), a.k !== undefined && b.k !== undefined ? (a.k && b.k ? 1 : 0) : undefined);
    if (op === '||') return E('bool', (r) => (x(r) || y(r) ? 1 : 0), a.k !== undefined && b.k !== undefined ? (a.k || b.k ? 1 : 0) : undefined);
    const t = op === '<<' || op === '>>' ? wider(a.t, 'bool') : wider(a.t, b.t), c = cut[t], fl = t === 'float';
    let f, out = t;
    switch (op) {
      case '+': f = (p, q) => p + q; break;
      case '-': f = (p, q) => p - q; break;
      case '*': f = fl ? (p, q) => p * q : Math.imul; break;
      case '/': f = fl ? (p, q) => p / q : (p, q) => (q ? Math.trunc(p / q) : -1); break;
      case '%': if (fl) wrong('“%” only works with whole numbers. Use fmod() for others.', line); f = (p, q) => (q ? p % q : p); break;
      case '<<': f = (p, q) => p << q; break;
      case '>>': f = t === 'u32' ? (p, q) => p >>> q : (p, q) => p >> q; break;
      case '&': f = (p, q) => p & q; break;
      case '|': f = (p, q) => p | q; break;
      case '^': f = (p, q) => p ^ q; break;
      default: { out = 'bool'; const s = fl ? (v) => v : c; f = { '==': (p, q) => (s(p) === s(q) ? 1 : 0), '!=': (p, q) => (s(p) !== s(q) ? 1 : 0), '<': (p, q) => (s(p) < s(q) ? 1 : 0), '>': (p, q) => (s(p) > s(q) ? 1 : 0), '<=': (p, q) => (s(p) <= s(q) ? 1 : 0), '>=': (p, q) => (s(p) >= s(q) ? 1 : 0) }[op]; }
    }
    const slow = rt.avr ? (fl ? { '*': 9, '/': 30 }[op] || 7 : /[/%]/.test(op) ? (RANK[t] > 2 ? 38 : 14) : 0) : 0;
    if (a.k !== undefined && b.k !== undefined) { const v = f(a.k, b.k); if (avr && out === 'i16' && Math.abs(op === '*' ? a.k * b.k : op === '+' ? a.k + b.k : 0) > 32767) rt.tooBig ||= { line, text: `${a.k} ${op} ${b.k}` }; return K(out, out === 'bool' ? v : c(v)); }
    if (out === 'bool') return slow ? E(out, (r) => { rt.now += slow; return f(x(r), y(r)); }) : E(out, (r) => f(x(r), y(r)));
    return slow ? E(out, (r) => { rt.now += slow; return c(f(x(r), y(r))); }) : E(out, (r) => c(f(x(r), y(r))));
  }

  /** Something that can be written to: { t, get, set } */
  function place(n) {
    const { line } = n;
    if (n.kind === 'name') { const v = find(n.name); if (!v) { if (constant(n.name) !== undefined) wrong(`“${n.name}” is a fixed word and can’t be changed.`, line); nobody(n.name, line); } if (v.fixed && assigned.has(n.name)) wrong(`“${n.name}” is const and can’t be changed.`, line); return v.local ? { t: v.t, get: (r) => r[v.i], set: (r, x) => { r[v.i] = x; } } : { t: v.t, get: () => G[v.i], set: (r, x) => { G[v.i] = x; } }; }
    if (n.kind === 'index') {
      const a = n.a.kind === 'name' || n.a.kind === 'index' || n.a.kind === 'member' ? place(n.a) : expr(n.a), get = a.get || a.f, i = num(expr(n.i), line).f;
      if (a.t === 'str') return { t: 'char', get: (r) => get(r).charCodeAt(i(r)) || 0, set: (r, x) => { const s = get(r), k = i(r); a.set(r, s.slice(0, k) + String.fromCharCode(x) + s.slice(k + 1)); } };
      if (a.t === 'buf') return { t: 'char', get: (r) => get(r).s.charCodeAt(i(r)) || 0, set: (r, x) => { const o = get(r), k = i(r); o.s = x ? o.s.slice(0, k).padEnd(k) + String.fromCharCode(x) + o.s.slice(k + 1) : o.s.slice(0, k); } };
      if (!a.t.startsWith('arr:')) wrong('Only lists and texts can be used with [ ].', line);
      const t = a.t.slice(4), at = (r) => { const l = get(r), k = i(r); if (k < 0 || k >= l.length) throw Object.assign(new NotKnown(`a list is read past its end: number ${k} of ${l.length} (they count from 0)`, line), { past: true }); return [l, k]; };
      return { t, get: (r) => { const [l, k] = at(r); return l[k]; }, set: (r, x) => { const [l, k] = at(r); l[k] = x; } };
    }
    if (n.kind === 'member') { const a = place(n.a); if (!a.t.startsWith('struct:')) not(`“.${n.name}” of this`, line); const f = structs.get(a.t.slice(7)).find((x) => x.name === n.name); if (!f) wrong(`There is no field “${n.name}”.`, line); return { t: f.t, get: (r) => a.get(r)[n.name], set: (r, x) => { a.get(r)[n.name] = x; } }; }
    return wrong('This can’t be changed.', line);
  }

  function assign(n) {
    const { line, op } = n, l = place(n.a);
    if (n.b.kind === 'list') not('a list given later than at the beginning', line);
    const b = expr(n.b);
    if (l.t === 'str') { const f = conv(b, 'str').f; if (op && op !== '+') wrong(`“${op}=” does not work with a text.`, line); return E('str', op ? (r) => { const v = l.get(r) + f(r); l.set(r, v); return v; } : (r) => { const v = f(r); l.set(r, v); return v; }); }
    if (l.t.startsWith('struct:') && b.t === l.t) return E(l.t, (r) => { const v = { ...b.f(r) }; l.set(r, v); return v; });
    if (l.t.startsWith('obj:')) not('an object that is replaced', line);
    num(l, line); num(b, line);
    if (!op) { const f = conv(b, l.t).f; return E(l.t, (r) => { const v = f(r); l.set(r, v); return v; }); }
    let cur;
    const both = binaryOf(op, E(l.t, () => cur), b, line), f = conv(both, l.t).f;
    return E(l.t, (r) => { cur = l.get(r); const v = f(r); l.set(r, v); return v; });
  }
  const binaryOf = (op, a, b, line) => { const was = expr; void was; return binary({ op, line, a: { kind: 'ready', e: a, line }, b: { kind: 'ready', e: b, line } }); };
  const plain = expr;
  expr = function (n) { return n.kind === 'ready' ? n.e : plain(n); }; // eslint-disable-line no-func-assign

  // ----- calls -----

  const PINS = { pinMode: null, digitalWrite: 'write', digitalRead: 'read', analogRead: 'adc', analogWrite: 'pwm', tone: 'tone', noTone: 'tone', pulseIn: 'read', attachInterrupt: 'int', ledcAttach: 'pwm', touchRead: 'touch', dacWrite: 'dac' };
  const MODE = { 0: 'INPUT', 1: 'OUTPUT', 2: 'INPUT_PULLUP', 9: 'INPUT_PULLDOWN' };
  const W = rt.avr ? { dw: 4.2, dr: 4.6, ar: 112, aw: 7, ms: 1.8, call: 0.5 } : { dw: 0.2, dr: 0.2, ar: 10, aw: 2, ms: 0.3, call: 0.05 };
  // name: [types that go in, type that comes out, what it does]
  const N = 'n', FN = {
    pinMode: ['nn', 'void', (p, m) => { rt.pass(4); rt.mode(p, MODE[m]); }],
    digitalWrite: ['nn', 'void', (p, v) => { rt.pass(W.dw); rt.write(p, v ? 1 : 0); }],
    digitalRead: ['n', INTT, (p) => { rt.pass(W.dr); return rt.read(p); }],
    analogRead: ['n', INTT, (p) => { rt.pass(W.ar); return rt.analog(p); }],
    analogWrite: ['nn', 'void', (p, v) => { rt.pass(W.aw); rt.pwm(p, v / (2 ** (rt.pwmBits || 8) - 1)); }],
    analogReadResolution: ['n', 'void', (n) => { rt.adcBits = n; }], analogWriteResolution: ['n', 'void', (n) => { rt.pwmBits = n; }], analogSetAttenuation: ['n', 'void', () => {}],
    analogReference: ['n', 'void', () => { throw new NotKnown('analogReference'); }],
    delay: ['n', 'void', (ms) => rt.pass(Math.max(0, ms) * 1000)], delayMicroseconds: ['n', 'void', (us) => rt.pass(Math.max(0, us))],
    millis: ['', 'u32', () => { rt.pass(W.ms); rt.idle(); return Math.floor(rt.now / 1000); }], micros: ['', 'u32', () => { rt.pass(W.ms); return Math.floor(rt.now / 4) * 4; }],
    pulseIn: ['nnN', 'u32', (p, v, wait = 1e6) => rt.pulse(p, v, wait)],
    tone: ['nnN', 'void', (p, hz, ms) => { rt.pass(9); rt.tone(p, hz); if (ms) rt.later(ms, () => rt.tone(p, 0)); }], noTone: ['n', 'void', (p) => { rt.pass(6); rt.tone(p, 0); }],
    map: ['nnnnn', 'i32', (x, a, b, c, d) => (b === a ? -1 : Math.trunc((x - a) * (d - c) / (b - a)) + c)],
    random: ['nN', 'i32', (a, b) => { rt.pass(50 * W.call * 2); return b === undefined ? rt.random(0, a) : rt.random(a, b); }], randomSeed: ['n', 'void', (n) => { rt.seed = Math.max(1, n % 2147483646); }],
    sqrt: ['f', 'float', Math.sqrt], pow: ['ff', 'float', Math.pow], sin: ['f', 'float', Math.sin], cos: ['f', 'float', Math.cos], tan: ['f', 'float', Math.tan], atan: ['f', 'float', Math.atan], atan2: ['ff', 'float', Math.atan2], asin: ['f', 'float', Math.asin], acos: ['f', 'float', Math.acos], exp: ['f', 'float', Math.exp], log: ['f', 'float', Math.log], log10: ['f', 'float', Math.log10], floor: ['f', 'float', Math.floor], ceil: ['f', 'float', Math.ceil], fabs: ['f', 'float', Math.abs], fmod: ['ff', 'float', (a, b) => a % b], round: ['f', 'i32', (x) => Math.sign(x) * Math.round(Math.abs(x))], radians: ['f', 'float', (x) => x * Math.PI / 180], degrees: ['f', 'float', (x) => x * 180 / Math.PI], isnan: ['f', 'bool', (x) => (Number.isNaN(x) ? 1 : 0)],
    bit: ['n', 'u32', (n) => 1 << n >>> 0], bitRead: ['nn', 'u8', (v, n) => v >>> n & 1], lowByte: ['n', 'u8', (v) => v & 255], highByte: ['n', 'u8', (v) => v >> 8 & 255],
    digitalPinToInterrupt: ['n', INTT, (p) => p], noInterrupts: ['', 'void', () => {}], interrupts: ['', 'void', () => {}], cli: ['', 'void', () => {}], sei: ['', 'void', () => {}], yield: ['', 'void', () => {}],
    detachInterrupt: ['n', 'void', (p) => { rt.isr.delete(rt.name(p)); }],
    shiftOut: ['nnnn', 'void', (d, c, order, v) => { rt.use(d, 'write'); rt.use(c, 'write'); for (let i = 0; i < 8; i++) { const b = order ? v >> 7 - i & 1 : v >> i & 1; rt.pass(3 * W.dw); rt.write(d, b); rt.write(c, 1); rt.write(c, 0); } }],
    isDigit: ['n', 'bool', (c) => (c >= 48 && c <= 57 ? 1 : 0)], isAlpha: ['n', 'bool', (c) => (/[a-z]/i.test(String.fromCharCode(c)) ? 1 : 0)], ...Object.fromEntries(Object.entries({ isAlphaNumeric: /[a-z0-9]/i, isSpace: /\s/, isWhitespace: /[ \t]/, isUpperCase: /[A-Z]/, isLowerCase: /[a-z]/, isPunct: /[!-/:-@[-`{-~]/, isHexadecimalDigit: /[\da-f]/i, isPrintable: /[ -~]/, isAscii: /[\0-\x7f]/, isControl: /[\0-\x1f\x7f]/, isGraph: /[!-~]/ }).map(([k, re]) => [k, ['n', 'bool', (c) => (re.test(String.fromCharCode(c)) ? 1 : 0)]])),
    toupper: ['n', 'char', (c) => String.fromCharCode(c).toUpperCase().charCodeAt(0)], tolower: ['n', 'char', (c) => String.fromCharCode(c).toLowerCase().charCodeAt(0)],
    strlen: ['s', UINT, (s) => s.length], strcmp: ['ss', INTT, (a, b) => (a < b ? -1 : a > b ? 1 : 0)], atoi: ['s', INTT, (s) => parseInt(s, 10) || 0], atof: ['s', 'float', (s) => parseFloat(s) || 0],
    ledcSetup: ['nnn', 'void', (ch, hz, bits) => { (rt.ledc ||= {})[`c${ch}`] = { bits, hz }; }], ledcAttachPin: ['nn', 'void', (p, ch) => { ((rt.ledc ||= {})[`c${ch}`] ||= { bits: 8 }).pin = p; rt.use(p, 'pwm'); }],
    ledcAttach: ['nnn', 'bool', (p, hz, bits) => { (rt.ledc ||= {})[`p${p}`] = { bits, hz, pin: p }; rt.use(p, 'pwm'); return 1; }],
    ledcWrite: ['nn', 'void', (ch, v) => { const l = rt.ledc?.[`p${ch}`] || rt.ledc?.[`c${ch}`]; if (l && l.pin !== undefined) rt.pwm(l.pin, v / (2 ** l.bits - 1)); }],
    ledcWriteTone: ['nn', 'void', (ch, hz) => { const l = rt.ledc?.[`p${ch}`] || rt.ledc?.[`c${ch}`]; if (l && l.pin !== undefined) rt.tone(l.pin, hz); }],
  };

  function call(n) {
    const { line } = n;
    if (n.f.kind === 'member') return method(n);
    if (n.f.kind !== 'name') not('this call', line);
    const nm = n.f.name;
    if (funcs.has(nm)) return own(funcs.get(nm), n);
    if (nm === 'F' || nm === 'PSTR' || nm === 'String') return conv(expr(n.args[0]), 'str');
    if (nm === 'min' || nm === 'max' || nm === 'constrain' || nm === 'abs' || nm === 'sq') {
      const a = n.args.map((x) => num(expr(x), line)), t = a.map((x) => x.t).reduce(wider, 'bool'), f = a.map((x) => x.f), done = { min: (r) => Math.min(f[0](r), f[1](r)), max: (r) => Math.max(f[0](r), f[1](r)), abs: (r) => Math.abs(f[0](r)), sq: (r) => f[0](r) ** 2, constrain: (r) => { const x = f[0](r), lo = f[1](r), hi = f[2](r); return x < lo ? lo : x > hi ? hi : x; } }[nm];
      if (a.length < { min: 2, max: 2, constrain: 3 }[nm]) wrong(`${nm}() needs more values.`, line);
      return E(t, (r) => as(t, done(r)));
    }
    if (nm === 'bitSet' || nm === 'bitClear' || nm === 'bitWrite') { const l = place(n.args[0]), i = num(expr(n.args[1]), line).f, v = nm === 'bitWrite' ? num(expr(n.args[2]), line).f : () => (nm === 'bitSet' ? 1 : 0); return E('void', (r) => { const m = 1 << i(r); l.set(r, as(l.t, v(r) ? l.get(r) | m : l.get(r) & ~m)); }); }
    if (nm === 'attachInterrupt') {
      const p = num(expr(n.args[0]), line), f = n.args[1]?.kind === 'name' && funcs.get(n.args[1].name), m = n.args[2]?.kind === 'name' ? n.args[2].name : 'CHANGE';
      if (!f) not('attachInterrupt with this function', line);
      const direct = n.args[0].kind !== 'call'; // attachInterrupt(0, …) means pin 2 on an Uno
      fact(p, 'int');
      return E('void', (r) => { const raw = p.f(r), k = rt.use(direct && rt.avr && raw < 2 ? raw + 2 : raw, 'int'); if (k) rt.isr.set(k, { on: m, was: rt.level(k), run: () => { rt.now += 3; f.run([]); } }); });
    }
    if (nm === 'sprintf' || nm === 'snprintf') { const b = expr(n.args[0]), at = nm === 'sprintf' ? 1 : 2, fm = expr(n.args[at]), rest = n.args.slice(at + 1).map(expr), lim = at === 2 ? expr(n.args[1]).f : null; if (b.t !== 'buf') not(nm, line); if (rt.avr && fm.k && /%[^%]*f/.test(fm.k)) rt.noFloat = line; return E(INTT, (r) => { const s = format(fm.f(r), rest.map((x) => x.f(r)), rest); b.f(r).s = lim ? s.slice(0, Math.max(0, lim(r) - 1)) : s; rt.pass(80 * W.call); return s.length; }); }
    if (nm === 'dtostrf') { const v = expr(n.args[0]).f, w = expr(n.args[1]).f, d = expr(n.args[2]).f, b = expr(n.args[3]); return E('void', (r) => { b.f(r).s = v(r).toFixed(d(r)).padStart(w(r)); }); }
    const fn = FN[nm];
    if (!fn) { if (CLASSES[nm]) not(`${nm} made on the spot`, line); not(`the function ${nm}()`, line); }
    const [inn, t, f] = fn, a = n.args.map((x, i) => { const e = expr(x), k = inn[Math.min(i, inn.length - 1)]; return k === 's' ? conv(e, 'str') : k === 'f' ? conv(num(e, line), 'float') : num(e, line); });
    const least = inn.replace(/N/g, '').length;
    if (a.length < least || a.length > inn.length) wrong(`${nm}() needs ${least} value${least === 1 ? '' : 's'}, here are ${a.length}.`, line);
    if (nm in PINS) fact(a[0], PINS[nm] || { INPUT: 'in', OUTPUT: 'out', INPUT_PULLUP: 'pull', INPUT_PULLDOWN: 'down' }[MODE[a[1]?.k]] || 'out');
    if (nm === 'shiftOut') { fact(a[0], 'write'); fact(a[1], 'write'); }
    const g = a.map((x) => x.f), c = cut[t], done = (v) => (t === 'void' ? undefined : t === 'float' ? Math.fround(v) : c ? c(Math.trunc(v)) : v), l = g.length;
    void N;
    return E(t, l === 1 ? (r) => done(f(g[0](r))) : l === 2 ? (r) => done(f(g[0](r), g[1](r))) : (r) => done(f(...g.map((x) => x(r)))));
  }
  /** What can be told of a pin without running: its number is written there. */
  function fact(e, how) { if (e.k !== undefined) (rt.told ||= []).push([how === 'adc' && rt.avr && e.k < 8 ? `A${e.k}` : e.k, how]); }

  function format(f, values, exprs) { let i = 0; return f.replace(/%([-0+ ]*)(\d*)(?:\.(\d+))?(l{0,2}|z)([diufsxXcp%])/g, (m, flags, w, p, l, k) => { if (k === '%') return '%'; const v = values[i], t = exprs[i]?.t; i++; let s = k === 'f' ? (rt.avr ? '?' : Number(v).toFixed(p === undefined ? 6 : Number(p))) : k === 's' ? String(v?.s ?? v) : k === 'c' ? String.fromCharCode(v) : /x/i.test(k) ? (v >>> 0).toString(16) : String(t === 'float' ? 0 : v); if (k === 'X') s = s.toUpperCase(); return flags.includes('-') ? s.padEnd(Number(w)) : s.padStart(Number(w), flags.includes('0') ? '0' : ' '); }); }

  function own(fn, n) {
    const a = n.args.map((x, i) => { const p = fn.params[i]; if (!p) wrong(`${fn.name}() takes ${fn.params.length} value${fn.params.length === 1 ? '' : 's'}, here are ${n.args.length}.`, n.line); const e = expr(x); return p.t === 'str' || isNum(p.t) ? conv(p.t === 'str' ? e : num(e, n.line), p.t).f : e.f; });
    for (const p of fn.params.slice(a.length)) { if (!p.init) wrong(`${fn.name}() needs ${fn.params.length} value${fn.params.length === 1 ? '' : 's'}, here are ${n.args.length}.`, n.line); a.push(p.init); }
    return E(fn.t, (r) => fn.run(a.map((f) => f(r))));
  }

  function method(n) {
    const { line } = n, on = n.f.a, nm = n.f.name;
    if (on.kind === 'name' && /^Serial\d?$/.test(on.name)) return serial(nm, n.args, line, on.name);
    if (on.kind === 'name' && on.name === 'Wire') { if (!['begin', 'setClock', 'setSDA', 'setSCL'].includes(nm)) not(`Wire.${nm}`, line); const a = n.args.map(expr); if (a.length === 2 && nm === 'begin') { fact(a[0], 'sda'); fact(a[1], 'scl'); rt.i2c = [a[0].k, a[1].k]; } return E('void', (r) => { a.forEach((x) => x.f(r)); }); }
    if (on.kind === 'name' && on.name === 'SPI') { if (nm !== 'begin') not(`SPI.${nm}`, line); return K('void', 0); }
    const o = expr(on);
    if (o.t === 'str') return texts(o, on, nm, n.args.map(expr), line);
    if (!o.t.startsWith('obj:')) not(`“.${nm}()” of this`, line);
    const cls = CLASSES[o.t.slice(4)], m = cls.methods[nm];
    if (!m) not(`${o.t.slice(4)}.${nm}()`, line);
    const a = n.args.map(expr), f = o.f, t = { int: INTT }[m.gives] || m.gives || 'void', print = nm === 'print' || nm === 'println' ? printed(a, line) : null;
    if (m.pin) a.slice(0, m.pins || 1).forEach((x) => fact(x, m.pin));
    return E(t, (r) => m.does(f(r), rt, ...(print ? [print(r)] : a.map((x) => x.f(r)))) ?? 0);
  }
  function printed(a, line) {
    if (!a.length) return () => '';
    const x = a[0], d = a[1] ? num(a[1], line).f : null;
    if (x.t === 'float') return (r) => text(x.f(r), 'float', d ? d(r) : 2);
    if (isNum(x.t) && x.t !== 'char' && d) return (r) => { const b = d(r); return x.f(r).toString(b >= 2 ? b : 10).toUpperCase(); };
    if (x.t === 'void') wrong('There is nothing to print: this function gives no value.', line);
    return conv(x, 'str').f;
  }
  function serial(nm, args, line, port) {
    const a = args.map(expr), p = printed(a, line);
    if (port !== 'Serial') { if (nm === 'begin') return E('void', () => {}); if (/^print/.test(nm)) return E('void', (r) => { p(r); }); not(`${port}.${nm}`, line); }
    switch (nm) {
      case 'begin': return E('void', (r) => { rt.baud = a[0] ? a[0].f(r) : 9600; });
      case 'print': return E('void', (r) => rt.print(p(r)));
      case 'println': return E('void', (r) => rt.print(`${p(r)}\r\n`));
      case 'printf': if (avr) not('Serial.printf on an Arduino', line); return E('void', (r) => rt.print(format(a[0].f(r), a.slice(1).map((x) => x.f(r)), a.slice(1))));
      case 'write': return E('void', (r) => rt.print(a[0].t === 'str' ? a[0].f(r) : String.fromCharCode(a[0].f(r))));
      case 'available': return E(INTT, () => { rt.pass(1); return rt.typed.length; });
      case 'read': return E(INTT, () => (rt.typed.length ? rt.typed.shift().charCodeAt(0) : -1));
      case 'peek': return E(INTT, () => (rt.typed.length ? rt.typed[0].charCodeAt(0) : -1));
      case 'parseInt': return E('i32', () => { const s = rt.typed.splice(0).join(''); return parseInt(/-?\d+/.exec(s)?.[0] || '0', 10); });
      case 'parseFloat': return E('float', () => { const s = rt.typed.splice(0).join(''); return parseFloat(/-?\d+(\.\d+)?/.exec(s)?.[0] || '0'); });
      case 'readString': return E('str', () => { rt.pass(1e6); return rt.typed.splice(0).join(''); });
      case 'readStringUntil': return E('str', (r) => { const e = String.fromCharCode(a[0].f(r)); let s = ''; while (rt.typed.length) { const ch = rt.typed.shift(); if (ch === e) break; s += ch; } return s; });
      case 'setTimeout': case 'flush': case 'end': return E('void', () => {});
      default: return not(`Serial.${nm}`, line);
    }
  }
  function texts(o, on, nm, a, line) {
    const f = o.f, s = (i) => conv(a[i], 'str').f, i = (k, d) => (a[k] ? num(a[k], line).f : () => d);
    switch (nm) {
      case 'length': return E(UINT, (r) => f(r).length);
      case 'charAt': return E('char', (r) => f(r).charCodeAt(i(0)(r)) || 0);
      case 'toInt': return E('i32', (r) => parseInt(f(r), 10) || 0);
      case 'toFloat': return E('float', (r) => parseFloat(f(r)) || 0);
      case 'indexOf': return E(INTT, (r) => f(r).indexOf(s(0)(r), i(1, 0)(r)));
      case 'substring': return E('str', (r) => f(r).substring(i(0)(r), i(1, Infinity)(r)));
      case 'startsWith': return E('bool', (r) => (f(r).startsWith(s(0)(r)) ? 1 : 0));
      case 'endsWith': return E('bool', (r) => (f(r).endsWith(s(0)(r)) ? 1 : 0));
      case 'equals': return E('bool', (r) => (f(r) === s(0)(r) ? 1 : 0));
      case 'equalsIgnoreCase': return E('bool', (r) => (f(r).toLowerCase() === s(0)(r).toLowerCase() ? 1 : 0));
      case 'c_str': return E('str', f);
      case 'lastIndexOf': return E(INTT, (r) => f(r).lastIndexOf(s(0)(r)));
      case 'compareTo': return E(INTT, (r) => { const x = f(r), y = s(0)(r); return x < y ? -1 : x > y ? 1 : 0; });
      case 'reserve': return E('bool', () => 1);
      case 'concat': { const l = place(on), g = s(0); return E('bool', (r) => { l.set(r, l.get(r) + g(r)); return 1; }); }
      case 'replace': { const l = place(on), g = s(0), h = s(1); return E('void', (r) => l.set(r, l.get(r).split(g(r)).join(h(r)))); }
      case 'setCharAt': { const l = place(on), g = i(0), h = s(1); return E('void', (r) => { const x = l.get(r), k = g(r); if (k < x.length) l.set(r, x.slice(0, k) + h(r) + x.slice(k + 1)); }); }
      case 'remove': { const l = place(on), g = i(0), h = i(1, Infinity); return E('void', (r) => { const x = l.get(r), k = g(r); l.set(r, x.slice(0, k) + x.slice(k + h(r))); }); }
      case 'trim': case 'toUpperCase': case 'toLowerCase': { const l = place(on), g = { trim: (x) => x.trim(), toUpperCase: (x) => x.toUpperCase(), toLowerCase: (x) => x.toLowerCase() }[nm]; return E('void', (r) => l.set(r, g(l.get(r)))); }
      default: return not(`String.${nm}()`, line);
    }
  }

  // ----- statements: each gives 0 to go on, 1 break, 2 continue, 3 return -----

  const S = rt.avr ? 0.35 : 0.02;
  const inner = (f) => { scope = { names: new Map(), up: scope }; try { return f(); } finally { scope = scope.up; } };
  const many = (list) => { const f = list.map(statement).filter(Boolean), n = f.length; return n === 1 ? f[0] : (r) => { for (let i = 0; i < n; i++) { const x = f[i](r); if (x) return x; } return 0; }; };
  let back;
  function test(n) { const e = expr(n); return e.t.startsWith('obj') ? () => 1 : num(e, n.line).f; }
  const tick = () => { rt.pass(S); if ((rt.steps = (rt.steps || 0) + 1) % 4096 === 0 && Date.now() > rt.wall) { rt.cutShort = true; throw new Over(); } };
  function statement(n) {
    switch (n.kind) {
      case 'expr': { const { f } = expr(n.e); return f ? (r) => { tick(); f(r); return 0; } : null; }
      case 'var': return variable(n, false);
      case 'block': return inner(() => many(n.list));
      case 'if': { const c = test(n.test), a = inner(() => statement(n.then)) || (() => 0), b = n.other ? inner(() => statement(n.other)) || (() => 0) : null; return (r) => { tick(); return c(r) ? a(r) : b ? b(r) : 0; }; }
      case 'while': { const c = test(n.test), b = inner(() => statement(n.body)) || (() => 0); return (r) => { while (tick(), c(r)) { const x = b(r); if (x === 1) break; if (x === 3) return 3; } return 0; }; }
      case 'do': { const c = test(n.test), b = inner(() => statement(n.body)) || (() => 0); return (r) => { do { tick(); const x = b(r); if (x === 1) break; if (x === 3) return 3; } while (c(r)); return 0; }; }
      case 'for': return inner(() => { const a = many(n.init), c = n.test ? test(n.test) : () => 1, s = n.step ? expr(n.step).f : () => 0, b = inner(() => statement(n.body)) || (() => 0); return (r) => { for (a(r); tick(), c(r); s(r)) { const x = b(r); if (x === 1) break; if (x === 3) return 3; } return 0; }; });
      case 'switch': return inner(() => { const on = num(expr(n.on), n.line).f, cases = n.cases.map((k) => ({ v: k.test ? num(expr(k.test), k.line).f : null, f: many(k.list) })); return (r) => { tick(); const v = on(r); let i = cases.findIndex((k) => k.v && k.v(r) === v); if (i < 0) i = cases.findIndex((k) => !k.v); if (i < 0) return 0; for (; i < cases.length; i++) { const x = cases[i].f(r); if (x === 1) return 0; if (x) return x; } return 0; }; });
      case 'break': return () => 1;
      case 'continue': return () => 2;
      case 'return': { if (!n.e) return () => { back = 0; return 3; }; if (ret === 'void') wrong('A function of the type void can’t give a value back.', n.line); const { f } = conv(expr(n.e), ret); return (r) => { back = f(r); return 3; }; }
      default: return not(`“${n.kind}”`, n.line);
    }
  }

  function fresh(t, dims, init, line) {
    if (dims.length) {
      const [d, ...more] = dims;
      if (init && init.kind === 'str') { const s = init.v; return () => [...s, '\0'].map((x) => x.charCodeAt(0)); }
      const list = init ? (init.kind === 'list' ? init.list : not('this beginning of a list', line)) : [], n = d ? d : list.length, parts = Array.from({ length: n }, (_, i) => fresh(t, more, list[i], line));
      if (list.length > n) wrong(`There are ${list.length} values for a list of ${n}.`, line);
      return (r) => parts.map((f) => f(r));
    }
    if (t.startsWith('struct:')) { const fields = structs.get(t.slice(7)), f = fields.map((x, i) => (init ? fresh(x.t0, x.dims, init.kind === 'list' ? init.list[i] : null, line) : x.make)); if (init && init.kind !== 'list') { const e = expr(init).f; return (r) => ({ ...e(r) }); } return (r) => Object.fromEntries(fields.map((x, i) => [x.name, f[i](r)])); }
    if (init) return conv(t === 'str' ? expr(init) : num(expr(init.kind === 'list' ? init.list[0] || { kind: 'num', v: 0 } : init), line), t).f;
    const zero = t === 'str' ? '' : 0;
    return () => zero;
  }

  function variable(n, global) {
    let t = typeOf(n.type, n.line);
    if (t === null) not(`the library type ${n.type.base}`, n.line);
    const dims = n.dims.map((d) => { if (!d) return 0; const e = expr(d); if (e.k === undefined) not('a list whose length is not a fixed number', n.line); return e.k; });
    if (t === 'void') wrong('A variable can’t be of the type void.', n.line);
    if (t === 'auto') t = expr(n.init).t;
    let make, whole2 = t, length;
    if (t.startsWith('obj:')) {
      const cls = CLASSES[t.slice(4)], a = (n.args || []).map(expr);
      if (dims.length) { if (a.length) not('a list of objects made with values', n.line); make = () => Array.from({ length: dims[0] }, () => cls.make(rt, [])); whole2 = `arr:${t}`; } else { (cls.pins || []).forEach(([i, how]) => a[i] && fact(a[i], how)); make = (r) => cls.make(rt, a.map((x) => x.f(r))); }
    } else if (t === 'char' && dims.length === 1) { const s = n.init?.kind === 'str' ? n.init.v : ''; if (n.init && n.init.kind !== 'str') { make = fresh(t, dims, n.init, n.line); whole2 = 'arr:char'; length = dims[0] || n.init.list.length; } else { make = () => ({ s, n: dims[0] || s.length + 1 }); whole2 = 'buf'; } } else {
      make = fresh(t, dims, n.init || (n.args ? n.args[0] : null), n.line);
      if (dims.length) { whole2 = 'arr:'.repeat(dims.length) + t; length = dims[0] || n.init?.list?.length; }
    }
    if (n.type.ref) not('a reference (&) here', n.line);
    const known = !dims.length && isNum(t) && n.init && !assigned.has(n.name) ? conv(expr(n.init), t).k : undefined;
    if (scope && !global && scope.names.has(n.name)) wrong(`“${n.name}” is declared twice.`, n.line);
    if (global || n.type.static) {
      const i = G.length, v = { t: whole2, i, k: known, length, fixed: n.type.const };
      G.push(global ? undefined : make([]));
      (global ? globals : scope.names).set(n.name, v);
      if (global) { if (known === undefined) return () => { G[i] = make([]); }; G[i] = known; }
      return null;
    }
    const v = { t: whole2, i: slots++, local: true, k: undefined, length, fixed: n.type.const };
    scope.names.set(n.name, v);
    return (r) => { r[v.i] = make(r); return 0; };
  }

  // ----- all of it -----

  for (const it of tree.items) if (it.kind === 'struct') {
    structs.set(it.name, it.fields.map((f) => { const t = typeOf(f.type, it.line); if (t === null) not(`the type ${f.type.base}`, it.line); const dims = f.dims.map((d) => expr(d).k); return { name: f.name, t: 'arr:'.repeat(dims.length) + t, t0: t, dims, make: fresh(t, dims, f.init, it.line) }; }));
  } else if (it.kind === 'enum') { let k = -1; if (it.name) enums.add(it.name); for (const [name0, e] of it.list) { k = e ? expr(e).k : k + 1; globals.set(name0, { t: INTT, k }); if (it.name) globals.set(`${it.name}::${name0}`, { t: INTT, k }); } } else if (it.kind === 'func') {
    if (funcs.has(it.name)) not('two functions with one name', it.line);
    funcs.set(it.name, { name: it.name, node: it });
  }
  const start = [];
  for (const it of tree.items) if (it.kind === 'var') { const f = variable(it, true); if (f) start.push(f); }
  for (const f of funcs.values()) {
    f.t = typeOf(f.node.type, f.node.line);
    if (f.t === null) not(`the type ${f.node.type.base}`, f.node.line);
    f.params = f.node.params.map((p) => { if (p.type.ref && !p.type.const) not('a parameter by reference (&)', f.node.line); const t = typeOf(p.type, f.node.line); if (t === null) not(`the type ${p.type.base}`, f.node.line); return { name: p.name, t: p.dims.length ? (t === 'char' ? 'str' : 'arr:'.repeat(p.dims.length) + t) : t, init: p.init ? conv(expr(p.init), t).f : null }; });
  }
  for (const f of funcs.values()) {
    slots = 0;
    ret = f.t;
    f.body = inner(() => { for (const p of f.params) scope.names.set(p.name, { t: p.t, i: slots++, local: true }); return inner(() => many(f.node.body.list)); });
    const deep = { n: 0 };
    f.run = (args) => { if (++deep.n > 200) throw new NotKnown(`${f.name}() calls itself without end`, f.node.line); rt.now += W.call; try { back = 0; const x = f.body(args); return x === 3 ? back : 0; } finally { deep.n--; } };
  }
  for (const need of ['setup', 'loop']) if (!funcs.has(need)) wrong(`The sketch has no ${need}().`, 1);
  return { run() { for (const f of start) f(); funcs.get('setup').run([]); const calm = !/\+\+|--|[-+*\/]=/.test(rt.c.sketch); for (;;) { funcs.get('loop').run([]); rt.keep(); tick(); if (calm) rt.idle(); } } };
}

/** Which pins a sketch uses, read from its text alone, for sketches that can't be run here. */
function scan(c, rt) {
  const s = c.sketch.replace(/\/\/.*|\/\*[^]*?\*\/|(?<=^|\s)#(?!\s*(?:define|include)).*/gm, ''), fixed = new Map();
  for (const m of s.matchAll(/^\s*#\s*define\s+(\w+)\s+\(?(\w+)\)?\s*$|\b(?:int|byte|uint8_t|short|long)\s+(\w+)\s*=\s*(\w+)\s*;|^(\w+)\s*=\s*(\d+)\s*$/gm)) fixed.set(m[1] || m[3] || m[5], m[2] || m[4] || m[6]);
  const value = (w) => { let v = w; for (let i = 0; i < 5 && fixed.has(v); i++) v = fixed.get(v); return v === 'LED_BUILTIN' ? rt.b.led : /^A?\d+$/.test(v) ? v : null; };
  const how = { digitalWrite: 'write', analogWrite: 'pwm', digitalRead: 'read', analogRead: 'adc', tone: 'tone', attach: 'servo', digitalPinToInterrupt: 'int', pulseIn: 'read', ledcAttachPin: 'pwm', ledcAttach: 'pwm' };
  for (const m of s.matchAll(/\b(pinMode|digitalWrite|analogWrite|digitalRead|analogRead|tone|attach|digitalPinToInterrupt|pulseIn|ledcAttachPin|ledcAttach)\s*\(\s*(\w+)\s*(?:,\s*(\w+))?/g)) { const v = value(m[2]), w = m[1] === 'pinMode' ? { OUTPUT: 'out', INPUT: 'in', INPUT_PULLUP: 'pull', INPUT_PULLDOWN: 'down' }[m[3]] : how[m[1]]; if (v !== null && w) rt.use(w === 'adc' && rt.avr && /^\d$/.test(v) ? `A${v}` : v, w); }
  for (const m of s.matchAll(/\bPin\(\s*(\d+)\s*(?:,\s*(?:machine\.)?Pin\.(IN|OUT))?(?:,\s*(?:machine\.)?Pin\.PULL_(UP|DOWN))?/g)) rt.use(m[1], m[3] ? { UP: 'pull', DOWN: 'down' }[m[3]] : m[2] === 'OUT' ? 'out' : 'in');
}

function simulate(c, options = {}) {
  const none = (not, line) => ({ ok: false, not, line, uses: new Map(), states: [], pins: {}, serial: [], servo: {}, screens: {}, pixels: {}, inputs: [], told: [] });
  if (!c.board) return none('there is no board in it');
  if (!c.sketch) return none('there is no sketch');
  const rt = new Machine(c, options);
  rt.later = (ms, f) => { const t = rt.now + ms * 1000, turn = (rt.turns = (rt.turns || 0) + 1); rt.events.push({ t, id: '', change: {}, get text() { if (turn === rt.turns) f(); return ''; } }); rt.events.sort((a, b) => a.t - b.t); };
  let not = '', line = null, mend = '', past = false;
  try {
    const program = c.language === 'python' ? require('./python').compile(c.sketch, rt) : compile(cpp.parse(c.sketch), rt);
    program.run();
  } catch (e) {
    if (e instanceof Over) { /* the time is up, as it should be */ } else if (e.unknown) { not = e.message; ({ line } = e); past = !!e.past; } else if (e.mend) { mend = e.message; ({ line } = e); } else if (e instanceof RangeError || e instanceof TypeError) { not = 'something in the sketch that I can’t follow'; } else throw e;
  }
  for (const [n, how] of rt.told || []) rt.use(n, how);
  if (not) scan(c, rt);
  const seconds = rt.now / 1e6;
  return { ok: !not && !mend, not, mend, past, line, seconds: Math.round(seconds * 1000) / 1000, uses: rt.uses, states: [...rt.states.values()], pins: rt.log.pins, serial: rt.log.serial, servo: rt.log.servo, screens: rt.log.screens, pixels: rt.log.pixels, inputs: rt.log.inputs, unwired: [...rt.unwired], tooBig: rt.tooBig, noFloat: rt.noFloat, silent: rt.silent, i2c: rt.i2c, wanted: rt.wanted || [], cutShort: !!rt.cutShort, missed: rt.cutShort ? rt.events.map((e) => (e.id || e.serial !== undefined ? e.text : '')).filter(Boolean) : [], baud: rt.baud, electric: rt.e, rest: { x: rt.state() } };
}

module.exports = { simulate, Machine, Over, NotKnown };
