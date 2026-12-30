'use strict';
// Finds a hole for every leg and every wire, as one would do by hand: LEDs in the upper half with their resistor across the gap,
// chips and buttons astride of it, plus and ground on the rails. What does not fit into a breadboard stands beside it.
//
//   plan(circuit) => {
//     board: 'half' | 'full',          // 30 or 63 columns
//     places: [{ part, type, pins: { A: 'h5', C: 'h6' }, rotation, beside }],   // rotation in degrees: 0 lies along the rows, 90 across the gap
//     wires: [{ from, to, color, net }],     // each end is a hole or 'part.PIN' / 'board.13' for what stands beside
//     rails: { '+t': net name, '-t': …, '+b': …, '-b': … }, legs: [{ ref, hole }] }
//
// Holes: with column 1 at the left, row j is at the top and a at the bottom, as on a real board; the gap is between f and e. The
// five holes f12 g12 h12 i12 j12 are one inside the board, and so are a12 to e12. Pin 1 of a chip is at the left in row e. On the rails: '+t5' is the fifth hole, from the left, of the plus rail at the
// top, '-b1' the first of the minus rail at the bottom; a half board has 25 on each rail, a full one 50, in groups of five.
// A button has four legs: '1' and '1b' are always joined, across the gap, and so are '2' and '2b'.
//
//   where(board, hole) => [x, y] in steps of 2.54 mm from the hole j1, the top left one, y down         verify(circuit, plan) => what is wrong, [] if nothing
const { LEGS } = require('./library');

const SIZE = { half: { cols: 30, rail: 25, from: 1.5 }, full: { cols: 63, rail: 50, from: 3 } };
const TOP = 'jihgf', LOW = 'edcba';
const COLORS = ['yellow', 'green', 'blue', 'white', 'purple', 'brown', 'pink', 'teal', 'gray', 'lime'];

/** Where a hole is, in steps of a tenth of an inch from j1. From f to e, over the gap, there are three steps. */
function where(board, hole) {
  const m = /^([a-j])(\d+)$/.exec(hole);
  if (m) { const r = 'jihgfedcba'.indexOf(m[1]); return [Number(m[2]) - 1, r < 5 ? r : r + 2]; }
  const r = /^([+-])([tb])(\d+)$/.exec(hole);
  if (!r) return null;
  const k = Number(r[3]) - 1, { from } = SIZE[board];
  return [from - 1 + k + Math.floor(k / 5), { '-t': -2.5, '+t': -3.5, '-b': 14.5, '+b': 13.5 }[r[1] + r[2]]];
}

/** Which way the legs of a part stand in a row. */
const order = (p) => (LEGS[p.name] ? LEGS[p.name].split(' ') : p.lib.pins.map((x) => x.n));

class Full extends Error {}

