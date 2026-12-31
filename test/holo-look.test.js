'use strict';
// How a hologram is built up and lit: the ready models as the page makes them, and a PC that is too weak for all of it.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bench, modules, until } = require('./holo-rig');
const { MODELS, known } = require('../src/main/holo/models');
const { opens } = require('../src/main/parts/holo');
const { build, linesOf } = require('../src/main/holo/parse');
const { mend } = require('../src/main/holo/mend');
const { playwright, serve } = require('./access-checks');
const { blind } = require('./board-rig');

const NEW = ['skeleton', 'lungs', 'brain', 'tooth', 'jet engine', 'bicycle', 'microscope', 'watch movement', 'lock', 'electric motor', 'guitar', 'sailing ship', 'bridge', 'dinosaur'];

test('fourteen more things stand there at once: with named parts that say something, a cut or a way apart, and nothing broken in them', async () => {
  const { T, body: { Body } } = await modules(), v = new T.Vector3();
  for (const name of NEW) {
    const m = known(name), named = m.parts.filter((p) => !p.quiet);
    assert.ok(named.length >= 5 && named.length <= 16, `${name}: ${named.length} names`);
    for (const p of named) assert.ok(p.note, `${name}: ${p.name} says nothing`);
    const b = new Body(structuredClone(m));
    assert.ok(opens(m) || b.canPart, `${name} can neither be cut open nor taken apart`);
    assert.ok(b.canPart, `${name} cannot be taken apart`);
    for (const k of [0, 1]) {
      b.place(0, k, Infinity);
      b.root.updateMatrixWorld(true);
      for (const x of b.parts) for (const mesh of x.meshes) {
        const at = mesh.geometry.attributes.position;
        for (let i = 0; i < at.count; i += Math.max(1, Math.floor(at.count / 40))) {
          v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
          assert.ok(Number.isFinite(v.x + v.y + v.z) && v.length() < 40, `${name}: ${x.p.name}`);
        }
      }
    }
    b.free();
  }
});

/** The room that the parts take up whose names fit, as { min, max }, with the thing whole */
async function roomOf(name) {
  const { T, body: { Body } } = await modules(), b = new Body(structuredClone(known(name)));
  b.place(0, 0, Infinity);
  b.root.updateMatrixWorld(true);
  return { b, of: (fits, only = () => true) => {
    const room = new T.Box3(), v = new T.Vector3(), m = new T.Matrix4();
    for (const x of b.parts) if (fits.test(x.p.name.replace(/[()]/g, ''))) for (const mesh of x.meshes) for (let k = 0; k < (mesh.count ?? 1); k++) {
      const at = mesh.geometry.attributes.position;
      if (mesh.isInstancedMesh) mesh.getMatrixAt(k, m); else m.identity();
      for (let i = 0; i < at.count; i++) if (only(v.fromBufferAttribute(at, i).applyMatrix4(m).applyMatrix4(mesh.matrixWorld))) room.expandByPoint(v);
    }
    return room;
  } };
}

test('the car has the proportions of one: it is low, its wheels stand in their arches, and the cabin leans in', async () => {
  const { b, of } = await roomOf('car'), tires = of(/^Tire/), body = of(/^(Body|Doors|Rear doors|Quarter|Nose|Tail)$/), all = of(/^(Body|Doors|Quarter|Nose|Tail|Roof|Tire.*)$/), road = tires.min.y, tall = all.max.y - road;
  const long = all.max.z - all.min.z, wide = body.max.x - body.min.x;
  assert.ok(long / tall > 2.9 && long / tall < 3.8, `${(long / tall).toFixed(2)} times as long as it is tall`);
  assert.ok(wide / tall > 1.2 && wide / tall < 1.5, `${(wide / tall).toFixed(2)} times as wide`);
  assert.ok(body.min.y - road < tall * 0.16, 'the body floats above the road');
  assert.ok(tires.max.x < body.max.x + 0.01 && tires.min.x > body.min.x - 0.01, 'a tire sticks out');
  // The arch lies close around the tire, and lets it be seen
  const front = of(/^Tires$/), arch = of(/^Body$/, (v) => v.x > 0 && Math.abs(v.z - (front.min.z + front.max.z) / 2) < 0.02);
  assert.ok(arch.min.y > front.max.y && arch.min.y < front.max.y + 0.12, `${(arch.min.y - front.max.y).toFixed(3)} of room over the wheel`);
  const roof = of(/^Roof$/), waist = of(/^Doors$/, (v) => v.y > 0.3);
  assert.ok(roof.max.x < waist.max.x * 0.8, 'the cabin stands up straight');
  for (const part of [/^Handles$/, /^Mirrors$/, /^Headlights$/, /^Tail lights$/, /^Grille$/, /^Caliper/, /^Seats$/, /^Engine$/]) assert.ok(b.parts.some((x) => part.test(x.p.name.replace(/[()]/g, ''))), `no ${part}`);
});

