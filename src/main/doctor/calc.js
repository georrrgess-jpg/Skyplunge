'use strict';
// Works formulas out on this PC, as far as it knows their functions. It is only believed where it comes to the same
// result as the one that was saved in the file. Everything else is "not known", never a guess.
const { format, show } = require('./styles');
const { meet } = require('./refs');

const UNKNOWN = Symbol('unknown'), MOST = 3e6; // cells that one question may look at
const err = (e) => ({ e });
const isErr = (v) => !!v && typeof v === 'object' && v.e !== undefined;
const isArr = (v) => !!v && typeof v === 'object' && !!v.m;
const isRef = (v) => !!v && typeof v === 'object' && !!v.ref;
class Stop extends Error {}
const unknown = () => { throw new Stop('unknown'); };
class Fail extends Error { constructor(e) { super(e); this.e = e; } }
const fail = (e) => { throw new Fail(e); };

// Days as Excel counts them from 1900. A workbook that counts from 1904 has a number 1,462 lower for the same day; see dated().
const EPOCH = 25569, LATE = 1462;
const toDate = (n) => new Date(Math.round((n - EPOCH) * 86400e3)), toDay = (y, m, d) => Date.UTC(y, m, d) / 86400e3 + EPOCH;
function numberOf(s) {
  const t = s.trim();
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(t)) return Number(t);
  const m = /^(-?)\$?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(%?)$/.exec(t);
  if (m) return (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, '')) / (m[3] ? 100 : 1);
  return NaN;
}
const alike = (a, b) => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= Math.max(1e-6, Math.abs(a) * 1e-9, Math.abs(b) * 1e-9);
  if (isErr(a) || isErr(b)) return isErr(a) && isErr(b) && a.e === b.e;
  return (a ?? '') === (b ?? '');
};

class Calc {
  /** @param edits Map of cell -> { v } or { tree } or { gone }, @param open the cells that are worked out anew; all of them without it
   *  @param shown rows that are no longer hidden: Set of `${n}:${r}` */
  constructor(model, { edits = new Map(), open = null, shown = null } = {}) {
    Object.assign(this, { model, edits, open, shown, memo: new Map(), going: new Set(), looked: 0 });
  }
  /** What a cell comes to: a number, a text, true, null or { e }; or UNKNOWN. */
  value(cell) {
    try { return this.of(cell); } catch (e) { if (e instanceof Stop || e instanceof RangeError) return UNKNOWN; throw e; }
  }
  of(cell) {
    if (!cell) return null;
    const edit = this.edits.get(cell);
    if (!edit && (cell.f === undefined || (this.open && !this.open.has(cell)))) return cell.v;
    if (edit && edit.tree === undefined) return edit.v ?? null;
    if (this.memo.has(cell)) { const v = this.memo.get(cell); if (v === UNKNOWN) unknown(); return v; }
    if (this.going.has(cell)) unknown(); // a ring
    if (this.going.size > 1500) unknown();
    const tree = edit ? edit.tree : cell.tree;
    if (!tree || cell.array || cell.spills) { this.memo.set(cell, UNKNOWN); unknown(); }
    this.going.add(cell);
    let v;
    try {
      v = this.single(this.run(tree, cell), cell);
      if (v === null) v = 0; // a formula that points at an empty cell shows nought
      if (typeof v === 'number' && !Number.isFinite(v)) v = err('#NUM!');
    } catch (e) {
      if (e instanceof Fail) v = err(e.e);
      else { this.memo.set(cell, UNKNOWN); if (e instanceof RangeError) unknown(); throw e; }
    } finally { this.going.delete(cell); }
    this.memo.set(cell, v);
    return v;
  }
  look(n, r, c) { if (++this.looked > MOST) unknown(); return this.of(this.model.cell(n, r, c)); }

  // --- values ------------------------------------------------------------------------------------
  array(v) {
    if (isRef(v)) {
      const { n, r1, r2, c1, c2 } = v.ref;
      return Array.from({ length: r2 - r1 + 1 }, (_, i) => Array.from({ length: c2 - c1 + 1 }, (_, j) => this.look(n, r1 + i, c1 + j)));
    }
    return isArr(v) ? v.m : [[v]];
  }
  /** One value, as an ordinary cell takes it: of a range the one in the same row or column. */
  single(v, home) {
    if (isRef(v)) {
      const { n, r1, r2, c1, c2 } = v.ref;
      if (r1 === r2 && c1 === c2) return this.look(n, r1, c1);
      if (c1 === c2 && home.r >= r1 && home.r <= r2) return this.look(n, home.r, c1);
      if (r1 === r2 && home.c >= c1 && home.c <= c2) return this.look(n, r1, home.c);
      return unknown(); // newer versions of Excel fill several cells here
    }
    return isArr(v) ? v.m[0][0] : v;
  }
  number(v) {
    if (isErr(v)) fail(v.e);
    if (v === null || v === undefined) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = numberOf(v);
    return Number.isNaN(n) ? (/\d[-/.]\d/.test(v) ? unknown() : fail('#VALUE!')) : n;
  }
  text(v) {
    if (isErr(v)) fail(v.e);
    return v === null || v === undefined ? '' : v === true ? 'TRUE' : v === false ? 'FALSE' : typeof v === 'number' ? String(Number(v.toPrecision(15))) : v;
  }
  truth(v) {
    if (isErr(v)) fail(v.e);
    if (typeof v === 'string') return /^true$/i.test(v) ? true : /^false$/i.test(v) ? false : fail('#VALUE!');
    return !!v;
  }
  /** The numbers of arguments as SUM sees them: text and yes or no in cells do not count, typed ones do. */
  *numbers(args, home, { skip = null, all = false } = {}) {
    for (const a of args) {
      const v = this.run(a, home);
      for (const u of isRef(v) && v.more ? v.more.map((x) => ({ ref: x.ref || x })) : [v]) {
        if (isRef(u)) for (const cell of this.model.filled(u.ref)) {
          if (skip?.(cell)) continue;
          if (++this.looked > MOST) unknown();
          const x = this.of(cell);
          if (isErr(x)) fail(x.e);
          if (typeof x === 'number') yield x;
          else if (all && x !== null) yield typeof x === 'boolean' ? Number(x) : 0;
        } else if (isArr(u)) for (const x of u.m.flat()) { if (isErr(x)) fail(x.e); if (typeof x === 'number') yield x; }
        else if (u !== null || a.k !== 'none') yield this.number(u);
      }
    }
  }

