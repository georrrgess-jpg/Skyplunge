'use strict';
// What may stand on a worksheet. The model writes questions with their keys; here each is looked over before anybody sees
// it: is it whole, does its key fit, do the sums come out, does the question give itself away, is it there already. What can
// be put right is put right, and the rest is left out. A key that is known to be wrong is never shown.
const { figure } = require('../learn/look');
const { stem, split } = require('../memory/words');
const { plain, parted } = require('../learn/words');
const { value, slip, holds, worked, sameAnswer, near, numberIn } = require('./sums');

const TYPES = { choice: 'Multiple choice', many: 'Several answers', true: 'True or false', short: 'Short answer', gaps: 'Fill the gaps', match: 'Match', order: 'Put in order', number: 'Number', solve: 'With working', table: 'Table', label: 'Label the drawing', write: 'Writing' };
const ALSO = { mc: 'choice', 'multiple choice': 'choice', multiple: 'many', 'true/false': 'true', truefalse: 'true', boolean: 'true', gap: 'gaps', fill: 'gaps', cloze: 'gaps', matching: 'match', ordering: 'order', numeric: 'number', calculation: 'solve', problem: 'solve', essay: 'write', long: 'write', writing: 'write', labels: 'label', diagram: 'label', open: 'write' };
const LEANS = /\b(?:the|this) (?:figure|diagram|drawing|graph|chart|image|picture|table) (?:above|below|shows?|on)\b|\bshown (?:above|below)\b|\b(?:figure|diagram|image|picture) \d\b/i;
const ON_TEXT = /\b(?:the|this) (?:text|passage|extract|excerpt|reading) (?:above|below|says?|describes?)\b|\baccording to the (?:text|passage|extract)\b/i;
const FIXED = /\b(?:all|none|both|neither|either) of (?:the above|these|them|the others)\b|\b[A-F] (?:and|or) [A-F]\b/i;
const LETTERED = /\b(?:option|answer|choice) \(?[A-F]\b\)?/i;

const text = (v, most = 600) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, most);
const list = (v) => (Array.isArray(v) ? v : []);
const flat = (s) => split(parted(plain(s))).join(' ');
const words = (s) => split(parted(plain(s))).map(stem);
const within = (v, lo, hi, or) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Number(v))) : or);
/** The same words, whatever stands around them; in "7" and "-7", or "x^2" and "2x", every sign counts. */
const alike = (x) => (/[\d$=+\-−]/.test(x) ? String(x).replace(/[\s$]+/g, '').toLowerCase() : flat(x) || String(x).trim());
const unique = (all) => new Set(all.map(alike)).size === all.length;
/** Whether these words stand in there, as whole words. */
const stands = (part, all) => !!flat(part) && ` ${flat(all)} `.includes(` ${flat(part)} `);

const HOLE = /\[\[([^[\]]{1,120})\]\]/g;
/** "The [[heart|the heart]] pumps" to the words with a hole and what belongs there. */
function holes(s, hole = '___') {
  const found = [];
  const out = String(s ?? '').replace(HOLE, (_, inside) => {
    const [a, ...also] = inside.split('|').map((x) => x.trim()).filter(Boolean);
    if (!a) return '';
    found.push({ a, also });
    return typeof hole === 'function' ? hole(found.length) : hole;
  });
  return { out, found };
}

