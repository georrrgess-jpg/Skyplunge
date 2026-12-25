'use strict';
// Things that follow each other: steps, cycles, timelines, levels, messages and plans.
const { body, item, arrows, pair, keyOf, strip, entries, list } = require('./parse');
const { guessPic: guessIcon, pictureOf } = require('./pics');
const { small } = require('./plates');
const { readNumber, style, unitOf } = require('./text');
const { momentOf } = require('./dates');
const { ramp, sheen, icon, arrow, head, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const need = (list, least, message) => {
  if (list.length < least) throw new Error(message);
  return list;
};
const white = '#ffffff';
const n1 = (v) => Number(v.toFixed(1));

/** A picture each, or a number each: a mixture looks like a mistake. */
function marks(list, world) {
  const found = list.map((e) => e.icon || guessIcon(e.label, world) || guessIcon(e.sub || '', world)), some = found.filter(Boolean);
  const all = list.some((e) => e.icon) || (some.length * 2 >= list.length && new Set(some).size * 2 > list.length);
  return list.map((e, i) => (all ? { icon: found[i] || pictureOf(e.label, null, world) } : { number: String(i + 1) }));
}
const mark = (m, x, y, size, colour) => (m.icon ? icon(m.icon, x, y, size, colour, { sw: 2 }) : text(m.number, x, y, size * 0.86, { b: 720, fill: colour }));

/** A picture on a light ground, as it would be lost on a strong colour, or a number. */
const held = (scene, m, x, y, hue) => (m.icon ? [circle(x, y, 21, { fill: scene.theme.raised }), small(scene, m.icon, x, y, 32, hue)] : [mark(m, x, y, 25, white)]);

/** A process: round marks in a row, joined by arrows, with words below. */
function steps(scene, lines, headline, problems, { width = 0 } = {}) {
  const t = scene.theme, { about, list: all } = entries(lines, { most: 12 }, problems);
  need(all, 2, 'steps need lines such as "| Harvest: pick the ripe cherries"');
  const n = all.length, cols = n <= 5 ? n : n <= 8 ? Math.ceil(n / 2) : Math.ceil(n / 3) < 4 ? 4 : Math.ceil(n / 3);
  const pitch = width ? width / cols : cols <= 3 ? 216 : cols === 4 ? 200 : 182;
  const sign = marks(all, t.world), R = sign[0].icon ? 40 : 28;
  const cells = all.map((e) => ({ e, title: wrap(e.label, { max: pitch - 22, size: 16, weight: 680, lines: 3 }), sub: e.sub ? wrap(e.sub, { max: pitch - 26, size: 13.5, weight: 520, lines: 5 }) : null }));
  let y = 0;
  for (let from = 0; from < n; from += cols) {
    const row = cells.slice(from, from + cols);
    row.forEach((c, k) => {
      const i = from + k, x = pitch * k + pitch / 2, hue = c.e.color ?? ramp(t, i, n), cy = y + R;
      if (k + 1 < row.length) scene.item(`e:${i}`, { x, y: cy, enter: 'draw' }, arrow([[R + 9, 0], [pitch - R - 7, 0]], t.edge, { off: 0 })), scene.moves(`e:${i}`, `M${R + 6} 0H${pitch - R - 6}`, { from: `s:${i}`, to: `s:${i + 1}`, at: i });
      scene.item(`s:${i}`, { x, y: cy, enter: 'pop' }, [circle(0, 3, R + 2, { fill: t.shade, o: t.dark ? 0.3 : 0.07 }), ...(sign[i].icon ? [circle(0, 0, R, { fill: t.tint(hue, 1.6), stroke: t.rim(hue), sw: 1.8 }), small(scene, sign[i].icon, 0, 0, R * 1.5, hue)] : [circle(0, 0, R, { fill: sheen(scene, hue) }), circle(0, 0, R + 5, { fill: 'none', stroke: t.tint(hue, 1.6), sw: 3 }), mark(sign[i], 0, 0, 26, white)])]);
      const top = y + R * 2 + 17;
      scene.item(`t:${i}`, { x, y: top }, [...words(c.title, 0, c.title.h / 2, { fill: t.ink }), ...(c.sub ? words(c.sub, 0, c.title.h + 5 + c.sub.h / 2, { fill: t.soft }) : [])]);
    });
    y += R * 2 + 17 + Math.max(...row.map((c) => c.title.h + (c.sub ? c.sub.h + 5 : 0))) + 36;
  }
  return { ...about, title: headline.title, w: pitch * cols, h: y - 36 };
}

/** A ring of arrows with the subject in the middle. */
function cycle(scene, lines, headline, problems) {
  const t = scene.theme, { about, list: all } = entries(lines, { most: 10 }, problems);
  need(all, 2, 'a cycle needs lines such as "| Plan: decide what to do"');
  // "Plan -> Do -> Check -> Plan" closes by itself.
  if (all.length > 2 && keyOf(all[0].label) === keyOf(all.at(-1).label)) all.pop();
  const n = all.length, sign = marks(all, t.world), T = 54, R = Math.max(122, 34 + n * 21), full = Math.PI * 2;
  const parts = all.map((e, i) => {
    const mid = -Math.PI / 2 + (full * i) / n, c = Math.cos(mid), s = Math.sin(mid);
    const side = n === 2 ? 0 : Math.abs(c) < 0.25 ? 0 : Math.sign(c);
    return { e, i, mid, c, s, side, title: wrap(e.label, { max: side ? 170 : 230, size: 16.5, weight: 680, lines: 3 }), sub: e.sub ? wrap(e.sub, { max: side ? 190 : 260, size: 13.5, weight: 520, lines: 4 }) : null };
  });
  for (const p of parts) {
    p.w = Math.max(p.title.w, p.sub?.w || 0);
    p.h = p.title.h + (p.sub ? p.sub.h + 3 : 0);
    const far = R + T / 2 + (p.side ? 18 : 14);
    // Outwards until the whole block stands clear of the ring, not just its middle.
    for (let d = far; ; d += 3) {
      p.x = p.c * d;
      p.y = p.side ? p.s * d : p.s * (d + p.h / 2);
      const x0 = p.side > 0 ? p.x : p.side ? p.x - p.w : p.x - p.w / 2;
      if (Math.hypot(Math.max(x0, Math.min(0, x0 + p.w)), Math.max(p.y - p.h / 2, Math.min(0, p.y + p.h / 2))) >= far - 5) break;
    }
  }
  const l = Math.min(-R - T / 2, ...parts.map((p) => (p.side < 0 ? p.x - p.w : p.side ? 0 : p.x - p.w / 2))), r = Math.max(R + T / 2, ...parts.map((p) => (p.side > 0 ? p.x + p.w : p.side ? 0 : p.x + p.w / 2)));
  const half = Math.max(-l, r), top = Math.min(-R - T / 2, ...parts.map((p) => p.y - p.h / 2)), bottom = Math.max(R + T / 2, ...parts.map((p) => p.y + p.h / 2));
  const at = (a, d) => `${(Math.cos(a) * d).toFixed(2)} ${(Math.sin(a) * d).toFixed(2)}`;
  for (const p of parts) {
    const hue = p.e.color ?? p.i, gap = 5 / R, tip = 17 / R, a0 = p.mid - Math.PI / n + gap / 2 - tip / 2, a1 = p.mid + Math.PI / n - gap / 2 - tip / 2, o = R + T / 2, q = R - T / 2, big = a1 - a0 > Math.PI ? 1 : 0;
    const d = `M${at(a0, o)}A${o} ${o} 0 ${big} 1 ${at(a1, o)}L${at(a1 + tip, R)}L${at(a1, q)}A${q} ${q} 0 ${big} 0 ${at(a0, q)}L${at(a0 + tip, R)}Z`;
    scene.item(`s:${p.i}`, { x: half, y: -top, enter: 'pop' }, [path(d, { fill: sheen(scene, hue), stroke: t.chip(hue), sw: 3 }), ...held(scene, sign[p.i], Math.cos(p.mid + tip / 2) * R, Math.sin(p.mid + tip / 2) * R, hue)]);
    const a = p.side ? (p.side > 0 ? 'start' : 'end') : 'middle';
    scene.item(`t:${p.i}`, { x: half + p.x, y: p.y - top }, [...words(p.title, 0, -p.h / 2 + p.title.h / 2, { a, fill: t.ink }), ...(p.sub ? words(p.sub, 0, p.h / 2 - p.sub.h / 2, { a, fill: t.soft }) : [])]);
  }
  parts.forEach((p) => {
    const a = p.mid, b = p.mid + full / n;
    scene.moves(`s:${p.i}`, `M${at(a, R)}A${R} ${R} 0 ${n === 2 ? 1 : 0} 1 ${at(b, R)}`, { from: `s:${p.i}`, to: `s:${(p.i + 1) % n}`, at: p.i });
  });
  const inner = (R - T / 2) * 1.42, middle = headline.title && wrap(headline.title, { max: inner, size: 21, weight: 720, lines: 4, lead: 1.18 });
  const fits = middle && middle.lines.length <= 3 && !/…$/.test(middle.lines.at(-1)) && middle.h < inner;
  if (fits) scene.item('middle', { x: half, y: -top }, words(middle, 0, 0, { fill: t.ink }));
  return { ...about, title: fits ? '' : headline.title, w: half * 2, h: bottom - top };
}

/** What happened when: "2019: Founded (two people and a dog)". @returns [{ when, label, sub, icon, color }] */
function events(rows) {
  return rows.map((r) => {
    let [when, rest] = pair(r.text.replace(/\s\|\s/, ': '));
    if (rest === null) {
      const m = /^((?:c\.?\s*)?(?:\d{1,2}\s+)?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4]|early|mid|late)[a-z.]*[\s-]*)?(?:\d{1,2},?\s+)?\d{3,4}s?(?:\s*(?:BC|BCE|AD|CE))?)\s+[-–]?\s*(.+)$/i.exec(r.text);
      if (m) [, when, rest] = m;
    }
    const a = item(when), b = rest ? item(rest) : null;
    if (!b) return { when: '', label: a.label, sub: a.sub, icon: a.icon, color: a.color };
    let { label, sub } = b;
    const more = !sub && pair(label);
    if (more && more[1]) [label, sub] = more;
    return { when: a.label, label, sub, icon: b.icon || a.icon, color: b.color ?? a.color };
  }).filter((e) => e.label);
}

