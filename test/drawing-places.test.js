'use strict';
// Explanations that are told inside a picture of the thing itself: names and arrows at their
// true places, readable on every ground, and a good picture whatever the lines say.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Story } = require('../src/main/drawing/story');
const { widthOf } = require('../src/main/drawing/text');
const { FIGURES, figure, routesOf, groundOf, candidates, placeOf } = require('../src/main/drawing/figures');
const { settingFor } = require('../src/main/drawing/situ');
const { guessPic, drawPic, NAMES } = require('../src/main/drawing/pics');
const { ART } = require('../src/main/drawing/pics-true');
const { makeTheme } = require('../src/main/drawing/theme');
const { Scene } = require('../src/main/drawing/scene');
const { webPage } = require('../src/main/drawing/takeaway');

const told = (title, text) => { const s = new Story(title); text.split('\n').forEach((l) => s.add(l)); return s; };
const TOPICS = [
  ['How a heat pump works', '# Round and round\nEvaporator -> Compressor: gas\nCompressor -> Condenser: hot gas\nCondenser -> Expansion valve: liquid\nExpansion valve -> Evaporator: cold', 'heatpump'],
  ['How the heart works', '# Two pumps\nBody -> Right heart: used blood\nRight heart -> Lungs\nLungs -> Left heart: fresh blood\nLeft heart -> Body', 'circulation'],
  ['How a cell makes protein', '# From plan to protein\nDNA -> RNA: copied\nRNA -> Ribosome: leaves the nucleus\nRibosome -> Protein: builds', 'protein'],
  ['How the internet works', '# A page comes to you\nLaptop -> Router: asks\nRouter -> DNS server: what address?\nRouter -> Server: request\nServer -> Laptop: the page', 'internet'],
  ['How photosynthesis works', '# In the leaf\nSunlight -> Leaf: energy\nWater -> Leaf: from the roots\nCO2 -> Leaf: from the air\nLeaf -> Oxygen: gives off\nLeaf -> Sugar: makes', 'photosynthesis'],
  ['How GPS works', '# Who talks to whom\nSatellite -> Phone: time and place\nGround station -> Satellite: corrects the clock', 'gps'],
  ['How a microwave heats food', '# Inside the oven\nMagnetron -> Waves: makes\nWaves -> Water molecules: turn them\nWater molecules -> Food: warm it', 'microwave'],
  ['How a lock opens', '# Pins and key\nKey -> Pins: lifts\nPins -> Shear line: line up\nShear line -> Cylinder: turns free\nCylinder -> Bolt: pulls back', 'lock'],
  ['How a solar panel makes power', '# Light to current\nSun -> Panel: photons\nPanel -> Inverter: direct current\nInverter -> House: alternating current', 'solarhome'],
  ['How a hurricane forms', '# The heat engine\nWarm sea -> Moist air: rises\nMoist air -> Clouds: cools\nClouds -> Heat: set free\nHeat -> Moist air: pulls more up', 'hurricane'],
];
const flat = (els, x, y, k, out = []) => {
  for (const e of els) e.t === 'g' ? flat(e.els, x + e.x * k, y + e.y * k, k * (e.k || 1), out) : out.push({ ...e, X: x + (e.x || 0) * k, Y: y + (e.y || 0) * k, K: k });
  return out;
};
const boxes = (f) => f.scene.items.filter((it) => /^(?:n|l):/.test(it.id)).map((it) => {
  const q = flat(it.els, it.x, it.y, it.k || 1).filter((e) => e.t === 'text');
  return { id: it.id, size: Math.min(...q.map((e) => e.s * e.K)), x0: Math.min(...q.map((e) => e.X - widthOf(e.v, e.s * e.K, e.b || 500) / 2)), x1: Math.max(...q.map((e) => e.X + widthOf(e.v, e.s * e.K, e.b || 500) / 2)), y0: Math.min(...q.map((e) => e.Y - e.s * 0.8)), y1: Math.max(...q.map((e) => e.Y + e.s * 0.2)) };
});

