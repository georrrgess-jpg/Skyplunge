'use strict';
// Reads the source of a shape. It is OpenSCAD's language, so that the same text also opens there and stays editable, but it is
// read here and by nothing else: it can work out numbers and forms and has no way to a file, the network or another program.
//
//   run(source, { library }) => { parts: [{ name, turn, tree, color }], values: { name: number … }, said: ['echo …'] }
//   tree: as ./solid.js takes it; each leaf also says what it is: { solid, is: { kind, m: matrix, … } }
const F = require('./form');

const { bad } = F;
const STEPS = 3e6, LEAVES = 6000, POINTS = 600000, DEEP = 220, SAID = 60;

// ---- reading ----
const TOKEN = /\s+|\/\/[^\n]*|\/\*[^]*?\*\/|("(?:[^"\\]|\\.)*")|(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?)|(\$?[A-Za-z_]\w*)|(&&|\|\||[<>=!]=|[-+*/%^<>=!?:;,.()[\]{}#])/y;
function tokens(text) {
  const out = [];
  let line = 1;
  for (TOKEN.lastIndex = 0; TOKEN.lastIndex < text.length;) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) throw bad(`line ${line}: “${text.slice(at, at + 12).split('\n')[0]}” is not understood`);
    if (m[1]) out.push({ kind: 'text', v: m[1].slice(1, -1).replace(/\\(n|t|.)/g, (_, c) => ({ n: '\n', t: '\t' })[c] || c), line });
    else if (m[2]) out.push({ kind: 'num', v: Number(m[2]), line });
    else if (m[3]) out.push({ kind: 'name', v: m[3], line });
    else if (m[4]) out.push({ kind: m[4], v: m[4], line });
    for (let i = m[0].indexOf('\n'); i >= 0; i = m[0].indexOf('\n', i + 1)) line++;
  }
  out.push({ kind: 'end', v: 'the end', line });
  return out;
}

const LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
class Reader {
  constructor(text) { this.t = tokens(text); this.i = 0; }
  get now() { return this.t[this.i]; }
  is(k) { return this.now.kind === k; }
  word(w) { return this.now.kind === 'name' && this.now.v === w; }
  take(k) { if (this.is(k)) return this.t[this.i++]; return null; }
  need(k) { const t = this.take(k); if (!t) throw bad(`line ${this.now.line}: “${k}” was expected, not “${this.now.v}”`); return t; }

  program() { const out = []; while (!this.is('end')) this.statement(out); return out; }
  block() { const out = []; if (this.take('{')) { while (!this.take('}')) { if (this.is('end')) throw bad(`line ${this.now.line}: a “}” is missing`); this.statement(out); } } else this.statement(out); return out; }

  statement(out) {
    const { line } = this.now;
    if (this.take(';')) return;
    if (this.is('{')) { out.push({ do: 'call', name: 'union', args: [], body: this.block(), line }); return; }
    if (this.word('module') || this.word('function')) {
      const what = this.t[this.i++].v, name = this.need('name').v, params = this.args();
      if (what === 'function') { this.need('='); const e = this.expr(); this.need(';'); out.push({ do: 'function', name, params, e, line }); } else out.push({ do: 'module', name, params, body: this.block(), line });
      return;
    }
    if (this.word('include') || this.word('use')) throw bad(`line ${line}: other files cannot be used. Everything has to be in this source.`);
    if (this.is('name') && this.t[this.i + 1].kind === '=') { const name = this.t[this.i].v; this.i += 2; const e = this.expr(); this.need(';'); out.push({ do: 'set', name, e, line }); return; }
    out.push(this.call());
  }
  call() {
    let off = false;
    while (['*', '%', '#', '!'].includes(this.now.kind)) { if (this.is('*') || this.is('%')) off = true; this.i++; }
    const { line } = this.now, name = this.need('name').v;
    if (name === 'if') {
      this.need('('); const e = this.expr(); this.need(')');
      const body = this.block();
      let other = [];
      if (this.word('else')) (this.i++, (other = this.block()));
      return { do: 'if', e, body, other, line, off };
    }
    const args = this.args(), node = { do: 'call', name, args, body: [], line, off };
    if (!this.take(';')) node.body = this.block();
    return node;
  }
  args() {
    const out = [];
    this.need('(');
    while (!this.take(')')) {
      if (this.is('name') && this.t[this.i + 1].kind === '=') { const name = this.t[this.i].v; this.i += 2; out.push({ name, e: this.expr() }); } else out.push({ e: this.expr() });
      if (!this.take(',') && !this.is(')')) this.need(')');
    }
    // In a definition a bare name is a parameter.
    return out;
  }

