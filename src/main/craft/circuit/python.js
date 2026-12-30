'use strict';
// The part of MicroPython that small programs for a Pico or an ESP32 are written in, walked with the clock and the pins of
// ./simulate.js. As there: what is not known is named, and nothing is run as JavaScript.
const { NotKnown } = require('./cpp');

const err = (what, line) => Object.assign(new Error(what), { mend: true, line });
const not = (what, line) => { throw new NotKnown(what, line); };

function lex(text) {
  const out = [], tabs = [0];
  let depth = 0;
  text.replace(/\t/g, '    ').split('\n').forEach((raw, n) => {
    const line = n + 1;
    if (!depth && !/^\s*[^\s#]/.test(raw)) return;
    let i = /^ */.exec(raw)[0].length;
    if (!depth) {
      if (i > tabs[tabs.length - 1]) { tabs.push(i); out.push({ k: 'in', line }); }
      while (i < tabs[tabs.length - 1]) { tabs.pop(); out.push({ k: 'out', line }); }
      if (i !== tabs[tabs.length - 1]) throw err('This line is not indented like the ones around it.', line);
    }
    while (i < raw.length) {
      const rest = raw.slice(i);
      let m;
      if (/^\s/.test(rest)) { i++; continue; }
      if (rest[0] === '#') break;
      if ((m = /^([fFrRbB]?)("""|''')/.exec(rest))) not('a text over several lines', line);
      if ((m = /^([fFrRbB]?)(["'])((?:\\.|(?!\2).)*)\2/.exec(rest))) out.push({ k: 'str', v: /r/i.test(m[1]) ? m[3] : m[3].replace(/\\(n|t|r|\\|'|"|x[\da-f]{2})/g, (x, c) => ({ n: '\n', t: '\t', r: '\r' })[c] ?? (c[0] === 'x' ? String.fromCharCode(parseInt(c.slice(1), 16)) : c)), f: /f/i.test(m[1]), line });
      else if ((m = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?|\.\d+)/.exec(rest))) out.push({ k: 'num', v: Number(m[0].replace(/_/g, '')), float: /^\d*\.|^\d[\d_]*e/i.test(m[0]) && !/^0x/i.test(m[0]), line });
      else if ((m = /^[A-Za-z_]\w*/.exec(rest))) out.push({ k: 'id', v: m[0], line });
      else if ((m = /^(?:\*\*=|\/\/=|<<=|>>=|\*\*|\/\/|<<|>>|[-+*/%&|^<>=!]=|->|:=|[-+*/%&|^~<>=()[\]{},.:;@])/.exec(rest))) { if ('([{'.includes(m[0])) depth++; if (')]}'.includes(m[0])) depth--; out.push({ k: 'op', v: m[0], line }); } else if (rest === '\\') break; else throw err(`“${rest[0]}” does not belong here.`, line);
      i += m[0].length;
    }
    if (!depth && !raw.endsWith('\\')) out.push({ k: 'nl', line });
  });
  while (tabs.length > 1) { tabs.pop(); out.push({ k: 'out', line: 0 }); }
  if (depth > 0) throw err('A bracket is never closed.', out[out.length - 1].line);
  out.push({ k: 'end', line: out[out.length - 1]?.line || 1 });
  return out;
}

class Ret { constructor(v) { this.v = v; } }
const BREAK = {}, GOON = {};
const F = (v) => Object.assign(Object(v), { isFloat: true });
void F;

function compile(text, rt) {
  const T = lex(text);
  let i = 0;
  const now = () => T[i], is = (v) => T[i].v === v && (T[i].k === 'op' || T[i].k === 'id'), eat = (v) => is(v) && !!++i;
  const need = (v) => { if (!eat(v)) throw err(`“${v}” is missing${T[i - 1]?.v !== undefined ? ` after “${T[i - 1].v}”` : ''}.`, (T[i - 1] || T[i]).line); };
  const globals = new Map();
  const base = 1.2; // microseconds for a small step on such a chip
  const tick = () => { rt.pass(base * 4); if ((rt.steps = (rt.steps || 0) + 1) % 2048 === 0 && Date.now() > rt.wall) { rt.cutShort = true; throw new (require('./simulate').Over)(); } };

  // ----- values -----
  const truth = (v) => (Array.isArray(v) ? v.length > 0 : v instanceof Map ? v.size > 0 : !!v && v !== '');
  const str = (v, inside) => (v === null || v === undefined ? 'None' : v === true ? 'True' : v === false ? 'False' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(7)))) : typeof v === 'string' ? (inside ? `'${v}'` : v) : Array.isArray(v) ? (v.tuple ? `(${v.map((x) => str(x, true)).join(', ')}${v.length === 1 ? ',' : ''})` : `[${v.map((x) => str(x, true)).join(', ')}]`) : '<object>');
  const fmt = (v, spec) => { const m = /^(.?[<>^])?(0)?(\d*)(,)?(?:\.(\d+))?([dfsxXb%])?$/.exec(spec); if (!m) not(`the format “${spec}”`); let s = m[6] === 'x' ? v.toString(16) : m[6] === 'X' ? v.toString(16).toUpperCase() : m[6] === 'b' ? v.toString(2) : m[6] === '%' ? `${(v * 100).toFixed(Number(m[5] ?? 6))}%` : m[5] !== undefined && typeof v === 'number' ? v.toFixed(Number(m[5])) : m[6] === 'f' ? v.toFixed(6) : str(v); const w = Number(m[3] || 0), al = m[1]?.slice(-1) || (typeof v === 'number' ? '>' : '<'), fillc = m[2] ? '0' : m[1]?.length > 1 ? m[1][0] : ' '; s = al === '>' ? s.padStart(w, fillc) : al === '<' ? s.padEnd(w, fillc) : s.padStart(Math.ceil((w + s.length) / 2), fillc).padEnd(w, fillc); return s; };

  // ----- expressions: closures of the scope -----
  const OPS = { '+': (a, b) => (Array.isArray(a) ? a.concat(b) : typeof a !== typeof b && (typeof a === 'string' || typeof b === 'string') ? (() => { throw err('A text and a number can’t be added. Use str(…) or an f-text.', 0); })() : a + b), '-': (a, b) => a - b, '*': (a, b) => (typeof a === 'string' ? a.repeat(Math.max(0, b)) : Array.isArray(a) ? Array.from({ length: a.length * Math.max(0, b) }, (_, k) => a[k % a.length]) : a * b), '/': (a, b) => { if (!b) throw err('Something is divided by 0.', 0); return a / b; }, '//': (a, b) => { if (!b) throw err('Something is divided by 0.', 0); return Math.floor(a / b); }, '%': (a, b) => (typeof a === 'string' ? percent(a, b) : ((a % b) + b) % b), '**': (a, b) => a ** b, '<<': (a, b) => a * 2 ** b, '>>': (a, b) => Math.floor(a / 2 ** b), '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b };
  const percent = (s, v) => { const l = Array.isArray(v) ? [...v] : [v]; return s.replace(/%(0?\d*)(?:\.(\d+))?([dfsx%])/g, (m, w, p, k) => { if (k === '%') return '%'; const x = l.shift(), t = k === 'f' ? x.toFixed(Number(p ?? 6)) : k === 'd' ? String(Math.trunc(x)) : k === 'x' ? x.toString(16) : str(x); return t.padStart(Number(w) || 0, w[0] === '0' ? '0' : ' '); }); };
  const same = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, k) => same(x, b[k])) : a === b || (typeof a === 'boolean' && a * 1 === b) || (typeof b === 'boolean' && b * 1 === a));

  function expr() {
    if (is('lambda')) not('lambda', now().line);
    const a = or();
    if (!eat('if')) return a;
    const c = or(); need('else'); const b = expr();
    return (s) => (truth(c(s)) ? a(s) : b(s));
  }
  function or() { let a = and(); while (eat('or')) { const x = a, y = and(); a = (s) => { const v = x(s); return truth(v) ? v : y(s); }; } return a; }
  function and() { let a = no(); while (eat('and')) { const x = a, y = no(); a = (s) => { const v = x(s); return truth(v) ? y(s) : v; }; } return a; }
  function no() { if (eat('not')) { const a = no(); return (s) => !truth(a(s)); } return compare(); }
  function compare() {
    let a = level(0), chain = null;
    while (['==', '!=', '<', '>', '<=', '>=', 'in', 'is', 'not'].includes(now().v) && now().k !== 'str') {
      let op = T[i++].v;
      if (op === 'not') { need('in'); op = 'not in'; } else if (op === 'is' && eat('not')) op = '!=';
      const x = a, b = level(0), has = (l, v) => (typeof l === 'string' ? l.includes(v) : l instanceof Map ? l.has(v) : l.some((q) => same(q, v)));
      const f = { '==': same, is: same, '!=': (p, q) => !same(p, q), '<': (p, q) => p < q, '>': (p, q) => p > q, '<=': (p, q) => p <= q, '>=': (p, q) => p >= q, in: (p, q) => has(q, p), 'not in': (p, q) => !has(q, p) }[op], before = chain, left = before ? before.right : x;
      const right = (s) => (s.last = b(s));
      const test = before ? (s) => { const ok = before.test(s); if (!ok) return false; return f(s.last, right(s)); } : (s) => { const p = left(s); return f(p, right(s)); };
      chain = { test, right };
      a = test;
    }
    return a;
  }
  const LEVELS = [['|'], ['^'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '//', '%']];
  function level(l) {
    if (l === LEVELS.length) return unary();
    let a = level(l + 1);
    while (now().k === 'op' && LEVELS[l].includes(now().v)) { const { v, line } = T[i++], x = a, y = level(l + 1), f = OPS[v]; a = (s) => { const p = x(s), q = y(s); try { return f(p, q); } catch (e) { if (e.mend && !e.line) e.line = line; throw e; } }; }
    return a;
  }
  function unary() { if (eat('-')) { const a = unary(); return (s) => -a(s); } if (eat('+')) return unary(); if (eat('~')) { const a = unary(); return (s) => ~a(s); } const a = post(atom()); if (eat('**')) { const b = unary(); return (s) => a(s) ** b(s); } return a; }
  function args() { const list = [], named = {}; while (!eat(')')) { if (now().k === 'id' && T[i + 1].v === '=' && T[i + 1].k === 'op') { const n = T[i].v; i += 2; named[n] = expr(); } else { if (is('*') || is('**')) not('* in a call', now().line); list.push(expr()); if (is('for')) not('a loop inside brackets', now().line); } if (!is(')')) need(','); } return (s) => [list.map((f) => f(s)), Object.fromEntries(Object.entries(named).map(([k, f]) => [k, f(s)]))]; }
  function post(a) {
    for (;;) {
      const { line } = now();
      if (eat('(')) { const f = a, g = args(); a = (s) => { const fn = f(s); if (typeof fn !== 'function') throw err('This can’t be called.', line); const [l, n] = g(s); rt.now += base * 2; try { return fn(l, n, line); } catch (e) { if ((e.mend || e.unknown) && !e.line) e.line = line; throw e; } }; a.place = null; } else if (eat('[')) {
        const f = a;
        if (is(':')) { i++; const e = is(']') ? null : expr(); need(']'); a = (s) => f(s).slice(0, e ? e(s) : undefined); continue; }
        const g = expr();
        if (eat(':')) { const e = is(']') ? null : expr(); need(']'); a = (s) => f(s).slice(g(s), e ? e(s) : undefined); continue; }
        need(']');
        const at = (l, k) => { if (l instanceof Map) return k; const n = k < 0 ? l.length + k : k; if (n < 0 || n >= l.length) throw err(`A list is read past its end: number ${k} of ${l.length}.`, line); return n; };
        a = (s) => { const l = f(s), k = at(l, g(s)); return l instanceof Map ? l.get(k) : l[k]; };
        a.set = (s, v) => { const l = f(s), k = at(l, g(s)); if (l.put) l.put(k, v); else if (l instanceof Map) l.set(k, v); else l[k] = v; };
      } else if (eat('.')) { const f = a, n = T[i++].v; a = (s) => member(f(s), n, line); a.set = () => not(`“.${n} =”`, line); } else return a;
    }
  }
  function atom() {
    const t = T[i++], { line } = t;
    if (t.k === 'num') return () => t.v;
    if (t.k === 'str') { const parts = [t]; while (now().k === 'str') parts.push(T[i++]); const fs = parts.map((p) => (p.f ? ftext(p.v, line) : () => p.v)); return fs.length === 1 ? fs[0] : (s) => fs.map((f) => f(s)).join(''); }
    if (t.k === 'id') {
      if (t.v === 'True') return () => true;
      if (t.v === 'False') return () => false;
      if (t.v === 'None') return () => null;
      if (['if', 'for', 'while', 'def', 'class', 'return', 'import', 'await', 'yield'].includes(t.v)) throw err(`“${t.v}” does not belong here.`, line);
      const f = (s) => { if (s.vars && s.vars.has(t.v)) return s.vars.get(t.v); if (globals.has(t.v)) return globals.get(t.v); if (BUILT[t.v]) return BUILT[t.v]; throw err(`“${t.v}” is not known here.`, line); };
      f.set = (s, v) => { (s.vars && !s.global.has(t.v) ? s.vars : globals).set(t.v, v); };
      return f;
    }
    if (t.v === '(') { if (eat(')')) return () => Object.assign([], { tuple: true }); const a = expr(); if (is('for')) not('a loop inside brackets', line); if (!is(',')) { need(')'); return a; } const l = [a]; while (eat(',')) if (!is(')')) l.push(expr()); need(')'); const f = (s) => Object.assign(l.map((x) => x(s)), { tuple: true }); f.parts = l; return f; }
    if (t.v === '[') { const l = []; while (!eat(']')) { l.push(expr()); if (is('for')) { i++; const v = names(), src = (need('in'), or()), c = eat('if') ? or() : null; need(']'); return (s) => iter(src(s)).filter((x) => { v(s, x); return !c || truth(c(s)); }).map((x) => { v(s, x); return l[0](s); }); } if (!is(']')) need(','); } return (s) => l.map((x) => x(s)); }
    if (t.v === '{') { const l = []; while (!eat('}')) { const k = expr(); need(':'); l.push([k, expr()]); if (!is('}')) need(','); } return (s) => new Map(l.map(([k, v]) => [k(s), v(s)])); }
    throw err(t.k === 'nl' || t.k === 'end' ? 'Something is missing at the end of this line.' : `“${t.v ?? 'the indentation'}” does not belong here.`, line);
  }
  function ftext(v, line) {
    const parts = [];
    let k = 0;
    while (k < v.length) {
      if (v.startsWith('{{', k) || v.startsWith('}}', k)) { const c = v[k]; parts.push(() => c); k += 2; continue; }
      if (v[k] !== '{') { let e = k; while (e < v.length && !'{}'.includes(v[e])) e++; if (e === k) e++; const s = v.slice(k, e); parts.push(() => s); k = e; continue; }
      let e = k + 1, d = 0;
      for (; e < v.length && !(v[e] === '}' && !d); e++) { if ('([{'.includes(v[e])) d++; if (')]}'.includes(v[e])) d--; }
      const body = v.slice(k + 1, e), m = /^(.*?)(?::([^:\])]*))?$/.exec(body), save = [T.splice(0), i];
      T.push(...lex(m[1].trim())); i = 0;
      const f = expr();
      T.splice(0, T.length, ...save[0]); [, i] = save;
      parts.push((s) => (m[2] ? fmt(f(s), m[2]) : str(f(s))));
      k = e + 1;
    }
    void line;
    return (s) => parts.map((f) => f(s)).join('');
  }
  const iter = (v) => (v instanceof Map ? [...v.keys()] : typeof v === 'string' ? [...v] : v);
  function names() { const l = [atom()]; while (eat(',')) l.push(atom()); return l.length === 1 ? (s, v) => l[0].set(s, v) : (s, v) => l.forEach((n, k) => n.set(s, v[k])); }

  // ----- what the modules bring -----
  const num = (p) => (p && p.gp !== undefined ? p.gp : typeof p === 'string' ? (p === 'LED' ? 25 : Number(/\d+/.exec(p)?.[0])) : p);
  const pinOf = (n) => (rt.b.cpu === 'rp2040' ? `GP${n}` : n);
  const PIN = Object.assign((l, n) => {
    const gp = num(l[0]), mode = l[1] ?? n.mode, pull = l[2] ?? n.pull, value = l[3] ?? n.value, o = { is: 'pin', gp };
    if (mode === 'OUT') rt.mode(pinOf(gp), 'OUTPUT'); else if (mode === 'IN') rt.mode(pinOf(gp), pull === 'UP' ? 'INPUT_PULLUP' : pull === 'DOWN' ? 'INPUT_PULLDOWN' : 'INPUT');
    if (value !== undefined && mode === 'OUT') rt.write(pinOf(gp), truth(value));
    rt.pass(8);
    return Object.assign(o, {
      value: (a) => { rt.pass(3); if (a.length) { rt.write(pinOf(gp), truth(a[0]) ? 1 : 0); if (truth(a[0])) rt.fire(pinOf(gp)); return null; } return rt.modes[rt.name(pinOf(gp))]?.mode === 'out' ? (rt.modes[rt.name(pinOf(gp))].drive ? 1 : 0) : rt.read(pinOf(gp)); },
      on: () => o.value([1]), high: () => o.value([1]), off: () => o.value([0]), low: () => o.value([0]), toggle: () => o.value([o.value([]) ? 0 : 1]),
      init: (a, m) => Object.assign(o, PIN([gp, ...a], m)) && null,
      irq: (a, m) => { const f = a[0] ?? m.handler, on = a[1] ?? m.trigger ?? 'BOTH', k = rt.use(pinOf(gp), 'int'); rt.isr.set(k, { on: { UPUP: 'CHANGE', RISE: 'RISING', FALL: 'FALLING' }[on] || 'CHANGE', was: rt.level(k), run: () => { if (f) f([o], {}); } }); return null; },
    });
  }, { OUT: 'OUT', IN: 'IN', PULL_UP: 'UP', PULL_DOWN: 'DOWN', IRQ_RISING: 'RISE', IRQ_FALLING: 'FALL', OPEN_DRAIN: 'OD' });
  const PWM = (l, n) => {
    const gp = num(l[0]), at = pinOf(gp), o = { is: 'pwm', gp, hz: 1000, d: 0 };
    const set = () => { const servo = o.hz <= 100 && rt.partAt(at, /^servo$/, 'PWM'); if (servo) { rt.set(rt.use(at, 'servo'), { mode: 'out', drive: rt.b.volts, duty: o.d }); const angle = Math.round((o.d / o.hz * 1e6 - 500) / 2000 * 180); if (o.d) (rt.log.servo[servo.id] ||= []).push([rt.now / 1e6, Math.max(0, Math.min(180, angle))]); } else if (rt.partAt(at, /^buzzer$/) || (o.d === 0.5 && rt.c.parts.some((p) => p.type === 'buzzer'))) { rt.use(at, 'tone'); rt.tone(at, o.d ? o.hz : 0); if (rt.modes[rt.name(at)]?.mode !== 'out') rt.mode(at, 'OUTPUT'); } else rt.pwm(at, o.d); rt.pass(6); };
    rt.use(at, 'pwm'); rt.mode(at, 'OUTPUT');
    const duty = (full) => (a) => { if (!a.length) return Math.round(o.d * full); o.d = Math.max(0, Math.min(1, a[0] / full)); set(); return null; };
    Object.assign(o, { freq: (a) => { if (!a.length) return o.hz; o.hz = a[0]; if (o.d) set(); return null; }, duty_u16: duty(65535), duty: duty(1023), duty_ns: (a) => { o.d = a[0] * o.hz / 1e9; set(); return null; }, deinit: () => { o.d = 0; set(); return null; } });
    if (n.freq) o.hz = n.freq;
    if (n.duty_u16) o.duty_u16([n.duty_u16]);
    return o;
  };
  const ADC = Object.assign((l) => { let gp = num(l[0]); if (rt.b.cpu === 'rp2040' && gp < 4) gp += 26; const at = pinOf(gp); rt.use(at, 'adc'); const share = () => { rt.pass(20); if (gp === 30) return 0.216; return Math.max(0, Math.min(1, (rt.volts(rt.name(at)) ?? 0) / rt.b.volts)); }; return { is: 'adc', read_u16: () => Math.floor(share() * 65535), read: () => Math.floor(share() * 4095), read_uv: () => Math.floor(share() * rt.b.volts * 1e6), atten: () => null, width: () => null }; }, { ATTN_11DB: 3, ATTN_0DB: 0, WIDTH_12BIT: 3 });
  const I2C = (l, n) => { const sda = num(n.sda ?? 4), scl = num(n.scl ?? 5); rt.use(pinOf(sda), 'sda'); rt.use(pinOf(scl), 'scl'); rt.i2c = [pinOf(sda), pinOf(scl)]; rt.i2cOf = l[0] ?? 0; const same = (a, b) => rt.c.netOf.get(a) && rt.c.netOf.get(a) === rt.c.netOf.get(b), on = () => rt.c.parts.filter((p) => p.address && same(`${p.id}.SDA`, `board.${rt.name(rt.i2c[0])}`) && same(`${p.id}.SCL`, `board.${rt.name(rt.i2c[1])}`)); return { is: 'i2c', scan: () => on().map((p) => Number(p.address)), on }; };
  const cls = (name) => require('./libraries')[name].methods;
  const dhtType = (type) => (l) => { const o = { pin: pinOf(num(l[0])), type }, m = cls('DHT'); rt.use(o.pin, 'dht'); let t = 0, h = 0; return { measure: () => { t = m.readTemperature.does(o, rt); h = m.readHumidity.does(o, rt); if (Number.isNaN(t)) throw err('The DHT does not answer: check its pin and its type.', 0); return null; }, temperature: () => t, humidity: () => h }; };
  const OLED = (l) => { const p = l[2]?.on?.().find((x) => x.type === 'oled'), rows = Math.floor(l[1] / 8), cols = Math.floor(l[0] / 8), o = { lit: [] }; const clear = () => { o.lit = Array.from({ length: rows }, () => ' '.repeat(cols)); }; clear(); (rt.wanted ||= []).push({ address: l[3] ? `0x${l[3].toString(16)}` : '0x3c', types: /^oled$/, sda: rt.i2c?.[0], scl: rt.i2c?.[1] }); const none = () => null; return { fill: () => { clear(); return null; }, text: (a) => { const y = Math.floor(a[2] / 8), x = Math.floor(a[1] / 8); if (y >= 0 && y < rows) o.lit[y] = (o.lit[y].slice(0, x) + a[0] + o.lit[y].slice(x + a[0].length)).slice(0, cols); return null; }, show: () => { rt.pass(25000); if (p) (rt.log.screens[p.id] ||= []).push([rt.now / 1e6, o.lit.join('\n')]); return null; }, pixel: none, line: none, hline: none, vline: none, rect: none, fill_rect: none, contrast: none, invert: none }; };
  const NEO = (l) => { const m = cls('Adafruit_NeoPixel'), o = { n: l[1], pin: pinOf(num(l[0])), px: Array(l[1]).fill(0), bright: 255 }; m.begin.does(o, rt); const list = Array.from({ length: l[1] }, () => [0, 0, 0]); return Object.assign(list, { put: (k, c) => { list[k] = c; o.px[k] = (c[0] << 16 | c[1] << 8 | c[2]) >>> 0; }, api: { fill: (a) => { for (let k = 0; k < o.n; k++) list.put(k, a[0]); return null; }, write: () => { m.show.does(o, rt); return null; } } }); };
  const TIME = { sleep: (a) => { rt.pass(Math.max(0, a[0]) * 1e6); return null; }, sleep_ms: (a) => { rt.pass(Math.max(0, a[0]) * 1e3); return null; }, sleep_us: (a) => { rt.pass(Math.max(0, a[0])); return null; }, ticks_ms: () => { rt.pass(1); rt.idle(); return Math.floor(rt.now / 1e3); }, ticks_us: () => { rt.pass(1); return Math.floor(rt.now); }, ticks_diff: (a) => a[0] - a[1], ticks_add: (a) => a[0] + a[1], time: () => Math.floor(rt.now / 1e6) };
  const RANDOM = { randint: (a) => rt.random(a[0], a[1] + 1), random: () => rt.random(0, 1e6) / 1e6, choice: (a) => a[0][rt.random(0, a[0].length)], randrange: (a) => (a.length > 1 ? rt.random(a[0], a[1]) : rt.random(0, a[0])), uniform: (a) => a[0] + rt.random(0, 1e6) / 1e6 * (a[1] - a[0]) };
  const MODULES = {
    machine: { Pin: PIN, PWM, ADC, I2C, SoftI2C: I2C, freq: () => 125e6, time_pulse_us: (a) => rt.pulse(pinOf(num(a[0])), a[1], a[2] ?? 1e6) || -2 }, time: TIME, utime: TIME, random: RANDOM, urandom: RANDOM, dht: { DHT11: dhtType(11), DHT22: dhtType(22) }, ssd1306: { SSD1306_I2C: OLED }, neopixel: { NeoPixel: NEO },
    math: { pi: Math.PI, sin: (a) => Math.sin(a[0]), cos: (a) => Math.cos(a[0]), sqrt: (a) => Math.sqrt(a[0]), log: (a) => Math.log(a[0]), exp: (a) => Math.exp(a[0]), floor: (a) => Math.floor(a[0]), ceil: (a) => Math.ceil(a[0]), pow: (a) => a[0] ** a[1], radians: (a) => a[0] * Math.PI / 180, fabs: (a) => Math.abs(a[0]) }, micropython: { const: (a) => a[0] },
  };
  const BUILT = {
    print: (a, n) => { rt.baud ||= 115200; rt.print(`${a.map((v) => str(v)).join(n.sep ?? ' ')}${n.end ?? '\n'}`); return null; }, range: (a) => { const [p, q, st = 1] = a.length === 1 ? [0, a[0]] : a, out = []; for (let k = p; st > 0 ? k < q : k > q; k += st) { out.push(k); if (out.length > 1e6) not('such a long range'); } return out; }, len: (a) => a[0].size ?? a[0].length, int: (a) => { const v = typeof a[0] === 'string' ? parseInt(a[0], a[1] || 10) : Math.trunc(Number(a[0])); if (Number.isNaN(v)) throw err('This text is not a number.', 0); return v; }, float: (a) => Number(a[0]), str: (a) => str(a[0]), bool: (a) => truth(a[0]), abs: (a) => Math.abs(a[0]), min: (a) => Math.min(...(a.length > 1 ? a : a[0])), max: (a) => Math.max(...(a.length > 1 ? a : a[0])), sum: (a) => a[0].reduce((x, y) => x + y, 0), round: (a) => (a[1] ? Number(a[0].toFixed(a[1])) : Math.round(a[0])), list: (a) => [...iter(a[0] || [])], tuple: (a) => Object.assign([...iter(a[0] || [])], { tuple: true }), enumerate: (a) => iter(a[0]).map((v, k) => [k, v]), zip: (a) => iter(a[0]).map((v, k) => a.map((l) => iter(l)[k])), reversed: (a) => [...iter(a[0])].reverse(), chr: (a) => String.fromCharCode(a[0]), ord: (a) => a[0].charCodeAt(0), hex: (a) => `0x${a[0].toString(16)}`, bin: (a) => `0b${a[0].toString(2)}`, sorted: (a) => [...a[0]].sort((x, y) => (x < y ? -1 : 1)),
  };
  function member(o, n, line) {
    if (typeof o === 'string') { const f = { upper: () => o.toUpperCase(), lower: () => o.toLowerCase(), strip: () => o.trim(), split: (a) => o.split(a[0] ?? /\s+/), format: (a, m) => { let k = 0; return o.replace(/\{(\w*)(?::([^}]*))?\}/g, (x, w, sp) => { const v = w === '' ? a[k++] : /^\d+$/.test(w) ? a[w] : m[w]; return sp ? fmt(v, sp) : str(v); }); }, join: (a) => a[0].join(o), replace: (a) => o.split(a[0]).join(a[1]), startswith: (a) => o.startsWith(a[0]), endswith: (a) => o.endsWith(a[0]), isdigit: () => /^\d+$/.test(o), rjust: (a) => o.padStart(a[0]), ljust: (a) => o.padEnd(a[0]), find: (a) => o.indexOf(a[0]) }[n]; return f || not(`text.${n}()`, line); }
    if (o?.api?.[n]) return o.api[n];
    if (Array.isArray(o)) { const f = { append: (a) => { o.push(a[0]); return null; }, pop: (a) => (a.length ? o.splice(a[0], 1)[0] : o.pop()), insert: (a) => { o.splice(a[0], 0, a[1]); return null; }, index: (a) => o.findIndex((x) => same(x, a[0])), clear: () => { o.length = 0; return null; }, reverse: () => { o.reverse(); return null; }, count: (a) => o.filter((x) => same(x, a[0])).length }[n]; return f || not(`list.${n}()`, line); }
    if (o instanceof Map) { const f = { keys: () => [...o.keys()], values: () => [...o.values()], items: () => [...o.entries()], get: (a) => (o.has(a[0]) ? o.get(a[0]) : a[1] ?? null) }[n]; return f || not(`dict.${n}()`, line); }
    if (o === null || o === undefined || !Object.prototype.hasOwnProperty.call(o, n)) return not(`“.${n}”`, line);
    return o[n];
  }

  // ----- statements -----
  function block() {
    need(':');
    if (now().k !== 'nl') return simple();
    i++;
    if (now().k !== 'in') throw err('The lines after “:” have to be indented.', now().line);
    i++;
    const list = [];
    while (now().k !== 'out' && now().k !== 'end') list.push(statement());
    if (now().k === 'out') i++;
    return run(list);
  }
  const run = (list) => (s) => { for (const f of list) { const r = f(s); if (r) return r; } return null; };
  function simple() { const list = [small()]; while (eat(';')) if (now().k !== 'nl') list.push(small()); if (now().k === 'nl') i++; else if (now().k !== 'end') throw err(`“${now().v ?? ''}” does not belong here.`, now().line); return run(list); }
  function small() {
    const { line, v, k } = now();
    if (k === 'id') switch (v) {
      case 'import': { i++; const l = []; do { const n = T[i++].v; l.push([n, eat('as') ? T[i++].v : n]); } while (eat(',')); return () => { for (const [n, as] of l) globals.set(as, MODULES[n] || not(`the module ${n}`, line)); }; }
      case 'from': { i++; const n = T[i++].v; need('import'); const l = [], par = eat('('); if (eat('*')) return () => { for (const [a, b] of Object.entries(MODULES[n] || not(`the module ${n}`, line))) globals.set(a, b); }; do { const x = T[i++].v; l.push([x, eat('as') ? T[i++].v : x]); } while (eat(',')); if (par) need(')'); return () => { const m = MODULES[n] || not(`the module ${n}`, line); for (const [x, as] of l) globals.set(as, m[x] ?? not(`${n}.${x}`, line)); }; }
      case 'pass': i++; return () => null;
      case 'break': i++; return () => BREAK;
      case 'continue': i++; return () => GOON;
      case 'global': { i++; const l = [T[i++].v]; while (eat(',')) l.push(T[i++].v); return (s) => { l.forEach((n) => s.global?.add(n)); }; }
      case 'return': { i++; const e = now().k === 'nl' ? () => null : many(); return (s) => new Ret(e(s)); }
      case 'try': case 'with': case 'class': case 'raise': case 'assert': case 'del': case 'async': case 'nonlocal': return not(`“${v}”`, line);
      default:
    }
    const a = many();
    if (now().k === 'op' && /^(?:\*\*|\/\/|<<|>>|[-+*/%&|^])=$/.test(now().v)) { const f = OPS[T[i++].v.slice(0, -1)], b = many(); if (!a.set) throw err('This can’t be changed.', line); return (s) => { tick(); a.set(s, f(a(s), b(s))); }; }
    if (is('=')) {
      const to = [a];
      while (eat('=')) to.push(many());
      const from = to.pop();
      for (const t of to) if (!t.set && !t.parts) throw err('This can’t be changed.', line);
      return (s) => { tick(); const x = from(s); for (const t of to) t.parts ? t.parts.forEach((p, n) => p.set(s, x[n])) : t.set(s, x); };
    }
    return (s) => { tick(); a(s); };
  }
  function many() { const a = expr(); if (!is(',')) return a; const l = [a]; while (eat(',')) if (now().k !== 'nl' && !is('=')) l.push(expr()); return Object.assign((s) => Object.assign(l.map((f) => f(s)), { tuple: true }), { parts: l }); }
  function loop(s, body) { const r = body(s); return r === BREAK ? 1 : r instanceof Ret ? r : 0; }
  function statement() {
    const { v, k, line } = now();
    if (k === 'in') throw err('This line is indented without a reason.', line);
    if (k === 'id') {
      if (eat('if')) { const c = expr(), a = block(), more = []; let other = null; while (is('elif')) { i++; more.push([expr(), block()]); } if (eat('else')) other = block(); return (s) => { tick(); if (truth(c(s))) return a(s); for (const [t, b] of more) if (truth(t(s))) return b(s); return other ? other(s) : null; }; }
      if (eat('while')) { const c = expr(), b = block(); return (s) => { while (tick(), truth(c(s))) { rt.keep(); const r = loop(s, b); if (r === 1) break; if (r) return r; } return null; }; }
      if (eat('for')) { const n = names(); need('in'); const l = expr(), b = block(); return (s) => { for (const x of iter(l(s))) { tick(); n(s, x); const r = loop(s, b); if (r === 1) break; if (r) return r; } return null; }; }
      if (eat('def')) {
        const n = T[i++].v, ps = [];
        need('(');
        while (!eat(')')) { const p = T[i++].v; if (eat(':')) expr(); ps.push([p, eat('=') ? expr() : null]); if (!is(')')) need(','); }
        if (eat('->')) expr();
        const b = block(), deep = { n: 0 };
        return () => { globals.set(n, (l, m) => { if (++deep.n > 200) not(`${n}() calls itself without end`, line); const s = { vars: new Map(), global: new Set() }; ps.forEach(([p, d], q) => { if (q >= l.length && !(p in m) && !d) throw err(`${n}() needs ${ps.length} values.`, 0); s.vars.set(p, q < l.length ? l[q] : p in m ? m[p] : d(s)); }); try { const r = b(s); return r instanceof Ret ? r.v : null; } finally { deep.n--; } }); };
      }
      void v;
    }
    return simple();
  }
  const all = [];
  while (now().k !== 'end') { if (now().k === 'out') { i++; continue; } all.push(statement()); }
  return { run() { const s = { vars: null, global: new Set() }; for (const f of all) f(s); rt.pass(rt.end); } };
}

module.exports = { compile };
