// Offline task editor. Delay the answers deliberately so typing, saving and
// switching cards can happen before Bob has finished checking a time.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

// What is .parting is a copy that fades where something was: nobody can press it, and it is gone within a moment.
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

function preload(ease) {
  const handlers = {};
  window.sent = [];
  window.tell = (key, data) => handlers['tasks:' + key](data);
  window.bobApi = {
    ease,
    on(key, fn) { handlers[key] = fn; },
    send(key, data) {
      if (key === 'tasks:ready') window.ready = true;
      sent.push([key, data]);
    },
  };
  window.edit = (id) => {
    const button = document.querySelector('[data-id="' + id + '"] .words');
    button.focus();
    button.click();
  };
  window.when = () => document.querySelector('.edit label input');
  window.change = (value, input = when()) => {
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return sent.filter(([key]) => key === 'tasks:preview').at(-1)?.[1];
  };
  window.edits = () => sent.filter(([key]) => key === 'tasks:edit').map(([, data]) => data);
}

async function open(t, large = false) {
  const p = await browser.page(t);
  await p.open('tasks', large ? 584 : 420, 640, preload, easeOf({ motion: 'less', ...(large && { textSize: 200, typeface: 'easy', contrast: 'high' }) }));
  t.after(() => assert.deepEqual(p.errors, []));
  await p.evaluate((large) => {
    tell('settings', { look: large ? 'light' : 'dark', accent: '#FFB020' });
    tell('place', { max: innerHeight - 48 });
    const task = (id, title) => ({ id, title, prompt: '', when: '', kind: 'todo', on: true });
    tell('list', { items: [task('a', 'Check diagrams'), task('b', 'Clean desk'),
      { ...task('c', 'Take a break'), kind: 'timer', when: '5 minutes', timer: { ms: 300000, left: 300000 } }] });
    tell('show', { ids: [], keyboard: true });
  }, large);
  await p.waitFor(() => document.activeElement.id === 'text');
  return p;
}

test('Enter waits for this time, ignores older replies and saves a corrected draft once', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    edit('a');
    document.activeElement.value = 'Updated title';
    window.first = change('tomorrow');
    window.last = change('tomorrow at xyz');
  });
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => edits()), []);
  await p.evaluate(() => tell('preview', { ...first, ok: true, text: 'Tomorrow' }));
  assert.deepEqual(await p.evaluate(() => edits()), []);
  await p.evaluate(() => tell('preview', { ...last, ok: false, text: 'Try “tomorrow at 3”' }));
  assert.ok(await p.evaluate(() => document.activeElement === when() && when().ariaInvalid === 'true'));
  await p.evaluate(() => { window.valid = change('tomorrow at 3'); });
  await p.keyboard.press('Enter');
  await p.keyboard.press('Enter');
  await p.evaluate(() => tell('preview', { ...valid, ok: true, text: 'Tomorrow at 3 PM' }));
  assert.deepEqual(await p.evaluate(() => edits()), [{ id: 'a', title: 'Updated title', when: 'tomorrow at 3', prompt: '' }]);
  assert.ok(await p.evaluate(() => document.activeElement.matches('[data-id="a"] .words')));
});

test('another card and the Add field cannot discard a draft or suppress its error at 200%', async (t) => {
  const p = await open(t, true);
  const result = await p.evaluate(async () => {
    await document.fonts.ready;
    edit('a');
    const request = change('whenever');
    const add = change('a new task', document.getElementById('text'));
    tell('preview', { ...add, kind: 'todo', text: 'No time' });
    tell('preview', { ...request, ok: false, text: 'Try “tomorrow at 3” or “every weekday at 9”' });
    edit('b');
    const hint = document.querySelector('.means');
    return [document.querySelector('.editing')?.dataset.id, when()?.value, document.activeElement === when(),
      document.getElementById('told').innerText, hint?.textContent, hint?.scrollWidth <= hint?.clientWidth + 1,
      document.querySelector('.edit').scrollWidth <= document.querySelector('.edit').clientWidth + 1, edits()];
  });
  assert.deepEqual(result, ['a', 'whenever', true, 'To-do No time', 'Try “tomorrow at 3” or “every weekday at 9”', true, true, []]);
  await p.keyboard.press('Escape');
  assert.ok(await p.evaluate(() => !document.querySelector('.editing:not(.parting *)') && !edits().length));
});

test('pending switches wait, cancel wins and a hidden panel never reclaims keyboard focus', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    edit('a');
    window.req = change('tomorrow');
    edit('c');
  });
  assert.ok(await p.evaluate(() => !edits().length && !!document.querySelector('[data-id="a"].editing')));
  await p.evaluate(() => tell('preview', { ...req, ok: true, text: 'Tomorrow' }));
  assert.ok(await p.evaluate(() => edits().length === 1 && document.activeElement.matches('[data-id="c"] .edit > input')));
  await p.evaluate(() => { window.timer = change('7 minutes'); });
  assert.equal(await p.evaluate(() => timer.field), 'span');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Escape');
  await p.evaluate(() => tell('preview', { ...timer, ok: true, text: '7 minutes' }));
  assert.ok(await p.evaluate(() => edits().length === 1 && !document.querySelector('.editing:not(.parting *)')));
  await p.evaluate(() => {
    edit('c');
    const bad = change('never');
    tell('typed');
    tell('hide');
    sent.length = 0;
    tell('preview', { ...bad, ok: false, text: 'Try “10 minutes”' });
  });
  assert.ok(await p.evaluate(() => !sent.some(([key, data]) => key === 'tasks:edit' || (key === 'tasks:type' && data.on))));
  await p.evaluate(() => tell('show', { ids: [], keyboard: true }));
  await p.waitFor(() => when()?.value === 'never' && document.activeElement === when());
  await p.evaluate(() => tell('list', { items: [{ id: 'c', title: 'Take a break', kind: 'timer', when: '5 minutes',
    timer: { ms: 300000, left: 0 }, live: { state: 'ringing' } }] }));
  assert.ok(await p.evaluate(() => document.querySelector('.ringing .acts .main').checkVisibility() && when().value === 'never'));
});

test('changing the action while a save waits never commits the new prompt', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    edit('a');
    const before = change('today');
    document.querySelector('.edit .save').click();
    const req = change('tomorrow');
    tell('preview', { ...before, ok: true, text: 'Today' });
    document.querySelector('.edit .save').click();
    document.querySelector('.edit .foot .link').click();
    tell('preview', { ...req, ok: true, text: 'Tomorrow' });
  });
  assert.ok(await p.evaluate(() => document.activeElement.matches('.edit textarea') && !edits().length));
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => edits()), []);
});
