'use strict';
// Building something of wood together: every measure of the ready plans, the sentences, the changes, the paper and the 3D file.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bench, write, until, sleep } = require('./holo-rig');
const { KNOWN, plan, usual, planks } = require('../src/main/buildplan/pieces');
const { roomOf } = require('../src/main/buildplan/bench');
const { scene } = require('../src/main/buildplan/scene');
const { lengths, Units } = require('../src/main/buildplan/units');
const { page } = require('../src/main/buildplan/page');
const { picture } = require('../src/main/buildplan/draw');
const own = require('../src/main/buildplan/own');
const says = require('../src/main/buildplan/says');
const { SIZES, buy, woodIn } = require('../src/main/buildplan/stock');
const { readBack } = require('../src/main/holo/files');

const near = (a, b, off = 0.7) => Math.abs(a - b) <= off;
const span = (parts) => { const r = parts.map(roomOf); return [0, 1, 2].map((k) => Math.max(...r.map((x) => x.max[k])) - Math.min(...r.map((x) => x.min[k]))); };
const MANY = [];
for (const id in KNOWN) for (const kind of ['cm', 'in']) {
  const u = usual(id, kind), k = KNOWN[id];
  MANY.push([id, { kind }], [id, { kind, w: u.w * 1.37, h: u.h * 0.83, d: u.d * 1.19 }], [id, { kind, w: 1, h: 1, d: 1 }], [id, { kind, w: 1e5, h: 1e5, d: 1e5 }]);
  for (const wood of k.woods) MANY.push([id, { kind, wood }]);
}

test('each ready plan is as large as it was asked for, and all of it holds together', () => {
  for (const [id, o] of MANY) {
    const p = plan(id, o), name = `${id} ${JSON.stringify(o)}`, real = span(p.parts), box = id === 'birdhouse' ? null : p.size;
    if (box) box.forEach((v, i) => assert.ok(near(real[i], v, 1), `${name}: ${'whd'[i]} is ${real[i]}, not ${v}`));
    assert.ok(Math.min(...p.parts.map((q) => roomOf(q).min[1])) > (id === 'birdhouse' ? -200 : -0.7), `${name} stands on the floor`);
    for (const q of p.parts) for (const v of [q.l, q.w, q.t, ...q.at]) assert.ok(Number.isFinite(v), `${name}: ${q.name}`);
    for (const q of p.parts) assert.ok(q.l > 5 && q.w > 5 && q.t > 1, `${name}: ${q.name} is ${q.l} × ${q.w} × ${q.t}`);
    // No two pieces in the same place. Leaning ones, and what is sawn at an angle, are looked at in the pictures.
    const plain = p.parts.filter((q) => !q.turn && !q.points);
    plain.forEach((a, i) => plain.slice(i + 1).forEach((b) => {
      const [r, s] = [roomOf(a), roomOf(b)], o3 = [0, 1, 2].map((k) => Math.min(r.max[k], s.max[k]) - Math.max(r.min[k], s.min[k]));
      assert.ok(Math.min(...o3) < 0.7, `${name}: ${a.name} runs ${Math.min(...o3).toFixed(1)} mm into ${b.name}`);
    }));
  }
});

test('every piece of a ready plan is fixed to another one, and every step brings something', () => {
  for (const [id, o] of MANY) {
    const p = plan(id, o), name = `${id} ${JSON.stringify(o)}`, joined = new Set(p.steps.flatMap((s) => s.joints.flatMap((j) => [j.a, j.b])));
    for (const q of p.parts) if (q.stock !== 'bought' && !(id === 'frame' && /strip|Back/.test(q.name)) && q.name !== 'Top') assert.ok(joined.has(q.id), `${name}: ${q.name} hangs on nothing`);
    for (const j of p.steps.flatMap((s) => s.joints)) assert.ok(j.at.every(Number.isFinite) && j.places.flat().every(Number.isFinite), name);
    assert.equal(p.steps.flatMap((s) => s.parts).length, p.parts.length, name);
    for (const s of p.steps) assert.ok(s.title && s.text.length > 30 && s.text.length < 330, `${name}: ${s.title}`);
    // A piece can only be fixed to what is there already.
    const step = new Map(p.parts.map((q) => [q.id, q.step]));
    p.steps.forEach((s, i) => s.joints.forEach((j) => assert.ok(step.get(j.a) <= i && step.get(j.b) <= i, name)));
  }
});

