'use strict';
// "Close that tab, no, the other one" among several: one tab is meant, and never all the rest of them.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { here } = require('../src/main/sense/covers');
const { understand } = require('../src/main/desk/phrases');
const { Desk } = require('../src/main/desk/doer');

test('“the other tab” closes one tab when there are two, and none by a guess when there are more', async () => {
  const told = async (said, tabs) => {
    const closed = [];
    const desk = Object.assign(Object.create(Desk.prototype), { monitors: { list: () => [] }, tabs: { here: () => ({}), strip: async () => Array(tabs).fill({}), others: async () => closed.push(tabs - 1) } });
    const { answer } = await desk.run(understand(said, {}));
    return [answer, closed];
  };
  // However they came to say it.
  const [meant] = here('close that tab, no the other one', (p) => understand(p, {}) && p) || ['close the other tab'];
  assert.match((await told(meant, 5))[0], /Which one/);
  assert.deepEqual((await told(meant, 5))[1], []);
  assert.deepEqual((await told(meant, 2))[1], [1]);
  const [line, closed] = await told('close the other tab', 5);
  assert.match(line, /Which one/);
  assert.deepEqual(closed, []);
  assert.deepEqual((await told('close the other tab', 2))[1], [1]);
  for (const said of ['close all other tabs', 'close the other tabs', 'close every other tab']) assert.deepEqual((await told(said, 5))[1], [4], said);
});