  expr() {
    if (this.word('let') && this.t[this.i + 1].kind === '(') { this.i++; const sets = this.args(); return { op: 'let', sets, e: this.expr() }; }
    if (this.word('function') && this.t[this.i + 1].kind === '(') { this.i++; const params = this.args(); return { op: 'fn', params, e: this.expr() }; }
    if ((this.word('assert') || this.word('echo')) && this.t[this.i + 1].kind === '(') { this.i++; this.args(); return this.expr(); }
    const c = this.binary(0);
    if (!this.take('?')) return c;
    const a = this.expr();
    this.need(':');
    return { op: '?', c, a, b: this.expr() };
  }
  binary(k) {
    if (k === LEVELS.length) return this.unary();
    let a = this.binary(k + 1);
    while (LEVELS[k].includes(this.now.kind)) { const t = this.t[this.i++]; a = { op: t.kind, a, b: this.binary(k + 1), line: t.line }; }
    return a;
  }
  unary() { const t = this.now; if (this.take('-')) return { op: 'neg', a: this.unary(), line: t.line }; if (this.take('+')) return this.unary(); if (this.take('!')) return { op: 'not', a: this.unary() }; return this.power(); }
  power() { const a = this.after(); return this.take('^') ? { op: '^', a, b: this.unary() } : a; }
  after() {
    let e = this.atom();
    for (;;) {
      const { line } = this.now;
      if (this.take('[')) { const i = this.expr(); this.need(']'); e = { op: 'at', a: e, i, line }; } else if (this.take('.')) { const n = this.need('name').v, i = 'xyz'.indexOf(n); if (i < 0 || n.length > 1) throw bad(`line ${line}: .${n} is not known`); e = { op: 'at', a: e, i: { op: 'v', v: i }, line }; } else if (this.is('(')) e = { op: 'call', f: e, args: this.args(), line }; else return e;
    }
  }
  atom() {
    const t = this.t[this.i++];
    if (t.kind === 'num' || t.kind === 'text') return { op: 'v', v: t.v };
    if (t.kind === 'name') return { op: t.v === 'true' || t.v === 'false' ? 'v' : t.v === 'undef' ? 'v' : 'name', v: t.v === 'true' ? true : t.v === 'false' ? false : t.v === 'undef' ? undefined : t.v, line: t.line };
    if (t.kind === '(') { const e = this.expr(); this.need(')'); return e; }
    if (t.kind === '[') return this.list();
    throw bad(`line ${t.line}: “${t.v}” does not belong here`);
  }
  list() {
    if (this.take(']')) return { op: 'list', of: [] };
    const one = this.item();
    if (this.take(':')) { let b = this.expr(), step = null; if (this.take(':')) ([step, b] = [b, this.expr()]); this.need(']'); return { op: 'range', a: one, b, step }; }
    const of = [one];
    while (this.take(',')) { if (this.is(']')) break; of.push(this.item()); }
    this.need(']');
    return { op: 'list', of };
  }
  item() {
    if (this.word('for')) { this.i++; const sets = this.args(); return { op: 'for', sets, e: this.item() }; }
    if (this.word('each')) { this.i++; return { op: 'each', e: this.item() }; }
    if (this.word('let') && this.t[this.i + 1].kind === '(') { this.i++; const sets = this.args(); return { op: 'let', sets, e: this.item() }; }
    if (this.word('if')) { this.i++; this.need('('); const c = this.expr(); this.need(')'); const a = this.item(); let b = null; if (this.word('else')) (this.i++, (b = this.item())); return { op: 'when', c, a, b }; }
    if (this.is('(') && this.t[this.i + 1].kind === 'name' && ['for', 'if', 'each'].includes(this.t[this.i + 1].v)) { this.i++; const e = this.item(); this.need(')'); return e; }
    return this.expr();
  }
}