test('the boards to buy hold every piece once, with room for the saw, and none lies on another', () => {
  for (const [id, o] of MANY) {
    const p = plan(id, o), name = `${id} ${JSON.stringify(o)}`, want = {}, got = {};
    for (const q of p.pieces) want[q.letter] = q.n;
    for (const b of p.buy) {
      for (const q of b.placed) {
        got[q.letter] = (got[q.letter] || 0) + 1;
        assert.ok(q.x >= -0.01 && q.x + q.l <= b.size[0] + 0.7, `${name}: ${q.letter} reaches over the end of the board`);
        if (b.stock !== 'stick') assert.ok(q.y >= -0.01 && q.y + q.w <= b.size[1] + 0.7, `${name}: ${q.letter} reaches over the side of the board`);
      }
      b.placed.forEach((q, i) => b.placed.slice(i + 1).forEach((r) => {
        const apart = q.x + q.l <= r.x + 0.01 || r.x + r.l <= q.x + 0.01 || (b.stock !== 'stick' && (q.y + q.w <= r.y + 0.01 || r.y + r.w <= q.y + 0.01));
        assert.ok(apart, `${name}: ${q.letter} and ${r.letter} lie on each other`);
      }));
    }
    for (const letter in want) if (!p.big.length) assert.equal(got[letter], want[letter], `${name}: ${letter}`);
    assert.ok(p.waste >= 0 && p.waste < 0.96, `${name}: ${p.waste}`);
  }
});

test('a wide bookshelf gets an upright, a wide table a cross rail, and what cannot be is said', () => {
  assert.ok(!plan('bookshelf', {}).parts.some((p) => p.name === 'Upright'));
  assert.ok(plan('bookshelf', { w: 1300 }).parts.some((p) => p.name === 'Upright'));
  assert.ok(plan('desk', { w: 1600 }).parts.some((p) => p.name === 'Cross rail'));
  const p = plan('bookshelf', { w: 9000, wood: 'larch' });
  assert.deepEqual(p.kept, [{ axis: 'w', mm: 2400 }, { wood: 'larch', instead: 'pine' }]);
  assert.equal(plan('planter', { wood: 'mdf' }).o.wood, 'larch'); // MDF swells in the rain
  assert.equal(plan('stool', { wood: 'mdf' }).o.wood, 'plywood');
  const holes = (o) => plan('birdhouse', o).parts.find((q) => q.name === 'Front');
  for (const o of [{}, { h: 190 }, { h: 420, hole: 45 }]) { const f = holes(o), [y, , r] = f.holes[0]; assert.ok(y + r < f.l / 2 - 5 && y - r > -f.l / 2 + 40, JSON.stringify(o)); }
  const rows = planks(360, 95, 8);
  assert.ok(near(rows.at(-1).at + rows.at(-1).wide / 2, 180, 0.1) && near(rows[0].at - rows[0].wide / 2, -180, 0.1));
});

test('lengths as people say them', () => {
  const mm = (t) => lengths(t).list.map((l) => l.mm && Math.round(l.mm));
  assert.deepEqual(mm('80 cm wide and 2 meters tall'), [800, 2000]);
  assert.deepEqual(mm('one metre twenty by 40 centimetres'), [1200, 400]);
  assert.deepEqual(mm('5 foot 6'), [1676]);
  assert.deepEqual(mm('55 by 28 inches'), [1397, 711]);
  assert.ok(lengths('140 by 70').loose);
  assert.equal(new Units('in').len(782), '30 13/16"');
  assert.equal(new Units('cm').len(782), '78.2 cm');
  // Without a unit it is the one with which such a thing comes out as usual.
  assert.deepEqual(says.sizesIn('140 by 70', 'desk', { kind: 'in', base: usual('desk', 'in') }), { kind: 'cm', w: 1400, d: 700 });
  assert.equal(says.sizesIn('55 by 28', 'desk', { kind: 'cm', base: usual('desk') }).kind, 'in');
});

