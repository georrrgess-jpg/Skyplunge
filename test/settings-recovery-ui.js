// Real Settings, a synthetic store, and no desktop, network or credentials.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease }) {
  window.calls = [];
  window.reply = {};
  window.bobApi = {
    ease, on() {}, send() {},
    async invoke(channel, data) {
      if (channel === 'home:call') {
        if (data.page === 'home' && data.name === 'start') return { page: 'settings', pages: ['settings'], state: { state: 'ready' } };
        if (data.page === 'home' && data.name === 'there') window.ready = true;
        return { ok: true };
      }
      const action = channel.split(':')[1];
      if (action === 'get') return structuredClone(settings);
      window.calls.push(action);
      if (window.reply[action]) return window.reply[action](data);
      if (action === 'clearKey') settings.hasKey = false;
      if (action === 'set') Object.assign(settings, data);
      return { ok: true };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
/** @param part the one of the list that is opened: one stands on the page at a time */
async function open(t, narrow = false, part = 'Keys and updates') {
  const page = await browser.page(t);
  const settings = { ...DEFAULTS, usual: DEFAULTS, hasKey: true, keyHint: '…1234', onboarded: true, motion: 'less',
    ...(narrow ? { look: 'light', contrast: 'high', textSize: 200, typeface: 'easy' } : { look: 'dark' }) };
  await page.open('home', narrow ? 400 : 1140, narrow ? 440 : 800, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await page.waitFor(() => document.querySelectorAll('#jump a').length > 1 && document.querySelector('#s-often h2'));
  await page.evaluate((name) => [...document.querySelectorAll('#jump a')].find((a) => a.textContent === name).click(), part);
  return page;
}

test('a rejected key check is private, keeps the draft and permits a retry', async (t) => {
  const page = await open(t);
  await page.evaluate(() => {
    window.reply.key = async () => { throw Error('fixture-private'); };
    document.querySelector('#key').focus();
  });
  await page.type('fixture-private');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.querySelector('#saveKey').disabled), false);
  assert.equal(await page.evaluate(() => document.querySelector('#key').value), 'fixture-private');
  assert.match(await page.evaluate(() => document.querySelector('#keySaid').textContent), /try again/i);
  assert.equal(await page.evaluate(() => document.body.textContent.includes('fixture-private')), false);
  await page.evaluate(() => {
    window.reply.key = () => new Promise((done) => { window.finish = done; });
    document.querySelector('#keyForm').requestSubmit();
    document.querySelector('#keyForm').requestSubmit();
    document.querySelector('#find').focus();
  });
  assert.deepEqual(await page.evaluate(() => window.calls), ['key', 'key']);
  await page.evaluate(() => window.finish({ ok: true }));
  await page.waitFor(() => !document.querySelector('#saveKey').disabled);
  assert.deepEqual(await page.evaluate(() => [document.activeElement.id, document.querySelector('#key').value,
    document.querySelector('#saveKey').textContent]), ['find', '', 'Check key']);
  assert.deepEqual(page.errors, []);
});

test('a failed removal requires fresh confirmation, even on a narrow screen', async (t) => {
  const page = await open(t, true);
  await page.evaluate(() => {
    window.reply.clearKey = async () => { throw Error('fixture-private'); };
    document.querySelector('#dropKey').focus();
  });
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => window.calls), []);
  assert.deepEqual(await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.querySelectorAll('#page, #settings, #keyForm, #settings .line, #settings .seg, #settings .btn')]
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2).map((e) => e.id || e.className);
  }), []);
  await page.keyboard.press('Enter');
  assert.match(await page.evaluate(() => document.querySelector('#keySaid').textContent), /try again/i);
  assert.equal(await page.evaluate(() => document.querySelector('#dropKey').textContent), 'Remove my key');
  await page.evaluate(() => { delete window.reply.clearKey; document.querySelector('#dropKey').focus(); });
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => window.calls), ['clearKey']);
  await page.keyboard.press('Enter');
  await page.waitFor(() => document.querySelector('#dropKey').hidden);
  assert.match(await page.evaluate(() => document.querySelector('#keySaid').textContent), /gone/);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'key');
  assert.deepEqual(page.errors, []);
});