// ---- working it out ----
const num = (v) => typeof v === 'number' && Number.isFinite(v), list = Array.isArray;
const text = (v) => (list(v) ? `[${v.map((x) => (typeof x === 'string' ? `"${x}"` : text(x))).join(', ')}]` : v === undefined ? 'undef' : typeof v === 'number' ? String(Number(v.toPrecision(6))) : v instanceof Range ? `[${v.a} : ${v.step} : ${v.b}]` : String(v));
class Range { constructor(a, step, b) { Object.assign(this, { a, step, b }); } *[Symbol.iterator]() { const n = Math.floor((this.b - this.a) / this.step + 1e-9); for (let i = 0; i <= n; i++) yield this.a + this.step * i; } }
const plus = (a, b, k) => (num(a) && num(b) ? a + k * b : list(a) && list(b) ? a.slice(0, b.length).map((v, i) => plus(v, b[i], k)) : undefined);
function mul(a, b) {
  if (num(a) && num(b)) return a * b;
  if (num(a) && list(b)) return b.map((v) => mul(a, v));
  if (list(a) && num(b)) return a.map((v) => mul(v, b));
  if (list(a) && list(b)) return list(a[0]) ? a.map((r) => mul(r, b)) : list(b[0]) ? b[0].map((_, k) => a.reduce((s, v, i) => s + v * b[i][k], 0)) : a.length === b.length ? a.reduce((s, v, i) => s + v * b[i], 0) : undefined;
}
const same = (a, b) => (list(a) && list(b) ? a.length === b.length && a.every((v, i) => same(v, b[i])) : a === b);
const DEG = 180 / Math.PI, r1 = (f) => (x) => (num(x) ? f(x) : undefined);
const FUNCTIONS = {
  sin: r1(F.sin), cos: r1(F.cos), tan: r1((x) => F.sin(x) / F.cos(x)), asin: r1((x) => Math.asin(x) * DEG), acos: r1((x) => Math.acos(x) * DEG), atan: r1((x) => Math.atan(x) * DEG), atan2: (y, x) => Math.atan2(y, x) * DEG,
  sqrt: r1(Math.sqrt), abs: r1(Math.abs), sign: r1(Math.sign), floor: r1(Math.floor), ceil: r1(Math.ceil), round: r1((x) => Math.sign(x) * Math.round(Math.abs(x))), exp: r1(Math.exp), ln: r1(Math.log), log: r1(Math.log10), pow: (a, b) => a ** b,
  min: (...a) => Math.min(...a.flat()), max: (...a) => Math.max(...a.flat()), norm: (v) => Math.hypot(...v), len: (v) => (list(v) ? v.length : typeof v === 'string' ? [...v].length : undefined),
  cross: (a, b) => (a.length === 2 ? a[0] * b[1] - a[1] * b[0] : [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]),
  concat: (...a) => a.flatMap((v) => (list(v) ? v : [v])), str: (...a) => a.map(text).join(''), chr: (...a) => a.flat().map((c) => String.fromCodePoint(c)).join(''), ord: (s) => String(s).codePointAt(0),
  lookup: (k, t) => { const s = [...t].sort((a, b) => a[0] - b[0]); if (k <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (k <= s[i][0]) return s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * (k - s[i - 1][0])) / (s[i][0] - s[i - 1][0]); return s.at(-1)[1]; },
  is_undef: (v) => v === undefined, is_num: num, is_list: list, is_string: (v) => typeof v === 'string', is_bool: (v) => typeof v === 'boolean',
};
const truth = (v) => !(v === undefined || v === false || v === 0 || v === '' || (list(v) && !v.length));

class Room { // names, and the room around it
  constructor(up, special) { this.up = up; this.vars = new Map(); this.mods = new Map(); this.fns = new Map(); this.special = special || up?.special; }
  find(kind, name) { for (let r = this; r; r = r.up) if (r[kind].has(name)) return r; return null; }
}
/** The nearest of the known names, for a hint. */
function nearest(name, known) {
  const far = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; };
  const [best, d] = known.map((k) => [k, far(name.toLowerCase(), k.toLowerCase())]).sort((a, b) => a[1] - b[1])[0] || ['', 9];
  return d <= Math.max(1, name.length / 3) ? ` Did you mean ${best}?` : '';
}

const PARAMS = { cube: ['size', 'center'], sphere: ['r'], cylinder: ['h', 'r1', 'r2', 'center'], square: ['size', 'center'], circle: ['r'], polygon: ['points', 'paths'], polyhedron: ['points', 'faces'], text: ['text', 'size', 'font'], linear_extrude: ['height', 'center'], rotate_extrude: ['angle'], translate: ['v'], rotate: ['a', 'v'], scale: ['v'], mirror: ['v'], multmatrix: ['m'], color: ['c', 'alpha'], offset: ['r'], resize: ['newsize'], part: ['name', 'turn'], children: ['index'] };
const KNOWN = new Set([...Object.keys(PARAMS), 'union', 'difference', 'intersection', 'hull', 'minkowski', 'render', 'group', 'for', 'intersection_for', 'let', 'echo', 'assert']);

class Machine {
  constructor() { Object.assign(this, { steps: 0, leaves: 0, points: 0, said: [], parts: [], depth: 0 }); }
  tick(line) { if (++this.steps > STEPS) throw bad(`line ${line || '?'}: this takes too many steps. Use fewer pieces or a smaller $fn.`); }

