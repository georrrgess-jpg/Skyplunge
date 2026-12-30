'use strict';
// Tinkercad has no buttons for its holes and shapes, so Bob works out pixels and typed steps. Here a pretend one, drawn after
// other people's data (./tinkercad-judge.js), says what each click and each step really came to.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('./tinkercad-judge');
const { locate, SIGHT } = require('../src/main/craft/tinkercad/canvas');
const { route, boxOf } = require('../src/main/craft/tinkercad/wires');
const circuit = require('../src/main/craft/tinkercad/circuit');
const solids = require('../src/main/craft/tinkercad/solids');
const pack = require('../src/main/packs/tinkercad');
const { parseLine } = require('../src/main/parser');
const { OPS } = require('../src/main/ops');
const { NOTES, INSTRUCTIONS, notesFor } = require('../src/main/prompt');
const { playwright } = require('./access-checks');

/** Clicks holes that were asked for, seen only through holes that were judged up to SIGHT pixels wrong. */
function clicks(n, { corners, turns = [0], lean = 0, mirror = 0, pitch = [9, 40], miscount = false, seed = 5 }) {
  const roll = J.dice(seed), pick = (list) => list[Math.floor(roll(0, list.length))], sum = { given: 0, right: 0, inside: 0 };
  for (let k = 0; k < n; k++) {
    const kind = pick(['small', 'mini', 'full']), cols = J.DRAWN[kind].cols, step = roll(...pitch);
    const map = J.lay(J.drawn(kind, { plusOuter: [roll() < 0.5, roll() < 0.5], slip: pick([0, 0.5]) }), { pitch: step, turn: pick(turns) + roll(-lean, lean), at: [roll(50, 900), roll(50, 600)], mirrored: roll() < mirror });
    const names = corners(cols), all = [...map.keys()].filter((h) => names.length > 2 || !/^[+-]/.test(h));
    if (kind !== 'mini' && names.length > 2) names.push('+t1', '-b1');
    const seen = names.map((name, i) => {
      const p = map.get(miscount && !i ? `${name[0]}${Number(name.slice(1)) + 1}` : name);
      return [name, ...p.map((v) => Math.round(v + roll(-SIGHT, SIGHT)))];
    });
    const want = pick(all), at = locate({ board: kind, seen, want: [want] }).at[want];
    if (!at) continue;
    sum.given++;
    const h = J.hit(map, at, step);
    if (h.name === want) sum.right++;
    if (h.name === want && h.inside) sum.inside++;
  }
  return sum;
}

test('2000 holes are hit, each seen from three others that were judged two pixels wrong', () => {
  const three = (c) => ['a1', 'j1', `a${c}`];
  for (const o of [{ corners: three }, { corners: three, turns: [0, 30, 60, 90, 180, 270], lean: 5 }, { corners: three, turns: [0, 90], mirror: 0.5 }, { corners: (c) => ['a1', `j${c}`] }]) {
    const s = clicks(2000, o);
    assert.ok(s.given >= 1990, `only ${s.given} places given`);
    assert.equal(s.right, s.given);
    assert.ok(s.inside / s.given > 0.97, `${s.inside} of ${s.given} in the hole itself`);
  }
});

test('a hole that was miscounted is noticed instead of clicking beside', () => {
  const s = clicks(2000, { corners: (c) => ['a1', 'j1', `a${c}`], miscount: true, pitch: [12, 40] });
  assert.ok(s.given <= 2, `${s.given} places given`);
  const seen = [['a1', 212, 400], ['j1', 200, 268], ['a30', 548, 400], ['j30', 548, 268], ['e15', 368, 352]];
  assert.match(locate({ seen, want: ['b3'] }).notes.join(' '), /a1 seems to be wrong/);
  assert.match(locate({ seen: [['a1', 200, 400], ['j30', 560, 200]], want: ['b3'] }).notes.join(' '), /angle.*third one/);
});