/** An order that is not the right one. The same question always gets the same. */
function mixed(n, seed) {
  let x = [...String(seed)].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
  const all = Array.from({ length: n }, (_, i) => i), next = () => (x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return n > 1 && all.every((v, i) => v === i) ? [...all.slice(1), all[0]] : all;
}

const no = (why) => ({ q: null, why });

const MAKE = {
  choice(c, q) {
    let choices = list(c.choices).map((x) => text(x, 300).replace(/^\(?[A-Ha-h][).:]\s+/, '')).slice(0, 8);
    let right = list(Array.isArray(c.right) ? c.right : [c.right]).map((r) => (typeof r === 'string' && /^[A-H]$/i.test(r.trim()) ? r.trim().toUpperCase().charCodeAt(0) - 65 : typeof r === 'string' && !/^\d+$/.test(r) ? choices.findIndex((x) => alike(x) === alike(r)) : Number(r)));
    if (c.answer && !right.some((r) => choices[r])) right = [choices.findIndex((x) => alike(x) === alike(c.answer))];
    right = [...new Set(right)].filter((r) => Number.isInteger(r) && choices[r]);
    if (choices.length < 2 || choices.some((x) => !x) || !unique(choices)) return 'its answers are not whole';
    if (!right.length || (right.length === choices.length && right.length < 3)) return 'it does not say which answer is right';
    const is = c.formula ? worked(c.formula, c.values) : null;
    if (is !== null) {
      const fits = choices.flatMap((x, i) => { const n = numberIn(x); return n && (near(n.n, is) || near(n.n, is * 100) && /%/.test(n.unit)) ? [i] : []; });
      if (fits.length !== 1) return 'its sum gives none of the answers';
      right = fits;
      q.checked = 'sum';
    }
    if (right.length === choices.length && right.length < 2) return 'every answer is right';
    const told = [q.mistake, ...q.steps.flatMap((s) => [s.do, s.why]), ...q.hints].join(' ');
    if (!choices.some((x) => FIXED.test(x)) && !LETTERED.test(told) && !c.keep) {
      const at = mixed(choices.length, q.q);
      choices = at.map((i) => choices[i]);
      right = right.map((r) => at.indexOf(r));
    }
    const many = c.type === 'many' || right.length > 1;
    Object.assign(q, { type: many ? 'many' : 'choice', choices, right: right.sort((a, b) => a - b) });
    if (many && !/\b(?:all|several|two|three|every|which ones?|each)\b/i.test(q.q)) q.note = 'More than one can be right.';
    return '';
  },
  true(c, q) {
    const t = typeof c.truth === 'boolean' ? c.truth : /^(?:true|yes)$/i.test(c.truth ?? c.answer) ? true : /^(?:false|no)$/i.test(c.truth ?? c.answer) ? false : null;
    if (t === null) return 'it does not say whether it is true';
    q.q = q.q.replace(/^(?:true or false|t\/f)\s*[:?]\s*/i, '');
    return Object.assign(q, { truth: t, because: text(c.because, 500), points: Math.max(2, q.points) }).because ? '' : 'the reason is missing';
  },
  short(c, q) {
    const a = text(c.answer, 200), also = list(c.also).map((x) => text(x, 200)).filter((x) => x && flat(x) !== flat(a)).slice(0, 6);
    if (!a) return 'it has no answer';
    if (split(a).length > 14) return MAKE.write({ ...c, rubric: c.rubric || [{ what: 'Says what matters', points: q.points }] }, q);
    if (split(a).length < 5 && stands(a, q.q) && !/\bor\b|,/.test(q.q)) return 'the answer stands in the question';
    const bad = c.test && holdsWith(c, a);
    if (bad === false) return 'its answer does not fit the question';
    if (bad) q.checked = 'sum';
    return Object.assign(q, { a, also }) && '';
  },
  gaps(c, q) {
    let { out, found } = holes(c.q);
    if (!found.length) {
      const own = list(c.gaps).map((g) => (typeof g === 'string' ? { a: text(g, 120), also: [] } : { a: text(g?.a, 120), also: list(g?.also).map((x) => text(x, 120)) }));
      out = text(c.q, 1500);
      if ((out.match(/_{3,}/g) || []).length !== own.length) return 'its gaps and answers do not fit together';
      found = own;
    }
    if (!found.length || found.length > 12 || found.some((g) => !g.a)) return 'it has no gaps';
    const rest = out.replace(/_{3,}/g, ' ');
    if (found.some((g) => g.a.length > 3 && !value(g.a) && stands(g.a, rest))) return 'the answer stands in the question';
    if (split(parted(rest)).length < 3) return 'nothing is left around the gaps';
    const extra = list(c.extra).map((x) => text(x, 60)).filter((x) => x && !found.some((g) => [g.a, ...g.also].some((a) => flat(a) === flat(x)))).slice(0, 4), all = [...new Set([...found.map((g) => g.a), ...extra])];
    return Object.assign(q, { q: text(out, 1500), gaps: found, bank: extra.length ? mixed(all.length, q.q).map((i) => all[i]) : [] }) && '';
  },
  match(c, q) {
    const pairs = list(c.pairs).map((p) => (Array.isArray(p) ? p : [p?.left, p?.right]).slice(0, 2).map((x) => text(x, 160))).filter((p) => p[0] && p[1]).slice(0, 8);
    if (pairs.length < 3 || !unique(pairs.map((p) => p[0])) || !unique(pairs.map((p) => p[1]))) return 'its pairs are not clear';
    return Object.assign(q, { left: pairs.map((p) => p[0]), pairs: pairs.map((p) => p[1]), mix: mixed(pairs.length, q.q) }) && '';
  },
  order(c, q) {
    const items = list(c.items).map((x) => text(x, 200).replace(/^(?:\d+[.)]|step \d+:?)\s+/i, '')).filter(Boolean).slice(0, 8);
    if (items.length < 3 || !unique(items)) return 'its parts are not clear';
    return Object.assign(q, { items, mix: mixed(items.length, q.q) }) && '';
  },
  number(c, q) {
    const said = typeof c.value === 'number' ? { n: c.value, unit: '' } : numberIn(c.value ?? c.answer);
    if (!said || !Number.isFinite(said.n)) return 'its answer is no number';
    let n = said.n;
    const unit = text(c.unit ?? said.unit, 24).replace(/^\$|\$$/g, (m, i, all) => (all.length > 1 ? '' : m));
    const last = q.steps.map((s) => s.do).join(' ');
    if (c.formula) {
      const is = worked(c.formula, c.values);
      if (is !== null && !near(is, n, 0.012)) {
        if (near(is, n * 100, 0.012) || near(is * 100, n, 0.012)) { /* a share and a percentage */ } else if (ends(last, is)) n = Number(is.toPrecision(6)); // the working is right, only the key was not
        else return 'its sum gives something else';
      }
      if (is !== null) q.checked = 'sum';
    }
    if (!q.checked && steps(last) && !ends(last, n) && !ends(last, n * 100)) return 'its working ends in something else';
    if (c.test) {
      const ok = holdsWith(c, n);
      if (ok === false) return 'its answer does not fit the question';
      if (ok) q.checked = 'sum';
    }
    const free = split(q.q).some((w) => w === String(n)) && new RegExp(`(?:=|is|equals)\\s*${String(n).replace('.', '\\.')}(?![\\d.])`).test(plain(q.q)) && !/\b(?:show|prove|check)\b/i.test(q.q);
    if (free) return 'the answer stands in the question';
    return Object.assign(q, { value: n, unit, tolerance: within(c.tolerance, 0, 0.2, null) }) && '';
  },
  solve(c, q) {
    if (!q.steps.length) return 'the working is missing';
    if (c.value !== undefined && c.value !== null) {
      const bad = MAKE.number(c, q);
      if (bad) return bad;
      return Object.assign(q, { type: 'solve', a: text(c.answer, 200) || `${q.value}${q.unit ? ` ${q.unit}` : ''}` }) && '';
    }
    const a = text(c.answer, 200);
    if (!a) return 'it has no answer';
    if (c.test) {
      const ok = holdsWith(c, a);
      if (ok === false) return 'its answer does not fit the question';
      if (ok) q.checked = 'sum';
    }
    if (c.formula) {
      const is = worked(c.formula, c.values), n = value(a.replace(/^.*=\s*/, ''));
      if (is !== null && n !== null && !near(is, n, 0.012)) return 'its sum gives something else';
      if (is !== null && n !== null) q.checked = 'sum';
    }
    return Object.assign(q, { a, also: list(c.also).map((x) => text(x, 200)).filter(Boolean).slice(0, 4) }) && '';
  },
  table(c, q) {
    const wide = Math.max(0, ...list(c.rows).map((r) => list(r).length)), head = list(c.head).map((x) => text(x, 80)), blanks = [];
    if (!list(c.rows).length || c.rows.length > 10 || wide < 2 || wide > 6 || (head.length && head.length !== wide)) return 'its table is not whole';
    const rows = c.rows.map((r) => Array.from({ length: wide }, (_, n) => {
      const { out, found } = holes(text(list(r)[n], 160), () => '');
      if (!found.length) return out;
      blanks.push(found[0]);
      return null;
    }));
    if (!blanks.length || blanks.length > 16) return 'nothing in its table is left to do';
    const sum = blanks.some((b) => slip(`$${b.a}$`));
    if (sum) return 'a sum in it is wrong';
    return Object.assign(q, { head, rows, gaps: blanks }) && '';
  },
  label(c, q) {
    const f = c.figure || {}, all = [], lines = (Array.isArray(f.lines) ? f.lines : String(f.lines || '').split('\n')).slice(0, 24).map((l) => {
      // The same part named twice in one drawing is still one gap.
      let n = 0;
      const own = holes(text(l, 200)).found.map((g) => { const at = all.findIndex((x) => flat(x.a) === flat(g.a)); return at < 0 ? all.push(g) : (all[at].also.push(...g.also), at + 1); });
      return holes(text(l, 200), () => `${own[n++]} ?`).out;
    });
    if (!all.length || all.length > 8) return 'nothing in its drawing is left to do';
    if (all.some((g) => stands(g.a, lines.join(' ')))) return 'the answer stands in the drawing';
    const spec = { kind: text(f.kind, 20), title: text(f.title, 100), lines };
    if (!figure(spec)) return 'its drawing cannot be drawn';
    const bank = list(c.extra).length ? [...new Set([...all.map((g) => g.a), ...c.extra.map((x) => text(x, 60)).filter(Boolean).slice(0, 3)])] : [];
    return Object.assign(q, { figure: spec, gaps: all, bank: bank.length ? mixed(bank.length, q.q).map((i) => bank[i]) : [] }) && '';
  },
  write(c, q) {
    const rubric = list(c.rubric).map((r) => (typeof r === 'string' ? { what: text(r, 200), points: 1 } : { what: text(r?.what, 200), points: within(r?.points, 0.5, 10, 1) })).filter((r) => r.what).slice(0, 8);
    if (!rubric.length) return 'it does not say what counts';
    const a = text(c.answer, 2500);
    if (!a) return 'an example of a good answer is missing';
    return Object.assign(q, { type: 'write', a, rubric, points: rubric.reduce((n, r) => n + r.points, 0) }) && '';
  },
};
const steps = (words) => /=/.test(words) && /\d/.test(words.split('=').at(-1));
/** Whether a sum that is worked out in the steps ends in this number. */
const ends = (steps, n) => [...plain(steps).matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].some((m) => near(Number(m[0].replace(/,/g, '')), n, 0.006));
/** Puts the answer into the equation of the question. @returns true, false or null */
function holdsWith(c, answer) {
  const { test } = c, mine = { ...(c.values || {}) }, name = Object.keys(mine).length ? '' : /[a-z]/i.exec(String(test).replace(/sqrt|sin|cos|tan|log|ln|exp|pi/gi, ''))?.[0];
  const all = String(answer).split(/,|;|\bor\b|\band\b/).map((p) => ({ n: value(p.replace(/^.*?=\s*/, '')), of: /^\s*\$?([a-z])\s*=/i.exec(p)?.[1] }));
  if (all.some((x) => x.n === null)) return Object.keys(mine).length ? holds(test, mine) : null;
  const letters = [...new Set(all.map((x) => x.of).filter(Boolean))];
  if (letters.length > 1) return holds(test, { ...mine, ...Object.fromEntries(all.map((x) => [x.of, x.n])) });
  const by = letters[0] || name || 'x';
  const each = all.map((x) => holds(test, { ...mine, [by]: x.n }));
  return each.includes(false) ? false : each.includes(null) ? null : true;
}