test('a scene is told inside the picture of its topic, and all its words are there, apart and large enough', () => {
  for (const [title, text, name] of TOPICS) for (const dark of [false, true]) {
    const s = told(title, text), f = s.frame(0, { dark }), all = boxes(f), ids = f.scene.items.map((it) => it.id), arrows = s.scenes[0].lines.length;
    assert.ok(ids.includes('figure'), `${title}: there is no picture`);
    assert.ok(candidates(title).includes(name), `${title}: ${candidates(title)}`);
    assert.equal(ids.filter((id) => /^e:/.test(id)).length, arrows, `${title}: an arrow is missing`);
    for (const b of all) {
      assert.ok(b.size >= 16, `${title}: ${b.id} is ${b.size.toFixed(1)} high`);
      assert.ok(b.x0 > 0 && b.x1 < 960 && b.y0 > 0 && b.y1 < 540, `${title}: ${b.id} leaves the stage`);
      for (const o of all) if (o.id < b.id) assert.ok(Math.min(b.x1, o.x1) - Math.max(b.x0, o.x0) < 1.5 || Math.min(b.y1, o.y1) - Math.max(b.y0, o.y0) < 1.5, `${title}: ${o.id} lies on ${b.id}`);
    }
    assert.doesNotMatch(f.svg, /NaN|undefined|Infinity/);
    assert.ok(f.svg.length < 90000, `${title}: ${f.svg.length} letters`);
  }
});

test('what flows is shown by drops on the way itself, so no second dot runs there, and a file has the same cut edges', () => {
  const f = told(...TOPICS[1]).frame(0, {});
  assert.ok(f.scene.motion.length && f.scene.motion.every((m) => m.quiet));
  assert.match(f.svg, /<clipPath id="[^"]+">/);
  assert.equal(new Set([...f.svg.matchAll(/clip-path="url\(#([^)]+)\)"/g)].map((m) => m[1])).size, [...f.svg.matchAll(/<clipPath /g)].length);
});

test('a round and steps go through the picture too, steps with their numbers', () => {
  const ring = told('The water cycle', '# cycle Round\nSea: warm\nCloud: cools\nMountain: rain\nRiver: runs back').frame(0, {});
  assert.ok(ring.scene.items.some((it) => it.id === 'figure'));
  assert.equal(ring.scene.items.filter((it) => /^e:/.test(it.id)).length, 4);
  const layers = told('How a hurricane forms', '# layers Inside the storm\nEye: calm\nEye wall: strongest wind\nRain bands: spiral out').frame(0, {});
  assert.ok(layers.scene.items.some((it) => it.id === 'figure') && !layers.scene.items.some((it) => /^e:/.test(it.id)));
});

test('a picture is used only where it is true: most things need a place in it, and no name is put at a wrong one', () => {
  const nodes = (...l) => l.map((label) => ({ id: label, label }));
  assert.equal(settingFor(['How a heat pump works'], nodes('Price', 'Grant', 'Plumber', 'Compressor')), null);
  assert.equal(settingFor(['What a blockchain lock is'], nodes('Key', 'Pins')), null);
  assert.equal(told('How a heat pump works', '# What it costs\nPrice -> Grant: less\nGrant -> Plumber: pays').frame(0, {}).scene.items.some((it) => it.id === 'figure'), false);
  assert.ok(settingFor(['How a heat pump works'], nodes('Compressor', 'Evaporator', 'Condenser')));
});

test('every whole place: its spots and ways lie inside, no more parts move than the board can, and none is heavy', () => {
  const whole = Object.keys(FIGURES).filter((n) => groundOf(n) === 'scene');
  assert.ok(whole.length >= 17, String(whole.length));
  for (const name of whole) {
    const [w, h, , spots] = FIGURES[name];
    for (const [key, p] of Object.entries(spots)) for (const q of Array.isArray(p[0]) ? p : [p]) assert.ok(q[0] >= -w / 2 && q[0] <= w / 2 && q[1] >= -h / 2 && q[1] <= h / 2, `${name}: ${key} is outside`);
    for (const r of routesOf(name)) for (const [x, y] of r) assert.ok(Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2, `${name}: a way leaves it`);
    const art = figure(new Scene(makeTheme({})), name, 0, 0, 900), says = JSON.stringify(art);
    assert.doesNotMatch(says, /NaN|null,null|undefined/, name);
    assert.ok(says.length < 65000, `${name}: ${says.length}`);
  }
});

test('things that are easily mixed up have pictures of their own', () => {
  const pairs = [['RNA', 'DNA'], ['High tide', 'Low tide'], ['Resistor', 'Capacitor'], ['Knight', 'Rook'], ['Liver', 'Pancreas'], ['Protein', 'Amino acid'], ['Positive charge', 'Negative charge']];
  for (const [a, b] of pairs) { const x = guessPic(a), y = guessPic(b); assert.ok(x && y && x !== y, `${a}: ${x}, ${b}: ${y}`); }
  assert.ok(Object.keys(ART).length >= 33);
  for (const n of Object.keys(ART)) { assert.ok(NAMES.includes ? NAMES.includes(n) : NAMES.has(n), n); assert.doesNotMatch(JSON.stringify(drawPic(new Scene(makeTheme({})), n, 0, 0, 80)), /NaN/, n); }
});

