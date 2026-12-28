'use strict';
// Discover: every topic reckons what the books say, over all that its handles allow; what is said about a picture is understood
// on this PC; a picture that the model writes is either sound or not there at all; and the page can be used by everybody.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone } = require('./all-parts');
const { playwright, serve, nameless, faint, settle, walk, look } = require('./access-checks');
const lab = require('../src/main/lab');
const { opening, within, question } = require('../src/main/lab/phrases');
const { topicOf, logic } = require('../src/main/lab/check');
const { build, BRIEF } = require('../src/main/lab/maker');
const { compile } = require('../src/main/drawing/formula');

const TOPICS = lab.topics();
const RENDERER = path.join(__dirname, '../src/renderer/lab');
const copies = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-lab-'));
test.after(() => fs.rmSync(copies, { recursive: true, force: true }));
/** The pages are modules, this is not: a copy that says so. */
const painter = (() => {
  let ready = null;
  return async (id) => {
    if (!ready) { fs.cpSync(RENDERER, copies, { recursive: true }); fs.writeFileSync(path.join(copies, 'package.json'), '{"type":"module"}'); ready = true; }
    return import(require('node:url').pathToFileURL(path.join(copies, id)).href);
  };
})();
const startOf = (t) => Object.fromEntries(t.vars.map((v) => [v.id, v.options ? v.start || 0 : 'on' in v ? Number(!!v.on) : v.start]));
const dice = (() => { let a = 7; return () => ((a = (a * 48271) % 2147483647), a / 2147483647); })();
const anyOf = (t) => Object.fromEntries(t.vars.map((v) => [v.id, v.options ? Math.floor(dice() * v.options.length) : 'on' in v ? Math.round(dice()) : [v.min, v.max, v.min + dice() * (v.max - v.min)][Math.floor(dice() * 3)]]));
const near = (a, b, share, what = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * share, `${what}: ${a}, the book says ${b}`);

test('there are at least fourteen topics over many subjects, and all that is written about them hangs together', () => {
  assert.ok(TOPICS.length >= 14, `${TOPICS.length}`);
  assert.equal(TOPICS.length, lab.ORDER.length);
  assert.ok(new Set(TOPICS.map((t) => t.subject)).size >= 8);
  const ids = new Set(TOPICS.map((t) => t.id));
  for (const t of TOPICS) {
    const at = (x) => `${t.id}: ${x}`;
    assert.ok(t.title && t.idea && t.subject && t.simple, at('words'));
    assert.ok(t.vars.length >= 3 && t.vars.length <= 6, at('three to six handles'));
    assert.ok(t.places.length >= 2, at('something to go into'));
    assert.ok(t.charts.length >= 1 && t.charts.length <= 2, at('charts'));
    assert.ok(t.tries.length >= 2 && t.notice.length >= 1 && t.tour.length >= 3 && t.near.length >= 3, at('things to find out'));
    const places = new Set(t.places.map((p) => p.id)), all = t.places.flatMap((p) => p.parts), names = [...t.vars.map((v) => v.id), ...Object.keys(t.out), 't'];
  assert.ok(names.every((n) => /^[a-z][a-z0-9]*$/.test(n)), at('names as formulas read them'));
    assert.equal(new Set(names).size, names.length, at('each name once'));
    for (const v of t.vars) if ('min' in v) assert.ok(v.min < v.max && v.start >= v.min && v.start <= v.max && v.step > 0, at(v.id));
    for (const p of all) { assert.ok(p.name && (p.what || p.does) && p.label, at(p.id)); if (p.inside) assert.ok(places.has(p.inside), at(p.inside)); if (p.out) assert.ok(t.out[p.out], at(p.out)); }
    for (const p of t.places.slice(1)) assert.ok(all.some((x) => x.inside === p.id), at(`${p.id} can be reached`));
    for (const x of t.tries) assert.ok(x.do && x.hint && x.so && (x.when || x.in || x.show), at(x.do));
    for (const x of t.tour) { assert.ok(x.say, at('a tour is spoken')); if (x.in) assert.ok(places.has(x.in), at(x.in)); if (x.part) assert.ok(all.some((p) => p.id === x.part), at(x.part)); for (const k of Object.keys(x.set || {})) assert.ok(t.vars.some((v) => v.id === k), at(k)); }
    for (const [id, why] of t.near) assert.ok(why && (/^[a-z]+$/.test(id) ? ids.has(id) && id !== t.id : id.length > 3), at(id));
    assert.doesNotMatch(JSON.stringify(t), /[\u2014\u{1f300}-\u{1faff}]/u, at('no long dashes and no emoji'));
    lab.ready(t);
  }
});

