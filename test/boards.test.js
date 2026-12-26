'use strict';
// Boards as a model really writes them, slips included: what is shown must be what was meant.
const test = require('node:test');
const assert = require('node:assert');
const { render } = require('../src/main/drawing');
const { Story, mentions } = require('../src/main/drawing/story');
const { guessIcon } = require('../src/main/drawing/icons');
const { placeOf } = require('../src/main/drawing/figures');

const board = (head, ...lines) => render(head, lines, {});
const story = (title, ...lines) => {
  const s = new Story(title);
  lines.forEach((l) => s.add(l));
  return s;
};
const words = (svg) => [...svg.matchAll(/<text[^>]*>([^]*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
const lit = (s, i) => {
  const f = s.frame(i, {}), said = s.spoken(i);
  return mentions(said, f.parts).map((m) => said.slice(m.from, m.to).toLowerCase());
};

test('homework is set as maths, step under step', () => {
  const s = story('Solving 3x + 7 = 22', '# Start', '3x + 7 = 22', 'say We start here.', '# Subtract 7', '3x = 15', 'say Take 7 away.', '# Divide', '3x / 3 = 15 / 3', 'x = 5', 'say So x is 5.');
  const ids = s.frame(2, {}).scene.items.map((i) => i.id);
  assert.ok(!ids.some((id) => id.startsWith('n:')), 'no equation stands in a card like a thing');
  assert.equal(words(s.frame(2, {}).svg).filter((w) => w === '=').length, 4, 'all four lines so far are there');
  assert.equal(words(s.frame(0, {}).svg).filter((w) => w === '=').length, 1);
});

test('a power is written as one, in titles too', () => {
  assert.match(board('steps Area is x^2', 'Square it: x^2', 'Add').svg, /Area is x²/);
});

test('a chemical formula is written properly, with an arrow', () => {
  const all = words(board('formula Photosynthesis', '6CO2 + 6H2O -> C6H12O6 + 6O2').svg).join(' ');
  assert.match(all, /→/);
  assert.doesNotMatch(all, /CO2|H2O|C6/, 'the counts stand below the line');
});

test('a post and who holds it are one box, however it is written', () => {
  const { svg, scene } = board('tree Company', 'CEO, Dana Whitfield: CTO, COO', 'CTO, Raj Patel: Engineering, Data', 'COO, Maria Lopez: Support');
  const seen = words(svg);
  for (const w of ['CEO', 'CTO', 'COO', 'Dana Whitfield', 'Raj Patel', 'Maria Lopez', 'Data']) assert.equal(seen.filter((x) => x === w).length, 1, w);
  assert.ok(scene.w < 900);
});

test('a plan takes a first day before the colon, and a day alone is a milestone', () => {
  const seen = words(board('gantt Kitchen', 'Design, Mar 1: Mar 14', 'Demolition: Mar 24 - Mar 28', 'Done, Apr 28').svg).join('|');
  assert.match(seen, /Design\|/);
  assert.match(seen, /1 Mar – 14 Mar/);
  assert.match(seen, /28 Apr/);
});

test('days given in a line of their own are the axis, not six lines', () => {
  const { scene, svg } = board('line Antibodies', 'Day: 0, 7, 14, 30', 'Level: 0, 5, 40, 25');
  assert.doesNotMatch(svg, /Series/);
  assert.equal(scene.items.filter((i) => /^(?:line|s):/.test(i.id)).length <= 1, true);
});

test('a week without a heading keeps its first day a day', () => {
  const rows = board('table Week', 'Mon | Maths', 'Tue | Physics', 'Wed | Rest'), heads = board('table Week', 'Day | Subject', 'Mon | Maths', 'Tue | Physics');
  assert.ok(!rows.scene.items.some((i) => i.id === 'head'));
  assert.ok(heads.scene.items.some((i) => i.id === 'head'));
});

test('what is spoken of lights up in rings and charts too', () => {
  const s = story('Engine', '# cycle Strokes', 'Intake: air comes in', 'Compression: squeezed', 'Power: burns', 'Exhaust: out', 'say Intake, compression, power, exhaust.', '# donut Energy', 'Wheels: 25%', 'Exhaust heat: 75%', 'say Only a quarter reaches the wheels.', '# stacked Payments', 'series: Interest, Principal', 'Year 1: 19, 4', 'Year 30: 1, 22', 'say First it is interest, later principal.', '# calc Try it', 'Loan: 300, 100-800', 'Rate: 6%, 2%-9%', '= Payment: Loan * Rate', 'say Change the rate and see the payment.');
  assert.deepEqual(lit(s, 0), ['intake', 'compression', 'power', 'exhaust']);
  assert.ok(lit(s, 1).includes('wheels'));
  assert.deepEqual(lit(s, 2), ['interest', 'principal']);
  assert.deepEqual(lit(s, 3), ['rate', 'payment']);
});

test('something that goes round is shown going round, and nothing covers anything', () => {
  const s = story('Bottles', '# All', 'Shop -> Customer: full bottle', 'Customer -> Machine', 'Machine -> Truck: empty bottle', 'Truck -> Washing plant: a crate', 'Washing plant -> Filling plant', 'Filling plant -> Shop: full again', 'say Round it goes.');
  const f = s.frame(0, {}), n = f.scene.items.filter((i) => i.id.startsWith('n:'));
  assert.equal(n.length, 6);
  const rows = new Set(n.map((i) => Math.round(i.y / 20)));
  assert.equal(rows.size, 2, 'there and back, not one long line');
  for (const a of n) for (const b of n) if (a !== b) assert.ok(Math.abs(a.x - b.x) > 60 || Math.abs(a.y - b.y) > 60);
  // Where there is a picture of the very thing, it goes round in there.
  const heart = story('Heart', '# All', 'Body -> Right atrium: used blood', 'Right atrium -> Right ventricle', 'Right ventricle -> Lungs: to get oxygen', 'Lungs -> Left atrium: fresh blood', 'Left atrium -> Left ventricle', 'Left ventricle -> Body: high pressure').frame(0, {}).scene.items;
  assert.ok(heart.some((i) => i.id === 'figure'));
  assert.deepEqual([heart.filter((i) => i.id.startsWith('n:')).length, heart.filter((i) => i.id.startsWith('e:')).length], [6, 6]);
});

test('labels point at the real part of a picture that Bob draws, whatever place was guessed', () => {
  const at = (...l) => /M([\d.]+) ([\d.]+)L/.exec(board('parts Parts of a flower', 'Petal: 10, 90', ...l).svg).slice(1).map(Number);
  assert.deepEqual(at('Pistil: 50, 50'), at('Pistil: 0, 0'));
  assert.ok(placeOf('heart', 'Left ventricle')[0] > 50 && placeOf('heart', 'Right ventricle')[0] < 50, 'the left of the heart is on our right');
  const phone = board('parts A cell phone', 'Battery: 50, 60', 'Screen: 50, 30').svg, cell = board('parts A cell', 'Nucleus: 50, 60', 'Membrane: 50, 30').svg;
  assert.notEqual(phone.split('<circle').length, cell.split('<circle').length);
});

test('the heart is there though the scene is called something else', () => {
  const f = story('How the heart pumps blood', '# The four chambers', 'parts', 'Right atrium: from the body', 'Left atrium: from the lungs', 'say It has four chambers.').frame(0, {});
  const flat = (els) => els.flatMap((e) => (e.els ? flat(e.els) : [e]));
  assert.ok(flat(f.scene.items.find((i) => i.id === 'figure').els).length > 12);
});

test('a room is a room', () => {
  const { scene } = board('parts Small home office', 'Desk: 30, 20', 'Window: 30, 0', 'Door: 90, 100', 'Plant: 10, 90');
  assert.ok(!scene.items.some((i) => i.id === 'figure'), 'not a picture with labels around it');
  assert.ok(scene.w > 600);
});

test('a poster understands figures in one line, a formula and one bar', () => {
  const seen = words(board('info Solar', 'kpi: Cost $15,000, Saves $1,900 a year, Pays back 8 years', 'formula: E = m * c^2', 'progress: Tax credit 30%').svg);
  for (const w of ['$15,000', '$1,900', '8 years', 'Cost', '30%', 'E']) assert.ok(seen.includes(w), `${w} in ${seen}`);
});

test('things that are explained often have their own picture', () => {
  for (const [w, i] of Object.entries({ Vaccine: 'syringe', 'Spark plug': 'spark', 'Expansion valve': 'valve', Lungs: 'lungs', Antibodies: 'antibody', Condenser: 'coil', Bake: 'oven' })) assert.equal(guessIcon(w), i, w);
});

test('nothing is faint while an explanation is stopped, so that its handles can be read and pulled', async () => {
  const kept = { document: globalThis.document, raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
  const node = () => {
    const n = { children: [], style: {}, append: (...k) => n.children.push(...k), replaceChildren: (...k) => (n.children = k), setAttribute() {}, addEventListener() {} };
    return Object.defineProperty(n, 'firstChild', { get: () => n.children[0] });
  };
  Object.assign(globalThis, { document: { createElement: node, createElementNS: node }, requestAnimationFrame: () => 0, cancelAnimationFrame() {} });
  try {
    const { Player } = await import('../src/renderer/canvas-player.js'), lit = [];
    const p = new Player({ root: node(), act() {}, light: (ids) => lit.push(ids) }), s = { i: 0, n: 1, titles: ['Try it'], text: 'Drag the rate and look.', marks: [{ from: 9, to: 13, ids: ['n:rate'] }], ms: 2000, at: 1100 };
    p.show({ ...s, playing: true });
    p.show({ ...s, playing: false });
    assert.deepEqual(lit, [['n:rate'], []]);
  } finally {
    Object.assign(globalThis, { document: kept.document, requestAnimationFrame: kept.raf, cancelAnimationFrame: kept.caf });
  }
});

test('the menu for saving, the old boards and the questions about a part follow the light look', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '../src/renderer/canvas-more.css'), 'utf8');
  for (const id of ['ways', 'shelf', 'part']) assert.match(new RegExp(`^#${id} \\{[^}]*?background: ([^;]+);`, 'm').exec(css)[1], /^var\(/, `#${id} has a fixed ground under writing that changes`);
});

test('words on a line are not struck out by it when something else is spoken of', async () => {
  const { SceneView } = await import('../src/renderer/canvas-scene.js'), view = Object.create(SceneView.prototype);
  const f = story('Tea', '# Boil', 'Water -> Kettle: heat', 'Kettle -> Cup', 'say The cup.').frame(0, {}).scene;
  const fake = (spec) => ({ spec, els: spec.els.map(() => ({ style: {} })), inner: { style: {}, getBBox: () => ({ x: 0, y: 0, width: 9, height: 9 }) } });
  Object.assign(view, { lit: [], items: new Map(f.items.map((i) => [i.id, fake(i)])) });
  view.light(['n:cup']);
  // Its line leaves room for them, so there is nothing below that could show through.
  const [name, words] = [...view.items].find(([id]) => id.startsWith('l:')), way = f.items.find((i) => i.id === `e:${name.slice(2)}`);
  assert.equal(words.inner.style.opacity, 0.74);
  assert.ok(new Set(way.els.filter((e) => e.t === 'path' && e.sw > 5).map((e) => e.d)).size >= 2, 'the line has a gap for its words');
  // Inside a picture they stand on paper, which stays when they step back.
  const heart = story('How the heart works', '# Pump', 'Body -> Right heart: used blood', 'Right heart -> Lungs', 'say The lungs.').frame(0, {}).scene, held = heart.items.find((i) => i.id.startsWith('l:'));
  Object.assign(view, { lit: [], items: new Map(heart.items.map((i) => [i.id, fake(i)])) });
  view.light(['n:lungs']);
  assert.equal(view.items.get(held.id).inner.style.opacity, 1, 'the paper behind them stays');
  assert.equal(view.items.get(held.id).els.at(-1).style.opacity, 0.74);
  Object.assign(view, { lit: [], items: new Map(f.items.map((i) => [i.id, fake(i)])) });
  view.light(['n:cup']);
  assert.equal(view.items.get('n:water').inner.style.opacity, 0.74);
  // What a callout says is never dimmed.
  const noted = story('Tea', '# Boil', 'Water -> Kettle: heat', 'Kettle -> Cup', 'note Kettle: It clicks', 'say The cup.').frame(0, {}).scene;
  Object.assign(view, { lit: [], items: new Map(noted.items.map((i) => [i.id, fake(i)])) });
  view.light(['n:cup']);
  assert.equal(view.items.get('note:0').inner.style.opacity, 1);
});
