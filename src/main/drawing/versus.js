'use strict';
// Things held against each other. Two stand on either side of what is compared: yes and no
// are signs that judge nothing (an exhaust is no merit), amounts of one kind are bars in their true proportion, and what is the same in
// both reaches from one to the other. Three or four stand in columns under their pictures.
const { body, item, pair, list, powers } = require('./parse');
const { pictureOf, plate } = require('./plates');
const { drawPic } = require('./pics');
const { amount } = require('./ruler');
const { rect, path, circle, text, words, wrap, widthOf } = require('./page');
const { mark, cut, block, L, R, wide, B, high } = require('./forms');
const { TOP, W } = require('./stage');

const n1 = (v) => Number(v.toFixed(1));
/** A thing that is called by a colour has it. */
const named = (s) => /^(?:red|blue|green|gold|teal|violet|pink|coral)$/.exec(String(s || '').toLowerCase())?.[0];
const YES = /^(?:yes|true|✓|✔|both)(?:[,:]\s+(\S.*))?$/i, NO = /^(?:no|false|none|x|✗|✘|-|–)(?:[,:]\s+(\S.*))?$/i;

/** The lines as rows of cells, the first of them the heads. "Alive: no, only in a cell, yes" keeps its words where the commas can be told apart. */
function gridOf(lines) {
  const rows = body(lines, { keep: true }).rows.map(({ text: r }, i) => {
    if (!i) r = r.replace(/^\s*:\s*(?=[^\s:-])/, ''); // ": Blue, Red" has nothing over the first column
    if (r.includes('|')) return r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const [name, rest] = pair(r);
    return rest !== null ? [name, ...list(rest)] : list(r);
  }).filter((r) => !r.every((c) => /^:?-*:?$/.test(c)));
  if (rows.length < 2) return null;
  const n = Math.max(...rows.slice(1).map((r) => r.length));
  if (rows[0].length === n - 1 && rows.slice(1).every((r) => r.length === n)) rows[0].unshift('');
  return rows.some((r) => r.length !== n) ? null : rows;
}
const cellOf = (s) => {
  const v = powers(item(s).label), yes = YES.exec(v), no = !yes && NO.exec(v), sign = yes ? 1 : no || !v ? 0 : -1;
  return { sign, said: sign < 0 ? v : (yes || no)?.[1] || (sign ? 'Yes' : 'No'), num: sign < 0 ? amount(s) : null };
};

const ASPECT = /^(?:|features?|aspects?|propert(?:y|ies)|criteri(?:on|a)|what|topic|quality|trait|measure|point|question)$/i;
/**
 * "Side | Goes to | Pressure" with "Right | the lungs | 25 mmHg" below: here the rows are what is compared, and the heads are
 * what is told of each. It shows when a column has one unit all the way down and no row has one all across.
 */
function turned(grid) {
  const [head, ...rows] = grid;
  if (rows.length < 2 || rows.length > 4 || ASPECT.test(head[0].trim()) || rows.some((r) => r.length !== head.length)) return grid;
  const kinds = rows.map((r) => r.slice(1).map((c) => cellOf(c).num?.kind ?? null)), one = (l) => l.every((k) => k !== null && k === l[0]);
  return kinds.some(one) || !head.slice(1).some((_, i) => one(kinds.map((k) => k[i]))) ? grid : head.map((_, i) => grid.map((r) => r[i]));
}

function versus(scene, lines) {
  const t = scene.theme, written = gridOf(lines), grid = written && turned(written);
  if (!grid || grid.length > 8 || grid[0].length < 3 || grid[0].length > 5) return false;
  const [head, ...rows] = grid, sides = head.slice(1).map((s, i) => { const it = item(s); return { ...it, hue: it.color ?? named(it.label) ?? (i * 2) % 8, pic: pictureOf(it.label, it.icon, t.world) }; });
  if (sides.some((s) => !s.label) || rows.some((r) => !item(r[0]).label)) return false;
  const all = rows.map((r) => ({ name: item(r[0]).label, of: r.slice(1).map(cellOf) }));
  for (const q of all) {
    const nums = q.of.map((c) => c.num), top = Math.max(...nums.map((a) => a?.v || 0));
    q.bars = nums.every((a) => a && a.kind === nums[0].kind) && top > Math.min(...nums.map((a) => a.v)) * 1.1 ? nums.map((a) => a.v / top) : null;
    q.same = new Set(q.of.map((c) => `${c.sign}${c.said.toLowerCase()}`)).size === 1;
  }
  return sides.length === 2 ? two(scene, sides, all) : several(scene, sides, all);
}

