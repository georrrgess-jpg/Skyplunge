'use strict';
// Sizes that can be felt: how many of one thing make another, things that stand beside each
// other in their true proportions, and a ruler in powers of ten for what lies far apart. And
// a band between two ends, on which things have their place.
const { body, item, pair, list, arrows, strip } = require('./parse');
const { readNumber, tidy } = require('./text');
const { drawPic } = require('./pics');
const { plate, field, well, pictureOf } = require('./plates');
const { rect, path, circle, text, words, widthOf } = require('./page');
const { block, cut, L, R, wide, B, high } = require('./forms');
const { TOP, W } = require('./stage');

const n1 = (v) => Number(v.toFixed(1));
const day = 86400, year = 365.25 * day;
// What one of each is in the smallest common measure, and how it is written on a ruler.
const UNITS = {
  length: { 'å|ångström|angstrom': 1e-10, 'pm|picomet(?:er|re)s?': 1e-12, 'fm|femtomet(?:er|re)s?': 1e-15, 'nm|nanomet(?:er|re)s?': 1e-9, '[µμu]m|micromet(?:er|re)s?|microns?': 1e-6, 'mm|millimet(?:er|re)s?': 1e-3, 'cm|centimet(?:er|re)s?': 1e-2, 'm|met(?:er|re)s?': 1, 'km|kilomet(?:er|re)s?': 1e3, 'ft|foot|feet': 0.3048, 'in|inch(?:es)?': 0.0254, 'mi|miles?': 1609.34, 'au|astronomical units?': 1.496e11, 'ly|light.?years?': 9.461e15, 'pc|parsecs?': 3.086e16 },
  mass: { '[µμu]g|micrograms?': 1e-6, 'mg|milligrams?': 1e-3, 'g|grams?|grammes?': 1, 'kg|kilos?|kilograms?': 1e3, 't|tons?|tonnes?': 1e6, 'lbs?|pounds?': 453.6, 'oz|ounces?': 28.35 },
  time: { 'ns|nanoseconds?': 1e-9, '[µμu]s|microseconds?': 1e-6, 'ms|milliseconds?': 1e-3, 's|secs?|seconds?': 1, 'min|mins|minutes?': 60, 'h|hrs?|hours?': 3600, 'days?|d': day, 'weeks?': 7 * day, 'months?': 30.44 * day, 'years?|yrs?|y|years? ago': year },
  data: { 'bytes?|b': 1, 'kb': 1e3, 'mb': 1e6, 'gb': 1e9, 'tb': 1e12, 'pb': 1e15 },
  speed: { 'm\\/s|met(?:er|re)s? (?:per|a) second': 1, 'km\\/h|kph|km per hour|km an hour': 1 / 3.6, 'mph|miles (?:per|an) hour': 0.44704, 'km\\/s|km (?:per|a) second': 1000 },
  energy: { 'j|joules?': 1, 'kj': 1e3, 'mj': 1e6, 'kcal|calories?': 4184, 'wh': 3600, 'kwh': 3.6e6 },
  power: { 'w|watts?': 1, 'kw|kilowatts?': 1e3, 'mw|megawatts?': 1e6, 'gw|gigawatts?': 1e9 },
  volume: { 'ml|millilit(?:er|re)s?': 1e-3, 'cl': 1e-2, 'l|lit(?:er|re)s?': 1, 'm³|m3|cubic met(?:er|re)s?': 1e3 },
};
const RULER = {
  length: [[1e-15, 'fm'], [1e-12, 'pm'], [1e-9, 'nm'], [1e-6, 'µm'], [1e-3, 'mm'], [1, 'm'], [1e3, 'km'], [9.461e15, 'light years']], mass: [[1e-6, 'µg'], [1e-3, 'mg'], [1, 'g'], [1e3, 'kg'], [1e6, 't']], time: [[1e-9, 'ns'], [1e-6, 'µs'], [1e-3, 'ms'], [1, 's'], [60, 'min'], [3600, 'h'], [day, 'days'], [year, 'years']],
  data: [[1, 'B'], [1e3, 'KB'], [1e6, 'MB'], [1e9, 'GB'], [1e12, 'TB']], speed: [[1, 'm/s'], [1000, 'km/s']], energy: [[1, 'J'], [1e3, 'kJ'], [1e6, 'MJ'], [1e9, 'GJ']], power: [[1, 'W'], [1e3, 'kW'], [1e6, 'MW'], [1e9, 'GW']], volume: [[1e-3, 'ml'], [1, 'l'], [1e3, 'm³']],
};
let known = null;
const units = () => (known ||= Object.entries(UNITS).flatMap(([kind, all]) => Object.entries(all).map(([re, by]) => [new RegExp(`^(?:${re})$`, kind === 'data' ? 'i' : 'iu'), kind, by])));

