'use strict';
// Charts. Thin marks on a quiet grid, one scale, numbers written the way they were given,
// and labels only where they help.
const { body, item, list, valueRow, fasten, pair, keyOf } = require('./parse');
const { readNumber, unitOf, style, ticks, ellipsis } = require('./text');
const { readSpan, alike } = require('./units');
const { labelSpots } = require('./spots');
const plates = require('../later').later(() => require('./plates'));
const { icon, legend, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const white = '#ffffff';
const scaled = (at) => ({ free: true, step: at[1] - at[0] || 0 });
const BLANK = /^(?:[-–—?]|n\/?a|n\.a\.|none|null|missing|no data)$/i; // a day without a number is a gap, not a mistake
const n1 = (v) => Number(v.toFixed(1));
const BROAD = 800; // as wide as the stage of an explanation wants it
const TIME = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|q[1-4]|week|w|day|month|year|h)[a-z]*\.?[\s'’-]*\d*$|^['’]?\d{1,4}(?:[/:.-]\d{1,4})*(?:\s?[ap]m|h)?$|^\d{1,2}\s[a-z]{3,9}$/i;

/**
 * Names and numbers from the lines, however they were written:
 * "Q1: 12, 14", "Q1 | 12 | 14", or "x: Q1, Q2" with "Sales: 12, 14".
 * @param pairs two numbers belong together, as in a scatter chart  @param one each line has one number, as in a pie
 * @returns { about, series: [names], rows: [{ label, v: [numbers or null], color, group }], show(value) }
 */
function readData(lines, problems, { pairs = false, one = false, most = 8 } = {}) {
  let { about, rows: raw } = body(lines, { meta: ['x', 'y', 'goal', 'target', 'series', 'labels', 'categories', 'legend', 'unit', 'units', 'total', 'min', 'max'] });
  const samples = [], rows = [];
  let series = list(about.series || about.legend || '').map((s) => item(s)), group = null, odd = 0;
  let across = list(about.x || about.labels || about.categories || '');
  // ": North, South" above the rows, as over a table, are the names of the series.
  const over = !series.length && !pairs && raw.length > 1 && /^:\s*(\D+)$/.exec(raw[0].text);
  if (over && list(over[1]).length > 1) (series = list(over[1]).map((s) => item(s))), (raw = raw.slice(1));
  // "Day: 0, 7, 14" over "Doses: 5, 40, 25" are the places along the axis.
  const axis = !series.length && !across.length && !pairs && !one && raw.length > 1 && /^(?:days?|years?|months?|weeks?|dates?|hours?|minutes?|seconds?|time|age|quarters?)\b[^:]{0,20}:\s*(\S.*)$/i.exec(raw[0].text);
  if (axis && list(axis[1]).length > 2 && raw.slice(1).every(({ text }) => list(pair(text)[1] || '').length === list(axis[1]).length)) (across = list(axis[1])), (raw = raw.slice(1));
  // "2024, 2025" above everything else are the columns, though they look like numbers. So are "| Region | 2024 | 2025 |" over a line of dashes, or
  // when they are years in a row and nothing below them looks like years. "Paris | 1950 | 2010" is a place.
  const years = '((?:19|20)\\d\\d(?:\\s*[,|]\\s*(?:19|20)\\d\\d)+)\\s*\\|?$', dashes = /^[\s|:-]*-{2,}[\s|:-]*$/.test(raw[1]?.text || ''); // a line of dashes comes under a heading
  const inRow = (list) => list?.length > 1 && list.every((y, i) => !i || Math.abs(y - list[i - 1]) === 1);
  const below = raw.slice(1).some(({ text }) => /[|,:]\s*(?:19|20)\d\d\s*(?:[|,]|$)/.test(text));
  const above = dashes || (!below && inRow(raw[0]?.text.match(/\d+/g)));
  const heads = !series.length && !pairs && raw.length > 1 && new RegExp(`^\\|?\\s*${above ? '(?:[^\\d|:,][^|:,\\d]*)?' : ''}(?:\\|\\s*)?${years}`).exec(raw[0].text);
  if (heads) [series, raw] = [heads[1].match(/\d{4}/g).map((s) => item(s)), raw.slice(1)];
  // "| | Boys | Girls" has nothing over the names of the rows, as most tables have it.
  const cellsIn = (line = '') => line.split('|').map((c) => c.trim()).filter(Boolean), heads2 = !series.length && !pairs ? cellsIn(raw[0]?.text) : [];
  if (heads2.length > 1 && !heads2.some((c) => readNumber(c)) && cellsIn(raw.find(({ text }, i) => i && /\d/.test(text))?.text).length === heads2.length + 1) (series = heads2.map((c) => item(c))), (raw = raw.slice(1));
  const read = raw.filter(({ text: line }) => !/^\|?[\s|:-]*-{2,}[\s|:-]*$/.test(line)).map(({ text: line }) => ({ line, ...valueRow(line) }));
  const unsure = fasten(read.filter((r) => r.cells.some((c) => readNumber(c))), pairs ? 2 : series.length || (across.length > 1 ? across.length : one ? 1 : 0)).some((r) => r.loose && r.cells.length > 1);
  for (const { line, name, cells } of read) {
    const it = item(name || '');
    const got = cells.map((c) => {
      const inner = item(c), said = inner.label.replace(/^about |^ca\.? |^~\s*/i, ''), number = readSpan(said) || readNumber(said);
      if (inner.color !== undefined) it.color ??= inner.color;
      return number;
    });
    if (got.some(Boolean)) {
      samples.push(...got);
      rows.push({ label: it.label, sub: it.sub, icon: it.icon, color: it.color, v: got.map((g) => g?.value ?? null), from: got, group });
    } else if (name && cells.length && cells.every((c) => BLANK.test(c.trim()))) rows.push({ label: it.label, sub: it.sub, icon: it.icon, color: it.color, v: got.map(() => null), from: got, group });
    else if (cells.length > 1 && !rows.length && !series.length) series = cells.map((c) => item(c));
    else if (cells.length <= 1 && (!cells[0] || cells[0] === line.trim())) group = item(line);
    else if (odd++ < 2) problems.push(`"${line.slice(0, 50)}" has no plain number in it`);
  }
  if (!samples.some(Boolean)) return { about, series, rows: [], show: String };
  const width = Math.max(...rows.map((r) => r.v.length));
  if (!pairs && width > 1 && (across.length === width || (rows.length === 1 && !series.length) || (rows.every((r) => r.v.length === width) && series.length === width && width > rows.length && series.every((s) => TIME.test(s.label)) && !rows.some((r) => TIME.test(r.label))))) {
    // Written the other way round: a line for each series.
    const names = across.length === width ? across.map((l) => ({ label: l })) : series.length === width ? series : Array.from({ length: width }, (_, i) => ({ label: String(i + 1) }));
    if (across.length === width) about.x = '';
    series = rows.map((r) => ({ label: r.label, color: r.color }));
    const turned = names.map((s, i) => ({ label: s.label, v: rows.map((r) => r.v[i] ?? null), from: rows.map((r) => r.from[i] ?? null), group: null }));
    rows.splice(0, rows.length, ...turned);
  }
  const many = Math.max(...rows.map((r) => r.v.length));
  if (!pairs) {
    if (many > 1 && series.length < many) problems.push(`name the series, such as "| series: 2024, 2025"${unsure ? ', or put a colon where the name ends, such as "| iPhone 15: 40"' : ''}`);
    while (series.length < many) series.push({ label: many > 1 ? `Series ${series.length + 1}` : '' });
    if (series.length > most) problems.push(most === 8 ? 'only eight series can be told apart' : most === 1 ? 'a waterfall shows one set of numbers, so only the first is drawn' : `only the first ${most} columns fit`), series.splice(most);
    rows.forEach((r) => (r.v = series.map((_, i) => r.v[i] ?? null)));
  }
  const unit = about.unit || about.units || '', goal = goalOf(about)?.from, named = (s) => s && (s.before || s.after);
  if (/^[$€£¥%]$/.test(unit) && samples.some(named)) samples.forEach((s) => s && !named(s) && (s[unit === '%' ? 'after' : 'before'] = unit));
  if (named(goal)) samples.push(goal);
  if (!pairs) alike(samples), rows.forEach((r) => (r.v = r.v.map((v, i) => (v === null ? null : (r.from?.[i]?.value ?? v)))));
  if (!pairs && !unitOf(samples)) problems.push('the numbers have different units and cannot be compared; give all of them the same one, or draw a table');
  const base = style(samples), show = unit && samples.filter(Boolean).every((s) => !s.before && !s.after) ? (v, o) => (o?.plain && !/^[$€£¥%°]/.test(unit) ? base(v, o) : /^[$€£¥]/.test(unit) ? `${unit}${base(v, o)}` : `${base(v, o)}${/^[%°]/.test(unit) ? '' : '\u00a0'}${unit}`) : base;
  const after = unitOf(samples)?.after || (/^[$€£¥%°]/.test(unit) ? '' : unit), word = after.length > 4 ? after : ''; // too long to stand at every step of a scale
  return { about, series, rows, show, word, percent: samples.filter(Boolean).every((s) => s.after.startsWith('%')), samples: samples.filter(Boolean).map((s) => s.value), digits: samples.filter(Boolean).map((s) => s.digits), bare: samples.filter(Boolean).every((s) => !s.after && !s.before) };
}

