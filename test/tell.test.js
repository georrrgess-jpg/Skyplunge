'use strict';
// The screen in words for somebody who can't see it: where they are, what is there in the order it is read, and in pieces.
const test = require('node:test');
const assert = require('node:assert');
const { where, screen, presses, thing, pieces, asks, PIECE } = require('../src/main/easier/tell');
const { Outline } = require('../src/main/outline');
const { everyone } = require('./all-parts');

const at = (name, type, x, y, more = {}) => ({ name, type, x, y, w: 80, h: 24, ...more });

test('one thing: its name, what it is, and how it stands', () => {
  assert.strictEqual(thing(at('Bold', 50000, 0, 0)), '“Bold”, a button.');
  assert.match(thing(at('Remember me', 50002, 0, 0, { on: true })), /^“Remember me”, a tick box, on\.$/);
  assert.match(thing(at('', 50000, 0, 0)), /^It has no name, a button/);
  assert.doesNotMatch(thing(at('Password', 50004, 0, 0, { password: true, value: 'secret' })), /secret/);
});

test('where one is: the program, what is open in it, and the keyboard', () => {
  assert.strictEqual(where({ title: 'Letter - Word', name: 'Word' }, at('Page 1', 50004, 0, 0)), 'You’re in Word: “Letter”. The keyboard is on “Page 1”, a text box.');
  assert.match(where(null), /No window/);
  assert.match(where({ title: 'Untitled' }, null), /can’t tell/);
});

test('a page is told from the top down, a box in front first', () => {
  const o = new Outline([at('Save', 50000, 100, 400), at('File', 50000, 40, 20), at('Your name', 50004, 100, 200, { value: 'Ada' })]);
  const told = screen({ title: 'Form - Chrome', name: 'Google Chrome' }, o).join(' ');
  assert.match(told, /^This is Google Chrome, showing “Form”\./);
  assert.ok(told.indexOf('“File”') < told.indexOf('“Your name”') && told.indexOf('“Your name”') < told.indexOf('“Save”'), told);
  assert.match(told, /which says “Ada”/);
  assert.match(screen({ title: 'Game' }, new Outline([])).join(' '), /doesn’t tell me/);
  assert.match(presses(o).join(' '), /“File”/);
});

test('it comes in pieces one can listen to, and nothing is lost', () => {
  const long = Array.from({ length: 30 }, (_, i) => `This is sentence number ${i + 1} of the page.`), all = pieces(long);
  assert.ok(all.length > 2 && all.every((p) => p.length <= PIECE));
  assert.strictEqual(all.join(' '), long.join(' '));
  assert.strictEqual(pieces([`Buttons: ${'word, '.repeat(200)}end.`]).join(' ').replace(/\s+/g, ' ').length, `Buttons: ${'word, '.repeat(200)}end.`.length);
});

test('the words for it', () => {
  for (const s of ['where am I', 'Bob, where am I?', 'what window is this', 'what has the focus']) assert.strictEqual(asks(s), 'where', s);
  for (const s of ['what’s on my screen', 'describe the screen']) assert.strictEqual(asks(s), 'screen', s);
  assert.strictEqual(asks('what is this?'), 'this');
  for (const s of ['where am I meeting Dana', 'what is this song', 'next', 'what’s on my calendar']) assert.strictEqual(asks(s), null, s);
  assert.strictEqual(asks('next', true), 'next');
});

async function bench(t, describe) {
  const b = await everyone(t), { get } = b.ctx.settings;
  b.ctx.settings.get = (k) => (k === 'describe' ? describe : get(k));
  b.uia.outline = async () => new Outline(Array.from({ length: 40 }, (_, i) => at(`A button with a long name ${i + 1}`, 50000, 100, 40 + i * 30)));
  return b;
}
test('"where am I" is answered here for everybody, "what’s on my screen" only for who can’t see it', async (t) => {
  const b = await bench(t, false);
  const r = await b.route('where am I');
  assert.deepStrictEqual([r.who, /^You’re in Word: “Letter”/.test(r.said)], ['tell', true]);
  assert.strictEqual((await b.route('what’s on my screen')).who, 'agent');
});
test('told in pieces, "next" goes on and "back" goes back', async (t) => {
  const b = await bench(t, true);
  const first = await b.route('what buttons are there');
  assert.match(first.said, /^40 buttons|Say “next” for more/);
  const second = await b.route('next');
  assert.strictEqual(second.who, 'tell');
  assert.notStrictEqual(second.said, first.said);
  assert.strictEqual((await b.route('back')).said, first.said);
  assert.strictEqual((await b.route('what’s on my screen')).who, 'tell');
});
