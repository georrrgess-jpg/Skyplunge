'use strict';
// What a design with somebody else's words in it could do past Bob's check: hide an address in the CSS, so that a finished
// SVG fetches something wherever it is opened, or keep Bob busy for ever. Each of these got through once.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, cssFaults } = require('../src/main/craft/picture/page');
const { allowed } = require('../src/main/craft/picture/files');

const FAR = 'url(//example.invalid/x)';
const refused = (source, name) => assert.ok(read(source).wrong.some((s) => /url\(\) may only point/.test(s)), name);

test('no address gets past the check of the CSS', () => {
  for (const [name, css] of Object.entries({
    'a comment that begins within a text': `a{content:"/*";background:${FAR};quotes:"*/"}`,
    'a text that a form feed ends': `a{content:"\f;background:${FAR};quotes:"}`,
    'a text that a carriage return ends': `a{content:"\r;background:${FAR};quotes:"}`,
    'a text over two lines': `a{content:"\\\n";background:${FAR};quotes:"x"}`,
    'a comment that begins within an address': `a{mask:url(/*);background:${FAR};mask:*/#m)}`,
  })) {
    refused(`<style>${css}</style><page>x</page>`, name);
    assert.ok(cssFaults(css, 'x').length, name);
  }
  refused(`<style>a{} /*</style><style>" */ a{background:${FAR}} /* " */</style><page>x</page>`, 'a comment from one style to the next');
});

test('a colour of a page or of a shape is no address', () => {
  refused(`<page ground="${FAR}">x</page>`, 'page');
  refused(`<page>x<shape name="blob" fill="${FAR}"></shape></page>`, 'shape');
});

test('what is allowed in CSS still is', () => {
  const css = '/* it\'s "fine" */ .a{mask:url(#m);clip-path:url( "#c" );content:"url(http://x) /* no comment */";color:rgb(1 2 3/.5);width:calc(3cqw + (1px*2))} @media (min-width:1px){.b::after{content:\'\\201c\'}}';
  assert.deepEqual(cssFaults(css, 'x'), []);
  const out = read(`<style>${css}</style><page>x</page>`);
  assert.deepEqual(out.wrong, []);
  assert.match(out.css, /no comment/);
  assert.doesNotMatch(out.css, /fine/);
});

test('a design or a path that is made to be slow is read in a moment', () => {
  const quick = (name, f) => { const from = Date.now(); f(); assert.ok(Date.now() - from < 1500, `${name}: ${Date.now() - from} ms`); };
  quick('a tag that never ends', () => read(`<page><p${' a=b/'.repeat(26)}"</page>`));
  quick('a long word in CSS', () => cssFaults('KEY'.repeat(40000), 'x'));
  quick('a path of slashes', () => allowed(`/a${'/'.repeat(60000)}x`));
  assert.equal(read('<page><img src=/tmp/a.png/><br/><p class=a/b title=c >x</p></page>').images.length, 1);
});
