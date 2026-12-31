'use strict';
// Decks that fill their slides and vary: larger words where little is said, another composition for the second slide of a kind,
// no place for a picture left empty, a side lifted out only when they say which, and movement that PowerPoint can play.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, check, filled } = require('../src/main/craft/slides/deck');
const { WAYS } = require('../src/main/craft/slides/ways');
const { THEMES } = require('../src/main/craft/slides/themes');
const { pptx } = require('../src/main/craft/slides/pptx');
const { set } = require('../src/main/craft/slides/print');
const { open: unzip } = require('../src/main/library/zip');
const { measure } = require('../src/main/critic/measures/slides');
const { instead } = require('../src/main/craft/pictures');
const tool = require('../src/main/craft/tools/slides');

const LONG = 'a sentence that says a little more';
const SLIDES = {
  steps: (n) => `== steps\ntitle: It goes in steps\n${Array.from({ length: n }, (_, i) => `- Step ${i + 1} | ${LONG}`).join('\n')}`,
  figures: (n) => `== figures\ntitle: The figures speak\n${['50,000', '75 %', '€2.4 m', '6'].slice(0, n).map((v) => `- ${v} | ${LONG}`).join('\n')}`,
  points: (n) => `== points\ntitle: The points are these\n${Array.from({ length: n }, (_, i) => `- Point ${i + 1} | ${LONG}`).join('\n')}`,
  compare: () => `== compare\ntitle: Both have their side\n# Town\n- Loud at night\n- Near to work\n- Shops at the door\n# Country\n- Quiet at night\n- Far from work\n- A garden behind the house`,
  columns: (n) => `== columns\ntitle: Things of one kind\n${['Food | leaf', 'Company | people', 'Time | clock'].slice(0, n).map((h) => `# ${h}\n${LONG}`).join('\n')}`,
};
const deck = (theme, ...slides) => build(`theme: ${theme}\n\n${slides.join('\n\n')}`);
const sound = (s, what) => {
  assert.ok(!s.all.some((e) => e.over && e.role !== 'mark'), `${what}: words that do not fit`);
  for (const e of s.all) if (e.w !== undefined) assert.ok(e.x >= -1 && e.y >= -1 && e.x + e.w <= s.W + 1 && e.y + e.h <= s.H + 1, `${what}: over the edge`);
};

test('every composition is sound in every theme, and fills the slide', () => {
  for (const theme of Object.keys(THEMES)) for (const [layout, make] of Object.entries(SLIDES)) for (const n of [2, 3, 4]) {
    if ((layout === 'steps' && n < 3) || (layout === 'columns' && n > 3)) continue;
    const { slides } = deck(theme, make(n), make(n), make(n));
    slides.forEach((s) => { sound(s, `${theme} ${layout} ${n} ${s.way}`); if (n > 2) assert.ok(filled(s) > 0.42, `${theme} ${layout} ${n} ${s.way}: ${filled(s).toFixed(2)}`); });
  }
});

test('the second slide of a kind looks different from the first, and the same deck looks the same every time', () => {
  for (const [layout, make] of Object.entries(SLIDES)) {
    const ways = () => deck('forest', make(3), make(3)).slides.map((s) => s.way);
    assert.notEqual(ways()[0], ways()[1], layout);
    assert.deepEqual(ways(), ways(), layout);
    assert.ok(WAYS[layout]);
  }
});

test('little text becomes larger, much text does not, and titles never do', () => {
  const size = (t) => { const s = deck('slate', `== timeline\ntitle: How it went\n${t}`).slides[0]; return { text: Math.min(...s.all.filter((e) => e.role === 'text').map((e) => e.size)), title: s.all.find((e) => e.role === 'title').size }; };
  const few = size('- 2019 | Start | small\n- 2021 | Growth | more\n- 2023 | Move | far'), many = size(Array.from({ length: 6 }, (_, i) => `- 201${i} | A longer heading here | ${LONG} ${LONG} ${LONG}`).join('\n'));
  assert.ok(few.text > 19 && many.text <= 19, `${few.text} ${many.text}`);
  assert.equal(few.title, many.title);
});

test('no side of a comparison is lifted out unless they say which', () => {
  const fills = (more) => { const s = build(`theme: slate\n\n${SLIDES.compare()}${more}`).slides[0]; return new Set(s.all.filter((e) => e.role === 'card').map((e) => e.fill.hex)).size; };
  assert.ok(fills('') <= 1);
});