/**
 * Where the dates stand on a line that is as long as the time between them.
 * Those close together keep the room their words need, and one very long stretch does not leave the rest of the line empty: it is shown as a jump.
 * @returns { x: [...], jumps: Set of the stretches cut short } or null where the words are no dates, or all as far apart as if evenly spread
 */
function toScale(cells, turns, pitch, total) {
  const at = cells.map((c) => momentOf(c.e.when)), n = cells.length, apart = at.slice(1).map((v, i) => v - at[i]);
  if (at.includes(null) || apart.some((d) => d < 0) || Math.max(...apart) < Math.min(...apart) * 1.25) return null;
  const wide = (c) => Math.max(c.when.w, c.title.w, c.sub?.w || 0), most = pitch * 2.4;
  const room = (a, b) => (wide(cells[a]) + wide(cells[b])) / 2 + 20;
  const gaps = (k) => {
    const g = apart.map((d, i) => Math.min(most, Math.max(turns ? 62 : room(i, i + 1), d * k)));
    if (turns) for (let i = 0; i + 2 < n; i++) { const short = room(i, i + 2) - g[i] - g[i + 1]; if (short > 0) (g[i] += short / 2), (g[i + 1] += short / 2); }
    return g;
  };
  let lo = 0, hi = (most / Math.max(1, Math.min(...apart.filter(Boolean)))) * 2;
  for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; gaps(k).reduce((a, b) => a + b, 0) > total ? (hi = k) : (lo = k); }
  const g = gaps(lo), x = [0];
  g.forEach((v) => x.push(x.at(-1) + v));
  return { x, jumps: new Set(apart.flatMap((d, i) => (d * lo > most * 1.02 ? [i] : []))) };
}

