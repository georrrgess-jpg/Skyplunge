'use strict';
// Bob's own windows take the keyboard only while there is something to type into, and give it back.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('events');
const { letGo, onLeft } = require('../src/main/input/own');

/** As Electron does it on Windows: a window that may no longer have the keyboard puts the one right under it in front. */
function pc(front) {
  const at = { front, win: Object.assign(new EventEmitter(), { focused: true, isFocused: () => at.win.focused, isDestroyed: () => false, setFocusable: (on) => !on && (at.front = 'taskbar') }) };
  return Object.assign(at, { input: { foreground: () => at.front, focusWindow: (id) => (at.front = id) } });
}

test('a window that the user has gone to keeps the keyboard when the text box closes', () => {
  const at = pc('their letter');
  at.win.focused = false;
  letGo(at.input, at.win);
  assert.equal(at.front, 'their letter');
});

test('and a text box that Bob closes gives it back to where it came from', () => {
  const at = pc('Bob');
  letGo(at.input, at.win, 'their letter');
  assert.equal(at.front, 'their letter');
  const none = pc('Bob');
  letGo(none.input, none.win);
  assert.equal(none.front, 'taskbar', 'and never to itself, when nobody knows where it came from');
});

test('a window is left once Windows knows for what, and not when the keyboard is back at once', async () => {
  const at = pc(0), left = [];
  onLeft(at.win, () => left.push(at.front));
  at.win.focused = false;
  at.win.emit('blur');
  at.front = 'their letter';
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(left, ['their letter']);
  at.win.emit('blur');
  at.win.focused = true;
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(left.length, 1);
});
