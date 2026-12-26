'use strict';
// How wide words are, where to break them, and how numbers are written.
const METRICS = require('./metrics');

const WEIGHTS = Object.keys(METRICS).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
const TABLE = new Map([...METRICS.chars].map((c, i) => [c, i]));
const WIDTHS = Object.fromEntries(WEIGHTS.map((w) => [w, METRICS[w].split(' ').map(Number)]));

/** The width of one letter in thousandths of its size. Those the typeface lacks come from another one, so they are estimated on the wide side. */
function letter(c, weight) {
  const i = TABLE.get(c);
  if (i === undefined) {
    const code = c.codePointAt(0);
    if (/\p{M}|\u200d|\ufe0f/u.test(c)) return 0;
    if (code >= 0x1f000 || (code >= 0x2600 && code < 0x27c0)) return 1300; // emoji
    if ((code >= 0x2e80 && code < 0xa000) || (code >= 0xac00 && code < 0xd800) || (code >= 0xf900 && code < 0xfb00) || (code >= 0xff00 && code < 0xff61)) return 1030; // Chinese, Japanese, Korean
    return /\p{Lu}/u.test(c) ? 760 : 620;
  }
  const w = Math.max(WEIGHTS[0], Math.min(WEIGHTS.at(-1), weight));
  const hi = WEIGHTS.find((x) => x >= w), lo = WEIGHTS.findLast((x) => x <= w);
  const a = WIDTHS[lo][i], b = WIDTHS[hi][i];
  return hi === lo ? a : a + ((b - a) * (w - lo)) / (hi - lo);
}

const known = new Map();
function widthOf(text, size, weight = 600) {
  const key = `${weight}\u0000${text}`;
  let sum = known.get(key);
  if (sum === undefined) {
    sum = 0;
    for (const c of String(text)) sum += letter(c, weight);
    if (known.size > 4000) known.clear();
    known.set(key, sum);
  }
  return (sum * size) / 1000;
}

// Formulas of chemistry as people type them. A list, and what holds carbon and hydrogen, so that "H1N1" and "B2B" stay as they are.
const KNOWN = /^(?:H2O2?|C?O2|O3|N2|H2|N2O[345]?|N[HO][234]|N2H4|CO3|[SP]O[2-4]|H2S|H[23][SPC]O[34]|HC?NO3|HCO3|(?:Ca|Mg|Ba)CO3|Na2?H?CO3|Na2SO4|(?:Cu|Mg|Ca|Ba|Zn|Fe)SO4|(?:Al|Fe|Cr)2O3|Fe3O4|(?:Si|Ti|Mn|Zr)O2|[CK][lM]?nO4|(?:Mg|Ca|Cu|Zn|Fe|Ba)Cl[23]|AlCl3|CCl4|Cl2|(?:Ca|Mg|Ba)\(OH\)2|C\d{0,2}H\d{1,2}(?:[A-Z][a-z]?\d{0,2}){0,8})$/;
const TYPED = /(?<![\p{L}\p{N}._-])(\d{0,2})((?:[A-Z][a-z]?\d{0,2}|\((?:[A-Z][a-z]?\d{0,2})+\)\d){1,10})(?![\p{L}\p{N}_])/gu, ION = /(?<![\p{L}\p{N}])(Ca|Mg|Fe|Cu|Zn|Ba|Mn)([23])\+(?!\d)/gu;
const MIXED = /(?<![\d./])(\d{1,3}) (\d{1,2})\/(\d{1,2})(?![\d/])/g, HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹', LOW = '₀₁₂₃₄₅₆₇₈₉';
const raised = (s, set) => [...String(s)].map((d) => set[d] ?? d).join('');
/** What is written small is small: "CO2" as CO₂, "Ca2+" as Ca²⁺, and "1 7/8" so that nobody reads seventeen eighths. */
const small = (v) => {
  const s = String(v);
  if (!/\d/.test(s)) return s;
  return s.replace(TYPED, (all, many, f) => (KNOWN.test(f) ? many + raised(f, LOW) : all)).replace(ION, (_, a, n) => `${a}${HIGH[n]}⁺`).replace(MIXED, (all, n, a, b) => (Number(a) < Number(b) ? `${n}\u2009${raised(a, HIGH)}⁄${raised(b, LOW)}` : all));
};

const ellipsis = (s, max, size, weight) => {
  if (widthOf(s, size, weight) <= max) return s;
  let t = [...s];
  while (t.length > 1 && widthOf(`${t.join('')}…`, size, weight) > max) t.pop();
  return `${t.join('').trimEnd()}…`;
};

