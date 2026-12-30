'use strict';
// Small sums in words: "Amount * Rate / 12 / (1 - (1 + Rate / 12) ^ (-12 * Years))".
// Read by a parser of our own into a little tree, which only knows numbers, the
// names it was given and a dozen functions. Nothing of it is ever run as code.
//
//   const f = compile('Price * Count', ['Price', 'Count']);
//   f.run({ price: 3, count: 4 }) is 12, f.uses is ['price', 'count']
//
// Tree: { n } a number, { v } a name, { f, args } a function, { op, a, b } a sum; { op: 'neg' | '%', a }

const LONGEST = 400, DEEPEST = 40;
const FUNCTIONS = {
  min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n, floor: Math.floor, ceil: Math.ceil,
  ln: Math.log, log: (x, b = 10) => Math.log(x) / Math.log(b), exp: Math.exp, sin: Math.sin, cos: Math.cos, tan: Math.tan, sum: (...a) => a.reduce((p, q) => p + q, 0), avg: (...a) => a.reduce((p, q) => p + q, 0) / a.length,
  if: (test, yes, no = 0) => (test ? yes : no),
};
const DO = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': (a, b) => a ** b,
  '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '=': (a, b) => +(a === b), '!=': (a, b) => +(a !== b),
};
const nameOf = (s) => String(s).toLowerCase().replace(/[_\s]+/g, ' ').trim();
const LETTER = /[\p{L}\p{N}_]/u;

/** Cuts the text into numbers, known names and signs; the longest name that fits wins. */
function tokens(text, names, free) {
  const known = (free ? names : names.map(nameOf)).filter(Boolean).sort((a, b) => b.length - a.length);
  const s = String(text).replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=').replace(/√/g, 'sqrt').replace(/\*\*/g, '^').replace(/[²³]/g, (c) => (c === '²' ? '^2' : '^3')).replace(free ? /\s+/g : /[_\s]+/g, ' ');
  if (s.length > LONGEST) throw new Error('that formula is too long');
  const out = [], low = free ? s : s.toLowerCase();
  for (let i = 0; i < s.length; ) {
    if (s[i] === ' ') {
      i++;
      continue;
    }
    const name = known.find((k) => low.startsWith(k, i) && !(LETTER.test(k.at(-1)) && LETTER.test(s[i + k.length] || '')) && !(LETTER.test(k[0]) && LETTER.test(s[i - 1] || '') && !(out.at(-1)?.n !== undefined && /\d/.test(s[i - 1])))); // in "3x" the x begins after a number
    const number = /^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d{1,3}(?![\p{L}\d]))?/iu.exec(s.slice(i));
    const sign = (free ? /^(?:<=|>=|!=|==|[-+*/^%(),<>=±≈∝])/ : /^(?:<=|>=|!=|==|[-+*/^%(),<>=])/).exec(s.slice(i)), call = /^[a-z]+(?= ?\()/i.exec(s.slice(i));
    if (name) out.push({ v: name }), (i += name.length);
    else if (number) out.push({ n: Number(number[0]) }), (i += number[0].length);
    else if (call && Object.hasOwn(FUNCTIONS, call[0].toLowerCase())) out.push({ f: call[0].toLowerCase() }), (i += call[0].length);
    else if (/^(?:pi|π)(?![\p{L}])/iu.test(s.slice(i))) out.push({ n: Math.PI }), (i += /^pi/i.test(s.slice(i)) ? 2 : 1);
    else if (/^e(?![\p{L}\p{N}])/u.test(s.slice(i))) out.push({ n: Math.E }), i++; // a small "e" that nobody has named is Euler's number
    else if (sign) out.push({ s: sign[0] === '==' ? '=' : sign[0] }), (i += sign[0].length);
    else throw new Error(`"${(/^[\p{L}\p{N}_ ]{1,30}/u.exec(s.slice(i)) || [s[i]])[0].trim()}" is not a value that was named before`);
  }
  return out;
}