test('a line names its ends with the decimals that they need', () => {
  const xml = unzip(pptx(build('theme: slate\n\n== chart\ntitle: It halves\nkind: line\n| h | mg\n| 0 | 100\n| 5 | 50\n| 10 | 25\n| 15 | 12.5\nsource: x'))).text('ppt/charts/chart1.xml');
  const labels = [...xml.matchAll(/<c:dLbl>.*?formatCode="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(labels.some((f) => !/\.0/.test(f)) && labels.some((f) => /\.0/.test(f)), labels.join(' '));
});

test('movement: soft by itself, parts one after another when wanted, and only shapes that are there', () => {
  const of = (motion, body = SLIDES.steps(3)) => { const z = unzip(pptx(build(`theme: slate\n${motion && `motion: ${motion}`}\n\n== cover\ntitle: A\n\n${body}`))); return z.text('ppt/slides/slide2.xml'); };
  assert.match(of(''), /<p:transition/);
  assert.doesNotMatch(of(''), /<p:timing/);
  assert.doesNotMatch(of('none'), /<p:transition|<p:timing/);
  for (const kind of ['build', 'press']) for (const body of [...Object.values(SLIDES).map((f) => f(3)), '== tree\ntitle: Who does what\n- Head | leads\n  - Left | one\n  - Right | two', '== chart\ntitle: A chart\n| a | b\n| x | 1\n| y | 2\nsource: s']) {
    const xml = of(kind, body), ids = new Set([...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1])), moved = [...xml.matchAll(/spid="(\d+)"/g)].map((m) => m[1]), steps = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(moved.length && moved.every((id) => ids.has(id)), body.slice(0, 20));
    assert.deepEqual(steps, steps.map((_, i) => i + 1));
    assert.equal(/nodeType="clickEffect"/.test(xml), kind === 'press');
    assert.ok(!/id="@"/.test(xml));
  }
  assert.match(check('motion: wild\n\n== cover\ntitle: A').join(), /motion/);
});

test('a place for a photograph gets one with its author, or a drawing, and their own team keeps its place', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-ways-')), before = set.printer;
  t.after(() => { set.printer = before; fs.rmSync(dir, { recursive: true, force: true }); });
  const draw = async (_, to) => fs.writeFileSync(to, 'x');
  set.printer = { pdf: draw, png: draw };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), asked = [];
  const hit = { title: 'Fox', author: 'A. Writer', licence: 'CC BY 4.0', w: 2000, h: 1300, page: 'https://example.org/1', small: 's', large: 'l', by: 'x' };
  const ctx = { settings: { get: () => undefined }, parts: { refs: { inside: { finder: { find: async () => ({ list: [hit] }) }, pictures: { get: async () => `data:image/png;base64,${png.toString('base64')}` } } } } };
  const source = 'theme: slate\n\n== points\ntitle: The fox comes to town\n- By night\n- For food\npicture: red fox in snow\n\n== points\ntitle: Who we are\n- Ana\n- Tom\npicture: our team at the market';
  const made = await tool.make({ source, title: 'Fox', dir, request: 'slides about foxes', ready: { ctx }, ask: async (q, o) => { asked.push([q, o.key]); return true; } });
  assert.equal(asked.length, 1);
  assert.equal(asked[0][1], 'photos');
  const [fox, team] = made.deck.slides;
  assert.ok(fox.all.some((e) => e.t === 'picture') && fox.all.some((e) => e.role === 'credit' && e.t === 'text' && /A\. Writer/.test(e.paras[0].runs[0].text)));
  assert.ok(team.all.some((e) => e.t === 'place'));
  assert.match(made.notes.join(), /photo of your own/);
  assert.deepEqual(measure({ request: 'slides about foxes', source, made }).filter((f) => f.grave), []);
  const none = await tool.make({ source, title: 'Fox', dir, request: '', ready: {}, ask: async () => false });
  assert.match(none.tells.join(), /drawing/);
});

test('a drawing never shows another thing than the words say', () => {
  assert.equal(instead('a bowl of pho with herbs'), null);
  assert.ok(instead('a bowl of fruit') && instead('a lighthouse at night') && instead('red fox in the snow'));
});

test('a deck with half-empty slides is told so', () => {
  assert.match(measure({ request: '', source: 'theme: slate\n\n== timeline\ntitle: Three words are not much of a slide\n- 1 | a\n- 2 | b\n- 3 | c' }).map((f) => f.what).join('\n'), /half of the slide is empty/);
});