  // -- numbers --
  ev(e, room) {
    this.tick(e.line);
    switch (e.op) {
      case 'v': return e.v;
      case 'name': {
        if (e.v[0] === '$') return room.special[e.v];
        const r = room.find('vars', e.v);
        if (r) return r.vars.get(e.v);
        if (e.v === 'PI') return Math.PI;
        throw bad(`line ${e.line}: “${e.v}” has no value here.${nearest(e.v, this.names(room, 'vars'))}`);
      }
      case 'neg': { const v = this.ev(e.a, room); return num(v) ? -v : mul(-1, v); }
      case 'not': return !truth(this.ev(e.a, room));
      case '&&': return truth(this.ev(e.a, room)) && truth(this.ev(e.b, room));
      case '||': return truth(this.ev(e.a, room)) || truth(this.ev(e.b, room));
      case '?': return truth(this.ev(e.c, room)) ? this.ev(e.a, room) : this.ev(e.b, room);
      case 'list': return this.items(e.of, room);
      case 'range': { const a = this.ev(e.a, room), b = this.ev(e.b, room), s = e.step ? this.ev(e.step, room) : 1; if (![a, b, s].every(num) || !s) throw bad('a range like [0 : 1 : 9] needs numbers, and a step that is not 0'); return new Range(a, s, b); }
      case 'let': return this.ev(e.e, this.sets(e.sets, room));
      case 'fn': return { fn: e, room };
      case 'at': { const a = this.ev(e.a, room), i = this.ev(e.i, room); return typeof a === 'string' ? [...a][i] : a instanceof Range ? [a.a, a.step, a.b][i] : a?.[i]; }
      case 'call': return this.call(e, room);
      default: {
        const a = this.ev(e.a, room), b = this.ev(e.b, room);
        let v;
        switch (e.op) {
          case '+': v = plus(a, b, 1); break; case '-': v = plus(a, b, -1); break; case '*': v = mul(a, b); break;
          case '/': if (b === 0) throw bad(`line ${e.line}: this divides by 0`); v = num(b) ? (num(a) ? a / b : mul(a, 1 / b)) : undefined; break;
          case '%': v = a % b; break; case '^': v = a ** b; break;
          case '==': return same(a, b); case '!=': return !same(a, b); case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b;
        }
        if (v === undefined || Number.isNaN(v)) throw bad(`line ${e.line || '?'}: ${text(a)} ${e.op} ${text(b)} has no result`);
        return v;
      }
    }
  }
  names(room, kind) { const out = []; for (let r = room; r; r = r.up) out.push(...r[kind].keys()); return out; }
  items(of, room) {
    const out = [];
    const one = (e, r) => {
      this.tick(e.line);
      if (e.op === 'for') this.each(e.sets, r, (q) => one(e.e, q));
      else if (e.op === 'each') { const v = e.e.op === 'for' || e.e.op === 'when' ? this.items([e.e], r).flat() : this.ev(e.e, r); out.push(...(v instanceof Range || list(v) ? v : [v])); } else if (e.op === 'let') one(e.e, this.sets(e.sets, r));
      else if (e.op === 'when') { if (truth(this.ev(e.c, r))) one(e.a, r); else if (e.b) one(e.b, r); } else out.push(this.ev(e, r));
      if (out.length > POINTS) throw bad('a list gets too long');
    };
    for (const e of of) one(e, room);
    return out;
  }
  sets(sets, room) { const r = new Room(room, { ...room.special }); for (const { name, e } of sets) if (name) name[0] === '$' ? (r.special[name] = this.ev(e, r)) : r.vars.set(name, this.ev(e, r)); return r; }
  each(sets, room, go) {
    const next = (i, r) => {
      if (i === sets.length) return go(r);
      const v = this.ev(sets[i].e, r);
      for (const x of v instanceof Range || list(v) ? v : typeof v === 'string' ? [...v] : [v]) { this.tick(); const q = new Room(r); q.vars.set(sets[i].name, x); next(i + 1, q); }
    };
    next(0, room);
  }
  call(e, room) {
    const { f } = e;
    let fn = null, home = null;
    if (f.op === 'name') {
      const r = room.find('fns', f.v);
      if (r) ([fn, home] = [r.fns.get(f.v), r]);
      else if (FUNCTIONS[f.v]) { try { return FUNCTIONS[f.v](...e.args.map((a) => this.ev(a.e, room))); } catch (x) { if (x.mend) throw x; throw bad(`line ${e.line}: ${f.v}() cannot work with that`); } }
    }
    if (!fn) {
      const v = f.op === 'name' && !room.find('vars', f.v) ? null : this.ev(f, room);
      if (!v?.fn) throw bad(`line ${e.line}: there is no function ${f.v || ''}().${nearest(f.v || '', [...this.names(room, 'fns'), ...Object.keys(FUNCTIONS)])}`);
      ([fn, home] = [v.fn, v.room]);
    }
    if (++this.depth > DEEP * 4) throw bad(`line ${e.line}: ${f.v}() calls itself without an end`);
    const got = this.ev(fn.e, this.given(fn.params, e.args, room, home, e.line, f.v));
    this.depth--;
    return got;
  }
  /** The room of a function or module, with what it was given. */
  given(params, args, room, home, line, name) {
    const r = new Room(home, { ...room.special }), names = params.map((p) => p.name || p.e.v);
    let i = 0;
    for (const a of args) {
      if (a.name?.[0] === '$') { r.special[a.name] = this.ev(a.e, room); continue; }
      const to = a.name || names[i++];
      if (to === undefined) throw bad(`line ${line}: ${name}() takes only ${names.length} values: ${names.join(', ')}`);
      if (!names.includes(to)) throw bad(`line ${line}: ${name}() has no “${to}”. It knows ${names.join(', ')}.`);
      r.vars.set(to, this.ev(a.e, room));
    }
    params.forEach((p, k) => { if (!r.vars.has(names[k])) r.vars.set(names[k], p.name ? this.ev(p.e, r) : undefined); });
    return r;
  }

