'use strict';
// From one amount to another, step by step: what came in, what went out, and where that leads.

const TOTAL = /^(?:total|sum|end|start|opening|closing|left|left over|remaining|balance|result|net|profit|now)\b/i;
const near = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b), 1e-9) * 0.005;

/**
 * Which rows are amounts that stand on the ground and which are steps from one to the next.
 * Written without signs, "Income 3000, Rent 1200, Left 1800" means that the rent goes off.
 * @returns [{ label, v, from, to, whole }] and wrong: an amount that does not come out
 */
function stepsOf(rows) {
  const v = rows.map((r) => r.v[0]), signed = rows.some((r, i) => i && (v[i] < 0 || r.from[0].signed)), last = v.length - 1;
  const off = !signed && last > 1 && near(v[0] - v.slice(1, -1).reduce((a, b) => a + b, 0), v[last]);
  let at = 0, wrong = null;
  const out = rows.map((r, i) => {
    const step = off && i && i < last ? -v[i] : v[i], end = i === last || TOTAL.test(r.label);
    // An amount without a sign among steps with one is where it stands by then; below zero it has one of its own.
    const whole = !i || (end && !r.from[0].signed && (near(step, at) || (signed && step >= 0)));
    if (i && whole && !near(step, at)) wrong ||= { label: r.label, said: step, is: at };
    const from = whole ? 0 : at;
    at = whole ? step : at + step;
    return { label: r.label, v: step, from, to: at, whole };
  });
  return { steps: out, at, wrong };
}

/** The steps of a column of a sheet, where nobody writes a plus. @returns [{ label, v, whole }] */
function pathOf(names, values) {
  const rows = (plus) => names.map((label, i) => ({ label, v: [values[i]], from: [{ signed: plus && i > 0 && values[i] >= 0 && !TOTAL.test(label) }] }));
  const plain = stepsOf(rows(false));
  return plain.steps.at(-1).whole && !plain.wrong ? plain : stepsOf(rows(true));
}

function waterfall(scene, lines, head, problems, { width = 0 } = {}) {
  // Sheet imports also call pathOf to check totals, even if no chart is drawn.
  const { readData, grid, below, bar, scales } = require('./charts');
  const { readNumber, widthOf } = require('./text');
  const { path, text } = require('./page');
  const t = scene.theme, d = readData(lines, problems, { most: 1 }), rows = d.rows.filter((r) => r.v[0] !== null);
  const given = d.about.total && readNumber(d.about.total); // "Total: 1,800" is a line like the others here
  if (given) rows.push({ label: 'Total', v: [given.value], from: [given] });
  if (rows.length < 2) throw new Error('a waterfall needs a start and what is added and taken away, such as "| Income: 3,000", "| Rent: -1,200", "| Left: 1,800"');
  if (rows.length > 14) (rows.length = 14), problems.push('only the first 14 steps fit');
  const { steps, at, wrong } = stepsOf(rows);
  if (wrong) problems.push(`the steps before "${wrong.label}" come to ${d.show(wrong.is)}, not ${d.show(wrong.said)}`);
  else if (!steps.at(-1).whole) steps.push({ label: 'Total', v: at, from: 0, to: at, whole: true });
  // Every step keeps its name, so the longest word says how wide they stand.
  const word = Math.max(...steps.flatMap((s) => s.label.split(/\s+/)).map((q) => widthOf(q, 13.5, 600))) + 12;
  const n = steps.length, w = width || Math.max(560, Math.min(880, n * 96), Math.min(1240, n * word)), pitch = w / n, thick = Math.min(74, pitch * 0.64), H = 290;
  const { Y } = grid(scene, { lo: Math.min(0, ...steps.map((s) => s.to)), hi: Math.max(0, ...steps.flatMap((s) => [s.from, s.to])) || 1, x: 0, w, h: H, show: d.show, quiet: true });
  const xs = steps.map((_, i) => pitch * (i + 0.5));
  steps.forEach((s, i) => {
    const top = Y(Math.max(s.from, s.to)), h = Math.max(2, Math.abs(Y(s.from) - Y(s.to))), up = s.v >= 0, c = s.whole ? t.colour(rows[i]?.color ?? 0) : up ? t.good : t.bad;
    const said = s.whole ? d.show(s.v) : `${up ? '+' : '−'}${d.show(Math.abs(s.v))}`;
    // What leads on to the next: the level that has been reached.
    if (i < n - 1) scene.item(`to:${i}`, { x: xs[i] + thick / 2 + 3, y: Y(s.to), enter: 'draw' }, [path(`M0 0H${Number((pitch - thick - 6).toFixed(1))}`, { stroke: t.soft, sw: 1.5, dash: '1 5' })]);
    scene.item(`b:${s.label}`, { x: xs[i], y: top, enter: 'up', tip: `${s.label}: ${said}` }, [path(bar(-thick / 2, 0, thick, h, up ? 1 : -1, s.whole ? 6 : 5), { fill: c })]);
    scene.item(`v:${i}`, { x: xs[i], y: top - 14 }, [text(said, 0, 0, pitch < 66 ? 12.5 : 14.5, { b: 700, fill: s.whole ? t.ink : c })]);
  });
  const tall = below(scene, steps.map((s) => s.label), xs, H + 12, pitch);
  scales(scene, { x: d.about.x }, { x: 0, w, y: H + 12 + tall + 18 });
  scene.shift(0, 26);
  return { ...d.about, title: head.title, total: undefined, w, h: 26 + H + 12 + tall + (d.about.x ? 28 : 0) };
}

module.exports = { waterfall, stepsOf, pathOf };
