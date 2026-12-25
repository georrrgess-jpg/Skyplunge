'use strict';
// What is written with $formulas$ and **weight** for the eye, as words for the ear and for places without a setting of maths.
// How it is set on a page is in renderer/home/maths.js.
const SIGN = { times: '×', cdot: '·', div: '÷', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', to: '→', rightarrow: '→', infty: '∞', degree: '°', circ: '°', ldots: '…', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', lambda: 'λ', mu: 'μ', sigma: 'σ', omega: 'ω', Delta: 'Δ', Omega: 'Ω', delta: 'δ', rho: 'ρ', phi: 'φ', sum: '∑', int: '∫' };
const UP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', n: 'ⁿ' }, LOW = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
const FORMULA = /\$\$([^$]{1,400}?)\$\$|\$(?!\s)([^$\n]{1,300}?)(?<!\s)\$(?!\d)/g;
const PRICE = /^\d[\d.,]*\s+(?:[a-z]+\s+)+/i;

/** A formula in one line: "x² + 3/4". */
function line(f) {
  let s = String(f);
  for (let i = 0; i < 4; i++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${/^[\w.²³]+$/.test(a) ? a : `(${a})`}/${/^[\w.²³]+$/.test(b) ? b : `(${b})`}`).replace(/\\?sqrt\s*(?:\{([^{}]*)\}|\(([^()]*)\))/g, (_, a, b) => (/^\w+$/.test(a ?? b) ? `√${a ?? b}` : `√(${a ?? b})`));
  s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, '$1').replace(/\\(?:left|right|displaystyle|quad|,|;|!)/g, '').replace(/\\([A-Za-z]+)/g, (_, w) => SIGN[w] || w);
  s = s.replace(/\^(?:\{([^{}]*)\}|\(([^()]*)\)|(-?\w))/g, (_, a, b, c) => { const v = a ?? b ?? c; return [...v].every((x) => UP[x]) ? [...v].map((x) => UP[x]).join('') : `^${v.length > 1 ? `(${v})` : v}`; });
  s = s.replace(/_(?:\{([^{}]*)\}|\(([^()]*)\)|(\w))/g, (_, a, b, c) => { const v = a ?? b ?? c; return [...v].every((x) => LOW[x]) ? [...v].map((x) => LOW[x]).join('') : v.length > 1 ? `_${v}` : `_${v}`; });
  return s.replace(/[{}]/g, '').replace(/\*/g, '·').replace(/->/g, '→').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/\s+/g, ' ').trim();
}
/** The same words without any marks. */
const plain = (text) => String(text ?? '').replace(FORMULA, (all, a, b) => (b && PRICE.test(b) ? all : line(a || b))).replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '$1').replace(/(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/g, '$1').replace(/`([^`\n]+)`/g, '$1');

const SAY = [['²', ' squared'], ['³', ' cubed'], ['√', ' the square root of '], ['×', ' times '], ['·', ' times '], ['÷', ' divided by '], ['±', ' plus or minus '], ['≤', ' is at most '], ['≥', ' is at least '], ['≠', ' is not '], ['≈', ' is about '], ['→', ' gives '], ['π', ' pi '], ['=', ' equals ']];
/** As it is read aloud. */
function spoken(text) {
  const say = (f) => {
    let s = line(f).replace(/(?<=[\w)²³])\s*\/\s*(?=[\w(√])/g, ' over ').replace(/(?<=[\p{L}\d)²³])\s*-\s*(?=[\p{L}\d(√])/gu, ' minus ').replace(/\s\+\s/g, ' plus ').replace(/[₀-₉]/g, (c) => ` ${'₀₁₂₃₄₅₆₇₈₉'.indexOf(c)} `);
    for (const [sign, w] of SAY) s = s.replaceAll(sign, w);
    return s.replace(/\^\(?([^()\s]+)\)?/g, ' to the power of $1').replace(/\s+/g, ' ').trim();
  };
  return plain(String(text ?? '').replace(FORMULA, (all, a, b) => (b && PRICE.test(b) ? all : say(a || b)))).replace(/_{3,}/g, 'blank').replace(/\s+/g, ' ').trim();
}

/** Chinese, Japanese, Korean and Thai put no space between words, or none before what is added to them. There each sign counts as a word, so that words can be compared. */
const parted = (s) => String(s ?? '').replace(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]|[\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]\p{M}*/gu, ' $& ');

module.exports = { parted, plain, spoken, line };