function attempt(c, board, wide) {
  const { cols, rail } = SIZE[board], used = new Map(), strips = new Map(), places = [], wires = [], legs = [], covered = new Set(), columns = new Set(), vertical = new Set();
  const netOf = (p, pin) => c.netOf.get(`${p.id}.${pin}`) || null, real = (n) => n && n.pins.length > 1;
  const half = (row) => (TOP.includes(row) ? 't' : 'b');
  const put = (hole, what, net) => {
    if (used.has(hole)) throw new Error(`Two legs in ${hole}`);
    used.set(hole, what);
    const m = /^([a-j])(\d+)$/.exec(hole);
    if (m) { const k = half(m[1]) + m[2], was = strips.get(k); if (was !== undefined && was !== net) throw new Error(`Two nets in the strip of ${hole}`); strips.set(k, net); }
  };
  const leg = (place, pin, hole, net) => { put(hole, `${place.part}.${pin}`, net || `open ${place.part}.${pin}`); place.pins[pin] = hole; legs.push({ ref: `${place.part}.${pin.replace(/^([12])b$/, '$1')}`, hole }); };
  const free = (row, col, n = 1) => { for (let i = 0; i < n; i++) if (col + i > cols || strips.has(half(row) + (col + i)) || columns.has(half(row) + (col + i))) return false; return true; };
  let next = 2;
  const room = (n) => { if (next + n - 1 > cols) throw new Full(); const at = next; next += n + 1; return at; };

  // ----- which net is on which rail -----
  const gnd = c.nets.find((n) => n.kind === 'gnd' && !n.apart) || c.nets.find((n) => n.kind === 'gnd');
  const weight = (n) => n.pins.filter((p) => !p.startsWith('board.')).length + (n.pins.some((p) => p.startsWith('board.')) ? 100 : 0);
  const plus = c.nets.filter((n) => n.kind === 'power' && real(n)).sort((a, b) => weight(b) - weight(a)), rails = { '-b': gnd, '-t': gnd, '+b': plus[0] || null, '+t': plus[1] || plus[0] || null };
  const onRail = (n) => !!n && (n === gnd || n === plus[0] || n === plus[1]);

  // ----- the parts -----
  const inside = c.parts.filter((p) => p.lib.sits.as !== 'beside'), two = inside.filter((p) => p.lib.sits.as === 'two'), rigid = inside.filter((p) => p.lib.sits.as !== 'two'), done = new Set();
  const signal = (n) => real(n) && !onRail(n);
  const strip = (net, side) => [...strips].filter(([k, n]) => n === net && (!side || k[0] === side)).map(([k]) => k);
  const wants = (n) => n && n.pins.some((x) => x.startsWith('board.'));

  function across(p) {
    if (done.has(p)) return;
    done.add(p);
    const [a, z] = p.lib.pins.map((x) => x.n), nets = [netOf(p, a), netOf(p, z)], flat = p.lib.sits.flat, [up, down] = flat ? ['f', 'e'] : ['g', 'd'], place = { part: p.id, type: p.type, pins: {}, rotation: 90 };
    if (!flat) for (const [i, n] of nets.entries()) { // from a leg that is there already straight over the gap
      if (!signal(n)) continue;
      for (const k of strip(n)) {
        const col = Number(k.slice(1)), top = k[0] === 't', row = top ? up : down, other = top ? down : up;
        if (used.has(row + col) || used.has(other + col) || covered.has(row + col) || !free(other, col)) continue;
        leg(place, [a, z][i], row + col, n);
        leg(place, [z, a][i], other + col, nets[1 - i]);
        places.push(place);
        return;
      }
    }
    const at = flat ? room(4) + 2 : room(1);
    if (flat) { for (const d of [-2, -1, 1, 2]) for (const h of 'tb') columns.add(h + (at + d)); }
    // Each leg on the side where the rest of its net is, so that few wires cross the gap; what goes to the board is below.
    const pull = (n) => (!signal(n) ? 0 : (strip(n, 't').length ? 3 : 0) - (strip(n, 'b').length ? 3 : 0) - (wants(n) ? 2 : 1)), first = pull(nets[1]) > pull(nets[0]) ? 1 : 0;
    leg(place, [a, z][first], up + at, nets[first]);
    leg(place, [a, z][1 - first], down + at, nets[1 - first]);
    places.push(place);
  }

  for (const p of rigid) {
    const { as, high } = p.lib.sits, place = { part: p.id, type: p.type, pins: {}, rotation: 0 }, pins = order(p);
    if (as === 'led') { const at = room(2); leg(place, 'A', `h${at}`, netOf(p, 'A')); leg(place, 'C', `h${at + 1}`, netOf(p, 'C')); } else if (as === 'button') {
      const at = room(3);
      leg(place, '1', `f${at}`, netOf(p, '1')); leg(place, '1b', `e${at}`, netOf(p, '1')); leg(place, '2', `f${at + 2}`, netOf(p, '2')); leg(place, '2b', `e${at + 2}`, netOf(p, '2'));
      columns.add(`t${at + 1}`); columns.add(`b${at + 1}`);
    } else if (as === 'dip') {
      const n = pins.length / 2, at = room(n), [low, up] = high === 6 ? ['c', 'g'] : ['e', 'f'];
      pins.forEach((pin, i) => leg(place, pin, i < n ? `${low}${at + i}` : `${up}${at + 2 * n - 1 - i}`, netOf(p, pin)));
      if (high === 6) for (let i = 0; i < n; i++) for (const r of 'fedb') covered.add(r + (at + i));
    } else {
      const toTwo = pins.some((pin) => { const n = netOf(p, pin); return signal(n) && n.pins.some((x) => two.some((t) => x.startsWith(`${t.id}.`))); });
      const row = toTwo ? 'h' : 'c', at = room(pins.length);
      pins.forEach((pin, i) => leg(place, pin, row + (at + i), netOf(p, pin)));
      if (p.type === 'pot') for (let i = 0; i < 3; i++) for (const r of toTwo ? 'ig' : 'db') covered.add(r + (at + i));
      place.rotation = 0;
    }
    places.push(place);
    done.add(p);
    // Its resistors, capacitors and diodes stand next to it.
    for (const pin of p.lib.pins) { const n = netOf(p, pin.n); if (signal(n)) for (const t of two) if (n.pins.some((x) => x.startsWith(`${t.id}.`))) across(t); }
    if (wide) next++;
  }
  for (const t of two) across(t);
  for (const p of c.parts.filter((x) => x.lib.sits.as === 'beside')) places.push({ part: p.id, type: p.type, pins: {}, rotation: 0, beside: true });

  // With two supplies, each gets the side where more of its legs are.
  if (plus[1]) { const side = (n, x) => strip(n, x).length; if (side(plus[0], 't') + side(plus[1], 'b') > side(plus[0], 'b') + side(plus[1], 't')) Object.assign(rails, { '+b': plus[1], '+t': plus[0] }); }

  // ----- the wires -----
  const spans = []; // [row, from, to] of the wires that lie along the rows
  const color = new Map(), palette = [...COLORS];
  const colorOf = (n) => { if (n === gnd || n.kind === 'gnd') return 'black'; if (n === plus[0]) return 'red'; if (n === plus[1]) return 'orange'; if (!color.has(n)) color.set(n, palette[color.size % palette.length]); return color.get(n); };
  const wire = (from, to, net) => { for (const h of [from, to]) if (where(board, h) && !h.includes('.')) put(h, `wire ${net.name}`, net); wires.push({ from, to, color: colorOf(net), net: net.name }); };
  const hole = (k, rows) => { for (const r of rows || (k[0] === 't' ? TOP : 'abcde')) { const h = r + k.slice(1); if (!used.has(h) && !covered.has(h)) return h; } return null; };
  const railHole = (sign, side, col, away) => { // the nearest free one; from outside not where another wire goes up
    const near = Array.from({ length: rail }, (_, i) => i + 1).filter((i) => !used.has(`${sign}${side}${i}`)).map((i) => [i, where(board, `${sign}${side}${i}`)[0] + 1]).filter(([, x]) => !away || ![...vertical].some((v) => Math.abs(v - x) < 0.8)).sort((a, b) => Math.abs(a[1] - col) - Math.abs(b[1] - col) || a[0] - b[0])[0];
    if (!near) throw new Full();
    vertical.add(near[1]);
    return `${sign}${side}${near[0]}`;
  };
  const railFor = (net, side) => { const sign = net === gnd ? '-' : '+', o = side === 't' ? 'b' : 't'; return rails[sign + side] === net ? [sign, side] : [sign, o]; };
  // Where a wire passes a chip or another part on its way to the other side, as a column.
  const chips = places.filter((q) => c.byId.get(q.part.toLowerCase()).lib.sits.as === 'dip').map((q) => Object.values(q.pins).map((h) => Number(h.slice(1)))).map((l) => [Math.min(...l), Math.max(...l)]);
  const around = (col) => { const chip = chips.find(([a, z]) => col >= a && col <= z); return !chip ? col - 0.5 : col - chip[0] > chip[1] - col ? chip[1] + 0.75 : chip[0] - 0.75; };
  const touched = new Set(), outside = (n) => n.pins.filter((x) => { const [id] = x.split('.'); return id === 'board' || c.byId.get(id.toLowerCase())?.lib.sits.as === 'beside'; });

  // Signals first, as they need their columns free down to the edge.
  for (const n of c.nets.filter((x) => signal(x))) {
    const ends = outside(n).filter((x, i, a) => !(x.startsWith('board.') && a.findIndex((y) => y.startsWith('board.') && c.board.joined?.some((j) => j.includes(y.slice(6)) && j.includes(x.slice(6)))) < i && a.some((y, k) => k < i && y.startsWith('board.')))), mine = strip(n);
    if (!mine.length) {
      if (ends.length === 2) { wire(ends[0], ends[1], n); continue; }
      if (ends.length < 2) continue;
      for (let left = ends.length; left > 0; left -= 3) { const at = room(1); strips.set(`b${at}`, n); mine.push(`b${at}`); }
    }
    // A joint in the upper half only gets a short bridge down, so that no long wire runs across the board.
    if (ends.length && !mine.some((k) => k[0] === 'b')) { const k = mine.find((x) => free('e', Number(x.slice(1))) && hole(x, 'fghi')); if (k) { const col = Number(k.slice(1)); wire(hole(k, 'fghi'), `e${col}`, n); mine.push(`b${col}`); } }
    const cols2 = mine.sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)) || (a[0] < b[0] ? 1 : -1));
    // Legs that are one already: over a button, and over a bridge.
    const same = new Map(cols2.map((k) => [k, k])), root = (k) => { let r = k; while (same.get(r) !== r) r = same.get(r); return r; };
    for (const w of wires) { const a = strips.get(half(w.from[0]) + w.from.slice(1)) === n && half(w.from[0]) + w.from.slice(1), b = strips.get(half(w.to[0]) + w.to.slice(1)) === n && half(w.to[0]) + w.to.slice(1); if (a && b && same.has(a) && same.has(b)) same.set(root(a), root(b)); }
    for (const pl of places) if (pl.type === 'button') for (const x of ['1', '2']) { const a = pl.pins[x], b = pl.pins[`${x}b`]; if (a && strips.get(`t${a.slice(1)}`) === n) same.set(root(`t${a.slice(1)}`), root(`b${b.slice(1)}`)); }
    for (const e of ends) {
      const low = cols2.filter((k) => k[0] === 'b' && hole(k)), k = low[0] || cols2.find((x) => hole(x));
      if (!k) throw new Full();
      const best = low.length > 1 ? low.reduce((x, y) => ([...LOW].filter((r) => used.has(r + y.slice(1))).length < [...LOW].filter((r) => used.has(r + x.slice(1))).length ? y : x)) : k;
      wire(e, hole(best), n);
      vertical.add(best[0] > 'e' ? around(Number(best.slice(1))) : Number(best.slice(1)));
    }
    for (let i = 1; i < cols2.length; i++) {
      const to = cols2[i], from = [...cols2.slice(0, i)].reverse().find((k) => root(k) !== root(to) && k[0] === to[0]) || cols2.slice(0, i).reverse().find((k) => root(k) !== root(to));
      if (!from || cols2.slice(0, i).some((k) => root(k) === root(to))) continue;
      const rows = from[0] === to[0] ? (to[0] === 't' ? 'ijghf' : 'bacde') : null;
      let pair = null;
      if (rows) for (const r of rows) { // both ends in one row, and no leg in the way
        const [x, y] = [Number(from.slice(1)), Number(to.slice(1))];
        if ([x, y].some((q) => used.has(r + q) || covered.has(r + q))) continue;
        if (spans.some(([w, l, h]) => w === r && l < y && h > x)) { pair ||= [r + x, r + y]; continue; }
        if (Array.from({ length: y - x - 1 }, (_, q) => r + (x + 1 + q)).some((h) => used.has(h) || covered.has(h))) { pair ||= [r + x, r + y]; continue; }
        pair = [r + x, r + y];
        break;
      }
      pair ||= [hole(from), hole(to)];
      if (!pair[0] || !pair[1]) throw new Full();
      if (pair[0][0] === pair[1][0]) spans.push([pair[0][0], Number(pair[0].slice(1)), Number(pair[1].slice(1))]);
      wire(pair[0], pair[1], n);
      same.set(root(from), root(to));
    }
  }
  // What hangs on plus and ground.
  const feeds = [], takes = [];
  for (const n of [gnd, plus[0], plus[1]].filter(real)) {
    for (const k of strip(n).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
      const pl = places.find((x) => x.type === 'button' && ['1', '2'].some((q) => x.pins[q] && k === `b${x.pins[q].slice(1)}`)), up = pl && `t${k.slice(1)}`;
      if (up && touched.has(up)) continue; // the upper leg of the button is connected already
      const from = hole(k);
      if (!from) throw new Full();
      const [sign, side] = railFor(n, k[0]);
      vertical.add(Number(k.slice(1)));
      const to = railHole(sign, side, side === k[0] ? Number(k.slice(1)) : around(Number(k.slice(1))), false);
      wire(from, to, n);
      touched.add(k); touched.add(sign + side);
    }
    const boards = n.pins.filter((x) => x.startsWith('board.'));
    if (boards.length) feeds.push([boards, n]);
    for (const x of outside(n).filter((y) => !y.startsWith('board.'))) (c.byId.get(x.split('.')[0].toLowerCase()).lib.source ? feeds : takes).push([[x], n]);
  }
  feeds.forEach(([from, n]) => {
    let [sign, side] = railFor(n, 'b');
    const b = c.board;
    if (rails[`${sign}t`] === n && touched.has(`${sign}t`) && !touched.has(`${sign}b`) && !takes.some((x) => x[1] === n)) side = 't'; // one rail is enough then
    let one = from[0];
    if (from.length > 1 && b) one = from.find((x) => b.bottom.includes(x.slice(6))) || from[0];
    if (n === gnd && b && from[0].startsWith('board.')) { const has = plus.flatMap((q) => q.pins.filter((x) => x.startsWith('board.') && b.rails[x.slice(6)])).map((x) => x.slice(6)), side2 = [b.top, b.bottom].find((l) => has.some((h) => l.includes(h))) || b.top, at = has.length ? side2.indexOf(has.find((h) => side2.includes(h))) : 0; one = `board.${b.gnd.slice().sort((x, y) => (side2.includes(y) - side2.includes(x)) || Math.abs(side2.indexOf(x) - at) - Math.abs(side2.indexOf(y) - at))[0]}`; }
    wire(one, railHole(sign, side, 1, true), n);
    touched.add(sign + side);
  });
  takes.forEach(([from, n]) => { const [sign, side] = railFor(n, 'b'); wire(from[0], railHole(sign, side, cols, true), n); touched.add(sign + side); });
  for (const sign of ['-', '+']) if (rails[`${sign}t`] && rails[`${sign}t`] === rails[`${sign}b`] && touched.has(`${sign}t`) && touched.has(`${sign}b`)) wire(railHole(sign, 'b', cols, true), railHole(sign, 't', cols, false), rails[`${sign}t`]);
  return { board, cols, places, wires, legs, rails: Object.fromEntries(Object.entries(rails).filter(([k]) => touched.has(k)).map(([k, n]) => [k, n.name])), colors: Object.fromEntries(c.nets.map((n) => [n.name, colorOf(n)])), extent: next, around };
}