test('nothing that stands there at once is put together from a few plain blocks', async () => {
  const { body: { Body } } = await modules();
  for (const [name, least] of [['car', 90], ['house', 45], ['airplane', 45], ['castle', 55], ['rocket', 28], ['gears', 12]]) {
    const m = known(name), named = m.parts.filter((p) => !p.quiet);
    assert.ok(m.parts.length >= least, `${name}: only ${m.parts.length} parts`);
    assert.ok(named.length >= 5 && named.length <= 16, `${name}: ${named.length} names`);
    for (const p of named) assert.ok(p.note, `${name}: ${p.name} says nothing`);
    assert.ok(new Body(structuredClone(m)).canPart, `${name} cannot be taken apart`);
  }
});

test('what a pair has many copies of stands on both sides: the windows of an airplane', async () => {
  const { of } = await roomOf('airplane'), room = of(/^Windows$/);
  assert.ok(room.max.x > 0.5 && room.min.x < -0.5, `from ${room.min.x} to ${room.max.x}`);
  assert.ok(Math.abs(room.max.x + room.min.x) < 0.01);
});

test('asked for in the usual words, they come and cost nothing', async (t) => {
  const { say, on, asked } = bench(t);
  for (const [text, title] of [['show me a hologram of a jet engine', /jet engine/i], ['show me a human skeleton in 3D', /skeleton/i], ['make a 3D hologram of a t-rex', /tyrannosaur|dinosaur|rex/i], ['create a hologram of a guitar', /guitar/i]]) {
    assert.ok(await say(text), text);
    await until(() => title.test(on()?.title || ''));
  }
  assert.equal(asked.length, 0);
});

test('the thing flies together, the lowest first, and stands whole after a moment', async () => {
  const { body: { Body } } = await modules(), b = new Body(structuredClone(known('bicycle')));
  const at = (e) => (b.place(0, 0, e), b.parts.map((x) => x.hold.position.clone())), rest = at(Infinity), begin = at(0.05), end = at(6);
  assert.ok(begin.some((p, i) => p.distanceTo(rest[i]) > 0.3));
  assert.ok(end.every((p, i) => p.distanceTo(rest[i]) < 1e-6));
  assert.ok(b.parts.every((x) => x.hold.scale.x === 1));
});

test('a PC that is too slow gets a simpler picture, a short stumble changes nothing', async () => {
  const { stage: { Pace } } = await modules();
  const feed = (ms, n) => { const p = new Pace(); let down = 0; for (let i = 0; i < n; i++) down += p.next(ms(i), 17); return down; };
  assert.equal(feed(() => 17, 200), 0);
  assert.equal(feed((i) => (i % 9 ? 17 : 120), 200), 0); // now and then a late one
  assert.ok(feed(() => 40, 18) === 1 && feed(() => 90, 18) === 2);
  assert.equal(feed((i) => (i === 5 ? 5000 : 17), 60), 0); // the window was hidden
  assert.equal(feed(() => 900, 3), 2); // not hidden: each picture takes that long
  const { guess } = (await modules()).stage;
  assert.equal(guess('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'), 0);
  assert.equal(guess('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)'), 0);
  assert.equal(guess('ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11)'), 2);
  assert.equal(guess('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11)'), 3);
});

test('taken in hand, it stops turning until they want it to turn again', async (t) => {
  const { api, heard, say, on } = bench(t);
  await say('show me a hologram of a guitar');
  await until(() => on());
  assert.equal(api.state().turn, true);
  heard['holo:hold'](true);
  heard['holo:hold'](false);
  assert.equal(api.state().turn, false);
  heard['holo:act']({ name: 'spin' });
  assert.equal(api.state().turn, true);
});