  // --- the tree -------------------------------------------------------------------------------------
  run(t, home) {
    switch (t.k) {
      case 'num': case 'str': case 'bool': return t.v;
      case 'err': return err(t.v);
      case 'none': return null;
      case 'group': return this.run(t.a, home);
      case 'arr': return { m: t.rows };
      case 'ref': return this.ref(this.model.places(t, home));
      case 'union': { const all = t.all.map((x) => this.run(x, home)); if (!all.every(isRef)) unknown(); return { ref: all[0].ref, more: all.map((x) => x.ref) }; }
      case 'name': {
        if (t.table !== undefined) { const p = this.model.table(t, home); return p ? { ref: p } : unknown(); }
        const n = this.model.named(t, home);
        if (!n?.tree || this.going.size > 1000) return unknown();
        return this.run(n.tree, home);
      }
      case 'pct': return this.each(this.run(t.a, home), home, (v) => this.number(v) / 100);
      case 'un': return t.op === '@' ? this.single(this.run(t.a, home), home) : t.op === '+' ? this.run(t.a, home) : this.each(this.run(t.a, home), home, (v) => -this.number(v));
      // Two ranges with a blank between them: the cells that lie in both.
      case 'cross': {
        const a = this.run(t.a, home), b = this.run(t.b, home);
        if (isErr(a)) return a;
        if (isErr(b)) return b;
        if (!isRef(a) || !isRef(b) || a.more || b.more) return unknown();
        const both = meet(a.ref, b.ref);
        return both ? { ref: both } : err('#NULL!');
      }
      case 'bin': return this.two(t.op, this.run(t.a, home), this.run(t.b, home), home);
      case 'fn': return Object.hasOwn(F, t.name) ? F[t.name].call(this, t.args, home) : unknown();
      default: return unknown();
    }
  }
  ref(places) {
    if (places.some((p) => p.bad)) return err('#REF!');
    if (places.some((p) => p.link !== undefined)) return unknown();
    return places.length > 1 ? { ref: places[0], more: places } : { ref: places[0] };
  }
  /** In a range every cell for itself, or the one value that is meant. */
  each(v, home, fn) {
    const one = (x) => { try { return fn(x); } catch (e) { if (e instanceof Fail) return err(e.e); throw e; } };
    if (this.wide && (isRef(v) || isArr(v))) return { m: this.array(v).map((r) => r.map(one)) };
    return fn(this.single(v, home));
  }
  two(op, a, b, home) {
    const one = (x, y) => this.sign(op, x, y);
    const many = (v) => isArr(v) || (isRef(v) && (v.ref.r1 !== v.ref.r2 || v.ref.c1 !== v.ref.c2));
    if (!(isArr(a) || isArr(b) || (this.wide && (many(a) || many(b))))) return one(this.single(a, home), this.single(b, home));
    const x = this.array(a), y = this.array(b), h = Math.max(x.length, y.length), w = Math.max(x[0].length, y[0].length), pick = (m, i, j) => { const r = m[m.length === 1 ? 0 : i]; return r ? r.length === 1 ? r[0] : j < r.length ? r[j] : err('#N/A') : err('#N/A'); };
    return { m: Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => { try { return one(pick(x, i, j), pick(y, i, j)); } catch (e) { if (e instanceof Fail) return err(e.e); throw e; } })) };
  }
  sign(op, a, b) {
    if (isErr(a)) fail(a.e);
    if (isErr(b)) fail(b.e);
    if (op === '&') return this.text(a) + this.text(b);
    if ('=<><=>='.includes(op)) {
      const d = this.compare(a, b);
      return op === '=' ? d === 0 : op === '<>' ? d !== 0 : op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0;
    }
    const x = this.number(a), y = this.number(b);
    if (op === '+' || op === '-') { const s = op === '+' ? x + y : x - y; return Math.abs(s) < 1e-15 * Math.max(Math.abs(x), Math.abs(y)) * 4 ? 0 : s; }
    if (op === '*') return x * y;
    if (op === '/') return y === 0 ? fail('#DIV/0!') : x / y;
    if (op === '^') return x === 0 && y === 0 ? fail('#NUM!') : x ** y;
    return unknown();
  }
  compare(a, b) {
    const rank = (v) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
    a ??= typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
    b ??= typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (typeof a === 'string') { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; }
    const d = Number(a) - Number(b);
    return Math.abs(d) <= 1e-13 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : d;
  }
  /** What stands in a criterion such as ">=5", "tea*" or a number. */
  wish(v) {
    if (typeof v === 'string') {
      const [, op, rest] = /^(<=|>=|<>|=|<|>)?([^]*)$/.exec(v), n = numberOf(rest);
      if (!op || op === '=' || op === '<>') {
        let hit;
        if (rest === '' && op) hit = (x) => x === null || x === '';
        else if (!Number.isNaN(n)) hit = (x) => (typeof x === 'number' ? this.compare(x, n) === 0 : typeof x === 'string' && numberOf(x) === n);
        else if (/[*?~]/.test(rest)) { const re = pattern(rest); hit = (x) => typeof x === 'string' && re.test(x); }
        else hit = (x) => (x === true ? 'true' : x === false ? 'false' : x === null ? '' : typeof x === 'string' ? x.toLowerCase() : '\0') === rest.toLowerCase();
        return op === '<>' ? (x) => !hit(x) : hit;
      }
      const to = Number.isNaN(n) ? rest : n;
      return (x) => { if (x === null || typeof x !== typeof to) return false; const d = this.compare(x, to); return op === '<' ? d < 0 : op === '>' ? d > 0 : op === '<=' ? d <= 0 : d >= 0; };
    }
    if (v === null) return (x) => x === 0;
    return (x) => typeof x === typeof v && this.compare(x, v) === 0;
  }
  /** SUMIFS and its family: the places where all wishes hold. */
  where(pairs, home) {
    const all = [];
    for (let i = 0; i + 1 < pairs.length; i += 2) {
      const at = this.run(pairs[i], home);
      if (!isRef(at)) unknown();
      all.push([at.ref, this.wish(this.single(this.run(pairs[i + 1], home), home))]);
    }
    const { r1, r2, c1, c2 } = all[0][0], out = [];
    for (let i = 0; i <= r2 - r1; i++) for (let j = 0; j <= c2 - c1; j++) if (all.every(([b, ok]) => { const x = this.look(b.n, b.r1 + i, b.c1 + j); return !isErr(x) && ok(x); })) out.push([i, j]);
    return out;
  }
  /** @param how 0 exact, 1 the next smaller in a rising list, -1 the next larger in a falling one, 2 wildcards */
  find(what, list, how) {
    if (isErr(what)) fail(what.e);
    if (how === 0 || how === 2) {
      const re = typeof what === 'string' && /[*?~]/.test(what) ? pattern(what) : null;
      return list.findIndex((x) => (re ? typeof x === 'string' && re.test(x) : x !== null && typeof x === typeof what && this.compare(x, what) === 0));
    }
    // Excel halves the list again and again. On a list that is in order the last one that fits is the same.
    const fits = list.map((x, i) => [x, i]).filter(([x]) => x !== null && typeof x === typeof what && !isErr(x));
    const inOrder = fits.every(([x], i) => !i || (how > 0 ? this.compare(fits[i - 1][0], x) <= 0 : this.compare(fits[i - 1][0], x) >= 0));
    if (inOrder) { let got = -1; for (const [x, i] of fits) if (how > 0 ? this.compare(x, what) <= 0 : this.compare(x, what) >= 0) got = i; return got; }
    if (how < 0) return unknown();
    let a = 0, b = list.length - 1, got = -1;
    while (a <= b) {
      let m = (a + b) >> 1;
      const mid = m;
      while (m <= b && (list[m] === null || typeof list[m] !== typeof what)) m++;
      if (m > b) { b = mid - 1; continue; }
      const d = this.compare(list[m], what);
      if (d <= 0) { got = m; a = m + 1; } else b = mid - 1;
    }
    return got;
  }
}
const pattern = (s) => new RegExp(`^${s.replace(/~([*?~])|([*?])|([.+^${}()|[\]\\\/])/g, (_, lit, wild, other) => (lit ? `\\${lit}` : wild ? (wild === '*' ? '[^]*' : '[^]') : `\\${other}`))}$`, 'i');