function two(scene, sides, all) {
  const t = scene.theme, yes = t.mix(t.raised, t.ink, 0.78), half = (wide - 20) / 2, n = all.length, top = n > 5 ? 100 : 124, art = n > 5 ? 88 : 110, mid = Math.min(166, Math.max(...all.map((r) => widthOf(r.name, 16.5, 680))) + 34);
  for (const size of n > 4 ? [17, 16.4, 15] : [19, 17.5, 16.4, 15]) {
    const m = all.map((r) => ({ ...r, name: block(r.name, mid - 24, 16.5, { weight: 680, lines: 2, lead: 1.2 }), m: r.of.map((c) => block(c.said, half - mid / 2 - (c.sign < 0 ? 44 : 78), size, { weight: 620, lines: 3 })) }));
    const need = m.map((q) => Math.max(q.name.h + 16, ...q.m.map((b) => b.h), 30) + (q.bars ? 34 : 18)), sum = need.reduce((a, b) => a + b, 0), spare = (high - top - 10 - sum) / n;
    if (spare < 0 || cut(...m.flatMap((q) => [q.name, ...q.m]))) continue;
    const more = Math.min(26, spare), h = top + 10 + sum + more * n, y0 = TOP + (high - h) / 2;
    sides.forEach((s, i) => {
      const name = block(s.label, half - art - 70, 25, { weight: 720, lines: 2, lead: 1.18 }), px = i ? half - art / 2 - 18 : art / 2 + 18;
      scene.item(`s:${i}`, { x: L + i * (half + 20), y: y0, enter: 'pop' }, [...plate(scene, 0, 0, half, h, s.hue, { split: top }), drawPic(scene, s.pic, px, top / 2, art, { hue: t.colour(s.hue) }), ...words(name, i ? half - art - 34 : art + 34, top / 2, { a: i ? 'end' : 'start', fill: t.ink })]);
    });
    if (sides.some((s) => cut(block(s.label, half - art - 70, 25, { weight: 720, lines: 2, lead: 1.18 })))) return false;
    let y = y0 + top + 5;
    m.forEach((q, i) => {
      const rh = need[i] + more, cy = rh / 2, els = [], from = mid / 2 + 20;
      if (i) els.push(path(`M${n1(-half + 14)} 0H${n1(-mid / 2 - 14)}M${n1(mid / 2 + 14)} 0H${n1(half - 14)}`, { stroke: t.line, sw: 1.4 }));
      // What both have in common goes through from side to side.
      if (q.same) { const w = Math.max(...q.m.map((b) => b.w)) + (q.of[0].sign < 0 ? 0 : 38), tall = Math.max(q.m[0].h, q.name.h) + 18; els.push(rect(-from - w - 16, cy - tall / 2, (from + w + 16) * 2, tall, Math.min(18, tall / 2), { fill: t.mix(t.raised, t.ink, t.dark ? 0.12 : 0.07) })); }
      q.m.forEach((b, k) => {
        const s = k ? 1 : -1, c = q.of[k], up = q.bars ? -8 : 0, a = k ? 'start' : 'end', x = s * (from + (c.sign < 0 ? 0 : 38));
        if (c.sign >= 0) els.push(...mark(t, c.sign === 1, s * (from + 14), cy, 14, t.grey, yes));
        els.push(...words(b, x, cy + up, { a, fill: t.ink }));
        if (q.bars) {
          const room = half - mid / 2 - 40, w = Math.max(5, room * q.bars[k]), by = cy + up + b.h / 2 + 5;
          els.push(rect(s > 0 ? from : -from - room, by, room, 9, 4.5, { fill: t.line, o: 0.6 }), rect(s > 0 ? from : -from - w, by, w, 9, Math.min(4.5, w / 2), { fill: t.colour(sides[k].hue) }));
        }
      });
      els.push(rect(-mid / 2, cy - q.name.h / 2 - 8, mid, q.name.h + 16, Math.min(18, q.name.h / 2 + 8), { fill: t.solid }), ...words(q.name, 0, cy, { fill: t.onSolid }));
      scene.item(`r:${i}`, { x: W / 2, y, enter: 'up' }, els);
      y += rh;
    });
    scene.item('vs', { x: W / 2, y: y0 + top / 2, enter: 'pop' }, [circle(0, 0, 25, { fill: t.paper }), circle(0, 0, 21, { fill: t.solid }), text('vs', 0, -1, 17, { b: 720, fill: t.onSolid })]);
    return true;
  }
  return false;
}

