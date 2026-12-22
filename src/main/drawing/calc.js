'use strict';
// "What if": values that can be dragged, and results that follow at once.
//
//   | Loan: $200,000, 50,000 - 500,000
//   | Rate: 4.5%, 1 - 10
//   | Years: 25, 5 - 40
//   | = Monthly: Loan * Rate / 12 / (1 - (1 + Rate / 12) ^ (-12 * Years))
//   | line Still to pay over Years: ...        how a result runs while one value goes from end to end
//   | parts: Loan, Interest                    what a whole is made of
const { body, item, pair, list, keyOf } = require('./parse');
const { compile, nameOf } = require('./formula');
const { readNumber, style, tidy, ticks } = require('./text');
const { handle } = require('./cards');
const { lift, rect, path, circle, text, words, wrap, widthOf, legend } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const LEFT = 380, GAP = 34, RIGHT = 440, SIGN = /^\s*([$€£¥%])\s*(?=\S)/;
const nice = (raw) => { const m = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map((q) => q * m).find((s) => s >= raw * 0.999); };

/** The two ends of a range such as "1 - 10", "50,000 to 500,000" or "1..10". */
const rangeOf = (s) => {
  const m = /^\s*(-?\S.*?)\s*(?:\s[-–—]\s|–|—|\.{2,}|\bto\b|(?<=[\d%])-(?=[$€£¥]?\d))\s*(\S.*)$/i.exec(s), a = m && readNumber(m[1]), b = m && readNumber(m[2]);
  return a && b && b.value > a.value ? [a.value, b.value] : null;
};

/** What stands there, before anything is drawn. */
function readCalc(lines, problems = []) {
  const { about, rows } = body(lines, { meta: ['parts', 'split'] }), inputs = [], results = [], charts = [];
  for (const { text: raw } of rows) {
    const chart = /^(?:line|chart|curve|graph)\s+(.+?)\s+(?:over|by|against)\s+([^:]+?)\s*(?::\s*(.+))?$/i.exec(raw);
    if (chart) {
      charts.push({ label: item(chart[1]).label, over: nameOf(chart[2]), formula: chart[3] || chart[1], raw });
      continue;
    }
    const isResult = /^=/.test(raw), plain = raw.replace(/^=\s*/, ''), m = /^([^:=]+?)\s*(?::|=)\s*([^]+)$/.exec(plain);
    if (!m) {
      problems.push(`"${raw.slice(0, 50)}" is neither a value such as "Years: 25, 5 - 40" nor a result such as "= Total: Price * Count"`);
      continue;
    }
    const it = item(m[1]), key = nameOf(it.label), cells = list(m[2]), range = cells[1] && rangeOf(cells[1]);
    if (!isResult && readNumber(cells[0]) && (cells.length > 1 || !/[*/^()]/.test(m[2]))) {
      const v = readNumber(cells[0]), value = v.value, step = cells.slice(1).map((c) => /^step\s+(.+)$/i.exec(c)).find(Boolean);
      const [min, max] = range || (value > 0 ? [0, nice(value * 2)] : value < 0 ? [-nice(-value * 2), 0] : [0, 100]);
      const whole = Number.isInteger(value) && Number.isInteger(min) && Number.isInteger(max) && !v.after.startsWith('%');
      const auto = nice((max - min) / 200);
      inputs.push({ ...it, key, from: { ...v, digits: v.digits }, min: Math.min(min, value), max: Math.max(max, value), value, step: step && readNumber(step[1])?.value > 0 ? readNumber(step[1]).value : whole ? Math.max(1, auto) : auto });
    } else {
      const sign = SIGN.exec(m[2]), unit = /\s\[([^\]]{1,12})\]\s*$/.exec(m[2]);
      results.push({ ...it, key, unit: sign?.[1] || '', after: unit?.[1] || '', formula: m[2].replace(SIGN, '').replace(/\s\[[^\]]{1,12}\]\s*$/, ''), raw });
    }
  }
  if (inputs.length > 6) (inputs.length = 6), problems.push('only six values can be dragged');
  if (results.length > 6) (results.length = 6), problems.push('only six results fit');
  return { about, inputs, results, charts };
}