const F = {};
const def = (names, fn) => { for (const n of names.split(' ')) F[n] = fn; };
/** Functions of single numbers. In SUMPRODUCT and its like they work on whole ranges. */
const maths = (names, fn, least = 1) => def(names, function (args, home) {
  if (args.length < least) return fail('#VALUE!');
  const rest = args.slice(1).map((a) => this.number(this.single(this.run(a, home), home)));
  return this.each(this.run(args[0], home), home, (v) => fn(this.number(v), ...rest));
});
/** The same for functions that take a day first. @param back whether they give one as well */
const dated = (names, fn, { least = 1, back = false } = {}) => def(names, function (args, home) {
  if (args.length < least) return fail('#VALUE!');
  const shift = this.model.late ? LATE : 0, rest = args.slice(1).map((a) => this.number(this.single(this.run(a, home), home)));
  return this.each(this.run(args[0], home), home, (v) => {
    const n = this.number(v);
    if (n < 0) fail('#NUM!');
    const got = fn(n + shift, ...rest) - (back ? shift : 0);
    return back && got < 0 ? fail('#NUM!') : got;
  });
});
const texts = (names, fn) => def(names, function (args, home) { return fn(...args.map((a) => this.text(this.single(this.run(a, home), home)))); });
const away = (n, d, how) => { const p = 10 ** d, x = Number((Math.abs(n) * p).toPrecision(15)); return Math.sign(n) * how(x) / p; };
const round = (n, d = 0) => away(n, Math.trunc(d), (x) => Math.round(x));
const wide = function (args, home) { const was = this.wide; this.wide = true; try { return args.map((a) => this.run(a, home)); } finally { this.wide = was; } };