function timeline(scene, lines, headline, problems, { width = 0 } = {}) {
  const t = scene.theme, { about, rows } = body(lines);
  let all = events(rows);
  need(all, 2, 'a timeline needs lines such as "| 2019: Founded (two people and a dog)"');
  if (all.length > 24) (all = all.slice(0, 24)), problems.push('only the first 24 dates fit');
  const n = all.length, longest = Math.max(...all.map((e) => (e.sub || '').length + e.label.length));
  if (n > 8 || (longest > 110 && n > 4)) {
    // Many dates run down the page.
    const wide = width || 620, left = Math.min(150, Math.max(...all.map((e) => widthOf(e.when, 16, 720)))) + 4;
    let y = 0;
    const spots = [];
    all.forEach((e, i) => {
      const hue = e.color ?? ramp(t, i, n), title = wrap(e.label, { max: wide - left - 56, size: 16, weight: 680, lines: 2 }), sub = e.sub ? wrap(e.sub, { max: wide - left - 56, size: 13.5, weight: 520, lines: 3 }) : null;
      const when = wrap(e.when, { max: 150, size: 16, weight: 720, lines: 2 }), h = Math.max(title.h + (sub ? sub.h + 3 : 0), when.h), cy = y + title.h / 2;
      spots.push(cy);
      scene.item(`d:${i}`, { x: left + 26, y: cy, enter: 'pop' }, [circle(0, 0, 9, { fill: t.chip(hue), stroke: t.paper, sw: 3 }), circle(0, 0, 3, { fill: white })]);
      scene.item(`t:${i}`, { x: 0, y }, [...words(when, left, when.h / 2 + (title.lines.length > 1 ? 0 : (title.h - Math.min(when.h, title.h)) / 2), { a: 'end', fill: t.word(hue) }), ...words(title, left + 52, title.h / 2, { a: 'start', fill: t.ink }), ...(sub ? words(sub, left + 52, title.h + 3 + sub.h / 2, { a: 'start', fill: t.soft }) : [])]);
      y += h + 22;
    });
    const line = scene.item('axis', { x: left + 26, y: 0, enter: 'draw' }, [path(`M0 ${spots[0]}V${spots.at(-1)}`, { stroke: t.line, sw: 4 })]);
    scene.items.unshift(scene.items.splice(scene.items.indexOf(line), 1)[0]);
    return { ...about, title: headline.title, w: wide, h: y - 22 };
  }
  // A few run across, their words by turns above and below where they are many.
  const turns = n > 4, pitch = width ? (width - (turns ? 60 : 0)) / n : turns ? Math.max(118, 146 - n * 3) : 208, max = turns ? Math.min(216, pitch * 1.72) : pitch - 22, pad = turns ? Math.max(0, max / 2 - pitch / 2) : 0;
  const cells = all.map((e, i) => {
    const up = turns && i % 2 === 1;
    const when = wrap(e.when, { max, size: 19, weight: 720, lines: 1 }), title = wrap(e.label, { max, size: 15.5, weight: 680, lines: 3 }), sub = e.sub ? wrap(e.sub, { max, size: 13, weight: 520, lines: 4 }) : null;
    return { e, i, up, when, title, sub, h: when.h * (e.when ? 1 : 0) + 3 + title.h + (sub ? sub.h + 3 : 0) };
  });
  const signs = marks(all, t.world), iconic = signs[0].icon || all.some((e) => e.icon);
  const above = Math.max(0, ...cells.filter((c) => c.up).map((c) => c.h)), stem = iconic ? 34 : turns ? 26 : 20, y = above ? above + stem + 8 : iconic ? 27 : 13;
  const scale = toScale(cells, turns, pitch, pitch * (n - 1) * (turns || width ? 1 : 1.2)), half = (c) => Math.max(32, c.when.w / 2, c.title.w / 2, (c.sub?.w || 0) / 2);
  const left = scale ? -Math.min(...cells.map((c) => scale.x[c.i] - half(c))) : 0, long = scale ? left + Math.max(...cells.map((c) => scale.x[c.i] + half(c))) : pitch * n + pad * 2, scaled = scale && !(width && long > width + 1);
  const xs = cells.map((c) => (scaled ? left + scale.x[c.i] : pad + pitch * (c.i + 0.5))), W = scaled ? long : pitch * n + pad * 2;
  const stroke = scene.gradient('time', [ramp(t, 0, 2), ramp(t, 1, 2)], { user: [xs[0], xs[n - 1]] }), whole = xs.slice(1).flatMap((x, i) => (scaled && scale.jumps.has(i) ? [] : [`M${n1(i ? xs[i] : xs[0] - 30)} 0H${n1(i === n - 2 ? x + 30 : x)}`]));
  scene.item('axis', { x: 0, y, enter: 'draw' }, [
    ...(whole.length ? [path(whole.join(''), { stroke, sw: 5 })] : []),
    ...(scaled ? [...scale.jumps].map((i) => path(`M${n1(xs[i] + 34)} 0H${n1(xs[i + 1] - 32)}`, { stroke, sw: 5, dash: '1 12' })) : []),
  ]);
  for (const c of cells) {
    const x = xs[c.i], hue = c.e.color ?? ramp(t, c.i, n), sign = signs[c.i].icon;
    if (turns) scene.item(`l:${c.i}`, { x, y, enter: 'draw' }, [path(`M0 0V${c.up ? -stem : stem}`, { stroke: t.axis, sw: 1.8 })]);
    scene.item(`d:${c.i}`, { x, y, enter: 'pop' }, sign ? [circle(0, 0, 25, { fill: t.tint(hue, 1.6), stroke: t.paper, sw: 4 }), circle(0, 0, 23, { fill: 'none', stroke: t.rim(hue), sw: 1.6 }), small(scene, sign, 0, 0, 34, hue)] : [circle(0, 0, 11, { fill: t.chip(hue), stroke: t.paper, sw: 4 }), circle(0, 0, 3.4, { fill: white })]);
    let at = c.up ? -stem - 5 - c.h : stem + (sign && !turns ? 8 : 5);
    const els = [];
    if (c.e.when) els.push(...words(c.when, 0, at + c.when.h / 2, { fill: t.word(hue) })), (at += c.when.h + 3);
    els.push(...words(c.title, 0, at + c.title.h / 2, { fill: t.ink }));
    at += c.title.h + 3;
    if (c.sub) els.push(...words(c.sub, 0, at + c.sub.h / 2, { fill: t.soft }));
    scene.item(`t:${c.i}`, { x, y }, els);
  }
  return { ...about, title: headline.title, w: W, h: y + stem + 5 + Math.max(...cells.filter((c) => !c.up).map((c) => c.h)) + (turns ? 0 : 6) };
}

