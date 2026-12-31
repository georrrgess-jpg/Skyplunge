'use strict';
// node --test test/workshop-interaction-ui.js. All jobs, questions and replies are synthetic.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

function preload(ease) {
  const heard = {}, pending = [];
  const job = (id) => ({ id, title: 'Job ' + id, kind: 'think', state: 'working', steps: [], after: [], usd: 0, can: { tell: true, pause: true } });
  const initial = { jobs: [job('a'), job('b')], past: [], lanes: 2, going: 2, active: true };
  window.emit = (channel, value) => (heard[channel] || []).forEach((fn) => fn(value));
  window.update = (a = {}, b = {}, ask = null) => emit('home:event', { page: 'crew', data: {
    ...initial, jobs: [a && { ...job('a'), ...a }, b && { ...job('b'), ...b }].filter(Boolean), ask,
  } });
  window.field = () => document.querySelector('.cw-tell input:not(.parting *)');
  window.pick = (id) => document.querySelector('[data-id="' + id + '"] .cw-pick').click();
  window.calls = [];
  window.finish = (i, ok = true) => pending[i]({ ok, value: structuredClone(initial), message: 'Try again.' });
  window.bobApi = {
    ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send() {},
    async invoke(channel, { page, name, data } = {}) {
      if (channel === 'settings:get') return { look: 'dark', motion: 'less', accent: 'blue' };
      if (page === 'home' && name === 'start') return { page: 'crew', pages: ['crew', 'play'], state: { state: 'ready' } };
      if (page === 'home' && name === 'there') window.ready = true;
      if (page === 'play' && name === 'view') return { ok: true, value: { active: false } };
      if (page === 'crew' && name === 'state') return { ok: true, value: structuredClone(initial) };
      if (page === 'crew' && ['start', 'tell', 'answer', 'reply'].includes(name)) {
        calls.push([name, data]);
        return new Promise((resolve) => pending.push(resolve));
      }
      return { ok: true };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t, width = 1160) {
  const p = await browser.page(t);
  const ease = easeOf({ motion: 'less', contrast: 'high', textSize: width < 600 ? 200 : 100 }, {}, { zoomed: true });
  await p.open('home', width, width < 600 ? 384 : 800, preload, ease);
  await p.waitFor(() => !!field());
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

test('Workshop keeps each draft with its editable job, across selection and live updates', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { field().focus(); window.first = document.querySelector('.cw-tell button'); });
  await p.type('Only A');
  await p.evaluate(() => { update({ step: 'Writing' }); pick('b'); first.click(); });
  assert.deepEqual(await p.evaluate(() => [field().value, calls]), ['', []]);
  await p.evaluate(() => field().focus());
  await p.type('Only B');
  assert.equal(await p.evaluate(() => { pick('a'); return field().value; }), 'Only A');
  await p.evaluate(() => { first.click(); pick('b'); finish(0); });
  assert.deepEqual(await p.evaluate(() => [field().value, calls]), ['Only B', [['tell', { id: 'a', text: 'Only A' }]]]);
  assert.equal(await p.evaluate(() => { pick('a'); return field().value; }), '');
  await p.evaluate(() => { pick('b'); update({}, { can: {} }); update(); });
  assert.equal(await p.evaluate(() => field().value), '');
});

test('following a different job retires the old editor, including after an empty board', async (t) => {
  const p = await open(t);
  await p.evaluate(() => field().focus());
  await p.type('Only A');
  await p.evaluate(() => update(null));
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => [field().value, calls]), ['', []]);
  await p.evaluate(() => field().focus());
  await p.type('Only B');
  await p.evaluate(() => { update(null, null); update(null); });
  assert.equal(await p.evaluate(() => field().value), '');
});