def('SUM', function (args, home) { let s = 0, c = 0; for (const x of this.numbers(args, home)) { const y = x - c, t = s + y; c = t - s - y; s = t; } return s; });
def('AVERAGE', function (args, home) { const l = [...this.numbers(args, home)]; return l.length ? l.reduce((a, b) => a + b, 0) / l.length : fail('#DIV/0!'); });
def('MIN MAX MEDIAN PRODUCT STDEV STDEV.S STDEVP STDEV.P VAR VAR.S VARP VAR.P COUNT', null);
const stat = (names, fn) => def(names, function (args, home) { return fn([...this.numbers(args, home)]); });
const spread = (l, less) => { if (l.length <= less) fail('#DIV/0!'); const m = l.reduce((a, b) => a + b, 0) / l.length; return l.reduce((a, b) => a + (b - m) ** 2, 0) / (l.length - less); };
stat('MIN', (l) => l.reduce((a, b) => Math.min(a, b), l.length ? Infinity : 0));
stat('MAX', (l) => l.reduce((a, b) => Math.max(a, b), l.length ? -Infinity : 0));
stat('PRODUCT', (l) => (l.length ? l.reduce((a, b) => a * b, 1) : 0));
stat('MEDIAN', (l) => { if (!l.length) fail('#NUM!'); l.sort((a, b) => a - b); const m = l.length >> 1; return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; });
stat('VAR VAR.S', (l) => spread(l, 1));
stat('VARP VAR.P', (l) => spread(l, 0));
stat('STDEV STDEV.S', (l) => Math.sqrt(spread(l, 1)));
stat('STDEVP STDEV.P', (l) => Math.sqrt(spread(l, 0)));
const count = (name, ok) => def(name, function (args, home) {
  let n = 0;
  for (const a of args) {
    const v = this.run(a, home);
    if (isRef(v)) { for (const ref of v.more ? v.more.map((x) => x.ref || x) : [v.ref]) for (const c of this.model.filled(ref)) if (ok(this.of(c))) n++; } else n += this.array(v).flat().filter(ok).length;
  }
  return n;
});
count('COUNT', (v) => typeof v === 'number');
count('COUNTA', (v) => v !== null);
def('COUNTBLANK', function (args, home) { return this.array(this.run(args[0], home)).flat().filter((x) => x === null || x === '').length; });
def('SUMIF AVERAGEIF', null);
const sumIf = (avg) => function (args, home) {
  const hits = this.where(args.slice(0, 2), home), at = args[2] ? this.run(args[2], home) : this.run(args[0], home);
  if (!isRef(at)) unknown();
  const l = hits.map(([i, j]) => this.look(at.ref.n, at.ref.r1 + i, at.ref.c1 + j)).filter((x) => { if (isErr(x)) fail(x.e); return typeof x === 'number'; });
  const s = l.reduce((a, b) => a + b, 0);
  return avg ? (l.length ? s / l.length : fail('#DIV/0!')) : s;
};
F.SUMIF = sumIf(false);
F.AVERAGEIF = sumIf(true);
def('COUNTIF COUNTIFS', function (args, home) { return this.where(args, home).length; });
const ifs = (names, fn) => def(names, function (args, home) {
  const at = this.run(args[0], home);
  if (!isRef(at)) unknown();
  return fn(this.where(args.slice(1), home).map(([i, j]) => this.look(at.ref.n, at.ref.r1 + i, at.ref.c1 + j)).filter((x) => { if (isErr(x)) fail(x.e); return typeof x === 'number'; }));
});
ifs('SUMIFS', (l) => l.reduce((a, b) => a + b, 0));
ifs('AVERAGEIFS', (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : fail('#DIV/0!')));
ifs('MAXIFS', (l) => l.reduce((a, b) => Math.max(a, b), l.length ? -Infinity : 0));
ifs('MINIFS', (l) => l.reduce((a, b) => Math.min(a, b), l.length ? Infinity : 0));
def('SUMPRODUCT', function (args, home) {
  const all = wide.call(this, args, home).map((v) => this.array(v)), [h, w] = [all[0].length, all[0][0].length];
  if (all.some((m) => m.length !== h || m[0].length !== w)) fail('#VALUE!');
  let s = 0;
  for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) s += all.reduce((p, m) => { const x = m[i][j]; if (isErr(x)) fail(x.e); return p * (typeof x === 'number' ? x : 0); }, 1);
  return s;
});
const TOTALS = { 1: 'AVERAGE', 2: 'COUNT', 3: 'COUNTA', 4: 'MAX', 5: 'MIN', 6: 'PRODUCT', 7: 'STDEV', 8: 'STDEVP', 9: 'SUM', 10: 'VAR', 11: 'VARP' };
/** @param all whether rows that somebody hid by hand are left out too */
const subtotal = function (code, args, home, all, nested = false) {
  const name = TOTALS[code];
  if (!name) return unknown();
  const { sheets } = this.model, away1 = (cell) => (sheets[cell.n].rows.has(cell.r) && !this.shown?.has(`${cell.n}:${cell.r}`) && (all || sheets[cell.n].filtered)) || (!nested && cell.tree?.k === 'fn' && ['SUBTOTAL', 'AGGREGATE'].includes(cell.tree.name));
  if (name === 'COUNT') return [...this.numbers(args, home, { skip: away1 })].length;
  const l = [];
  if (name === 'COUNTA') { let n = 0; for (const a of args) for (const c of this.model.filled((this.run(a, home)).ref || unknown())) if (!away1(c) && this.of(c) !== null) n++; return n; }
  for (const x of this.numbers(args, home, { skip: away1 })) l.push(x);
  return F[name].call(this, l.map((v) => ({ k: 'num', v })), home);
};
def('SUBTOTAL', function ([how, ...args], home) { const n = this.number(this.single(this.run(how, home), home)); return subtotal.call(this, n % 100, args, home, n > 100); });
def('AGGREGATE', function ([how, option, ...args], home) { const o = this.number(this.single(this.run(option, home), home)); return [2, 3, 6, 7].includes(o) ? unknown() : subtotal.call(this, this.number(this.single(this.run(how, home), home)), args, home, o === 1 || o === 5, o > 3); });

