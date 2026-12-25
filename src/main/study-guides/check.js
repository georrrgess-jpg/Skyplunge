'use strict';
// What may stay of a part of a study guide that the model wrote. shaped() makes sure that it can be shown at all; grounded() holds
// it against the notes: what does not stand there is kept, but marked as added, and figures that nobody gave are thrown out.
const { stem, split, EMPTY } = require('../memory/words');
const { wordsOf } = require('../study/grading');
const { compile } = require('../drawing/formula');
const { plain, line, parted } = require('../learn/words');

const flat = (s) => split(parted(s)).join(' ');
const stems = (s) => split(parted(plain(s))).filter((w) => !EMPTY.has(w) && !/^\d/.test(w)).map(stem);
const numbers = (s) => wordsOf(plain(s)).filter((w) => /^\d/.test(w));
/** Those that say something: "two stages" only counts what is there, "2 grams" and "sixty" are figures. */
const figures = (s) => numbers(s).filter((n) => !(Number(n) <= 12) || new RegExp(`(?<!\\d)${n.replace(/\W/g, '\\$&')}(?!\\d)`).test(plain(s)));
/** A formula by its signs alone: "6 CO2 -> x" is what "6CO_2 \\to x" is. */
const signs = (s) => line(s).normalize('NFKD').replace(/->|⟶|⇒/g, '→').replace(/[−–]/g, '-').replace(/[\s_^{}()$\\*·×]/g, '').toLowerCase();