const most = (rows) => Math.max(0, ...rows.flatMap((r) => r.v.filter((v) => v !== null)));
const least = (rows) => Math.min(0, ...rows.flatMap((r) => r.v.filter((v) => v !== null)));
const goalOf = (about) => {
  const s = about.goal || about.target;
  if (!s) return null;
  const [name, rest] = pair(s), g = readNumber(rest ?? s) || readNumber(list(s)[0] || '');
  return g && { value: g.value, label: rest ? name : 'Goal', from: g };
};

/** The numbers beside the grid and the lines that go with them. @returns the scale */
function grid(scene, { lo, hi, x, w, h, show, quiet = false, want = 5 }) {
  // Without a grid nothing asks for round steps, so the marks may use all the room.
  const t = scene.theme, at = quiet ? [...new Set([lo, 0, hi])].sort((p, q) => p - q) : ticks(lo, hi, want), a = at[0], b = at.at(-1), Y = (v) => h - ((v - a) / (b - a || 1)) * h;
  const it = scene.item('grid', { x, y: 0, enter: 'fade' });
  for (const v of at) {
    if (!quiet || v === 0) it.els.push(path(`M0 ${n1(Y(v))}H${n1(w)}`, { stroke: v === 0 || v === a ? t.axis : t.line, sw: v === 0 || v === a ? 1.6 : 1.2 }));
    if (!quiet) it.els.push(text(show(v, scaled(at)), -10, Y(v), 12.5, { a: 'end', b: 520, fill: t.soft }));
  }
  return { Y, at, a, b };
}
/** A long unit is said once, above the scale. @returns { about, step } step writes the numbers beside the grid */
function scaleOf(about, show, word) {
  if (!word) return { about, step: show };
  const named = about.y ? (about.y.toLowerCase().includes(word.toLowerCase()) ? about.y : `${about.y}, ${word}`) : word[0].toUpperCase() + word.slice(1);
  return { about: { ...about, y: named }, step: (v, o) => show(v, { ...o, plain: true }) };
}
const gutter = (lo, hi, show, want = 5) => Math.max(...ticks(lo, hi, want).map((v, i, at) => widthOf(show(v, scaled(at)), 12.5, 520))) + 12;

/** Words under the columns: all of them, on two lines, or every second or third. */
function below(scene, labels, xs, y, pitch) {
  const t = scene.theme, blocks = labels.map((l) => wrap(l, { max: Math.max(pitch - 8, 30), size: 13.5, weight: 600, lines: 3 }));
  const broken = blocks.some((b, i) => b.lines.some((l) => l.endsWith('-') && !labels[i].includes(l)) || /…$/.test(b.lines.at(-1)));
  const each = broken || pitch < 26 ? Math.ceil((Math.max(...labels.map((l) => widthOf(l, 13, 600))) + 14) / pitch) : 1;
  let tall = 0;
  labels.forEach((l, i) => {
    if (i % each) return;
    const b = each > 1 ? wrap(l, { max: each * pitch, size: 13, weight: 600, lines: 1 }) : blocks[i];
    tall = Math.max(tall, b.h);
    scene.item(`x:${i}`, { x: xs[i], y }, words(b, 0, b.h / 2, { fill: t.soft }));
  });
  return tall;
}

/** The colour of a bar, a little paler towards its far end. */
const fresh = (scene, c, lying = false) => {
  const t = scene.theme, own = t.colour(c);
  return scene.gradient(`bar${lying ? 'h' : ''}${own.slice(1)}`, lying ? [own, t.mix(own, '#ffffff', 0.18)] : [t.mix(own, '#ffffff', 0.18), own], lying ? {} : { x2: 0, y2: 1 });
};

/** A bar with a round far end that stands flat on its base. */
function bar(x, y, w, h, up, r = 5) {
  r = Math.min(r, w / 2, h);
  return up > 0 ? `M${n1(x)} ${n1(y + h)}V${n1(y + r)}Q${n1(x)} ${n1(y)} ${n1(x + r)} ${n1(y)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + r)}V${n1(y + h)}Z` : `M${n1(x)} ${n1(y)}V${n1(y + h - r)}Q${n1(x)} ${n1(y + h)} ${n1(x + r)} ${n1(y + h)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y + h)} ${n1(x + w)} ${n1(y + h - r)}V${n1(y)}Z`;
}
const lying = (x, y, w, h, r = 5) => {
  r = Math.min(r, h / 2, w);
  return `M${n1(x)} ${n1(y)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + r)}V${n1(y + h - r)}Q${n1(x + w)} ${n1(y + h)} ${n1(x + w - r)} ${n1(y + h)}H${n1(x)}Z`;
};

/** What the axes stand for, where that is said. */
function scales(scene, about, { x, w, y, top = -26 }) {
  const t = scene.theme;
  if (about.y) scene.item('y', { x: 0, y: top }, [text(ellipsis(about.y, w, 13, 640), 0, 0, 13, { a: 'start', b: 640, fill: t.soft })]);
  if (about.x) scene.item('xname', { x: x + w / 2, y }, [text(ellipsis(about.x, w, 13, 640), 0, 0, 13, { b: 640, fill: t.soft })]);
}

const nothing = (kind) => new Error(`${kind} needs lines with a name and a number, such as "| Q1: 120" or "| Q1: 120, 90" with "| series: 2024, 2025"`);

function bars(scene, lines, head, problems, { width = 0, stacked = false, small = false, way, stage = false } = {}) {
  if (stage && !width) width = BROAD;
  const t = scene.theme, d = readData(lines, problems);
  if (!d.rows.length) throw nothing('a bar chart');
  if (d.rows.length > 40) (d.rows.length = 40), problems.push('only the first 40 bars fit');
  const { rows, series, about, show } = d, n = rows.length, s = series.length;
  // One number alone is no comparison: a bar as large as the paper says less than the figure.
  if (n === 1 && s === 1 && !goalOf(about)) return { ...about, title: head.title, w: 300, h: tiles(scene, [{ label: rows[0].label || about.y || '', value: show(rows[0].v[0]), color: rows[0].color, icon: rows[0].icon, sub: rows[0].sub, trend: [] }], { width: 300, cols: 1 }), right: head.right };
  stacked &&= s > 1 && least(rows) >= 0;
  const time = rows.every((r) => TIME.test(r.label)), long = Math.max(...rows.map((r) => widthOf(r.label, 13.5, 600)));
  const room = width || (n * (stacked ? 1 : s) > 14 ? 780 : 660), said = /^h|horiz/.test(head.given) || head.right === true ? true : head.right === false || /^col/.test(head.given) || time ? false : null;
  const lie = said ?? (long > (room / n) * 1.7 || n > (way ? 7 : 9)); // bars that lie already are not raised for a trifle
  return { ...(lie ? lyingBars : standingBars)(scene, d, { about, show, rows, series, n, s, stacked, width: room, small, head, stage }), right: lie };
}