/** @returns the tree of a formula  @param free any word is a name, as it is written, for a formula that is only to be shown */
function read(text, names = [], { free = false } = {}) {
  if (free) names = [...names, ...(String(text).match(/(?<![\p{L}\p{N}_])(?:\d*(?=\p{L}))?[\p{L}][\p{L}\p{N}_]*/gu) || []).map((w) => w.replace(/^\d+/, '')).filter((w) => !Object.hasOwn(FUNCTIONS, w.toLowerCase()) && !/^pi$/i.test(w))];
  const list = tokens(text, names, free);
  let i = 0, depth = 0;
  const is = (s) => list[i]?.s === s;
  const need = (s) => {
    if (!is(s)) throw new Error(`a "${s}" is missing in the formula`);
    i++;
  };
  const deeper = (fn) => {
    if (++depth > DEEPEST) throw new Error('that formula is too deep');
    const v = fn();
    depth--;
    return v;
  };
  const atom = () => deeper(() => {
    const t = list[i++];
    if (!t) throw new Error('the formula ends too early');
    if (t.n !== undefined || t.v !== undefined) return t.v !== undefined ? { v: t.v } : { n: t.n };
    if (t.f) {
      need('(');
      const args = is(')') ? [] : [compared()];
      while (is(',')) i++, args.push(compared());
      need(')');
      if (!args.length || args.length > 12) throw new Error(`${t.f} needs a value`);
      return { f: t.f, args };
    }
    if (t.s === '(') {
      const v = compared();
      need(')');
      return { ...v, held: true };
    }
    if (t.s === '-') return { op: 'neg', a: power() };
    if (t.s === '+') return power();
    throw new Error(`"${t.s}" does not belong there`);
  });
  const share = () => {
    let a = atom();
    // "20%" is a fifth. "7 % 3" is not known here.
    while (is('%')) i++, (a = { op: '%', a });
    return a;
  };
  const power = () => {
    const a = share();
    return is('^') ? (i++, { op: '^', a, b: deeper(power) }) : a;
  };
  const chain = (next, signs) => () => {
    let a = next();
    // "2 (3 + 4)" and "3x" are products.
    for (;;) {
      const t = list[i];
      if (t && signs.includes(t.s)) i++, (a = { op: t.s, a, b: next() });
      else if (signs.includes('*') && t && (t.s === '(' || t.v !== undefined || t.f)) a = { op: '*', a, b: next(), tacit: true };
      else return a;
    }
  };
  const product = chain(power, ['*', '/']), sum = chain(product, ['+', '-', '±']), compared = chain(sum, ['<', '>', '<=', '>=', '=', '!=', '≈', '∝']);
  const tree = compared();
  if (i < list.length) throw new Error(`"${list[i].s || list[i].v || list[i].n || list[i].f}" does not belong there`);
  return tree;
}

function work(t, env) {
  if (t.n !== undefined) return t.n;
  if (t.v !== undefined) return env[t.v];
  if (t.f) return FUNCTIONS[t.f](...t.args.map((a) => work(a, env)));
  const a = work(t.a, env);
  if (t.op === 'neg') return -a;
  if (t.op === '%') return a / 100;
  return DO[t.op](a, work(t.b, env));
}
const walk = (t, fn) => (fn(t), [t.a, t.b, ...(t.args || [])].forEach((k) => k && walk(k, fn)));

/**
 * @param names the values it may use  @param shares those given in percent: 4.5% counts as 0.045.
 *   A model that divides such a value by 100 itself means the same, so that is left out.
 * @returns { run(env), uses, tree }; run gives a number, or null when there is none ("divided by zero")
 */
function compile(text, names, shares = []) {
  const tree = read(text, names), pct = new Set(shares.map(nameOf)), uses = [];
  // Also in "Amount * Rate / 100", where the product comes first; each share is taken once.
  const taken = new Set();
  const shared = (t) => (t.v !== undefined ? pct.has(t.v) && !taken.has(t) && !!taken.add(t) : (t.op === '*' && (shared(t.b) || shared(t.a))) || (t.op === '/' && shared(t.a)));
  walk(tree, (t) => {
    if (t.v !== undefined && !uses.includes(t.v)) uses.push(t.v);
    if (t.op === '/' && t.b.n >= 100 && t.b.n % 100 === 0 && shared(t.a)) t.b.n /= 100;
    if (t.op === '*' && t.b.n === 0.01 && shared(t.a)) t.b.n = 1;
  });
  return {
    tree, uses,
    run: (env) => {
      const v = work(tree, env);
      return Number.isFinite(v) ? v : null;
    },
  };
}

module.exports = { compile, read, work, nameOf, FUNCTIONS };
