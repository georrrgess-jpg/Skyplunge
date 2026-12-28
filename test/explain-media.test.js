'use strict';
// More than drawings in an explanation: a small hologram that turns, a photo with its credit, amounts that are reckoned here,
// a short timeline beside them, and a formula put together term by term.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Story, mentions, cues } = require('../src/main/drawing/story');
const { photosIn } = require('../src/main/drawing/media');
const { photosOf, sizeOf } = require('../src/main/explain/photo');
const { webPage } = require('../src/main/drawing/takeaway');
const { open, blind } = require('./board-rig');

const { reach } = require('../src/main/drawing/worlds');
const story = (title, ...lines) => { const s = new Story(title); lines.forEach((l) => s.add(l)); return s; };
const item = (f, id) => f.scene.items.find((it) => it.id === id);
const flat = (els) => els.flatMap((e) => (e.t === 'g' ? [e, ...flat(e.els)] : [e]));
const said = (f) => f.scene.items.flatMap((it) => flat(it.els)).filter((e) => e.t === 'text').map((e) => e.v).join(' ').replace(/\u00a0/g, ' ');
const model = (f) => flat(item(f, 'holo').els).find((e) => e.holo)?.holo;
const PNG = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 3, 32, 0, 0, 2, 88]), Buffer.alloc(9)]).toString('base64')}`;

test('a scene can hold a hologram: found by what the scene is about, its parts named beside it, from the top down', () => {
  const f = story('How the heart works @body', '# holo The heart', 'Left ventricle: pushes it round the body', 'Aorta: the main pipe', 'say The left ventricle pushes blood into the aorta.').frame(0);
  assert.deepEqual(f.problems, []);
  assert.equal(model(f).model.title, 'The human heart');
  assert.deepEqual(model(f).names.map((n) => n.item), ['n:aorta', 'n:left ventricle'], 'the higher one stands higher, so that no line crosses another');
  for (const n of model(f).names) assert.ok(model(f).model.parts.some((p) => p.id === n.id) && item(f, n.item));
  // Each comes as it is spoken of
  const text = 'The left ventricle pushes blood into the aorta.', marks = mentions(text, f.parts);
  assert.ok(marks.length > 1);
  assert.ok(cues(text, f, marks)['n:left ventricle'] > 0);
  // Without lines the main parts are named, with what the model knows of them, and nothing is asked for that
  const bare = story('What we are made of', '# holo DNA', 'say x').frame(0);
  assert.ok(model(bare).names.length && /phosphate/.test(said(bare)));
  assert.equal(model(story('What the Earth is made of', '# holo Layers of the Earth', 'Mantle: rock that creeps').frame(0)).cut, true, 'what is inside is only seen when it is open');
  // On paper, and where models cannot be shown, a drawing stands there
  assert.ok(!/holo/.test(f.svg) && f.svg.length > 3000);
});

test('a hologram can be written for one scene, and what there is no model of is shown as well as it can be', () => {
  const own = story('Water', '# holo Water molecule', 'Oxygen: ball 0.7 at 0 0 0 red', 'Hydrogen: ball 0.45 at 0.8 0.6 0 white', 'Oxygen: pulls the electrons to its side').frame(0);
  assert.deepEqual([model(own).model.parts.length, model(own).names.length], [2, 1]);
  const none = story('Breakfast', '# holo Toaster', 'Coil: glows', 'Bread: browns').frame(0);
  assert.deepEqual(none.problems, []);
  assert.equal(item(none, 'holo'), undefined);
  assert.ok(item(none, 'photo:still') && item(none, 'n:coil') && item(none, 'n:bread'));
  assert.deepEqual(photosIn(story('Breakfast', '# holo Toaster', '# holo Heart', '# photo Bread', 'Rye: dark')), ['Toaster', 'Bread']);
});

test('beside it stands what the lines are: amounts as long as they are, years as a timeline, a sum as a sum, words as words', () => {
  const f = story('Interest', '# photo Piggy bank', 'Start: 1000 €', 'After 10 years: 1000 * 1.05^10 €', 'After 30 years: 1000 * 1.05^30 €').frame(0);
  assert.match(said(f), /1,000 € .*1,629 € .*4,322 €/, 'worked out here, not by the model');
  const long = (i) => item(f, `b:${i}`).els[1].w;
  assert.ok(Math.abs(long(1) / long(2) - 1628.89 / 4321.94) < 0.002);
  assert.ok(Math.abs(long(0) / long(2) - 1000 / 4321.94) < 0.002);
  const years = story('Eiffel Tower', '# photo Eiffel Tower', '1887: the first pieces', '1889: it opens').frame(0);
  assert.ok(item(years, 'axis') && item(years, 'n:1887'));
  const unlike = story('Heart', '# holo Heart', 'Beats a minute: 70', 'Litres a day: 7200').frame(0);
  assert.ok(!item(unlike, 'b:0') && /7,200/.test(said(unlike)), 'beats and litres are no bars of one chart');
  const sum = story('Gravity', '# holo Earth', 'F = G * M * m / r^2', 'M: the mass of the Earth').frame(0);
  assert.ok(item(sum, 'n:m') && item(sum, 'p:m') && !item(sum, 'axis'));
  for (const [what, no] of [['Period: 1939 - 1945', /-6/], ['Ratio: 24/7', /3\.4/], ['Hostile: 1^(', /NaN|Infinity/], ['Endless: 1 / 0', /∞|Infinity|NaN/]]) assert.doesNotMatch(said(story('x', '# photo Tree', what, 'Other: 3').frame(0)), no, what);
});

test('a formula is put together term by term, each in its colour, and is spoken of by what it means', () => {
  const s = story('Force', '# formula Push and weight', 'F = m * a', 'F: the push, in newtons', 'm: how heavy it is', 'a: how fast it gets faster', 'say The push grows when it is heavy, and when it has to get fast.'), f = s.frame(0);
  assert.deepEqual(f.pace, [['n:f', 'e:f', 'p:f'], ['n:m', 'e:m', 'p:m'], ['n:a', 'e:a', 'p:a']]);
  const text = s.spoken(0), c = cues(text, f, mentions(text, f.parts));
  assert.ok(!c['n:f'] && c['n:m'] === text.indexOf('heavy') && c['n:a'] > c['n:m'] && c['p:a'] === c['n:a']);
  // From the top of a fraction a line would run through what is below: then the colours alone join them
  assert.ok(item(f, 'e:m') && !story('G', '# formula Pull', 'F = G * M / r^2', 'G: a number', 'M: the mass', 'r: how far').frame(0).scene.items.some((it) => /^e:/.test(it.id)));
});

test('a photo has its credit under it, always, and takes the place of the drawing when it comes', async () => {
  const s = story('Whales', '# photo Blue whale', 'Length: 30 m', 'Bus: 12 m'), come = [];
  let asked = 0;
  const shelf = { photo: async (name) => (asked++, name === 'Blue whale' ? { image: PNG, author: 'Jane Doe', licence: 'CC BY 4.0', from: 'Wikimedia Commons' } : { image: 'https://example.org/spy.png' }) };
  const photos = photosOf(() => shelf, (k) => come.push(k));
  assert.equal(s.frame(0, { photos }).wants, 'blue whale');
  photos.want(photosIn(s));
  photos.want([...photosIn(s), 'Trap']);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([come, asked], [['blue whale'], 2], 'looked for once');
  assert.deepEqual([photos.get('Blue whale').w, photos.get('Blue whale').h], [800, 600]);
  assert.equal(photos.get('Trap'), undefined, 'only what is a picture itself, never an address');
  const f = s.frame(0, { photos });
  assert.ok(item(f, 'photo:here') && !item(f, 'photo:still') && !f.wants);
  assert.match(said(f), /Photo: Jane Doe, CC BY 4\.0, Wikimedia Commons/);
  assert.ok(f.svg.includes(PNG) && f.svg.includes('Jane Doe'), 'the credit goes along when the board is copied or saved');
  // Nothing there to look with, and a shelf that fails
  photosOf(() => undefined).want(['x']);
  photosOf(() => ({ photo: async () => { throw new Error('offline'); } })).want(['x']);
  assert.equal(sizeOf('data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), null);
});

test('a saved page has the drawing and none of the model', () => {
  const s = story('Heart', '# holo Heart', 'say It beats.'), f = s.frame(0), page = webPage({ title: 'Heart', talks: true, pages: [{ scene: f.scene, svg: f.svg, text: 'It beats.', marks: [], title: 'Heart' }], dark: false, accent: '#ffb020' });
  assert.ok(page.includes('Left ventricle') && !page.includes('"holo":') && !/import\(/.test(page));
});

const ink = (page) => page.evaluate(() => {
  const c = document.querySelector('.small-holo');
  if (!c?.width) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0, sum = 0;
  for (let i = 3; i < d.length; i += 40) if (d[i] > 200) n++, (sum = (sum * 31 + d[i - 1] + d[i - 3]) % 1e9);
  return { n, sum, wires: [...document.querySelectorAll('.wires path')].map((p) => p.getAttribute('d')), w: c.width };
});
const until = async (fn, what) => { for (let i = 0; i < 160; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`${what} took too long`); };
const HEART = '# holo The heart\nLeft ventricle: pushes it round\nAorta: the main pipe\nsay The aorta is the main pipe.\n# Two loops\nHeart -> Body\nsay Round it goes.';

test('on the board the hologram turns, can be turned by hand and by key, and gives way to the next scene', { skip: blind() }, async (t) => {
  const b = await open({ w: 1280, h: 720 });
  t.after(() => b.close());
  b.write('How the heart works @body', HEART);
  b.api.act('pause');
  await b.settled();
  const first = await until(async () => { const i = await ink(b.page); return i?.n > 800 && i; }, 'the model');
  assert.equal(first.wires.length, 2, 'a line for each name');
  await until(async () => (await ink(b.page)).sum !== first.sum, 'turning');
  const c = b.page.locator('.small-holo');
  assert.match(await c.getAttribute('aria-label'), /heart/i);
  const at = await c.boundingBox(), seat = await b.page.locator('#board').boundingBox();
  await b.page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await b.page.mouse.down();
  await b.page.mouse.move(at.x + at.width / 2 + 120, at.y + at.height / 2, { steps: 6 });
  await b.page.mouse.up();
  assert.deepEqual(await b.page.locator('#board').boundingBox(), seat, 'the board stays where it is');
  await c.focus();
  await b.page.keyboard.press('ArrowRight');
  assert.equal(b.api.now().i ?? 0, 0, 'the arrow turned the model and not the page');
  b.api.act('go', 1);
  await b.settled();
  await until(async () => !(await b.page.locator('.small-holo').count()), 'leaving');
  assert.deepEqual(b.errors, []);
});

test('with less motion it stands still, and without a graphics card the drawing stays', { skip: blind() }, async (t) => {
  const b = await open({ w: 1440, h: 900, calm: true, dark: true });
  t.after(() => b.close());
  b.write('How the heart works @body', HEART);
  b.api.act('pause');
  await b.settled();
  let was = 0;
  await until(async () => { const i = await ink(b.page), had = was; was = i?.sum; return i?.n > 800 && had === i.sum; }, 'coming to rest');
  await new Promise((r) => setTimeout(r, 900));
  assert.equal((await ink(b.page)).sum, was);
  // At rest nothing is worked out any more, also while a part is lit and after it was turned.
  const rests = (what) => until(async () => (await works()) === 0, what), works = () => b.page.evaluate(async () => { const P = CanvasRenderingContext2D.prototype, draw = P.drawImage; let n = 0; P.drawImage = function (...a) { n++; return draw.apply(this, a); }; await new Promise((r) => setTimeout(r, 500)); P.drawImage = draw; return n; });
  await rests('at rest');
  await b.page.focus('#layers [data-id="n:0"], #layers [data-id^="n:"]');
  await b.page.keyboard.press('Enter');
  await rests('a part is lit');
  await b.page.keyboard.press('Escape');
  await b.page.focus('.small-holo');
  await b.page.keyboard.press('ArrowLeft');
  await rests('it was turned');
  assert.notEqual((await ink(b.page)).sum, was);
  const p = await open({ w: 1440, h: 900 });
  t.after(() => p.close());
  await p.page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; });
  p.write('How the heart works @body', HEART);
  await p.settled();
  await new Promise((r) => setTimeout(r, 2500));
  assert.equal(await p.page.locator('.small-holo').count(), 0);
  assert.ok(await p.page.evaluate(() => { const g = document.querySelector('[data-id="holo"]'); return g.getBoundingClientRect().height > 150 && [...g.querySelectorAll('g')].every((n) => n.style.opacity !== '0'); }), 'the drawing is still seen');
});

test('amounts on the whole stage are a picture, a bar and a number each; what needs an axis keeps its chart', () => {
  const bars = story('How a heat pump works', '# bar What a kilowatt hour brings', 'Electric heater: 1 kWh', 'Gas boiler: 0.9 kWh', 'Heat pump: 3.5 kWh', 'say The heat pump.').frame(0), long = (i) => bars.scene.items.find((it) => it.id === `b:${i}`).els[1].d || bars.scene.items.find((it) => it.id === `b:${i}`).els[1];
  assert.deepEqual(bars.problems, []);
  assert.equal(cues('The heat pump.', bars, mentions('The heat pump.', bars.parts)), null, 'amounts are compared, so they come together');
  assert.ok(Math.abs(long(1).w / long(2).w - 0.9 / 3.5) < 0.01 || JSON.stringify(long(1)) !== JSON.stringify(long(2)), 'as long as it is much');
  for (const lines of [['2022: 5', '2023: 7', '2024: 9'], ['North: 5, 6', 'South: 7, 8'], ['Up: 5 %', 'Down: -3 %']]) assert.ok(!story('Sales', '# bar How it went', ...lines, 'say x').frame(0).scene.items.some((it) => it.id === 'b:0'), lines[0]);
});

test('the ground under a scene goes on beyond the paper, as a low or wide board shows more than the paper', () => {
  for (const world of ['food', 'sport', 'law', 'machines', 'nature', 'sea', 'earth', 'history', 'money']) {
    const back = story(`Something @${world}`, '# steps How', 'One', 'Two', 'say x').frame(0).scene.items.find((it) => it.id === 'back');
    const wide = back.els.filter((e) => e.t !== 'g').map(reach).filter((q) => q[3] > 500); // what stands on the ground
    assert.ok(Math.min(...wide.map((q) => q[0])) < -200 && Math.max(...wide.map((q) => q[2])) > 1160, world);
  }
});

test('a scene that is called what the explanation is called does not say it twice', () => {
  const at = (title) => story('Black holes', `# parts ${title}`, 'Event horizon: nothing comes back', 'say x').frame(0).scene.items.some((it) => it.id === 'about');
  assert.deepEqual([at('black holes'), at('What we see')], [false, true]);
});