test('sentences that ask for a plan, and many that only sound like it', () => {
  const is = { 'help me build a bookshelf': 'bookshelf', 'I want to build a birdhouse': 'birdhouse', 'How do I build a desk, 140 by 70?': 'desk', 'Bob, can you help me build a bookshelf for my room out of oak, 80 cm wide and 2 meters tall': 'bookshelf', 'show me how to build a step stool': 'stool', 'give me plans for a wall shelf': 'wallshelf', "let's build a bench for the garden": 'bench', 'I want to make a picture frame': 'frame', 'how to build a raised garden bed 4 feet by 2 feet': 'planter', 'help me make a wooden box': 'box', 'help me build a coffee table': 'table', 'I need a cut list for a bookshelf 90 wide': 'bookshelf', 'help me build a birdhouse for blue tits': 'birdhouse', 'I want to build a dog house': 'own', 'how do I build a chicken coop': 'own', 'I am going to build a picnic table': 'own', 'how would I build a nightstand': 'own' };
  for (const [t, id] of Object.entries(is)) assert.equal(says.wish(t)?.id, id, t);
  for (const t of ['help me build a website', 'how do I make a table in Word', 'I want to make a table', 'help me make a table of my expenses', 'build me an app', 'how do I build muscle', 'make the bed', 'I want to build a table in Excel', 'help me build a budget', 'how do I make a frame in Photoshop', 'build a hologram of a house', 'help me build a PC', 'how do I make a box plot', 'I want to make a bookshelf in Minecraft', 'help me build a team', 'I want to make a drawing of a desk', 'help me plan a trip', 'I need to make a reservation for a table', 'how do I make a bar chart', 'how do I build a house of cards', 'help me make a desktop shortcut', 'help me make a slide deck', 'help me build a deck for my presentation', 'help me make a frame for my essay', 'I want to build something', 'help me build my confidence', 'help me make a text box'])
    assert.equal(says.wish(t), null, t);
});

test('it stands there at once and for nothing, with one question, and comes together step by step', async (t) => {
  const { say, on, sent, asked, talk } = bench(t, { plans: true });
  const first = await say('How do I build a desk, 140 by 70?');
  assert.match(first, /It is 140 centimeters wide, 74 high and 70 deep, in pine: 10 pieces, 4 steps\. Is pine all right\?/);
  assert.equal((first.match(/\?/g) || []).length, 1);
  await until(() => on());
  assert.equal(on().plan.i, -1);
  assert.deepEqual(on().plan.dims, ['140 cm', '74 cm', '70 cm']);
  assert.match(await say('yes'), /^Step 1 of 4\. Make the two ends\./);
  assert.match(await say('next'), /^Step 2 of 4\./);
  assert.deepEqual(sent.filter((x) => x.channel === 'holo:plan').map((x) => x.data.i), [0, 1]);
  assert.match(await say('show me that joint'), /^Pocket holes: long rail to leg\. Drill 2 slanted holes/);
  assert.equal(typeof sent.at(-1).data.joint, 'number');
  assert.match(await say('step 4'), /^Step 4 of 4/);
  assert.match(await say('next'), /last step/);
  assert.match(await say('what tools do I need'), /pocket-hole jig/i);
  assert.match(await say('how do I cut the boards'), /% is left over/);
  assert.match(await say('how many screws do I need'), /18 pocket-hole screws/);
  assert.match(await say('how long is the leg'), /Leg: 72\.2 × 7 cm/);
  assert.match(await say('how much weight can it hold'), /can’t judge/);
  assert.match(await say('what will it cost'), /don’t know the prices/);
  assert.deepEqual([asked.length, talk.paid], [0, 0]);
});

test('another size or wood is worked out on the PC, stays at the same step, and can be undone', async (t) => {
  const { say, on, asked, plans } = bench(t, { plans: true });
  await say('help me build a bookshelf 80 cm wide');
  await until(() => on());
  await say('next');
  const size = () => plans.plan().size.map(Math.round);
  assert.match(await say('make it 20 cm wider'), /Now it is 100 centimeters wide/);
  await until(() => on().plan.i === 0 && on().plan.dims[0] === '100 cm');
  assert.deepEqual(size(), [1000, 1800, 280]);
  assert.match(await say('make it 2 metres high'), /200 centimeters high/);
  assert.match(await say('make it out of oak'), /Now it is oak/);
  assert.match(await say('with 6 shelves'), /6 shelves.*7 rows/);
  assert.match(await say('make it 5 metres wide'), /240 centimeters is as far as I plan it wide/);
  assert.match(await say('undo'), /One step back/);
  assert.deepEqual(size(), [1000, 2000, 280]);
  assert.match(await say('switch to inches'), /Now in inches/);
  assert.deepEqual(plans.plan().size.map((v) => Math.round((v / 25.4) * 100) / 100), [39, 79, 11]);
  assert.equal(plans.plan().t, undefined);
  assert.equal(await say('make the font bigger'), null);
  assert.equal(await say('next song'), null);
  assert.equal(asked.length, 0);
});