// A syllable begins like this: "ner" in "gesell-schaf-ter", never between the letters of one sound.
const ONSET = /^(?:sch|[cpst]h|qu|s[tp]r?|[bcdfgkpt][lr]|[b-df-hj-np-tv-z])[aeiouyäöüáàâéèêíìîóòôúùûåæøœ]/i, SOUND = /[cpst]h|ck|qu|s[tp]|[bcdfgkpt][lr]/i;

/** Cuts a word that is wider than a line: after a sign in it where there is one, else between syllables, and never leaves a letter or two alone. */
function breakWord(word, max, size, weight) {
  const out = [], fits = (s) => widthOf(s, size, weight) <= max;
  let rest = [...word];
  while (rest.length > 1 && !fits(rest.join(''))) {
    let n = 1;
    while (n < rest.length - 1 && fits(`${rest.slice(0, n + 1).join('')}-`)) n++;
    const sign = rest.slice(0, n).findLastIndex((c) => /[/\-._@,;:&+]/.test(c)) + 1;
    if (sign > n * 0.35) {
      out.push(rest.slice(0, sign).join(''));
      rest = rest.slice(sign);
      continue;
    }
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(rest[n - 1])) {
      out.push(rest.slice(0, n).join(''));
      rest = rest.slice(n);
      continue;
    }
    if (rest.length - n < 3) n = Math.max(1, Math.min(n, rest.length - 3));
    const good = (k) => rest.length - k >= 3 && ONSET.test(rest.slice(k, k + 4).join('')) && !SOUND.test(rest[k - 1] + rest[k]) && !/sch/i.test(rest.slice(k - 1, k + 2).join('')) && /[aeiouyäöüáàâéèêíìîóòôúùû]/i.test(rest.slice(0, k).join(''));
    for (let k = n; k >= Math.max(3, n * 0.55); k--) {
      if (!good(k)) continue;
      n = k;
      break;
    }
    out.push(`${rest.slice(0, n).join('')}-`);
    rest = rest.slice(n);
  }
  return [...out, rest.join('')];
}

const UNIT = /(?<=\d) (?=°[CF]?|%|(?:[kmc]?m|[km]?g|[kM]?Wh?|kPa|[kMG]B|bar|V)\b)/g; // a number and what it counts stay together
/**
 * Breaks a text into lines of similar length.
 * @param grow how wide it may become so that a long word stays in one piece
 * @returns { lines, w, h, size, cut } h counts the lines at their full height; cut: not all of it fits
 */
function wrap(text, { max: usual = 180, grow = usual, size = 15, weight = 600, lines: most = 4, lead = 1.24 } = {}) {
  const paragraphs = String(text ?? '').split('\n').map((p) => p.trim().replace(/\s+/g, ' ').replace(UNIT, '\u00a0')).filter(Boolean);
  const longest = grow > usual ? Math.max(0, ...paragraphs.flatMap((p) => p.split(' ')).map((w) => widthOf(w, size, weight))) : 0;
  const max = longest > usual ? Math.min(grow, Math.ceil(longest)) : usual;
  let lines = [], cut = false;
  for (const p of paragraphs) {
    const words = p.split(' ').flatMap((w) => breakWord(w, max, size, weight));
    const fill = (limit) => {
      const out = [];
      for (const w of words) {
        const joined = out.length ? `${out.at(-1)} ${w}` : w;
        if (out.length && widthOf(joined, size, weight) <= limit) out[out.length - 1] = joined;
        else out.push(w);
      }
      return out;
    };
    let got = fill(max);
    // The narrowest limit that needs no more lines makes them even.
    if (got.length > 1) {
      let lo = Math.max(...words.map((w) => widthOf(w, size, weight))), hi = max;
      for (let i = 0; i < 9 && hi - lo > 2; i++) {
        const mid = (lo + hi) / 2;
        if (fill(mid).length <= got.length) hi = mid;
        else lo = mid;
      }
      got = fill(hi);
    }
    lines.push(...got);
  }
  if (lines.length > most) {
    lines = lines.slice(0, most);
    lines[most - 1] = ellipsis(`${lines[most - 1]}…`, max, size, weight);
  }
  lines = lines.map((l) => l.replaceAll('\u00a0', ' '));
  return { lines, size, weight, lead, w: Math.max(0, ...lines.map((l) => widthOf(l, size, weight))), h: lines.length * size * lead };
}