test('no handle and no moment leaves a hole in the numbers, and each task can be solved but is not solved already', async () => {
  for (const t of TOPICS) {
    const paint = await painter(`topics/${t.id}.js`), span = t.time?.span || 0, start = startOf(t);
    for (const p of t.places) assert.equal(typeof paint.places[p.id], 'function', `${t.id} draws ${p.id}`);
    const names = [...t.vars.map((v) => v.id), ...Object.keys(t.out), 't'], tries = t.tries.map((x) => (x.when ? compile(x.when, names) : null)), done = tries.map((f) => !f);
    const see = (v, m0, when) => {
      const { out } = m0.at(when);
      for (const k of Object.keys(t.out)) assert.ok(Number.isFinite(out[k]), `${t.id}: ${k} is ${out[k]} at ${when} with ${JSON.stringify(v)}`);
      return { ...v, ...out, t: when };
    };
    const first = see(start, paint.sim(start), t.time?.start || 0);
    tries.forEach((f, i) => f && assert.ok(!(f.run(first) > 0), `${t.id}: “${t.tries[i].do}” is solved before one begins`));
    for (let i = 0; i < 260 || (i < 40000 && done.includes(false)); i++) {
      const v = i > 2600 ? Object.fromEntries(t.vars.map((x) => [x.id, 'min' in x ? Math.min(x.max, x.min + Math.round((dice() * (x.max - x.min)) / x.step) * x.step) : anyOf(t)[x.id]])) : i < 90 ? { ...start, ...Object.fromEntries(Object.entries(anyOf(t)).filter(() => dice() > 0.6)) } : anyOf(t), sim = paint.sim(v);
      for (const when of span ? [0, span, dice() * span] : [0]) { const env = see(v, sim, when); tries.forEach((f, k) => { if (!done[k] && f.run(env) > 0) done[k] = true; }); }
    }
    assert.deepEqual(t.tries.filter((_, i) => !done[i]).map((x) => x.do), [], `${t.id}: can be solved`);
  }
});

test('the models say what the textbooks say', async () => {
  const run = async (id, v = {}, t = 0) => { const topic = TOPICS.find((x) => x.id === id); return (await painter(`topics/${id}.js`)).sim({ ...startOf(topic), ...v }).at(t).out; };
  const BOOK = [ // topic, handles, time, result, what the book says, how far off it may be
    ['heart', {}, 0, 'high', 120, 0.05], ['heart', {}, 0, 'low', 80, 0.08], ['heart', {}, 0, 'flow', 5.5, 0.1], ['heart', { rate: 140, force: 170, narrow: 60 }, 0, 'flow', 12, 0.35],
    ['leaf', { light: 100, co2: 425, temp: 25 }, 0, 'rate', 18, 0.2],
    ['orbits', { high: 600 }, 0, 'circ', 7.56, 0.005], ['orbits', { high: 600 }, 0, 'esc', 10.69, 0.005], ['orbits', { high: 600 }, 0, 'pull', 8.2, 0.01], ['orbits', { high: 600, speed: 7.56 }, 0, 'period', 1.612, 0.01],
    ['solar', { ball: 139.27 }, 0, 'away', 149.6, 0.001], ['solar', { ball: 139.27 }, 0, 'earth', 12.742, 0.001], ['solar', { mass: 4 }, 0, 'year', 182.6, 0.001], ['solar', {}, 0, 'light', 8.317, 0.001],
    ['plates', { speed: 2.5 }, 60, 'ocean', 3000, 0.001], ['plates', {}, 0, 'deep', 2.5, 0.02], ['plates', {}, 60, 'deep', 5.4, 0.06], ['plates', { long: 1200, hold: 16 }, 0, 'mag', 9.2, 0.02],
    ['ramp', { angle: 30, rough: 0 }, 0, 'acc', 4.905, 0.002], ['ramp', { angle: 30 }, 0, 'pull', 49.05, 0.002], ['ramp', { angle: 30 }, 0, 'press', 84.96, 0.002],
    ['lens', { power: 5, far: 45 }, 0, 'f', 20, 0.001], ['lens', { power: 5, far: 45 }, 0, 'image', 36, 0.001], ['lens', { n: 1.5 }, 0, 'speed', 199862, 0.001],
    ['sound', {}, 0, 'speed', 343, 0.003], ['sound', { freq: 440 }, 0, 'long', 0.78, 0.005], ['sound', { level: 94 }, 0, 'amp', Math.SQRT2, 0.01], ['sound', { where: 2 }, 0, 'speed', 1482, 0.01],
    ['chords', { low: 220, mid: 12 }, 0, 'f2', 440, 0.001], ['chords', { low: 220, mid: 4 }, 0, 'beat', 8.73, 0.02],
    ['circuit', {}, 0, 'amp', 0.25, 0.001], ['circuit', { way: 1 }, 0, 'amp', 1, 0.001], ['circuit', { way: 1 }, 0, 'whole', 6, 0.001], ['circuit', { way: 1, volt: 12 }, 0, 'wa', 12, 0.001],
    ['interest', { month: 0, costs: 0 }, 10, 'total', 1628.89, 0.0001], ['interest', { rate: 7.2, costs: 0 }, 0, 'twice', 9.97, 0.001], ['interest', { month: 0, costs: 0 }, 10, 'simple', 1500, 0.001],
    ['chance', {}, 0, 'ways', 252, 0], ['chance', {}, 0, 'wide', Math.sqrt(2.5), 0.001], ['chance', { balls: 3000 }, 100, 'near', 65.6, 0.04], ['chance', { balls: 3000 }, 100, 'right', 50, 0.02],
    ['neural', {}, 0, 'dials', 17, 0],
    ['water', { warm: 18, damp: 100 }, 0, 'full', 15.4, 0.02], ['water', { warm: 30 }, 0, 'full', 30.4, 0.02], ['water', { warm: 18, damp: 75 }, 0, 'base', 560, 0.08], // 125 m for each degree down to the dew point
    ['matter', { high: 3000 }, 0, 'boil', 90, 0.01], ['matter', {}, 0, 'boil', 100, 0.002], ['matter', { high: 8800 }, 0, 'boil', 70, 0.03],
    ['fractions', { take: 1, cut: 2, take2: 1, cut2: 3 }, 0, 'sum', 83.333, 0.0001], ['slope', { m: 1 }, 0, 'tilt', 45, 0.0001],
  ];
  for (const [id, v, t, k, value, share] of BOOK) near((await run(id, v, t))[k], value, share, `${id} ${k} ${JSON.stringify(v)}`);

  const engine = await run('engine');
  near(engine.power, (engine.turn * 2 * Math.PI * 2400) / 60 / 1000, 0.01, 'power is turning force times speed');
  const [low, high] = [await run('power', { kv: 100, use: 200 }), await run('power', { kv: 200, use: 200 })];
  near(low.lost / high.lost, 4, 0.12, 'twice the voltage, a quarter of the loss');
  const kinds = TOPICS.find((t) => t.id === 'cell'), found = new Set();
  for (let at = 1; at <= 42; at++) for (let to = 0; to < 4; to++) { const o = await run('cell', { kind: 1, at, to }, 100); if (o.sickle) found.add(at); }
  assert.ok(kinds && found.size === 1, 'sickle cells come from one letter in one place');
  const market = await run('market', { tax: 0 }, 20);
  assert.ok(Math.abs(market.want - market.offer) <= 1, 'the price settles where as many buy as sell');
  assert.ok((await run('market', { cap: 1.5 }, 20)).short > 5);
  assert.ok((await run('neural', {}, 600)).new > 90 && (await run('neural', { cells: 1 }, 600)).new < 80, 'one neuron cannot tell four corners apart');
  assert.equal((await run('sound', { where: 3 })).hear, 0, 'nobody hears anything in empty space');
});

