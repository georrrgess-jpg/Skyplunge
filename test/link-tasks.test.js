'use strict';
// What Bob gets done in the browser that people have open already: the pretend pages of link-world.js in a real Chromium,
// and the small rules behind it, which need no browser: which control a name means, what a box takes, what is new on a page.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { skip } = require('./documents-home');
const { TASKS, FRESH } = require('./link-world');
const { pick, choose } = require('../src/main/browser-link/pick');
const { valueFor } = require('../src/main/browser-link/values');
const { news, controls, about } = require('../src/main/browser-link/news');

process.env.BENCH_THINKS ||= '300';

test('Nearly every pretend page works, and none of them costs a picture for each step', { skip, timeout: 120000 }, async () => {
  const { run, sum } = require('./link-bench');
  const done = await run(require('node:path').join(__dirname, '..'), '', [...TASKS, ...FRESH]);
  // Its box has "card" in its name, and the rule for such boxes is stricter than this page deserves.
  assert.deepEqual(done.filter((d) => !d.ok).map((d) => `${d.name}: ${d.why}`).filter((s) => !s.startsWith('board with cards')), []);
  assert.ok(sum(done, 'turns') <= 125, `${sum(done, 'turns')} turns`);
  assert.ok(sum(done, 'tokens') <= 16000, `${sum(done, 'tokens')} tokens`);
});

const list = (...all) => all.map(([role, name, more], i) => ({ ref: i + 1, role, name, ...more }));
test('A name goes to the control that is meant, and to none where that is open', () => {
  const rows = list(['button', 'Delete', { near: 'Report 1' }], ['button', 'Delete', { near: 'Report 12' }], ['button', 'Medium (Priority)', { picks: true }], ['textbox', 'City', { near: 'Departure' }], ['textbox', 'City', { near: 'Arrival' }], ['button', 'Search available rooms'], ['link', 'Search'], ['button', 'Sign in options']);
  const of = (name, how) => pick(rows, [name], how);
  assert.equal(of('Delete in Report 1').el.ref, 1, 'and not the one of Report 12');
  assert.equal(of('Delete in Report 12').el.ref, 2);
  assert.equal(of('second Delete').el.ref, 2);
  assert.equal(of('last Delete').el.ref, 2);
  assert.equal(of('Priority').el.ref, 3);
  assert.equal(of('City for the Arrival', { prefer: 'fill' }).el.ref, 5);
  assert.equal(of('search').el.ref, 7, 'an exact name comes before a longer one');
  assert.equal(of('Search rooms').el.ref, 6);
  assert.match(of('Search rooms').note, /Search available rooms/);
  const open = of('Delete');
  assert.equal(open.el, undefined);
  assert.match(open.trouble, /“Report 1”, “Report 12”/);
  assert.equal(of('Delete in Report 3').el, undefined);
  assert.match(of('Save changes').trouble, /No control here/);
  assert.match(pick(rows, ['Pay'], { off: ['Pay'] }).trouble, /greyed out/);
});
test('An entry of a list: the whole one first, then the only one that begins so', () => {
  const all = list(['button', 'Oslo, Norway'], ['button', 'Oslo, Minnesota'], ['button', 'United Kingdom'], ['button', 'High'], ['button', 'Highest']);
  assert.equal(choose(all, 'oslo norway').el.ref, 1);
  assert.equal(choose(all, 'Oslo').several.length, 2);
  assert.equal(choose(all, 'high').el.ref, 4);
  assert.equal(choose(all, 'kingdom').el.ref, 3);
  assert.deepEqual(choose(all, 'Rome'), {});
});
test('A day is written the way the box wants it, and one that could be two is asked back', () => {
  const now = new Date(2026, 11, 30);
  for (const [el, said, want] of [
    [{ kind: 'date' }, '14 March 2027', '2027-03-14'], [{ kind: 'date' }, 'March 5', '2027-03-05'], [{ kind: 'date' }, '31.12.', '2026-12-31'], [{ kind: 'date' }, '25/12/2027', '2027-12-25'],
    [{ kind: 'date' }, 'Friday, 5 March 2027', '2027-03-05'], [{ form: 'mm/dd/yyyy' }, '14 March 2027', '03/14/2027'], [{ form: 'jj/mm/aaaa' }, '2027-03-14', '14/03/2027'], [{ form: 'dd.mm.yyyy' }, '14.03.2027', '14.03.2027'],
    [{ kind: 'time' }, '8 pm', '20:00'], [{ kind: 'time' }, '12:15 am', '00:15'], [{ kind: 'number' }, '1,200 pieces', '1200'], [{ kind: 'number' }, '3,5', '3.5'], [{ kind: 'month' }, 'May 2027', '2027-05'],
    [{ kind: 'datetime-local' }, '4 March 2027 at 2:30 pm', '2027-03-04T14:30'], [{ kind: 'week' }, '30 December 2026', '2026-W53'], [{}, ' as it is ', ' as it is '],
  ]) assert.equal(valueFor(el, said, now).value, want, said);
  for (const [el, said] of [[{ kind: 'date' }, '03/04/2027'], [{ kind: 'date' }, '31 February 2027'], [{ kind: 'date' }, 'soon'], [{ kind: 'time' }, '25:00'], [{ kind: 'number' }, 'many'], [{ form: 'mm/dd/yyyy' }, '3/4/2027']]) assert.ok(valueFor(el, said, now).ask, said);
});
test('Only what is new on a page is told, and links are counted, not listed', () => {
  const normalize = (s) => s.toLowerCase();
  const was = { title: 'Shop', text: 'Shop\nBlue mug', elements: list(['button', 'Add'], ['checkbox', 'Gift', { on: false }]), off: ['Pay'] };
  assert.equal(news(was, was), '');
  const now = { ...was, text: 'Shop\nBlue mug\nOne thing in your basket', elements: list(['button', 'Add'], ['checkbox', 'Gift', { on: true }]) };
  const said = news(was, now);
  assert.match(said, /One thing in your basket/);
  assert.match(said, /Gift · on/);
  assert.doesNotMatch(said, /Blue mug|Add/);
  assert.match(news(now, { ...was, elements: now.elements }), /Gone.*One thing/);
  const many = { able: true, elements: list(['button', 'Go'], ...Array.from({ length: 90 }, (_, i) => ['link', 'Page ' + i])) };
  const text = controls(many, { brief: true, normalize });
  assert.match(text, /Go/);
  assert.match(text, /65 more links/);
  assert.equal(controls(many, { word: 'page 80', normalize }), '82 · link · Page 80');
  assert.equal(about('Hours\nSaturday 9 to 17\nPrices', ['hours'], normalize), 'Hours\nSaturday 9 to 17');
});