// ----------------------------------------------------------------- numbers ---
const SCALE = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, mio: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, t: 1e12, tn: 1e12, trillion: 1e12 };
const NUMBER = /^([^\d.,+\-−–]*?)\s*([+\-−–]?)\s*([^\d.,+\-−–]*?)(\d[\d.,'\u2009\u00a0]*|\.\d+)\s*(k|thousand|mn|mio|million|m|bn|billion|b|tn|trillion|t)?(?![a-z])\s*(.*)$/i;

/** @returns { value, before, after } or null. "$1.2M" is 1200000 with "$" before it. */
function readNumber(text) {
  let s = String(text).trim();
  // "(1,200)" in accounts is what was lost.
  const owed = /^\(\s*([^()+\-−–]*\d[^()]*)\)$/.exec(s), lost = owed && readNumber(owed[1]);
  if (lost) return { ...lost, value: -lost.value };
  s = s.replace(/(?<![\d.,:/])\d{1,3}(?: \d{3})+(?![\d.])/, (g) => g.replace(/ /g, '')); // "12 500"
  s = s.replace(/\d+(?:\.\d+)?e[+-]?\d{1,2}(?![\w.])/i, (g) => Number(g).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 })); // "1.2e6"
  s = s.replace(/(\d)(h|hrs?|min|ms|[mk]?g|[kcm]m|m?l|[kmgt]b|k?wh?|mph|km\/h|fps|px)$/i, '$1 $2'); // "500MB"
  const m = NUMBER.exec(s);
  if (!m || m[1].length > 6 || m[3].length > 6 || m[6].length > 14 || /^(?:[-–—/:x×]|(?:to|of|in|out of)\b)\s*\d/i.test(m[6])) return null; // "7-9" and "2 of 5" are not one number
  let digits = m[4].replace(/['\u2009\u00a0]/g, '').replace(/[.,]$/, '');
  if (/,\d{3}(?:\D|$)/.test(digits) || /,.*,|,.*\./.test(digits)) digits = digits.replace(/,/g, '');
  // "9.200 €" is nine thousand: who writes the sign behind the number writes the dot between the thousands.
  else if (/\..*\.|\..*,/.test(digits) || (/^[1-9]\d{0,2}\.\d{3}$/.test(digits) && !m[5] && /^(?:€|eur(?:os?)?\b|chf\b|kr\b|sek\b|nok\b|dkk\b|zł|pln\b|₺|r\$)/i.test(m[6]))) digits = digits.replace(/\./g, '').replace(',', '.');
  else digits = digits.replace(',', '.');
  const n = Number(digits);
  if (!Number.isFinite(n)) return null;
  const [, rough, before] = /^([<>≤≥≈~]?)\s*(.*)$/.exec((m[1] + m[3]).trim()), unit = m[6].trim();
  // "5 m" is five metres when it stands apart, "$5m" and "5M" are millions.
  const times = m[5] ? SCALE[m[5].toLowerCase()] : 1;
  const metres = !before && ((m[5] === 'm' && /\dm|\d\s+m/.test(text)) || (m[5] === 't' && /\d\s+t/.test(text))); // "100 t" on a bridge is a hundred tonnes
  return { value: (/[-−–]/.test(m[2]) ? -1 : 1) * n * (metres ? 1 : times), rough, before, after: metres ? m[5] : unit, signed: m[2] === '+', scaled: !metres && times > 1, digits: (/\.(\d+)$/.exec(digits) || ['', ''])[1].length };
}

const trim = (s) => s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/** How many decimals a number has */
const decimals = (v) => (/\.(\d+)$/.exec(Number(v.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 12, useGrouping: false })) || ['', ''])[1].length;

/** 1234567 as "1.23M", 12345 as "12,345" or "12.3K", and 0.5 as "0.5". @param step the distance between the steps of a scale, none of which may be rounded */
function tidy(value, { compact = false, digits = 3, step = 0 } = {}) {
  const v = Math.abs(value), sign = value < 0 ? '−' : '';
  if (v >= 1e15) return sign + v.toExponential(1).replace('e+', 'e');
  const from = compact ? 1e4 : 1e6;
  if (v >= from) {
    const [unit, by] = v >= 999.5e9 ? ['T', 1e12] : v >= 999.5e6 ? ['B', 1e9] : v >= 999.5e3 ? ['M', 1e6] : ['K', 1e3];
    return sign + trim(step ? (v / by).toFixed(Math.min(4, decimals(step / by))) : Number((v / by).toPrecision(digits)).toString()) + unit;
  }
  const places = Math.min(12, decimals(step));
  if (step) return sign + v.toLocaleString('en-US', { minimumFractionDigits: v && places > 1 ? places : 0, maximumFractionDigits: places }); // 1.30 between 1.28 and 1.32
  const rounded = v >= 100 ? Math.round(v * 10) / 10 : Number(v.toPrecision(digits));
  return sign + rounded.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

/** One thing by several names. */
const SAME = { usd: '$', 'us$': '$', dollar: '$', eur: '€', euro: '€', gbp: '£', percent: '%', person: 'people', hr: 'h', hour: 'h', minute: 'min', second: 'sec', s: 'sec' };
const kindOf = (s) => `${s.before} ${s.after}`.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/(..)s$/, '$1')).map((w) => SAME[w] || w).join(' ');

