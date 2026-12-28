'use strict';
// Holograms: what a line says, the models Bob knows by heart, what people say to them, and how one is built from the model's reply.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build, readPart, SHAPES } = require('../src/main/holo/parse');
const { known, MODELS } = require('../src/main/holo/models');
const { MOLECULES } = require('../src/main/holo/molecules');
const { understand, wantsTold } = require('../src/main/holo/phrases');
const { opens } = require('../src/main/parts/holo');
const pack = require('../src/main/packs/holo');
const { rig } = require('./rig');

test('a line is a part: shape, size, place, looks, movement and note', () => {
  const p = readPart('Front wheel: ring 0.5 0.15 at 1 0 -2 turned 0 0 90 black x4 around y spins y 3s - Rolls, does not slide');
  assert.deepEqual([p.shape, p.size, p.at, p.turn, p.copies, p.spin, p.note], ['ring', [0.5, 0.15], [1, 0, -2], [0, 0, 90], { n: 4, axis: 'y' }, { axis: 'y', secs: 3 }, 'Rolls, does not slide']);
  assert.ok(readPart('(Bolt): tube 0.1 0.3 steel').quiet);
  assert.equal(readPart('(Bolt): tube 0.1 0.3 steel').finish, 'metal');
  assert.deepEqual(readPart('Pipe: path 0.1 0 0 0, 1 2 0').points, [[0, 0, 0], [1, 2, 0]]);
  assert.match(readPart('Thing: banana 3'), /no shape/);
  assert.match(readPart('no colon here'), /colon/);
});

test('parts hang on each other, but never in a circle, and bad lines are only left out', () => {
  const m = build('T', ['A: ball 1 in B', 'B: ball 1 in A', 'Moon: ball 0.2 orbits A 3 5s', 'what', 'C: box 1 1 1 in Nowhere']);
  assert.equal(m.parts.filter((p) => p.in).length, 1);
  assert.equal(m.parts[2].orbit.of, m.parts[0].id);
  assert.equal(m.problems.length, 1);
  assert.ok(!m.parts[3].in);
  assert.throws(() => build('T', ['what']));
});

test('every model he knows can be built, says something, and is found by each of its names', () => {
  for (const [id, { say }] of Object.entries(MODELS)) for (const name of say) {
    const m = known(name);
    assert.equal(m?.id, id, name);
    assert.ok(m.parts.length && m.about && m.title, name);
    for (const p of m.parts) {
      assert.ok(SHAPES[p.shape], `${id} ${p.name}`);
      assert.ok([...p.size, ...p.at, ...p.turn, ...(p.points || []).flat()].every(Number.isFinite), `${id} ${p.name}`);
      if (!p.quiet && /\w$/.test(p.note)) assert.ok(p.note.length < 130, p.note);
    }
    assert.equal(new Set(m.parts.map((p) => p.id)).size, m.parts.length);
  }
  for (const name of [...MOLECULES.map((n) => `${n} molecule`), 'gold atom', 'an atom', 'atom of iron', 'salt crystal', 'diamond']) {
    const m = known(name);
    assert.ok(m?.parts.every((p) => p.id && p.at && p.turn), name);
  }
  for (const name of ['rubber duck', 'water', 'my cat', 'gold', '']) assert.equal(known(name), null, name);
});

test('only what has an inside can be cut open', () => {
  for (const name of ['earth', 'cell', 'volcano', 'eye', 'pyramid', 'rocket', 'virus']) assert.ok(opens(known(name)), name);
  for (const name of ['solar system', 'dna', 'tesseract', 'gears', 'water molecule']) assert.ok(!opens(known(name)), name);
});

test('what asks for a hologram, and what does not', () => {
  for (const [text, what] of [
    ['Show me a hologram of the solar system', 'the solar system'], ['hey Bob, can you show me a volcano in 3D please', 'a volcano'], ['I want to see a hologram of the human heart', 'the human heart'], ['show me a 3D model of DNA', 'dna'],
    ['hologram of a gold atom', 'a gold atom'], ['project a black hole as a hologram', 'a black hole'], ['make a hologram of a rubber duck', 'a rubber duck'], ['show me a car engine hologram', 'car engine'], ['Let me see Saturn in three dimensions', 'saturn'],
  ]) assert.deepEqual(understand(text), { act: 'show', what }, text);
  assert.equal(understand('what holograms can you show me?').act, 'which');
  for (const text of ['play Avatar in 3D', 'watch a movie in 3D', 'show me the chart in 3D', 'open 3D viewer', 'show me a hologram of this', 'explain how a volcano works', 'draw a heart', 'search for 3D printers', 'take it apart', 'make it bigger', 'close it', "what's the mantle?", 'show me the way home', 'print a 3D model'])
    assert.equal(understand(text), null, text);
});

