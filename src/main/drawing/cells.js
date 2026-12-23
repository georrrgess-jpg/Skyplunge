'use strict';
// Many numbers at once: a field of coloured squares, a year of days, and rows with a small line each.
const { readData } = require('./charts');
const { body, item, pair, list } = require('./parse');
const { readDate } = require('./dates');
const { readNumber, style, tidy, widthOf } = require('./text');
const { small } = require('./plates');
const { better, rect, path, circle, text, words, wrap, icon } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** From pale to full, or in two colours on both sides of zero. @returns { of(value), scale: [colours], lo, hi } */
function shades(t, values, hue = 0) {
  const lo = Math.min(...values), hi = Math.max(...values), two = lo < 0 && hi > 0, far = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
  const base = t.colour(hue), dark = t.dark ? t.mix(base, '#ffffff', 0.12) : t.mix(base, '#1a1030', 0.28);
  const up = (k) => (k < 0.6 ? t.mix(t.mix(t.paper, base, t.dark ? 0.16 : 0.1), base, k / 0.6) : t.mix(base, dark, (k - 0.6) / 0.4));
  const down = (k) => t.mix(t.mix(t.paper, t.colour('blue'), t.dark ? 0.16 : 0.1), t.colour('blue'), k);
  const of = (v) => (two ? (v < 0 ? down(-v / far) : up(v / far)) : up(hi === lo ? 0.5 : (v - lo) / (hi - lo)));
  const steps = [0, 0.25, 0.5, 0.75, 1];
  return { of, lo, hi, scale: steps.map((k) => of(two ? -far + k * 2 * far : lo + k * (hi - lo))), ends: two ? [-far, far] : [lo, hi] };
}
const reads = (t, back) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(back.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#231a3b' : '#ffffff'; };

function key(scene, s, show, x, y) {
  const t = scene.theme, a = show(s.ends[0]), w = widthOf(a, 12.5, 650);
  scene.item('scale', { x, y }, [text(a, 0, 0, 12.5, { a: 'start', b: 650, fill: t.soft }), ...s.scale.map((c, i) => rect(w + 10 + i * 21, -7, 18, 14, 4, { fill: c })), text(show(s.ends[1]), w + 10 + 5 * 21 + 6, 0, 12.5, { a: 'start', b: 650, fill: t.soft })]);
}

/** Days in weeks, Monday on top, a month's name above its first week. */
function calendar(scene, days, show, about, headline) {
  const t = scene.theme, lo = Math.min(...days.map((d) => d.day)), hi = Math.max(...days.map((d) => d.day)), monday = (d) => d - ((d + 3) % 7);
  const weeks = (monday(hi) - monday(lo)) / 7 + 1, size = weeks <= 10 ? 38 : weeks <= 20 ? 28 : weeks <= 30 ? 22 : 15, gap = size > 20 ? 5 : 3, step = size + gap, left = 40;
  const s = shades(t, days.map((d) => d.v), headline.color ?? 'teal'), at = new Map(days.map((d) => [d.day, d]));
  DAYS.forEach((n, i) => (size >= 22 || i % 2 === 0) && scene.item(`day:${n}`, { x: left - 9, y: 24 + i * step + size / 2 }, [text(n, 0, 0, Math.min(12.5, size * 0.72), { a: 'end', b: 650, fill: t.soft })]));
  let month = -1, free = 0;
  for (let w = 0; w < weeks; w++) {
    const x = left + w * step, first = monday(lo) + w * 7, m = new Date((first + 6) * 864e5).getUTCMonth();
    if (m !== month && x >= free) scene.item(`m:${w}`, { x, y: 9 }, [text(MONTHS[m], 0, 0, 12.5, { a: 'start', b: 750, fill: t.soft })]), (month = m), (free = x + 34);
    const els = [];
    for (let d = 0; d < 7; d++) {
      const day = first + d, hit = at.get(day);
      if (day < lo || day > hi) continue;
      els.push(rect(0, 24 + d * step, size, size, size * 0.24, { fill: hit ? s.of(hit.v) : t.card }));
      if (hit && size >= 38 && widthOf(show(hit.v, { compact: true }), 11.5, 750) < size - 4) els.push(text(show(hit.v, { compact: true }), size / 2, 24 + d * step + size / 2, 11.5, { b: 750, fill: reads(t, s.of(hit.v)) }));
    }
    scene.item(`w:${w}`, { x, y: 0, enter: 'fade' }, els);
  }
  // A day says what it is when the pointer lies on it.
  for (const d of days) scene.item(`d:${d.day}`, { x: left + ((monday(d.day) - monday(lo)) / 7) * step, y: 24 + ((d.day + 3) % 7) * step, tip: `${d.label}: ${show(d.v)}` }, [rect(0, 0, size, size, 4, { fill: t.paper, o: 0 })]);
  const h = 24 + 7 * step - gap;
  key(scene, s, show, left, h + 26);
  return { ...about, title: headline.title, w: Math.max(left + weeks * step - gap, 330), h: h + 34 };
}

/** Rows and columns of coloured squares: "series: Mon, Tue" and "9 am: 3, 5". */
function heat(scene, lines, headline, problems) {
  const t = scene.theme, d = readData(lines, problems, { most: 24 }), { series, about, show } = d;
  let { rows } = d;
  if (!rows.length) throw new Error('a heat map needs "| series: Mon, Tue, Wed" and lines such as "| 9 am: 3, 5, 8"; or lines such as "| 2026-03-01: 5" for a calendar');
  if (series.length === 1) {
    const days = rows.map((r) => ({ at: readDate(r.label), label: r.label, v: r.v[0] })).filter((r) => r.at?.day && r.v !== null).map((r) => ({ day: r.at.from, label: r.label, v: r.v }));
    if (days.length >= 7 && days.length >= rows.length * 0.8 && Math.max(...days.map((q) => q.day)) - Math.min(...days.map((q) => q.day)) < 380) return calendar(scene, days, show, about, headline);
  }
  if (rows.length > 26) (rows = rows.slice(0, 26)), problems.push('only the first 26 rows fit');
  const n = series.length, names = rows.map((r) => wrap(r.label, { max: 170, size: 14, weight: 750, lines: 2 })), left = Math.max(...names.map((m) => m.w)) + 16;
  const values = rows.flatMap((r) => r.v).filter((v) => v !== null), s = shades(t, values, headline.color ?? 0), told = Math.max(...values.map((v) => widthOf(show(v, { plain: true }), 13.5, 750)));
  const heads = series.map((q) => q.label), cw = Math.max(44, Math.min(112, Math.max(told + 18, 620 / n))), ch = Math.max(rows.length > 14 ? 26 : 38, ...names.map((m) => m.h + 6)), gap = 4;
  const top = Math.max(...heads.map((q) => wrap(q, { max: cw + 2, size: 13, weight: 750, lines: 2 }).h), 0) + 10;
  heads.forEach((q, i) => {
    const m = wrap(q, { max: cw + 2, size: 13, weight: 750, lines: 2 });
    scene.item(`x:${q}`, { x: left + i * (cw + gap) + cw / 2, y: top - 10 - m.h / 2 }, words(m, 0, 0, { fill: t.soft }));
  });
  const best = Math.max(...values);
  rows.forEach((r, j) => {
    const y = top + j * (ch + gap);
    scene.item(`y:${r.label}`, { x: left - 14, y: y + ch / 2 }, words(names[j], 0, 0, { a: 'end', fill: t.ink }));
    r.v.forEach((v, i) => {
      const back = v === null ? t.card : s.of(v), els = [rect(0, 0, cw, ch, 8, { fill: back })];
      if (v !== null && told < cw - 8) els.push(text(show(v, { plain: true }), cw / 2, ch / 2, 13.5, { b: v === best ? 850 : 700, fill: reads(t, back) }));
      if (v === null) els.push(text('–', cw / 2, ch / 2, 13.5, { b: 700, fill: t.grey }));
      scene.item(`c:${r.label}:${heads[i]}`, { x: left + i * (cw + gap), y, enter: 'fade', tip: `${[r.label, heads[i]].filter(Boolean).join(', ')}: ${v === null ? 'nothing' : show(v)}` }, els);
    });
  });
  const h = top + rows.length * (ch + gap) - gap, w = left + n * (cw + gap) - gap;
  key(scene, s, show, left, h + 26);
  return { ...about, title: headline.title, w: Math.max(w, left + 230), h: h + 34 };
}

/** A line for each thing: its name, how it went, where it stands now, and how far it has come. */
function sparks(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows: raw } = body(lines, { meta: ['x', 'series', 'labels'] }), rows = [];
  for (const { text: line } of raw) {
    const [name, rest] = pair(line.replace(/\s\|\s/g, (m, i, s) => (s.slice(0, i).includes(':') || s.slice(0, i).includes(' | ') ? ', ' : ': ')));
    const it = item(name), numbers = rest === null ? [] : list(rest).flatMap((c) => (readNumber(c) ? [readNumber(c)] : c.split(/\s+/).map(readNumber))).filter(Boolean);
    if (numbers.length < 2) problems.push(`"${line.slice(0, 50)}" needs several numbers in a row, such as "Revenue: 12, 14, 13, 18"`);
    else rows.push({ ...it, numbers, v: numbers.map((q) => q.value), show: style(numbers) });
  }
  if (!rows.length) throw new Error('this needs lines such as "| Revenue: 12, 14, 13, 18"');
  if (rows.length > 14) (rows.length = 14), problems.push('only the first 14 rows fit');
  const names = rows.map((r) => wrap(r.label, { max: 220, size: 15.5, weight: 800, lines: 2 })), signs = rows.some((r) => r.icon) ? 40 : 0;
  const left = signs + Math.max(...names.map((m) => m.w)) + 26, L = 250, now = Math.max(...rows.map((r) => widthOf(r.show(r.v.at(-1)), 21, 850))), x2 = left + L + 26, W = x2 + now + 24 + 86, h = 62;
  rows.forEach((r, i) => {
    const y = i * h, lo = Math.min(...r.v), hi = Math.max(...r.v), hue = r.color ?? i % 8, c = t.colour(hue), cy = h / 2;
    const pts = r.v.map((v, k) => [left + (k / (r.v.length - 1)) * L, cy + 15 - ((v - lo) / (hi - lo || 1)) * 30]);
    const line = pts.map((p, k) => `${k ? 'L' : 'M'}${n1(p[0])} ${n1(p[1])}`).join('');
    const from = r.v[0], change = from ? ((r.v.at(-1) - from) / Math.abs(from)) * 100 : null, flat = change === null || Math.abs(change) < 0.5, good = better(r.label, change);
    const said = change === null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change) >= 1000 ? `${tidy(Math.round(Math.abs(change) / 100), { compact: true })}x` : `${Number(Math.abs(change).toFixed(Math.abs(change) < 10 ? 1 : 0))}%`}`, cw = widthOf(said, 13.5, 800) + 20;
    const chip = flat || good === null ? t.soft : good ? t.good : t.bad;
    scene.item(`r:${r.label}`, { x: 0, y, enter: 'up' }, [i ? path(`M0 0H${n1(W)}`, { stroke: t.line, sw: 1.3 }) : null, signs && r.icon ? small(scene, r.icon, 14, cy, 32, hue) : null, ...words(names[i], signs, cy, { a: 'start', fill: t.ink })].filter(Boolean));
    scene.item(`a:${r.label}`, { x: 0, y, enter: 'fade' }, [path(`${line}L${n1(left + L)} ${cy + 21}L${n1(left)} ${cy + 21}Z`, { fill: scene.gradient(`spark${i}`, [t.mix(t.paper, c, 0.32), t.mix(t.paper, c, 0.02)], { x2: 0, y2: 1 }) })]);
    scene.item(`s:${r.label}`, { x: 0, y, enter: 'draw' }, [path(line, { stroke: c, sw: 2.6 }), circle(...pts.at(-1), 4.6, { fill: c, stroke: t.paper, sw: 2 })]);
    scene.item(`v:${r.label}`, { x: x2, y: y + cy, tip: `${r.label}: from ${r.show(from)} to ${r.show(r.v.at(-1))}, lowest ${r.show(lo)}, highest ${r.show(hi)}` }, [text(r.show(r.v.at(-1)), 0, 0, 21, { a: 'start', b: 850, fill: t.ink }), rect(W - x2 - cw, -13, cw, 26, 13, { fill: t.mix(t.paper, chip, t.dark ? 0.24 : 0.12) }), text(said, W - x2 - cw / 2, 0, 13.5, { b: 800, fill: chip })]);
  });
  return { ...about, title: headline.title, w: W, h: rows.length * h };
}

module.exports = { heat, sparks };