function standingBars(scene, d, { about, show, rows, series, n, s, stacked, width, small, head, stage }) {
  const t = scene.theme, hue = (r, i) => (s > 1 ? series[i].color ?? i : r.color ?? 0), goal = goalOf(about);
  const total = (r) => r.v.reduce((a, v) => a + (v || 0), 0);
  const hi = Math.max(stacked ? Math.max(...rows.map(total)) : most(rows), goal?.value ?? 0) || 1, lo = stacked ? 0 : least(rows);
  const H = small ? 180 : width < 560 ? 230 : 300, columns = stacked ? 1 : s;
  const size = small || columns > 1 ? 13 : 14, told = (v) => widthOf(show(v), size, 680);
  // Every bar carries its number where there is room; the grid is then not needed.
  const longest = Math.max(...rows.flatMap((r) => (stacked ? [told(total(r))] : r.v.map((v) => (v === null ? 0 : told(v))))));
  const direct = columns > 1 ? (longest + 5) * columns <= (width / n) * 0.84 : longest <= width / n - 6;
  const scale = scaleOf(about, show, direct ? '' : d.word);
  const left = direct ? 0 : gutter(lo, hi, scale.step, small ? 4 : 5), w = width - left, pitch = w / n;
  const thick = Math.min(columns > 1 ? Math.max(34, direct ? longest + 3 : 0) : n1(stage ? Math.min(124, pitch * 0.5) : Math.max(46, Math.min(84, pitch * 0.3))), Math.max(3, (pitch * (columns > 1 ? (direct ? 0.84 : 0.76) : 0.58)) / columns - (columns > 1 ? 2 : 0)));
  const whole = d.percent && rows.every((r) => Math.abs(total(r) - 100) < 1); // all are 100%, which need not be said
  let top = 0;
  if (s > 1) top = legend(scene, series.map((x) => x.label), series.map((x, i) => t.colour(x.color ?? i)), { x: 0, y: 0, max: width }) + 12;
  if (scale.about.y) top += 20;
  const mark = scene.items.length;
  const { Y } = grid(scene, { lo, hi, x: left, w, h: H, show: scale.step, quiet: direct, want: small ? 4 : 5 });
  const xs = rows.map((_, i) => left + pitch * (i + 0.5));
  rows.forEach((r, i) => {
    let base = 0;
    r.v.forEach((v, k) => {
      if (v === null && s === 1) scene.item(`v:${i}:${k}`, { x: xs[i], y: Y(0) - 13 }, [text('–', 0, 0, size, { b: 600, fill: t.soft })]);
      if (v === null || (stacked && !v)) return;
      const x = stacked ? -thick / 2 : -((thick + 2) * columns - 2) / 2 + k * (thick + 2), y = Y(stacked ? base + v : Math.max(v, 0)), h = Math.abs(Y(stacked ? base : 0) - Y(stacked ? base + v : v)), last = stacked && r.v.slice(k + 1).every((q) => !q);
      const from = Y(0);
      const it = scene.item(`b:${r.label}:${series[k].label}`, { x: xs[i], y: from, enter: 'up', tip: `${[r.label, series[k].label].filter(Boolean).join(', ')}: ${show(v)}` });
      it.els.push(path(stacked && !last ? `M${n1(x)} ${n1(y - from + 2)}H${n1(x + thick)}V${n1(y - from + h)}H${n1(x)}Z` : bar(x, y - from, thick, Math.max(h, v ? 1.5 : 0), v < 0 ? -1 : 1), { fill: stacked ? t.colour(hue(r, k)) : fresh(scene, hue(r, k)) }));
      if (stacked && thick > 26 && h > 24 && widthOf(show(v), 12.5, 640) < thick - 4) it.els.push(text(show(v), 0, y - from + h / 2 + (last ? 0 : 1), 12.5, { b: 640, fill: t.on(hue(r, k)) }));
      if (direct && !stacked) scene.item(`v:${i}:${k}`, { x: xs[i] + x + thick / 2, y: v < 0 ? y + h + 13 : y - 13 }, [text(show(v), 0, 0, size, { b: 680, fill: t.ink })]);
      base += v;
    });
    if (stacked && direct && !whole) scene.item(`v:${i}`, { x: xs[i], y: Y(total(r)) - 13 }, [text(show(total(r)), 0, 0, size, { b: 680, fill: t.ink })]);
  });
  if (goal) scene.item('goal', { x: left, y: Y(goal.value), enter: 'draw' }, [path(`M0 0H${n1(w)}`, { stroke: t.ink, sw: 1.8, dash: '2 6' }), ...tag(t, `${goal.label} ${show(goal.value)}`, w)]);
  const gap = lo < 0 && direct ? 28 : 12, tall = below(scene, rows.map((r) => r.label), xs, H + gap, pitch);
  const raise = direct ? 24 : 6;
  scales(scene, scale.about, { x: left, w, y: H + gap + tall + 18, top: -raise - 14 });
  scene.shift(0, top + raise, mark);
  return { ...about, title: head.title, w: width, h: top + raise + H + gap + tall + (about.x ? 28 : 0) };
}

/** A name on a line across the chart, on a piece of paper so that it can be read over bars. */
const tag = (t, words, w) => {
  const len = widthOf(words, 12.5, 680) + 16;
  w ||= len + 10;
  return [rect(w - len, -11, len, 22, 11, { fill: t.solid }), text(words, w - len / 2, 0, 12.5, { b: 680, fill: t.onSolid })];
};

function lyingBars(scene, d, { about, show, rows, series, n, s, stacked, width, small, head, stage }) {
  const t = scene.theme, hue = (r, i) => (s > 1 ? series[i].color ?? i : r.color ?? 0), goal = goalOf(about);
  const total = (r) => r.v.reduce((a, v) => a + (v || 0), 0);
  const labels = rows.map((r) => wrap(r.label, { max: Math.min(small ? 130 : 220, width * 0.38), size: 14.5, weight: 600, lines: 2 }));
  const hi = Math.max(stacked ? Math.max(...rows.map(total)) : most(rows), goal?.value ?? 0) || 1, lo = stacked ? 0 : least(rows);
  const signs = rows.every((r) => r.icon) ? 30 : 0;
  const left = Math.max(...labels.map((l) => l.w)) + 14 + signs, end = Math.max(...rows.flatMap((r) => (stacked ? [widthOf(show(total(r)), 14, 680)] : r.v.map((v) => (v === null ? 0 : widthOf(show(v), 14, 680)))))) + 12;
  const w = width - left - end - (lo < 0 ? end : 0), x0 = left + (lo < 0 ? end : 0), X = (v) => ((v - lo) / (hi - lo)) * w;
  const columns = stacked ? 1 : s, thick = Math.min(stage ? 46 : 24, Math.max(9, (stage ? Math.min(46, (290 / n) * 0.62) : n > 16 ? 14 : 22) - (columns > 2 ? 6 : columns > 1 ? 3 : 0))), pitch = Math.max(thick * columns + 2 * (columns - 1) + (stage ? Math.max(9, thick * 0.55) : n > 16 ? 9 : 14), Math.max(...labels.map((l) => l.h)) + 8);
  let top = 0;
  if (s > 1) top = legend(scene, series.map((x) => x.label), series.map((x, i) => t.colour(x.color ?? i)), { x: 0, y: 0, max: width }) + 14;
  const mark = scene.items.length, H = pitch * n, late = [];
  scene.item('grid', { x: x0 + X(0), y: 0, enter: 'draw' }, [path(`M0 0V${n1(H)}`, { stroke: t.axis, sw: 1.6 })]);
  rows.forEach((r, i) => {
    const cy = pitch * (i + 0.5);
    let base = 0;
    scene.item(`x:${i}`, { x: x0 - 14 - (lo < 0 ? end - 14 : 0), y: cy }, [...words(labels[i], 0, 0, { a: 'end', fill: t.ink }), signs && plates().small(scene, r.icon, -labels[i].w - 18, 0, 27, hue(r, 0))]);
    r.v.forEach((v, k) => {
      if (v === null || (stacked && !v)) return;
      const y = stacked ? -thick / 2 : -((thick + 2) * columns - 2) / 2 + k * (thick + 2), len = Math.abs(X(v) - X(0)), start = X(stacked ? base : 0) - X(0), last = stacked && r.v.slice(k + 1).every((q) => !q);
      const it = scene.item(`b:${r.label}:${series[k].label}`, { x: x0 + X(0), y: cy, enter: v < 0 ? 'fade' : 'right', tip: `${[r.label, series[k].label].filter(Boolean).join(', ')}: ${show(v)}` });
      if (v < 0) it.els.push(rect(-len, y, len, thick, 5, { fill: t.colour(hue(r, k)) }));
      else it.els.push(path(stacked && !last ? `M${n1(start)} ${n1(y)}H${n1(Math.max(start, start + len - 2))}V${n1(y + thick)}H${n1(start)}Z` : lying(start, y, Math.max(len, v ? 1.5 : 0), thick), { fill: stacked ? t.colour(hue(r, k)) : fresh(scene, hue(r, k), true) }));
      if (stacked && widthOf(show(v), 12.5, 640) < len - 10) it.els.push(text(show(v), start + len / 2, 0, 12.5, { b: 640, fill: t.on(hue(r, k)) }));
      if (!stacked) late.push(() => scene.item(`v:${i}:${k}`, { x: x0 + X(0) + (v < 0 ? -len - 9 : len + 9), y: cy + y + thick / 2 }, [goal && v >= 0 && rect(-5, -9, widthOf(show(v), 14, 680) + 10, 18, 4, { fill: t.paper }), text(show(v), 0, 0, columns > 1 ? 13 : 14, { a: v < 0 ? 'end' : 'start', b: 680, fill: t.ink })]));
      base += v;
    });
    if (stacked) late.push(() => scene.item(`v:${i}`, { x: x0 + X(total(r)) + 9, y: cy }, [goal && rect(-5, -9, widthOf(show(total(r)), 14, 680) + 10, 18, 4, { fill: t.paper }), text(show(total(r)), 0, 0, 14, { a: 'start', b: 680, fill: t.ink })]));
  });
  let h = H;
  if (goal) {
    const words2 = `${goal.label} ${show(goal.value)}`, len = widthOf(words2, 12.5, 680) + 16;
    scene.item('goal', { x: x0 + X(goal.value), y: 0, enter: 'draw' }, [path(`M0 0V${n1(H + 6)}`, { stroke: t.ink, sw: 1.8, dash: '2 6' }), rect(-len / 2, H + 6, len, 22, 11, { fill: t.solid }), text(words2, 0, H + 17, 12.5, { b: 680, fill: t.onSolid })]);
    h += 28;
  }
  late.forEach((f) => f());
  if (about.x || about.y) {
    scene.item('xname', { x: x0, y: h + 16 }, [text(about.x || about.y, 0, 0, 13, { a: 'start', b: 640, fill: t.soft })]);
    h += 24;
  }
  scene.shift(0, top, mark);
  return { ...about, title: head.title, w: width, h: top + h };
}