test('too small, too little or too far away: he asks to look again and gives no place', () => {
  const none = (o, re) => { const r = locate(o); assert.deepEqual(r.at, {}); assert.match(r.notes.join(' '), re); };
  none({ seen: [['a1', 100, 100], ['a30', 260, 100], ['j1', 100, 40]], want: ['c5'] }, /zoom in/i);
  none({ seen: [['a1', 100, 100]], want: ['c5'] }, /second and a third/);
  none({ seen: [], want: ['c5'] }, /two or three holes/);
  none({ seen: [['a1', 100, 100], ['b1', 100, 88]], want: ['c30'] }, /too far/);
  none({ seen: [['a1', 200, 400], ['j1', 200, 268], ['a30', 548, 400]], want: ['uno.13'] }, /pins far apart/);
  none({ board: 'mini', seen: [['a1', 200, 400], ['j1', 200, 268], ['a17', 392, 400]], want: ['+t1'] }, /no such hole/);
  // Where + is, and where a rail begins, differs from board to board.
  const r = locate({ seen: [['a1', 200, 400], ['j1', 200, 268], ['a30', 548, 400]], want: ['+t4'] });
  assert.deepEqual([Object.keys(r.at), Object.keys(r.about)], [[], ['+t4']]);
});

test('every pin of an Uno, also over the odd gap between 7 and 8, and with one pin seen beside a known board', () => {
  const roll = J.dice(3);
  let n = 0;
  for (let k = 0; k < 60; k++) {
    const pitch = roll(9, 30), map = J.lay(J.uno(), { pitch, at: [roll(300, 600), roll(200, 500)], turn: k % 3 ? 0 : 90 }), see = (name) => [name, ...map.get(name).map((v) => Math.round(v + roll(-SIGHT, SIGHT)))];
    const want = [...map.keys()], { at } = locate({ seen: ['uno.13', 'uno.0', 'uno.a5'].map(see), want });
    for (const name of want) { assert.equal(J.hit(map, at[name], pitch).name, name); n++; }
  }
  assert.equal(n, 60 * 31);
  const at = [260, 300], board = J.lay(J.drawn('small'), { pitch: 14, at }), uno = J.lay(J.uno(), { pitch: 14, at: [400, 700] }), all = ['a1', 'j1', 'a30'].map((h) => [h, ...board.get(h).map(Math.round)]);
  const one = locate({ seen: [...all, ['uno.7', ...uno.get('uno.7').map(Math.round)]], want: ['uno.8', 'uno.gnd1', 'uno.a0'] });
  for (const name of ['uno.8', 'uno.gnd1', 'uno.a0']) assert.equal(J.hit(uno, one.at[name], 14).name, name);
});

test('a wire bends only where there is no hole, and goes around the parts', () => {
  const roll = J.dice(11), kinds = ['small', 'mini', 'full'];
  let bends = 0, crossed = 0, wires = 0;
  for (let k = 0; k < 40; k++) {
    const kind = kinds[k % 3], holes = J.drawn(kind), top = J.DRAWN[kind].rows, unit = J.DRAWN[kind].step;
    const place = (name) => { const [, x, y] = holes.find((h) => h[0] === name); return [x - J.DRAWN[kind].x / unit, top.a / unit - y]; }; // as boards.js counts
    const any = () => `${'abcdefghij'[Math.floor(roll(0, 10))]}${1 + Math.floor(roll(0, J.DRAWN[kind].cols))}`, list = Array.from({ length: 5 }, () => ({ a: place(any()), b: place(any()) }));
    const chip = boxOf([place('e8'), place('f11')], 0.35), uno = { x1: 0, x2: 27, y1: -30, y2: -9 };
    for (const [i, way] of route(list, { board: kind, bodies: [chip], others: [uno] }).entries()) {
      wires++;
      for (const p of way) {
        bends++;
        for (const [name, x, y] of holes) assert.ok(Math.hypot(x - J.DRAWN[kind].x / unit - p[0], top.a / unit - y - p[1]) > 0.85, `a bend beside ${name}`);
        assert.ok(!(p[0] > uno.x1 && p[0] < uno.x2 && p[1] > uno.y1 && p[1] < uno.y2), 'a bend on the Uno');
      }
      const all = [list[i].a, ...way, list[i].b], over = all.slice(1).some((q, m) => [0.25, 0.5, 0.75].some((t) => { const x = all[m][0] + t * (q[0] - all[m][0]), y = all[m][1] + t * (q[1] - all[m][1]); return x > chip.x1 + 0.4 && x < chip.x2 - 0.4 && y > chip.y1 + 0.4 && y < chip.y2 - 0.4; }));
      if (over) crossed++;
      assert.ok(way.length <= 5, `${way.length} bends`);
    }
  }
  assert.ok(bends > 200 && crossed <= wires * 0.03, `${crossed} of ${wires} wires over the chip`);
});