// --- its shape ------------------------------------------------------------------------------------
/** Words in the house style: no pictograms, no dashes in the middle of a sentence, no heading marks. */
const clean = (v, most, lines = false) => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  let s = String(v).replace(/[\p{Extended_Pictographic}\u200d\ufe0f\p{Cc}]/gu, (c) => (c === '\n' || c === '\t' ? c : /[©®™↔→←]/.test(c) ? c : '')).replace(/^#{1,4}\s+/gm, '').replace(/(\S) ?— ?(?=\S)/g, '$1, ');
  s = (lines ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')).trim();
  if (s.length <= most) return s;
  // Too long: up to the end of a sentence where there is one.
  const cut = s.slice(0, most), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '));
  return end > most * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : most)}…`;
};
const quote = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 700) : '');
const list = (v, most) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]).slice(0, most);
const own = (x) => (x?.own === true ? { own: true } : {});
/** Paragraphs, as a list of { t, from }, of texts, or as one text. */
const paragraphs = (v, most = 6) => list(typeof v === 'string' ? v.split(/\n\s*\n/) : v, most).map((p) => (typeof p === 'string' ? { t: p } : p)).map((p) => ({ t: clean(p?.t ?? p?.text, 1100, true), from: quote(p?.from), ...own(p) })).filter((p) => p.t.length > 1);

const even = (s) => { let n = 0; for (const c of s) if ((n += { '{': 1, '(': 1, '[': 1, '}': -1, ')': -1, ']': -1 }[c] || 0) < 0) return false; return n === 0; };
function formula(v) {
  const f = clean(v?.f ?? (typeof v === 'string' ? v : ''), 200).replace(/^\$+|\$+$/g, '').trim();
  if (f.length < 3 || !/[=<>≈∝→≤≥]|->|\\(?:to|approx|leq?|geq?|rightarrow|propto)/.test(f) || !even(f)) return null;
  // A letter that is explained has to be in it.
  const has = line(f).replace(/\s/g, ''), where = list(v.where, 10).map((w) => (Array.isArray(w) ? w : [w?.s ?? w?.sign, w?.m ?? w?.meaning])).map(([s, m]) => [clean(s, 40).replace(/^\$+|\$+$/g, ''), clean(m, 160)]);
  return { f, where: where.filter(([s, m]) => s && m && has.includes(line(s).replace(/\s/g, ''))), ...own(v) };
}

/** "My Very Educated Mother…" for a row of words holds only when the letters are the right ones. */
function initials(text, words) {
  const first = (w) => split(w)[0]?.[0] || '', want = words.map(first).join('');
  if (want.length !== words.length) return false;
  // One word for all of them: ROYGBIV, "ROY G. BIV", H-O-M-E-S
  const letters = (s) => split(s).join('');
  if (String(text).split(/[\s:,"“”()]+/).some((w, i, all) => letters(w) === want || letters(all.slice(i, i + 4).join('')) === want)) return true;
  const said = split(text).map((w) => w[0]).join('');
  return want.length > 1 && said.includes(want);
}
function hook(v) {
  const t = clean(typeof v === 'string' ? v : v?.t, 260), words = list(v?.for, 14).map((w) => clean(w, 60)).filter(Boolean);
  if (t.length < 4) return null;
  // "for" may be only what it helps with. It is a row when there are several.
  if (words.length > 1 && !initials(t, words)) return null;
  return { t, for: words, ...own(v) };
}

const SUM = /(?<![\p{L}\d_^.,)²³/])(\(?-?\d[\d.,]*%?\)?(?:\s*[-+*/×·÷−:]\s*\(?-?\d[\d.,]*%?\)?)+)\s*(=|≈)\s*(-?\d[\d.,]*\d|-?\d)(?![\d%]|\s*[*/×·÷^²³])/gu;
const num = (s) => Number(s.replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
/** Sums with plain numbers are worked out here. @returns false when one of them is wrong */
function sumsRight(text) {
  for (const [, left, sign, right] of plain(text).matchAll(SUM)) {
    if (/\d{4}\s*[-−/]\s*\d{1,4}/.test(left) && !/[+*×·÷]/.test(left)) continue; // 1914-1918 is a time and no sum
    try {
      const is = compile(left.replace(/,(?=\d{3}\b)/g, '').replace(/,/g, '.').replace(/[×·]/g, '*').replace(/[÷:]/g, '/').replace(/−/g, '-'), []).run({}), said = num(right.replace('−', '-'));
      if (is === null || !Number.isFinite(said)) continue;
      const places = (/[.](\d+)$/.exec(right)?.[1].length ?? 0), slack = Math.max(0.51 * 10 ** -places, Math.abs(is) * (sign === '≈' ? 0.05 : 0.006));
      if (Math.abs(is - said) > slack) return false;
    } catch { /* it was no sum after all */ }
  }
  return true;
}
const LEANS = /\b(?:the|these|this|my|your) (?:notes?|text|passage|guide|part|section|figure|drawing)\b(?! of)/i;
/** Questions that make sense, whose answer does not stand in them and whose sums are right. */
function questions(v, most = 4) {
  const out = [];
  for (const x of list(v, most * 2)) {
    const q = clean(x?.q, 260), a = clean(x?.a, 420, true);
    if (q.length < 6 || !a || LEANS.test(q) || !sumsRight(a) || out.some((o) => flat(o.q) === flat(q))) continue;
    if (split(a).length < 5 && ` ${flat(q)} `.includes(` ${flat(a)} `)) continue;
    out.push({ q, a, from: quote(x.from), ...own(x) });
  }
  return out.slice(0, most);
}

/** What is asked for as a drawing. Whether it can be drawn is for the caller to say. */
function drawing(v) {
  const kind = clean(v?.kind, 20).toLowerCase(), lines = list(typeof v?.lines === 'string' ? v.lines.split('\n') : v?.lines, 24).map((l) => clean(l, 200)).filter(Boolean);
  return kind && lines.length > 1 ? { kind, title: clean(v.title, 110), lines, ...own(v) } : null;
}

const bare = (s, re) => { const t = s.replace(re, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
const THINK = /^(?:many |some |most )?(?:people|students)? ?(?:often |commonly |usually )?(?:think|believe|say|assume)(?: that)?[:,]?\s+/i;

const brief = (s) => clean(s, 150).replace(/^\d{1,2}[.)]\s+(?=\S)/, ''); // it gets a dot in front, and needs no number as well

/** A part as it can be shown, whoever wrote it, or null. */
function shaped(p, { draws = () => true } = {}) {
  const title = clean(p?.title, 90).replace(/^(?:part )?\d{1,2}[.:)]\s*/i, '').replace(/[.:]$/, ''), say = paragraphs(p?.say ?? p?.text);
  if (!title || !say.length) return null;
  const fig = drawing(p.figure), example = p.example && (typeof p.example === 'string' ? { t: p.example } : p.example), et = clean(example?.t, 900, true);
  const terms = [];
  for (const x of list(p.terms, 12)) {
    const w = clean(x?.w ?? x?.word, 60).replace(/[:.]$/, ''), m = clean(x?.m ?? x?.meaning, 260);
    if (w && m.length > 2 && flat(w) !== flat(m) && !terms.some((o) => flat(o.w) === flat(w))) terms.push({ w, m, from: quote(x.from), ...own(x) });
  }
  return {
    title, say, points: list(p.points, 6).map((x) => clean(x, 180)).filter((x) => x.length > 5),
    figure: fig && draws(fig) ? fig : null,
    formulas: list(p.formulas ?? p.formula, 3).map(formula).filter(Boolean),
    example: et.length > 15 && sumsRight(et) ? { title: clean(example.title, 90), t: et, from: quote(example.from), ...own(example) } : null,
    terms: terms.slice(0, 8),
    mistakes: list(p.mistakes, 3).map((x) => ({ think: bare(clean(x?.think, 220), THINK), but: bare(clean(x?.but, 320), /^(?:but|in fact|actually)[:,]?\s+/i), ...own(x) })).filter((x) => x.think && x.but),
    hook: hook(p.hook),
    check: questions(p.check),
    short: list(p.short, 6).map((x) => (typeof x === 'string' ? { t: brief(x) } : { t: brief(x?.t), ...own(x) })).filter((x) => x.t),
  };
}

// --- whether it stands in the notes -----------------------------------------------------------------
/** The notes, made ready to be looked into many times. */
class Notes {
  constructor(text) {
    this.text = String(text || '');
    this.flat = ` ${flat(this.text)} `;
    this.stems = new Set(stems(this.text));
    this.numbers = new Set(numbers(this.text));
  }

  /** The words around a passage, or '' when it is not in there. */
  around(from, room = 260) {
    const f = flat(from);
    if (f.length < 8) return '';
    const i = this.flat.indexOf(f);
    return i < 0 ? '' : this.flat.slice(Math.max(0, i - room), i + f.length + room);
  }
  /** How many of the words that say something are in the notes, 0 to 1. */
  share(text) {
    const all = stems(text);
    return all.length ? all.filter((w) => this.stems.has(w)).length / all.length : 1;
  }
  /** Whether what is said rests on the passage it names: the passage is there, its numbers stand by it, and most of its words are from here. */
  holds(text, from, least = 0.5) {
    const near = this.around(from);
    if (!near) return false;
    const there = new Set(numbers(near)), words = new Set(stems(near)), said = stems(text);
    if (figures(text).some((n) => !there.has(n))) return false;
    return this.share(text) >= least && (!said.length || said.some((w) => words.has(w)));
  }
  /** The same for a short line that names no passage. */
  has(text, least = 0.6) {
    return figures(text).every((n) => this.numbers.has(n)) && this.share(text) >= least;
  }
}

/** Marks what is not in the notes with `own`, and takes out drawings with numbers from nowhere. @param notes a Notes */
function grounded(p, notes) {
  const from = (x, text, least) => {
    const { own: _, ...rest } = x;
    return notes.holds(text, x.from, least) || (!x.from && notes.has(text, 0.75)) ? rest : { ...rest, from: '', own: true };
  };
  const loose = (x, text, least) => { const { own: _, ...rest } = x; return notes.has(text, least) ? rest : { ...rest, own: true }; };
  const words = p.figure && `${p.figure.title} ${p.figure.lines.join(' ')}`, asked = p.figure && numbers(p.figure.lines.join(' '));
  return {
    ...p,
    say: p.say.map((x) => from(x, x.t)),
    figure: p.figure && (asked.every((n) => notes.numbers.has(n)) ? loose(p.figure, words, 0.5) : null),
    formulas: p.formulas.map((x) => (signs(notes.text).includes(signs(x.f)) ? { f: x.f, where: x.where } : { ...x, own: true })),
    example: p.example && from(p.example, p.example.t, 0.6),
    terms: p.terms.map((x) => from(x, x.m, 0.5)),
    mistakes: p.mistakes.map((x) => loose(x, x.but, 0.6)),
    check: p.check.map((x) => from(x, x.a, 0.5)),
    short: p.short.map((x) => loose(x, x.t, 0.6)),
  };
}
/** How much of a part came from elsewhere, for one word about it at its head. */
const added = (p) => p.say.length > 0 && p.say.every((x) => x.own);

module.exports = { shaped, grounded, Notes, clean, paragraphs, drawing, formula, hook, initials, questions, sumsRight, added, flat, list, quote };
