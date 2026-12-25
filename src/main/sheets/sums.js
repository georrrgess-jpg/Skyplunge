'use strict';
// What a computer can tell about numbers and formulas on a worksheet: whether a sum in a line is right, whether two ways to
// write a formula are the same, and whether a number with its unit is the one that was asked for.
const { read, compile, FUNCTIONS } = require('../drawing/formula');
const { line } = require('../learn/words');
const { inDigits } = require('../study/grading');
const { split } = require('../memory/words');

const near = (a, b, share = 0.01) => a === b || Math.abs(a - b) <= Math.abs(b) * share + 1e-12;
const FRACTION = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8', '⅕': '1/5' };
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', LOW = '₀₁₂₃₄₅₆₇₈₉';
/** A formula as it can be worked out: "\\frac{3}{4}x²" is "(3)/(4)x^2". */
function flat(text) {
  let s = line(String(text ?? '').replace(/^\s*\$+|\$+\s*$/g, '').replace(/\\left|\\right/g, '')).replace(/[½¼¾⅓⅔⅛⅕]/g, (c) => ` ${FRACTION[c]}`);
  s = s.replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => (c === '⁻' ? '-' : UP.indexOf(c))).join('')}`).replace(/ⁿ/g, '^n').replace(/[₀-₉]/g, (c) => LOW.indexOf(c));
  return s.replace(/√(\w+)/g, 'sqrt($1)').replace(/√/g, 'sqrt').replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/\^(-\d+)/g, '^($1)').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').trim();
}

const PURE = /^[\d\s.+\-*/^()%]+$/;
/** The value of a sum without letters, or null. "sqrt" is known, and a mixed number "1 1/2" is read as one. */
function value(text) {
  const s = flat(text).replace(/^\+/, '').replace(/(?<![\d./*^])(\d+) (\d+)\/(\d+)(?![\d.])/g, '($1+$2/$3)').replace(/π/g, 'pi').replace(/([\d)])\s*(?=pi|sqrt)/g, '$1*');
  if (!s || !/\d/.test(s) || !PURE.test(s.replace(/sqrt|pi|π/g, ''))) return null;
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
const PREFIX = { G: 1e9, M: 1e6, k: 1e3, h: 1e2, d: 0.1, c: 0.01, m: 1e-3, 'μ': 1e-6, u: 1e-6, n: 1e-9 };
const BASE = { m: ['m', 1], g: ['g', 1], s: ['s', 1], l: ['l', 1], j: ['j', 1], w: ['w', 1], v: ['v', 1], a: ['a', 1], n: ['n', 1], hz: ['hz', 1], pa: ['pa', 1], mol: ['mol', 1], c: ['coulomb', 1], 'ω': ['ohm', 1], ohm: ['ohm', 1], ohms: ['ohm', 1], k: ['kelvin', 1], ev: ['ev', 1], b: ['b', 1], cal: ['cal', 1] };
const WHOLE = { min: ['s', 60], h: ['s', 3600], hr: ['s', 3600], day: ['s', 86400], week: ['s', 604800], t: ['g', 1e6], '%': ['%', 1], '°': ['deg', 1], deg: ['deg', 1], degree: ['deg', 1], '°c': ['c°', 1], '°f': ['f°', 1], '$': ['$', 1], '€': ['€', 1], '£': ['£', 1], ft: ['m', 0.3048], in: ['m', 0.0254], mile: ['m', 1609.344], mi: ['m', 1609.344], lb: ['g', 453.592], cc: ['m3', 1e-6] };
const NAMED = [['kilogram', 'kg'], ['gram', 'g'], ['kilometer', 'km'], ['kilometre', 'km'], ['centimeter', 'cm'], ['centimetre', 'cm'], ['millimeter', 'mm'], ['millimetre', 'mm'], ['meter', 'm'], ['metre', 'm'], ['second', 's'], ['sec', 's'], ['minute', 'min'], ['hour', 'h'], ['milliliter', 'ml'], ['millilitre', 'ml'], ['liter', 'l'], ['litre', 'l'], ['kilojoule', 'kJ'], ['joule', 'J'], ['kilowatt', 'kW'], ['watt', 'W'], ['volt', 'V'], ['ampere', 'A'], ['amp', 'A'], ['newton', 'N'], ['hertz', 'Hz'], ['pascal', 'Pa'], ['percent', '%'], ['per cent', '%'], ['dollar', '$'], ['euro', '€'], ['pound', '£'], ['kelvin', 'K'], ['mole', 'mol'], ['degree celsius', '°C'], ['degrees celsius', '°C'], ['celsius', '°C'], ['degree', '°'], ['foot', 'ft'], ['feet', 'ft'], ['inch', 'in']];
function single(u) {
  if (BASE[u.toLowerCase()] && (u.length > 1 || !/[A-Z]/.test(u) || /[JWVANCK]/.test(u) || /[MGSL]/.test(u))) return BASE[u.toLowerCase()];
  if (WHOLE[u.toLowerCase()]) return WHOLE[u.toLowerCase()];
  if (WHOLE[u.toLowerCase().replace(/s$/, '')]) return WHOLE[u.toLowerCase().replace(/s$/, '')];
  const p = PREFIX[u[0]] ?? (u[0] === 'K' ? 1e3 : undefined), rest = BASE[u.slice(1).toLowerCase()];
  return p && rest && u.length > 1 ? [rest[0], rest[1] * p] : null;
}
/** What a unit is made of: { kind: 'm*s-2', times }, or null when it is not known. */
function unitOf(text) {
  let s = flat(String(text ?? '')).trim().replace(/\bsquare (\w+)/gi, '$1^2').replace(/\bcubic (\w+)/gi, '$1^3').replace(/\bper\b/gi, '/').replace(/\bsquared\b/gi, '^2').replace(/\bcubed\b/gi, '^3');
  for (const [long, short] of NAMED) s = s.replace(new RegExp(`(?<![\\p{L}])${long}(?:s|es)?(?![\\p{L}])`, 'giu'), short);
  s = s.replace(/\s*([/^*])\s*/g, '$1').trim();
  if (!s) return { kind: '', times: 1 };
  const parts = new Map();
  let times = 1, down = false;
  for (const m of s.replace(/[()]/g, '').matchAll(/([/*\s]?)([^\s/*^\d]+)(?:\^?(-?\d+))?/g)) {
    if (m[1] === '/') down = true;
    const one = single(m[2]), n = Number(m[3] || 1) * (down ? -1 : 1);
    if (!one) return null;
    times *= one[1] ** n;
    parts.set(one[0], (parts.get(one[0]) || 0) + n);
  }
  if (parts.get('m') === 3) return { kind: 'l', times: times * 1000 };
  return { kind: [...parts].filter(([, n]) => n).sort().map(([u, n]) => `${u}${n}`).join('*').replace(/^l1$/, 'l'), times };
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
  let s = String(text ?? '').replace(/[’‘]/g, "'").trim().replace(/^(?:(?:um+|so|well|i think|i got|i get|i'd say|maybe|it'?s|it is|is it|that'?s|the answer(?: is)?|answer|about|around|roughly|approximately|equals?|=|≈|~|\w{1,2}\s*=)[\s:,]*)+/i, '').replace(/[.?!\s]+$/, '');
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
  const want = q.unit ? unitOf(q.unit) : { kind: '', times: 1 }, mine = got.unit && unitOf(got.unit)?.kind === 'deg1' && /^[cf]°1$/.test(want?.kind) ? want : unitOf(got.unit), wide = q.tolerance ?? (Number.isInteger(q.value) && Math.abs(q.value) < 1000 ? 0.0005 : 0.01);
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
const POINTS = [1.37, 2.71, 0.83, 3.19, 5.03];
const bare = (text) => flat(text).replace(/^\s*(?:[a-z]\w{0,3}(?:\([a-z]\))?'?|dy\/dx)\s*=\s*/i, '').replace(/\s*\+\s*[cC]\s*$/, '').trim();
/** "xy" is x times y. A whole word taken apart on both sides alike is still the same. */
const terms = (text) => bare(text).replace(/[a-z]{2,}/gi, (w) => (Object.hasOwn(FUNCTIONS, w.toLowerCase()) || /^pi$/i.test(w) ? w : `(${[...w].join('*')})`));
const namesOf = (t, out = new Set()) => (t.v !== undefined && out.add(t.v), [t.a, t.b, ...(t.args || [])].forEach((k) => k && namesOf(k, out)), out);
const isFormula = (text) => /[\d+\-*/^=()√²³]/.test(flat(text)) && !/[\p{L}]{4,}\s+[\p{L}]{2,}/u.test(flat(text).replace(/sqrt|sin|cos|tan|log|exp/g, ''));
/** @returns true, false, or null when one of them cannot be worked out */
function sameFormula(a, b) {
  try {
    const x = read(terms(a), [], { free: true }), y = read(terms(b), [], { free: true }), names = [...new Set([...namesOf(x), ...namesOf(y)])];
    if (names.length > 6) return null;
    const run = (text) => compile(text, names.length ? names : ['zz'], []);
    const f = run(terms(a)), g = run(terms(b));
    let told = 0;
    for (let k = 0; k < 4; k++) {
      const env = Object.fromEntries(names.map((n, i) => [n.toLowerCase().replace(/[_\s]+/g, ' ').trim(), POINTS[(i + k) % 5] + k * 0.31 + i * 0.07])), p = f.run(env), q = g.run(env);
      if (p === null || q === null) continue;
      if (!near(p, q, 1e-7)) return false;
      told++;
    }
    return told > 1 || !names.length ? told > 0 : null;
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
  return parts.length > 1 && all.every((n) => n !== null) ? all.sort((a, b) => a - b) : null;
}
/** "Four" and "minus two" in digits. */
function inWords(text) {
  const m = /^\s*(?:[a-z]\s*=\s*)?(minus |negative )?([a-z][a-z -]+)$/i.exec(text), n = m ? inDigits(split(m[2].toLowerCase())) : [];
  return n.length === 1 && /^\d+$/.test(n[0]) ? `${m[1] ? '-' : ''}${n[0]}` : text;
}
/** Whether an answer such as "x = 4", "3x² + 2" or "2 and 3" is the one of the key. @returns true, false, or null when it cannot be told */
function sameAnswer(said, key) {
  const decimal = (t) => (/^\s*\$?\s*(?:[a-z]\s*=\s*)?[-−]?\d+,(?!\d{3}\s*\$?\s*$)\d+\s*\$?\s*$/i.test(t) ? t.replace(',', '.') : t); // 0,5
  const only = decimal(String(key ?? '')), b = only === String(key ?? '') ? several(key) : null;
  key = only;
  if (!b) said = decimal(String(said ?? ''));
  if (!/\d/.test(said)) said = inWords(said);
  const a = several(said);
  if (a || b) return a && b ? a.length === b.length && a.every((n, i) => near(n, b[i], 0.005)) : null;
  const own = (t) => /^\s*\$?\s*([a-z])\s*=/i.exec(t)?.[1]?.toLowerCase(), [m, k] = [own(said), own(key)];
  if (m && k && m !== k) return null;
  const n = value(bare(said)), w = value(bare(key));
  if (n !== null && w !== null) return near(n, w, Number.isInteger(w) ? 1e-6 : 0.006) || written(n, w, said) || (/^\D*\d{1,3}\.\d{3}\D*$/.test(said) && near(n * 1000, w, 1e-9) ? null : false); // "1.000" is a thousand to some
  const formula = (t) => isFormula(t) || /^\$?[a-z]{1,4}\$?$/i.test(String(t).trim());
  if (!formula(said) || !formula(key) || !(isFormula(said) || isFormula(key))) return null;
  return sameFormula(said, key);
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
