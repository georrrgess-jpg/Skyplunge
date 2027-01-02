'use strict';
// What came of his presses: a window that opened behind, a form that reset itself before a search, and a "done" that he only
// repeats although what stood against it still stands.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field } = require('./steady-scene');
const { parseLine } = require('../src/main/parser');
const { behind, openNow } = require('../src/main/steps/behind');
const { saysOpen } = require('../src/main/steps/answer');

const site = (text, items, more = {}) => ({ title: 'Form - Site', url: 'site.example/f', text, items, ...more });

test('a window that opened behind the one in front is told of, each time until he goes there', () => {
  const bob = { input: { listWindows: () => bob.list }, list: [{ id: 1, title: 'Ledger', front: true }, { id: 2, title: 'Mail' }] }, then = openNow(bob);
  assert.equal(behind(bob, then, 'Export'), '');
  bob.list = [...bob.list, { id: 3, title: 'Choose period' }];
  assert.match(behind(bob, then, 'Export'), /“Export” was pressed “Choose period” has opened behind it\. `focus Choose period`/);
  assert.match(behind(bob, openNow(bob), 'Export'), /Choose period/); // pressed once more, it is still there
  bob.list = [{ id: 1, title: 'Ledger' }, { id: 2, title: 'Mail' }, { id: 3, title: 'Choose period', front: true }];
  assert.equal(behind(bob, openNow(bob), 'Year'), '');
});

test('what a form has put back by itself is put in again before a search as before a Save', async () => {
  for (const name of ['Search', 'Find trains', 'Suchen', 'Cerca', 'Buscar']) {
    const page = () => site('Trains', [field('From', { does: (x) => { x.values['p/Day'] = '31/12/2026'; x.version++; } }), field('Day'), button(name, (x) => { x.s.day = x.values['p/Day']; x.go('r'); })]);
    const r = await scene({ ask: 'look for a train on 8 January', start: 'p', state: {}, screens: { p: page, r: (d) => site(`Results for ${d.s.day}`, [], { title: 'Results - Site' }) } }, [`set Day: 08/01/2027\nset From: Bologna\npress From\npress ${name}\nexpect Results\nread`, 'done These are the trains.']);
    assert.equal(r.d.s.day, '08/01/2027', name);
  }
});

test('“changed” said twice beside a Save that was never pressed is said with that', async () => {
  for (const at of ['in view', 'further down']) {
    const many = at === 'in view' ? [] : [...Array(24).keys()].map((i) => ['link', `Topic ${i}`, {}]);
    const r = await scene({ ask: 'change my mobile number to 0700 900 222', start: 'p', state: {}, screens: { p: () => site('Account', [field('Mobile'), ...many, button('Save changes', () => {})]) } }, ['set Mobile: 0700 900 222\ndone It is changed.', 'done It is changed.']);
    assert.match(r.captions.at(-1), /^It is changed\. But “Mobile” was filled in, and “Save changes” is .*not been pressed since/, at);
  }
});

test('“it is open” is held against the screen: a click of which nothing came opens nothing', async () => {
  const page = () => site('Manuals', [['row', 'Model 200, PDF', { y: 200 }], button('Download', () => {}, { y: 260, x: 700 })]);
  const r = await scene({ ask: 'download the manual and open it', start: 'p', state: {}, screens: { p: page } }, ['look', 'click 700 260 Download\ndone The manual is open.', 'done The manual is open.']);
  assert.match(r.told[2] || '', /nothing on the screen has changed since/);
  assert.match(r.captions.at(-1), /^The manual is open\. But I saw nothing happen when I pressed “Download”/);
  for (const s of ['The manual is open.', 'I opened it.', 'I’ve opened the file', 'It’s open now']) assert.ok(saysOpen(s), s);
  for (const s of ['It is not open yet', 'I could not open it', 'The shop opens at nine']) assert.ok(!saysOpen(s), s);
});

test('a name that begins with a number sign is a name, and a number of the list stays one', async () => {
  assert.equal(parseLine('press #51 Taxi 23.40').called, '#51 Taxi 23.40');
  assert.equal(parseLine('press #51').called, undefined);
  const page = (d) => site(`Claims\n${d.s.open || ''}`, ['#51 Taxi 23.40', '#52 Hotel 212.00'].map((n, i) => button(n, (x) => { x.s.open = `Receipt ${n}`; x.version++; }, { y: 200 + i * 60 })));
  const r = await scene({ ask: 'look at the hotel claim', start: 'p', state: {}, screens: { p: page } }, ['press #52 Hotel 212.00\nexpect Receipt #52\nread', 'done It is open.']);
  assert.equal(r.d.s.open, 'Receipt #52 Hotel 212.00');
});