/** Levels, the first line on top. */
function pyramid(scene, lines, headline, problems) {
  const t = scene.theme, { about, list: all } = entries(lines, { most: 9 }, problems);
  need(all, 2, 'a pyramid needs a line for each level, the top one first');
  const n = all.length, W = 430, step = Math.max(54, Math.min(84, 380 / n)), H = step * n, gap = 6;
  // Words go inside where they fit on every level, else beside them all.
  const inside = all.map((e, i) => {
    const room = ((i + 0.5) / n) * W - 26;
    const w = wrap(e.label, { max: Math.max(room, 40), size: 15.5, weight: 680, lines: 2 });
    return i === 0 || (w.lines.length <= 2 && !/[…-]$/.test(w.lines.join(''))) ? w : null;
  });
  const fits = inside.slice(1).every(Boolean), firstOut = !(inside[0] && inside[0].lines.length === 1 && inside[0].w < (0.55 / n) * W);
  const beside = all.map((e, i) => {
    const own = !fits || (i === 0 && firstOut);
    return { title: own ? wrap(e.label, { max: 270, size: 16, weight: 680, lines: 2 }) : null, sub: e.sub ? wrap(e.sub, { max: 270, size: 13.5, weight: 520, lines: Math.max(1, Math.floor((step - (own ? 28 : 8)) / 17)) }) : null };
  });
  const some = beside.some((b) => b.title || b.sub), tx = W + 34;
  let right = W;
  all.forEach((e, i) => {
    const y0 = i * step + (i ? gap / 2 : 0), y1 = (i + 1) * step - (i < n - 1 ? gap / 2 : 0), hue = e.color ?? ramp(t, i, n), cx = W / 2;
    const h0 = (y0 / H) * (W / 2), h1 = (y1 / H) * (W / 2), my = (y0 + y1) / 2;
    const b = beside[i];
    if (b.title || b.sub) {
      const from = cx + ((my / H) * W) / 2 + 12;
      scene.item(`l:${i}`, { x: 0, y: my, enter: 'draw' }, [path(`M${from.toFixed(1)} 0H${tx - 12}`, { stroke: t.axis, sw: 1.5, dash: '1 5' })]);
      const h = (b.title?.h || 0) + (b.sub ? b.sub.h + (b.title ? 2 : 0) : 0);
      scene.item(`t:${i}`, { x: tx, y: my }, [...(b.title ? words(b.title, 0, -h / 2 + b.title.h / 2, { a: 'start', fill: t.ink }) : []), ...(b.sub ? words(b.sub, 0, h / 2 - b.sub.h / 2, { a: 'start', fill: t.soft }) : [])]);
      right = Math.max(right, tx + Math.max(b.title?.w || 0, b.sub?.w || 0));
    }
    const label = fits && !b.title ? inside[i] : null;
    scene.item(`s:${i}`, { x: cx, y: 0, enter: 'pop' }, [path(`M${-h0} ${y0}L${h0} ${y0}L${h1} ${y1}L${-h1} ${y1}Z`, { fill: sheen(scene, hue, { deep: true }), stroke: t.deep(hue), sw: 5 }), ...(label ? words(label, 0, my + (i ? 0 : step * 0.14), { fill: white }) : e.icon && i ? [small(scene, e.icon, 0, my, 32, hue)] : [])]);
  });
  return { ...about, title: headline.title, w: some ? right : W, h: H };
}

