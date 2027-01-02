'use strict';
// A new window in words instead of a picture: a small one is told, and a page with more things than fit in is not waited for.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { inWords } = require('../src/main/worded');

const TEXT = 'The order is on its way and will be there on Monday. '.repeat(5);
function window(count, readMs) {
  const items = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Link ${i}`, type: 50000 }));
  return {
    wish: 'press Go', front: () => ({ id: 7, exe: 'notes', title: 'Orders' }),
    input: { foreground: () => 7, foregroundTitle: () => 'Orders' },
    uia: { slow: () => false, outline: async () => ({ items, text: () => `Things:\n${items.slice(0, 9).map((i) => `${i.id} ${i.name} 10,10`).join('\n')}` }), text: () => new Promise((r) => setTimeout(r, readMs, TEXT)) },
  };
}

test('a small window is told in words, with what stands in it', async () => {
  const said = await inWords(window(12, 20), {});
  assert.match(said, /No picture this time but “Orders” in words/);
  assert.match(said, /Link 3[\s\S]*on its way/);
});

test('with a list that is full, nobody waits for the text of the page', async () => {
  const from = Date.now();
  assert.equal(await inWords(window(120, 10000), {}), '');
  assert.ok(Date.now() - from < 150, `${Date.now() - from} ms`);
});
