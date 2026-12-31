'use strict';
// A job is done when it is done: what a page answered late, a form that was filled in and never saved, a refusal between two
// presses, a yes that named three things. Each cause by itself on the pretend desktop of steady-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field, box, close } = require('./steady-scene');

const site = (text, items, more = {}) => ({ title: 'Form - Site', url: 'site.example/f', text, items, ...more });
const all = (r) => r.told.join('\n');

test('a page that answers late is waited for, also when the question before the press took a while', async () => {
  for (const [name, later] of [['Save', 500], ['Submit', 500], ['Submit', 2500]]) {
    for (const ms of [700, 2200]) {
      const page = (d) => site(`Form${d.s.ok ? '\nYour changes are in' : ''}`, [field('Name'), button(name, (x) => ((x.s.ok = true), x.version++), { ms })]);
      const r = await scene({ ask: `press ${name}`, start: 'p', state: {}, screens: { p: page } }, [`press ${name}`, 'done It is in.', 'done It is in.'], { later });
      assert.doesNotMatch(all(r), /did nothing|Nothing on the screen has changed/, `${name} after ${ms} ms, yes after ${later} ms`);
      assert.equal(r.told.length, 2);
    }
  }
});

test('a dead Save button is not called a success, and he is not told to press it again', async () => {
  const r = await scene({ ask: 'save it', start: 'p', screens: { p: () => site('Form', [field('Name'), button('Save', () => {})]) } }, ['press Save', 'done It could not be saved.']);
  assert.match(r.told[1], /Nothing on the screen has changed since “Save” was pressed.*Look where it would show before you press it again/);
});

test('a box that came up, was answered and closed is told as that, so that nothing is printed twice', async () => {
  const doc = () => ({ title: 'Minutes.docx - Scribe', exe: 'scribe', id: 5, text: 'Minutes', items: [button('File', () => {}), button('Rename', () => {})], keys: { 'ctrl+p': (d) => d.show('print') } });
  const print = box('Print', 'Print\nReady', [field('Copies'), button('Print now', (d) => ((d.s.jobs = (d.s.jobs || 0) + 1), d.close())), button('Cancel', close)]);
  const r = await scene({ ask: 'print two copies', start: 'doc', state: {}, screens: { doc, print } }, ['key ctrl+p\nexpect Copies\nset Copies: 2\npress Print now', 'done Two copies are printing.']);
  assert.match(r.told[1], /Something had come up in between and was answered with “Print now”.*Do not do it a second time/);
  assert.equal(r.d.s.jobs, 1);
});

test('scrolling to a button is not taken for the answer to it', async () => {
  const many = [...Array(24).keys()].map((i) => ['link', `Topic ${i}`, {}]);
  const page = (d) => site(`Settings${d.s.ok ? '\nYour settings are saved' : ''}`, [field('Name'), ...many, button('Save changes', (x) => ((x.s.ok = true), (x.slid = 0), x.version++), { ms: 700 })]);
  const r = await scene({ ask: 'save my settings', start: 'p', state: {}, screens: { p: page } }, ['press Save changes', (t, d) => `done ${d.s.ok ? 'Saved.' : 'It was not there yet.'}`]);
  assert.equal(r.captions.at(-1), 'Saved.');
});