/** The one unit all numbers share, as { before, after }, or null when they differ: "$5" and "40%". Those without any go along. */
function unitOf(samples) {
  const some = samples.filter((s) => s && (s.before || s.after));
  if (!some.length) return { before: '', after: '' };
  if (some.some((s) => kindOf(s) !== kindOf(some[0]))) return null;
  return some.find((s) => s.before) || some.reduce((a, b) => (b.after.length > a.after.length || (b.after.length === a.after.length && b.value > a.value) ? b : a)); // "cups" rather than "cup"
}

/**
 * Writes numbers the way they were given: with their currency, percent sign or
 * unit, and all with the same number of decimals. With different units each
 * keeps its own, and the scale and sums, which are none of them, have no unit.
 * @returns (value, { free, plain }) => text; free: only as many decimals as it takes, for the steps of a scale; plain: without the word behind it
 */
function style(samples) {
  const list = samples.filter(Boolean), shared = unitOf(list), own = list.find((s) => s.tell)?.tell;
  if (own && list.every((s) => s.tell)) return (value) => own(value); // times, as they were written
  const given = (value) => {
    const own = list.filter((q) => q.value === value);
    return own.every((q) => q.rough === own[0].rough && kindOf(q) === kindOf(own[0])) ? own[0] : null;
  };
  if (!shared) return (value, options = {}) => (options.free || !given(value) ? tidy(value, options) : style([given(value)])(value, options));
  const { before, after } = shared;
  const compact = list.some((s) => s.scaled) || list.some((s) => Math.abs(s.value) >= 1e6);
  // Three decimals at most, unless the smallest of them would then be written as nothing.
  const small = Math.min(...list.map((s) => Math.abs(s.value)).filter(Boolean)), enough = small < 0.1 ? Math.min(10, Math.ceil(-Math.log10(small)) + 1) : 0;
  const most = compact ? 0 : Math.min(Math.max(3, enough), Math.max(0, ...list.map((s) => s.digits || 0))), digits = most === 1 && /^[$€£]$/.test(before || after) ? 2 : most;
  // Where most were given as whole numbers, "3" stays "3" beside "1.5".
  const whole = digits === 1 && list.filter((s) => !s.digits).length * 2 >= list.length;
  return (value, { free = false, plain = false, ...options } = {}) => {
    const n = digits && !free && value ? `${value < 0 ? '−' : ''}${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: digits > 3 || whole ? 0 : digits, maximumFractionDigits: digits })}` : tidy(value, { compact, ...options });
    const own = plain ? '' : list.find((q) => q.value === value && q.after && q.before === before)?.after || after; // "1 cup" but "3 cups"
    const unit = own && !/^[%°²³]/.test(own) ? `\u00a0${own}` : own, rough = (!free && given(value)?.rough) || ''; // "<5" is said of that one alone
    return n.startsWith('−') ? `${rough}−${before}${n.slice(1)}${unit}` : `${rough}${before}${n}${unit}`;
  };
}

/** Round steps from at most `lo` to at least `hi`. */
function ticks(lo, hi, want = 5) {
  if (!(hi > lo)) hi = lo + (Math.abs(lo) || 1);
  const raw = (hi - lo) / want, mag = 10 ** Math.floor(Math.log10(raw));
  // Steps of two and a half are fine as 25 or 0.25, but "2.5, 7.5" beside counted things reads badly.
  const step = [1, 2, 2.5, 5, 10].filter((k) => k !== 2.5 || mag !== 1).map((k) => k * mag).find((s) => s >= raw * 0.999);
  const from = Math.floor(lo / step + 1e-9) * step, out = [];
  for (let v = from; out.length < 40; v += step) {
    out.push(Number(v.toPrecision(12)));
    if (v >= hi - step * 1e-6) break;
  }
  return out;
}

module.exports = { small, widthOf, breakWord, wrap, ellipsis, readNumber, tidy, unitOf, style, ticks };