const BLINK = {
  board: 'small', places: [{ part: 'R1', type: 'resistor', value: '220 ohm', pins: { 1: 'c10', 2: 'c14' } }, { part: 'D1', type: 'led', pins: { A: 'd14', C: 'd15' } }, { part: 'U1', type: 'oled', pins: {} }],
  wires: [{ from: 'a10', to: 'uno.13', color: 'green', net: 'led' }, { from: 'a15', to: '-b12', color: 'black', net: 'GND' }, { from: '-b3', to: 'uno.GND', color: 'black', net: 'GND' }],
};
test('a circuit becomes steps: parts before wires, ground before signals, each with what must be seen', () => {
  const first = circuit.plan(BLINK), said = circuit.lines(first);
  assert.ok(!first.ready);
  assert.match(said, /Breadboard Small.*Arduino Uno R3.*leave the view alone.*holes a1=X,Y.*search Resistor, set 220 ohm.*search LED.*wire a15 to -b12.*wire a10 to uno\.13.*Start Simulation/s);
  assert.match(said, /no oled.*Wokwi/);
  assert.ok(first.steps.every((s) => s.do && s.expect && s.do.length < 330));
  // Once the holes were seen, each step has its pixels, and each click hits what is meant.
  const board = J.lay(J.drawn('small', { plusOuter: [true, false] }), { pitch: 14, at: [200, 120] }), uno = J.lay(J.uno(), { pitch: 14, at: [420, 600] }), map = new Map([...board, ...uno]);
  const seen = ['a1', 'j1', 'a30', '-b1', 'uno.13', 'uno.0', 'uno.a5'].map((n) => [n, ...map.get(n).map(Math.round)]), then = circuit.plan(BLINK, seen);
  assert.ok(then.ready, circuit.lines(then));
  for (const s of then.steps.filter((x) => x.do.startsWith('wire'))) {
    const [, a, b] = /^wire (\S+) to (\S+):/.exec(s.do), clicked = [...s.do.matchAll(/click (-?\d+),(-?\d+)/g)].map((m) => J.hit(map, [Number(m[1]), Number(m[2])], 14).name);
    assert.deepEqual([clicked[0], clicked.at(-1)], [a, b.replace('GND', 'gnd2')], s.do);
    assert.ok(clicked.slice(1, -1).every((n) => !n), `${s.do}: a bend on ${clicked}`);
  }
  assert.throws(() => circuit.plan({ ...BLINK, wires: [{ from: 'a99', to: 'b1' }] }), /a99/);
});

