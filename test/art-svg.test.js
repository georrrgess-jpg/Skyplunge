'use strict';
// Drawings written by a model are untrusted: nothing but plain shapes may pass.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanSvg } = require('../src/main/art/clean-svg');
const tool = require('./access-checks').playwright();

const wrap = (inside, attrs = 'viewBox="0 0 100 100"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inside}</svg>`;
/** What Bob draws himself: pictures for covers, and drawings among words, for the light and the dark look. */
function* ownDrawings() {
  const { subject, figure } = require('../src/main/learn/look'), { NAMES } = require('../src/main/drawing/pics');
  for (const name of [...NAMES, 'French verbs', 'The Roman empire']) for (const [look, svg] of Object.entries(subject(name).art)) yield [`${name}, ${look}`, svg];
  const LINES = {
    flow: ['Order "1" -> In stock?', 'In stock? -> Make it: yes & now', 'In stock? -> Say sorry: <no>'], tree: ['Cell', '  Nucleus', '  Wall'], cycle: ['Rain', 'River', 'Sea', 'Cloud'], timeline: ['1914: War', '1918: Peace'], venn: ['Cats: purr', 'Dogs: bark', 'Both: fur'],
    bar: ['Jan: 3', 'Feb: 5', 'Mar: 9'], line: ['Jan: 3', 'Feb: 5', 'Mar: 9'], pie: ['Rent: 50', 'Food: 30', 'Fun: 20'], plot: ['y = x^2', 'y = 2x + 1'], sankey: ['Sun -> Plant: 5', 'Plant -> Deer: 3'], formula: ['E = m c^2', 'E: energy', 'm: mass'], heat: ['A: 1, 2, 3', 'B: 3, 2, 1'],
  };
  for (const [kind, lines] of Object.entries(LINES)) {
    const f = figure({ kind, title: 'A “title” & <more>', lines });
    assert.ok(f, kind);
    yield [kind, f.light];
    yield [`${kind}, dark`, f.dark];
  }
}
const BAD = /script|onload|onclick|onerror|onbegin|javascript|foreignObject|http:\/\/(?!www\.w3\.org)|https:|data:|<image|<iframe|<style|<a[\s>]|@import|expression|<animate|<set|<!|file:|ftp:|\\\\/i;

const ATTACKS = {
  script: '<script>alert(1)</script><rect width="1" height="1"/>',
  'script in capitals': '<SCRIPT>alert(1)</SCRIPT>',
  'script in another namespace': '<svg:script>alert(1)</svg:script>',
  'nested script': '<scr<script>x</script>ipt>alert(1)</script>',
  'script in cdata': '<![CDATA[<script>alert(1)</script>]]>',
  'event attribute': '<rect width="9" height="9" onclick="alert(1)" onload=\'alert(2)\'/>',
  'event attribute without quotes': '<rect onload=alert(1) width=9/>',
  'event after a slash': '<rect/onclick=alert(1)>',
  'event on the svg itself': '',
  foreignObject: '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><iframe src="https://x.example"></iframe></body></foreignObject>',
  'remote image': '<image href="https://x.example/a.png" width="9" height="9"/>',
  'data image': '<image xlink:href="data:image/svg+xml;base64,AAAA"/>',
  'remote use': '<use href="https://x.example/a.svg#a"/>',
  'data use': '<use xlink:href="data:image/svg+xml,&lt;svg id=\'a\'/&gt;#a"/>',
  link: '<a href="javascript:alert(1)"><rect width="9" height="9"/></a>',
  'link in disguise': '<a xlink:href="java&#115;cript:alert(1)"><text>x</text></a>',
  'style element': '<style>@import url(https://x.example/a.css); rect{fill:url(https://x.example)}</style>',
  'css url': '<rect style="fill:url(https://x.example/a)" width="9" height="9"/>',
  'css url in an attribute': '<rect fill="url(https://x.example/a#b)" width="9"/>',
  'css url with a coded letter': '<rect fill="u&#114;l(https://x.example/a)" width="9"/>',
  'css escape': '<rect style="fill:\\75rl(https://x.example)" width="9"/>',
  'remote filter': '<rect filter="url(https://x.example/f.svg#f)" width="9"/>',
  feImage: '<filter id="f"><feImage href="https://x.example/a.png"/></filter>',
  animation: '<rect width="9"><animate attributeName="href" to="javascript:alert(1)"/></rect>',
  set: '<set attributeName="onmouseover" to="alert(1)"/>',
  'doctype and entities': '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><text>&x;</text>',
  'processing instruction': '<?xml-stylesheet href="https://x.example/a.css"?>',
  'handler inside text': '<text>&lt;script&gt;alert(1)&lt;/script&gt;</text>'.replace(/script/g, 'b'),
  'font from afar': '<text font-family="url(https://x.example)">x</text>',
  'comment trick': '<!--><script>alert(1)</script>-->',
  'broken quotes': '<rect width="9" title="x onload=alert(1)><script>alert(1)</script>"/>',
  'prototype names': '<constructor/><__proto__/><rect constructor="1" __proto__="2" width="9"/>',
};

test('nothing dangerous passes, whatever it is dressed as', () => {
  for (const [name, inside] of Object.entries(ATTACKS)) {
    const r = cleanSvg(name === 'event on the svg itself' ? wrap('<rect width="5" height="5"/>', 'onload="alert(1)" viewBox="0 0 9 9"') : wrap(inside));
    assert.ok(r, name);
    assert.doesNotMatch(r.svg, BAD, `${name}: ${r.svg}`);
    if (name !== 'handler inside text') assert.doesNotMatch(r.svg, /alert/, name); // as words in a text it is harmless
  }
});

test('a drawing keeps its shapes, gradients, filters, letters and copies', () => {
  const art = wrap(`<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff8"/><stop offset="100%" style="stop-color:rgb(255, 80, 0);stop-opacity:.5"/></linearGradient><filter id="s"><feGaussianBlur stdDeviation="3"/></filter><g id="t"><path d="M0 0L10 20Z"/></g></defs>
    <rect width="100" height="100" fill="url(#a)"/><circle cx="50" cy="40" r="10" fill="gold" filter="url(#s)"/><use href="#t" x="20"/><text x="5" y="90" font-size="12" text-anchor="middle">Hi &amp; bye</text>`);
  const r = cleanSvg(`Here you go:\n\`\`\`svg\n${art}\n\`\`\``);
  for (const part of ['linearGradient id="a"', 'stop-color="rgb(255, 80, 0)"', 'stop-opacity=".5"', 'fill="url(#a)"', 'filter="url(#s)"', '<feGaussianBlur stdDeviation="3"/>', '<use href="#t" x="20"/>', 'Hi &amp; bye', 'd="M0 0L10 20Z"']) assert.ok(r.svg.includes(part), part);
  assert.deepEqual(r.dropped, []);
  assert.deepEqual([r.width, r.height], [1536, 1536]);
});

test('no giant pictures, no bombs, no nonsense', () => {
  const r = cleanSvg('<svg viewBox="0 0 90000000 1" width="90000000" height="1"><rect width="1" height="1"/></svg>');
  assert.ok(r.width <= 1536 && r.height <= 1536);
  const bomb = ['<g id="b0"><rect width="1" height="1"/></g>'];
  for (let i = 1; i < 12; i++) bomb.push(`<g id="b${i}">${`<use href="#b${i - 1}"/>`.repeat(12)}</g>`);
  assert.equal(cleanSvg(wrap(`${bomb.join('')}<use href="#b11"/>`)), null);
  assert.equal(cleanSvg(wrap('<g id="a"><use href="#a"/></g>')), null, 'itself inside itself');
  assert.equal(cleanSvg('I cannot draw that.'), null);
  assert.equal(cleanSvg(''), null);
  const t0 = Date.now();
  cleanSvg(`<svg ${'a '.repeat(150000)}`);
  cleanSvg(`<svg>${'<g '.repeat(100000)}`);
  assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms for hostile text`);
  // Left open, it is still closed properly.
  assert.match(cleanSvg('<svg viewBox="0 0 9 9"><g><circle r="3"').svg, /<\/g><\/svg>$/);
});

test('a drawing cannot keep the computer busy by copying itself, whatever does the copying', () => {
  const rows = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join('');
  const BOMBS = {
    'the whole drawing inside itself': cleanSvg('<svg id="all" viewBox="0 0 9 9"><use href="#all"/></svg>'),
    'copies of a copy': cleanSvg(wrap(`<g id="b0"><rect width="1" height="1"/></g>${rows(12, (i) => `<use id="u${i}" href="#b${i}"/><g id="b${i + 1}">${`<use href="#u${i}"/>`.repeat(12)}</g>`)}`)),
    'patterns filled with patterns': cleanSvg(wrap(`<defs><pattern id="p0" width="1" height="1"><rect width="1" height="1"/></pattern>${rows(9, (i) => `<pattern id="p${i + 1}" width="1" height="1">${`<rect width="1" height="1" fill="url(#p${i})"/>`.repeat(12)}</pattern>`)}</defs><rect width="9" height="9" fill="url(#p9)"/>`)),
    'masks behind masks': cleanSvg(wrap(`<mask id="m0"><rect width="1" height="1"/></mask>${rows(9, (i) => `<mask id="m${i + 1}">${`<rect width="1" height="1" mask="url(#m${i})"/>`.repeat(12)}</mask>`)}`)),
    'one long line, copied over and over': cleanSvg(wrap(`<path id="l" d="M0 0${'L9 9'.repeat(14000)}"/><g id="g">${'<use href="#l"/>'.repeat(30)}</g>${'<use href="#g"/>'.repeat(30)}`)),
  };
  for (const [name, got] of Object.entries(BOMBS)) assert.equal(got, null, name);
  // A row of trees, each of a few copies, is what copies are there for.
  assert.ok(cleanSvg(wrap(`<g id="leaf"><path d="M0 0L1 2Z"/></g><g id="tree">${'<use href="#leaf"/>'.repeat(20)}</g><g id="row">${'<use href="#tree"/>'.repeat(10)}</g><use href="#row"/><use href="#row" y="20"/>`)));
});

test('filters stay within what a drawing needs, and ordinary ones as they are', () => {
  const r = cleanSvg(wrap('<filter id="f" x="-90000%" width="900000%" height="40"><feGaussianBlur stdDeviation="99999 5"/><feMorphology operator="dilate" radius="5000"/><feTurbulence baseFrequency="1e9" numOctaves="40"/><feDisplacementMap in="SourceGraphic" scale="1e8"/></filter>'));
  for (const part of ['x="-500%"', 'width="500%"', 'height="5"', 'stdDeviation="25 5"', 'radius="5"', 'baseFrequency="10"', 'scale="100"']) assert.ok(r.svg.includes(part), `${part}: ${r.svg}`);
  assert.doesNotMatch(r.svg, /numOctaves/);
  const usual = '<filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="4" stdDeviation="3.50" flood-color="#000" flood-opacity=".3"/></filter><filter id="t" x="-.1" width="1.2"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.4" numOctaves="3"/><feDisplacementMap in="SourceGraphic" scale="12"/></filter>';
  assert.ok(cleanSvg(wrap(usual)).svg.includes(usual));
});

test('every drawing that Bob makes himself passes unchanged, whichever window or paper it is for', () => {
  const same = (svg, name) => {
    const got = cleanSvg(svg, { asIs: true }), bare = (s) => s.replace(/ xmlns(?::xlink)?="[^"]*"/g, '');
    assert.deepEqual(got?.dropped, [], name);
    assert.equal(bare(got.svg), bare(svg), name);
  };
  for (const [name, svg] of ownDrawings()) same(svg, name);
});

test('what stands in a diagram cannot leave the place it was written into', () => {
  const { toSvg } = require('../src/main/drawing/scene'), bad = '"/><script>alert(1)</script><rect x="';
  const svg = toSvg({ w: 9, h: 9, paper: bad, fills: { [bad]: { stops: [bad, [bad, bad]], x1: bad, y1: 0, x2: 1, y2: 0 }, round: { stops: [bad, bad], cx: bad, cy: 0, r: 1 } }, items: [{ id: 'a', x: 1, y: bad, turn: bad, dim: bad, els: [
    { t: 'rect', x: bad, y: 0, w: 1, h: 1, fill: bad, stroke: bad, sw: bad, dash: bad, o: bad }, { t: 'path', d: bad, k: [bad, 1, 1] }, { t: 'circle', x: bad, y: 0, r: 1 }, { t: 'image', x: bad, y: 0, w: 1, h: 1, href: bad },
    { t: 'text', x: bad, y: 0, s: 1, b: bad, a: bad, v: bad }, { t: 'g', x: bad, y: 0, k: bad, turn: bad, o: bad, clip: bad, els: [] },
  ] }] });
  assert.doesNotMatch(svg, /<script|"\/><rect x="">/);
});

test('a window takes in the same of a drawing as the text cleaner, and nothing that is not on the list', { skip: tool ? false : 'Playwright is not installed: npm install -g playwright' }, async () => {
  const browser = await tool.chromium.launch(), page = await browser.newPage(), asked = [];
  try {
    page.on('request', (r) => asked.push(r.url()));
    await page.goto('about:blank');
    const rules = `data:text/javascript;base64,${require('node:fs').readFileSync(require.resolve('../src/renderer/svg-rules.js')).toString('base64')}`;
    const taken = (list) => page.evaluate(async ({ rules, list }) => {
      const { drawingFrom } = await import(rules);
      // Written down by hand, in the order in which the attributes were set, to compare it with the text.
      const tell = (n) => (n.nodeType === 3 ? n.data : `<${n.localName}${[...n.attributes].map((a) => ` ${a.name}=[${a.value}]`).join('')}>${[...n.childNodes].map(tell).join('')}</>`);
      const parse = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      const plain = (el) => { for (const e of [el, ...el.querySelectorAll('*')]) for (const a of [...e.attributes]) if (/^xmlns/.test(a.name)) e.removeAttribute(a.name); return el; };
      return list.map(([given, cleaned]) => { const el = drawingFrom(given); if (el) document.body.append(el); return [el && tell(el), cleaned && tell(plain(parse(cleaned)))]; });
    }, { rules, list });
    const own = [...ownDrawings()].filter((_, i) => i % 5 === 0), pairs = await taken(own.map(([, svg]) => [svg, cleanSvg(svg, { asIs: true }).svg]));
    pairs.forEach(([window, text], i) => assert.equal(window, text, own[i][0]));
    const list = [...Object.values(ATTACKS).map((x) => wrap(x)), '<svg xmlns="http://www.w3.org/2000/svg" id="a" viewBox="0 0 9 9"><use href="#a"/></svg>', wrap('<rect class="modal" style="position:fixed;fill:red" width="9" height="9"/><h:div xmlns:h="http://www.w3.org/1999/xhtml">x</h:div>')];
    const got = (await taken(list.map((x) => [x, '']))).map(([x]) => x || '');
    for (const [i, x] of got.entries()) assert.doesNotMatch(x, BAD, list[i]);
    assert.match(got.at(-1), /<rect fill=\[red\] width=\[9\] height=\[9\]><\/>/, 'what is plain in it stays');
    assert.deepEqual(asked.filter((u) => !/^(?:about|data):/.test(u)), [], 'and nothing was fetched');
  } finally {
    await browser.close();
  }
});