/** Which money a formula is about: that of the values it is made of. */
function moneyOf(tree, units) {
  const go = (q) => {
    if (q.v !== undefined) return units[q.v] || '';
    if (q.n !== undefined || q.op === '^') return '';
    if (q.f) return q.f === 'if' ? go(q.args[1]) || go(q.args[2] || { n: 0 }) : go(q.args[0]);
    const a = go(q.a), b = q.b ? go(q.b) : '';
    if (q.op === '*') return a && b ? '' : a || b;
    if (q.op === '/') return b ? '' : a;
    return a || b;
  };
  return go(tree);
}

function calc(scene, lines, headline, problems, { values = {}, still = false } = {}) {
  const t = scene.theme, { about, inputs, results, charts } = readCalc(lines, problems);
  if (!inputs.length || !(results.length || charts.length)) throw new Error('this needs values such as "| Years: 25, 5 - 40" and results such as "| = Total: Price * Years"');
  const env = {}, names = [], shares = [], units = {};
  for (const v of inputs) {
    const now = Number(values[v.key]);
    if (values[v.key] !== undefined && Number.isFinite(now)) v.value = Math.max(v.min, Math.min(v.max, now));
    const share = v.from.after.startsWith('%');
    env[v.key] = share ? v.value / 100 : v.value;
    names.push(v.label);
    if (share) shares.push(v.label);
    if (/^[$€£¥]$/.test(v.from.before)) units[v.key] = v.from.before;
    const most = v.step < 1 ? Math.min(3, Math.ceil(-Math.log10(v.step))) : 0;
    /** As many digits as it needs: 4.5%, 4.55%, 10%. */
    v.show = (x) => {
      const y = Number(x.toFixed(Math.max(most, v.from.digits)));
      return style([{ ...v.from, value: y, digits: (String(y).split('.')[1] || '').length, scaled: false }])(y);
    };
  }
  /** Small money keeps its cents, large money does not need them. */
  const told = (v, unit, after = '') => {
    if (v === null) return '–';
    if (unit === '%') return `${tidy(v * 100)}%`;
    const n = Math.abs(v) >= 1e6 ? tidy(v, { digits: 4 }) : unit ? (Math.abs(v) < 100 && v % 1 ? `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}` : `${v < 0 ? '−' : ''}${Math.round(Math.abs(v)).toLocaleString('en-US')}`) : tidy(v, { digits: 4 });
    return unit ? `${n.startsWith('−') ? '−' : ''}${unit}${n.replace('−', '')}` : `${n}${after ? `\u00a0${after}` : ''}`;
  };
  for (const r of results) {
    try {
      r.f = compile(r.formula, names, shares);
      r.unit ||= moneyOf(r.f.tree, units);
      if (r.unit && r.unit !== '%') units[r.key] = r.unit;
      r.v = r.f.run(env);
    } catch (e) {
      problems.push(`"${r.label}": ${e.message}`);
      r.v = null;
    }
    env[r.key] = r.v ?? NaN;
    names.push(r.label);
  }
  // ---------------------------------------------------------- what is dragged ---
  let y = 0;
  inputs.forEach((v, i) => {
    const hue = v.color ?? i, m = wrap(v.label, { max: LEFT - 150, size: 15.5, weight: 800, lines: 2 }), said = v.show(v.value), top = Math.max(m.h, 24);
    scene.item(`i:${v.key}`, { x: 0, y }, [...words(m, 0, top / 2, { a: 'start', fill: t.ink }), text(said, LEFT, top / 2, 18, { a: 'end', b: 850, fill: t.word(hue) })]);
    y += top + 20;
    handle(scene, { name: v.key, value: v.value, min: v.min, max: v.max, step: v.step, x: 0, y, w: LEFT, hue });
    y += 24;
    scene.item(`r:${v.key}`, { x: 0, y }, [text(v.show(v.min), 0, 0, 12, { a: 'start', b: 600, fill: t.soft }), text(v.show(v.max), LEFT, 0, 12, { a: 'end', b: 600, fill: t.soft })]);
    y += 34;
  });
  const under = y - 26;
  // ------------------------------------------------------------- what follows ---
  const X = LEFT + GAP;
  y = 0;
  const [first, ...rest] = results;
  if (first) {
    const v = told(first.v, first.unit, first.after), size = Math.min(44, (44 * (RIGHT - 48)) / Math.max(1, widthOf(v, 44, 850))), m = wrap(first.label, { max: RIGHT - 48, size: 15, weight: 750, lines: 2 }), h = m.h + 94;
    scene.item('o:first', { x: X, y, enter: 'pop' }, [...lift(t, 0, 0, RIGHT, h, 20), rect(0, 0, RIGHT, h, 20, { fill: scene.gradient('answer', [t.deep(first.color ?? 0), t.mix(t.deep(first.color ?? 0), t.deep(t.hues[4]), 0.55)]) }), ...words(m, 24, 20 + m.h / 2, { a: 'start', fill: '#ffffff', o: 0.88 }), text(v, 24, 20 + m.h + 35, size, { a: 'start', b: 850, fill: '#ffffff' })]);
    y += h + 14;
  }
  const cols = rest.length === 1 ? 1 : 2, w = (RIGHT - 12 * (cols - 1)) / cols;
  for (let i = 0; i < rest.length; i += cols) {
    const row = rest.slice(i, i + cols).map((r) => ({ r, v: told(r.v, r.unit, r.after), m: wrap(r.label, { max: w - 36, size: 13.5, weight: 700, lines: 2 }) })), h = Math.max(...row.map((q) => q.m.h)) + 58;
    row.forEach((q, k) => scene.item(`o:${q.r.key}`, { x: X + k * (w + 12), y, enter: 'pop' }, [rect(0, 0, w, h, 16, { fill: t.card }), ...words(q.m, 18, 15 + q.m.h / 2, { a: 'start', fill: t.soft }), text(q.v, 18, h - 25, Math.min(24, (24 * (w - 36)) / Math.max(1, widthOf(q.v, 24, 850))), { a: 'start', b: 850, fill: t.ink })]));
    y += h + 12;
  }
  const parts = list(about.parts || about.split || '').map((s) => ({ ...item(s), key: nameOf(item(s).label) })).filter((p) => p.key in env && env[p.key] > 0);
  if (parts.length > 1) {
    const all = parts.reduce((s, p) => s + env[p.key], 0);
    let x = 0;
    y += 6;
    parts.forEach((p, i) => {
      const len = (env[p.key] / all) * RIGHT, share = `${Math.round((env[p.key] / all) * 100)}%`;
      scene.item(`p:${p.key}`, { x: X + x, y, enter: 'right', tip: `${p.label}: ${told(env[p.key], units[p.key] || '')}, ${share}` }, [rect(0, 0, Math.max(3, len - 3), 26, 8, { fill: t.colour(p.color ?? i) }), text(widthOf(share, 13, 800) < len - 14 ? share : '', len / 2 - 1.5, 13, 13, { b: 800, fill: t.on(p.color ?? i) })]);
      x += len;
    });
    const mark = scene.items.length, tall = legend(scene, parts.map((p) => p.label), parts.map((p, i) => t.colour(p.color ?? i)), { max: RIGHT });
    scene.shift(X, y + 34, mark);
    y += 34 + tall + 8;
  }
  for (const c of charts.slice(0, 1)) {
    const over = inputs.find((v) => v.key === c.over), swept = over || { min: 0, max: 30, value: null, show: String, label: c.over, key: c.over };
    let f;
    try {
      const own = results.find((r) => r.key === nameOf(c.formula));
      f = own?.f || compile(c.formula.replace(SIGN, ''), [...names, c.over], shares);
      if (!over && !own && !f.uses.includes(c.over)) throw new Error(`"${c.over}" is not one of the values`);
    } catch (e) {
      problems.push(`"${c.raw.slice(0, 40)}": ${e.message}`);
      continue;
    }
    const share = over?.from.after.startsWith('%'), at = (x) => {
      const here = { ...env, [c.over]: share ? x / 100 : x };
      for (const r of results) if (r.f) here[r.key] = r.f.run(here) ?? NaN;
      return f.run(here);
    };
    const pts = Array.from({ length: 41 }, (_, i) => swept.min + ((swept.max - swept.min) * i) / 40).map((x) => [x, at(x)]).filter((p) => p[1] !== null);
    if (pts.length < 2) continue;
    const unit = SIGN.exec(c.formula)?.[1] || moneyOf(f.tree, units), lo = Math.min(0, ...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])) || 1, marks = ticks(lo, hi, 3), a = marks[0], b = marks.at(-1), compact = (v) => `${v < 0 ? '−' : ''}${unit && unit !== '%' ? unit : ''}${tidy(Math.abs(unit === '%' ? v * 100 : v), { compact: true })}${unit === '%' ? '%' : ''}`;
    const gut = Math.max(...marks.map((v) => widthOf(compact(v), 12, 600))) + 10, CH = 128, CW = RIGHT - gut - 6, Px = (x) => gut + ((x - swept.min) / (swept.max - swept.min || 1)) * CW, Py = (v) => CH - ((v - a) / (b - a || 1)) * CH, m = wrap(`${c.label} over ${swept.label}`, { max: RIGHT, size: 13.5, weight: 800, lines: 1 });
    y += 10;
    scene.item('ctitle', { x: X, y }, words(m, 0, m.h / 2, { a: 'start', fill: t.soft }));
    y += m.h + 14;
    scene.item('grid', { x: X, y }, marks.flatMap((v) => [path(`M${n1(gut)} ${n1(Py(v))}H${RIGHT}`, { stroke: v === 0 ? t.axis : t.line, sw: 1.2 }), text(compact(v), gut - 8, Py(v), 12, { a: 'end', b: 600, fill: t.soft })]));
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${n1(Px(p[0]))} ${n1(Py(p[1]))}`).join(''), hue = c.color ?? 2;
    scene.item('under', { x: X, y }, [path(`${d}L${n1(Px(pts.at(-1)[0]))} ${n1(Py(Math.max(a, 0)))}L${n1(Px(pts[0][0]))} ${n1(Py(Math.max(a, 0)))}Z`, { fill: scene.gradient('swept', [t.mix(t.paper, t.colour(hue), 0.32), t.mix(t.paper, t.colour(hue), 0.03)], { x2: 0, y2: 1 }) })]);
    scene.item('curve', { x: X, y, enter: 'draw' }, [path(d, { stroke: t.colour(hue), sw: 3 })]);
    if (over && at(over.value) !== null) {
      const px = Px(over.value), py = Py(at(over.value));
      scene.item('here', { x: X, y }, [path(`M${n1(px)} ${n1(py)}V${CH}`, { stroke: t.edge, sw: 1.4, dash: '2 5' }), circle(px, py, 6, { fill: t.colour(hue), stroke: t.paper, sw: 2.5 })]);
    }
    scene.item('cx', { x: X, y: y + CH + 16 }, [text(over ? over.show(over.min) : String(swept.min), gut, 0, 12, { a: 'start', b: 600, fill: t.soft }), text(over ? over.show(over.max) : String(swept.max), RIGHT, 0, 12, { a: 'end', b: 600, fill: t.soft })]);
    y += CH + 28;
  }
  const h = Math.max(under, y - 8);
  if (!still) scene.item('hint', { x: 0, y: h + 24 }, [text('Drag a handle, or say a value.', 0, 0, 13, { a: 'start', b: 650, fill: t.soft })]);
  return { ...about, title: headline.title, w: X + RIGHT, h: h + (still ? 0 : 32) };
}

module.exports = { calc, readCalc };