test('what the circuit tool planned fits into a real board: same nets, and chips the right way round', async () => {
  const { parse } = require('../src/main/craft/circuit/parse'), breadboard = require('../src/main/craft/circuit/breadboard'), { GOOD } = require('./circuit-examples');
  const CHIPS = `board uno\npart u1 74hc595\n${Array.from({ length: 8 }, (_, i) => `part r${i} resistor 220\npart d${i} led red\nnet A${i}: u1.Q${i} r${i}.1\nnet B${i}: r${i}.2 d${i}.A`).join('\n')}\nnet DS: u1.DS board.11\nnet SH: u1.SHCP board.13\nnet ST: u1.STCP board.10\nnet V: u1.VCC u1.MR board.5V\nnet GND: u1.GND u1.OE ${Array.from({ length: 8 }, (_, i) => `d${i}.C`).join(' ')} board.GND`;
  let chips = 0, wires = 0, bends = 0;
  for (const [title, text] of Object.entries({ ...GOOD, CHIPS })) {
    const c = parse(text), p = breadboard.plan(c);
    if (c.board && c.board.key !== 'uno') { assert.throws(() => circuit.fromCraft(c, p, breadboard.where), /Wokwi/); continue; }
    const mine = circuit.fromCraft(c, p, breadboard.where), kind = mine.board;
    const board = J.lay(J.drawn(kind), { pitch: 14, at: [150, 120] }), uno = J.lay(J.uno(), { pitch: 14, at: [420, 600] }), map = new Map([...board, ...uno]), px = (n) => map.get(n.toLowerCase().replace(/gnd\.(\d)$/, 'gnd$1').replace('3.3v', '3v3'));
    const seen = ['a1', 'j1', `a${J.DRAWN[kind].cols}`, '+t1', '-b1', 'uno.13', 'uno.0', 'uno.a5'].map((n) => [n, ...map.get(n).map(Math.round)]);
    // What metal joins, read from the drawing: five in a column, a rail, a wire, and what a button or the Uno joins inside.
    const up = new Map(), root = (x) => { while (up.has(x)) x = up.get(x); return x; }, join = (a, b) => { const [x, y] = [root(a), root(b)]; if (x !== y) up.set(x, y); };
    const metal = (n) => (/^[a-j]\d+$/.test(n) ? `${n[0] < 'f' ? 'low' : 'high'}${n.slice(1)}` : /^[+-][tb]/.test(n) ? n.slice(0, 2) : n.toLowerCase().replace(/^uno\.gnd.*$/, 'uno.gnd'));
    for (const q of mine.places) for (const [pin, h] of Object.entries(q.pins)) join(`${q.part}.${pin.replace(/^([12])b$/, '$1')}`.toLowerCase(), metal(h));
    for (const w of mine.wires) join(metal(w.from), metal(w.to));
    const roots = c.nets.map((n) => new Set(n.pins.map((x) => root(metal(x.replace(/^board\./, 'uno.'))))));
    roots.forEach((r, i) => assert.equal(r.size, 1, `${title}: ${c.nets[i].name}`));
    assert.equal(new Set(roots.map((r) => [...r][0])).size, c.nets.length, `${title}: two nets touch`);
    // A chip is seen from above: its legs run round it against the clock.
    for (const q of mine.places) if (/^(?:l293d|74hc595|7segment)$/.test(q.type)) {
      const at = Object.values(q.pins).map(px), turn = at.reduce((sum, [x, y], i) => { const [u, v] = at[(i + 1) % at.length]; return sum + x * v - u * y; }, 0);
      assert.ok(turn < 0, `${q.part} would have to go in mirrored`); // y runs down on a screen
      chips++;
    }
    const then = circuit.plan(mine, seen);
    for (const s of then.steps.filter((x) => x.do.startsWith('wire'))) {
      const [, a, b] = /^wire (\S+) to (\S+):/.exec(s.do), clicks = s.do.split(/; (?:colour .*)?/).map((x) => /click (-?\d+),(-?\d+)$/.exec(x)?.slice(1).map(Number)).filter(Boolean), names = clicks.map((q) => J.hit(map, q, 14).name);
      if (px(a)) assert.equal(names[0] && px(names[0]), px(a), s.do);
      if (px(b)) assert.equal(names.at(-1) && px(names.at(-1)), px(b), s.do);
      if (px(a) && px(b)) { assert.ok(names.slice(1, -1).every((n) => !n), `${title}: ${s.do}`); bends += names.length - 2; }
      wires++;
    }
  }
  assert.ok(chips >= 2 && wires > 60, `${chips} chips, ${wires} wires, ${bends} bends`);
  // And as a line for the model.
  const batch = { notes: [] }, agent = {};
  pack.last = (tool) => (tool === 'circuit' ? { title: 'Blink', folder: 'C:\\Bob', source: GOOD['Blinking LED'] } : null);
  await OPS.get('tinker').run(agent, parseLine('tinker circuit'), { batch });
  assert.match(batch.notes[0], /“Blink”, step by step.*search Resistor, set 220.*uno\.13.*paste the sketch.*Start Simulation.*void loop/s);
  await OPS.get('holes').run(agent, parseLine('holes a1=200,300 j1=200,135 a30=635,300 +t1=222,93 -b1=222,357 uno.13=300,500 uno.0=504,500 uno.A5=504,785'), { batch });
  await OPS.get('tinker').run(agent, parseLine('tinker circuit'), { batch });
  assert.match(batch.notes[2], /wire uno\.13 to \w+: click 300,500;/);
  pack.last = null;
});

