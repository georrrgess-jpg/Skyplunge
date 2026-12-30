'use strict';
// What a computer can tell about numbers and formulas on a worksheet: whether a sum in a line is right, whether two ways to
// write a formula are the same, and whether a number with its unit is the one that was asked for.
const { read, compile, work, FUNCTIONS } = require('../drawing/formula');
const { line } = require('../learn/words');
const { inDigits } = require('../study/grading');
const { split } = require('../memory/words');

const near = (a, b, share = 0.01) => a === b || Math.abs(a - b) <= Math.abs(b) * share + 1e-12;
const FRACTION = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅕': '1/5' };
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', LOW = '₀₁₂₃₄₅₆₇₈₉';
/** A formula as it can be worked out: "\\frac{3}{4}x²" is "(3)/(4)x^2". */
function flat(text) {
  let s = String(text ?? '').replace(/^\s*\$+|\$+\s*$/g, '').replace(/\\left|\\right/g, '').replace(/\\[lr]?vert\b/g, '|');
  // What a root is of stays in brackets of its own: "\sqrt{2}x" is no "\sqrt{2x}".
  for (let i = 0; i < 4; i++) s = s.replace(/\\?sqrt\s*(?:\{([^{}]*)\}|\(([^()]+)\))/g, (_, a, b) => ` sqrt((${a ?? b}))`);
  s = line(s).replace(/[½¼¾⅓⅔⅛⅕]/g, (c) => ` ${FRACTION[c]}`);
  s = s.replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => (c === '⁻' ? '-' : UP.indexOf(c))).join('')}`).replace(/ⁿ/g, '^n').replace(/[₀-₉]/g, (c) => LOW.indexOf(c));
  return s.replace(/√(\w+)/g, ' sqrt($1)').replace(/√/g, ' sqrt').replace(/ +/g, ' ').replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/\^(-\d+)/g, '^($1)').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').trim();
}

/** "|x|" as a function. Of bars within bars nobody can tell which belong together. */
const barred = (s) => s.replace(/\|([^|]+)\|/g, 'abs($1)');

const PURE = /^[\d\s.+\-*/^()%]+$/;
/** The value of a sum without letters, or null. "sqrt" is known, and a mixed number "1 1/2" is read as one. */
function value(text) {
  const s = barred(flat(text)).replace(/^\+/, '').replace(/(?<![\d./*^])(\d+) (\d+)\/(\d+)(?![\d.])/g, '($1+$2/$3)').replace(/π/g, 'pi').replace(/([\d)])\s*(?=pi|sqrt|abs)/g, '$1*');
  if (!s || !/\d/.test(s) || !PURE.test(s.replace(/sqrt|abs|pi/g, ''))) return null;
  try {
    return compile(s, []).run({});
  } catch {
    return null;
  }
}

const shown = (s) => (/\.(\d+)\s*%?$/.exec(s)?.[1].length ?? 0);
/** Whether the right side may be the left one, rounded as it is written. */
const rounds = (a, b, text) => near(a, b, 0.006) || Math.abs(a - b) <= 0.5 * 10 ** -shown(flat(text)) + 1e-9 && shown(flat(text)) > 0;
/**
 * The first sum that does not come out right in what is written, as { left, right, is }, or null. Only sums of plain numbers
 * are looked at, so that nothing is called wrong that is merely not understood.
 * @param text words with $formulas$  @param all also what stands outside of $…$, as somebody types their working
 */
function slip(text, { all = false } = {}) {
  const s = String(text ?? ''), pieces = all ? s.split(/\n|;|,\s|\bso\b|\bthen\b|→|=>/) : [...s.matchAll(/\$\$?([^$]+)\$\$?/g)].map((m) => m[1]);
  for (const piece of pieces) {
    if (/\\(?:text|begin|pm)|[<>≤≥≠≈±]|\bmod\b/.test(piece)) continue;
    const parts = piece.split(/(?<![<>!])=(?!>)/).map((p) => p.trim());
    for (let i = 1; i < parts.length; i++) {
      // Of "The total is 3 + 4" only the sum at its end counts, and of "7 apples" only when nothing stands behind it.
      const left = all ? /(?:^|[^\w.)])([\d.(√][\d\s.,+\-−–*×·/÷^()²³%√]*)$/.exec(parts[i - 1])?.[1] : parts[i - 1], right = all ? /^-?[\d.(][\d\s.,+\-−–*×·/÷^()²³%]*/.exec(parts[i])?.[0] : parts[i];
      if (!left || !right || (all && /^\s*(?:[*×·/÷^]|\p{L}(?!\p{L}))/u.test(parts[i].slice(right.length)))) continue;
      // A letter right before the sum belongs to it: in "2x = 8", "x 3 = 6" nothing can be told.
      if (all && /[\p{L})]\s*[-+*/×·÷^]?\s*$/u.test(parts[i - 1].slice(0, parts[i - 1].length - left.length)) && /[-+*/×·÷^]/.test(parts[i - 1].slice(0, parts[i - 1].length - left.length).trim().slice(-1))) continue;
      if (all && !/[-+*/×·÷^√²³]/.test(left.trim().slice(1)) && !/[-+*/×·÷^√²³]/.test(right.trim().slice(1))) continue;
      const a = value(left), b = value(right);
      if (a === null || b === null || rounds(a, b, right) || rounds(b, a, left)) continue;
      if (/%/.test(piece) && (near(a * 100, b) || near(a, b * 100))) continue;
      return { left: left.trim(), right: right.trim(), is: Number(a.toPrecision(6)) };
    }
  }
  return null;
}

// --- a number with its unit ---------------------------------------------------------------------------------------------
const PREFIX = { G: 1e9, M: 1e6, k: 1e3, h: 1e2, d: 0.1, c: 0.01, m: 1e-3, 'μ': 1e-6, 'µ': 1e-6, u: 1e-6, n: 1e-9 };
// What each is made of, in kilograms, metres, seconds and amperes, so that a joule and a newton metre are the same. A big and a
// small letter are two things: 2 M is a concentration and 2 m a length.
const BASE = {
  m: [1, 'm1'], g: [1e-3, 'kg1'], s: [1, 's1'], A: [1, 'A1'], K: [1, 'K1'], mol: [1, 'mol1'], cd: [1, 'cd1'], l: [1e-3, 'm3'], L: [1e-3, 'm3'], M: [1e3, 'mol1 m-3'],
  N: [1, 'kg1 m1 s-2'], J: [1, 'kg1 m2 s-2'], W: [1, 'kg1 m2 s-3'], Pa: [1, 'kg1 m-1 s-2'], Hz: [1, 's-1'], C: [1, 'A1 s1'], V: [1, 'kg1 m2 s-3 A-1'], 'Ω': [1, 'kg1 m2 s-3 A-2'], 'Ω': [1, 'kg1 m2 s-3 A-2'], ohm: [1, 'kg1 m2 s-3 A-2'], S: [1, 'kg-1 m-2 s3 A2'],
  F: [1, 'kg-1 m-2 s4 A2'], T: [1, 'kg1 s-2 A-1'], Wb: [1, 'kg1 m2 s-2 A-1'], H: [1, 'kg1 m2 s-2 A-2'], eV: [1.602177e-19, 'kg1 m2 s-2'], cal: [4.184, 'kg1 m2 s-2'], bar: [1e5, 'kg1 m-1 s-2'], B: [1, 'b1'], b: [1, 'b1'],
};
const WHOLE = { min: [60, 's1'], h: [3600, 's1'], hr: [3600, 's1'], d: [86400, 's1'], day: [86400, 's1'], week: [604800, 's1'], t: [1000, 'kg1'], ha: [1e4, 'm2'], '%': [1, '%1'], '°': [1, 'deg1'], deg: [1, 'deg1'], degree: [1, 'deg1'], '°c': [1, '°c1'], '°f': [1, '°f1'], $: [1, '$1'], '€': [1, '€1'], '£': [1, '£1'], ft: [0.3048, 'm1'], in: [0.0254, 'm1'], yd: [0.9144, 'm1'], mile: [1609.344, 'm1'], mi: [1609.344, 'm1'], lb: [0.453592, 'kg1'], oz: [0.0283495, 'kg1'], cc: [1e-6, 'm3'], ccm: [1e-6, 'm3'], mph: [0.44704, 'm1 s-1'], kmh: [1 / 3.6, 'm1 s-1'], kph: [1 / 3.6, 'm1 s-1'], atm: [101325, 'kg1 m-1 s-2'], ohms: [1, 'kg1 m2 s-3 A-2'], hz: [1, 's-1'], pa: [1, 'kg1 m-1 s-2'], ev: [1.602177e-19, 'kg1 m2 s-2'], ml: [1e-6, 'm3'] };
const NAMED = [['kilogram', 'kg'], ['gram', 'g'], ['kilometer', 'km'], ['kilometre', 'km'], ['centimeter', 'cm'], ['centimetre', 'cm'], ['millimeter', 'mm'], ['millimetre', 'mm'], ['meter', 'm'], ['metre', 'm'], ['second', 's'], ['sec', 's'], ['minute', 'min'], ['hour', 'h'], ['milliliter', 'ml'], ['millilitre', 'ml'], ['liter', 'l'], ['litre', 'l'], ['kilojoule', 'kJ'], ['joule', 'J'], ['kilowatt', 'kW'], ['watt', 'W'], ['volt', 'V'], ['ampere', 'A'], ['amp', 'A'], ['newton', 'N'], ['hertz', 'Hz'], ['pascal', 'Pa'], ['percent', '%'], ['per cent', '%'], ['dollar', '$'], ['euro', '€'], ['pound', '£'], ['kelvin', 'K'], ['mole', 'mol'], ['degree celsius', '°C'], ['degrees celsius', '°C'], ['celsius', '°C'], ['degree', '°'], ['foot', 'ft'], ['feet', 'ft'], ['inch', 'in']];
/** One unit as [how many times, what it is made of], or null. */
function single(u) {
  const own = (table, w) => (Object.hasOwn(table, w) ? table[w] : null), small = u.toLowerCase();
  const with_ = (p, rest) => (p && rest ? [rest[0] * p, rest[1]] : null), first = PREFIX[u[0]] ?? (u[0] === 'K' ? 1e3 : 0), rest = u.slice(1);
  return own(BASE, u) || own(WHOLE, u) || (/^[KCD]M$/.test(u) ? with_(PREFIX[small[0]], BASE.m) : null) // "5 KM" is typed in capitals
    || with_(first, own(BASE, rest))
    || own(WHOLE, small) || own(WHOLE, small.replace(/s$/, '')) || own(BASE, small) || own(BASE, u.length > 1 ? '' : u.toUpperCase()) || with_(first, own(BASE, rest.toLowerCase()) || own(BASE, rest.length > 1 ? '' : rest.toUpperCase()));
}
/** "Nm" and "kWh": two units written as one word. */
function joined(u) {
  const m = /^(\p{L}{1,3})([msh])$/u.exec(u), a = m && !single(u) && single(m[1]);
  return a ? [m[1], m[2]] : null;
}
/**
 * What a unit is made of: { kind: 'm1*s-2', times }, or null when it is not known.
 * @param strict "J/kg*K" by the book is J/kg times K. Most who write it mean J/(kg*K), which is how it is read otherwise.
 */
function unitOf(text, strict = false) {
  let s = flat(String(text ?? '')).trim().replace(/\bsquare (\w+)/gi, '$1^2').replace(/\bcubic (\w+)/gi, '$1^3').replace(/\bper\b/gi, '/').replace(/\bsquared\b/gi, '^2').replace(/\bcubed\b/gi, '^3');
  for (const [long, short] of NAMED) s = s.replace(new RegExp(`(?<![\\p{L}])${long}(?:s|es)?(?![\\p{L}])`, 'giu'), short);
  s = s.replace(/(?<=\p{L})\.(?=\p{L})/gu, '*').replace(/\s*([/^*])\s*/g, '$1').replace(/\^\((-?\d+)\)/g, '^$1').replace(/\(\s+|\s+\)/g, (c) => c.trim()).trim();
  if (!s) return { kind: '', times: 1 };
  const parts = new Map(), held = [];
  let times = 1, down = false, turned = false, at = 0;
  const add = (u, n) => {
    const one = single(u);
    if (!one) return false;
    times *= one[0] ** n;
    for (const [, name, m] of one[1].matchAll(/(\S*?[^\d-])(-?\d+)(?: |$)/g)) parts.set(name, (parts.get(name) || 0) + Number(m) * n);
    return true;
  };
  for (const m of s.matchAll(/([()])|([/*\s])|([^\s/*^()\d]+)(?:\^?(-?\d+))?/g)) {
    if (m.index !== at) return null;
    at += m[0].length;
    if (m[1] === '(') held.push([down, turned]), (turned = turned !== down), (down = false);
    else if (m[1]) [down, turned] = held.pop() || [false, false];
    else if (m[2]) down = m[2] === '/' || (down && !(strict && m[2] === '*'));
    else {
      const n = Number(m[4] || 1) * (down !== turned ? -1 : 1);
      if (!(joined(m[3]) || [m[3]]).every((u, i, all) => add(u, all.length > 1 && !i ? Math.sign(n) : n))) return null;
    }
  }
  if (at !== s.length) return null;
  return { kind: [...parts].filter(([, n]) => n).map(([u, n]) => `${u}${n}`).sort().join('*'), times };
}

/**
 * The number that a text begins with, the way it is written in other countries: "12,5", "-3,14159", "1.234,50" and "60 000".
 * "12,345" may be either; it is read as thousands. @param comma it is the other reading that is wanted
 */
function western(text, comma = false) {
  return text.replace(/^([-−]?\s*)(\d[\d.,\u00a0\u202f ]*\d)(?![\d/^])/, (all, sign, n) => {
    if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(n)) n = n.replace(/[ \u00a0\u202f]/g, '');
    if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
    else if (/^\d+,\d+$/.test(n) && (comma || !/^[1-9]\d{0,2},\d{3}$/.test(n))) n = n.replace(',', '.');
    return sign + n;
  });
}
const TWOFOLD = /^\D{0,3}[1-9]\d{0,2},\d{3}(?!\d|[.,]\d)/;

/** "about 12.5 m/s", "-3", "3/4", "1.2 × 10^3 kg", "five kilometres" as { n, unit: words }, or null when it is no number. */
function numberIn(text, { comma = false } = {}) {
  let s = String(text ?? '').replace(/[’‘]/g, "'").trim().replace(/^(?:(?:um+|so|well|i think|i got|i get|i'd say|maybe|it'?s|it is|is it|that'?s|the answer(?: is)?|answer|about|around|roughly|approximately|equals?|=|≈|~|[a-z]\w?\s*=)[\s:,]*)+/i, '').replace(/[.?!\s]+$/, '');
  const money = /^(-?)\s*([$€£])\s*(?=\d)/.exec(s);
  if (money && !/\$$/.test(s)) s = `${money[1]}${s.slice(money[0].length)} ${money[2]}`;
  s = flat(western(s.replace(/^(?:minus|negative) /i, '-'), comma).replace(/(\d)\s*[x×]\s*(?=10\b)/gi, '$1*').replace(/(\d)e([+-]?\d{1,3})(?![\w.])/gi, '$1*10^($2)'));
  if (!/\d/.test(s)) s = (/^[-−]/.test(s) ? '-' : '') + inDigits(split(s.toLowerCase().replace(/ point /g, ' . '))).join(' ').replace(/(\d) \. ([\d ]+)/, (_, a, b) => `${a}.${b.replace(/ /g, '')}`);
  const m = /^(-?\s*(?:\d+ \d+\/\d+|\d[\d\s.,]*|\.\d+|\(|sqrt)[\d\s.+\-*/^()]*|-?\(.*?\)[\d\s.+\-*/^()]*)([^\d]*.*)$/.exec(s);
  if (!m) return null;
  let sum = m[1].trim(), unit = m[2].trim();
  if (sum.startsWith('sqrt') || sum === '(') (sum = s), (unit = '');
  if (/[*/^]$/.test(sum)) (unit = sum.slice(-1) + unit), (sum = sum.slice(0, -1));
  const n = value(sum.replace(/,/g, ''));
  return n === null ? null : { n, unit };
}

/** 0.33 is a third, as far as it is written. */
const written = (n, want, text) => shown(flat(text)) > 1 && !Number.isInteger(want) && Math.abs(n - want) <= 0.5 * 10 ** -shown(flat(text)) + 1e-9;

/**
 * Whether a number is the one that is asked for.
 * @param q { value, unit, tolerance: share or null }
 * @returns { state: 'right' | 'almost' | 'wrong' | null: cannot be told, say: what is off, in words }
 */
function compare(q, text) {
  const one = compared(q, text, numberIn(text));
  // "12,345" is twelve and a bit to some.
  return one.state !== 'right' && TWOFOLD.test(String(text).trim()) && compared(q, text, numberIn(text, { comma: true })).state === 'right' ? { state: 'right', say: '' } : one;
}
function compared(q, text, got) {
  if (!got) return { state: null, say: '' };
  const ways = (u) => (u ? [unitOf(u), /\/.*\*/.test(flat(u)) ? unitOf(u, true) : null].filter(Boolean) : [{ kind: '', times: 1 }]);
  let [want] = ways(q.unit), [mine] = ways(got.unit);
  const wide = q.tolerance ?? (Number.isInteger(q.value) && Math.abs(q.value) < 1000 ? 0.0005 : 0.01);
  for (const w of ways(q.unit)) for (const m of ways(got.unit)) if (w.kind === m.kind) (want = w), (mine = m);
  // "20 degrees", "20 C" and "20 F" say enough where degrees Celsius or Fahrenheit are asked for.
  if (/^°[cf]1$/.test(want?.kind) && (mine?.kind === 'deg1' || got.unit.toLowerCase() === want.kind[1])) mine = want;
  if (got.unit === '%' && !q.unit && near(got.n / 100, q.value, wide)) return { state: 'right', say: '' };
  if (got.unit && (!mine || !want)) {
    const same = String(got.unit).toLowerCase().replace(/s$/, '') === String(q.unit).toLowerCase().replace(/s$/, '');
    if (q.unit ? !same : !near(got.n, q.value, wide)) return { state: null, say: '' };
  }
  const known = got.unit && mine && want && q.unit, fits = !known || mine.kind === want.kind;
  const n = known && fits ? (got.n * mine.times) / want.times : got.n;
  if (!fits) return { state: near(got.n, q.value, wide) ? 'almost' : 'wrong', say: `The unit does not fit: this is measured in ${q.unit}.` };
  if (near(n, q.value, wide) || (n === got.n && written(n, q.value, got.unit ? '' : String(text).trim()))) return { state: 'right', say: '' };
  if (q.value && near(n, -q.value, wide)) return { state: 'almost', say: 'The number is right, the sign is not.' };
  const ten = q.value && n ? Math.log10(Math.abs(n / q.value)) : NaN;
  if (Math.abs(ten) > 0.5 && Math.abs(ten - Math.round(ten)) < 0.003 && Math.sign(n) === Math.sign(q.value)) return { state: 'almost', say: `The digits are right, but the size is off by a factor of ${Math.abs(Math.round(ten)) > 4 ? `10^${Math.abs(Math.round(ten))}` : (10 ** Math.abs(Math.round(ten))).toLocaleString('en-US')}. Look at the units and the decimal point.` };
  if (near(n, q.value, Math.max(0.03, wide * 3)) && !Number.isInteger(q.value)) return { state: 'almost', say: 'Very close. Round only at the end.' };
  return { state: 'wrong', say: '' };
}

// --- formulas -------------------------------------------------------------------------------------------------------------
/** "f(x) =", "y' =" and "dy/dx =" only say what the rest is called. */
const NAMING = /^\s*(?:[a-z]\w{0,3}\s*\([a-z]\)|[a-z](?:'{1,3}|(?=\s*\([a-z]\)))|d[a-z]\/d[a-z])'{0,3}(?:\s*\([a-z]\))?\s*=\s*/i;
/** What a formula is worth, without its name: of "y = 2x" the "2x". An equation such as "x + 1 = 5" stays whole. */
const bare = (text) => flat(text).replace(NAMING, '').replace(/^\s*[a-z]\w{0,3}\s*=\s*(?=[^=<>≤≥≠]*$)/i, '').trim();
const KNOWN = 'sqrt|sin|cos|tan|exp|abs|log|ln|min|max|round|floor|ceil';
/** "xy" is x times y, "sin 2x" is sin(2x) and "sin²(x)" is sin(x) times itself. */
function terms(text) {
  let s = barred(text).replace(/π/g, ' (pi) ').replace(/\b(sin|cos|tan)\^\(?(\d)\)?\s*\(([^()]*)\)/g, '($1($3))^$2').replace(/\b(sin|cos|tan)\^\(?(\d)\)?\s*(\d*[a-zα-ω])(?![\w^(])/g, '($1($3))^$2');
  s = s.replace(new RegExp(`([a-z])(${KNOWN})(?=\\s*\\()`, 'g'), (all, a, f, at, whole) => (/[a-z]/i.test(whole[at - 1] || '') || (a === 'a' && f !== 'sqrt') ? all : `${a} ${f}`)).replace(/\b(sin|cos|tan|ln|log)\s+(\d*[a-zα-ω]|\d+)(?![\w^(.])/g, '$1($2)');
  return s.replace(/[a-z]{2,}(\s*\()?/gi, (all, open = '') => {
    const w = all.slice(0, all.length - open.length), low = w.toLowerCase();
    if (/^pi[a-z]?$/.test(low)) return `(pi)${w.slice(2)}${open}`;
    if (Object.hasOwn(FUNCTIONS, low)) return all;
    if (open && w.length > 2) throw new Error('a function that is not known here'); // sinh(x) is not s·i·n·h·x
    return `(${[...w].join('*')})${open}`;
  });
}
const namesOf = (t, out = new Set()) => (t.v !== undefined && out.add(t.v), [t.a, t.b, ...(t.args || [])].forEach((k) => k && namesOf(k, out)), out);
const isFormula = (text) => /[\d+\-*/^=()<>≤≥|]|sqrt/.test(flat(text)) && !/[\p{L}]{4,}\s+[\p{L}]{2,}/u.test(flat(text).replace(/sqrt|sin|cos|tan|log|exp/g, ''));
const RELATION = new Set(['=', '<', '>', '<=', '>=', '!=', '≈', '∝']);
const inside = (t, fn) => fn(t) || [t.a, t.b, ...(t.args || [])].some((k) => k && inside(k, fn));
const relation = (t) => (RELATION.has(t.op) ? t.op : '');
const minus = (a, b) => ({ op: '-', a, b });

// Where the letters are tried: first above nought only, then on both sides of it, so that the root of x² is not taken for x.
const ABOVE = [1.37, 2.71, 0.83, 3.19, 0.46, 1.93], AROUND = [-1.21, 0.57, -0.38, -2.63, 1.71, -0.74];
const places = (names) => [...ABOVE.map((_, k) => [ABOVE, k]), ...AROUND.map((_, k) => [AROUND, k])].map(([list, k], n) => Object.fromEntries(names.map((name, i) => [name, list[(i * (n > 8 ? 1 : 5) + k) % 6] * (1 + 0.013 * i + 0.007 * k)])));
/** The value at a place, and how large the parts were that it is the difference of: what is lost in them is no difference. */
function at(t, env) {
  let large = 0;
  inside(t, (k) => { if (k.op === '+' || k.op === '-') large = Math.max(large, Math.abs(work(k.a, env)) || 0, Math.abs(work(k.b, env)) || 0); });
  const n = work(t, env);
  return { n: Number.isFinite(n) ? n : null, slack: Number.isFinite(large) ? large * 1e-10 : 0 };
}
const alike = (p, q, share = 1e-7) => Math.abs(p.n - q.n) <= Math.max(Math.abs(p.n), Math.abs(q.n)) * share + p.slack + q.slack;
/**
 * Whether two terms are the same. Null where it cannot be told: they agree above nought only, there is hardly a place where
 * both have a value, or one is the other with rounded numbers.
 * @param by they may differ by a number that is always the same
 */
function sameTerm(x, y, names, { rounded = false, by = false } = {}) {
  let told = 0, above = 0, around = 0, far = 0, lone = 0, first = null;
  for (const [k, env] of places(names).entries()) {
    const p = at(x, env), q = at(y, env);
    if (p.n === null || q.n === null) {
      lone += p.n !== q.n;
      continue;
    }
    first ??= q.n - p.n;
    if (by) (p.n += first), (p.slack += 1e-9 * Math.abs(first));
    told++;
    if (alike(p, q)) continue;
    k < ABOVE.length ? above++ : around++;
    far += !alike(p, q, 0.015);
  }
  if (told < (names.length ? 2 : 1)) return null;
  if (!above && !around) return lone ? null : true;
  return (!above && told > around) || (rounded && !far) ? null : false;
}
/** The letter that stands alone on one side, and what it is: { v, of }. */
const solvedFor = (t) => [[t.a, t.b], [t.b, t.a]].filter(([v, of]) => v.v !== undefined && !namesOf(of).has(v.v)).map(([v, of], i) => ({ v: v.v, of, back: i === 1 || v === t.b }));
const TURNED = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
/** Whether the values that fit the one fit the other too, as far as that is seen: true or false. */
function fits(one, other, names) {
  let seen = 0, not = 0;
  for (const env of places(names)) {
    const n = work(one.of, env);
    if (!Number.isFinite(n)) continue;
    const l = at(other.a, { ...env, [one.v]: n }), r = at(other.b, { ...env, [one.v]: n });
    if (l.n === null || r.n === null) continue;
    seen++;
    not += !alike(l, r, 1e-6);
  }
  return seen ? !not : null;
}
/**
 * Two equations are the same when one is a number times the other, on whichever side their parts stand. One that is solved
 * and one that is not are never called the same: "2x = 8" is true for x = 4, but it is not the answer.
 */
function sameEquation(x, y, names, how) {
  const [f, g] = [x, y].map((t) => (/>/.test(t.op) || t.op === '=' || t.op === '!=' ? { op: t.op, a: t.a, b: t.b } : { op: TURNED[t.op], a: t.b, b: t.a }));
  if (!f.op || !g.op) return null;
  if (f.op !== g.op) return /[<>]/.test(f.op) && /[<>]/.test(g.op) ? false : null;
  const [m, k] = [solvedFor(f), solvedFor(g)], both = m.flatMap((p) => k.filter((q) => q.v === p.v).map((q) => [p, q]));
  if (both.length) {
    if (both.some(([p, q]) => /[<>]/.test(f.op) && p.back !== q.back)) return false;
    const said = both.map(([p, q]) => sameTerm(p.of, q.of, names, how));
    return said.includes(true) ? true : said.includes(null) ? null : false;
  }
  // "a = F/m" for "F = ma" is right, but perhaps not what was asked; "R = IV" for "V = IR" is not.
  if (m.length && k.length) return fits(m[0], g, names) === false && sameTerm(m[0].of, k[0].of, names) !== true ? false : null;
  if (m.length || k.length) return (m.length ? fits(m[0], g, names) : fits(k[0], f, names)) === false ? false : null;
  const one = minus(f.a, f.b), two = minus(g.a, g.b), ratios = [];
  for (const env of places(names)) {
    const p = at(one, env), q = at(two, env);
    if (p.n === null || q.n === null) continue;
    if (Math.abs(p.n) <= p.slack || Math.abs(q.n) <= q.slack) {
      if (Math.abs(p.n) <= p.slack !== Math.abs(q.n) <= q.slack) return false;
      continue;
    }
    ratios.push(p.n / q.n);
  }
  if (ratios.length < 3) return null;
  const by = ratios[0], same = ratios.every((r) => Math.abs(r - by) <= Math.abs(by) * 1e-7);
  if (same) {
    if (/[<>]/.test(f.op) && by < 0) return false;
    // With one letter and no power every equation is "x is a number": then it has to look the same, side by side.
    const line = names.length === 1 && [0, 1, 2].map((n) => work(one, { [names[0]]: n }));
    if (!line || Math.abs(line[2] - 2 * line[1] + line[0]) > 1e-9 * Math.max(...line.map(Math.abs), 1)) return true;
    const times = (t) => ({ op: '*', a: { n: by }, b: t }), flip = { op: 'neg' };
    return (sameTerm(f.a, times(g.a), names) && sameTerm(f.b, times(g.b), names)) || (sameTerm(f.a, { ...flip, a: times(g.b) }, names) && sameTerm(f.b, { ...flip, a: times(g.a) }, names)) ? true : null;
  }
  return places(names).slice(0, 4).every((env) => names.every((v) => roots(one, two, v, env))) ? null : false;
}
/** Looks for solutions in one letter, the others being given. False when one of them does not fit the other equation. */
function roots(one, two, name, env) {
  for (const [f, g] of [[one, two], [two, one]]) {
    const n = (t, x) => work(t, { ...env, [name]: x });
    for (let lo = -60.0137; lo < 60; lo += 0.5) {
      let [a, b] = [lo, lo + 0.5];
      if (!(n(f, a) * n(f, b) < 0)) continue;
      for (let i = 0; i < 60; i++) n(f, a) * n(f, (a + b) / 2) <= 0 ? (b = (a + b) / 2) : (a = (a + b) / 2);
      if (Math.abs(n(f, a)) > 1e-6 * Math.max(1, Math.abs(a))) continue; // it jumps there
      const q = at(g, { ...env, [name]: a });
      if (q.n !== null && Math.abs(q.n) > 1e-3 * Math.max(1, Math.abs(a))) return false;
    }
  }
  return true;
}
const INTEGRAL = /∫|\\int\b|\bintegra|anti-?derivative|\bprimitive\b|stammfunktion|general solution|differential equation|\bd[a-z]\/d[a-z]\b/i, DEFINITE = /(?:∫|\\int)\s*[_₀-₉]|\bdefinite\b(?<!\bindefinite)|\bfrom\b.{1,20}\bto\b/i;
const CONSTANT = /(?<=\S)\s*\+\s*[cCkK]\s*$/;
/** Whether two bare formulas mean the same. @param asked the question: behind an integral any "+ C" is as good as another */
function sameFormula(a, b, { asked = '' } = {}) {
  try {
    let [s, t] = [a, b].map((x) => flat(x).replace(NAMING, ''));
    const open = [s, t].map((x) => CONSTANT.test(x)), free = INTEGRAL.test(asked) && !DEFINITE.test(asked) && (open[0] || open[1]);
    if (free) [s, t] = [s, t].map((x) => x.replace(CONSTANT, ''));
    // Of "√2x" as it is typed nobody can tell how far the root goes.
    if ([a, b].some((x) => /√\s*\d+[a-z]/i.test(x)) && s.replace(/\s/g, '') !== t.replace(/\s/g, '')) return null;
    let [x, y] = [s, t].map((w) => read(terms(w), [], { free: true }));
    if ([x, y].some((t) => inside(t, (k) => /^[±≈∝]$/.test(k.op)))) return null;
    // "y = 2x + 1" for "2x + 1", but not "x + 1" for "x + 1 = 5".
    if (!relation(x) !== !relation(y)) {
      const [whole, part] = relation(x) ? [x, y] : [y, x], named = whole.op === '=' && (solvedFor(whole)[0]?.of || (/^\s*[a-z]\w{1,3}\s*=/i.test(relation(x) ? s : t) && whole.b.v === undefined && whole.b));
      if (!named || (part.v !== undefined && part.v === solvedFor(whole)[0]?.v)) return null;
      [x, y] = relation(x) ? [named, part] : [part, named];
    }
    if ([x, y].some((k) => inside(k, (n) => n !== k && !!relation(n)) || (relation(k) && inside(k.a, relation)))) return null;
    // M and m are two masses where both are there, and one letter where somebody types without capitals.
    const all = (k) => [...namesOf(k)], twice = [x, y].some((k) => new Set(all(k).map((n) => n.toLowerCase())).size < all(k).length), alone = [x, y].some((k) => relation(k) && solvedFor(k).some((q) => q.v === 'e'));
    const known = (k) => (k.v !== undefined ? (k.v === 'e' && !alone ? { n: Math.E } : { v: twice ? k.v : k.v.toLowerCase() }) : { ...k, ...(k.a && { a: known(k.a) }), ...(k.b && { b: known(k.b) }), ...(k.args && { args: k.args.map(known) }) });
    [x, y] = [known(x), known(y)];
    const names = [...new Set([...namesOf(x), ...namesOf(y)])], how = { rounded: /\d\.\d/.test(s + t) || /\d,\d/.test(s + t), by: !!free };
    if (names.length > 6) return null;
    if (relation(x)) return sameEquation(x, y, names, how);
    const same = sameTerm(x, y, names, how);
    // The key without a "+ C" is a short one, the answer without it is not all of it.
    if (free) return same && !open[0] ? null : same;
    return same === false && open[0] !== open[1] && /\+\s*C\s*$/.test(open[0] ? s : t) ? null : same;
  } catch {
    return null;
  }
}
/** "x = 2 or x = 3" and "3, 2" as numbers, or null. */
function several(text) {
  let s = String(text ?? '').replace(/[{}$]/g, ' ').replace(/\\pm|\+\s*\/?\s*[-−]/g, '±');
  if (/;|\bor\b|\band\b|∨/i.test(s)) s = s.replace(/(\d),(?=\d)(?!\d{3}(?!\d))/g, '$1.'); // "1,5 or 2": what parts them is something else
  const parts = s.split(/,(?!\d{3}(?!\d))|;|\bor\b|\band\b|∨/i).flatMap((p) => (/^[^±]*±[^±]*$/.test(p) ? [p.replace('±', '+'), p.replace('±', '-')] : [p])).map((p) => p.trim().replace(/^((?:[a-z]\w?\s*=)?\s*)\+/i, '$1')).filter(Boolean);
  const all = parts.map((p) => value(p.replace(/^\s*[a-z](?:_?\d|[₀-₉])?\s*=\s*/i, '')));
  if (parts.length < 2 || all.some((n) => n === null)) return null;
  // "x = 2, y = 3" is not "x = 3, y = 2".
  const of = parts.map((p) => /^\s*([a-z])\s*=/i.exec(p)?.[1].toLowerCase()), whose = new Set(of.filter(Boolean)).size > 1 ? of : null, order = all.map((_, i) => i).sort((i, j) => (whose ? String(of[i]).localeCompare(String(of[j])) : 0) || all[i] - all[j]);
  return Object.assign(order.map((i) => all[i]), { of: whose ? order.map((i) => of[i]).join() : '' });
}
/** "Four" and "minus two" in digits. */
function inWords(text) {
  const m = /^\s*(?:[a-z]\s*=\s*)?(minus |negative )?([a-z][a-z -]+)$/i.exec(text), n = m ? inDigits(split(m[2].toLowerCase())) : [];
  return n.length === 1 && /^\d+$/.test(n[0]) ? `${m[1] ? '-' : ''}${n[0]}` : text;
}
/**
 * Whether an answer such as "x = 4", "3x² + 2" or "2 and 3" is the one of the key.
 * @param asked the question, where it is known  @returns true, false, or null when it cannot be told
 */
function sameAnswer(said, key, { asked = '' } = {}) {
  const decimal = (t) => (/^\s*\$?\s*(?:[a-z]\s*=\s*)?[-−]?\d+,(?!\d{3}\s*\$?\s*$)\d+\s*\$?\s*$/i.test(t) ? t.replace(',', '.') : t); // 0,5
  const only = decimal(String(key ?? '')), b = only === String(key ?? '') ? several(key) : null;
  key = only;
  if (!b) said = decimal(String(said ?? ''));
  if (!/\d/.test(said)) said = inWords(said);
  const a = several(said);
  if (a || b) return a && b ? (a.of === b.of ? a.length === b.length && a.every((n, i) => near(n, b[i], 0.005)) : null) : null;
  // "5 = x" says what "x = 5" does.
  [said, key] = [said, key].map((t) => String(t).replace(/^(\s*\$?)\s*([^=<>≤≥≠a-z]+)=\s*([a-z])\s*(\$?\s*)$/i, '$1$3 = $2$4'));
  const own = (t) => /^\s*\$?\s*([a-z]\w{0,3})\s*=/i.exec(t)?.[1]?.toLowerCase(), [m, k] = [own(said), own(key)];
  const euler = (t) => bare(t).replace(/(?<![a-z\d.])e(?![a-z\d])|(?<=\d)e(?![a-z\d+-])|(?<=\d)e(?=\s*[-+]\s)/gi, (c) => (c === 'e' ? `(${Math.E})` : c)), n = value(euler(said)), w = value(euler(key));
  if (n !== null && w !== null) {
    if (m && k && m !== k) return null;
    if (/%/.test(said) !== /%/.test(key) && (near(n * 100, w, 1e-9) || near(n, w * 100, 1e-9))) return null; // "50%" where the key says 50
    return near(n, w, Number.isInteger(w) ? 1e-6 : 0.006) || written(n, w, said) || (/\/|√|sqrt/.test(said) && written(w, n, key)) || (/^\D*\d{1,3}\.\d{3}\D*$/.test(said) && near(n * 1000, w, 1e-9) ? null : false); // "1.000" is a thousand to some
  }
  const formula = (t) => isFormula(t) || /^\$?[a-z]{1,4}\$?$/i.test(String(t).trim());
  if (!formula(said) || !formula(key) || !(isFormula(said) || isFormula(key))) return null;
  return sameFormula(said, key, { asked });
}
/** Whether an equation comes out right with these values. @returns true, false or null */
function holds(equation, values) {
  const sides = flat(equation).split(/(?<![<>!])=/);
  if (sides.length !== 2) return null;
  try {
    const names = Object.keys(values), env = Object.fromEntries(Object.entries(values).map(([k, v]) => [k.toLowerCase().replace(/[_\s]+/g, ' ').trim(), Number(v)]));
    const [a, b] = sides.map((s) => compile(s, names).run(env));
    return a === null || b === null ? null : Math.abs(a - b) <= 0.006 * Math.max(1, Math.abs(a), Math.abs(b));
  } catch {
    return null;
  }
}
/** What a formula gives with these values, or null. */
function worked(formula, values) {
  try {
    const env = Object.fromEntries(Object.entries(values || {}).map(([k, v]) => [k.toLowerCase().replace(/[_\s]+/g, ' ').trim(), Number(v)]));
    return compile(flat(String(formula).replace(/^\s*[\p{L}]\w{0,12}\s*=\s*/u, '')), Object.keys(values || {})).run(env);
  } catch {
    return null;
  }
}

module.exports = { value, slip, numberIn, unitOf, compare, sameAnswer, sameFormula, holds, worked, flat, near };