test('a saved key awaiting credit, private diagnostic and in-flight edits stay distinct', async (t) => {
  const page = await open(t);
  await page.evaluate(() => {
    window.reply.key = async () => ({ ok: false, code: 'quota', saved: true, message: 'Please add credit.' });
    document.querySelector('#key').focus();
  });
  await page.type('first-fixture');
  await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#key').value, document.querySelector('#addCredit').hidden,
    document.querySelector('#saveKey').textContent]), ['', false, 'Check again']);
  await page.evaluate(() => {
    window.reply.key = async () => ({ ok: false, message: 'Unable to save C:\\fixture-private\\example' });
  });
  await page.type('second-fixture');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.body.textContent.includes('fixture-private')), false);
  assert.equal(await page.evaluate(() => document.querySelector('#key').value), 'second-fixture');
  await page.evaluate(() => { window.reply.key = () => new Promise((done) => { window.finish = done; }); });
  await page.keyboard.press('Enter');
  await page.type('-edited');
  await page.evaluate(() => window.finish({ ok: true }));
  await page.waitFor(() => !document.querySelector('#saveKey').disabled);
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#key').value, document.querySelector('#saveKey').textContent]),
    ['second-fixture-edited', 'Replace key']);
  assert.deepEqual(page.errors, []);
});

test('unsaved writing survives a settings refresh, and a failed switch goes back', async (t) => {
  const page = await open(t, false, 'Writing');
  await page.evaluate(() => {
    window.reply.set = async () => { throw Error('fixture-private'); };
    document.querySelector('#ownWords').focus();
  });
  await page.type('Example writing.');
  await page.keyboard.press('Tab');
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent('settings', { detail: { ownWords: 'Previous writing.' } }));
    window.reply.set = async () => ({ error: 'Check the available disk space.' });
    document.querySelector('#updates').click();
  });
  assert.equal(await page.evaluate(() => document.querySelector('#ownWords').value), 'Example writing.');
  assert.equal(await page.evaluate(() => document.querySelector('#updates').checked), DEFAULTS.updates);
  assert.match(await page.evaluate(() => document.querySelector('#toast').textContent), /disk space/);
  for (const [id, part] of [['inkSize', 'Look'], ['textSize', 'Accessibility']]) {
    await page.evaluate((name) => [...document.querySelectorAll('#jump a')].find((a) => a.textContent === name).click(), part);
    const before = await page.evaluate((id) => {
      const field = document.getElementById(id);
      field.focus();
      return field.value;
    }, id);
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.evaluate((id) => document.getElementById(id).value, id), before);
  }
  assert.equal(await page.evaluate(() => document.body.textContent.includes('fixture-private')), false);
  await page.evaluate(() => {
    delete window.reply.set;
    [...document.querySelectorAll('#jump a')].find((a) => a.textContent === 'Writing').click();
    document.querySelector('.save-retry button').focus();
  });
  await page.keyboard.press('Enter');
  await page.waitFor(() => !document.querySelector('.save-retry'));
  assert.equal(await page.evaluate(async () => (await window.bobApi.invoke('settings:get')).ownWords), 'Example writing.');
  assert.deepEqual(page.errors, []);
});

test('search suggestions take the keyboard to the selected control or section', async (t) => {
  const page = await open(t);
  for (const [query, target] of [['mous spede', '#mouse [aria-checked=true]'], ['zzzzzz', '#s-look h2']]) {
    await page.evaluate(() => document.querySelector('#find').focus());
    await page.type(query);
    await page.evaluate(() => document.querySelector('#none .near button').focus());
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate((s) => document.activeElement.matches(s), target), true, query);
  }
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#settings [role=radiogroup]')].filter((g) =>
    [...g.querySelectorAll('[role=radio]')].filter((b) => b.tabIndex === 0).length !== 1).map((g) => g.id)), []);
  await page.evaluate(() => {
    [...document.querySelectorAll('#jump a')].find((a) => a.textContent === 'How I work').click();
    document.querySelector('#mouse [aria-checked=true]').focus();
  });
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.matches('#mouse [tabindex="0"][aria-checked=true][data-v=instant]')), true);
  assert.deepEqual(page.errors, []);
});