test('wanting to explore is understood, and everything else is left alone', () => {
  const open = (s) => opening(s)?.topic ?? opening(s)?.act ?? null;
  for (const [s, topic] of [['Let me explore the heart', 'heart'], ['I want to explore how sound works', 'sound'], ['show me how a four-stroke engine works, let me play with it', 'four stroke engine'], ['Explain orbits and let me try it out', 'orbits'], ['make me an interactive model of a volcano', 'volcano'], ['create a simulation of supply and demand', 'supply and demand'], ['Simulate a pendulum', 'pendulum'], ['open discover', 'page'], ['let me play with compound interest', 'compound interest']]) assert.equal(open(s), topic, s);
  for (const s of ['explain how the heart works', 'show me how to make a table', 'let me explore my files', 'play with the settings', 'let me play minecraft', 'play some music', 'let me play with the cat', 'open the discover weekly playlist', 'explore the downloads folder', 'how does an engine work', 'try again', 'let me try', 'explore this website']) assert.equal(open(s), null, s);
  assert.equal(lab.find('photosynthesis').id, 'leaf');
  assert.equal(lab.find('how a car engine works').id, 'engine');
  assert.equal(lab.find('the french revolution'), null);
  for (const t of TOPICS) assert.equal(lab.find(t.title)?.id, t.id, t.title);
});

test('what is said in front of a picture moves the right thing', () => {
  const T = (id) => TOPICS.find((t) => t.id === id), ask = (id, s, more = {}) => { const t = T(id); return within(s, t, { place: t.places[0].id, v: startOf(t), playing: true, ...more }); };
  const is = (id, s, want) => { const got = ask(id, s); assert.ok(got, `${id}: ${s}`); for (const [k, v] of Object.entries(want)) assert.deepEqual(got[k], v, `${id}: ${s} gives ${JSON.stringify(got)}`); };
  is('ramp', 'make it steeper', { act: 'set', id: 'angle', how: 1 });
  is('ramp', 'make it a bit less steep', { act: 'set', id: 'angle', how: -1 });
  is('ramp', 'what if there were no friction?', { act: 'set', id: 'rough', to: 0 });
  is('ramp', 'without friction', { act: 'set', id: 'rough', to: 0 });
  is('ramp', 'set the slope to 45 degrees', { act: 'set', id: 'angle', to: 45 });
  is('ramp', 'more friction please', { act: 'set', id: 'rough', how: 1 });
  is('ramp', 'show me the forces', { act: 'layer', on: true });
  is('ramp', 'hide the forces', { act: 'layer', on: false });
  is('engine', 'go inside the cylinder', { act: 'enter' });
  is('engine', 'where is the piston?', { act: 'part' });
  is('engine', 'pause', { act: 'time', play: false });
  is('engine', 'slow motion', { act: 'time', rate: -1 });
  is('circuit', 'side by side', { act: 'set', id: 'way', to: 1 });
  is('circuit', 'open the switch', { act: 'set', id: 'shut', to: 0 });
  is('circuit', 'turn up the voltage', { act: 'set', id: 'volt', how: 1 });
  is('circuit', 'set the battery to 12 volts', { act: 'set', id: 'volt', to: 12 });
  is('interest', 'double the monthly amount', { act: 'set', id: 'month', to: 200 });
  is('heart', 'what am I looking at?', { act: 'what' });
  is('heart', 'guide me', { act: 'tour' });
  is('heart', 'give me a hint', { act: 'task', how: 'hint' });
  is('heart', 'zoom out', { act: 'out' });
  is('heart', 'back to the explanation', { act: 'back' });
  is('sound', 'louder', { act: 'set', id: 'level', how: 1 });
  for (const s of ['what time is it', 'open chrome', 'write an email to Dana', 'remind me at five', 'turn the volume to 40', 'thank you', 'close the window', 'what is the weather']) for (const t of TOPICS) if (!(t.id === 'sound' && /volume/.test(s))) assert.equal(ask(t.id, s), null, `${t.id}: ${s}`);
  assert.ok(question('why does it go faster at the bottom?', T('ramp')) && question('how much current flows here', T('circuit')));
  for (const s of ['what is the weather', 'what’s the time', 'how do I open my mail', 'who won the game', 'thanks']) assert.equal(question(s, T('ramp')), false, s);
});