test('a model written out in lines and read again is the same thing', () => {
  for (const name of ['house', 'castle', 'windmill']) {
    const a = MODELS[name] && known(name), b = build(a.title, linesOf(a.parts));
    assert.deepEqual(b.problems, [], name);
    assert.deepEqual(b.parts.map((p) => p.name), a.parts.map((p) => p.name), name);
    a.parts.forEach((p, i) => p.at.forEach((v, k) => assert.ok(Math.abs(v - b.parts[i].at[k]) < 0.01, `${name}: ${p.name}`)));
  }
});

test('wood runs along a board, whichever way the board lies', async () => {
  // The rings of the grain are as wide as the board, not as it is thick: else a shelf looks like cork.
  const { look: { fibres } } = await modules(), { scene } = require('../src/main/buildplan/scene'), { plan } = require('../src/main/buildplan/pieces');
  for (const [end, along, wide] of [['Side', 'y', 2], ['Shelf', 'x', 2], ['Back', 'y', 0]]) {
    const p = scene(plan('bookshelf', {})).parts.find((q) => q.name.endsWith(end)), f = fibres(p);
    assert.equal(p.along, along);
    assert.equal(f.long[along], 1);
    assert.ok(Math.abs(f.wide - 1 / p.size[wide]) < 1e-6, `${end}: ${f.wide}`);
  }
});

test('a name is there or it is not, never in between', async () => {
  const { hides } = await import('../src/renderer/holo-signs.js'), there = { shown: true, names: true, seen: true, touch: true };
  assert.strictEqual(hides(there), false); // not undefined: that would make it blink in each picture
  assert.strictEqual(hides({ ...there, close: undefined, coming: undefined }), false);
  for (const less of [{ shown: false }, { names: false }, { seen: false }, { picked: true }, { coming: true }, { close: true, touch: false }]) assert.strictEqual(hides({ ...there, ...less }), true, JSON.stringify(less));
  assert.strictEqual(hides({ ...there, names: false, seen: false, picked: true, on: true }), false); // the one they asked about
});

test('when the same thing comes once more, written better, its names stay where they are', async () => {
  const { staying } = await import('../src/renderer/holo-signs.js'), part = (name, more) => ({ p: { id: name, name, at: [0, 0, 0], ...more } }), sign = (n) => ({ n, side: 1, seen: true, missed: 2, touch: [1], spot: [2] });
  const now = new Map([[part('Base'), sign(1)], [part('Bread'), sign(2)], [part('Dial'), sign(3)], [part('Foot'), sign(4)]]);
  const [base, bread, foot, dial, cord] = [part('Base'), part('Bread', { at: [0, 0.2, 0] }), part('Foot', { quiet: true }), part('Dial', { id: 'p2' }), part('Cord')];
  const stay = staying(now, [base, bread, foot, dial, cord]);
  assert.deepEqual([...stay].map(([x, s]) => [x.p.name, s.n]), [['Base', 1], ['Bread', 2], ['Dial', 3]]); // one that lost its name goes, and a new one is made
  assert.deepEqual(stay.get(base), { n: 1, side: 1, seen: true, missed: 0, touch: [1], spot: [2] });
  assert.deepEqual(stay.get(bread), { n: 2, side: 1, seen: true, missed: 0, touch: null, spot: null }); // in sight all the while, and its line finds the new place
});