/** A smooth line through points which never goes beyond them (monotone in x), and is a true parabola where they lie on one. */
function curve(pts) {
  const n = pts.length;
  if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`).join('');
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) (dx[i] = pts[i + 1][0] - pts[i][0] || 1), (m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]);
  const within = (v, ...by) => Math.sign(by[0]) * Math.max(0, Math.min(v * Math.sign(by[0]), ...by.map((q) => 3 * Math.abs(q))));
  const s = pts.map((_, i) => (i === 0 || i === n - 1 || m[i - 1] * m[i] <= 0 ? 0 : within((m[i - 1] * dx[i] + m[i] * dx[i - 1]) / (dx[i - 1] + dx[i]), m[i - 1], m[i])));
  s[0] = within(2 * m[0] - s[1], m[0]);
  s[n - 1] = within(2 * m[n - 2] - s[n - 2], m[n - 2]);
  let d = `M${n1(pts[0][0])} ${n1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) d += `C${n1(pts[i][0] + dx[i] / 3)} ${n1(pts[i][1] + (s[i] * dx[i]) / 3)} ${n1(pts[i + 1][0] - dx[i] / 3)} ${n1(pts[i + 1][1] - (s[i + 1] * dx[i]) / 3)} ${n1(pts[i + 1][0])} ${n1(pts[i + 1][1])}`;
  return d;
}