  // -- forms --
  /** A block: its definitions first, then its values, then what it makes. @returns [node] */
  body(statements, room, m) {
    for (const s of statements) if (s.do === 'module') room.mods.set(s.name, s); else if (s.do === 'function') room.fns.set(s.name, s);
    const last = new Map(statements.filter((s) => s.do === 'set').map((s) => [s.name, s])), out = [];
    for (const name of new Set(statements.filter((s) => s.do === 'set').map((s) => s.name))) { const v = this.ev(last.get(name).e, room); if (name[0] === '$') room.special[name] = v; else room.vars.set(name, v); }
    for (const s of statements) if ((s.do === 'call' || s.do === 'if') && !s.off) { const got = this.make(s, room, m); if (got.length) out.push(this.join('union', got, s)); } // what one line makes counts as one thing, as in a difference
    return out.filter(Boolean);
  }
  inner(s, room, m) { return this.body(s.body, new Room(room, { ...room.special }), m); }
  round(r, room) { const { $fn, $fa, $fs } = room.special; return $fn > 0 ? Math.max(3, Math.min(400, Math.round($fn))) : Math.ceil(Math.max(Math.min(360 / $fa, (r * 2 * Math.PI) / $fs), 5)); }
  leaf(form, m, is) {
    this.points += form.points.length;
    if (++this.leaves > LEAVES || this.points > POINTS) throw bad('That is too much detail to work out. Use a smaller $fn or fewer pieces.');
    return { solid: F.placed(form, m), is: { ...is, m } };
  }
  flat(rings, m, is) { // flat things keep their matrix until they are pulled up
    const back = m[0][0] * m[1][1] - m[0][1] * m[1][0] < 0;
    return { rings: F.tidy(rings.map((r) => { const q = r.map((p) => F.on(m, p).slice(0, 2)); return back ? q.reverse() : q; })), is: { ...is, m } };
  }

  make(s, room, m) {
    this.tick(s.line);
    if (s.do === 'if') { const body = truth(this.ev(s.e, room)) ? s.body : s.other; return this.body(body, new Room(room, { ...room.special }), m); }
    const own = s.name === 'part' ? null : room.find('mods', s.name); // parts are kept apart here; the module of that name is for OpenSCAD
    if (own) {
      if (++this.depth > DEEP) throw bad(`line ${s.line}: ${s.name}() calls itself without an end`);
      const def = own.mods.get(s.name), r = this.given(def.params, s.args, room, own, s.line, s.name);
      r.kids = { s, room };
      r.special.$children = s.body.filter((x) => x.do === 'call' || x.do === 'if').length;
      const got = this.body(def.body, r, m);
      this.depth--;
      return got.length > 1 ? [this.join('union', got, s)] : got;
    }
    if (!KNOWN.has(s.name)) throw bad(`line ${s.line}: there is no module ${s.name}().${nearest(s.name, [...this.names(room, 'mods'), ...KNOWN])}`);
    try { return this.builtin(s, room, m); } catch (e) { if (e.mend && !/^line /.test(e.message)) e.message = `line ${s.line}, ${s.name}(): ${e.message}`; throw e; }
  }
  join(op, of, s) {
    if (of.length === 1 && op !== 'hull') return of[0];
    const flat = of.filter((n) => n.rings || n.flat).length;
    if (flat && flat < of.length) throw bad(`line ${s.line}: flat outlines and solids are mixed. Pull the flat ones up first with linear_extrude(height = …).`);
    return { op, of, ...(flat && { flat: true }) };
  }