test('entering an engine part or zooming before the first layout waits for a finite scale', async () => {
  const { Stage, treeOf } = await painter('stage.js');
  for (const how of ['enter', 'zoom']) {
    const tree = treeOf(TOPICS.find((topic) => topic.id === 'engine')), stage = Object.assign(Object.create(Stage.prototype), tree, {
      paint: {}, cur: tree.root, picked: null, cam: { x: 800, y: 450, z: 0.5 }, calm: () => false,
      inset: { top: 10, right: 8, bottom: 10, left: 8 },
    });
    if (how === 'enter') assert.ok(stage.enter(tree.root.kids[0].id));
    else stage.zoom(1.6, undefined, true);
    assert.ok(!stage.flight);
    assert.equal(typeof stage.pendingView, 'function');
    Object.assign(stage, { w: 900, h: 520 });
    stage.pendingView();
    assert.ok(Number.isFinite(stage.flight.ms));
    assert.ok(Object.values(stage.flight.goal()).every(Number.isFinite));
  }
});

test('a chart reaches as far as its lines, a slow PC keeps up, and on the map of ideas nobody stands on anybody', async () => {
  const { Chart } = await painter('chart.js'), bounds = (y, top) => Chart.prototype.bounds.call({ data: { lines: [{ pts: [[0, 0], [1, top]] }], y } }).y;
  assert.ok(bounds([0, undefined], 500)[1] > 500, 'also when only its lower end is given');
  assert.deepEqual(bounds([40, 100], 90), [40, 100]);
  assert.ok(bounds(null, 5)[1] > 5);
  const { Stage } = await painter('stage.js'), slow = { gaps: [], crisp: 1, kit: { dpr: 2 }, size() { this.kit.dpr = Math.max(0.75, 2 * this.crisp); } };
  for (let i = 0; i < 40; i++) Stage.prototype.keepUp.call(slow, 16.7);
  assert.equal(slow.crisp, 1, 'smooth: it stays as sharp as it is');
  for (let i = 0; i < 400; i++) Stage.prototype.keepUp.call(slow, 60);
  assert.ok(slow.kit.dpr >= 0.75 && slow.kit.dpr < 1.2, 'a slow PC gets it a little less sharp, never blurred');
  const { places } = await painter('ideas.js');
  for (const more of [0, 1, 23]) {
    const ids = [...TOPICS.map((t) => t.id), ...Array.from({ length: more }, (_, i) => `made-${i}`)], links = TOPICS.flatMap((t) => (t.near || []).filter(([to]) => ids.includes(to)).map(([to]) => [t.id, to]));
    assert.ok(links.length >= TOPICS.length, 'they lead to one another');
    const { at, h } = places(ids, links), all = [...at.values()];
    assert.equal(at.size, ids.length);
    for (const [i, p] of all.entries()) { assert.ok(p[0] > 60 && p[0] < 940 && p[1] > 40 && p[1] < h - 60); for (const q of all.slice(i + 1)) assert.ok(Math.abs(p[0] - q[0]) > 120 || Math.abs(p[1] - q[1]) > 120); }
  }
});

// --- a picture that the model writes ------------------------------------------------------------------------
const GOOD = {
  title: 'Bicycle gears', subject: 'Machines', hue: 'gold', idea: 'A gear trades strength for way.',
  vars: [{ id: 'cadence', name: 'Pedalling', unit: 'turns a minute', min: 30, max: 120, step: 1, start: 80, more: 'faster', less: 'slower' }, { id: 'front', name: 'Front ring', unit: 'teeth', min: 22, max: 53, step: 1, start: 42 }, { id: 'rear', name: 'Rear ring', unit: 'teeth', min: 11, max: 34, step: 1, start: 21 }],
  out: [{ id: 'ratio', name: 'Gear', digits: 2, is: 'front / rear' }, { id: 'speed', name: 'Speed', unit: 'km/h', digits: 1, is: 'cadence * ratio * 2.1 * 60 / 1000' }],
  places: [{ id: 'bike', name: 'The bicycle', room: 'ground', items: [{ id: 'rear wheel', name: 'Rear wheel', pic: 'wheel', x: 72, y: 60, size: 36, speed: 'speed / 20', what: 'It rolls 2.1 metres in a turn.', out: 'speed' }, { id: 'pedal', name: 'Front ring', pic: 'gear', x: 32, y: 62, size: 'front / 2', what: 'Turned by the feet.', inside: 'chain' }, { shape: 'pipe', id: 'link', to: 'pedal', x: 72, y: 60, speed: 'cadence / 80' }] }, { id: 'chain', name: 'The chain', room: 'room', items: [{ id: 'tooth', name: 'Tooth', shape: 'box', x: 30, y: 50, w: 20, h: 30, what: 'It pulls.' }, { id: 'pull', name: 'Pull', shape: 'arrow', x: 50, y: 50, dx: 'ratio * 6', what: 'As strong as you push.' }] }],
  charts: [{ name: 'Speed by pedalling', x: 'cadence', y: ['speed'] }], tries: [{ do: 'Ride at 30.', hint: 'Look at the rings.', when: 'speed > 30 and cadence <= 80', so: 'A large ring in front goes farther with each turn.' }, { do: 'Impossible.', so: 'x', when: 'speed > 9000' }, { do: 'Done already.', so: 'x', when: 'speed > 1' }],
  notice: [{ ask: 'What gets harder?', answer: 'Pushing.' }], near: [['ramp', 'slopes'], ['Levers', 'the same trade']], simple: 'No wind.',
};

