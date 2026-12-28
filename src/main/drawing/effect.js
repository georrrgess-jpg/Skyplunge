'use strict';
// "What follows from what", to be tried by hand: one thing can be turned up and down, and what hangs on it goes along.
// No numbers are made up: the model says only which way each thing goes, and the picture says less, as before or more.
//
//   | # effect Squeeze the gas
//   | Pressure: 1 to 8 bar, 2                  what they turn, from where to where, and where it stands at first
//   | Temperature: up a lot                    up, down, a little, a lot, or "up, then down"
//   | Volume: down
//   | above 7: the safety valve opens          what happens from a point on
const { body, item, pair, powers } = require('./parse');
const { readNumber, style } = require('./text');
const { drawPic, pictureOf, picFor } = require('./pics');
const { field } = require('./plates');
const { handle } = require('./cards');
const { W, H, TOP, EDGE, LOW } = require('./stage');
const { lift, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const L = EDGE, R = W - EDGE, B = H - LOW + 10, high = B - TOP, n1 = (v) => Number(v.toFixed(1));
const UP = /\b(?:up|more|rises?|grows?|higher|larger|bigger|faster|hotter|stronger|increases?|longer|louder|brighter)\b/i, DOWN = /\b(?:down|less|fewer|falls?|drops?|shrinks?|lower|smaller|slower|colder|cooler|weaker|decreases?|shorter|quieter|dimmer)\b/i;

/** @returns { knob: { name, min, max, value, unit, ends }, out: [{ label, icon, way }], from: [{ over, at, text }] } or null */
function readEffect(lines) {
  let knob = null;
  const out = [], from = [];
  for (const { text: raw } of body(lines).rows) {
    const at = /^(above|over|from|below|under|at)\s+(-?[\d.,]+)[^:]*:\s*(\S.*)$/i.exec(raw);
    if (at) {
      from.push({ over: !/^(?:below|under)$/i.test(at[1]), at: Number(at[2].replace(/,(?=\d{3})/g, '').replace(',', '.')), text: powers(at[3]) });
      continue;
    }
    const [name, rest = ''] = pair(raw.replace(/^(?:try|turn|change)\s*:\s*/i, '')), it = item(name);
    if (!it.label || !rest) continue;
    if (!knob) {
      const m = /^(.+?)\s*(?:\bto\b|–|\.\.|\s-\s)\s*([^,]+?)\s*(?:,\s*(\S.*))?$/i.exec(rest);
      if (!m) return null;
      const [a, b, now] = [m[1], m[2], m[3] || ''].map((s) => readNumber(s));
      knob = a && b && b.value > a.value ? { ...it, name: it.label, min: a.value, max: b.value, value: now ? Math.max(a.value, Math.min(b.value, now.value)) : a.value + (b.value - a.value) * 0.35, show: style([a, b, now].filter(Boolean)), ends: null } : { ...it, name: it.label, min: 0, max: 100, value: 35, ends: [m[1], m[2]].map((s) => powers(s).slice(0, 22)) };
      continue;
    }
    const s = rest.toLowerCase(), k = /\b(?:a lot|much|strongly|sharply|fast|far)\b/.test(s) ? 1 : /\b(?:a little|slightly|a bit|slowly|barely)\b/.test(s) ? 0.4 : 0.7, turns = /,?\s*(?:then|but then|and then|until)\b/.exec(s), first = turns ? s.slice(0, turns.index) : s, second = turns ? s.slice(turns.index) : '';
    const sign = (q) => (UP.test(q) && !DOWN.test(q.slice(0, q.search(UP))) ? 1 : DOWN.test(q) ? -1 : /\b(?:same|stays|constant|unchanged|nothing)\b/.test(q) ? 0 : null), a = sign(first), b = turns ? sign(second) : null;
    if (a !== null) out.push({ ...it, way: { a, b, k } });
  }
  return knob && out.length && out.length <= 5 ? { knob, out, from: from.filter((f) => Number.isFinite(f.at)).slice(0, 3) } : null;
}

/** How much of a thing there is, -1 to 1 with 0 as it was, when the handle is at `v`. */
function follows({ a, b, k }, v, start, min, max) {
  const x = (q) => (q - min) / (max - min), f = (q) => (b === null ? a * q : a * (q < 0.6 ? q / 0.6 : 1) + b * Math.max(0, (q - 0.6) / 0.4)), d = f(x(v)) - f(x(start)), most = Math.max(...[min, max].map((q) => Math.abs(x(q) - x(start))), 0.5);
  return Math.max(-1, Math.min(1, (d / most) * k));
}
// The word that goes with the thing: a temperature gets hotter, a volume smaller.
const MEANT = [
  [/temperature|heat$|warmth/, 'hotter', 'colder'], [/volume|size|area|gap|width|opening|diameter/, 'larger', 'smaller'], [/speed|rate|pace|velocity|tempo/, 'faster', 'slower'],
  [/weight|mass$/, 'heavier', 'lighter'], [/length|distance|wavelength|range/, 'longer', 'shorter'], [/time|duration|delay|life/, 'longer', 'shorter'], [/brightness|light$/, 'brighter', 'darker'], [/loudness|noise/, 'louder', 'quieter'],
  [/pressure|prices?$|costs?$|risk|bill|frequency|pitch|level|height|interest|tax|demand|voltage/, 'higher', 'lower'], [/strength|force|current|pull/, 'stronger', 'weaker'],
];
/** @param d how far from where it was at first, -1 to 1  @param name of what changes  @returns nothing as long as it is there */
function wordOf(d, name = '') {
  if (Math.abs(d) < 0.03) return '';
  const [, up, down] = MEANT.find(([is]) => is.test(String(name).toLowerCase())) || [0, 'more', 'less'], word = d > 0 ? up : down;
  return `${Math.abs(d) >= 0.55 ? 'much ' : Math.abs(d) < 0.2 ? 'a little ' : ''}${word}`;
}

/** What they ask for goes first here. The volume of a gas is no loudness. */
const pic1 = (o, world, gas) => (o.icon && picFor(o.icon)) || (gas && /^volume$/i.test(o.label) && picFor('bubbles')) || pictureOf(o.label, o.icon, world);

function effect(scene, lines, { values = {}, still = false } = {}) {
  const t = scene.theme, e = readEffect(lines);
  if (!e) return false;
  const { knob, out, from } = e, { min, max } = knob, v = Math.max(min, Math.min(max, Number.isFinite(values?.[knob.name]) ? values[knob.name] : knob.value)), k = (v - min) / (max - min);
  const said = from.filter((f) => (f.over ? v >= f.at : v <= f.at)).at(-1), foot = from.length ? 58 : 0, wA = 330, x1 = L + wA + 96, wB = R - x1, room = high - (foot ? foot + 14 : 0), h = Math.min(room, 370), y0 = TOP + (room - h) / 2;
  const step = (max - min) / 100, show = (n) => knob.show(Number(n.toFixed(max - min >= 50 ? 0 : max - min >= 5 ? 1 : 2)), { free: true });
  const gas = [knob, ...out].some((o) => /pressure|temperature|gas|density/i.test(o.label));
  const name = wrap(knob.name, { max: wA - 40, size: 22, weight: 720, lines: 2 }), hue = knob.color ?? 0;
  const rows = out.map((o, i) => ({ ...o, i, d: follows(o.way, v, knob.value, min, max), hue: o.color ?? (i + 1) % 8 })), stepY = Math.min(104, h / rows.length), top = y0 + (h - stepY * rows.length) / 2 + stepY / 2;
  const made = rows.map((o) => wrap(o.label, { max: wB - 100, size: 19, weight: 700, lines: 1 }));
  if ([name, ...made].some((m) => /…$/.test(m.lines.at(-1)))) return false;
  // What they turn. Its picture grows and shrinks a little with it.
  const pic = Math.min(170, h - name.h - 150);
  scene.item('s:knob', { x: L, y: y0, enter: 'pop' }, [...lift(t, 0, 0, wA, h, 22), rect(0, 0, wA, h, 22, { fill: t.raised, stroke: t.mix(t.paper, t.colour(hue), 0.5), sw: 1.6 }), circle(wA / 2, 24 + pic / 2, pic / 2, { fill: field(scene, hue) }), drawPic(scene, pic1(knob, t.world), wA / 2, 24 + pic / 2, pic * (0.6 + 0.16 * k), { hue: t.colour(hue) }), ...words(name, wA / 2, 38 + pic + name.h / 2, { fill: t.ink })]);
  const yv = y0 + 38 + pic + name.h;
  scene.item('words:value', { x: L + wA / 2, y: yv + 22 }, [text(knob.ends ? (k < 0.12 ? knob.ends[0] : k > 0.88 ? knob.ends[1] : 'in between') : show(v), 0, 0, 24, { b: 720, fill: t.word(hue) })]);
  const ends = knob.ends || [show(min), show(max)];
  scene.item('words:ends', { x: L, y: y0 + h - 20 }, [text(ends[0], 34, 0, 15.5, { a: 'start', b: 560, fill: t.soft }), text(ends[1], wA - 34, 0, 15.5, { a: 'end', b: 560, fill: t.soft })]);
  if (still) scene.item('words:bar', { x: L + 34, y: y0 + h - 50 }, [rect(0, -4, wA - 68, 8, 4, { fill: t.line }), rect(0, -4, Math.max(8, (wA - 68) * k), 8, 4, { fill: t.colour(hue) })]);
  else handle(scene, { name: knob.name, value: v, min, max, step, x: L + 34, y: y0 + h - 50, w: wA - 68, hue });
  rows.forEach((o, i) => {
    const y = top + i * stepY, P = Math.min(34, stepY / 2 - 9), c = t.colour(o.hue), bx = P * 2 + 20, bar = wB - bx, mid = bar / 2, on = Math.abs(o.d) >= 0.03;
    scene.item(`e:${i}`, { x: 0, y: 0, enter: 'draw' }, [path(`M${L + wA + 8} ${n1(y0 + h / 2)}C${L + wA + 50} ${n1(y0 + h / 2)} ${x1 - 52} ${n1(y)} ${x1 - 12} ${n1(y)}`, { stroke: t.mix(t.paper, c, 0.7), sw: n1(3 + Math.abs(o.d) * 7) })]);
    scene.item(`s:${i}`, { x: x1, y, enter: 'pop' }, [circle(P, 0, P, { fill: field(scene, o.hue), stroke: t.rim(o.hue), sw: 1.6 }), drawPic(scene, pic1(o, t.world, gas), P, 0, P * 1.46, { hue: c }), ...words(made[i], bx, -15, { a: 'start', fill: t.ink })]);
    // What has become of it stands over the end of its bar, so that the bar has the whole width.
    const said = (q) => { if (!on) return [text('as it is now', bar, -32, 15.5, { a: 'end', b: 540, fill: t.soft })]; const word = wordOf(q.d, q.label), w = widthOf(word, 17.5, 700), ax = bar - w - 14; return [path(q.d > 0 ? `M${n1(ax)} -26v-12m-5 5l5 -5l5 5` : `M${n1(ax)} -38v12m-5 -5l5 5l5 -5`, { stroke: t.word(q.hue), sw: 2.4 }), text(word, bar, -32, 17.5, { a: 'end', b: 700, fill: t.word(q.hue) })]; };
    // From the middle, where it was at first, to the left for less and to the right for more.
    const len = Math.max(on ? 6 : 0, Math.abs(o.d) * mid), sx = o.d < 0 ? mid - len : mid;
    scene.item(`words:${i}`, { x: x1 + bx, y: y + 17, enter: 'fade' }, [rect(0, -6, bar, 12, 6, { fill: t.mix(t.raised, t.ink, 0.1) }), rect(sx, -6, len, 12, 6, { fill: c }), rect(mid - 1.5, -10, 3, 20, 1.5, { fill: t.ink, o: 0.55 }), ...said(o)]);
  });
  if (foot) {
    const m = said ? wrap(said.text.replace(/^\p{Ll}(?=\p{Ll}|\s)/u, (c) => c.toUpperCase()), { max: R - L - 80, size: 18, weight: 640, lines: 1 }) : null;
    const first = from[0], hint = m || wrap(`Something changes ${first.over ? 'above' : 'below'} ${knob.ends ? 'a certain point' : show(first.at)}. Try it.`, { max: R - L - 80, size: 17, weight: 560, lines: 1 });
    scene.item('note:from', { x: L, y: B - foot / 2 }, [rect(0, -foot / 2, R - L, foot, 16, { fill: said ? t.raised : t.mix(t.paper, t.raised, 0.6), stroke: said ? t.rim('gold') : t.line, sw: said ? 1.8 : 1.4 }), circle(32, 0, 7, { fill: said ? t.word('gold') : 'none', stroke: said ? t.word('gold') : t.soft, sw: 2 }), ...words(hint, 56, 0, { a: 'start', fill: said ? t.ink : t.soft })]);
  }
  scene.pace = null;
  return true;
}

module.exports = { effect, readEffect, follows, wordOf };