function several(scene, sides, all) {
  const t = scene.theme, yes = t.mix(t.raised, t.ink, 0.78), n = sides.length, gap = 14;
  for (const size of [17.5, 16.4, 15]) {
    const side = Math.min(190, Math.max(...all.map((r) => widthOf(r.name, 16.5, 700))) + 22), w = (wide - side - gap * n) / n, top = all.length > 4 ? 112 : 136, names = sides.map((s) => block(s.label, w - 22, 20, { weight: 720, lines: 2, lead: 1.18 }));
    const m = all.map((r) => ({ ...r, name: block(r.name, side - 12, 16.5, { weight: 700, lines: 2, lead: 1.2 }), m: r.of.map((c) => block(c.said, w - (c.sign < 0 ? 28 : 62), size, { weight: 600, lines: 3 })) }));
    const need = m.map((q) => Math.max(q.name.h, ...q.m.map((b) => b.h), 30) + (q.bars ? 32 : 18)), sum = need.reduce((a, b) => a + b, 0), spare = (high - top - 8 - sum) / m.length;
    if (spare < 0 || cut(...names, ...m.flatMap((q) => [q.name, ...q.m]))) continue;
    const more = Math.min(26, spare), h = top + 8 + sum + more * m.length, y0 = TOP + (high - h) / 2, X = (i) => L + side + gap + i * (w + gap);
    sides.forEach((s, i) => scene.item(`s:${i}`, { x: X(i), y: y0, enter: 'pop' }, [...plate(scene, 0, 0, w, h, s.hue, { split: top }), drawPic(scene, s.pic, w / 2, (top - names[i].h - 8) / 2 + 2, top - names[i].h - 16, { hue: t.colour(s.hue) }), ...words(names[i], w / 2, top - 7 - names[i].h / 2, { fill: t.ink })]));
    let y = y0 + top + 4;
    m.forEach((q, i) => {
      const rh = need[i] + more, cy = rh / 2, els = [path(`M0 0H${n1(side)}${sides.map((_, k) => `M${n1(X(k) - L + 12)} 0h${n1(w - 24)}`).join('')}`, { stroke: t.line, sw: 1.4 }), ...words(q.name, 0, cy, { a: 'start', fill: t.ink })];
      q.m.forEach((b, k) => {
        const c = q.of[k], up = q.bars ? -7 : 0, mx = X(k) - L + w / 2, shift = c.sign < 0 ? 0 : 17;
        if (c.sign >= 0) els.push(...mark(t, c.sign === 1, mx - b.w / 2 - 6, cy, 13, t.grey, yes));
        els.push(...words(b, mx + shift, cy + up, { fill: t.ink }));
        if (q.bars) els.push(rect(mx - w / 2 + 16, cy + up + b.h / 2 + 4, w - 32, 8, 4, { fill: t.line, o: 0.6 }), rect(mx - w / 2 + 16, cy + up + b.h / 2 + 4, Math.max(5, (w - 32) * q.bars[k]), 8, Math.min(4, ((w - 32) * q.bars[k]) / 2), { fill: t.colour(sides[k].hue) }));
      });
      scene.item(`r:${i}`, { x: L, y, enter: 'up' }, els);
      y += rh;
    });
    return true;
  }
  return false;
}

module.exports = { versus, named };