/**
 * One question as it may stand on the sheet.
 * @param c what the model wrote  @param o { had: questions that are there, texts: how many there are to read, notes: what it must rest on, theirs: a question of somebody's own sheet }
 * @returns { q, why }: q null when it is left out, and why
 */
function sound(c, { had = [], texts = 0, notes = '', theirs = false } = {}) {
  if (!c || typeof c !== 'object') return no('it is no question');
  const kind = String(c.type || '').toLowerCase().trim(), type = Object.hasOwn(MAKE, kind) ? kind : kind === 'many' ? 'many' : ALSO[kind] || '';
  if (!type) return no('it is of no known kind');
  const asked = text(type === 'gaps' ? holes(c.q).out : c.q, 1500);
  if (split(parted(asked)).length < 2 && !/\d/.test(asked)) return no('there is no question');
  const steps = list(c.steps).map((s) => (typeof s === 'string' ? { do: text(s, 600), why: '' } : { do: text(s?.do, 600), why: text(s?.why, 400) })).filter((s) => s.do).slice(0, 10);
  const q = {
    type: type === 'many' ? 'many' : type, q: asked, topic: text(c.topic, 60) || 'General', points: Math.round(within(c.points, 0.5, 20, { solve: 3, many: 2, true: 2 }[type] || holes(c.q).found.length || 1) * 2) / 2, level: Math.round(within(c.level, 1, 3, 2)),
    hints: [], steps, mistake: text(c.mistake, 400), figure: null, text: Number.isInteger(c.text) && c.text > 0 && c.text <= texts ? c.text : 0, from: '', beyond: false, checked: '',
  };
  const bad = MAKE[type === 'many' ? 'choice' : type]({ ...c, type }, q);
  if (bad) return no(bad);
  if (type !== 'label' && c.figure?.lines) {
    const spec = { kind: text(c.figure.kind, 20), title: text(c.figure.title, 100), lines: (Array.isArray(c.figure.lines) ? c.figure.lines : String(c.figure.lines).split('\n')).slice(0, 24).map((l) => text(holes(l, () => '?').out, 200)) };
    const key = q.type === 'short' ? q.a : '';
    if (figure(spec) && !(key && split(key).length < 5 && stands(key, spec.lines.join(' ')) && split(spec.lines.join(' ')).length < 12)) q.figure = spec;
  }
  if (!theirs && !q.figure && LEANS.test(q.q)) return no('it speaks of a drawing that is not there');
  if (!theirs && !q.text && texts === 0 && ON_TEXT.test(q.q)) return no('it speaks of a text that is not there');
  // A sum that is wrong in the working makes all of it doubtful, unless the key has been worked out here.
  const wrong = [...steps.flatMap((s) => [s.do, s.why]), q.a, q.because].map((s) => slip(s)).find(Boolean);
  if (wrong && q.checked !== 'sum') return no('a sum in its working is wrong');
  if (wrong) q.steps = [];
  if (q.type === 'solve' && !q.steps.length) return no('a sum in its working is wrong');
  const key = keyOf(q);
  q.hints = list(c.hints).map((x) => text(x, 300)).filter((x) => x && !(key.length < 60 && key && split(key).length < 6 && stands(key, x) && !/^\d$/.test(key))).slice(0, 3);
  if (notes) {
    const from = text(c.from, 500);
    if (flat(from).length > 8 && notes.includes(flat(from))) q.from = from;
    else if (q.checked || ['write', 'solve', 'number'].includes(q.type)) q.beyond = true;
    else return no('it does not rest on the notes');
  }
  if (had.some((o) => twins(o, q))) return no('it is there already');
  return { q, why: '' };
}