test('a well written picture becomes a topic like the others, and its task can be solved', async () => {
  const t = build(GOOD, 'bicycle gears');
  assert.deepEqual(t.vars.map((v) => v.id), ['cadence', 'front', 'rear']);
  assert.deepEqual(t.tries.map((x) => x.do), ['Ride at 30.'], 'what cannot be solved, or is solved already, is left out');
  assert.equal(t.places.length, 2);
  assert.equal(t.places[0].parts[1].inside, 'chain');
  assert.ok(t.made.pics.wheel.dark.startsWith('data:image/svg+xml') && t.made.pics.gear.light);
  assert.match(t.simple, /check what has to be exact/);
  JSON.parse(JSON.stringify(lab.ready(t)));
  globalThis.Image = class { set src(x) { setImmediate(() => this.onload()); } };
  const { painter: madeBy } = await painter('made.js'), paint = await madeBy(t);
  near(paint.sim(startOf(t)).at(0).out.speed, 80 * 2 * 2.1 * 0.06, 1e-9, 'its sums are worked out');
  assert.deepEqual(Object.keys(paint.places), ['bike', 'chain']);
  delete globalThis.Image;
});

test('a lazy, a broken and a hostile one: a sound picture, or none', () => {
  for (const x of [null, [], 'x', {}, { title: 'A' }, { title: 'A', vars: 'none', places: {} }, { title: 'A', vars: [{ id: 'a', min: 0, max: 1 }] }, { ...GOOD, out: [], places: [] }]) assert.equal(topicOf(x, 'something'), null, JSON.stringify(x)?.slice(0, 60));
  // Only numbers: they are shown as columns
  const lazy = topicOf({ vars: [{ name: 'Radius', min: 1, max: 10 }], out: [{ name: 'Area', is: 'pi * radius^2' }, { name: 'Edge', is: '2 * pi * radius' }] }, 'circles');
  assert.equal(lazy.title, 'circles');
  assert.deepEqual(lazy.places[0].parts.map((p) => p.name), ['Area', 'Edge']);
  assert.equal(lazy.charts.length, 1, 'and it has a chart');
  // One bad line does not take the others along
  const bent = topicOf({ ...GOOD, vars: [...GOOD.vars, { id: 'dead', name: 'Does nothing', min: 0, max: 1 }, { id: 'constructor', name: 'X', min: 0, max: 1 }, { id: 'min', name: 'X', min: 0, max: 1 }], out: [...GOOD.out, { id: 'evil', is: 'process.exit()' }, { id: 'hole', is: '1 / (rear - rear)' }, { id: 'on hole', is: 'hole * 2' }], charts: [{ name: 'x', x: 'nothing', y: ['speed'] }], tries: [{ do: 'x', so: 'y', when: 'alert(1)' }] });
  assert.deepEqual(bent.vars.map((v) => v.id), ['cadence', 'front', 'rear'], 'a handle that moves nothing is none');
  assert.deepEqual(Object.keys(bent.out), ['ratio', 'speed']);
  assert.deepEqual(bent.tries, []);
  // Everything on one spot is set out so that it can be seen
  const heap = topicOf({ ...GOOD, places: [{ id: 'p', name: 'P', items: ['heart', 'lungs', 'brain', 'stomach', 'kidney'].map((pic) => ({ name: pic, pic, x: 50, y: 50, size: 'speed' })) }] });
  assert.equal(new Set(heap.places[0].parts.map((p) => p.at.join())).size, 5);
  // Masses of it, and words that would like to be more than words
  const lots = topicOf({ ...GOOD, title: `<img src=x onerror=alert(1)>${'x'.repeat(5000)}`, idea: 'a\u202e\u0000 \u2014 b', vars: Array.from({ length: 400 }, (_, i) => ({ id: `v${i}`, name: `V${i}`, min: 0, max: 1e14 })), out: [{ id: 'all', is: Array.from({ length: 6 }, (_, i) => `v${i}`).join('+') }], places: Array.from({ length: 90 }, () => ({ items: Array.from({ length: 900 }, () => ({ name: 'n', shape: 'ball', pic: '../../etc/passwd' })) })) });
  assert.ok(lots.title.length <= 60 && lots.vars.length <= 6 && lots.places.length <= 5 && lots.places.every((p) => p.parts.length <= 14));
  assert.equal(lots.idea, 'a, b');
  assert.ok(!Object.keys(build(GOOD, 'x').made.pics).some((n) => /\W/.test(n)));
  assert.equal(logic('a > 1 and b < 2'), '(a > 1) * (b < 2)');
  assert.ok(compile(logic('a > 1 or b < 2 and c = 3'), ['a', 'b', 'c']).run({ a: 0, b: 1, c: 3 }) === 1);
  assert.ok(BRIEF.length < 5600, 'it is only sent when somebody wants a picture, and even then it is short');
});