  builtin(s, room, m) {
    const p = {}, names = PARAMS[s.name] || [];
    if (s.name === 'for' || s.name === 'intersection_for') { const out = []; this.each(s.args, room, (r) => out.push(...this.inner(s, r, m))); return out.length ? [this.join(s.name === 'for' ? 'union' : 'intersection', out, s)] : []; }
    if (s.name === 'let') return this.inner(s, this.sets(s.args, room), m);
    let k = 0;
    const special = { ...room.special };
    for (const a of s.args) { const v = this.ev(a.e, room); if (a.name?.[0] === '$') special[a.name] = v; else p[a.name || names[k++] || k] = v; }
    if (s.name === 'echo') { if (this.said.length < SAID) this.said.push(Object.values(p).map(text).join(', ')); return []; }
    if (s.name === 'assert') { if (!truth(p[1] ?? p.condition ?? Object.values(p)[0])) throw bad(`the source itself says that this must not be: ${text(Object.values(p)[1] ?? '')}`); return this.inner(s, room, m); }
    const here = new Room(room, special), n = (v, what) => { if (!num(v)) throw bad(`${what} has to be a number, not ${text(v)}`); return v; }, over = (v, what) => { if (!(n(v, what) > 0)) throw bad(`${what} has to be more than 0, not ${text(v)}`); return v; };
    const v3 = (v, what, rest = 0) => { const q = num(v) ? [v, v, v] : v; if (!list(q) || !q.slice(0, 3).every(num)) throw bad(`${what} has to be like [x, y, z], not ${text(v)}`); return [q[0] ?? rest, q[1] ?? rest, q[2] ?? rest]; };
    const within = (mm) => { const got = this.inner(s, here, F.times(m, mm)); return got.length > 1 ? [this.join('union', got, s)] : got; };
    const center = truth(p.center), round = (r) => this.round(r, here);
    switch (s.name) {
      case 'cube': { const size = v3(p.size ?? 1, 'the size').map((v) => over(v, 'each side')); return [this.leaf(F.box(size, center), m, { kind: 'cube', size, center })]; }
      case 'sphere': { const r = over(p.d !== undefined ? p.d / 2 : p.r ?? 1, 'the radius'); return [this.leaf(F.ball(r, round(r)), m, { kind: 'sphere', r })]; }
      case 'cylinder': {
        const h = over(p.h ?? 1, 'the height'), half = (v) => (v === undefined ? undefined : v / 2), a = half(p.d1) ?? half(p.d) ?? p.r1 ?? p.r ?? 1, b = half(p.d2) ?? half(p.d) ?? p.r2 ?? p.r ?? p.r1 ?? 1;
        if (n(a, 'the radius') < 0 || n(b, 'the radius') < 0 || (!a && !b)) throw bad('a radius cannot be less than 0');
        const sides = round(Math.max(a, b));
        return [this.leaf(F.cone(h, a, b, center, sides), m, { kind: 'cylinder', h, r1: a, r2: b, center, sides })];
      }
      case 'polyhedron': { if (!list(p.points) || !list(p.faces)) throw bad('it needs points and faces'); return [this.leaf({ points: p.points.map((q) => v3(q, 'a point')), faces: p.faces.map((f) => [...f].reverse()), dents: true }, m, { kind: 'mesh' })]; }
      case 'square': { const z = num(p.size ?? 1) ? [p.size ?? 1, p.size ?? 1] : p.size, [w, h] = [over(z[0], 'the width'), over(z[1], 'the depth')], [x, y] = center ? [-w / 2, -h / 2] : [0, 0]; return [this.flat([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], m, { kind: 'square', size: [w, h], center })]; }
      case 'circle': { const r = over(p.d !== undefined ? p.d / 2 : p.r ?? 1, 'the radius'); return [this.flat([F.ring(r, round(r))], m, { kind: 'circle', r, sides: round(r) })]; }
      case 'polygon': {
        if (!list(p.points) || p.points.length < 3) throw bad('it needs at least three points like [x, y]');
        const all = p.points.map((q) => { const [x, y] = v3(q, 'a point'); return [x, y]; }), paths = p.paths?.length ? (list(p.paths[0]) ? p.paths : [p.paths]) : [all.map((_, i) => i)];
        const rings = paths.map((f, i) => { const r = f.map((j) => all[j]), a = r.reduce((q, [x, y], j) => { const [u, w] = r[(j + 1) % r.length]; return q + x * w - u * y; }, 0); return a > 0 === !i ? r : [...r].reverse(); });
        crossing(rings);
        return [this.flat(rings, m, { kind: 'polygon', points: rings })];
      }
      case 'text': { const style = String(p.font || ''), t = String(p.text ?? ''), rings = F.letters(t, { size: over(p.size ?? 10, 'the size'), bold: /bold/i.test(style), italic: /italic/i.test(style), halign: p.halign, valign: p.valign, spacing: p.spacing ?? 1, steps: Math.max(2, Math.min(8, Math.round((special.$fn || 32) / 8))) }); return rings.length ? [this.flat(rings, m, { kind: 'text', text: t, size: p.size ?? 10, bold: /bold/i.test(style), halign: p.halign, valign: p.valign })] : []; }
      case 'translate': return within(F.move(v3(p.v ?? 0, 'the way')));
      case 'rotate': return within(p.v !== undefined && num(p.a) ? F.about(p.a, v3(p.v, 'the axis')) : num(p.a) ? F.spin(0, 0, p.a) : F.spin(...v3(p.a ?? 0, 'the angles')));
      case 'scale': return within(F.scale(v3(p.v ?? 1, 'the factors', 1)));
      case 'mirror': return within(F.flip(v3(p.v ?? [1, 0, 0], 'the direction')));
      case 'multmatrix': return within(p.m.slice(0, 3).map((r) => [0, 1, 2, 3].map((i) => n(r[i] ?? 0, 'a number of the matrix'))));
      case 'color': { const got = this.inner(s, here, m); const c = colour(p.c); return got.map((g) => ({ ...(g.op ? g : { op: 'union', of: [g], flat: !!g.rings }), color: g.color || c })); }
      case 'part': {
        if (this.within) throw bad('a part cannot stand in another part');
        this.within = true;
        const got = this.inner(s, here, m);
        this.within = false;
        if (got.length) this.parts.push({ name: String(p.name ?? `part ${this.parts.length + 1}`), turn: p.turn === undefined ? [0, 0, 0] : v3(p.turn, 'turn'), tree: this.join('union', got, s) });
        return [];
      }
      case 'children': {
        const owner = (() => { for (let r = room; r; r = r.up) if (r.kids) return r.kids; return null; })();
        if (!owner) return [];
        const all = owner.s.body.filter((x) => x.do === 'call' || x.do === 'if'), rest = owner.s.body.filter((x) => x.do !== 'call' && x.do !== 'if'), want = p.index === undefined ? all : [...(num(p.index) ? [p.index] : p.index)].map((i) => all[i]).filter(Boolean);
        const seen = {}; // $ names that a module sets reach what it was given
        for (const [k2, v] of Object.entries(room.special)) if (k2 !== '$children') seen[k2] = v;
        return this.body([...rest, ...want], new Room(owner.room, { ...owner.room.special, ...seen }), m);
      }
      case 'render': case 'group': case 'union': { const got = this.inner(s, here, m); return got.length ? [this.join('union', got, s)] : []; }
      case 'difference': case 'intersection': { const got = this.inner(s, here, m); if (!got.length) return []; return got.length === 1 ? got : [this.join(s.name, got, s)]; }
      case 'linear_extrude': {
        const h = over(p.height ?? p.h ?? 100, 'the height'), got = this.inner(s, here, F.ONE);
        if (!got.length) return [];
        this.flatOnly(got);
        const z = p.scale === undefined ? [1, 1] : num(p.scale) ? [p.scale, p.scale] : p.scale, twist = p.twist || 0, plain = !twist && z[0] === 1 && z[1] === 1, tree = this.join('union', got, s);
        const up = (t) => { // straight up, each outline is a solid of its own, which stays quick and exact
          if (!t.rings) return { op: t.op, of: t.of.map(up), ...(t.color && { color: t.color }) };
          if (!t.rings.length) return { op: 'union', of: [] };
          return this.leaf(F.extrude(t.rings, h, { center }), m, { kind: 'extrude', h, center, flat: t.is, rings: t.rings });
        };
        if (plain) return [up(tree)];
        const rings = F.flatten(tree), slices = p.slices ?? (twist ? Math.max(2, Math.ceil((Math.abs(twist) / 360) * Math.max(24, this.round(Math.max(...rings.flat().map((q) => Math.hypot(...q)), 1), here)))) : 1);
        return rings.length ? [this.leaf(F.extrude(rings, h, { center, twist, slices: Math.max(1, Math.min(400, Math.round(slices))), scale: z }), m, { kind: 'mesh' })] : [];
      }
      case 'rotate_extrude': {
        const got = this.inner(s, here, F.ONE), angle = p.angle ?? 360;
        if (!got.length) return [];
        this.flatOnly(got);
        const rings = F.flatten(this.join('union', got, s)), n1 = round(Math.max(...rings.flat().map((q) => Math.abs(q[0])), 0.1));
        return rings.length ? [this.leaf(F.turn(rings, n(angle, 'the angle'), Math.abs(angle) >= 360 ? n1 : Math.max(2, Math.ceil((n1 * Math.abs(angle)) / 360))), m, { kind: 'turned', rings, angle })] : [];
      }
      case 'offset': {
        const got = this.inner(s, here, F.ONE);
        if (!got.length) return [];
        this.flatOnly(got);
        const r = p.r ?? p.delta ?? 1, how = p.delta !== undefined && p.r === undefined ? (truth(p.chamfer) ? 'cut' : 'sharp') : 'round';
        return [this.flat(F.offset(F.flatten(this.join('union', got, s)), n(r, 'r'), how, round(Math.abs(r))), m, { kind: 'polygon' })];
      }
      case 'hull': {
        const got = this.inner(s, here, F.ONE);
        if (!got.length) return [];
        const tree = this.join('union', got, s);
        if (tree.rings || tree.flat) return [this.flat([F.hull2(F.flatten(tree).flat())], m, { kind: 'polygon' })];
        return [this.leaf(F.hull(this.cloud(tree)), m, { kind: 'mesh', convex: true })];
      }
      case 'minkowski': {
        const got = this.inner(s, here, F.ONE);
        if (got.length < 2) return got.length ? this.inner(s, here, m) : [];
        if (got[0].rings || got[0].flat) throw bad('minkowski() is not known for flat outlines. Use offset(r = …).');
        const round3 = (t) => { const pts = t.solid && convex(t.is) ? this.cloud(t) : null; if (!pts) throw bad('minkowski() works here only for simple forms without dents. For rounded edges use rbox() or hull() of balls.'); return pts; };
        let sum = round3(got[0]);
        for (const g of got.slice(1)) { const q = round3(g); if (sum.length * q.length > 60000) throw bad('minkowski() of forms with so many corners takes too long. Use rbox(), or hull() of balls, or a smaller $fn.'); const f = F.hull(sum.flatMap((a) => q.map((b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]))), used = new Set(f.faces.flat()); sum = f.points.filter((_, i) => used.has(i)); }
        return [this.leaf(F.hull(sum), m, { kind: 'mesh', convex: true })];
      }
      case 'resize': {
        const got = this.inner(s, here, F.ONE);
        if (!got.length) return [];
        const tree = this.join('union', got, s), want = v3(p.newsize ?? p.v ?? 0, 'the new size'), auto = p.auto !== undefined && [].concat(p.auto).some(truth);
        const at = tree.rings || tree.flat ? F.flatten(tree).flat().map(([x, y]) => [x, y, 0]) : this.cloud(tree), now = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (const q of at) (lo = Math.min(lo, q[k])), (hi = Math.max(hi, q[k])); return hi - lo; });
        const by = want.map((v, k) => (v > 0 && now[k] > 1e-9 ? v / now[k] : 0)), most = auto ? Math.max(...by) || 1 : 1;
        return within(F.scale(by.map((v) => v || most)));
      }
    }
    return [];
  }
  flatOnly(got) { if (got.some((g) => !g.rings && !g.flat)) throw bad('it needs flat outlines in it, such as square, circle, polygon or text, not solids'); }
  /** All corners that can be on the outside, for a skin around them. */
  cloud(t) {
    if (t.solid) return t.solid.p.map((q) => q.map((v) => v / 1e5));
    if (t.op === 'union') return t.of.flatMap((c) => this.cloud(c));
    return require('./solid').compute(t).points;
  }
}
const convex = (is) => ['cube', 'sphere', 'cylinder'].includes(is.kind) || is.convex || (is.kind === 'extrude' && ['square', 'circle'].includes(is.flat?.kind));
const COLORS = { red: '#d64545', green: '#3f9b57', blue: '#3d78c9', yellow: '#f0c63c', orange: '#ee8b3a', white: '#f2f2f0', black: '#33363b', gray: '#9aa0a6', grey: '#9aa0a6', silver: '#c3c7cb', pink: '#ec93b4', purple: '#8a5fbf', brown: '#8d6748', gold: '#d9ae3f', teal: '#2f9c95', navy: '#2f4470', lightblue: '#8fc1ea', lightgray: '#c9cdd1', darkgray: '#6b7076' };
const colour = (c) => (list(c) ? `#${c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}` : /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(c || '') ? c : COLORS[String(c || '').toLowerCase()] || '#e8a33d');