function plan(c) {
  const tries = c.breadboard === 'full' ? [['full', true], ['full', false]] : c.breadboard === 'half' ? [['half', true], ['half', false], ['full', true], ['full', false]] : [['half', true], ['half', false], ['full', true], ['full', false]];
  for (const [board, wide] of tries) try { return attempt(c, board, wide); } catch (e) { if (!(e instanceof Full)) throw e; }
  throw Object.assign(new Error('The parts do not fit on one breadboard. Use fewer parts, or a chip such as the 74HC595 for many LEDs.'), { mend: true, full: true });
}

/** Reads the connections back out of the holes and compares them with the circuit. */
function verify(c, p) {
  const up = new Map(), root = (x) => { if (!up.has(x)) up.set(x, x); let r = x; while (up.get(r) !== r) r = up.get(r); return r; }, join = (a, b) => up.set(root(a), root(b)), wrong = [], seen = new Map();
  const metal = (h) => { const m = /^([a-j])(\d+)$/.exec(h); return m ? `${TOP.includes(m[1]) ? 't' : 'b'}${m[2]}` : /^[+-][tb]\d+$/.test(h) ? h.slice(0, 2) : h; };
  const use = (h, who) => { if (!/^(?:[a-j]\d+|[+-][tb]\d+)$/.test(h)) return; const at = where(p.board, h), m = /(\d+)$/.exec(h)[1]; if (!at || Number(m) < 1 || Number(m) > (/^[+-]/.test(h) ? SIZE[p.board].rail : SIZE[p.board].cols)) wrong.push(`${h} is no hole of this board`); if (seen.has(h)) wrong.push(`${h} holds ${seen.get(h)} and ${who}`); seen.set(h, who); };
  for (const pl of p.places) for (const [pin, h] of Object.entries(pl.pins)) { use(h, `${pl.part}.${pin}`); join(`${pl.part}.${pin.replace(/^([12])b$/, pl.type === 'button' ? '$1' : '$&')}`, metal(h)); }
  for (const w of p.wires) { use(w.from, `a wire of ${w.net}`); use(w.to, `a wire of ${w.net}`); join(metal(w.from), metal(w.to)); }
  if (c.board) { for (const g of c.board.gnd.slice(1)) join(`board.${c.board.gnd[0]}`, `board.${g}`); for (const [a, b] of c.board.joined || []) join(`board.${a}`, `board.${b}`); }
  const owner = new Map();
  for (const n of c.nets) {
    const roots = new Set(n.pins.map(root));
    if (roots.size > 1) wrong.push(`${n.name} is not joined everywhere: ${n.pins.map((x) => `${x}→${root(x)}`).join(' ')}`);
    for (const r of roots) { if (owner.has(r) && owner.get(r) !== n) wrong.push(`${n.name} and ${owner.get(r).name} touch`); owner.set(r, n); }
  }
  for (const part of c.parts) for (const pin of part.lib.pins) { const ref = `${part.id}.${pin.n}`; if (!c.netOf.has(ref) && owner.has(root(ref))) wrong.push(`${ref} should be open and touches ${owner.get(root(ref)).name}`); }
  return wrong;
}

module.exports = { plan, verify, where, SIZE };