// --- Bob beside it --------------------------------------------------------------------------------------------
/** Bob with the page of Discover as it would tell him what is seen, and answers of the model that are scripted. */
async function bob(t) {
  const pages = new Map(), b = await everyone(t, { pages }), page = pages.get('lab'), did = [], opened = [], replies = [], asked = [];
  let open = null, sim = null;
  const show = async (id, v = {}, place) => { const topic = lab.topics().find((x) => x.id === id) || b.ctx.parts.lab.made().find((x) => x.id === id); open = { id, v: { ...startOf(topic), ...v }, place: place || topic.places[0].id, part: '' }; sim = topic.own ? (await painter(`topics/${id}.js`)).sim : null; say(); };
  const say = () => open && page.here({ ...open, t: 0, out: sim ? sim(open.v).at(0).out : {}, playing: true });
  Object.assign(b.ctx.home, { window: () => ({ isVisible: () => true, isFocused: () => true }), open: (n) => opened.push(n), tell: (n, d) => { if (n === 'lab' && d.act) { did.push(d.act); if (open?.id === d.act.id) { Object.assign(open.v, d.act.set); if (d.act.in) open.place = d.act.in; if (d.act.part !== undefined) open.part = d.act.part || ''; setTimeout(say, 20); } } } });
  b.ctx.parts.learn.once.data = async (brief, material, ask) => { asked.push({ brief, material, ask }); return replies.shift() ?? null; };
  return { ...b, guides: pages.get('guides'), page, did, opened, replies, asked, show, api: b.ctx.parts.lab };
}

test('Bob opens a picture, moves what is said, says what followed, and answers about it', async (t) => {
  const b = await bob(t);
  await b.route('let me explore friction on a slope');
  assert.equal(b.page.view().show?.id, 'ramp', 'it opens as soon as the page is there');
  assert.equal(b.opened.at(-1), 'lab');
  await b.show('ramp');
  assert.equal(b.page.view().show, null);
  const steeper = await b.route('make it steeper');
  assert.ok(b.did.at(-1).set.angle > 24);
  assert.match(String(steeper.said ?? steeper), /Slope|steep/i);
  await b.route('what if there were no friction?');
  assert.equal(b.did.at(-1).set.rough, 0);
  await b.route('show me the forces');
  assert.deepEqual(b.did.at(-1).show, { forces: true });
  // A question goes to the model, with what is seen and nothing else
  b.replies.push({ say: 'Because less of its weight presses on the slope.', part: 'nowhere', set: { angle: 4000, constructor: 1 }, show: { evil: true } });
  await b.route('why does it slide faster when it is steep?');
  assert.equal(b.asked.length, 1);
  assert.match(b.asked[0].material.picture, /Handles: angle/);
  assert.deepEqual([b.did.at(-1).set, b.did.at(-1).show], [{ angle: 60 }, {}], 'only what there is, and only as far as it goes');
  // While the window is behind others, "pause" and "back" are about something else
  b.ctx.home.window = () => ({ isVisible: () => true, isFocused: () => false });
  const n = b.did.length;
  await b.route('pause').catch(() => {});
  assert.equal(b.did.length, n);
  b.page.left({ id: 'ramp' });
  await b.route('make it steeper').catch(() => {});
  assert.equal(b.did.length, n, 'with no picture open nothing is moved');
});

test('from an explanation and back, a tour that can be stopped, and what was found is kept and forgotten', async (t) => {
  const b = await bob(t), { api, page } = b;
  assert.equal(api.find('the human heart')?.id, 'heart');
  assert.equal(api.find('piston')?.id, 'engine', 'by the name of a part');
  assert.equal(api.find('the french revolution'), null);
  assert.equal(api.open({ id: 'nothing' }), false);
  const from = { kind: 'explain', scene: 2, title: 'How an engine works' }, back = [];
  api.open({ id: 'engine', part: 'piston', from });
  assert.equal(page.view().show.part, 'piston');
  assert.equal(page.topic('engine').from, from.title);
  await b.show('engine');
  assert.deepEqual(api.here(), { id: 'engine', title: 'Four-stroke engine', part: lab.topics().find((x) => x.id === 'engine').places[0].name });
  b.ctx.parts.explain.back = (x) => (back.push(x), true);
  page.back();
  assert.deepEqual(back, [from], 'as it was given');
  assert.equal(page.back(), false, 'once');
  page.guide({ id: 'engine' });
  assert.equal(b.did.at(-1).say.i, 0);
  page.tour({ to: 1 });
  assert.equal(b.did.at(-1).say.i, 1);
  page.tour({ to: null });
  assert.equal(b.did.at(-1).say, null);
  page.done({ id: 'engine', try: 1 });
  page.done({ id: 'engine', notice: 0 });
  page.done({ id: '__proto__', try: 1 });
  page.done({ id: 'engine', try: 1e9 });
  assert.deepEqual([page.topic('engine').kept.tries, page.topic('engine').kept.noticed], [[1], [0]]);
  api.kept.save();
  const { Kept } = require('../src/main/lab/store');
  assert.deepEqual(new Kept(api.kept.file).of('engine').tries, [1], 'it is there again next time');
});