/** The answer in one line, as it stands in the key. */
function keyOf(q) {
  switch (q.type) {
    case 'choice': case 'many': return q.right.map((r) => q.choices[r]).join('; ');
    case 'true': return q.truth ? 'True' : 'False';
    case 'gaps': case 'table': case 'label': return q.gaps.map((g) => g.a).join('; ');
    case 'match': return q.left.map((l, i) => `${l}: ${q.pairs[i]}`).join('; ');
    case 'order': return q.items.join(', then ');
    case 'number': return `${q.value.toLocaleString('en-US', { maximumFractionDigits: 6 })}${q.unit ? `${/^[%°$€£]/.test(q.unit) ? '' : ' '}${q.unit}` : ''}`;
    default: return q.a || '';
  }
}
/** Two questions that ask for the same. */
function twins(a, b) {
  if (alike(a.q) === alike(b.q) && alike(keyOf(a)) === alike(keyOf(b))) return true;
  if (['solve', 'number'].includes(a.type) || ['solve', 'number'].includes(b.type)) return false; // the same words with other numbers are practice
  const x = new Set(words(a.q)), y = new Set(words(b.q)), both = [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size));
  return both > 0.92 && x.size > 3 && Math.abs(x.size - y.size) < 4 ? true : flat(keyOf(a)) === flat(keyOf(b)) && both >= 0.6 && a.type !== 'true' && b.type !== 'true';
}

module.exports = { sound, keyOf, twins, holes, mixed, flat, text, stands, sameAnswer, TYPES };
