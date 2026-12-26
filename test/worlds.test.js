'use strict';
// How explanations look: each topic in its own world, things as pictures, figures with
// labels that find their part, and words that can be read on whatever is behind them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { worldOf, worldFor, NAMES } = require('../src/main/drawing/worlds');
const { makeTheme, contrast } = require('../src/main/drawing/theme');
const { ICONS } = require('../src/main/drawing/icons');
const pics = require('../src/main/drawing/pics');
const { FIGURES, nameOf, placeOf } = require('../src/main/drawing/figures');
const { Story } = require('../src/main/drawing/story');
const { render } = require('../src/main/drawing');
const pack = require('../src/main/packs/explain');

const told = (title, lines) => {
  const s = new Story(title);
  lines.trim().split('\n').forEach((l) => s.add(l.trim()));
  return s;
};
const { BACK } = require('../src/main/drawing/backdrop');
const all = (f) => f.scene.items.flatMap(function deep(it) { return (it.els || []).flatMap((e) => [e, ...deep(e)]); });

test('a topic finds its world, and one that is named for it wins', () => {
  const want = { 'How black holes form': 'space', 'Why Rome fell': 'history', 'How DNS works': 'tech', 'Blood circulation': 'body', 'Compound interest': 'money', 'How bread rises': 'food', 'The water cycle': 'earth', 'How a guitar makes sound': 'music', 'How tides work': 'sea', 'How a bill becomes law': 'law', Photosynthesis: 'nature', 'How a car engine works': 'machines' };
  for (const [title, world] of Object.entries(want)) assert.equal(worldOf(title), world, title);
  assert.equal(worldOf('How to tie a tie'), 'neutral');
  const s = new Story('Why we age @body');
  assert.deepEqual([s.title, s.world], ['Why we age', 'body']);
  assert.match(s.source(), /^explain Why we age @body\n?/);
  const said = /@WORLD, the look: (.+)/.exec(pack.section)[1].split(' ');
  assert.ok(said.length > 12 && said.every((w) => worldFor(w)), 'every world that the model is told of is there');
});

test('no two worlds share their paper, and every word can be read in all of them', () => {
  for (const dark of [false, true]) {
    const papers = new Set();
    for (const world of NAMES) {
      const t = makeTheme({ dark, world }), grounds = [t.paper, t.raised, t.card];
      papers.add(t.paper);
      for (const g of grounds) for (const [what, c] of [['ink', t.ink], ['soft', t.soft], ['good', t.good], ['bad', t.bad], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`word ${i}`, t.word(i)])]) assert.ok(contrast(c, g) >= 4.5, `${what} in ${world}${dark ? ', dark' : ''}: ${contrast(c, g).toFixed(2)}`);
      for (let i = 0; i < 8; i++) {
        assert.ok(contrast(t.ink, t.tint(i, 1.35)) >= 4.5, `ink on a tint in ${world}`);
        assert.ok(contrast('#ffffff', t.deep(i)) >= 4.5, `white on ${i} in ${world}`);
      }
      assert.ok(contrast(t.onSolid, t.solid) >= 4.5);
      assert.equal(typeof BACK[world], 'function', `${world} has no place of its own`);
    }
    assert.equal(papers.size, NAMES.length);
  }
});

test('there is a picture for every name, and never a letter or a wrong one', () => {
  for (const name of Object.keys(ICONS)) assert.ok(pics.picFor(name), name);
  for (const [label, pic] of Object.entries({ Water: 'water', 'Fewer taxes': 'coin', Germany: 'flag', 'Magma chamber': 'magma', Antibodies: 'antibody' })) assert.equal(pics.pictureOf(label), pic, label);
  assert.match(pics.pictureOf('Epistemology'), /^solid\d/, 'what has no picture is a plain solid');
  assert.equal(pics.pictureOf('Water', 'fire'), 'water', 'the word itself outweighs a wrong hint');
  assert.equal(pics.heartOf(['What it does', 'How it works'], [], 'body'), null);
  const f = told('Why ideas spread', '# How\nEpistemology -> Ontology: x').frame(0, {});
  assert.ok(!all(f).some((e) => e.t === 'text' && e.v.length === 1 && e.v !== '1' && e.v !== 'x'));
});

test('a figure knows its parts by name, whatever place was given for them', () => {
  assert.ok(Object.keys(FIGURES).length >= 50);
  for (const [name, [w, h, , places]] of Object.entries(FIGURES)) for (const at of Object.values(places)) assert.ok(Math.abs(at[0]) <= w / 2 + 16 && Math.abs(at[1]) <= h / 2 + 16, `${name}: ${at}`);
  assert.equal(nameOf('How a car engine works'), 'engine');
  assert.ok(placeOf('heart', 'Aorta') && placeOf('volcano', 'Magma chamber') && !placeOf('heart', 'Wheel'));
});