test('written part by part and then put right, it comes up once on the real page, and none of its names goes', { skip: blind() }, async (t) => {
  const lines = ['Base: box 4 0.3 2 at 0 -1.2 0 black', 'Shell: box 4 2.2 0.1 at 0 0 1 silver', '(Back): box 4 2.2 0.1 at 0 0 -1 silver', 'Bread: box 2.6 1.8 0.4 at 0 0.6 0 tan', 'Lever: box 0.4 0.15 0.5 at 2.4 0.2 0 black', 'Dial: disc 0.3 0.1 at 2.05 -0.6 0.6 turned 0 0 90 white'];
  const title = 'Toaster', written = build(title, lines).parts, right = mend({ title, parts: written }).parts, whole = { id: 'toaster', title, about: '', tilt: 0.25 };
  assert.notDeepEqual(right, written); // the lever hung in the air
  const browser = await playwright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  t.after(() => browser.close());
  const place = await serve();
  t.after(() => place.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const on = {};
    globalThis.fromBob = (c, d) => (on[c] || []).forEach((fn) => fn(d));
    globalThis.bobApi = { on: (c, fn) => (on[c] ||= []).push(fn), send() {} };
  });
  await page.goto(`${place.base}/holo.html`);
  await page.waitForFunction(() => globalThis.fromBob);
  const tell = (c, d) => page.evaluate(([channel, data]) => globalThis.fromBob(channel, data), [c, JSON.parse(JSON.stringify(d))]);
  await tell('settings', { accent: '#FFB020', look: 'dark' });
  await page.evaluate(() => {
    const seen = (globalThis.seen = { gone: 0, entrances: 0 }), watch = (id, fn) => new MutationObserver(fn).observe(document.getElementById(id), { childList: true });
    watch('signs', (all) => all.forEach((m) => (seen.gone += m.removedNodes.length)));
    watch('name', () => seen.entrances++);
  });
  await tell('holo:show', { ...whole, parts: written.slice(0, 1), writing: true });
  for (const p of written.slice(1)) await tell('holo:more', { part: p });
  await page.waitForFunction(() => document.querySelectorAll('#signs button:not(.off)').length >= 2, null, { timeout: 30000 });
  await tell('holo:swap', { ...whole, parts: right, keep: { apart: 0, open: 0 }, fresh: [] });
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => globalThis.seen), { gone: 0, entrances: 1 });
  // A press on a name that stayed is about the part as it is now.
  await page.evaluate(() => document.querySelector('#signs button').click());
  await page.waitForFunction(() => document.querySelector('#signs button.on')?.textContent.startsWith('Base'), null, { timeout: 15000 });
  // Another thing takes its place: what stood there fades over it as a picture that nobody can press, and is gone after that.
  await tell('holo:show', { ...whole, id: 'other', title: 'Kettle', parts: right.slice(0, 2) });
  const ghost = () => page.evaluate(() => [...document.querySelectorAll('.ghost')].map((g) => [g.inert, g.querySelector('canvas').width > 0]));
  assert.deepEqual(await page.evaluate(() => [document.getElementById('signs').textContent, document.getElementById('name').textContent]), ['BaseShell', 'Kettle']);
  assert.ok((await ghost()).every(([inert, seen]) => inert && seen));
  await page.waitForFunction(() => !document.querySelector('.ghost'), null, { timeout: 15000 });
  assert.deepEqual(errors, []);
});