test('a word with two meanings has the picture of its topic, or the plain card where there is no true one', () => {
  const pic = (title, label) => { const f = told(title, `# One\n${label} -> Zzyzx\nZzyzx -> Qqrrt`).frame(0, {}), it = f.scene.items.find((q) => /^n:/.test(q.id) && JSON.stringify(q.els).includes(`"${label.split(' ')[0]}`)), found = JSON.stringify(it.els).match(/"pic":"([^"]+)"/); return found ? found[1] : 'plain'; };
  const LOCK = 'Pins and springs in locks', BODY = 'The human body and its organs', SEA = 'An earthquake under the land';
  for (const [title, label, want] of [
    [LOCK, 'Pins', 'lockpins'], [LOCK, 'Bolt', 'deadbolt'], [LOCK, 'Cylinder', 'lockcore'], [LOCK, 'Spring', 'spring'], ['How thunder and lightning form', 'Bolt', 'bolt'], ['How a car engine runs', 'Bolt', 'machinebolt'], ['How a car engine runs', 'Cylinder', 'piston'],
    [BODY, 'Small intestine', 'bowel'], [BODY, 'Large intestine', 'colon'], [BODY, 'Stomach', 'stomach'], [BODY, 'Mouth', 'mouth'], ['How a river ends', 'Mouth', 'river'], [BODY, 'Vein', 'vein'], [BODY, 'Artery', 'artery'], [BODY, 'Hammer', 'ossicles'], [BODY, 'Temple', 'plain'], [BODY, 'Bladder', 'plain'], [BODY, 'Vesicle', 'vesicle'],
    ['How a microwave heats food', 'Magnetron', 'magnetron'], ['How a microwave heats food', 'Water molecules', 'h2o'], ['How a microwave heats food', 'Waves', 'ovenwaves'], [SEA, 'Waves', 'shockwaves'], ['How sound travels', 'Waves', 'soundwave'], ['How a computer works', 'Cookie', 'plain'], ['How a computer works', 'Mouse', 'plain'],
    ['How a card payment works', 'Bank of the shop', 'bank'],
  ]) { const got = pic(title, label); assert.ok(want === 'plain' ? /^(?:plain|solid)/.test(got) : got === want, `${label} in "${title}": ${got}, not ${want}`); }
});

test('words on a way that is too short to leave room for them have paper of their own below them', () => {
  let short = 0;
  for (const [title, text] of [['Meals', '# One\nMouth -> Stomach: chewed\nStomach -> Small intestine: acid\nSmall intestine -> Blood: sugar and fat\nSmall intestine -> Large intestine: the rest'], ['Talks', '# One\nVesicle -> Neurotransmitter: opens\nNeurotransmitter -> Receptor: docks']]) {
    const f = told(title, text).frame(0, {});
    for (const l of f.scene.items.filter((it) => /^l:/.test(it.id))) {
      const way = f.scene.items.find((it) => it.id === `e:${l.id.slice(2)}`), ground = l.els[0].t === 'rect', k = l.k || 1, word = l.els.find((e) => e.t === 'text'), half = widthOf(word.v, word.s, word.b) / 2;
      const under = way.els.filter((e) => e.t === 'path' && e.stroke && !e.fill).some((e) => { const P = [...e.d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [way.x + m[1] * k, way.y + m[2] * k]); return P.some(([x, y]) => Math.abs(x - l.x) < (half - 6) * k && Math.abs(y - l.y) < 5 * k); });
      if (under) assert.ok(ground, `${l.id}: "${word.v}" is struck out`);
      if (ground) short++;
    }
  }
  assert.ok(short > 0, 'one of them is that short');
});

test('the forms take what is written the way it is meant', () => {
  const words = (f) => flat(f.scene.items.flatMap((it) => it.els), 0, 0, 1).filter((e) => e.t === 'text').map((e) => String(e.v));
  const big = (f, v) => Math.max(0, ...flat(f.scene.items.flatMap((it) => it.els), 0, 0, 1).filter((e) => e.t === 'text' && e.v === v).map((e) => e.s));
  const k = told('Water', '# kpi In numbers\n71%: covered by water\n8 billion: people\n3: oceans').frame(0, {});
  assert.ok(big(k, '71%') > 40 && big(k, '8 billion') > 30, 'the figure is what is large');
  const year = told('Water', '# kpi In numbers\n2024: 5 billion').frame(0, {});
  assert.ok(big(year, '5 billion') > big(year, '2024'));
  assert.ok(words(told('Life', '# tree Living things\nAnimals\n  Dogs\n  Cats\nPlants\n  Trees').frame(0, {})).filter((w) => w === 'Living things').length === 2, 'the top of a tree is what it is about');
  const vs = words(told('Drinks', '# vs Tea or coffee\nTea: less caffeine, many kinds\nCoffee: more caffeine, stronger').frame(0, {}));
  for (const w of ['Tea', 'Coffee', 'less caffeine', 'stronger']) assert.ok(vs.includes(w), `${w} in ${vs}`);
  assert.ok(!vs.includes('vs'));
  const s = told('Shop', '# Prices\nline Price of a weekly shop\n2020: 40\n2021: 44\n2022: 52\n# flow From farm to shop\nFarm -> Shop');
  assert.equal(s.scenes[0].kind, 'line');
  assert.equal(s.scenes[1].title, 'From farm to shop');
});