/** Lines over time, or areas on top of each other. */
function line(scene, lines, head, problems, { width = 0, area = false, small = false, stage = false } = {}) {
  if (stage && !width) width = BROAD;
  const t = scene.theme, d = readData(lines, problems);
  if (!d.rows.length) throw nothing('a line chart');
  const { rows, series, about, show } = d, n = rows.length, s = series.length, W = width || 720, H = small ? 170 : W < 560 ? 230 : 300;
  if (n < 2) return bars(scene, lines, head, [], { width, small });
  const stack = area && s > 1, sum = (r, k) => r.v.slice(0, k + 1).reduce((a, v) => a + (v || 0), 0), goal = goalOf(about);
  const all = rows.flatMap((r) => (stack ? [sum(r, s - 1)] : r.v.filter((v) => v !== null))).concat(goal ? [goal.value] : []);
  let hi = Math.max(...all), lo = Math.min(...all);
  // Areas stand on zero. A line may start higher when all of it would lie in a thin band at the top.
  if (area || lo < 0 || lo < hi * 0.55) lo = Math.min(0, lo);
  // What never changes runs through the middle, not along the edge.
  if (hi === lo) [lo, hi] = lo > 0 ? [0, lo * 2] : lo < 0 ? [lo * 2, 0] : [0, 1];
  const scale = scaleOf(about, show, d.word), left = gutter(lo, hi, scale.step, small ? 4 : 5), named = s > 1 && s <= 5 && !stack, latest = rows.findLast((r) => r.v.some((v) => v !== null));
  const ends = series.map((x, k) => ({ x, k, i: rows.findLastIndex((r) => r.v[k] !== null) })).filter((e) => e.i >= 0);
  const right = named ? Math.min(170, Math.max(...ends.map((e) => Math.max(widthOf(e.x.label, 14, 680), widthOf(show(rows[e.i].v[e.k]), 13.5, 600))))) + 28 : Math.max(18, widthOf(show(latest.v[0] ?? 0), 14, 680) / 2 + 4);
  let top = 0;
  if (s > 1 && !named) top = legend(scene, series.map((x) => x.label), series.map((x, i) => t.colour(x.color ?? i)), { x: 0, y: 0, max: W, mark: stack ? 'dot' : 'line' }) + 12;
  if (scale.about.y) top += 20;
  const mark = scene.items.length, w = W - left - right;
  // Uneven years stand as far apart as they are.
  const years = rows.map((r) => (/^\d{1,4}$/.test(r.label) ? Number(r.label) : NaN)), apart = years.every((y, i) => Number.isFinite(y) && (!i || y > years[i - 1]));
  const X = (i) => left + (apart ? (years[i] - years[0]) / (years.at(-1) - years[0]) : i / (n - 1)) * w;
  const { Y, a, b: upper } = grid(scene, { lo, hi, x: left, w, h: H, show: scale.step, want: small ? 4 : 5 }), base = Y(Math.max(a, Math.min(upper, 0)));
  const xs = rows.map((_, i) => X(i));
  const order = series.map((_, k) => k);
  for (const k of stack ? order.slice().reverse() : order) {
    const hue = series[k].color ?? k, runs = [[]];
    rows.forEach((r, i) => (r.v[k] === null && !stack ? runs.at(-1).length && runs.push([]) : runs.at(-1).push([X(i), Y(stack ? sum(r, k) : r.v[k])])));
    const parts = runs.filter((q) => q.length);
    // Over a gap goes a dotted line, so that nobody takes it for measured.
    if (parts.length > 1) scene.item(`gap:${series[k].label}`, { enter: 'fade' }, [path(parts.slice(1).map((q, i) => `M${parts[i].at(-1).map(n1).join(' ')}L${q[0].map(n1).join(' ')}`).join(''), { stroke: t.mix(t.paper, t.colour(hue), 0.6), sw: 2, dash: '1.5 6' })]);
    for (const run of parts) {
      const top2 = curve(run);
      if (stack) {
        const under = k ? rows.map((r, i) => [X(i), Y(sum(r, k - 1))]) : [[X(0), Y(0)], [X(n - 1), Y(0)]];
        scene.item(`a:${series[k].label}`, { enter: 'fade' }, [path(`${top2}L${curve(under.slice().reverse()).slice(1)}Z`, { fill: t.mix(t.paper, t.colour(hue), 0.82), stroke: t.paper, sw: 2 })]);
      } else {
        if (area || (s === 1 && parts.length === 1)) {
          const name = `under${k}`;
          scene.item(`a:${series[k].label}`, { enter: 'fade' }, [path(`${top2}L${n1(run.at(-1)[0])} ${n1(base)}L${n1(run[0][0])} ${n1(base)}Z`, { fill: scene.gradient(name, [t.mix(t.paper, t.colour(hue), area ? 0.6 : 0.3), t.mix(t.paper, t.colour(hue), area ? 0.12 : 0.02)], { x2: 0, y2: 1 }) })]);
        }
        scene.item(`s:${series[k].label}`, { enter: 'draw' }, [path(top2, { stroke: t.colour(hue), sw: small ? 2.6 : stage ? 4 : 3 })]);
        if (run.length === 1) scene.item(`p:${series[k].label}`, { x: run[0][0], y: run[0][1] }, [circle(0, 0, 4, { fill: t.colour(hue) })]);
      }
    }
  }
  // Gradients of an area run from the top of the grid, so that grid lines stay visible: put the grid above them.
  const g = scene.items.findIndex((it) => it.id === 'grid');
  if (stack || area) scene.items.splice(scene.items.findLastIndex((it) => it.id.startsWith('a:')), 0, ...scene.items.splice(g, 1));
  if (goal) scene.item('goal', { x: left, y: Y(goal.value), enter: 'draw' }, [path(`M0 0H${n1(w)}`, { stroke: t.ink, sw: 1.8, dash: '2 6' }), ...tag(t, `${goal.label} ${show(goal.value)}`, 0)]);
  if (!stack) {
    const spots = ends.map((e) => ({ ...e, x0: X(e.i), y: Y(rows[e.i].v[e.k]) }));
    const tall = small ? 34 : 39, col = spots.slice().sort((p, q) => p.y - q.y).map((p) => ({ ...p, at: p.y }));
    for (let r = 0; r < 50; r++) for (let i = 1; i < col.length; i++) {
      const over = col[i - 1].at + tall - col[i].at;
      if (over > 0) (col[i - 1].at -= over / 2), (col[i].at += over / 2);
    }
    for (const e of named ? col : spots) {
      const hue = e.x.color ?? e.k;
      scene.item(`p:${e.x.label}:end`, { x: e.x0, y: e.y, enter: 'pop' }, [stage && circle(0, 0, 14, { fill: t.colour(hue), o: 0.18 }), circle(0, 0, stage ? 7 : 5.5, { fill: t.colour(hue), stroke: t.paper, sw: 2.5 })]);
      if (named) scene.item(`n:${e.x.label}`, { x: X(n - 1) + 24, y: e.at }, [rect(-11, -15, 4, 30, 2, { fill: t.colour(hue) }), Math.abs(e.at - e.y) > 6 && path(`M${n1(e.x0 - X(n - 1) - 16)} ${n1(e.y - e.at)}L-13 0`, { stroke: t.colour(hue), sw: 1.2, o: 0.55 }), text(ellipsis(e.x.label, 150, 14, 680), 0, -8, 14, { a: 'start', b: 680, fill: t.ink }), text(show(rows[e.i].v[e.k]), 0, 9, 13.5, { a: 'start', b: 600, fill: t.soft })]);
    }
    if (s === 1) {
      // The last value and the highest are what one asks for.
      const vals = rows.map((r) => r.v[0]), some = vals.filter((v) => v !== null), peak = vals.indexOf(Math.max(...some)), dip = vals.indexOf(Math.min(...some)), last = ends[0].i, said = [], half = (i) => widthOf(show(vals[i]), 14.5, 720) / 2;
      // A dip has its number below it, where the line is not. So has a first value from which the line climbs, and a last one that stands close behind the peak.
      const under = (i) => (i === last ? i !== peak && X(i) - X(peak) < half(i) + half(peak) + 14 : i === 0 ? vals[1] !== null && Y(vals[0]) - Y(vals[1]) > 8 : i === dip && vals[i - 1] !== null && vals[i + 1] != null);
      for (const i of new Set([last, peak, ...(small ? [] : [dip])])) {
        if (said.some((j) => Math.abs(X(i) - X(j)) < half(i) + half(j) + 14 && Math.abs(Y(vals[i]) + (under(i) ? 36 : 0) - Y(vals[j]) - (under(j) ? 36 : 0)) < 24)) continue;
        if (under(i) && base - Y(vals[i]) < 30) continue;
        said.push(i);
        if (i !== last) scene.item(i === peak ? 'p:peak' : 'p:dip', { x: X(i), y: Y(vals[i]), enter: 'pop' }, [circle(0, 0, 5.5, { fill: t.colour(series[0].color ?? 0), stroke: t.paper, sw: 2.5 })]);
        // At the end of a falling line there is room only on its right, and at the start the axis has its own numbers on the left.
        const falls = i === last && !under(i) && i > 0 && vals[i - 1] !== null && Y(vals[i]) - Y(vals[i - 1]) > 8;
        scene.item(`v:${i}`, { x: X(i) + (falls ? Math.min(24, widthOf(show(vals[i]), 14.5, 720) / 2 + 4) : i === 0 && last > 0 ? widthOf(show(vals[i]), 14.5, 720) / 2 + 9 : 0), y: Y(vals[i]) + (under(i) ? 19 : -17) }, [text(show(vals[i]), 0, 0, 14.5, { b: 720, fill: t.ink })]);
      }
    }
  }
  const pitch = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
  rows.forEach((r, i) => scene.item(`h:${i}`, { x: X(i), y: 0, tip: [r.label, ...series.map((x, k) => (r.v[k] === null ? '' : `${x.label ? `${x.label}: ` : ''}${show(r.v[k])}`)).filter(Boolean)].join('\n') }, [rect(-pitch / 2, 0, pitch, H, 0, { fill: t.paper, o: 0 })]));
  const tall = below(scene, rows.map((r) => r.label), xs, H + 12, pitch);
  scales(scene, scale.about, { x: left, w, y: H + 12 + tall + 18, top: -34 });
  const raise = 16;
  scene.shift(0, top + raise, mark);
  return { ...about, title: head.title, w: W, h: top + raise + H + 12 + tall + (about.x ? 28 : 0) };
}