test('the lines from names to parts do not cross', () => {
  const s = told('How the heart works', '# parts The heart\nLeft ventricle: a\nAorta: b\nRight ventricle: c\nRight atrium: d\nLeft atrium: e');
  const lines = s.frame(0, {}).scene.items.filter((i) => i.id.startsWith('l:')).map((i) => {
    const p = [...i.els.find((e) => e.t === 'path').d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [i.x + m[1] * (i.k || 1), i.y + m[2] * (i.k || 1)]);
    return [p[0], p.at(-1)];
  });
  assert.equal(lines.length, 5);
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  lines.forEach(([a, b], i) => lines.slice(i + 1).forEach(([c, d]) => assert.ok(side(a, b, c) === side(a, b, d) || side(c, d, a) === side(c, d, b))));
});

const FORMS = `# Paths
Sun -> Leaf: light
Water -> Leaf
Leaf -> Sugar
# steps In order
Light is caught: by the leaf
Water splits
Sugar is built
# cycle Round and round
Spring
Summer
Autumn
Winter
# table Two sorts
: Oak, Pine
Leaves: broad, needles
Winter: bare, green
# cards Three kinds
Moss: small, damp places
Fern: spores, shade
Tree: wood, tall
# kpi One number
3 trillion: Trees on Earth
# timeline Long ago
470 million years: First plants
130 million years: First flowers
Today: 390,000 kinds`;

test('every form fills the stage, stays on it, and differs with the topic', () => {
  const s = told('How plants live', FORMS);
  for (const dark of [false, true]) for (let i = 0; i < s.scenes.length; i++) {
    const from = performance.now(), f = s.frame(i, { dark }), ms = performance.now() - from;
    assert.deepEqual(f.problems, []);
    assert.ok(!/undefined|NaN/.test(f.svg) && f.svg.length < 250e3 && ms < 400, `${s.scenes[i].title}: ${f.svg.length} ${ms}`);
    assert.ok(all(f).some((e) => e.t === 'g'), 'something is drawn');
    for (const it of f.scene.items.filter((q) => !/^(?:back|decor)/.test(q.id))) assert.ok(it.x > -40 && it.x < 1000 && it.y > -40 && it.y < 560, it.id);
  }
  const other = told('How coins are made', FORMS), a = s.frame(1, {}), b = other.frame(1, {});
  assert.notEqual(a.scene.paper, b.scene.paper);
});

test('scenes that share nothing are laid out for themselves, and "Plane" is not a plan', () => {
  const s = told('How planes fly', '# Four forces\nEngine -> Plane: thrust\nWing -> Plane: lift\n# Money\nTicket -> Airline: price');
  assert.ok(!s.frame(1, {}).scene.items.some((i) => i.id === 'n:engine'));
  assert.ok(s.frame(0, {}).scene.items.some((i) => i.id === 'n:plane'));
});

test('a diagram alone is in the world of its topic, but charts and paper stay plain', () => {
  const lines = ['1957: Sputnik', '1961: Gagarin in orbit', '1969: Moon landing'];
  assert.equal(render('timeline Space race', lines, {}).scene.paper, makeTheme({ world: 'space' }).paper);
  assert.equal(render('timeline Space race', lines, { still: true }).scene.paper, '#ffffff');
  assert.equal(render('bar Rockets in space', ['A: 3', 'B: 5'], {}).scene.paper, '#ffffff');
});

test('words of everyday explanations have a picture that suits them', () => {
  const words = 'Hunger,Anger,Horizon,Earn,Einstein,Habit,Evolution,Colony,Census,Clergy,Compiler,Gradient,Backup,Friction,Resistor,Eclipse,Erosion,Penalty,Sprint,Chord,Theorem,Grammar,Median,Witness,Prison'.split(',');
  assert.deepEqual(words.filter((w) => /^solid/.test(pics.pictureOf(w))), []);
  // "The Bastille falls" is not a falling sales chart.
  assert.equal(pics.pictureOf('Robespierre falls', null, 'history'), 'statesman');
  const f = told('Colours', '# table Blue or red\n: Blue, Red\nWavelength: short, long\nScattering: strong, weak').frame(0, {});
  assert.ok(!all(f).some((e) => e.t === 'text' && /^:/.test(e.v)), 'the colon of the heading line is not a word');
});
