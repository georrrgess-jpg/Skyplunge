'use strict';
// All listening parts are present. Only intercept the final desktop actions.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

test('ordinary Paint commands stay together across Bob’s full command router', async (t) => {
  const b = await everyone(t), calls = [];
  const result = { ok: true, text: 'Drawn.' };
  b.studio.paintFile = async (c) => (calls.push(['file', c.wish, !!c.free]), result);
  b.studio.inPaint = async (c, o) => (calls.push(['live', c.wish, !!c.free, !!o.here, o.vet]), result);
  b.studio.create = async () => assert.fail('unexpected board drawing');
  b.studio.easel.warm = () => {};
  b.studio.pictures ||= () => ''; // off Windows there is no folder for a picture, and he would draw all of them with the mouse
  for (const [text, expected] of [
    ['Open Paint and draw a red apple', ['file', 'draw a red apple', false]],
    ['Draw a red circle in Paint', ['file', 'draw a red circle', false]],
    ['Open Paint then draw a cat and leave it open unsaved', ['live', 'draw a cat', false, false, true]],
    ['Draw a cat in Paint on the existing canvas', ['live', 'draw a cat', false, true, true]],
    ['Open Paint and draw a dog. No model calls.', ['file', 'draw a dog', true]],
    ['Open Paint and draw a dog. No AI.', ['file', 'draw a dog', true]],
    ['Open Paint and draw a dog. No mouse.', ['file', 'draw a dog', false]],
    ['Open Paint and draw a dog. No saving.', ['live', 'draw a dog', false, false, true]],
    ['Open Paint and draw a dog. No saved files.', ['live', 'draw a dog', false, false, true]],
    ['Open Paint and draw a dog. No, a cat.', ['file', 'draw a cat', false]],
    ['Open Paint and draw a cat, do not save it or use AI', ['live', 'draw a cat', true, false, true]],
    ['Draw a cat in Paint but do not save it or take over my mouse', null],
    ['Draw a cat in Paint, do not save anything to a local Temp path', null],
  ]) {
    for (const spoken of [true, false]) {
      const r = await b.route(text, { spoken });
      assert.equal(r.who, 'art', text);
      assert.ok(!r.all.includes('agent'), text);
      assert.deepEqual(calls.splice(0), expected ? [expected] : [], text);
    }
  }
  assert.deepEqual(b.requests, []);
});