/** What the pretend workplane has after the steps, against the list: each shape at its place, and material in the same places */
function check(parts, roll) {
  const p = solids.plan(parts), { leaves, canvas } = J.build(p.steps), want = parts.map((q) => { const b = solids.around(q); return { q, lo: b.lo.map((v, i) => v + (p.shift[i] || 0)), box: b.hi.map((v, i) => v - b.lo[i]) }; });
  assert.equal(leaves.length, parts.length);
  const left = [...leaves], close = (a, b) => a.every((v, k) => Math.abs(v - b[k]) < 0.02);
  for (const w of want) {
    const i = left.findIndex((m) => m.shape === w.q.shape && m.hole === !!w.q.hole && close(m.lo, w.lo) && close(m.box, w.box));
    assert.ok(i >= 0, `${w.q.name || w.q.shape} is not at ${w.lo}`);
    assert.ok(left.splice(i, 1)[0].lo.every((v, k) => k > 1 || v >= -0.001), 'nothing on the other side of the ruler');
  }
  // The same said without steps: in a group its holes cut its solids; holes of no group cut the solids of none, or all when there are no others.
  const inside = (w, at) => at.every((v, i) => v > w.lo[i] && v < w.lo[i] + w.box[i]), loose = want.filter((w) => !w.q.group), all = loose.every((w) => w.q.hole);
  const there = (at) => {
    const some = (list, hole) => list.some((w) => !!w.q.hole === hole && inside(w, at)), cut = some(loose, true);
    const inGroup = [...new Set(want.map((w) => w.q.group).filter(Boolean))].some((g) => { const l = want.filter((w) => w.q.group === g); return some(l, false) && !some(l, true); });
    return (inGroup && !(all && cut)) || (some(loose, false) && !cut);
  };
  for (let i = 0; roll && i < 300; i++) {
    const w = want[Math.floor(roll(0, want.length))], at = w.lo.map((v, k) => v + roll(0, 1) * w.box[k]);
    if (want.some((x) => at.some((v, k) => Math.abs(v - x.lo[k]) < 0.05 || Math.abs(v - x.lo[k] - x.box[k]) < 0.05))) continue;
    assert.equal(J.solidAt(canvas, at), there(at), `material at ${at}`);
  }
  return p;
}

test('a model of native shapes: the typed steps put every solid and every hole where it belongs', () => {
  const box = [
    { shape: 'Box', name: 'Body', size: [60, 40, 20], at: [0, 0, 0], group: 'case', params: { Radius: 2 } }, { shape: 'Box', name: 'Inside', size: [56, 36, 20], at: [0, 0, 2], group: 'case', hole: true },
    ...[0, 1, 2, 3, 4].map((i) => ({ shape: 'Cylinder', name: 'Vent', size: [4, 4, 10], at: [-20 + 10 * i, -20, 5], turn: [90, 0, 0], group: 'case', hole: true })),
    { shape: 'Box', name: 'Lid', size: [60, 40, 2], at: [0, 60, 0], group: 'lid' }, { shape: 'Cylinder', name: 'Knob', size: [10, 10, 8], at: [0, 60, 2], group: 'lid' },
  ];
  const roll = J.dice(2), p = check(box, roll);
  assert.equal(p.steps.filter((s) => /ctrl\+d x3/.test(s.do)).length, 1, 'five alike in a row are typed once');
  assert.ok(p.steps.length < 20, `${p.steps.length} steps`);
  // Large ones get a larger workplane; holes that belong to nobody go through everything.
  assert.deepEqual(solids.plan([{ shape: 'Box', size: [320, 40, 5], at: [0, 0, 0] }]).bed, [350, 200]);
  check([{ shape: 'Box', size: [320, 40, 5], at: [160, 20, 0] }], roll);
  check([...box, { shape: 'Cylinder', size: [5, 5, 60], at: [25, 15, -5], hole: true }], roll);
  assert.throws(() => solids.plan([{ shape: 'Dodecahedron', size: [1, 1, 1], at: [0, 0, 0] }]), /no shape/);
  assert.throws(() => solids.plan([{ shape: 'Box', size: [1, 0, 1], at: [0, 0, 0] }]), /needs a size/);
  assert.match(solids.lines(p), /^How to do these[^]*\n1\. key r;/);
});