maths('ABS', Math.abs); maths('SQRT', (n) => (n < 0 ? fail('#NUM!') : Math.sqrt(n))); maths('EXP', Math.exp); maths('SIGN', Math.sign); maths('INT', (n) => Math.floor(Number(n.toPrecision(15))));
maths('LN', (n) => (n <= 0 ? fail('#NUM!') : Math.log(n))); maths('LOG10', (n) => (n <= 0 ? fail('#NUM!') : Math.log10(n))); maths('LOG', (n, b = 10) => (n <= 0 ? fail('#NUM!') : Math.log(n) / Math.log(b)));
maths('SIN', Math.sin); maths('COS', Math.cos); maths('TAN', Math.tan); maths('ATAN', Math.atan); maths('ASIN', Math.asin); maths('ACOS', Math.acos); maths('RADIANS', (n) => n * Math.PI / 180); maths('DEGREES', (n) => n * 180 / Math.PI);
maths('ROUND', round, 2); maths('ROUNDUP', (n, d = 0) => away(n, d, Math.ceil), 2); maths('ROUNDDOWN', (n, d = 0) => away(n, d, Math.floor), 2); maths('TRUNC', (n, d = 0) => away(n, d, Math.floor));
maths('MOD', (n, d) => (d === 0 ? fail('#DIV/0!') : n - d * Math.floor(n / d)), 2); maths('POWER', (n, p) => n ** p, 2); maths('QUOTIENT', (n, d) => (d === 0 ? fail('#DIV/0!') : Math.trunc(n / d)), 2);
maths('MROUND', (n, m) => (m === 0 ? 0 : round(n / m) * m), 2); maths('CEILING CEILING.MATH', (n, m = 1) => (m === 0 ? 0 : Math.ceil(Number((n / m).toPrecision(14))) * m)); maths('FLOOR FLOOR.MATH', (n, m = 1) => (m === 0 ? fail('#DIV/0!') : Math.floor(Number((n / m).toPrecision(14))) * m));
maths('EVEN', (n) => Math.sign(n) * Math.ceil(Math.abs(n) / 2) * 2); maths('N', (n) => n); maths('FACT', (n) => { let f = 1; for (let i = 2; i <= n && i < 171; i++) f *= i; return f; });
def('PI', () => Math.PI);

def('IF', function ([when, yes, no], home) {
  const w = this.run(when, home);
  if (this.wide && (isArr(w) || (isRef(w) && w.ref.r1 !== w.ref.r2))) { const a = this.array(w), y = yes ? this.array(this.run(yes, home)) : [[true]], n = no ? this.array(this.run(no, home)) : [[false]], of = (m, i, j) => m[m.length === 1 ? 0 : i]?.[m[0].length === 1 ? 0 : j] ?? null; return { m: a.map((r, i) => r.map((x, j) => (isErr(x) ? x : this.truth(x) ? of(y, i, j) : of(n, i, j)))) }; }
  return this.truth(this.single(w, home)) ? (yes ? this.run(yes, home) : true) : no ? this.run(no, home) : false;
});
def('IFS', function (args, home) { for (let i = 0; i + 1 < args.length; i += 2) if (this.truth(this.single(this.run(args[i], home), home))) return this.run(args[i + 1], home); return err('#N/A'); });
const caught = (only) => function ([a, b], home) { let v; try { v = this.single(this.run(a, home), home); } catch (e) { if (!(e instanceof Fail)) throw e; v = err(e.e); } return isErr(v) && (!only || v.e === only) ? this.run(b, home) : v; };
F.IFERROR = caught('');
F.IFNA = caught('#N/A');
def('SWITCH', function ([a, ...rest], home) { const v = this.single(this.run(a, home), home); let i = 0; for (; i + 1 < rest.length; i += 2) if (this.compare(v, this.single(this.run(rest[i], home), home)) === 0) return this.run(rest[i + 1], home); return i < rest.length ? this.run(rest[i], home) : err('#N/A'); });
def('CHOOSE', function ([a, ...rest], home) { const n = Math.trunc(this.number(this.single(this.run(a, home), home))); return rest[n - 1] ? this.run(rest[n - 1], home) : err('#VALUE!'); });
const logic = (name, fn) => def(name, function (args, home) { const l = []; for (const a of args) { const v = this.run(a, home); for (const x of this.array(v).flat()) if (x !== null && !(typeof x === 'string' && isRef(v))) l.push(this.truth(x)); } return l.length ? fn(l) : fail('#VALUE!'); });
logic('AND', (l) => l.every(Boolean)); logic('OR', (l) => l.some(Boolean)); logic('XOR', (l) => l.filter(Boolean).length % 2 === 1);
def('NOT', function ([a], home) { return this.each(this.run(a, home), home, (v) => !this.truth(v)); });
def('TRUE', () => true); def('FALSE', () => false); def('NA', () => err('#N/A'));