test('to have something explained in 3D is to see it and be told', () => {
  for (const [text, id] of [
    ['Explain how a volcano works in 3D', 'volcano'], ['give me a 3D explanation of how a car engine works', 'engine'], ['3D explanation of a black hole', 'black hole'], ['teach me about DNA with a hologram', 'dna'], ['show me how a heart works in 3D', 'heart'],
    ['In 3D, explain how a cell works', 'cell'], ['show me how the heart beats in three dimensions', 'heart'],
  ]) {
    const found = understand(text);
    assert.ok(found?.act === 'show' && found.told, text);
    assert.ok(known(found.what), `${text}: ${found.what}`);
  }
  assert.ok(!understand('show me the heart in 3D').told);
  for (const text of ['explain this in 3D', 'explain how a volcano works', 'explain it', 'explain the chart in 3D']) assert.equal(understand(text), null, text);
  for (const text of ['give me a 3D explanation of a toaster', 'explain a toaster in 3D', 'explain a toaster using 3D']) assert.ok(pack.when.test(text) && wantsTold(text), text);
  for (const text of ['make a hologram of a rubber duck', 'show me a duck in 3D']) assert.ok(!wantsTold(text), text);
});

test('with one up, it is told what to do; the less they look at it, the plainer they must be', () => {
  const m = known('earth'), on = (fresh, near) => ({ title: m.title, parts: m.parts, fresh, near });
  const all = [on(true, true), on(false, true), on(false, false)];
  const is = (text, ...want) => all.forEach((o, i) => assert.deepEqual(understand(text, o), want[i] ?? null, `${text} ${i}`));
  const apart = { act: 'apart', value: 1 }, cut = { act: 'open', value: 1 }, shut = { act: 'close', value: null };
  is('take it apart', apart, apart);
  is('cut it open', cut, cut);
  is('put it back together', { act: 'apart', value: 0 }, { act: 'apart', value: 0 });
  is('make it bigger', { act: 'size', value: 1.25 }); // the whole hologram, and not only what is in its case
  is('zoom in', { act: 'zoom', value: 1.4 });
  is('spin faster', { act: 'speed', value: 2 });
  is('make it a blueprint', { act: 'look', value: 'blueprint' });
  is('close it', shut);
  is('close the hologram', shut, shut, shut);
  is("what's the mantle?", { act: 'part', id: 'p2' }, { act: 'part', id: 'p2' });
  is('show me the outer core', { act: 'part', id: 'p1' }, { act: 'part', id: 'p1' });
  for (const text of ['save it', 'close Chrome', 'open it', 'what time is it', 'next', 'stop', 'make it friendlier', 'show me the weather', 'turn it down', 'copy that', 'scroll down', 'make it bold']) is(text);
});

test('one that he does not know is built from the lines of the model, and told what was left out', async (t) => {
  const r = rig(t), lines = [];
  let on = null;
  r.agent.holo = {
    start: (title) => (on = { title }), add: (l) => lines.push(l), writing: () => !!on && !on.done,
    finish: () => ((on.done = true), ['"nonsense" needs a name, a colon and a shape']), current: () => ({ title: 'Duck', parts: [{ name: 'Body' }] }),
  };
  r.replies = ['hologram Duck\n| Body: blob 0 0 0 1 yellow\n| nonsense\nend\ndone'];
  const { PACKS } = require('../src/main/ops');
  assert.ok(PACKS.some((p) => p.ops?.hologram));
  const { OPS } = require('../src/main/ops'), batch = { notes: [] };
  await OPS.get('hologram').run(r.agent, OPS.get('hologram').parse('Duck'), { batch });
  await OPS.get('|').run(r.agent, { text: 'Body: blob 0 0 0 1 yellow' }, { batch });
  await OPS.get('hologram').run(r.agent, OPS.get('hologram').parse('end'), { batch });
  assert.deepEqual(lines, ['Body: blob 0 0 0 1 yellow']);
  assert.match(batch.notes.join(), /left out/);
});

test('what the model is told is short, comes only when it is wanted, and every example in it can be built', () => {
  assert.ok(pack.section.length < 2300, String(pack.section.length));
  for (const text of ['make a hologram of a rubber duck', 'show me this in 3D']) assert.ok(pack.when.test(text), text);
  for (const text of ['open my mail', 'draw a cat', 'play some music']) assert.ok(!pack.when.test(text), text);
  const lines = pack.section.split('\n').filter((l) => /^\| (?!about|view)/.test(l)).map((l) => l.slice(2));
  const { parts, problems } = build('T', lines);
  assert.deepEqual(problems, []);
  assert.equal(parts.filter((p) => !p.mirror).length, lines.length);
  assert.equal(parts.filter((p) => p.mirror).length, lines.filter((l) => /mirror x/.test(l)).length); // the other of a pair is made here, from the same line
});