test('it starts before the part that does the learning, as it does on a PC, and a study guide leads to it', async (t) => {
  const late = { ...(await everyone(t)).ctx, parts: {}, home: { page() {}, tell() {}, open() {}, window: () => null }, talk: { use() {}, on() {}, emit() {} }, onQuit() {} };
  const api = require('../src/main/parts/lab')(late);
  assert.equal(api.find('orbits').id, 'orbits');
  const b = await bob(t), pages = b.guides, g = b.ctx.parts['study-guides'];
  assert.ok(g && pages.play);
});

test('a picture is made for any other topic, kept, deleted by a word and brought back; without a key he says so', async (t) => {
  const b = await bob(t), { page, api } = b;
  b.replies.push(GOOD);
  await b.route('make me an interactive model of bicycle gears');
  for (let i = 0; i < 50 && !api.made().length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(api.made()[0]?.title, 'Bicycle gears');
  assert.equal(page.view().made.length, 1);
  assert.equal(api.find('bicycle gears').id, api.made()[0].id);
  assert.equal(b.asked.length, 1);
  await b.show(api.made()[0].id);
  await b.route('pedal faster').catch(() => {});
  const { id } = api.made()[0];
  page.remove(id);
  assert.equal(page.view().made.length, 0);
  page.undo();
  assert.equal(page.view().made[0].id, id);
  // Twice nothing useful: he says so, and what he can do instead
  await assert.rejects(async () => { b.ctx.settings.key = () => ''; await page.make('tides'); }, /OpenAI key/);
  assert.equal(page.ask('the heart').id, 'heart', 'what is there needs no key');
});

// --- the page ------------------------------------------------------------------------------------------------------
test('the page: names, sizes, contrast and keys, dark and light, and nothing cut off at 200 percent', { skip: playwright() ? false : 'Playwright is not installed: npm install -g playwright', timeout: 300000 }, async (t) => {
  const pages = new Map(), b = await everyone(t, { pages }), place = await serve(), browser = await playwright().chromium.launch();
  t.after(() => (browser.close(), place.close()));
  const { EASE, easeOf } = require('../src/main/ease'), reader = await browser.newPage();
  b.ctx.parts.lab.kept.add({ id: 'made-1', name: 'Bicycle gears', at: 1, script: GOOD });
  const open = async (how, id, { w = 1120, h = 800, ease = {} } = {}) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } }), errors = [], set = { ...EASE, ...require('../src/main/settings').DEFAULTS, ...(how === 'high' && { contrast: 'high' }), ...ease, look: how === 'light' ? 'light' : 'dark', accent: '#FFB020', hasKey: true, onboarded: true, keyHint: '1', version: '4.2.0', browsers: [], shortcut: 'Control+Shift+Space' };
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
    await p.exposeFunction('__ask', async (channel, d) => {
      if (channel === 'settings:get') return set;
      if (channel !== 'home:call') return channel === 'settings:set' ? {} : null;
      if (d.page === 'home') return d.name === 'start' ? { page: 'lab', pages: [...pages.keys()].filter((n) => !['wake', 'easier'].includes(n)), now: null, state: { state: 'off', detail: '' } } : {};
      try { return { ok: true, value: JSON.parse(JSON.stringify((await pages.get(d.page)?.[d.name]?.(d.data)) ?? null)) }; } catch (e) { return { ok: false, message: e.message }; }
    });
    const e = easeOf(set, {}, { zoomed: true });
    await p.addInitScript((x) => { const heard = {}; window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d)); window.bobApi = { ease: x, on: (c, fn) => (heard[c] ||= []).push(fn), send() {}, invoke: (c, d) => window.__ask(c, d ?? null) }; }, e);
    await p.goto(`${place.base}/home.html`);
    await p.evaluate(() => document.fonts.ready.then(() => 0));
    await p.evaluate((x) => window.tell('ease', x), e);
    await p.waitForSelector('.lab-card');
    if (id) { await p.evaluate((x) => window.tell('home:event', { page: 'lab', data: { act: { id: x, play: false } } }), id); await p.waitForSelector('.lab-stage canvas'); }
    await p.waitForTimeout(700);
    await settle(p);
    return Object.assign(p, { errors });
  };
  const seenOn = () => {
    const main = document.querySelector('.lab, .lab-all') || document.querySelector('#view'), cut = [], small = [];
    for (const x of main.querySelectorAll('button, input, a')) { const r = x.getBoundingClientRect(); if (r.width && (r.width < 23.5 || r.height < 23.5)) small.push(`${x.className || x.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`); }
    for (const x of main.querySelectorAll('p, b, h2, button, output, small')) if (x.offsetParent && !x.closest('.lab-labels') && x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).overflow === 'hidden') cut.push(x.textContent.slice(0, 40));
    return { small, cut, wide: document.documentElement.scrollWidth - innerWidth };
  };
  for (const [how, id] of [['dark', ''], ['light', ''], ['dark', 'ramp'], ['light', 'ramp'], ['high', 'engine'], ['light', 'made-1']]) {
    const p = await open(how, id), { small, wide } = await p.evaluate(seenOn), at = `${how} ${id || 'all'}`;
    assert.deepEqual((await nameless(p)).bad, [], at);
    assert.deepEqual(small, [], at);
    const low = await faint(p, reader, (await p.evaluate(look)).words, how === 'high' ? 7 : 4.5);
    assert.deepEqual(low, [], at);
    assert.ok(wide <= 1, at);
    const own = new Set(await p.evaluate(() => [...document.querySelectorAll('#view :is(button, input), .lab-canvas')].map((e) => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 50))));
    const { lost: all, blind } = await walk(p, 260, { arrows: Boolean(id) }), lost = all.filter((x) => own.has(x)); // the rail beside it is walked through in access.test.js
    assert.deepEqual([lost, blind, p.errors], [[], [], []], at);
    await p.close();
  }
  for (const id of ['', 'ramp', 'neural']) {
    const p = await open('dark', id, { w: 560, h: 700, ease: { textSize: 200 } }), { wide, cut } = await p.evaluate(seenOn);
    assert.ok(wide <= 1, `${id || 'all'} is ${wide} wider than the window`);
    assert.deepEqual([cut, p.errors], [[], []], id);
    await p.close();
  }
  // With the keyboard alone: into a part and out again, and a handle that moves the numbers
  const p = await open('dark', 'engine');
  await p.focus('.lab-canvas');
  const at = () => p.evaluate(() => document.querySelector('.lab-crumbs [aria-current]').textContent);
  assert.equal(await at(), 'The engine');
  await p.evaluate(() => [...document.querySelectorAll('.lab-labels button')].find((x) => /Cylinder/.test(x.textContent)).focus());
  await p.keyboard.press('Enter');
  await p.click('.lab-part-card .btn.main');
  await p.waitForFunction(() => document.querySelector('.lab-crumbs [aria-current]').textContent !== 'The engine', null, { timeout: 12000 });
  await p.focus('.lab-canvas');
  await p.keyboard.press('Backspace');
  await p.waitForFunction(() => document.querySelector('.lab-crumbs [aria-current]').textContent === 'The engine', null, { timeout: 12000 });
  const was = await p.textContent('.lab-handles output');
  await p.focus('.lab-handles input[type=range]');
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  assert.notEqual(await p.textContent('.lab-handles output'), was);
  // Come from an explanation, there is a way back to it; and what sounds can be heard, and stopped
  const told = [];
  b.ctx.parts.explain.back = (x) => (told.push(x.scene), true);
  b.ctx.parts.lab.open({ id: 'chords', from: { kind: 'explain', scene: 3, title: 'Harmony' } });
  await p.evaluate(() => window.tell('home:event', { page: 'lab', data: { act: { id: 'chords' } } }));
  await p.click('button:has-text("Listen")');
  await p.waitForTimeout(300);
  await p.click('button:has-text("Stop")');
  await p.click('button:has-text("Back to the explanation")');
  await p.waitForTimeout(200);
  assert.deepEqual(told, [3]);
  // Every topic opens and draws all of its places without an error
  for (const topic of TOPICS) {
    await p.evaluate((x) => window.tell('home:event', { page: 'lab', data: { act: { id: x } } }), topic.id);
    await p.waitForFunction((x) => document.querySelector('h1')?.textContent === x, topic.title, { timeout: 15000 });
    for (const x of topic.places.slice(1)) { await p.evaluate(({ id, x: to }) => window.tell('home:event', { page: 'lab', data: { act: { id, in: to } } }), { id: topic.id, x: x.id }); await p.waitForTimeout(150); }
  }
  assert.deepEqual(p.errors, []);
});