const TOASTER = () => ({ id: 'still', title: 'Toaster', about: '', tilt: 0.25, parts: build('Toaster', ['Base: box 4 0.3 2 at 0 -1.2 0 black', 'Shell: box 4 2.2 0.1 at 0 0 1 silver', 'Bread: box 2.6 1.8 0.4 at 0 0.6 0 tan']).parts });
/** The real page, which counts what it draws and keeps what it sends. @param weary whether the processor was found too slow the last time */
async function drawing(t, weary) {
  const browser = await playwright().chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  t.after(() => browser.close());
  const place = await serve();
  t.after(() => place.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((tired) => {
    const on = {};
    globalThis.fromBob = (c, d) => (on[c] || []).forEach((fn) => fn(d));
    globalThis.made = {};
    globalThis.bobApi = { on: (c, fn) => (on[c] ||= []).push(fn), send: (c, d) => c === 'holo:made' && (globalThis.made[d.job] = d) };
    // As it was found out the last time
    const gl = document.createElement('canvas').getContext('webgl'), d = gl?.getExtension('WEBGL_debug_renderer_info');
    globalThis.card = d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : '';
    localStorage.setItem('holo-grade', JSON.stringify({ name: globalThis.card, grade: 0, weary: tired, at: Date.now() }));
    globalThis.drawn = 0;
    for (const P of [WebGL2RenderingContext, WebGLRenderingContext]) for (const k of ['drawElements', 'drawArrays']) { const f = P.prototype[k]; P.prototype[k] = function (...a) { globalThis.drawn++; return f.apply(this, a); }; }
  }, weary);
  await page.goto(`${place.base}/holo.html`);
  await page.waitForFunction(() => globalThis.fromBob);
  const tell = (c, d) => page.evaluate(([channel, data]) => globalThis.fromBob(channel, data), [c, JSON.parse(JSON.stringify(d))]);
  const quiet = () => page.waitForFunction(() => { const w = (globalThis.w ||= { n: -1, at: 0 }); if (w.n !== globalThis.drawn) Object.assign(w, { n: globalThis.drawn, at: performance.now() }); return performance.now() - w.at > 1500; }, null, { timeout: 40000, polling: 100 });
  return { page, errors, tell, quiet, drawn: () => page.evaluate(() => globalThis.drawn) };
}

test('where only the processor draws, and too slowly, a model stands still until something happens, and is sharp then', { skip: blind(), timeout: 120000 }, async (t) => {
  const whole = TOASTER(), { page, errors, tell, quiet } = await drawing(t, true);
  const wide = () => page.evaluate(() => document.getElementById('space').width);
  await tell('settings', { accent: '#FFB020', look: 'dark' });
  await tell('holo:show', whole);
  await page.waitForFunction(() => globalThis.drawn > 20, null, { timeout: 20000 });
  const moving = await wide();
  await quiet();
  const sharp = await wide(), still = await page.evaluate(() => globalThis.drawn);
  assert.ok(sharp > moving * 1.4, `${moving}, then ${sharp} dots wide`);
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => globalThis.drawn), still, 'nothing is drawn while nothing happens');
  await tell('holo:do', { do: 'apart', value: 1 });
  await page.waitForFunction((n) => globalThis.drawn > n + 20, still, { timeout: 20000 });
  await quiet();
  assert.equal(await wide(), sharp);
  assert.deepEqual(errors, []);
});

test('once they have stopped it, nothing is drawn any more; what moves by itself goes on', { skip: blind(), timeout: 120000 }, async (t) => {
  const { page, errors, tell, quiet, drawn } = await drawing(t, false), more = (n) => page.waitForFunction((k) => globalThis.drawn > k, n, { timeout: 20000 });
  await tell('settings', { accent: '#FFB020', look: 'dark' });
  await tell('holo:grade', 0); // however slow this computer is, it is not to become weary of it
  await tell('holo:show', TOASTER());
  await page.waitForTimeout(5000);
  let n = await drawn();
  await more(n); // it turns
  await tell('holo:do', { do: 'turn', value: false });
  await quiet();
  n = await drawn();
  await page.waitForTimeout(1000);
  assert.equal(await drawn(), n, 'it stands, so there is nothing to draw');
  await tell('holo:do', { do: 'turn', value: true });
  await more(n + 20);
  const fan = { ...TOASTER(), id: 'fan', title: 'Fan', parts: build('Fan', ['Foot: box 1 0.2 1 at 0 -1 0 black', 'Blades: box 2 0.2 0.1 at 0 0.5 0 spin z 3 silver']).parts };
  assert.ok(fan.parts[1].spin);
  await tell('holo:show', fan);
  await tell('holo:do', { do: 'turn', value: false });
  await page.waitForTimeout(6000);
  n = await drawn();
  await more(n + 20);
  assert.deepEqual(errors, []);
});

test('a part that is out at the front has its true size in the 3D file', { skip: blind(), timeout: 120000 }, async (t) => {
  const { page, errors, tell } = await drawing(t, false), whole = TOASTER();
  const file = async (job) => {
    await tell('holo:solid', { job, kind: 'stl', size: 0, by: 10 });
    await page.waitForFunction((j) => globalThis.made[j], job, { timeout: 20000 });
    return page.evaluate((j) => globalThis.made[j].error || [...globalThis.made[j].data].join(), job);
  };
  await tell('settings', { accent: '#FFB020', look: 'dark' });
  await tell('holo:show', whole);
  await page.waitForTimeout(3000);
  const before = await file(1);
  await tell('holo:do', { do: 'front', value: whole.parts[2].id });
  await page.waitForTimeout(3000);
  assert.ok(before.length > 1000 && before === await file(2));
  assert.deepEqual(errors, []);
});