test('the panel does the same as the voice, without a word', async (t) => {
  const { say, on, heard, plans, captions } = bench(t, { plans: true });
  await say('help me build a planter box');
  await until(() => on());
  const press = async (m) => (heard['holo:plan'](m), await sleep(5));
  await press({ do: 'next' });
  assert.equal(plans.now().i, 0);
  await press({ do: 'joint', k: 0 });
  assert.equal(plans.now().joint, 0);
  await press({ do: 'step', i: 0 });
  assert.equal(plans.now().joint, null);
  await press({ do: 'back' });
  assert.equal(plans.now().i, -1);
  await press({ do: 'size', axis: 'w', by: 1 });
  assert.equal(plans.plan().size[0], 850);
  await press({ do: 'size', axis: 'w', by: -1 });
  assert.equal(plans.plan().size[0], 800);
  await press({ do: 'wood', value: 'oak' });
  assert.equal(plans.plan().o.wood, 'oak');
  await press({ do: 'unit', value: 'in' });
  assert.equal(plans.plan().u.kind, 'in');
  assert.deepEqual(captions, []);
});

test('what to buy: each board once, with how many of it, in words as they stand in the shop', () => {
  const { lines } = require('../src/main/buildplan/words');
  for (const [id, o] of MANY) {
    const p = plan(id, o), shop = lines.shopping(p), bare = shop.map((t) => t.replace(/^\d+ × /, ''));
    assert.equal(new Set(bare).size, bare.length, `${id}: ${shop.join(' | ')}`);
    assert.equal(shop.reduce((n, t) => n + Number(/^(\d+) × /.exec(t)?.[1] || 1), 0), p.buy.length);
    for (const t of shop) assert.ok(!/\d\.\d{3}|NaN|undefined|Edge-glued [^,]*, \d×/.test(t), t);
  }
  assert.ok(lines.shopping(plan('desk', { kind: 'in' })).some((t) => /^Pine board, 1×6, 8 feet$/.test(t)));
});