test('wishes to try something out, as people say them', () => {
  const { opening } = require('../src/main/lab/phrases');
  for (const [s, topic] of [['I wanna mess with an electric circuit', 'electric circuit'], ['show me how the heart works something I can play with', 'heart'], ['is there something interactive about sound waves', 'sound waves'], ['can I try out how compound interest works', 'compound interest']]) assert.equal(opening(s)?.topic, topic, s);
  for (const s of ['hey what can I explore in discover', 'what’s in Discover?', 'open discover']) assert.equal(opening(s)?.act, 'page', s);
  for (const s of ['let me try again', 'I want to try the other one', 'is there something on my calendar', 'play some music', 'I want to try my new headphones', 'let me see', 'have fun']) assert.equal(opening(s), null, s);
  const { sense } = require('../src/main/sense/kind');
  assert.notEqual(sense('I wanna mess with an electric circuit')?.thing, 'interval');
  assert.equal(sense('start a circuit training timer')?.thing, 'interval');
});

test('“the circuit thing in Discover” is the picture, and no round of exercises', async (t) => {
  const b = await everyone(t);
  for (const [said, who] of [['show me the circuit thing in Discover', 'lab'], ['open the circuit one in Discover', 'lab'], ['start a circuit timer', 'sense']]) assert.equal((await b.route(said)).who, who, said);
  assert.notEqual((await b.route('what is wrong with my circuit')).who, 'sense');
});