/** "100 nm" is a length of 1e-7. @returns { v, kind, shown, per } or null */
function amount(s) {
  const raw = strip(String(s)), ten = /^(?:(\d+(?:[.,]\d+)?)\s*[x×*·]\s*)?10\s*\^\s*([-−]?\d+)\s*(.*)$/.exec(raw), q = ten ? { value: Number((ten[1] || '1').replace(',', '.')) * 10 ** Number(ten[2].replace('−', '-')), after: ten[3], before: '' } : readNumber(raw.replace(/^(?:about|around|roughly|some|circa|ca\.|up to|over|nearly|almost)\s+/i, ''));
  if (!q || !(q.value > 0)) return null;
  const name = q.after.replace(/\s*(?:long|tall|high|wide|across|deep|old|heavy|ago|away|thick|in diameter)\.?$/i, '').trim(), found = name && units().find(([re]) => re.test(name));
  const shown = raw.replace(/(?<![\d.,])\d{4,}(?![\d.,])/g, (d) => Number(d).toLocaleString('en-US')).replace(/\^\s*([-−]?\d+)/, (_, p) => [...p.replace('−', '-')].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻').join('')).replace(/(\d)\s*[x*]\s*(?=10)/, '$1 × ');
  return found ? { v: q.value * found[2], kind: found[1], shown } : { v: q.value, kind: `${q.before}|${name.toLowerCase().replace(/s$/, '')}`, shown };
}

const times = (k) => (k >= 1e15 ? `10${[...String(Math.round(Math.log10(k)))].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')} times` : k >= 1e6 ? `${tidy(k, { digits: 2 }).replace(/([KMBT])$/, (_, c) => ({ K: ' thousand', M: ' million', B: ' billion', T: ' trillion' })[c])} times` : k >= 20 ? `${Number(k.toPrecision(2)).toLocaleString('en-US')} times` : `${Number(k.toPrecision(2))} times`);

function readThings(scene, lines) {
  const t = scene.theme;
  return body(lines).rows.map(({ text: raw }, i) => {
    const [name, rest] = pair(raw), it = item(name), [first, ...more] = rest ? list(rest) : [], a = first ? amount(first.replace(/\s@[a-z][\w-]*/g, '')) : null, sign = rest && item(rest).icon;
    return { ...it, a, about: more.map((s) => item(s).label).join(', ') || it.sub, hue: it.color ?? i % 8, pic: pictureOf(it.label, it.icon || sign, t.world) };
  });
}

function scale(scene, lines) {
  const all = readThings(scene, lines);
  if (all.length < 2 || all.length > 8 || all.some((e) => !e.a || e.a.kind !== all[0].a.kind)) return false;
  const v = all.map((e) => e.a.v), ratio = Math.max(...v) / Math.min(...v);
  if (all.length === 2 && ratio >= 2.4 && ratio <= 2000) return howMany(scene, all, ratio) || beside(scene, all);
  if (ratio <= (all[0].a.kind === 'length' ? 220 : 45) && all.length <= 6) return beside(scene, all) || along(scene, all);
  return along(scene, all);
}

/** One large thing, and as many of the small one as make it. */
function howMany(scene, all, ratio) {
  const t = scene.theme, [big, small] = all[0].a.v > all[1].a.v ? all : [all[1], all[0]], each = ratio <= 130 ? 1 : ratio <= 1300 ? 10 : 100, n = Math.round(ratio / each), left = 300, w = wide - left - 70, x0 = L + left + 70;
  const name = block(big.label, left - 36, 22, { weight: 720, lines: 2, lead: 1.2 }), about = big.about ? block(big.about, left - 36, 16.4, { lines: 2 }) : null, said = block(`${each > 1 ? `Each stands for ${each}. ` : ''}${tidy(Number(ratio.toPrecision(ratio < 20 ? 2 : 3)))} × ${small.label}, ${small.a.shown} each`, w, 17.5, { weight: 660, lines: 2 }), sub = small.about ? block(small.about, w, 16.4, { lines: 2 }) : null;
  if (cut(name, about, said, sub)) return false;
  const h = Math.min(high, 372), y0 = TOP + (high - h) / 2, low = name.h + 34 + (about ? about.h + 4 : 0) + 34, room = h - said.h - (sub ? sub.h + 2 : 0) - 26;
  let cols = 1, cell = 0;
  for (let c = 1; c <= n; c++) { const s = Math.min(w / c, room / Math.ceil(n / c)); if (s > cell) (cell = s), (cols = c); }
  cell = Math.min(cell, 92);
  const rows = Math.ceil(n / cols), gx = x0 + (w - cols * cell) / 2, gy = y0 + (room - rows * cell) / 2;
  scene.item('s:0', { x: L, y: y0, enter: 'pop' }, [...plate(scene, 0, 0, left, h, big.hue, { split: h - low }), drawPic(scene, big.pic, left / 2, (h - low) / 2, Math.min(232, h - low - 14), { hue: t.colour(big.hue) }), ...words(name, left / 2, h - low + 15 + name.h / 2, { fill: t.ink }), text(big.a.shown, left / 2, h - low + 15 + name.h + 17, 20, { b: 700, fill: t.word(big.hue) }), ...(about ? words(about, left / 2, h - 16 - about.h / 2, { fill: t.soft }) : [])]);
  scene.item('is', { x: L + left + 35, y: y0 + room / 2, enter: 'pop' }, [path('M-11 -6H11M-11 6H11', { stroke: t.soft, sw: 4.6 })]);
  // Alike pictures are one group each ten, so that hundreds of them stay light to move.
  const pics = Array.from({ length: n }, (_, i) => (cell < 17 ? circle(((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell, cell * 0.36, { fill: t.colour(small.hue) }) : drawPic(scene, small.pic, ((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell, cell * 0.88, { hue: t.colour(small.hue), still: true })));
  for (let i = 0; i < pics.length; i += Math.ceil(n / 6)) scene.item(`d:${Math.floor(i / Math.ceil(n / 6))}`, { x: gx, y: gy, enter: 'fade' }, pics.slice(i, i + Math.ceil(n / 6)));
  scene.item('t:1', { x: x0 + w / 2, y: y0 + room + 16 }, [...words(said, 0, said.h / 2, { fill: t.ink }), ...(sub ? words(sub, 0, said.h + 2 + sub.h / 2, { fill: t.soft }) : [])]);
  return true;
}

/** Side by side in their true proportions. */
function beside(scene, all) {
  const t = scene.theme, n = all.length, gap = 22, w = Math.min(230, (wide - gap * (n - 1)) / n), m = all.map((e) => ({ name: block(e.label, w - 6, n > 4 ? 16.5 : 18.5, { weight: 700, lines: 2, lead: 1.2 }), about: e.about ? block(e.about, w - 4, 16.4, { lines: 2 }) : null })), low = Math.max(...m.map((q) => q.name.h + (q.about ? q.about.h + 2 : 0))) + 12;
  if (cut(...m.flatMap((q) => [q.name, q.about]))) return false;
  const base = B - low, tall = base - TOP - 34, top = Math.max(...all.map((e) => e.a.v)), x0 = W / 2 - (n * w + (n - 1) * gap) / 2;
  scene.item('axis', { enter: 'draw' }, [path(`M${n1(Math.max(12, x0 - 22))} ${base}H${n1(Math.min(W - 12, W - x0 + 22))}`, { stroke: t.axis, sw: 2.4 })]);
  const least = all.reduce((a, b) => (b.a.v < a.a.v ? b : a));
  all.forEach((e, i) => {
    const h = Math.max(3, (tall * e.a.v) / top), x = x0 + i * (w + gap), c = t.colour(e.hue), pic = Math.min(w * 0.78, 150), within = h > pic + 14, k = e.a.v / least.a.v;
    scene.item(`b:${i}`, { x: x + w / 2, y: base, enter: 'up' }, [rect(-w * 0.44, -h, w * 0.88, h, Math.min(14, h / 2), { fill: scene.gradient(`rise${c.slice(1)}`, [t.mix(t.paper, c, t.dark ? 0.55 : 0.5), t.mix(t.paper, c, t.dark ? 0.24 : 0.2)], { x2: 0, y2: 1 }), stroke: t.rim(e.hue), sw: 1.6 })]);
    const room = tall - h, size = within ? pic : Math.min(pic, Math.max(44, room - 6));
    const py = within ? -h + pic / 2 + 8 : -h - size / 2 - 2;
    scene.item(`d:${i}`, { x: x + w / 2, y: base + py, enter: 'pop' }, [drawPic(scene, e.pic, 0, 0, size, { hue: c })]);
    scene.item(`v:${i}`, { x: x + w / 2, y: base - h - (within ? 0 : size + 4) - 17 }, [text(e.a.shown, 0, 0, Math.min(21, (21 * w) / widthOf(e.a.shown, 21, 720)), { b: 720, fill: t.word(e.hue) })]);
    if (e !== least && k >= 1.5 && h > 34 + (within ? pic + 10 : 0)) scene.item(`k:${i}`, { x: x + w / 2, y: base - 20 }, [text(widthOf(`${times(k).replace(/ times$/, '')} × ${least.label}`, 16.4, 640) < w * 0.84 ? `${times(k).replace(/ times$/, '')} × ${least.label}` : times(k), 0, 0, 16.4, { b: 640, fill: t.ink })]);
    scene.item(`t:${i}`, { x: x + w / 2, y: base + 11 }, [...words(m[i].name, 0, m[i].name.h / 2, { fill: t.ink }), ...(m[i].about ? words(m[i].about, 0, m[i].name.h + 2 + m[i].about.h / 2, { fill: t.soft }) : [])]);
  });
  scene.pace = all.map((_, i) => [`b:${i}`, `d:${i}`, `v:${i}`, `k:${i}`, `t:${i}`]);
  return true;
}

/** Puts things over and under a line, each with a stem to its true place. @returns false when their words have no room */
function stand(scene, all, y0, { said = () => '', band = 11 } = {}) {
  const t = scene.theme, order = [...all].sort((a, b) => a.x - b.x), n = order.length;
  let P = n > 6 ? 40 : 58;
  const rows = [order.filter((_, i) => i % 2 === 0), order.filter((_, i) => i % 2)], max = Math.min(216, wide / Math.max(...rows.map((r) => r.length)) - 18);
  const tall = (e, i) => e.high > (i % 2 ? B - y0 - band - 40 : y0 - TOP - band - 14);
  for (const e of order) {
    e.name = block(e.label, max, n > 5 ? 17 : 18.5, { weight: 700, lines: 2, lead: 1.2 });
    e.sub = e.about ? block(e.about, max, 16.4, { lines: 2 }) : null;
  }
  for (; P >= 34; P -= 4) if ((order.forEach(size), !order.some(tall))) break;
  function size(e) {
    e.high = P * 2 + 8 + e.name.h + (said(e) ? 21 : 0) + (e.sub ? e.sub.h : 0);
    e.wide = Math.max(P * 2, e.name.w, e.sub?.w || 0, widthOf(said(e), 16.5, 700));
  }
  if (cut(...order.flatMap((e) => [e.name, e.sub])) || order.some(tall)) return false;
  rows.forEach((row) => {
    row.forEach((e) => (e.at = Math.max(L + e.wide / 2 - 14, Math.min(R + 14 - e.wide / 2, e.x))));
    for (let k = 0; k < 60; k++) for (let i = 1; i < row.length; i++) {
      const over = row[i - 1].at + row[i - 1].wide / 2 + 16 - (row[i].at - row[i].wide / 2);
      if (over > 0) (row[i - 1].at -= over / 2), (row[i].at += over / 2);
      for (const e of [row[i - 1], row[i]]) e.at = Math.max(L + e.wide / 2 - 24, Math.min(R + 24 - e.wide / 2, e.at));
    }
  });
  if (rows.some((r) => r.some((e, i) => i && r[i - 1].at + r[i - 1].wide / 2 + 4 > e.at - e.wide / 2))) return false;
  order.forEach((e, i) => {
    const under = i % 2, c = t.colour(e.hue), top = under ? y0 + band + 40 : y0 - band - 14 - e.high, cy = under ? P : e.high - P, words0 = under ? P * 2 + 8 : 0, stem = under ? [[e.x, y0 + band + 3], [e.x, y0 + band + 30], [e.at, top - 2]] : [[e.x, y0 - band - 3], [e.at, top + e.high + 2]];
    scene.item(`e:${i}`, { enter: 'draw' }, [path(`M${stem.map((p) => p.map(n1).join(' ')).join('L')}`, { stroke: c, sw: 2.4 }), circle(e.x, y0, 6.5, { fill: c, stroke: t.paper, sw: 2.6 })]);
    let y = words0 + e.name.h;
    scene.item(`s:${i}`, { x: e.at, y: top, enter: 'pop' }, [...[circle(0, cy, P, { fill: field(scene, e.hue), stroke: t.rim(e.hue), sw: 1.6 })], drawPic(scene, e.pic, 0, cy, P * 1.46, { hue: c }), ...words(e.name, 0, words0 + e.name.h / 2, { fill: t.ink }), ...(said(e) ? [text(said(e), 0, y + 10, 16.5, { b: 580, fill: t.word(e.hue) })] : []), ...(e.sub ? words(e.sub, 0, (y += said(e) ? 21 : 0) + e.sub.h / 2, { fill: t.soft }) : [])]);
  });
  scene.pace = order.map((_, i) => [`e:${i}`, `s:${i}`]);
  return true;
}

/** On a ruler in powers of ten. */
function along(scene, all) {
  const t = scene.theme, v = all.map((e) => Math.log10(e.a.v)), lo = Math.floor(Math.min(...v) - 0.15), hi = Math.ceil(Math.max(...v) + 0.15), X = (p) => L + 26 + ((p - lo) / (hi - lo)) * (wide - 52), y0 = TOP + high * 0.47, mark = scene.items.length;
  all.forEach((e, i) => (e.x = X(v[i])));
  const order = [...all].sort((a, b) => a.a.v - b.a.v), names = RULER[all[0].a.kind], every = [1, 2, 3, 6, 9, 12].find((s) => (hi - lo) / s <= 9) || 15, ticks = [];
  for (let p = lo; p <= hi; p++) {
    const at = Math.round(X(p) * 10) / 10, large = (p - lo) % every === 0;
    ticks.push(path(`M${at} ${n1(y0 - (large ? 11 : 6))}V${n1(y0 + (large ? 11 : 6))}`, { stroke: t.mix(t.solid, t.paper, large ? 0.1 : 0.45), sw: large ? 2.4 : 1.4 }));
  }
  const label = (p) => {
    const u = names?.filter(([by]) => by <= 10 ** p * 1.0001).at(-1) || names?.[0];
    const q = u ? 10 ** p / u[0] : 10 ** p, clean = u && Math.abs(Math.log10(q) - Math.round(Math.log10(q))) < 0.01;
    return u ? (clean || q < 9.5 ? `${q >= 1e6 ? tidy(q) : Number(q.toPrecision(1)).toLocaleString('en-US')} ${u[1]}` : `${tidy(Number(q.toPrecision(1)), { compact: q > 1e4 })} ${u[1]}`) : tidy(q, { compact: true });
  };
  scene.item('axis', { enter: 'draw' }, [rect(L - 4, y0 - 11, wide + 8, 22, 11, { fill: scene.gradient('ruler', [t.mix(t.paper, t.colour(0), 0.34), t.mix(t.paper, t.colour(1), 0.34)]) }), ...ticks]);
  const ok = stand(scene, all, y0, { said: (e) => e.a.shown });
  if (!ok) return void scene.items.splice(mark), false;
  // The numbers of the ruler, where no stem goes through them.
  const nums = [], free = [];
  for (let p = lo; p <= hi; p += every) { const s = label(p), w = widthOf(s, 16.4, 560); if (order.some((e, i) => i % 2 && Math.abs(e.x - X(p)) < w / 2 + 8) || free.some((x) => Math.abs(x - X(p)) < w + 14)) continue; free.push(X(p)); nums.push(text(s, Math.max(L + w / 2 - 14, Math.min(R + 14 - w / 2, X(p))), y0 + 24, 16.4, { b: 560, fill: t.soft })); }
  scene.item('scale', {}, nums);
  return true;
}

/** Two ends and what lies between them. */
function spectrum(scene, lines) {
  const t = scene.theme, rows = body(lines).rows.map((r) => r.text), at = rows.findIndex((s) => arrows(s).arrows.length === 1), ends = at >= 0 ? rows.splice(at, 1)[0] : null;
  if (!ends || rows.length < 2 || rows.length > 8) return false;
  const cutUp = arrows(ends).parts, [to, span] = pair(cutUp[1]), range = /(-?[\d.,]+)\D*?(?:to|-|–|\.\.)\s*(-?[\d.,]+)/i.exec(span || ''), a = item(cutUp[0]), b = item(to), num = (s) => Number(String(s).replace(/,/g, ''));
  let all = rows.map((raw, i) => { const [name, rest] = pair(raw), it = item(name), [first, ...more] = rest ? list(rest) : [], q = first ? readNumber(first) : null; return { ...it, v: q ? q.value : null, shown: q ? strip(first) : '', about: [q ? '' : rest && item(rest).label, ...more.map((s) => item(s).label)].filter(Boolean).join(', ') || it.sub, hue: it.color ?? i % 8, pic: pictureOf(it.label, it.icon, t.world) }; }).filter((e) => e.label);
  // Without numbers they stand evenly, in the order they were written.
  const even = all.some((e) => e.v === null);
  if (even) all = all.map((e, i) => ({ ...e, v: (i + 0.5) / all.length, shown: '' }));
  const lo = even ? 0 : range ? num(range[1]) : Math.min(...all.map((e) => e.v)), hi = even ? 1 : range ? num(range[2]) : Math.max(...all.map((e) => e.v));
  // "Red -> Violet: 700 to 400 nm" counts down.
  if (hi === lo || all.some((e) => e.v < Math.min(lo, hi) - 1e-9 || e.v > Math.max(lo, hi) + 1e-9)) return false;
  const y0 = TOP + high * 0.47, log = lo > 0 && hi > 0 && Math.max(lo, hi) / Math.min(lo, hi) >= 200, share = (v) => (log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo)), X = (v) => L + 24 + share(v) * (wide - 48), // 20 to 20,000 is a ladder of tenfolds, as the ear hears it
     mark = scene.items.length, words2 = `${a.label} ${b.label}`.toLowerCase();
  all.forEach((e) => (e.x = X(e.v)));
  let colours = /\bacid/.test(words2) ? ['#e5484d', '#f0803c', '#f5c33f', '#6abf55', '#2bb3a3', '#3f86e0', '#7a55e8'] : /\b(?:cold|cool|freez)/.test(words2) ? ['#3f86e0', '#7cc7f2', '#f5c33f', '#f0803c', '#e5484d'] : /\b(?:radio|infrared|gamma|wavelength|violet|red)\b/.test(words2) ? ['#a4333f', '#e5484d', '#f5c33f', '#4fae5a', '#3f86e0', '#7a55e8', '#4a2f8f'] : [t.colour(0), t.mix(t.colour(0), t.colour(1), 0.5), t.colour(1)];
  // "Green -> Red" begins with green: only what lies between the two is shown.
  const RAIN = ['red', 'orange', 'yellow', 'green', 'blue', 'violet'], SHADE = ['#e5484d', '#f0803c', '#f5c33f', '#4fae5a', '#3f86e0', '#7a55e8'], tone = (s) => RAIN.indexOf(s.toLowerCase().replace(/^(?:deep|dark|light|pale) | light$/g, '').replace('purple', 'violet')), from = tone(a.label), till = tone(b.label), slice = from >= 0 && till >= 0 && from !== till ? SHADE.slice(Math.min(from, till), Math.max(from, till) + 1) : null;
  if (slice) colours = from < till ? slice : slice.reverse();
  // Each thing wears the colour of its place on the band, so that "Red" never stands on a blue disc.
  const flip = !slice && /^(?:hot|warm|boil|basic|alkal|gamma|violet|blue|ultraviolet|purple)/.test(words2), along2 = flip ? [...colours].reverse() : colours;
  all.forEach((e) => { const own = tone(e.label), u = Math.max(0, Math.min(1, share(e.v))) * (along2.length - 1), k = Math.min(along2.length - 2, Math.floor(u)); if (e.color === undefined || e.color === null) e.hue = own >= 0 ? SHADE[own] : along2.every((c) => /^#[0-9a-f]{6}$/i.test(c)) ? t.mix(along2[k], along2[k + 1], u - k) : e.hue; });
  const run = scene.gradient('band', !slice && /^(?:hot|warm|boil|basic|alkal|gamma|violet|blue|ultraviolet|purple)/.test(words2) ? [...colours].reverse() : colours);
  scene.item('axis', { enter: 'draw' }, [rect(L - 4, y0 - 13, wide + 8, 26, 13, { fill: run }), rect(L + 6, y0 - 10, wide - 12, 5, 2.5, { fill: '#ffffff', o: 0.28 })]);
  if (!stand(scene, all, y0, { said: (e) => e.shown, band: 13 })) return void scene.items.splice(mark), false;
  const near = (x, w) => all.some((e, i) => [...all].sort((p, q) => p.x - q.x).indexOf(e) % 2 && Math.abs(e.x - x) < w);
  [a, b].forEach((q, i) => {
    const s = `${q.label}${range && !even ? ` ${range[i + 1]}` : ''}`, w = widthOf(s, 17, 700), x = i ? R + 4 : L - 4, put = near(i ? x - w / 2 : x + w / 2, w / 2 + 12) ? -32 : 30;
    scene.item(`end:${i}`, { x, y: y0 + put }, [text(s, 0, 0, 17, { a: i ? 'end' : 'start', b: 700, fill: t.ink })]);
  });
  return true;
}

module.exports = { RULERS: { scale, spectrum }, amount, well };