test('on paper: every piece, board and step, and the drawings do not hide what is in front', async (t) => {
  for (const id in KNOWN) {
    const p = plan(id, {}), html = page(p, { fonts: false });
    for (const q of p.pieces) assert.ok(html.includes(`<span class="letter">${q.letter}</span>`), id);
    for (const s of p.steps) assert.ok(html.includes(s.title.replace(/'/g, '&#39;')) || html.includes(s.title), `${id}: ${s.title}`);
    assert.equal((html.match(/<svg/g) || []).length, 1 + p.steps.length + new Set(p.buy.map((b) => JSON.stringify([b.name, b.size, b.placed]))).size, id);
    assert.ok(!/NaN|undefined|Infinity/.test(html), id);
    assert.ok(!/<script|http:\/\/(?!www\.w3)/.test(html), id);
  }
  // The top of a table is drawn after its legs, the front of a box after its back.
  const { sorted } = require('../src/main/buildplan/draw'), order = sorted(plan('table', {}).parts).map((p) => p.name);
  assert.equal(order.at(-1), 'Top');
  assert.ok(picture(plan('desk', {}), { dims: true }).includes('140 cm'));
  const { say, on, plans, home } = bench(t, { plans: true });
  await say('help me build a bench');
  await until(() => on());
  let printed = '';
  plans.paper = { pdf: async (h, { title }) => Buffer.from(`%PDF-1.7 ${title} ${h.length}`), print: async (h) => ((printed = h), true) };
  assert.match(await say('save it as a pdf'), /Saved in your Documents, in Bob: Plan Bench\.pdf/);
  assert.ok(fs.readFileSync(path.join(home, 'Bob', 'Plan Bench.pdf'), 'utf8').startsWith('%PDF-1.7 Bench'));
  assert.match(await say('print it'), /on its way/);
  assert.match(printed, /Step by step/);
  plans.paper = { pdf: async () => Buffer.from('nothing') };
  assert.match(await say('save it as a pdf'), /could not make the PDF/); // never "saved" when it was not
});

test('as a 3D file a plan has its real size', async (t) => {
  for (const id in KNOWN) {
    const p = plan(id, {}), m = scene(p), got = readBack(await write(m, 'stl', { size: 0, by: m.by }), 'stl'), real = span(p.parts);
    // STL stands with z up: wide, deep, high. Screws may stand out a hair.
    [real[0], real[2], real[1]].forEach((v, i) => assert.ok(near(got.size[i], v, Math.max(8, v * 0.02)), `${id}: ${got.size} is not ${real}`));
  }
  const { say, on, home } = bench(t, { plans: true });
  await say('help me build a storage box');
  await until(() => on());
  assert.match(await say('save it as a 3D file'), /It has its real size/);
  const { size } = readBack(fs.readFileSync(path.join(home, 'Bob', 'Storage box.glb')), 'glb');
  assert.ok(near(size[0], 600, 8) && near(size[1], 350, 8) && near(size[2], 400, 8), String(size));
});

// A dog house as a model writes it: a few millimetres off here and there
const DOG = () => ({ title: 'Dog house', about: 'For a dog of middle size.', outside: true, steps: [{ title: 'Make the floor', text: 'Screw the floor on two feet.' }, { title: 'Put up the walls', text: 'Fix the sides, the back and the front.' }, { title: 'Put on the roof', text: 'Screw it down.' }], tools: [], safety: [], notes: [],
  parts: [['Foot', 1, 700, 95, 45, 'xzy', [0, 22, 200]], ['Foot', 1, 700, 95, 45, 'xzy', [0, 22, -200]], ['Floor', 1, 700, 600, 18, 'xzy', [0, 54, 0]], ['Side', 2, 600, 500, 18, 'zyx', [-359, 295, 0]], ['Side', 2, 600, 500, 18, 'zyx', [361, 295, 0]], ['Back', 2, 700, 500, 18, 'xyz', [0, 315, -291]], ['Front left', 2, 500, 200, 18, 'yxz', [-250, 314, 291]], ['Front right', 2, 500, 200, 18, 'yxz', [250, 314, 291]], ['Roof', 3, 800, 700, 18, 'xzy', [0, 580, 0]]].map(([name, step, l, w, t, lie, at]) => ({ name, step, l, w, t, lie, at })) });

test('a plan by the model is put right on the PC: gaps, pieces in each other, thickness, twice the same', () => {
  const m = own.read(DOG());
  m.parts.push({ ...structuredClone(m.parts[0]) });
  m.parts[4].t = 19; // boards are 18 here
  m.parts.forEach((p) => own.snap(p, SIZES.cm));
  assert.deepEqual(own.mend(m.parts), []);
  assert.equal(m.parts.length, 9);
  assert.equal(own.standing(m.parts).size, 9);
  m.parts.forEach((a, i) => m.parts.slice(i + 1).forEach((b) => { const [r, s] = [roomOf(a), roomOf(b)]; assert.ok(Math.min(...[0, 1, 2].map((k) => Math.min(r.max[k], s.max[k]) - Math.max(r.min[k], s.min[k]))) < 0.7, `${a.name} and ${b.name}`); }));
  // Far off is not guessed at.
  const far = own.read(DOG());
  far.parts[8].at[1] = 900;
  far.parts.forEach((p) => own.snap(p, SIZES.cm));
  assert.match(own.mend(far.parts).join(), /Roof.*touches nothing/);
  assert.equal(own.read({ parts: 'x' }), null);
  assert.equal(own.read(null), null);
  // Wider without the model: what crosses the middle gets longer, and all still touches.
  const wide = own.stretch(m.parts, 0, 200);
  assert.ok(near(span(wide)[0], span(m.parts)[0] + 200) && own.standing(wide).size === 9 && !own.mend(wide).length);
});

test('every shelf, step and bar of a ready plan is fixed at both ends, also in odd sizes', () => {
  const heights = [205, 251, 283, 297, 311, 350, 333.3, 417, 523, 611];
  const all = [...MANY, ...heights.flatMap((h) => ['cm', 'in'].map((kind) => ['planter', { kind, h }])), ...[1000, 1300, 1600, 2050, 2400].flatMap((w) => ['cm', 'in'].map((kind) => ['bookshelf', { kind, w }]))];
  for (const [id, o] of all) {
    const p = plan(id, o), name = `${id} ${JSON.stringify(o)}`, by = new Map(p.parts.map((q) => [q.id, q])), ends = (q, what) => p.steps.flatMap((s) => s.joints).filter((j) => j.a === q.id || j.b === q.id).map((j) => by.get(j.a === q.id ? j.b : j.a)).filter((x) => what.test(x.name));
    for (const q of p.parts) {
      if (id === 'bookshelf' && q.name === 'Shelf') { const at = ends(q, /Side|Upright/).map((x) => Math.sign(x.at[0] - q.at[0])).sort(); assert.deepEqual(at, [-1, 1], `${name}: a shelf hangs on one end`); }
      if (id === 'planter' && q.name === 'Floor bar') assert.equal(ends(q, /Long board/).length, 1, `${name}: a floor bar holds on nothing`);
      if (id === 'stool' && /^(?:Step|Top)$/.test(q.name)) assert.equal(ends(q, /Side/).length, 2, `${name}: ${q.name} is not fixed to the sides`);
    }
    for (const j of p.steps.flatMap((s) => s.joints)) if (/screw|nail/.test(j.kind)) assert.ok(j.places.length, `${name}: a joint without a screw`);
    // The cut list and the drawing are the same pieces.
    for (const c of p.pieces) {
      const mine = p.parts.filter((q) => q.letter === c.letter);
      assert.equal(mine.length, c.n, `${name}: ${c.name}`);
      for (const q of mine) assert.ok(near(q.l, c.l, 0.8) && near(q.w, c.w, 0.8) && near(q.t, c.t, 0.01), `${name}: ${c.name}`);
    }
    assert.equal(p.pieces.reduce((n, c) => n + c.n, 0), p.parts.filter((q) => q.stock !== 'bought').length, name);
  }
});

test('a back that is wider than a sheet is cut the other way round, and oak stays oak', () => {
  const back = plan('bookshelf', { w: 1300, h: 1000 });
  assert.deepEqual(back.big, []);
  for (const b of back.buy) {
    for (const q of b.placed) assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.l <= b.size[0] + 0.01 && q.y + q.w <= b.size[1] + 0.01);
    b.placed.forEach((q, i) => b.placed.slice(i + 1).forEach((r) => assert.ok(q.x + q.l <= r.x + 0.01 || r.x + r.l <= q.x + 0.01 || q.y + q.w <= r.y + 0.01 || r.y + r.w <= q.y + 0.01)));
  }
  // With a grain it stays as it is.
  const got = buy([{ letter: 'A', name: 'Panel', l: 1000, w: 1300, t: 18, stock: 'board', n: 1 }], { wood: 'plywood' });
  assert.deepEqual(got.big, ['A']);
  for (const [said, wood] of [['oak wood', 'oak'], ['solid walnut wood', 'oak'], ['douglas fir', 'larch'], ['fir', 'pine'], ['cedar wood', 'larch'], ['ply wood', 'plywood'], ['hard wood', 'oak'], ['soft wood', 'pine'], ['wood', 'pine'], ['birch plywood', 'plywood'], ['a dog', null]]) assert.equal(woodIn(said), wood, said);
  const o = plan('table', { wood: woodIn('a table of oak wood') });
  assert.ok(o.buy.every((b) => /oak/i.test(b.name)), o.buy.map((b) => b.name).join());
});

test('several lengths in a row, fractions and "1 m 05" are read as they are meant', () => {
  const mm = (t) => lengths(t).list.map((l) => l.mm && Math.round(l.mm));
  for (const [said, want] of [['80 cm 30 cm 20 cm', [800, 300, 200]], ['80 cm 30 cm', [800, 300]], ['1 m 05', [1050]], ['1 m 20', [1200]], ['1 m 250', [1250]], ['1 m 5 cm', [1050]], ['2 m 40 cm', [2400]], ['2 m high 40 cm deep', [2000, 400]], ['1.2 m 60 cm deep', [1200, 600]], ['1 m 80 wide, 30 deep', [1800, 300]], ['3/4 inch', [19]], ['2 1/2 feet', [762]], ['2½ inches', [64]], ['2 ½ inches', [64]], ['1/2 m', [500]], ['5 foot 6', [1676]], ['5 ft 6 in 2 ft', [1676, 610]], ['55" 28"', [1397, 711]], ['32 x 72 x 12 inches', [813, 1829, 305]]]) assert.deepEqual(mm(said), want, said);
});

test('an own design that would tip over, break off or has something in the air is told so, and sound ones are not', () => {
  const made = (title, parts, more = {}) => { const m = own.read({ title, steps: [{ title: 'Build it', text: 'Build it.' }], ...more, parts: parts.map(([name, l, w, t, lie, at, turn]) => ({ name, step: 1, l, w, t, lie, at, turn })) }); m.parts.forEach((p) => own.snap(p, SIZES.cm)); return own.mend(m.parts, m).join('; '); };
  const legs = (x, z, h) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => ['Leg', h, 45, 45, 'yxz', [a, h / 2, b]]), post = [['Foot', 400, 400, 18, 'xzy', [0, 9, 0]], ['Post', 500, 70, 70, 'yxz', [0, 268, 0]]], sides = [-200, 200].map((x) => ['Side', 600, 400, 18, 'yzx', [x, 300, 0]]);
  // sound
  assert.equal(made('Side table', [...legs(200, 200, 480), ['Top', 500, 500, 18, 'xzy', [0, 489, 0]]]), '');
  assert.equal(made('Chair', [...legs(190, 190, 430), ['Seat', 430, 430, 18, 'xzy', [0, 439, 0]], ['Back', 430, 400, 18, 'xyz', [0, 648, -206]]]), '');
  assert.equal(made('Plant stand', [...post, ['Top', 400, 400, 18, 'xzy', [0, 527, 0]]]), '');
  assert.equal(made('Sign', [['Front', 900, 500, 18, 'yxz', [0, 440, 140], [-17, 0, 0]], ['Back', 900, 500, 18, 'yxz', [0, 440, -140], [17, 0, 0]]]), '');
  assert.equal(made('Bird feeder', [['Side', 300, 250, 18, 'yzx', [-159, 150, 0]], ['Side', 300, 250, 18, 'yzx', [159, 150, 0]], ['Floor', 300, 250, 18, 'xzy', [0, 9, 0]], ['Roof', 220, 300, 18, 'xzy', [-95, 345, 0], [0, 0, 25]], ['Roof', 220, 300, 18, 'xzy', [95, 345, 0], [0, 0, -25]]]), '');
  const rack = [['Board', 900, 120, 18, 'yxz', [0, 450, 0]], ['Shelf', 120, 100, 18, 'xzy', [0, 700, 59]]];
  assert.equal(made('Coat rack', rack, { notes: ['Screw it to the wall.'] }), '');
  // not sound
  assert.match(made('Coat rack', rack), /tip over/);
  assert.match(made('Room divider', [['Panel', 1700, 600, 18, 'yxz', [0, 850, 0]], ['Rail', 600, 45, 18, 'xyz', [0, 1650, 18]]]), /tip over/);
  assert.match(made('Desk arm', [...post, ['Shelf', 900, 250, 18, 'xzy', [485, 400, 0]]]), /tip over.*Shelf is held at one end only/);
  assert.match(made('Cupboard', [...sides, ['Top', 418, 400, 18, 'xzy', [0, 609, 0]], ['Roof', 400, 300, 18, 'xzy', [0, 800, 300], [45, 0, 0]]]), /Roof.*touches nothing/);
  assert.match(made('Cupboard', [...sides, ['Top', 418, 400, 18, 'xzy', [0, 609, 0]], ['Brace', 900, 45, 45, 'xyz', [0, 300, 0], [0, 0, 30]]]), /Brace runs \d+ mm into Side/);
});

test('something he does not know by heart costs one question, says so before and after, and is planned like the rest', async (t) => {
  const { say, on, asked, captions, plans, talk } = bench(t, { plans: true, reply: () => own.read(DOG()) });
  const said = await say('I want to build a dog house');
  assert.match(captions[0], /plan a dog house.*costs about 1¢/);
  assert.match(said, /9 pieces, 3 steps\. That cost 0\.3¢\. Say next/);
  assert.equal(asked.length, 1);
  await until(() => on());
  assert.match(await say('next'), /Step 1 of 3\. Make the floor/);
  assert.match(await say('make it 20 cm wider'), /Now it is 100 centimeters wide/);
  assert.match(await say('undo'), /as it was/);
  assert.ok(plans.plan().notes.some((n) => /cannot judge/.test(n)));
  assert.equal(asked.length, 1);
  assert.ok(near(talk.paid, 0.0031, 1e-6));
});

test('one that does not hold together is asked about once more and never shown broken; without a key he says what he knows', async (t) => {
  const bad = () => { const d = DOG(); d.parts.forEach((p, i) => i > 2 && (p.at = [i * 500, 900 + i * 300, 0])); return own.read(d); };
  const a = bench(t, { plans: true, reply: bad });
  assert.match(await a.say('how do I build a dog house'), /could not work out a plan.*That cost 0\.6¢.*By heart I know/);
  assert.equal(a.asked.length, 2);
  assert.equal(a.on(), null);
  let n = 0;
  const b = bench(t, { plans: true, reply: () => (n++ ? own.read(DOG()) : bad()) });
  assert.match(await b.say('how do I build a dog house'), /9 pieces/);
  assert.equal(b.asked.length, 2);
  const c = bench(t, { plans: true, key: false });
  assert.match(await c.say('how do I build a dog house'), /need your OpenAI key\. By heart I know a bookshelf/);
  assert.equal(c.asked.length, 0);
  const bed = own.read(DOG());
  const d = bench(t, { plans: true, reply: () => bed });
  await d.say('I want to build a loft bed');
  assert.match(d.plans.plan().safety[0], /carpenter/);
});

test('started by another part of Bob, with or without a size', async (t) => {
  const { plans, on } = bench(t, { plans: true, land: 'US' });
  assert.match((await plans.start({ what: 'a bookshelf' })).answer, /32 inches wide, 72 high and 12 deep/);
  await until(() => on());
  assert.match((await plans.start({ what: 'desk, 140 by 70 cm in oak' })).answer, /140 centimeters wide, 74 high.*oak/);
  assert.equal(await plans.start({ what: 'a website' }), null);
  assert.equal(await plans.start({}), null);
});

test('where the graphics cannot do 3D he says so, and the plan is there on paper', async (t) => {
  const a = bench(t, { plans: true });
  a.plans.paper = { pdf: async () => Buffer.from('%PDF-1.7 plan'), print: async () => true };
  const { makeWindow } = a.ctx;
  a.ctx.makeWindow = () => { const w = makeWindow(); process.nextTick(() => w.webContents.emit('render-process-gone')); return w; };
  const said = await a.say('help me build a bookshelf');
  assert.match(said, /can’t show it in 3D.*on paper.*Saved in your Documents, in Bob: Plan Bookshelf\.pdf/);
  assert.equal(a.plans.now(), null);
  assert.ok(fs.existsSync(path.join(a.home, 'Bob', 'Plan Bookshelf.pdf')));
});

test('who builds saws for half an hour and looks things up elsewhere: "next" is about the plan all the same, until something else was asked for', async (t) => {
  const { himself } = require('./self-rig'), { ctx, agent, say } = await himself(t, { voice: 'off' }), { makeWindow } = ctx, clock = Date.now;
  t.after(() => (Date.now = clock));
  let front = 7, asked = 0;
  ctx.input.listWindows = () => [{ id: front, title: 'Notes', exe: 'notepad.exe', front: true }];
  ctx.makeWindow = (name, ...more) => { const w = makeWindow(name, ...more); if (name === 'holo') setImmediate(() => w.ready()); return w; };
  agent.socket.create = async () => (asked++, { id: 'r1', usage: { input_tokens: 1, output_tokens: 1 }, output: [] });
  await say('help me build a bookshelf, 80 cm wide');
  const plans = ctx.parts.buildplan;
  assert.equal(plans.now()?.i, -1);
  let gone = 0;
  const later = (min) => (gone += min);
  Date.now = () => clock() + gone * 60e3;
  front = 8; // they have clicked into another window
  assert.match((await say('next')).text, /^Step 1 of 5/);
  later(35), front = 7;
  assert.match((await say('next')).text, /^Step 2 of 5/);
  later(20), front = 8;
  assert.match((await say('show me that joint')).text, /Drill 3 holes/);
  later(20);
  assert.match((await say('make it 20 cm wider')).text, /100 centimeters wide/);
  assert.equal(asked, 0); // all of it on this PC
  // Something else since, long ago and elsewhere: a bare "next" may be about anything now, but a step is still a step.
  assert.ok((await say('what is 12 times 12')).text.includes('144'));
  later(20), front = 7;
  await say('next');
  assert.equal(plans.now().i, 1);
  assert.match((await say('next step')).text, /^Step 3 of 6/); // wider, it has a step more
});