test('what a model says of its parts is known to the page that draws them', () => {
  const page = ['holo.js', 'holo-body.js', 'holo-look.js', 'holo-shapes.js', 'holo-skins.js'].map((f) => fs.readFileSync(path.join(__dirname, '../src/renderer', f), 'utf8')).join('\n');
  const said = new Set(Object.values(MODELS).flatMap((m) => m.make().rows.flatMap(([, more]) => Object.keys(more || {}))));
  assert.deepEqual([...said].filter((k) => !new RegExp(`\\.${k}\\b`).test(page)), []); // the ring of light around the black hole once lay flat, as nothing read "faces"
});

test('the hologram stands in a clean case, with its names inside, and its saved picture is set in the same letters', () => {
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/renderer', f), 'utf8');
  const css = read('holo.css'), js = read('holo.js'), rule = /^#dusk \{([^}]*)\}/m.exec(css)[1];
  assert.doesNotMatch(rule, /border-radius: 50%/, 'a cloud of dark looked like a stain on a light desktop');
  assert.ok([...rule.matchAll(/rgba\([^)]*, ([\d.]+)\)/g)].slice(0, 3).every((m) => Number(m[1]) > 0.9), 'white words need dark behind all of them');
  assert.match(js, /geo\.case\.from \+ 18/);
  assert.match(js, /geo\.case\.to - 18/);
  assert.doesNotMatch(js, /Nunito/);
});

test('the cabin of a car leans in, and its wheels stand under the body, not beside it', async () => {
  const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url'), { known } = require('../src/main/holo/models');
  const three = pathToFileURL(path.join(__dirname, '../node_modules/three/build/three.module.min.js')).href;
  const { shapeOf } = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(__dirname, '../src/renderer/holo-shapes.js'), 'utf8').replace('/three/three.module.min.js', three))}`);
  const car = known('car').parts, half = (p, y0, y1) => { const at = shapeOf(p).attributes.position; let far = 0; for (let i = 0; i < at.count; i++) if (at.getY(i) >= y0 && at.getY(i) <= y1) far = Math.max(far, Math.abs(at.getZ(i))); return far; };
  const cabin = car.find((p) => p.name === 'Cabin'), body = car.find((p) => p.name === 'Body');
  assert.ok(half(cabin, 1.2, 2) < half(cabin, 0, 0.6) * 0.8, `${half(cabin, 1.2, 2)} above, ${half(cabin, 0, 0.6)} below`);
  for (const p of car.filter((q) => q.shape === 'ring' && q.size[0] === 0.5)) assert.ok(Math.abs(p.at[0]) + p.size[1] < half(body, -1, 0) + 0.12, 'a tyre sticks out');
  // The roof lies on the cabin and not over its edges.
  assert.ok(half(car.find((p) => p.name === 'Roof'), 0, 2) < half(cabin, 1.1, 1.3) + 0.08);
});

test('the names beside a hologram never lie on each other, and are shared out to both sides', async () => {
  const fs = require('node:fs'), src = fs.readFileSync(require('node:path').join(__dirname, '../src/renderer/holo-signs.js'), 'utf8');
  const { sideFor, share, stack, passing } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  // In the middle there is no right side: it goes where there is more room, and what lies clearly on one side stays there.
  assert.deepEqual([sideFor(-5, 60, { left: 6, right: 1 }), sideFor(5, 60, { left: 0, right: 3 }), sideFor(-200, 60, { left: 6, right: 1 }), sideFor(-5, 60)], [1, -1, -1, -1]);
  // The same way in the same time, at 60 pictures a second and at 12.
  const after = (each) => { let far = 1; for (let t = 0; t < 500; t += each) far *= 1 - share(each); return far; };
  assert.ok(Math.abs(after(1000 / 60) - after(1000 / 12)) < 0.01 && after(1000 / 12) < 0.01);
  const names = [100, 104, 108, 300, 690, 695].map((want) => ({ want, high: 32 })), y = stack(names, 80, 700);
  y.forEach((v, i) => assert.ok(v >= 80 && v + 32 <= 700 && (!i || v - y[i - 1] >= 41 - 1e-6), y.join()));
  // Of two that change places one goes out and comes up again; the others slide.
  assert.deepEqual([...passing([{ is: 200, to: 100 }, { is: 160, to: 150 }, { is: 300, to: 300 }])], [0]);
  assert.equal(passing([{ is: 100, to: 120 }, { is: 200, to: 170 }, { is: null, to: 260 }]).size, 0);
});
