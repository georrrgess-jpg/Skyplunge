'use strict';
// A picture for Discover as the model writes it, made sound. Its words are taken as words, its sums are read by our own parser
// and never run as code, and each is tried out over all that the handles allow before anybody sees it. A handle that changes
// nothing, a task that cannot be solved, a part that is nowhere: such things are left out, or put where they can be used. Of
// what is left there is always a whole picture, or none at all.
const { compile, nameOf, FUNCTIONS } = require('../drawing/formula');
const { later } = require('../later');

const MOST = { vars: 6, out: 8, places: 5, items: 14, charts: 2, tries: 4, notice: 3, near: 6 };
const SHAPES = new Set(['pic', 'box', 'ball', 'liquid', 'pipe', 'arrow', 'gas', 'wave', 'spring', 'bar']);
const ROOMS = new Set(['room', 'sky', 'ground', 'water', 'space']), HUES = new Set(['gold', 'coral', 'pink', 'violet', 'blue', 'teal', 'green', 'red', 'orange', 'steel', 'copper', 'water']);
const SUBJECTS = ['Space', 'Earth', 'Life', 'Physics', 'Machines', 'Music', 'Money', 'Numbers', 'Computers', 'Chemistry', 'History', 'Everyday'];
const pictures = later(() => new Set(require('../drawing/pics').NAMES));

const text = (s, n) => (typeof s === 'string' || typeof s === 'number' ? String(s).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
const list = (x, n) => (Array.isArray(x) ? x : []).filter((v) => v && typeof v === 'object' && !Array.isArray(v)).slice(0, n);
const num = (x) => { const n = typeof x === 'string' && x.trim() ? Number(x) : x; return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e15 ? n : NaN; };
const digitsOf = (n) => (Number.isInteger(n) && n >= 0 && n <= 4 ? n : undefined);
/** A name that formulas may use. */
function idOf(x) {
  const id = nameOf(text(x, 40)).slice(0, 24).trim();
  return /^[a-z][a-z0-9 ]*$/.test(id) && !(id in {}) && !Object.hasOwn(FUNCTIONS, id) && !['t', 'pi', 'e'].includes(id) ? id : '';
}
/** "a > 3 and b < 2" as a product, which is what the parser knows. */
const logic = (s) => { const each = (part) => { const all = part.split(/\s+(?:and|&&)\s+|\s*&&\s*/i); return all.length > 1 ? all.map((x) => `(${x})`).join(' * ') : part; }, any = String(s).split(/\s+or\s+|\s*\|\|\s*/i); return any.length > 1 ? any.map((x) => `min(1, ${each(x)})`).reduce((a, b) => `max(${a}, ${b})`) : each(any[0]); };
function sum(x, names) {
  if (typeof x === 'number') return Number.isFinite(x) ? compile(String(Math.abs(x)).includes('e') ? '0' : `${x < 0 ? '0 - ' : ''}${Math.abs(x)}`, []) : null;
  if (typeof x !== 'string' || !x.trim()) return null;
  try { return compile(x.replace(/^\s*=\s*/, ''), names); } catch { return null; }
}
const dice = (seed) => { let a = seed; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function varOf(x) {
  const id = idOf(x.id || x.name), name = text(x.name || x.id, 40);
  if (!id || !name) return null;
  const more = { id, name: name.charAt(0).toUpperCase() + name.slice(1), say: text(x.say, 160) || undefined, words: text(x.words, 120) || undefined };
  const options = Array.isArray(x.options) ? x.options.map((o) => text(o, 24)).filter(Boolean).slice(0, 5) : [];
  if (options.length > 1) return { ...more, options, start: Math.max(0, Math.min(options.length - 1, Math.round(num(x.start)) || 0)) };
  if (typeof x.on === 'boolean') return { ...more, on: x.on };
  let min = num(x.min), max = num(x.max);
  if (min > max) [min, max] = [max, min];
  if (!(max > min)) return null;
  let step = num(x.step);
  if (!(step > 0) || step > (max - min) / 2) step = 10 ** Math.floor(Math.log10((max - min) / 50));
  if ((max - min) / step > 2000) step = (max - min) / 1000;
  const start = num(x.start), digits = Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9)));
  return { ...more, unit: text(x.unit, 16), min, max, step, start: Number.isFinite(start) ? Math.max(min, Math.min(max, start)) : (min + max) / 2, digits, more: text(x.more, 20) || undefined, less: text(x.less, 20) || undefined, ...(min <= 0 && max >= 0 && { zero: 0 }) };
}
const valuesOf = (x) => (x.options ? x.options.map((_, i) => i) : 'on' in x ? [0, 1] : [x.min, x.start, x.max, x.min + (x.max - x.min) * 0.3, x.min + (x.max - x.min) * 0.75]);
const startOf = (x) => (x.options ? x.start : 'on' in x ? Number(x.on) : x.start);

