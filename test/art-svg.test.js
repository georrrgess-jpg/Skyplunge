'use strict';
// Drawings written by a model are untrusted: nothing but plain shapes may pass.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanSvg } = require('../src/main/art/clean-svg');

const wrap = (inside, attrs = 'viewBox="0 0 100 100"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inside}</svg>`;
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