/** Shares of a whole, with a list beside the ring that says what each is. */
function pie(scene, lines, head, problems, { width = 0, small = false, donut = true, stage = false } = {}) {
  const t = scene.theme, d = readData(lines, problems, { one: true });
  let rows = d.rows.filter((r) => r.v[0] > 0).map((r) => ({ ...r, value: r.v[0] }));
  if (d.rows.length === 1 && d.series.length > 1) rows = d.series.map((s, i) => ({ label: s.label, color: s.color, value: d.rows[0].v[i] })).filter((r) => r.value > 0);
  // Of several numbers a line it can show only one, and then it has to say which.
  const several = d.rows.length > 1 && d.series.length > 1 && d.rows.some((r) => r.v.length > 1), only = several && !/^Series \d+$/.test(d.series[0].label) ? d.series[0].label || '' : '';
  if (several) problems.push(`a pie shows only the first number of each line${only ? `, “${only}”` : ''}`);
  if (only && !head.title.toLowerCase().includes(only.toLowerCase())) head = { ...head, title: head.title ? `${head.title}: ${only}` : only };
  if (!rows.length) throw d.rows.length ? new Error('a pie shows shares, so at least one number has to be above zero') : nothing('a pie');
  if (d.rows.length > rows.length) problems.push('a pie cannot show zero or negative numbers');
  let total = rows.reduce((a, r) => a + r.value, 0);
  // Percentages keep the size they were given: what is missing to the whole is shown as that.
  if (d.percent && total < 98.5 && !d.about.total) rows.push({ label: rows.some((r) => /^(?:the )?(?:others?|rest)$/i.test(r.label)) ? 'Not listed' : 'Other', value: 100 - total, color: 'grey' }), (total = 100);
  if (d.percent && total > 101.5) problems.push(`these percentages add up to ${Number(total.toFixed(1))}%, so they are not shares of one whole; bars would show them truly`);
  if (rows.length > 7) {
    const sorted = rows.slice().sort((a, b) => b.value - a.value), keep = new Set(sorted.slice(0, 6)), rest = rows.filter((r) => !keep.has(r));
    rows = [...rows.filter((r) => keep.has(r)), { label: `Other (${rest.length})`, value: rest.reduce((a, r) => a + r.value, 0), color: 'grey' }];
  }
  const R = small ? 78 : 132, hole = donut ? R * (small ? 0.56 : 0.61) : 0, share = (v) => (v / total) * 100;
  // All with as many decimals as it takes to tell none "0%", and "100%" only the whole.
  const least = Math.max(0, ...(d.percent ? d.digits : [])), honest = (n) => rows.every((r) => Number(share(r.value).toFixed(n)) > 0 && (rows.length === 1 || Number(share(r.value).toFixed(n)) < 100));
  const colour = (r, i) => (r.color === 'grey' ? t.grey : t.colour(r.color ?? i));
  // Shares written as parts of one (0.4 and 0.6) are a whole as well: "1.0 Total" would tell nothing.
  const already = (d.percent && Math.abs(total - 100) < 1.5) || (d.bare && (total === 100 || (rows.length > 1 && Math.abs(total - 1) < 1e-9))), at = (a, r) => `${n1(Math.sin(a) * r)} ${n1(-Math.cos(a) * r)}`;
  // A digit more where that makes the shares add up to the whole: 12.5, 12.5 and 75 are not "13%, 13%, 75%".
  const even = [0, 1, 2].find((n) => honest(n) && Math.abs(rows.reduce((a, r) => a + Number(share(r.value).toFixed(n)), 0) - 100) < 1e-6);
  const digits = Math.max(Math.min(2, least), even ?? [0, 1, 2].find(honest) ?? 2), pct = (v) => (already && d.percent && d.samples.includes(v) ? d.show(v) : `${share(v).toFixed(digits)}%`);
  let angle = 0;
  rows.forEach((r, i) => {
    const sweep = (r.value / total) * Math.PI * 2, a0 = angle, a1 = angle + sweep, big = sweep > Math.PI ? 1 : 0, mid = (a0 + a1) / 2;
    angle = a1;
    const whole = rows.length === 1, d2 = whole ? `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}Z${hole ? `M0 ${-hole}A${hole} ${hole} 0 1 0 0 ${hole}A${hole} ${hole} 0 1 0 0 ${-hole}Z` : ''}` : `M${at(a0, R)}A${R} ${R} 0 ${big} 1 ${at(a1, R)}L${at(a1, hole)}${hole ? `A${hole} ${hole} 0 ${big} 0 ${at(a0, hole)}` : ''}Z`;
    const els = [path(d2, { fill: colour(r, i), stroke: t.paper, sw: whole ? 0 : 3 })], rr = hole ? (R + hole) / 2 : R * 0.66, room = small ? 0.11 : 0.055;
    const plain = pct(r.value), fits = !hole || !already || (!stage && widthOf(plain, small ? 12 : 15, 720) + 12 <= R - hole); // the list says it as well
    if (r.value / total >= room && !(whole && hole) && fits) els.push(text(plain, Math.sin(mid) * rr, -Math.cos(mid) * rr, small ? 12 : 15, { b: 720, fill: r.color === 'grey' ? t.ink : t.on(r.color ?? i) }));
    scene.item(`s:${r.label}`, { x: R, y: R, enter: 'pop', tip: `${r.label}: ${d.show(r.value)}${already ? '' : ` (${pct(r.value)})`}` }, els);
  });
  if (donut && !already) {
    const [name, given] = d.about.total ? (([a, b]) => (b ? [a, b] : readNumber(a) ? ['Total', a] : [a, null]))(pair(d.about.total)) : ['Total', null];
    const big = given || d.show(total), size = Math.min(small ? 22 : 32, ((hole * 1.55) / widthOf(big, 10, 720)) * 10);
    scene.item('total', { x: R, y: R }, [text(big, 0, small ? -5 : -7, size, { b: 720, fill: t.ink }), text(ellipsis(name, hole * 1.5, small ? 11.5 : 13.5, 600), 0, small ? 13 : 19, small ? 11.5 : 13.5, { b: 600, fill: t.soft })]);
  }
  if (donut && already && !small) {
    // The ring would be empty: the largest share is what one looks for first.
    const top = rows.reduce((a, r) => (r.value > a.value ? r : a));
    scene.item('total', { x: R, y: R }, [text(pct(top.value), 0, -7, Math.min(34, ((hole * 1.5) / widthOf(pct(top.value), 10, 720)) * 10), { b: 720, fill: t.ink }), text(ellipsis(top.label, hole * 1.5, 13.5, 600), 0, 19, 13.5, { b: 600, fill: t.soft })]);
  }
  const step = small ? 25 : stage ? 46 : 34, max = width ? Math.max(90, width - R * 2 - 34 - (already ? 48 : 60)) : stage ? 300 : 230, size = small ? 13 : stage ? 19 : 15;
  const names = rows.map((r) => wrap(r.label, { max, size, weight: 640, lines: 2 })), gaps = names.map((b) => Math.max(step, b.h + 10));
  const wide = Math.max(...names.map((b) => b.w)), h = gaps.reduce((a, b) => a + b, 0), numbers = Math.max(...rows.map((r) => widthOf(already ? pct(r.value) : d.show(r.value), size, 720)));
  const y0 = Math.max(0, R - h / 2), x = R * 2 + (small ? 24 : 44);
  let y = y0;
  rows.forEach((r, i) => {
    scene.item(`k:${r.label}`, { x, y: y + gaps[i] / 2 }, [rect(0, -6, 12, 12, 4, { fill: colour(r, i) }), ...words(names[i], 22, 0, { a: 'start', fill: t.ink }), text(already ? pct(r.value) : d.show(r.value), 22 + wide + 20 + numbers, 0, size, { a: 'end', b: 720, fill: t.ink })]);
    y += gaps[i];
  });
  if (h > R * 2) scene.items.filter((it) => /^(?:s:|total)/.test(it.id)).forEach((it) => (it.y += h / 2 - R));
  return { ...d.about, title: head.title, w: x + 22 + wide + 20 + numbers, h: Math.max(R * 2, h) };
}

// A written hyphen before a number is said with the real minus, as the bars do.
const minus = (v) => String(v ?? '').replace(/(^|\s)[-–]\s?(?=\D{0,3}\d)/g, '$1−');

/** The straight line that lies closest to all points, or null where they show none: too few of them, or no clear lean. */
function trendOf(xs, ys) {
  const n = xs.length, mean = (v) => v.reduce((a, b) => a + b, 0) / n, mx = mean(xs), my = mean(ys);
  const xy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), xx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), yy = ys.reduce((a, y) => a + (y - my) ** 2, 0);
  if (n < 6 || !xx || !yy || xy ** 2 / (xx * yy) < 0.45) return null;
  return { at: (x) => my + (xy / xx) * (x - mx) };
}