test('200 models at random stand as planned', () => {
  const roll = J.dice(21), pick = (l) => l[Math.floor(roll(0, l.length))], r1 = (a, b) => Math.round(roll(a, b) * 10) / 10;
  let n = 0;
  for (let k = 0; k < 200; k++) {
    const parts = Array.from({ length: 1 + Math.floor(roll(0, 9)) }, () => ({ shape: pick(solids.SHAPES), size: [r1(2, 60), r1(2, 60), r1(1, 40)], at: [r1(-60, 60), r1(-60, 60), r1(0, 30)], turn: pick([[0, 0, 0], [90, 0, 0], [0, 90, 0], [0, 0, 90], [90, 0, 90], [180, 0, 0]]), hole: roll() < 0.3, group: pick(['a', 'b', undefined]) }));
    for (const g of ['a', 'b']) { const l = parts.filter((q) => q.group === g); if (l.length && l.every((q) => q.hole)) l[0].hole = false; } // a hole alone in a group cuts whatever comes later
    const first = parts[0], [dx, dy] = [r1(-8, 8), r1(-8, 8)];
    if (roll() < 0.5) for (let i = 1; i < 5; i++) parts.push({ ...first, at: [first.at[0] + i * dx, first.at[1] + i * dy, first.at[2]] });
    check(parts, roll);
    n += parts.length;
  }
  assert.ok(n > 1000, `${n} solids`);
});

test('groups within groups, as the shape tool lists them, are built from the inside out', () => {
  const roll = J.dice(8), r1 = (a, b) => Math.round(roll(a, b) * 10) / 10;
  let nested = 0, points = 0;
  for (let k = 0; k < 150; k++) {
    // As a design is written: a group starts with a solid, and what follows is cut from it; either may be a group itself.
    const items = [], groups = [], leaf = (hole, group) => {
      const size = [r1(4, 50), r1(4, 50), r1(4, 40)], corner = [r1(-40, 40), r1(-40, 40)];
      items.push({ n: items.length + 1, shape: 'Box', size, turn: [0, 0, 0], params: {}, corner, at: [corner[0] + size[0] / 2, corner[1] + size[1] / 2, r1(0, 20)], hole, group });
    };
    const grow = (hole, group, deep) => {
      if (deep > 2 || roll() < 0.45) return leaf(hole, group);
      const id = groups.push({ id: groups.length + 1, in: group, hole, op: 'difference' });
      if (group) nested++;
      grow(false, id, deep + 1);
      for (let i = roll(0, 2.5); i > 0; i--) grow(true, id, deep + 1);
    };
    for (let i = roll(0.5, 3); i > 0; i--) grow(false, 0, 0);
    const p = solids.plan({ items, groups }), { leaves, canvas } = J.build(p.steps);
    assert.equal(leaves.length, items.length);
    const inside = (i, at) => at[0] > i.corner[0] && at[0] < i.corner[0] + i.size[0] && at[1] > i.corner[1] && at[1] < i.corner[1] + i.size[1] && at[2] > i.at[2] && at[2] < i.at[2] + i.size[2];
    const has = (id, at, hole) => items.some((i) => i.group === id && i.hole === hole && inside(i, at)) || groups.some((g) => g.in === id && g.hole === hole && has(g.id, at, false) && !has(g.id, at, true));
    for (let i = 0; i < 200; i++, points++) {
      const at = [roll(-40, 90), roll(-40, 90), roll(0, 60)];
      if (items.some((q) => [0, 1].some((d) => Math.abs(at[d] - q.corner[d]) < 0.03 || Math.abs(at[d] - q.corner[d] - q.size[d]) < 0.03) || Math.abs(at[2] - q.at[2]) < 0.03 || Math.abs(at[2] - q.at[2] - q.size[2]) < 0.03)) continue;
      assert.equal(J.solidAt(canvas, [at[0] + p.shift[0], at[1] + p.shift[1], at[2]]), has(0, at, false));
    }
  }
  assert.ok(nested > 60 && points === 30000, `${nested} nested`);
  assert.ok(solids.plan({ items: [{ n: 1, shape: 'Import', size: [1, 1, 1], at: [0, 0, 0], corner: [0, 0] }], groups: [] }).whole);
});

