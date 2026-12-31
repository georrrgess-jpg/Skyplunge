'use strict';
// Dragging, held keys, hovering, setting, typing and nearly right names on awkward screens. The screens are in hands-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cases, play } = require('./hands-world');
const { parseLine } = require('../src/main/parser');

const DONE = ['drag', 'several', 'hover'];
for (const group of DONE) {
  test(`the hands: ${group}`, async (t) => {
    for (const c of cases.filter((k) => k.group === group)) {
      const { res, r } = await play(t, c);
      assert.equal(res, 'hit', `${c.name}: did [${r.log.join(', ')}], set off [${r.hits.join(', ')}], told ${r.told.slice(-900)}`);
    }
  });
}

test('a key that is held is never lost, wherever it is written, and a name with a plus stays a name', () => {
  for (const line of ['click #3 +ctrl', 'click +ctrl #3', 'press #3 +ctrl', 'click +ctrl a.docx', 'click a.docx +ctrl', 'click a.docx with ctrl held', 'click 10 20 +ctrl a.docx', 'click +ctrl 10 20 a.docx', 'drag a.docx to Archive +ctrl', 'drag 10 20 30 40 +ctrl a to b']) assert.deepEqual(parseLine(line).mods, ['ctrl'], line);
  assert.deepEqual(parseLine('double Report +ctrl +shift').mods, ['ctrl', 'shift']);
  for (const name of ['Google +1', 'C++', '+ Add file', 'Work with Windows']) assert.deepEqual(parseLine(`click ${name}`), { op: 'press', names: [name], how: 'click' }, name);
});

test('a drag has two ends, each by position, number or name', () => {
  assert.deepEqual(parseLine('drag 10 20 30 40 Card to Done'), { op: 'drag', x: 10, y: 20, x2: 30, y2: 40, label: 'Card to Done', mods: [] });
  assert.deepEqual(parseLine('drag Letter to landlord.docx to Archive').ways[0], { from: { name: 'Letter to landlord.docx' }, to: { name: 'Archive' } });
  assert.deepEqual(parseLine('drag #3 to #5').ways, [{ from: { id: 3, name: '#3' }, to: { id: 5, name: '#5' } }]);
  assert.deepEqual(parseLine('drag 10 20 to Archive').ways, [{ from: { x: 10, y: 20 }, to: { name: 'Archive' } }]);
  assert.equal(parseLine('drag Paint fence above Buy wood').ways[0].edge, 'above');
  assert.throws(() => parseLine('drag Offer.pdf'), /two ends/);
});

test('the wheel turns over what is named, and a plain direction is still the middle of the window', () => {
  const at = (line) => { const { names, id, amount } = parseLine(line); return [id || names?.[0], amount]; };
  assert.deepEqual(at('scroll in Messages 5'), ['Messages', 5]);
  assert.deepEqual(at('scroll down 5 in the Messages'), ['Messages', 5]);
  assert.deepEqual(at('scroll #4 up 3'), [4, -3]);
  assert.deepEqual(at('scroll down 5'), [undefined, 5]);
  assert.deepEqual(at('scroll in the page'), [undefined, 5]);
});