/** Points in a field between two scales. */
function scatter(scene, lines, head, problems, { width = 0 } = {}) {
  const t = scene.theme, d = readData(lines, problems, { pairs: true });
  const rows = d.rows.filter((r) => r.v.length >= 2 && r.v[0] !== null && r.v[1] !== null);
  if (!rows.length) throw new Error('a scatter chart needs lines with two numbers, such as "| Berlin: 18, 42", and "| x: Price", "| y: Rating"');
  if (rows.length > 150) (rows.length = 150), problems.push('only the first 150 points fit');
  const W = width || 720, H = 400, xs = rows.map((r) => r.v[0]), ys = rows.map((r) => r.v[1]), z = rows.map((r) => r.v[2]).filter((v) => v > 0);
  const range = (v) => {
    const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo || Math.abs(hi) || 1) * 0.06;
    return [lo >= 0 && lo < hi * 0.3 ? 0 : lo - pad, hi + pad];
  };
  const [x0, x1] = range(xs), [y0, y1] = range(ys), plain = style([]);
  // Two numbers of different kinds: each axis is written like its own.
  const own = (i) => {
    const from = rows.map((r) => r.from[i]), show = style(from), long = unitOf(from)?.after.length > 4;
    return (v, o) => show(v, { ...o, plain: long && !!o?.free }); // a long unit takes too much room beside a scale
  };
  const showX = own(0), showY = own(1), left = gutter(y0, y1, showY), w = W - left - 14;
  const groups = [...new Set(rows.map((r) => r.group))], hue = (r) => r.color ?? r.group?.color ?? (groups.length > 1 ? groups.indexOf(r.group) : 0);
  let top = 0;
  if (groups.length > 1) top = legend(scene, groups.map((g) => g?.label || 'Others'), groups.map((g, i) => t.colour(g?.color ?? i)), { max: W }) + 12;
  if (d.about.y) top += 24;
  const mark = scene.items.length, { Y } = grid(scene, { lo: y0, hi: y1, x: left, w, h: H, show: showY });
  const tx = ticks(x0, x1, 6), X = (v) => left + ((v - tx[0]) / (tx.at(-1) - tx[0])) * w;
  scene.item('ticks', { x: 0, y: H + 18 }, tx.map((v) => text(showX(v, scaled(tx)), X(v), 0, 12.5, { b: 520, fill: t.soft })));
  const big = Math.max(...z, 0), r = (p) => (z.length ? 6 + 20 * Math.sqrt(Math.max(p.v[2] || 0, 0) / big) : rows.length > 60 ? 4.5 : 7);
  const pts = rows.map((p) => ({ x: X(p.v[0]), y: Y(p.v[1]), r: r(p), m: p.label && rows.length <= 26 ? wrap(p.label, { max: 130, size: 13, weight: 600, lines: 2 }) : null }));
  const spots = labelSpots(pts.map((p) => ({ ...p, w: p.m?.w || 0, h: p.m?.h || 0 })), { x: left + 4, y: -4, w: w + 10, h: H });
  const lean = groups.length > 1 ? null : trendOf(xs, ys);
  if (lean) {
    // Only as far as there are points: beyond them nobody has measured.
    const from = Math.min(...xs), to = Math.max(...xs), Yin = (v) => Y(Math.max(y0, Math.min(y1, v)));
    scene.item('trend', { enter: 'draw' }, [path(`M${n1(X(from))} ${n1(Yin(lean.at(from)))}L${n1(X(to))} ${n1(Yin(lean.at(to)))}`, { stroke: t.mix(t.paper, t.colour(hue(rows[0])), 0.42), sw: 2.4 })]);
  }
  rows.forEach((p, i) => scene.item(`p:${p.label || i}`, { x: pts[i].x, y: pts[i].y, enter: 'pop', tip: `${p.label ? `${p.label}\n` : ''}${d.about.x || 'x'}: ${showX(p.v[0])}\n${d.about.y || 'y'}: ${showY(p.v[1])}` }, [circle(0, 0, pts[i].r, { fill: t.colour(hue(p)), stroke: t.paper, sw: 2, ...(z.length ? { o: 0.82 } : {}) })]));
  rows.forEach((p, i) => {
    const s = spots[i];
    if (pts[i].m) scene.item(`n:${p.label}`, { x: s.a === 'start' ? s.x : s.a === 'end' ? s.x + s.w : s.x + s.w / 2, y: s.y + s.h / 2 }, words(pts[i].m, 0, 0, { a: s.a, fill: t.ink }));
  });
  scales(scene, d.about, { x: left, w, y: H + 42, top: -20 });
  scene.shift(0, top + 6, mark);
  return { ...d.about, title: head.title, w: W, h: top + 6 + H + (d.about.x ? 50 : 26), plain };
}

/** "Read 24 books: 18" is 18 of 24: the goal stands in the name. */
function aimIn(name, a) {
  const all = (name.match(/[$€£]?\d[\d.,]*(?:\s?[km]\b)?/gi) || []).map((s) => readNumber(s)).filter((q) => q && q.value > 0 && !(Number.isInteger(q.value) && q.value > 1900 && q.value < 2100));
  return all.length === 1 && a.value <= all[0].value * 1.5 ? all[0] : null;
}

/** How far things are: "Swim: 60%", "Books: 7 of 12". */
function progress(scene, lines, head, problems, { width = 0, small = false } = {}) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['goal', 'target'] }), all = [];
  for (const { text: line } of rows) {
    let [name, rest] = pair(line.replace(/\s\|\s/, ': '));
    if (rest === null) {
      const some = /^(.*?\S)\s+(\S*\d[\d.,]*\S*\s*(?:\/|of|out of)\s*\S*\d.*)$/i.exec(line), [v] = fasten([valueRow(line)], 1);
      if (some) [, name, rest] = some;
      else if (v.name) (name = v.name), (rest = v.cells.join(' '));
    }
    const end = item(rest || ''), it = item(name), m = /^(.*?\d.*?)\s*(?:\/|\bof\b|\bout of\b)\s*(.*\d.*)$/i.exec(end.label);
    it.icon ||= end.icon;
    it.color ??= end.color;
    const a = readNumber(m ? m[1] : end.label), aim = !m && a && a.after !== '%' ? goalOf(about) || aimIn(it.label, a) : null, b = m ? readNumber(m[2]) : aim || (a && (a.after === '%' || a.value <= 100) ? { value: 100 } : null);
    if (!a || !b?.value) {
      problems.push(a ? `"${line.slice(0, 50)}" does not say of how much, such as "7 of 12"` : `"${line.slice(0, 50)}" needs a number, such as "60%" or "7 of 12"`);
      continue;
    }
    const share = a.value / b.value, whole = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
    // The minus of the bars, not a hyphen.
    all.push({ ...it, share, say: minus(m ? `${m[1].trim()} of ${m[2].trim()}` : aim ? `${a.before}${whole(a.value)} of ${a.before}${whole(b.value)}` : `${Math.round(share * 100)}%`) });
  }
  if (!all.length) throw new Error('progress needs lines such as "| Swimming: 60%" or "| Books: 7 of 12"');
  if (all.length > 14) all.length = 14;
  const W = width || 560, step = small ? 48 : 58;
  all.forEach((p, i) => {
    const hue = p.color ?? 0, y = i * step, w = Math.max(p.share > 0 ? 12 : 0, Math.min(1, p.share) * W), dx = p.icon ? 28 : 0;
    scene.item(`n:${p.label}`, { x: 0, y: y + 10 }, [p.icon && plates().small(scene, p.icon, 10, 0, 26, hue), text(ellipsis(p.label, W - 130 - dx, small ? 14 : 15.5, 640), dx, 0, small ? 14 : 15.5, { a: 'start', b: 640, fill: t.ink }), text(p.say, W, 0, small ? 14 : 15.5, { a: 'end', b: 720, fill: p.share >= 1 ? t.good : t.ink })]);
    scene.item(`t:${p.label}`, { x: 0, y: y + 32 }, [rect(0, -6, W, 12, 6, { fill: t.tint(hue, 1.4) })]);
    scene.item(`b:${p.label}`, { x: 0, y: y + 32, enter: 'right', tip: `${p.label}: ${p.say}` }, [rect(0, -6, w, 12, 6, { fill: p.share >= 1 ? t.colour('green') : t.colour(hue) })]);
  });
  return { ...about, title: head.title, w: W, h: all.length * step - (step - 40) };
}

// Figures that are more than one number: "1 in 3", "2 out of 5", "7-9", "#1", "3x", "24/7".
const UNIT = String.raw`(?:\s?(?:%|°\w?|[kmbt]n?\b|(?:million|billion|trillion|thousand)\b))?`, COUNT = String.raw`[^\w\s]{0,3}\d[\d.,]*${UNIT}`;
const SEVERAL = String.raw`(?:\d[\d.,]*\s(?:in|of|out of)\s(?:every\s)?\d[\d.,]*|(?!(?:1[5-9]|20)\d\d\s?[-–])${COUNT}\s?(?:[-–]|to\s)\s?${COUNT}|\d+\/\d+|#\d+|\d[\d.,]*\s?[x×])`;
const TOLD = new RegExp(`^${SEVERAL}$`, 'i'), FIGURE = new RegExp(`^(${SEVERAL}|${COUNT}\\+?)(?!\\S)[,:]?\\s+(.+)$`, 'i');
const nicely = (v) => v.replace(/(\d\S*)\s?(?:-|–|to\s)\s?(?=\D?\d)/i, '$1–').replace(/(\d)\s?x$/i, '$1×');