test('the line `holes` is read, answers in pixels and remembers what was seen', async () => {
  const bob = {}, run = async (line) => { const batch = { notes: [] }; await OPS.get('holes').run(bob, parseLine(line), { batch }); return batch.notes.join(' '); };
  await assert.rejects(run('holes: a12'), /say first where/);
  const said = await run('holes a1=200,400 j1=(200,268), a30=548,400 +t1=206,232 uno.13=420,600 uno.0=592,600: a12 +t3 a5>uno.8 512,300>a12 -b2');
  assert.match(said, /a12 332,400 · \+t3 230,232/);
  assert.match(said, /Wire a5 to uno\.8: click 248 400, click .*click 483 600/);
  assert.match(said, /by -180 across and 100 down, so from X Y to X-180 Y\+100/);
  assert.match(said, /not for a click: -b2/);
  assert.match(await run('holes: b3 c4'), /b3 224,388 · c4 236,376/);
  await assert.rejects(run('holes a1=200,400 a30=548,400 j9=200,268: a4'), /do not fit/);
  await assert.rejects(run('holes: b3'), /say first/, 'what did not fit is forgotten');
  await assert.rejects(run('holes a31=1,1: b3'), /small, mini or full/);
  for (const bad of ['holes', 'holes nonsense=here: a1', 'holes a1=1,2: 300,200', 'holes a1=1,2 b2=3,4: a1>b2>c3']) assert.throws(() => parseLine(bad), /holes a1=X,Y/, bad);
  assert.match(await run('holes full a1=100,500 j1=100,368 a63=844,500: a63'), /a63 844,500/);
});

test('what the shape tool made last is told as steps for Tinkercad', async () => {
  const shelf = [{ tool: 'shape', title: 'Old', at: 1, source: 'cube(5);' }, { tool: 'shape', title: 'Tray', at: 9, folder: 'C:\\Bob\\Tray', source: 'difference() { cube([60, 40, 20]); translate([2, 2, 2]) cube([56, 36, 30]); }' }];
  const said = async () => { const batch = { notes: [] }; await OPS.get('tinker').run({}, parseLine('tinker shape'), { batch }); return batch.notes.join(''); };
  pack.last = null;
  await assert.rejects(said(), /do that first/);
  require('../src/main/parts/tinkercad')({ parts: { craft: { list: () => shelf } } });
  const text = await said(), steps = [...text.matchAll(/^\d+\. (.*?) \| then: (.*)$/gm)].map((m) => ({ do: m[1], expect: m[2] })), { leaves, canvas } = J.build(steps);
  assert.match(text, /“Tray”, step by step/);
  assert.deepEqual(leaves.map((l) => [l.shape, l.hole, ...l.size]), [['Box', false, 60, 40, 20], ['Box', true, 56, 36, 30]]);
  assert.deepEqual([[100, 100, 1], [100, 100, 10], [71, 100, 10]].map((p) => J.solidAt(canvas, p)), [true, false, true]);
  shelf[1].source = 'for (i = [0:39]) translate([i * i, 0, 0]) cube([i + 1, 4, 5]);';
  assert.match(await said(), /press Import and choose the STL in C:\\Bob\\Tray/);
  assert.throws(() => parseLine('tinker something'), /tinker shape/);
});