/** An outline that crosses itself has no inside. */
function crossing(rings) {
  const e = rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]]));
  if (e.length > 1500) return;
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) { const [a, b] = e[i], [c, d] = e[j]; if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) throw bad(`the outline crosses itself, between ${text(a)} ${text(b)} and ${text(c)} ${text(d)}. Give its points in order round the edge.`); }
}

/** @param options { library: more source, whose modules can be used } */
function run(source, { library = '' } = {}) {
  const machine = new Machine(), special = { $fn: 0, $fa: 4, $fs: 0.5, $t: 0, $children: 0, $preview: false };
  const base = new Room(null, special);
  if (library) machine.body(typeof library === 'string' ? new Reader(library).program() : library, base, F.ONE);
  const room = new Room(base, special), program = new Reader(source).program(), rest = machine.body(program, room, F.ONE);
  if (rest.length) machine.parts.unshift({ name: '', turn: [0, 0, 0], tree: rest.length > 1 ? machine.join('union', rest, { line: 1 }) : rest[0] });
  for (const p of machine.parts) if (p.tree.rings || p.tree.flat) throw bad('Everything that is left is flat. Pull it up with linear_extrude(height = …).');
  const names = new Map(); // two parts with one name would write over each other
  for (const p of machine.parts) { const k = (p.name || 'part').toLowerCase(), c = (names.get(k) || 0) + 1; names.set(k, c); if (c > 1) p.name = `${p.name || 'part'} ${c}`; }
  return { parts: machine.parts, values: Object.fromEntries([...room.vars].filter(([, v]) => num(v) || typeof v === 'string' || (list(v) && v.length < 4 && v.every(num)))), said: machine.said, program };
}

module.exports = { run, Reader, KNOWN };