/** Reads "Revenue: $1.2M, +12%, 3 4 6 9 (since May)". */
function readFigure(line) {
  let [name, rest] = pair(line);
  if (rest === null) {
    // "2.25B cups a day"
    const it = item(line), m = FIGURE.exec(it.label);
    if (!m) return null;
    return { label: m[2], value: nicely(m[1]), icon: it.icon, color: it.color, trend: [], sub: it.sub };
  }
  // "71%: covered by water" is the same figure, said the other way round.
  if (/^\D{0,2}\d/.test(name) && /[%°]|\d\D*$/.test(name) && !/\d/.test(rest) && !/^\d{4}$/.test(name)) [name, rest] = [rest, name];
  const it = item(name), end = item(rest), bits = list(end.label.replace(/^([^,(]*\d[^,(]*?)\s*\(([+−–-][^(),]*\d[^(),]*)\)(?=,|$)/, '$1, $2')), value = bits.shift() || '';
  const out = { label: it.label, value: TOLD.test(value) ? nicely(value) : value, icon: it.icon || end.icon, color: it.color ?? end.color, sub: end.sub || it.sub, delta: '', trend: [] };
  // "Revenue: 1234567 (+12%)": what stands in brackets is the change as well.
  const change = /^([+−–↑↓▲▼-]\s?\D{0,3}\d(?:.{0,10}$|[^\s,]*))(?:[\s,]+(.*))?$/.exec(out.sub || '');
  if (change) bits.push(change[1]), (out.sub = change[2]);
  if (/^[^\d.,]{0,3}\d{5,}(?:\.\d+)?\D{0,12}$/.test(out.value)) out.value = out.value.replace(/\d+/, (n) => BigInt(n).toLocaleString('en-US')); // whole digits: a long number keeps its last ones
  for (const b of bits) {
    const numbers = b.split(/[\s;/]+/).map((v) => readNumber(v)?.value);
    if (/^[+−–↑↓▲▼-]/.test(b) && !out.delta) out.delta = b.replace(/^[↑▲]\s*/, '+').replace(/^[↓▼–−-]\s*/, '−');
    else if (numbers.length > 2 && numbers.every((v) => v !== undefined)) out.trend = numbers;
    else if (readNumber(b) && bits.length > 3) out.trend.push(readNumber(b).value);
    else out.sub = out.sub ? `${out.sub}, ${b}` : b;
  }
  return out;
}

// Of these, less is better.
const LESS = /churn|cost|expens|spend|bounce|complain|error|bug|ticket|wait|delay|defect|downtime|debt|loss|emission|crash|late|overdue|absen|risk|sick|refund|^returns$/i;

/** Large figures on cards. */
function tiles(scene, all, { width, cols, plain = false, gap = 14 }) {
  const t = scene.theme, w = (width - gap * (cols - 1)) / cols, rest = all.length % cols, full = all.length - rest;
  const m = all.map((f) => ({ f, label: wrap(f.label, { max: w - 40, size: 14, weight: 600, lines: 2 }), sub: f.sub ? wrap(f.sub, { max: w - 40, size: 12.5, weight: 520, lines: 2 }) : null }));
  const labels = Math.max(...m.map((q) => q.label.h)), some = (key) => m.some((q) => (key === 'sub' ? q.sub : key === 'trend' ? q.f.trend.length > 1 : q.f[key]));
  const icons = m.some((q) => q.f.icon) ? 48 : 0, trend = some('trend') ? 46 : 0, line = some('delta') || some('sub') ? 26 : 0, subs = Math.max(0, ...m.map((q) => q.sub?.h || 0)), under = some('delta') && some('sub') ? 24 + subs : some('sub') ? subs + 6 : line;
  const size = Math.min(34, ...m.map((q) => ((w - 36) / widthOf(q.f.value || '0', 10, 720)) * 10)), h = 18 + icons + size * 1.15 + 6 + labels + under + trend + 16;
  m.forEach((q, i) => {
    // A last row that is not full shares the width, so that no corner stays empty.
    const { f } = q, hue = f.color ?? (icons || plain ? i : 0), own = i >= full ? (width - gap * (rest - 1)) / rest : w, x = (i % cols) * (own + gap), y = Math.floor(i / cols) * (h + gap);
    let at = 18;
    const els = [rect(0, 0, own, h, 18, { fill: icons || plain ? t.tint(hue, 0.85) : t.card })];
    if (icons) {
      if (f.icon) els.push(...plates().badge(scene, f.icon, 38, at + 20, 42, hue));
      at += icons;
    }
    els.push(text(minus(f.value), 18, at + size * 0.55, size, { a: 'start', b: 720, fill: t.ink }));
    at += size * 1.15 + 6;
    els.push(...words(q.label, 18, at + q.label.h / 2, { a: 'start', fill: t.soft }));
    at += labels + 6;
    if (f.delta) {
      // On a pill, so that good and bad news stand out before anything is read. No change is neither.
      const same = readNumber(f.delta.replace('−', '-'))?.value === 0, said = f.delta.replace(/^[+−]\s*/, ''), down = f.delta.startsWith('−'), c = same ? t.soft : down === LESS.test(f.label) ? t.good : t.bad, dx = same ? 0 : 14, dw = widthOf(said, 13.5, 680);
      els.push(rect(18, at - 2, dw + dx + 18, 23, 11.5, { fill: t.mix(t.card, c, 0.14) }), !same && path(down ? `M27 ${n1(at + 6.5)}l4 5.8l4 -5.8Z` : `M27 ${n1(at + 12.3)}l4 -5.8l4 5.8Z`, { fill: c, stroke: c, sw: 1.6 }), text(said, 27 + dx, at + 9.5, 13.5, { a: 'start', b: 680, fill: c }));
      if (q.sub && q.sub.lines.length === 1 && 46 + dx + dw + q.sub.w < own - 14 && under > 24) els.push(text(q.sub.lines[0], 44 + dx + dw, at + 9.5, 12.5, { a: 'start', b: 520, fill: t.soft })), (q.said = true);
      at += 24;
    }
    if (q.sub && !q.said) els.push(...words(q.sub, 18, at + q.sub.h / 2, { a: 'start', fill: t.soft }));
    if (f.trend.length > 1) {
      const lo = Math.min(...f.trend), hi = Math.max(...f.trend), y0 = h - 16, pts = f.trend.map((v, k) => [18 + (k / (f.trend.length - 1)) * (own - 42), y0 - 4 - ((v - lo) / (hi - lo || 1)) * 30]);
      els.push(path(`${curve(pts)}L${n1(pts.at(-1)[0])} ${n1(y0 + 2)}L18 ${n1(y0 + 2)}Z`, { fill: t.tint(hue, 1.5) }), path(curve(pts), { stroke: t.colour(hue), sw: 2.4 }), circle(...pts.at(-1), 4, { fill: t.colour(hue), stroke: t.card, sw: 2 }));
    }
    scene.item(`k:${f.label}`, { x, y, enter: 'pop' }, els);
  });
  return Math.ceil(all.length / cols) * (h + gap) - gap;
}

function kpi(scene, lines, head, problems, { width = 0 } = {}) {
  const { about, rows } = body(lines);
  const all = [];
  for (const { text: line } of rows) {
    const [v] = fasten([valueRow(line)], 1); // "Revenue $1.2M"
    const f = readFigure(line.replace(/\s\|\s/g, (m, i, s) => (s.slice(0, i).includes(':') || s.slice(0, i).includes(' | ') ? ', ' : ': '))) || (v.name && readNumber(v.cells[0]) && readFigure(`${v.name}: ${v.cells[0]}`));
    if (f?.value) all.push(f);
    else problems.push(`"${line.slice(0, 50)}" has no figure, such as "Revenue: $1.2M"`);
  }
  if (!all.length) throw new Error('tiles need lines such as "| Revenue: $1.2M, +12%, 3 4 6 9"');
  if (all.length > 12) (all.length = 12), problems.push('only the first 12 figures fit');
  const n = all.length, cols = n <= 4 ? n : n === 5 || n === 6 || n === 9 ? 3 : 4, w = width || Math.max(cols * 214 - 14, 300);
  return { ...about, title: head.title, w, h: tiles(scene, all, { width: w, cols }) };
}

module.exports = { bars, line, pie, scatter, progress, kpi, tiles, readFigure, TOLD, readData, keyOf, grid, below, bar, scales };