/**
 * @param raw what the model has written, as data  @param name what was asked for
 * @returns the topic as in ./topics, with `made`: what renderer/lab/made.js draws; or null when no picture can be made of it
 */
function topicOf(raw, name = '') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const title = text(raw.title, 60) || text(name, 60);
  if (!title) return null;
  let vars = [];
  for (const x of list(raw.vars, 12)) { const v = varOf(x); if (v && !vars.some((q) => q.id === v.id) && vars.length < MOST.vars) vars.push(v); }
  const span = num(raw.time?.span), time = span > 0 ? { span, unit: text(raw.time.unit, 16) || 's', name: 'Time', rate: span / Math.max(4, Math.min(20, num(raw.time.lasts) || 10)), digits: span < 10 ? 1 : 0, loop: raw.time.loop !== false } : null;

  // What follows from the handles, each from those before it
  const names = ['t', ...vars.map((v) => v.id)], outs = [];
  for (const x of list(raw.out || raw.derived, 14)) {
    const id = idOf(x.id || x.name), f = sum(x.is ?? x.formula, names);
    if (!id || !f || names.includes(id) || outs.length >= MOST.out) continue;
    outs.push({ id, f, name: text(x.name || x.id, 40), unit: text(x.unit, 16), digits: digitsOf(x.digits) });
    names.push(id);
  }
  const envOf = (v, t) => { const env = { ...v, t }; for (const o of outs) env[o.id] = o.f.run(env); return env; };
  const start = Object.fromEntries(vars.map((x) => [x.id, startOf(x)])), times = time ? [0, span * 0.3, span * 0.7, span] : [0], rnd = dice(41), samples = [];
  for (const t of times) samples.push([start, t]);
  for (const x of vars) for (const n of valuesOf(x)) samples.push([{ ...start, [x.id]: n }, times[samples.length % times.length]]);
  const pick = (x) => (x.options || 'on' in x ? Math.floor(rnd() * (x.options?.length || 2)) : Math.min(x.max, x.min + Math.round((rnd() * (x.max - x.min)) / x.step) * x.step));
  for (let i = 0; i < 300; i++) samples.push([Object.fromEntries(vars.map((x) => [x.id, pick(x)])), rnd() * (time?.span || 0)]);
  // A sum that often gives no number is no sum. What stands on it goes with it.
  for (let i = 0; i < outs.length; i++) {
    const bad = samples.filter(([v, t]) => envOf(v, t)[outs[i].id] === null).length;
    if (bad > samples.length * 0.1) {
      const gone = new Set([outs[i].id]);
      for (const o of outs) if (o.f.uses.some((u) => gone.has(u))) gone.add(o.id);
      for (let k = outs.length - 1; k >= 0; k--) if (gone.has(outs[k].id)) outs.splice(k, 1);
      i = -1;
    }
  }
  const known = ['t', ...vars.map((v) => v.id), ...outs.map((o) => o.id)];

  // The places and what stands in them
  const used = new Set(), ids = new Set();
  const live = (f) => { f.uses.forEach((u) => used.add(u)); return f.tree; };
  /** A number or a sum for something in the picture; without one that gives a number everywhere, the usual one. */
  const at = (x, usual) => { const f = sum(x, known); if (!f || samples.some(([v, t], i) => i < 60 && f.run(envOf(v, t)) === null)) return usual === undefined ? undefined : { n: usual }; return live(f); };
  const raws = list(raw.places, MOST.places), placeIds = raws.map((p, i) => idOf(p.id || p.name) || `place ${i + 1}`);
  const places = raws.map((p, n) => {
    const items = [], keys = new Map();
    for (const x of list(p.items || p.parts, 30)) {
      if (items.length >= MOST.items) break;
      const pic = text(x.pic, 24).toLowerCase().replace(/ /g, ''), shape = pic && pictures().has(pic) ? 'pic' : SHAPES.has(x.shape) && x.shape !== 'pic' ? x.shape : text(x.name, 40) ? 'ball' : '';
      if (!shape) continue;
      const own = idOf(x.id || x.name) || `item ${items.length + 1}`, id = ids.has(own) ? `${own} ${n + 1} ${items.length + 1}` : own, inside = idOf(x.inside);
      ids.add(id);
      keys.set(own, id);
      items.push({
        id, shape, ...(shape === 'pic' && { pic }), name: text(x.name, 30), what: text(x.what, 220), does: text(x.does, 220), out: outs.some((o) => o.id === idOf(x.out)) ? idOf(x.out) : undefined, inside: inside && placeIds.includes(inside) && placeIds.indexOf(inside) > n ? inside : undefined,
        color: HUES.has(x.color) ? x.color : undefined, x: at(x.x, 50), y: at(x.y, 50), w: at(x.w ?? x.size, shape === 'pic' ? 22 : 16), h: at(x.h ?? x.size ?? x.w, shape === 'pic' ? 22 : 16),
        turn: at(x.turn), level: at(x.level), speed: at(x.speed), count: at(x.count), dx: at(x.dx), dy: at(x.dy), glow: at(x.glow), to: idOf(x.to) || undefined,
      });
    }
    for (const it of items) if (it.to) it.to = keys.get(it.to);
    return { id: placeIds[n], name: text(p.name, 40) || title, room: ROOMS.has(p.room) ? p.room : 'room', items: items.filter((it) => it.shape !== 'pipe' || it.to) };
  }).filter((p) => p.items.length);

  // Handles that change nothing are none
  const matters = (x) => { const seen = new Set(used); for (const o of outs) seen.add(o.id); for (let i = outs.length - 1; i >= 0; i--) if (seen.has(outs[i].id)) outs[i].f.uses.forEach((u) => seen.add(u)); return seen.has(x.id); };
  vars = vars.filter(matters);
  if (!vars.length || !(outs.length || used.size)) return null;
  // Too few parts for a picture: then what counts is shown as columns, which rise and fall
  const count = places.reduce((n, p) => n + p.items.filter((x) => x.name).length, 0);
  if (count < 2) {
    if (outs.length < 1) return null;
    const range = (o) => { const all = samples.map(([v, t]) => envOf(v, t)[o.id]).filter((n) => n !== null); return [Math.min(0, ...all), Math.max(...all, 1e-9)]; }, shown = outs.slice(0, 5);
    places.splice(0, places.length, { id: 'all', name: title, room: 'room', items: shown.map((o, i) => { const [lo, hi] = range(o); return { id: `column ${i + 1}`, shape: 'bar', name: o.name, what: `${o.name}, as it follows from the handles.`, does: '', out: o.id, color: ['gold', 'blue', 'coral', 'teal', 'violet'][i], x: { n: ((i + 1) * 100) / (shown.length + 1) }, y: { n: 54 }, w: { n: 13 }, h: { n: 56 }, level: { op: '/', a: { op: '-', a: { v: o.id }, b: { n: lo } }, b: { n: hi - lo } } }; }) });
  }
  // Two pictures on one spot hide each other: then all of that place are set out in rows
  const env0 = envOf(start, 0), still = (t, usual) => { if (!t) return usual; if (t.n !== undefined) return t.n; return null; };
  for (const p of places) {
    const big = p.items.filter((x) => x.name && x.shape !== 'pipe' && x.shape !== 'arrow').map((x) => ({ x, at: [still(x.x, 50), still(x.y, 50)], w: still(x.w, 20) ?? 20 })).filter((q) => q.at[0] !== null && q.at[1] !== null);
    let on = 0;
    for (let i = 0; i < big.length; i++) for (let k = i + 1; k < big.length; k++) if (Math.hypot((big[i].at[0] - big[k].at[0]) * 1.78, big[i].at[1] - big[k].at[1]) < Math.min(big[i].w, big[k].w) * 0.55) on++;
    if (big.length > 2 && on > big.length * 0.34) { const cols = Math.ceil(Math.sqrt(big.length * 1.7)), rows = Math.ceil(big.length / cols); big.forEach(({ x }, i) => { x.x = { n: ((i % cols) + 0.5) * (100 / cols) }; x.y = { n: 12 + (Math.floor(i / cols) + 0.5) * (78 / rows) }; for (const k of ['w', 'h']) x[k] = { n: Math.min(26, 62 / rows) }; }); }
  }

  const fine = (s) => { const f = sum(logic(text(s, 300)), known); return f && known.some((n) => f.uses.includes(n)) ? f : null; };
  const tries = list(raw.tries, 8).map((x) => ({ do: text(x.do, 160), hint: text(x.hint, 160), so: text(x.so, 320), f: fine(x.when), when: logic(text(x.when, 300)) }))
    .filter((x) => x.do && x.so && x.f && !x.f.run(env0) && samples.some(([v, t]) => x.f.run(envOf(v, t)) > 0)).slice(0, MOST.tries).map(({ f, ...x }) => x);
  const charts = list(raw.charts, 4).map((x) => {
    const of = nameOf(text(x.x || x.of, 30)), lines = (Array.isArray(x.y) ? x.y : [x.y]).map((y) => nameOf(text(y, 30))).filter((y, i, all) => outs.some((o) => o.id === y) && all.indexOf(y) === i), handle = vars.find((v) => v.id === of);
    // One axis for one unit
    const unit = outs.find((o) => o.id === lines[0])?.unit, same = lines.filter((y) => outs.find((o) => o.id === y).unit === unit).slice(0, 3);
    if (!same.length || !(handle && 'min' in handle || (time && /^(?:t|time)$/.test(of)))) return null;
    return { name: text(x.name, 60) || outs.find((o) => o.id === same[0]).name, of: handle ? of : 'time', lines: same.map((y, i) => [y, ['coral', 'blue', 'gold'][i], [null, [6, 4], [2, 4]][i]]), y: { unit, digits: outs.find((o) => o.id === same[0]).digits } };
  }).filter(Boolean).slice(0, MOST.charts);
  const slider = vars.find((v) => 'min' in v);
  if (!charts.length && outs.length && slider) charts.push({ name: `${outs[0].name} by ${slider.name.toLowerCase()}`, of: slider.id, lines: [[outs[0].id, 'coral', null]], y: { unit: outs[0].unit, digits: outs[0].digits } });

  const idea = text(raw.idea, 140) || 'Move something, and see what follows.';
  const parts = places.map((p) => ({ id: p.id, name: p.name, parts: p.items.filter((x) => x.name).map((x) => {
    const px = (still(x.x, 50) ?? 50) * 16, py = (still(x.y, 50) ?? 50) * 9, size = (still(x.h, 20) ?? 20) * 9;
    return { id: x.id, name: x.name, at: [Math.max(40, Math.min(1560, px)), Math.max(40, Math.min(860, py))], label: [Math.max(120, Math.min(1480, px)), py > 300 ? Math.max(40, py - size / 2 - 46) : Math.min(860, py + size / 2 + 46)], r: Math.max(40, size / 2), ...(x.inside && places.some((q) => q.id === x.inside) && { inside: x.inside, lens: 64 }), out: x.out, what: x.what, does: x.does };
  }) }));
  // A place that nothing leads to cannot be reached
  const inner = new Set([parts[0].id]);
  for (const p of parts) if (inner.has(p.id)) for (const x of p.parts) if (x.inside) inner.has(x.inside) ? delete x.inside : inner.add(x.inside);
  const seen = parts.filter((p) => inner.has(p.id));
  return {
    title, subject: SUBJECTS.includes(raw.subject) ? raw.subject : 'Made for you', hue: HUES.has(raw.hue) ? raw.hue : 'blue', words: text(raw.words, 200) || text(name, 60), idea, vars,
    out: Object.fromEntries(outs.map((o) => [o.id, { name: o.name, unit: o.unit, digits: o.digits }])), time, places: seen, charts, tries,
    notice: list(raw.notice, MOST.notice).map((x) => ({ ask: text(x.ask, 200), answer: text(x.answer, 400) })).filter((x) => x.ask && x.answer),
    near: (Array.isArray(raw.near) ? raw.near : []).slice(0, MOST.near).map((x) => (Array.isArray(x) ? [text(x[0], 50), text(x[1], 100)] : [text(x?.name ?? x, 50), text(x?.why, 100)])).filter((x) => x[0]),
    tour: [{ say: idea, part: null }, ...seen[0].parts.slice(0, 4).filter((p) => p.what).map((p) => ({ say: `${p.name}. ${p.what}`, part: p.id })), { say: tries[0] ? `Now you. ${tries[0].do}` : 'Now move something, and see what follows.', part: null }],
    simple: `${text(raw.simple, 240) || 'This is a small model, with much left out.'} I built this picture from general knowledge, so check what has to be exact.`,
    made: { out: outs.map((o) => ({ id: o.id, tree: o.f.tree })), places: places.filter((p) => inner.has(p.id)) },
  };
}
module.exports = { topicOf, logic, get PICS() { return pictures(); }, SHAPES, HUES, ROOMS, SUBJECTS, MOST };