/** Stages that get narrower, with what remains of the one before. */
function funnel(scene, lines, headline, problems) {
  const t = scene.theme, { about, list: all } = entries(lines, { most: 9 }, problems);
  need(all, 2, 'a funnel needs lines such as "| Visitors: 12000"');
  const values = all.map((e) => readNumber(e.sub) || null), counted = values.every(Boolean) && values.every((v) => v.value >= 0) && !!unitOf(values); // visitors and dollars make no share
  const show = counted ? style(values) : null, n = all.length, W = 360, step = 62, gap = 5, max = counted ? Math.max(...values.map((v) => v.value)) || 1 : 1;
  const wide = all.map((e, i) => (counted ? Math.max(46, (values[i].value / max) * W) : W * (1 - (i / n) * 0.72)));
  const labels = all.map((e) => wrap(e.label, { max: 190, size: 15.5, weight: 680, lines: 2 }));
  const subs = all.map((e) => (!counted && e.sub ? wrap(e.sub, { max: 250, size: 13.5, weight: 520, lines: 2 }) : null));
  const left = Math.max(...labels.map((l) => l.w)) + 24, cx = left + W / 2;
  let right = left + W;
  all.forEach((e, i) => {
    const y = i * step, a = wide[i] / 2, b = (i + 1 < n ? (wide[i] + wide[i + 1]) / 2 : wide[i] * 0.86) / 2, c = i ? (wide[i - 1] + wide[i]) / 4 : a, hue = e.color ?? ramp(t, i, n), h = step - gap;
    scene.item(`t:${i}`, { x: left - 24, y: y + h / 2 }, words(labels[i], 0, 0, { a: 'end', fill: t.ink }));
    const shown = counted ? show(values[i].value) : '', fits = widthOf(shown, 17, 720) < Math.min(a, b, c) * 2 - 14;
    scene.item(`s:${i}`, { x: cx, y, enter: 'pop' }, [path(`M${-c} 0L${c} 0L${b} ${h}L${-b} ${h}Z`, { fill: sheen(scene, hue, { deep: true }), stroke: t.deep(hue), sw: 4 }), ...(shown ? [text(shown, fits ? 0 : Math.max(b, c) + 12, h / 2, 17, { b: 720, a: fits ? 'middle' : 'start', fill: fits ? white : t.ink })] : e.icon ? [small(scene, e.icon, 0, h / 2, 32, hue)] : [])]);
    if (counted && i) {
      const kept = values[i - 1].value ? Math.round((values[i].value / values[i - 1].value) * 100) : 0, x = left + W + 22;
      scene.item(`k:${i}`, { x, y: y - gap / 2 }, [rect(0, -13, 58, 26, 13, { fill: t.card }), text(`${kept}%`, 29, 0, 14, { b: 680, fill: t.soft })]);
      right = Math.max(right, x + 58);
    }
    if (subs[i]) {
      scene.item(`d:${i}`, { x: left + W + 22, y: y + h / 2 }, words(subs[i], 0, 0, { a: 'start', fill: t.soft }));
      right = Math.max(right, left + W + 22 + subs[i].w);
    }
  });
  return { ...about, title: headline.title, w: right, h: n * step - gap };
}