test('the camera leans towards what is spoken of, and no word goes off the paper for it', { skip: blind(), timeout: 60e3 }, async (t) => {
  const b = await open({});
  t.after(() => b.close());
  b.write('How vaccines work @body', ['# steps A drill for the body', 'Vaccine: shows a harmless piece of the virus', 'Immune cells: learn what it looks like', 'Antibodies: made to fit it', 'Memory: some cells stay for years', 'say Vaccine first.'].join('\n'));
  await b.settled();
  b.api.act('pause');
  await b.settled();
  const seen = () => b.page.evaluate(() => {
    const svg = document.querySelector('#layers svg'), r = svg.getBoundingClientRect(), out = [...svg.querySelectorAll('text')].filter((n) => n.getBoundingClientRect().width).map((n) => [n.textContent, n.getBoundingClientRect()]).filter(([, q]) => q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.top < r.top - 0.5 || q.bottom > r.bottom + 0.5);
    return { leans: /scale/.test(svg.querySelector(':scope > g').style.transform), out: out.map(([s]) => s), k: +(/scale\((.+?)\)/.exec(svg.querySelector(':scope > g').style.transform)?.[1] || 1) };
  });
  for (const id of ['n:0', 'n:3']) {
    await b.page.focus(`#layers [data-id="${id}"]`);
    await b.page.keyboard.press('Enter');
    await b.page.waitForTimeout(1500);
    const { leans, out, k } = await seen();
    assert.deepEqual([leans, out], [true, []], `${id}, ${k}`);
  }
});
