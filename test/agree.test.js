'use strict';
// Whether a label and what is there go together, and Bob's own windows that let a click through. The clicks themselves are in precise-harder.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { named, stands, near } = require('../src/main/agree');
const under = require('../src/main/parts/under');

test('a label is held against a name, and what turns its meaning round is no part of it', () => {
  const how = (label, name) => stands(label, name);
  for (const [label, name] of [['Save', 'Save'], ['Save button', 'Save'], ['gear icon', 'Settings'], ['Save', 'Speichern'], ['Delete', 'Löschen'], ['Close', 'Schließen']]) assert.equal(how(label, name), 'same', `${label}/${name}`);
  for (const [label, name] of [['Save', 'Don’t save'], ['Save', 'Cancel'], ['Invoice 3', 'Delete Invoice 3'], ['Continue', 'Close'], ['Archive', 'Delete'], ['trash icon', 'Archive'], ['Contact support', 'Go home'], ['Next', 'Back'], ['Accept', 'Decline'], ['Zoom in', 'Zoom out'], ['Sort', 'Delete']]) assert.equal(how(label, name), 'other', `${label}/${name}`);
  for (const [label, name] of [['first result', 'Bread recipes from around the world'], ['the red button', 'Join'], ['', 'Join'], ['Save', ''], ['Compose', 'New mail'], ['Country', 'Germany'], ['Reject cookies', 'Decline optional']]) assert.equal(how(label, name), 'open', `${label}/${name}`);
  assert.equal(how('Contiune', 'Continue'), 'part');
  assert.equal(how('dismiss', 'Got it'), 'part');
  assert.equal(named('Save', 'Save as'), 1);
  assert.equal(named('Mail', 'Delete mail'), 0); // that does more than the label says
  assert.ok(near('recipe', 'recipes') && near('Contiune', 'Continue') && !near('save', 'send') && !near('page', 'pane'));
});

test('a window of Bob’s own lets a click through for a moment, and is as it wants to be after that', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const input = Object.assign(new EventEmitter(), { ownAt: (x) => (x < 100 ? 7n : 0) }), set = [];
  const win = (id, name) => ({ isDestroyed: () => false, isVisible: () => true, getNativeWindowHandle: () => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(id)); return b; }, setIgnoreMouseEvents: (...how) => set.push([name, ...how]) });
  const mine = win(7, 'card'), other = win(8, 'bar');
  under({ input, windows: () => [other, mine] });
  input.emit('under', { x: 500, y: 5 });
  assert.deepEqual(set, []);
  input.emit('under', { x: 5, y: 5 });
  input.emit('under', { x: 5, y: 5 }); // only once
  assert.deepEqual(set, [['card', true]]);
  mine.setIgnoreMouseEvents(true, { forward: true }); // it wants that itself meanwhile
  assert.equal(set.length, 1);
  t.mock.timers.tick(1000);
  assert.deepEqual(set, [['card', true], ['card', true, { forward: true }]]);
  mine.setIgnoreMouseEvents(false);
  assert.deepEqual(set.at(-1), ['card', false]);
});