/** Who tells whom what, from top to bottom. */
function sequence(scene, lines, headline, problems) {
  const t = scene.theme, { about, rows } = body(lines, { keep: true });
  const people = new Map(), acts = [], alias = new Map();
  const who = (name) => {
    const it = item(name), key = alias.get(keyOf(it.label)) || keyOf(it.label);
    if (!people.has(key)) people.set(key, { key, label: it.label, icon: it.icon, color: it.color, i: people.size });
    const p = people.get(key);
    if (it.icon) p.icon = it.icon;
    return p;
  };
  for (const { text: raw } of rows) {
    const declared = /^(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(raw);
    if (declared) {
      const p = who(declared[2] || declared[1]);
      if (declared[2]) alias.set(keyOf(declared[1]), p.key);
      if (/^actor/i.test(raw)) p.icon ||= 'user';
      continue;
    }
    if (/^(?:end|(?:de)?activate\b.*|autonumber)$/i.test(raw)) continue;
    const block = /^(?:alt|else|opt|loop|par|and|section)\b\s*(.*)$/i.exec(raw) || /^(?:-{3,}|={2,}|\*{3,}|#{1,3})\s*(.*?)\s*[-=*]*$/.exec(raw);
    if (block && !arrows(raw).arrows.length) {
      acts.push({ kind: 'part', label: strip(block[1]) });
      continue;
    }
    const cut = arrows(raw.replace(/-{1,2}>>[+-]?/g, (m) => (m.startsWith('--') ? '-->' : '->')).replace(/->[+-](?=\w)/, '->'));
    if (cut.arrows.length) {
      const names = [...cut.parts], [last, words] = pair(names.at(-1));
      names[names.length - 1] = last;
      cut.arrows.forEach((a, i) => {
        let [from, to] = [who(names[i]), who(names[i + 1])];
        if (a.reverse) [from, to] = [to, from];
        acts.push({ kind: from === to ? 'self' : 'say', from, to, reply: a.dash || a.long, label: a.label || (i === cut.arrows.length - 1 ? strip(words || '') : '') });
      });
      continue;
    }
    const note = /^note\s+(?:over|left of|right of|by|for)\s+([^:]+):\s*(.+)$/i.exec(raw), [name, rest] = note ? [note[1].split(',')[0], note[2]] : pair(raw);
    if (rest) acts.push({ kind: 'note', from: who(name), label: rest });
    else if (raw.includes(',')) list(raw).forEach(who);
    else who(raw);
  }
  const cast = [...people.values()];
  if (!acts.some((a) => a.kind === 'say') || cast.length < 2) throw new Error('a sequence needs lines such as "| App -> Server: ask for the page"');
  if (acts.length > 40) problems.push('only the first 40 messages fit'), (acts.length = 40);
  const iconic = cast.some((p) => p.icon) || cast.every((p) => guessIcon(p.label));
  for (const p of cast) {
    if (iconic) p.icon ||= guessIcon(p.label) || 'box';
    p.m = wrap(p.label, { max: 140, size: 15, weight: 680, lines: 2 });
    p.w = Math.max(104, p.m.w + (iconic ? 62 : 36));
  }
  const top = Math.max(...cast.map((p) => p.m.h)) + 26;
  // Neighbours stand as far apart as the longest message between them asks.
  const need2 = cast.slice(1).map((p, i) => (cast[i].w + p.w) / 2 + 34);
  for (const a of acts) {
    if (a.kind === 'part') continue;
    if (a.kind !== 'say') {
      a.m = wrap(a.label, { max: 180, size: 13.5, weight: 560, lines: 4 });
      const room = a.kind === 'note' ? a.m.w / 2 + 40 : a.m.w + 68;
      if (a.from.i < cast.length - 1) need2[a.from.i] = Math.max(need2[a.from.i], room + 14);
      continue;
    }
    const span = Math.abs(a.from.i - a.to.i), lo = Math.min(a.from.i, a.to.i);
    a.m = wrap(a.label, { max: Math.max(190, span * 180), size: 14, weight: 600, lines: 3 });
    for (let i = lo; i < lo + span; i++) need2[i] = Math.max(need2[i], (a.m.w + 40) / span);
  }
  cast[0].x = cast[0].w / 2;
  cast.slice(1).forEach((p, i) => (p.x = cast[i].x + need2[i]));
  let y = top + 22, w = cast.at(-1).x + cast.at(-1).w / 2;
  const later = [];
  acts.forEach((a, i) => {
    if (a.kind === 'part') {
      y += 6;
      const at = y + 11, label = a.label;
      later.push(() => scene.item(`p:${i}`, { x: 0, y: at }, [path(`M0 0H${w.toFixed(1)}`, { stroke: t.axis, sw: 1.4, dash: '1 5' }), ...(label ? [rect(w / 2 - widthOf(label, 13, 680) / 2 - 12, -12, widthOf(label, 13, 680) + 24, 24, 12, { fill: t.card, stroke: t.line, sw: 1.2 }), text(label, w / 2, 0, 13, { b: 680, fill: t.soft })] : [])]));
      y += 34;
      return;
    }
    if (a.kind === 'note') {
      const h = a.m.h + 16, bw = a.m.w + 26, at = y;
      later.push(() => scene.item(`m:${i}`, { x: a.from.x, y: at + h / 2, enter: 'pop' }, [rect(-bw / 2, -h / 2, bw, h, 9, { fill: t.tint('gold', 1.3), stroke: t.rim('gold'), sw: 1.3 }), ...words(a.m, 0, 0, { fill: t.ink })]));
      w = Math.max(w, a.from.x + bw / 2);
      y += h + 18;
      return;
    }
    if (a.kind === 'self') {
      const h = Math.max(30, a.m.h), at = y + 4;
      later.push(() => scene.item(`m:${i}`, { x: a.from.x, y: at, enter: 'draw' }, [...arrow([[6, 0], [38, 0], [38, h], [6, h]], t.word(a.from.color ?? a.from.i)), ...words(a.m, 50, h / 2, { a: 'start', fill: t.ink })]));
      w = Math.max(w, a.from.x + 52 + a.m.w);
      y += h + 28;
      return;
    }
    y += a.m.h ? a.m.h + 6 : 12;
    const dir = Math.sign(a.to.x - a.from.x), at = y, hue = t.word(a.from.color ?? a.from.i), mid = (a.from.x + a.to.x) / 2;
    later.push(() => scene.moves(`m:${i}`, `M${(a.from.x + dir * 6).toFixed(1)} 0H${(a.to.x - dir * 6).toFixed(1)}`, { from: `n:${a.from.key}`, to: `n:${a.to.key}`, at: i }), () => scene.item(`m:${i}`, { x: 0, y: at, enter: 'draw' }, [
      ...arrow([[a.from.x + dir * 6, 0], [a.to.x - dir * 6, 0]], hue, { dash: a.reply ? '6 6' : undefined, sw: 2, off: 1 }),
      ...(a.m.lines.length ? [rect(mid - a.m.w / 2 - 5, -a.m.h - 6, a.m.w + 10, a.m.h, 5, { fill: t.paper }), ...words(a.m, mid, -a.m.h / 2 - 7, { fill: a.reply ? t.soft : t.ink })] : []),
    ]));
    y += 18;
  });
  cast.forEach((p) => {
    const hue = p.color ?? p.i, lead = iconic ? 28 : 0;
    scene.item(`l:${p.key}`, { x: p.x, y: top, enter: 'draw' }, [path(`M0 0V${(y - top + 8).toFixed(1)}`, { stroke: t.rim(hue), sw: 3 })]);
    scene.item(`n:${p.key}`, { x: p.x, y: top / 2, enter: 'pop' }, [rect(-p.w / 2, -top / 2, p.w, top, 13, { fill: t.deep(hue) }), ...(iconic ? [small(scene, p.icon, -p.w / 2 + 24, 0, 29, hue)] : []), ...words(p.m, lead / 2, 0, { fill: white })]);
  });
  later.forEach((f) => f());
  return { ...about, title: headline.title, w, h: y + 8 };
}

module.exports = { steps, cycle, timeline, events, pyramid, funnel, sequence, need, marks, mark, head };