def('VLOOKUP HLOOKUP', null);
const lookup = (across) => function ([what, table, n, near], home) {
  const key = this.single(this.run(what, home), home), t = this.run(table, home), i = Math.trunc(this.number(this.single(this.run(n, home), home))) - 1, how = near === undefined ? true : near.k === 'none' ? false : this.truth(this.single(this.run(near, home), home));
  if (!isRef(t)) unknown();
  const { n: s, r1, r2, c1, c2 } = t.ref, len = across ? c2 - c1 + 1 : r2 - r1 + 1, list = Array.from({ length: len }, (_, j) => (across ? this.look(s, r1, c1 + j) : this.look(s, r1 + j, c1)));
  if (i < 0) fail('#VALUE!');
  if (i > (across ? r2 - r1 : c2 - c1)) fail('#REF!');
  const at = this.find(key ?? 0, list, how ? 1 : 0);
  if (at < 0) fail('#N/A');
  return { ref: across ? { n: s, r1: r1 + i, r2: r1 + i, c1: c1 + at, c2: c1 + at } : { n: s, r1: r1 + at, r2: r1 + at, c1: c1 + i, c2: c1 + i } };
};
F.VLOOKUP = lookup(false);
F.HLOOKUP = lookup(true);
const line = (calc, v) => { const m = calc.array(v); return m.length === 1 ? m[0] : m.map((r) => r[0]); };
def('MATCH', function ([what, list, how], home) { const at = this.find(this.single(this.run(what, home), home) ?? 0, line(this, this.run(list, home)), how === undefined ? 1 : Math.sign(this.number(this.single(this.run(how, home), home)))); return at < 0 ? fail('#N/A') : at + 1; });
def('XMATCH', function ([what, list, how], home) { const m = how ? this.number(this.single(this.run(how, home), home)) : 0; if (m === 1 || m === -1) return unknown(); const at = this.find(this.single(this.run(what, home), home), line(this, this.run(list, home)), m); return at < 0 ? fail('#N/A') : at + 1; });
def('LOOKUP', function ([what, list, back], home) { const l = this.run(list, home), at = this.find(this.single(this.run(what, home), home), line(this, l), 1); return at < 0 ? fail('#N/A') : (back ? line(this, this.run(back, home)) : this.array(l).map((r) => r.at(-1)))[at]; });
def('XLOOKUP', function ([what, list, back, none, how, way], home) {
  const m = how && how.k !== 'none' ? this.number(this.single(this.run(how, home), home)) : 0, key = this.single(this.run(what, home), home), keys = line(this, this.run(list, home));
  if (way && way.k !== 'none' && this.number(this.single(this.run(way, home), home)) !== 1) unknown();
  let at = this.find(key, keys, m === 2 ? 2 : 0);
  if (at < 0 && (m === 1 || m === -1)) { let best = null; keys.forEach((k, i) => { if (k === null || typeof k !== typeof key) return; const d = this.compare(k, key); if (Math.sign(d) === m && (best === null || this.compare(k, keys[best]) * m < 0)) best = i; }); at = best ?? -1; }
  if (at < 0) return none && none.k !== 'none' ? this.run(none, home) : fail('#N/A');
  const b = this.array(this.run(back, home));
  return b.length === keys.length ? b[at][0] : b[0][at];
});
def('INDEX', function ([table, row, col], home) {
  const t = this.run(table, home), num = (a) => (a && a.k !== 'none' ? Math.trunc(this.number(this.single(this.run(a, home), home))) : 0);
  let r = num(row), c = num(col);
  if (!isRef(t)) { const m = this.array(t); if (m.length === 1 && !col) (c = r), (r = 1); return m[(r || 1) - 1]?.[(c || 1) - 1] ?? fail('#REF!'); }
  const { n, r1, r2, c1, c2 } = t.ref;
  if (r1 === r2 && col === undefined) (c = r), (r = 1);
  if (r > r2 - r1 + 1 || c > c2 - c1 + 1 || r < 0 || c < 0) fail('#REF!');
  return { ref: { n, r1: r ? r1 + r - 1 : r1, r2: r ? r1 + r - 1 : r2, c1: c ? c1 + c - 1 : c1, c2: c ? c1 + c - 1 : c2 } };
});
const where = (key, all) => def(key, function ([a], home) { if (!a) return key === 'ROW' ? home.r : home.c; const v = this.run(a, home); if (!isRef(v)) return isArr(v) && all ? (key === 'ROWS' ? v.m.length : v.m[0].length) : unknown(); const b = v.ref; return key === 'ROW' ? b.r1 : key === 'COLUMN' ? b.c1 : key === 'ROWS' ? b.r2 - b.r1 + 1 : b.c2 - b.c1 + 1; });
where('ROW'); where('COLUMN'); where('ROWS', true); where('COLUMNS', true);
const nth = (sign) => function ([list, k], home) { const l = [...this.numbers([list], home)].sort((a, b) => sign * (a - b)), n = Math.trunc(this.number(this.single(this.run(k, home), home))); return l[n - 1] ?? fail('#NUM!'); };
F.SMALL = nth(1);
F.LARGE = nth(-1);
def('RANK RANK.EQ', function ([a, list, up], home) { const v = this.number(this.single(this.run(a, home), home)), l = [...this.numbers([list], home)], o = up ? this.number(this.single(this.run(up, home), home)) : 0; return l.includes(v) ? 1 + l.filter((x) => (o ? x < v : x > v)).length : fail('#N/A'); });