test('the model hears of it only for circuits in Tinkercad', () => {
  const has = (o) => notesFor(o).some((n) => n.key === 'tinkercad.js'), note = NOTES.find((n) => n.key === 'tinkercad.js').text;
  assert.ok(has({ app: 'tinkercircuits', text: 'go on' }));
  assert.ok(has({ text: 'build a circuit with an LED in Tinkercad' }));
  for (const text of ['make a phone stand in Tinkercad', 'explain how a breadboard works', 'book a table for two']) assert.ok(!has({ text }), text);
  assert.doesNotMatch(INSTRUCTIONS, /\bholes\b.*uno/);
  assert.ok(note.length < 1050, `${note.length} letters`);
  const lines = note.split('\n').flatMap((l) => (l.startsWith('holes') ? l.split(/ {3}/).filter((x, i) => !i || /^holes/.test(x)) : [])).map((l) => l.replace(/=X,Y/g, (_, i) => `=${100 + i},${200 + i * 3}`));
  assert.ok(lines.length >= 2);
  for (const l of lines) assert.equal(parseLine(l).op, 'holes', l);
  assert.equal(pack.ops.holes.quiet, true);
});

const tool = playwright();
test('a real page agrees: 2000 clicks on a drawn board, tested by the browser itself', { skip: tool ? false : 'Playwright is not installed', timeout: 60000 }, async () => {
  const browser = await tool.chromium.launch(), roll = J.dice(99);
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 1100 } });
    let right = 0, given = 0;
    for (let k = 0; k < 20; k++) {
      const kind = ['small', 'mini'][k % 2], pitch = kind === 'small' ? roll(9, 24) : roll(9, 32), lean = k % 4 === 3 ? roll(-4, 4) : 0, d = J.DRAWN[kind];
      const holes = J.drawn(kind, { plusOuter: [k % 3 > 0, k % 5 > 1] }), pins = J.uno(), circle = (list) => list.map(([n, x, y]) => `<circle data-n="${n}" cx="${x}" cy="${y}" r=".48"/>`).join('');
      // The browser does the turning and enlarging, and says itself where a hole is and what lies under a pixel.
      await page.setContent(`<body style="margin:0"><svg width="1800" height="1100"><g transform="translate(${roll(60, 200)} ${roll(60, 200)}) rotate(${lean}) scale(${pitch})"><rect width="${d.size[0] / d.step}" height="${d.size[1] / d.step}" fill="#ddd"/>${circle(holes)}</g><g transform="translate(${roll(400, 500)} ${roll(620, 680)}) scale(${pitch * 0.8})">${circle(pins)}</g></svg>`);
      const see = (names) => page.evaluate((list) => list.map((n) => { const r = document.querySelector(`[data-n="${n}"]`).getBoundingClientRect(); return [n, r.x + r.width / 2, r.y + r.height / 2]; }), names);
      const seen = (await see(['a1', 'j1', `a${d.cols}`, ...(d.rail ? ['+t1', '-b1'] : [])])).map(([n, x, y]) => [n, Math.round(x + roll(-SIGHT, SIGHT)), Math.round(y + roll(-SIGHT, SIGHT))]);
      const want = Array.from({ length: 100 }, () => holes[Math.floor(roll(0, holes.length))][0]), { at } = locate({ board: kind, seen, want });
      const under = await page.evaluate((list) => list.map(([x, y]) => document.elementFromPoint(x, y)?.dataset.n || ''), want.map((n) => at[n] || [0, 0]));
      want.forEach((n, i) => { if (at[n]) given++; if (under[i] === n) right++; });
    }
    assert.equal(given, 2000);
    assert.ok(right >= 1990, `${right} of ${given}`);
  } finally {
    await browser.close();
  }
});