for (const [name, selector] of [['start', '.cw-ask textarea'], ['tell', '.cw-tell input']]) {
  test('Workshop ' + name + ' ignores composing Enter and keeps later edits through slow replies and errors', async (t) => {
    const p = await open(t);
    await p.evaluate((selector) => { window.box = document.querySelector(selector); box.focus(); }, selector);
    await p.type('  First  ');
    await p.evaluate(() => {
      const keys = [{ isComposing: true }, { keyCode: 229 }, { repeat: true }];
      if (box.matches('textarea')) keys.push({ shiftKey: true });
      for (const init of keys) box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, ...init }));
    });
    assert.deepEqual(await p.evaluate(() => calls), []);
    await p.keyboard.press('Enter');
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => calls), [[name, name === 'start' ? { text: 'First' } : { id: 'a', text: '  First  ' }]]);
    await p.type('more');
    await p.evaluate(() => { update({ step: 'New step' }); finish(0); });
    assert.deepEqual(await p.evaluate(() => [box.value, document.querySelector('.cw-steps').textContent]), ['  First  more', 'New step']);
    await p.keyboard.press('Enter');
    await p.evaluate(() => finish(1, false));
    assert.equal(await p.evaluate(() => box.value), '  First  more');
    await p.keyboard.press('Enter');
    await p.evaluate(() => box.select());
    await p.type('  First  more');
    await p.evaluate(() => finish(2));
    assert.equal(await p.evaluate(() => box.value), '  First  more', 'an identical replacement is a new edit');
  });
}

test('unchanged approvals keep keyboard focus, changed questions require a new choice on the right route', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    window.helper = { state: 'asking', question: 7, step: 'Continue?' };
    update(helper);
    window.no = document.querySelector('.cw-question button');
    no.focus();
    update(helper, { step: 'Writing' });
  });
  assert.equal(await p.evaluate(() => no === document.activeElement), true);
  await p.keyboard.press('Enter');
  await p.evaluate(() => { document.querySelector('.cw-question .main').click(); finish(0); });
  await p.evaluate(() => {
    window.up = { id: 7, question: 'Continue?' };
    update(helper, {}, up);
    no.click();
    window.yes = document.querySelector('.cw-question .main');
    yes.focus();
    update(helper, { step: 'Reading' }, up);
  });
  assert.equal(await p.evaluate(() => yes === document.activeElement), true);
  await p.keyboard.press('Enter');
  await p.evaluate(() => finish(1));
  await p.evaluate(() => {
    update(helper, {}, { ...up, id: 8 });
    yes.click();
    window.nextYes = document.querySelector('.cw-question .main');
    nextYes.focus();
    update(helper, {}, { id: 8, question: 'A different question?' });
    nextYes.click();
  });
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => calls), [['reply', { id: 7, yes: false }], ['answer', { id: 7, yes: true }]]);
});

test('leaving Workshop discards both visible and detached drafts, even with a send pending', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    window.a = field();
    a.value = 'First';
    document.querySelector('.cw-tell button').click();
    pick('b');
    window.b = field();
    b.value = 'Second';
    window.wish = document.querySelector('.cw-ask textarea');
    wish.value = 'Another job';
    emit('home:go', 'play');
  });
  await p.waitFor(() => document.body.dataset.page === 'play');
  assert.deepEqual(await p.evaluate(() => [a.value, b.value, wish.value]), ['', '', '']);
  await p.evaluate(() => { finish(0); emit('home:go', 'crew'); });
  await p.waitFor(() => !!field());
  assert.deepEqual(await p.evaluate(() => [field().value, calls]), ['', [['tell', { id: 'a', text: 'First' }]]]);
});

test('Workshop controls fit a narrow 200% Home view in high contrast with reduced motion', async (t) => {
  const p = await open(t, 400);
  const issues = await p.evaluate(async () => {
    const can = { pause: true, tell: true, show: true };
    update({ state: 'asking', question: 7, step: 'Continue?', can, usd: 0.01 }, { state: 'waiting', can: { ...can, first: true }, usd: 0.5 });
    await document.fonts.ready;
    return [...document.querySelectorAll('.cw-ask, .cw-tell, .cw-question, .cw-foot, .cw-keys, .cw-line')].filter((el) =>
      el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth).map((el) => el.className);
  });
  assert.deepEqual(issues, []);
});