test('broken, missing and excessive lines still give a picture with words, never an empty board or an error', () => {
  const long = 'supercalifragilistic '.repeat(30), heads = ['', 'cycle ', 'steps ', 'layers ', 'kpi ', 'tree ', 'vs ', 'line ', 'bar ', 'pie ', 'parts ', 'zoom ', 'cause ', 'matrix ', 'venn ', 'scale '];
  const bodies = ['', '->', '-> ->', ':::', 'Heart ->', '-> Lungs', 'Heart -> Heart', 'Heart -> Lungs -> Heart -> Lungs', '| | |', `${long} -> ${long}: ${long}`, Array.from({ length: 80 }, (_, i) => `Thing ${i} -> Thing ${(i * 7) % 80}: ${i}`).join('\n'), 'Heart: 1e999\nLungs: NaN\nBody: -0', '<script>x</script> -> "&": <b>', 'note Heart: beats\nterm Aorta: large', 'Heart\nLungs\nBody', '\u202Eabc -> 心臓: 血'];
  for (const title of ['How the heart works', '', 'How a lock opens', long]) for (const h of heads) for (const b of bodies) {
    const s = told(title, `# ${h}What happens\n${b}`), f = s.frame(0, { dark: b.length % 2 === 1 });
    assert.doesNotMatch(f.svg, /="[^"]*(?:NaN|Infinity|undefined)|<script/, `${h}|${b.slice(0, 40)}`);
    assert.ok(f.scene.items.some((it) => /^title/.test(it.id)), `${h}|${b.slice(0, 40)}: nothing is there`);
    assert.ok(f.scene.items.length > 1);
  }
});

test('a page that is saved carries no lines that only people who read the project need', () => {
  const s = told(...TOPICS[1]), page = webPage({ title: 'x', pages: [{ scene: s.frame(0, {}).scene }] }, 'AAAA');
  const code = page.slice(page.lastIndexOf('<script>'));
  assert.doesNotMatch(code, /^\s*(?:\/\/|\/\*\*)/m);
  assert.ok(page.length < 140000, String(page.length));
});

test('at night a plain ground is dark itself and its things keep their colours; only a landscape has a veil', () => {
  const veil = (title, text, dark) => { const [f] = told(title, text).frame(0, { dark }).scene.items.filter((it) => it.id === 'figure'); return f.els.at(-1).els.at(-1); };
  for (const [title, text, name] of TOPICS) {
    const last = veil(title, text, true), land = ['internet', 'photosynthesis', 'solarhome', 'hurricane'].includes(name);
    if (groundOf(name)) assert.equal(last.fill === '#0b0e2c' && last.o > 0.2, land, name);
    assert.notEqual(veil(title, text, false).fill, '#0b0e2c', `${name} by day`);
  }
  for (const name of ['circulation', 'protein', 'immune', 'microwave', 'lock', 'chessboard', 'gps']) {
    const s = new Scene(makeTheme({ dark: true, world: 'neutral' }), 'n'), [ground] = figure(s, name).els;
    const fill = Object.entries(s.fills).find(([id]) => String(ground.fill).includes(`${id})`) || ground.fill === id), found = JSON.stringify(fill).match(/#[0-9a-f]{6}(?=")/i);
    assert.ok(found, name);
    assert.ok(parseInt(found[0].slice(1, 3), 16) < 90, `${name}: ${found[0]}`);
  }
});

test('coins stand for the growth of money, not of a plant or a town, and “how it works” is about the thing', () => {
  const { guessPic } = require('../src/main/drawing/pics');
  assert.deepEqual(['nature', 'body', 'science', 'money'].map((w) => guessPic('Growth', w)), ['sprout', 'curve', 'curve', 'growth']);
  assert.equal(guessPic('Interest growth', 'neutral') !== 'curve', true);
  assert.equal(guessPic('Bacteria growth', 'body'), guessPic('Bacteria', 'body'));
  assert.equal(guessPic('How sleep works', 'body'), guessPic('Sleep', 'body'));
  assert.equal(guessPic('Rome falls', 'history'), 'ruin');
});