const is = (name, fn) => def(name, function ([a], home) { let v; try { v = this.single(this.run(a, home), home); } catch (e) { if (!(e instanceof Fail)) throw e; v = err(e.e); } return fn(v); });
is('ISBLANK', (v) => v === null); is('ISNUMBER', (v) => typeof v === 'number'); is('ISTEXT', (v) => typeof v === 'string'); is('ISNONTEXT', (v) => typeof v !== 'string'); is('ISERROR', isErr); is('ISNA', (v) => isErr(v) && v.e === '#N/A'); is('ISERR', (v) => isErr(v) && v.e !== '#N/A'); is('ISLOGICAL', (v) => typeof v === 'boolean');

const piece = (name, fn) => def(name, function ([a, n], home) { const s = this.text(this.single(this.run(a, home), home)), k = n ? this.number(this.single(this.run(n, home), home)) : 1; return k < 0 ? fail('#VALUE!') : fn(s, Math.trunc(k)); });
piece('LEFT', (s, n) => s.slice(0, n)); piece('RIGHT', (s, n) => (n ? s.slice(-n) : ''));
def('MID', function ([a, from, n], home) { const s = this.text(this.single(this.run(a, home), home)), f = this.number(this.single(this.run(from, home), home)), k = this.number(this.single(this.run(n, home), home)); return f < 1 || k < 0 ? fail('#VALUE!') : s.substr(Math.trunc(f) - 1, Math.trunc(k)); });
texts('LEN', (s) => s.length); texts('TRIM', (s) => s.replace(/ +/g, ' ').replace(/^ | $/g, '')); texts('UPPER', (s) => s.toUpperCase()); texts('LOWER', (s) => s.toLowerCase()); texts('PROPER', (s) => s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())); texts('EXACT', (a, b) => a === b); texts('CONCATENATE', (...l) => l.join('')); texts('CLEAN', (s) => s.replace(/[\x00-\x1f]/g, '')); texts('T', (s) => s);
def('CONCAT', function (args, home) { return args.flatMap((a) => this.array(this.run(a, home)).flat()).map((v) => this.text(v)).join(''); });
def('TEXTJOIN', function ([by, skip, ...args], home) { const no = this.truth(this.single(this.run(skip, home), home)); return args.flatMap((a) => this.array(this.run(a, home)).flat()).map((v) => this.text(v)).filter((s) => !no || s).join(this.text(this.single(this.run(by, home), home))); });
def('VALUE', function ([a], home) { return this.number(this.single(this.run(a, home), home)); });
const seek = (name, low) => def(name, function ([a, b, from], home) { let x = this.text(this.single(this.run(a, home), home)), y = this.text(this.single(this.run(b, home), home)); if (low) { if (/[*?~]/.test(x)) unknown(); x = x.toLowerCase(); y = y.toLowerCase(); } const at = y.indexOf(x, from ? this.number(this.single(this.run(from, home), home)) - 1 : 0); return at < 0 ? fail('#VALUE!') : at + 1; });
seek('FIND'); seek('SEARCH', true);
def('SUBSTITUTE', function ([a, b, c, n], home) { const [s, x, y] = [a, b, c].map((t) => this.text(this.single(this.run(t, home), home))); if (!x) return s; if (!n) return s.replaceAll(x, () => y); let k = this.number(this.single(this.run(n, home), home)); return s.replaceAll(x, (m) => (--k === 0 ? y : m)); });
def('REPT', function ([a, n], home) { const s = this.text(this.single(this.run(a, home), home)), k = this.number(this.single(this.run(n, home), home)); return k * s.length > 32767 ? fail('#VALUE!') : s.repeat(Math.max(0, Math.trunc(k))); });
def('TEXT', function ([a, f], home) { const v = this.single(this.run(a, home), home), code = this.text(this.single(this.run(f, home), home)), look = format(-1, code); if (typeof v !== 'number' || look.kind === 'date' || !/^[#0,.%$€£ "-]+$/.test(code) || /#(?=\.)|\.\d*#|^0{2,}/.test(code)) return unknown(); return show(v, look); });

def('DATE', function (args, home) { const [y, m, d] = args.map((a) => Math.trunc(this.number(this.single(this.run(a, home), home)))); const n = toDay(y < 1900 ? y + 1900 : y, m - 1, d) - (this.model.late ? LATE : 0); return n < 0 ? fail('#NUM!') : n; });
const part = (name, fn) => dated(name, (n) => fn(toDate(n)));
part('YEAR', (d) => d.getUTCFullYear()); part('MONTH', (d) => d.getUTCMonth() + 1); part('DAY', (d) => d.getUTCDate()); part('HOUR', (d) => d.getUTCHours()); part('MINUTE', (d) => d.getUTCMinutes()); part('SECOND', (d) => d.getUTCSeconds());
dated('WEEKDAY', (n, k = 1) => { const d = toDate(Math.floor(n)).getUTCDay(); return k === 1 ? d + 1 : k === 2 ? ((d + 6) % 7) + 1 : k === 3 ? (d + 6) % 7 : unknown(); });
const months = (n, k, end) => { const d = toDate(Math.floor(n)), y = d.getUTCFullYear(), m = d.getUTCMonth() + Math.trunc(k); return end ? toDay(y, m + 1, 0) : Math.min(toDay(y, m, d.getUTCDate()), toDay(y, m + 1, 0)); };
dated('EDATE', (n, k) => months(n, k, false), { least: 2, back: true }); dated('EOMONTH', (n, k) => months(n, k, true), { least: 2, back: true }); maths('DAYS', (a, b) => Math.trunc(a) - Math.trunc(b), 2);
def('NETWORKDAYS', function ([a, b, off], home) { let x = Math.floor(this.number(this.single(this.run(a, home), home))), y = Math.floor(this.number(this.single(this.run(b, home), home))), n = 0; const shift = this.model.late ? LATE : 0, free = new Set(off ? [...this.numbers([off], home)].map(Math.floor) : []), s = x > y ? -1 : 1; if (s < 0) [x, y] = [y, x]; if (y - x > 1e5) unknown(); for (; x <= y; x++) if (![0, 6].includes(toDate(x + shift).getUTCDay()) && !free.has(x)) n++; return s * n; });
def('DATEDIF', function ([a, b, u], home) { const shift = this.model.late ? LATE : 0, x = toDate(this.number(this.single(this.run(a, home), home)) + shift), y = toDate(this.number(this.single(this.run(b, home), home)) + shift), k = this.text(this.single(this.run(u, home), home)).toUpperCase(), m = (y.getUTCFullYear() - x.getUTCFullYear()) * 12 + y.getUTCMonth() - x.getUTCMonth() - (y.getUTCDate() < x.getUTCDate() ? 1 : 0); return x > y ? fail('#NUM!') : k === 'D' ? Math.floor((y - x) / 864e5) : k === 'M' ? m : k === 'Y' ? Math.floor(m / 12) : unknown(); });

const money = (names, fn) => def(names, function (args, home) { return fn(...args.map((a) => this.number(this.single(this.run(a, home), home)))); });
money('PMT', (r, n, pv, fv = 0, t = 0) => (r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / ((1 + r * t) * ((1 + r) ** n - 1))));
money('FV', (r, n, p, pv = 0, t = 0) => (r === 0 ? -(pv + p * n) : -(pv * (1 + r) ** n + (p * (1 + r * t) * ((1 + r) ** n - 1)) / r)));
money('PV', (r, n, p, fv = 0, t = 0) => (r === 0 ? -(fv + p * n) : -(fv + (p * (1 + r * t) * ((1 + r) ** n - 1)) / r) / (1 + r) ** n));
money('IPMT', (r, k, n, pv, fv = 0, t = 0) => { if (t) unknown(); const p = r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / ((1 + r) ** n - 1); return -(pv * (1 + r) ** (k - 1) * r + p * ((1 + r) ** (k - 1) - 1)); });
money('PPMT', (r, k, n, pv, fv = 0, t = 0) => { if (t) unknown(); const p = r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / ((1 + r) ** n - 1); return p + (pv * (1 + r) ** (k - 1) * r + p * ((1 + r) ** (k - 1) - 1)); });
def('NPV', function ([r, ...args], home) { const q = this.number(this.single(this.run(r, home), home)); return [...this.numbers(args, home)].reduce((s, x, i) => s + x / (1 + q) ** (i + 1), 0); });
for (const k of Object.keys(F)) if (!F[k]) delete F[k];

/** Whether a function is one of those he can work out. */
const knows = (name) => Object.hasOwn(F, name);

/**
 * What changes when some cells do. Only what hangs on them is worked out anew; the rest keeps the results of the file.
 * @returns Map of cell -> { was, now }, now is UNKNOWN where he cannot tell
 */
function effect(model, edits, { shown = null, more = [] } = {}) {
  const cells = [...edits.keys(), ...more], after = model.after(cells), open = new Set(after.keys());
  // A new formula may read cells that the old one did not, so the ring check of Calc has to see them as well.
  for (const c of cells) if (c.f !== undefined || edits.get(c)?.tree) open.add(c);
  const base = new Calc(model, { open }), next = new Calc(model, { edits, open, shown }), out = new Map();
  for (const c of [...cells, ...after.keys()]) {
    const was = c.v, now = next.value(c);
    // He is only believed for a cell whose old result he can work out as well. An error that a ring or a bad link left is no measure.
    const old = base.value(c), sure = c.f === undefined || c.made || old === UNKNOWN || alike(old, was) || (edits.has(c) && edits.get(c).tree === undefined);
    out.set(c, { was, now: sure || edits.has(c) ? now : UNKNOWN });
  }
  out.more = !!after.more;
  return out;
}
/** Results for the formulas that were saved without one. */
function fill(model) {
  if (!model.empty) return;
  const calc = new Calc(model, { open: new Set(model.formulaCells.filter((c) => c.v === null)) });
  for (const c of model.formulaCells) if (c.v === null) { const v = calc.value(c); if (v !== UNKNOWN) c.v = v, c.made = true; calc.looked = 0; }
}
module.exports = { Calc, UNKNOWN, effect, fill, alike, isErr, numberOf, knows };
