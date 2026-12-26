// Works out the small trees that src/main/drawing/formula.js has read. Nothing of it is ever run as code.
//   { n } a number, { v } a name, { f, args } a function, { op, a, b } a sum; { op: 'neg' | '%', a }
const CAN = {
  min: Math.min, max: Math.max, abs: Math.abs, sqrt: Math.sqrt, round: (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n, floor: Math.floor, ceil: Math.ceil,
  ln: Math.log, log: (x, b = 10) => Math.log(x) / Math.log(b), exp: Math.exp, sin: Math.sin, cos: Math.cos, tan: Math.tan, sum: (...a) => a.reduce((p, q) => p + q, 0), avg: (...a) => a.reduce((p, q) => p + q, 0) / a.length,
  if: (test, yes, no = 0) => (test ? yes : no),
};
const DO = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '^': (a, b) => a ** b,
  '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '=': (a, b) => +(Math.abs(a - b) < 1e-9), '!=': (a, b) => +(Math.abs(a - b) >= 1e-9),
};
/** @returns the number, which may be NaN */
export function work(t, env) {
  if (!t) return NaN;
  if (t.n !== undefined) return t.n;
  if (t.v !== undefined) return Number(env[t.v]);
  if (t.f) return Object.hasOwn(CAN, t.f) ? CAN[t.f](...t.args.map((a) => work(a, env))) : NaN;
  const a = work(t.a, env);
  if (t.op === 'neg') return -a;
  if (t.op === '%') return a / 100;
  return Object.hasOwn(DO, t.op) ? DO[t.op](a, work(t.b, env)) : NaN;
}

const sub = (s) => s.replace('-', '−');
/** A number as it is said: "4.2 bar", "12,400 $". @param d { unit, digits } */
export function said(n, { unit = '', digits } = {}) {
  if (!Number.isFinite(n)) return '–';
  const a = Math.abs(n), d = digits ?? (a >= 100 ? 0 : a >= 10 ? 1 : 2), big = a >= 1e6 && digits === undefined;
  const words = big ? `${sub((n / (a >= 1e9 ? 1e9 : 1e6)).toLocaleString('en', { maximumFractionDigits: 1 }))} ${a >= 1e9 ? 'bn' : 'm'}` : sub((Object.is(Math.round(n * 10 ** d), -0) ? 0 : n).toLocaleString('en', { minimumFractionDigits: digits ?? 0, maximumFractionDigits: d }));
  if (!unit) return words;
  return /^[$€£]/.test(unit) ? `${n < 0 ? '−' : ''}${unit}${words.replace('−', '')}` : `${words}${/^[°%]$/.test(unit) ? '' : ' '}${unit}`;
}
