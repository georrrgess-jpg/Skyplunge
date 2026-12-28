'use strict';
// What the real worker says about a point, on a pretend UI Automation: the letter, the line, the selection, and nothing of a password.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { pretend } = require('./pretend-uia');
const { kindOf, T } = require('../src/main/ring/kinds');

const WIN = { exe: 'winword', title: 'Letter - Word', x: 0, y: 0, w: 1000, h: 1000, scale: 1 };
const under = (x, y, win = WIN) => {
  const live = pretend.live, strings = pretend.strings;
  const r = pretend.ask({ kind: 'under', x, y });
  // What Windows lends has to be given back: only the one request and the walker stay.
  assert.ok(pretend.live - live <= 2, `${pretend.live - live} objects were kept`);
  assert.equal(pretend.strings, strings);
  return { ...r, kind: kindOf({ ...r, win, at: { x, y } }) };
};
const words = 'Dear Ana,\nplease call 020 7946 0958 before May 4, 2027.\nThank you';
const page = (more) => ({ type: T.document, name: 'Letter', x: 400, y: 300, w: 700, h: 400, words, grid: true, from: 0, to: 0, ...more });
const at = (row, letter) => [400 - 350 + letter * 10 + 5, 300 - 200 + row * 20 + 8];

test('the letter that the pointer is on decides', () => {
  pretend.things = [page()];
  const phone = under(...at(1, 16));
  assert.equal(phone.line.text.trim(), 'please call 020 7946 0958 before May 4, 2027.');
  assert.equal(phone.line.at, 16);
  assert.deepEqual([phone.kind.kind, phone.kind.value], ['phone', '020 7946 0958']);
  assert.equal(under(...at(1, 38)).kind.kind, 'date');
  assert.deepEqual([under(...at(1, 3)).kind.kind, under(...at(0, 2)).kind.text], ['text', 'Dear Ana,']);
  assert.equal(under(...at(12, 40)).blank, true, 'far below the text nothing is meant by the nearest letter');
});

test('selected words are what is meant when the pointer is on them', () => {
  const from = words.indexOf('call'), to = words.indexOf('.');
  pretend.things = [page({ from, to })];
  const on = under(...at(1, 30));
  assert.equal(on.onSelection, true);
  assert.deepEqual([on.kind.kind, on.kind.selected, on.kind.text], ['text', true, words.slice(from, to)]);
  assert.equal(under(...at(2, 3)).kind.text, 'Thank you', 'elsewhere the selection is not');
});

test('a link brings its address, a picture its place', () => {
  const link = { type: T.link, name: 'Read more', x: 200, y: 200, w: 100, h: 20, value: 'https://example.com/more' };
  const pic = { type: T.picture, name: 'A boat', x: 600, y: 600, w: 300, h: 200 };
  pretend.things = [link, { type: T.text, name: 'Read more', x: 200, y: 200, w: 90, h: 18, in: link }, pic];
  assert.deepEqual([under(200, 200).kind.kind, under(200, 200).kind.value], ['link', 'https://example.com/more']);
  assert.deepEqual([under(600, 600).kind.kind, under(600, 600).kind.box], ['picture', { x: 450, y: 500, w: 300, h: 200 }]);
});

test('nothing of a password is read, also when only what it is in says that it is one', () => {
  const field = { type: T.edit, name: 'Password', x: 300, y: 300, w: 200, h: 30, password: true, words: 'hunter2', grid: true, value: 'hunter2', onRead: () => assert.fail('it was read') };
  for (const things of [[field], [field, { type: T.text, name: '', x: 300, y: 300, w: 190, h: 20, in: field, words: 'hunter2', grid: true, onRead: field.onRead }]]) {
    pretend.things = things;
    const r = under(300, 300);
    assert.deepEqual([r.password, r.el, r.line, r.kind.kind, r.kind.closed], [true, undefined, undefined, 'window', 'password']);
    assert.ok(!JSON.stringify(r).includes('hunter'));
  }
});
