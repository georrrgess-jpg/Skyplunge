'use strict';
// The Browser link page in a real Chromium: setting up with its list and its drawings, and the work in the tabs below.
require('./own-home');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');
let browser;
before(() => { browser = launch(); });
after(() => browser.close());

function preload({ settings, ease }) {
  const tab = { browser: 'edge', tabId: 9, origin: 'https://desk.example.org', permission: 'always' };
  const tile = (id, name, state, todo, more) => ({ id, name, installed: state !== 'missing', profile: 'Work', profiles: 2, state, text: '<img src=x onerror=alert(2)>', todo: todo && { op: todo, label: 'Do it: ' + todo, browser: id }, rows: [{ ok: true, text: 'Installed.' }], ...more });
  const data = { revision: 1, grants: [], tabs: [], connected: [], configured: [], supported: true, sites: [], remembered: 0, flow: null, question: null, check: null,
    tiles: [tile('chrome', 'Chrome', 'waiting', 'launch'), tile('edge', 'Edge', 'off', 'setup'), tile('firefox', 'Firefox', 'missing')],
    hero: { state: 'new', title: 'Let me work in your tabs', text: 'About a minute.', button: { op: 'setup', label: 'Connect Edge', browser: 'edge' } } };
  const steps = (at) => ['link', 'page', 'developer', 'folder', 'connect'].map((id, i) => ({ id, label: 'Step ' + id, hint: 'How to ' + id, state: i < at ? 'done' : i === at ? 'now' : 'todo' }));
  const flow = (at, more) => ({ id: 'f1', phase: 'going', kind: 'setup', browser: 'edge', name: 'Edge', mode: 'guide', why: '', result: null, path: '', picking: '', steps: steps(at), ...more });
  const heard = [];
  window.log = [];
  window.goto = (at, more) => { data.flow = flow(at, more); heard.forEach((fn) => fn({ page: 'browserlink', data: { refresh: true } })); };
  window.set = (more) => { Object.assign(data, more); heard.forEach((fn) => fn({ page: 'browserlink', data: { refresh: true } })); };
  window.bobApi = { ease, on(channel, fn) { if (channel === 'home:event') heard.push(fn); }, send() {}, async invoke(name, r) {
    if (name === 'settings:get') return settings;
    if (name !== 'home:call') throw Error(name);
    if (r.page === 'home' && r.name === 'start') return { page: 'browserlink', pages: ['browserlink', 'start', 'settings', 'news', 'history'], state: { state: 'ready' } };
    if (r.page === 'home' && r.name === 'there') window.ready = true;
    if (r.page !== 'browserlink') return { ok: true };
    if (r.name === 'enter') return { ok: true, value: 'visit' };
    if (r.name === 'leave') return { ok: true };
    if (r.data.id !== 'visit') throw Error('Missing visit.');
    if (r.name === 'act') {
      const q = r.data.data;
      if (q.revision !== data.revision) throw Error('Stale capability');
      window.log.push(q);
      data.revision++;
      if (q.op === 'setup') { data.flow = flow(-1, { phase: 'ask', mode: null }); data.question = { title: 'Connect me to Edge?', lines: [{ text: 'I register my link.', done: true }, { text: 'I open a page.' }], note: 'What I see.', where: '' }; }
      if (['guide', 'do'].includes(q.op)) { data.question = null; data.flow = flow(1, { mode: q.op }); }
      if (q.op === 'later') data.flow = data.question = data.check = null;
      if (q.op === 'check') data.check = { browser: q.browser, name: 'Chrome', rows: [{ ok: true, text: 'Installed.' }, { ok: false, text: '<b>closed</b>' }], state: 'waiting', todo: { op: 'launch', label: 'Open Chrome', browser: 'chrome' } };
      if (q.op === 'tabs') data.tabs = [tab];
      if (q.op === 'grants') data.grants = [tab];
      if (q.op === 'read') {
        data.sheet = { ...tab, title: '<img src=x onerror=alert(1)>', text: 'Outside text', controls: [{ ref: 1, name: 'City', role: 'textbox' }],
          tables: [{ size: 2, headings: ['Code', 'Amount'], more: true }] };
        data.sites = [{ ...tab, reads: 1, at: Date.now(), characters: 12, controls: 1, tables: 1 }];
      }
      if (q.op === 'table') { data.sheet = null; data.table = { sample: [['Code', 'Amount'], ['A', '22']], count: 2, width: 2, header: true, complete: true, pages: 1 }; }
      if (q.op === 'stop') { data.sheet = data.table = null; data.tabs = []; }
    }
    return { ok: true, value: structuredClone(data) };
  } };
}
async function start(t, width, look) {
  const b = await browser.page(t), settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await b.open('home', width, 900, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await b.waitFor(() => document.querySelector('.browserlink-page .bl-state'));
  b.click = (text) => b.evaluate((s) => {
    const button = [...document.querySelectorAll('.browserlink-page button')].find((x) => (x.textContent === s || x.getAttribute('aria-label') === s) && x.getClientRects().length);
    if (!button || button.disabled) throw Error('Unavailable ' + s + ' ' + document.querySelector('.bl-feedback').textContent);
    button.focus();
    button.click();
  }, text);
  // Nothing sticks out, nothing from a page became a picture or a tag, every field has a name, and no words are cut off.
  b.check = async () => {
    assert.deepEqual(b.errors, []);
    assert.deepEqual(await b.evaluate(() => {
      const page = document.querySelector('.browserlink-page'), seen = (x) => x.getClientRects().length > 0;
      return [page.scrollWidth > page.clientWidth + 1, !!page.querySelector('img,.bl-check b'), [...page.querySelectorAll('input,select')].some((x) => !x.getAttribute('aria-label')),
        [...page.querySelectorAll('button,h1,h2,p,strong')].filter((x) => seen(x) && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)];
    }), [false, false, false, []]);
  };
  b.text = (selector) => b.evaluate((s) => document.querySelector(s)?.textContent, selector);
  return b;
}

for (const [width, look] of [[1160, 'dark'], [480, 'light']]) {
  test('Browser link · one question, the list that ticks itself off, the result · ' + look, async (t) => {
    const b = await start(t, width, look);
    await b.check();
    assert.match(await b.text('.browserlink-page .bl-state'), /Let me work in your tabs/);
    assert.equal(await b.evaluate(() => document.querySelectorAll('.bl-top .main').length), 1, 'one main button');
    assert.deepEqual(await b.evaluate(() => [...document.querySelectorAll('.bl-tile')].map((x) => [x.dataset.state, [...x.querySelectorAll('button')].map((y) => y.getAttribute('aria-label'))])),
      [['waiting', ['Do it: launch: Chrome']], ['off', ['Connect: Edge']], ['missing', []]]);
    await b.click('Connect Edge');
    await b.waitFor(() => document.querySelector('.bl-ask'));
    await b.check();
    assert.deepEqual(await b.evaluate(() => [...document.querySelectorAll('.bl-ask .acts button')].map((x) => x.textContent)), ['Not now', 'Guide me', 'Do it for me']);
    assert.equal(await b.evaluate(() => document.querySelector('.bl-browsers').hidden && document.querySelector('.bl-stage').hidden), true, 'there is something else to look at');
    // The keyboard goes to the question itself, not to an answer: a key held too long says yes to nothing.
    assert.equal(await b.evaluate(() => document.activeElement.tagName), 'H2');
    await b.click('Not now');
    await b.waitFor(() => document.querySelector('.bl-hero'));
    await b.click('Connect Edge');
    await b.waitFor(() => document.querySelector('.bl-ask'));
    await b.click('Guide me');
    await b.waitFor(() => document.querySelector('.bl-flow'));
    await b.check();
    const list = () => b.evaluate(() => [...document.querySelectorAll('.bl-steps li')].map((x) => x.className).join());
    assert.equal(await list(), 'done,now,todo,todo,todo');
    assert.equal(await b.evaluate(() => document.querySelector('[aria-current=step] p').textContent), 'How to page');
    await b.click('Copy again');
    // It is told of each step from outside, and moves on without a press and without losing the keyboard.
    await b.evaluate(() => [...document.querySelectorAll('.bl-flow button')].find((x) => x.textContent === 'Stop').focus());
    const art = await b.evaluate(() => document.querySelector('.bl-picture').innerHTML);
    await b.evaluate(() => window.goto(2));
    await b.waitFor(() => document.querySelectorAll('.bl-steps .done').length === 2);
    assert.notEqual(await b.evaluate(() => document.querySelector('.bl-picture').innerHTML), art, 'the drawing did not follow');
    assert.equal(await b.evaluate(() => document.activeElement.textContent), 'Stop');
    for (const picking of ['paste', 'choose']) {
      await b.evaluate((x) => window.goto(3, { picking: x }), picking);
      await b.waitFor(() => document.querySelectorAll('.bl-steps .done').length === 3);
      await b.check();
    }
    await b.evaluate(() => window.goto(4, { phase: 'stopped', why: 'I stopped watching.' }));
    await b.waitFor(() => /Paused/.test(document.querySelector('.bl-state').textContent));
    await b.click('Go on');
    await b.waitFor(() => document.querySelector('.bl-flow.mine'));
    await b.check();
    await b.evaluate(() => window.goto(5, { phase: 'done', result: { text: 'Connected. I can see that you have example.com open.' } }));
    await b.waitFor(() => document.querySelector('.bl-done'));
    await b.check();
    assert.equal(await b.text('.bl-done .bl-words p'), 'I can see that you have example.com open.');
    await b.click('Done');
    await b.waitFor(() => !document.querySelector('.bl-done'));
    assert.deepEqual(await b.evaluate(() => window.log.map((a) => [a.op, a.browser || a.id].filter(Boolean).join(' '))), ['setup edge', 'later', 'setup edge', 'guide f1', 'copy', 'do f1', 'later']);
  });

  test('Browser link · read, table, consent and activity · ' + look, async (t) => {
    const b = await start(t, width, look);
    await b.evaluate(() => window.set({ connected: ['edge'], configured: ['chrome', 'edge'], hero: { state: 'connected', title: 'Connected to Edge', text: 'Ask me.', button: { op: 'tabs', label: 'Show my tabs' } } }));
    await b.waitFor(() => document.querySelector('.bl-hero[data-state=connected]'));
    await b.click('Show my tabs');
    await b.waitFor(() => document.querySelector('.bl-row'));
    await b.click('Read tab');
    await b.waitFor(() => document.querySelector('.bl-box'));
    assert.equal(await b.text('.bl-panel h2'), '<img src=x onerror=alert(1)>');
    await b.check();
    // Something new at the top leaves alone what is being typed below.
    await b.evaluate(() => { const box = document.querySelector('.bl-field input'); box.closest('details').open = true; box.value = 'Half a word'; box.focus(); window.set({ message: 'Something new' }); });
    await b.waitFor(() => document.querySelector('.bl-feedback').textContent === 'Something new');
    assert.deepEqual(await b.evaluate(() => [document.activeElement.value, document.querySelector('.bl-field input').value]), ['Half a word', 'Half a word']);
    await b.click('Collect for Excel');
    await b.waitFor(() => document.querySelector('.bl-grid'));
    await b.check();
    await b.click('Apply to every row');
    await b.click('Save new workbook');
    await b.click('Site access');
    await b.waitFor(() => /“Always here” lets me read/.test(document.querySelector('.bl-stage').textContent));
    await b.click('Reset to Ask');
    await b.click('Today');
    await b.check();
    await b.click('Check: Chrome');
    await b.waitFor(() => document.querySelector('.bl-check'));
    await b.check();
    assert.deepEqual(await b.evaluate(() => [...document.querySelectorAll('.bl-check li')].map((x) => x.className + ' ' + x.textContent)), ['ok Installed.', 'no <b>closed</b>']);
    // Coming back to the window with nothing changed leaves every button as it was.
    assert.equal(await b.evaluate(async () => {
      const button = document.querySelector('.bl-tile button');
      button.focus();
      window.dispatchEvent(new Event('focus'));
      await new Promise((r) => setTimeout(r, 60));
      return button.isConnected && document.activeElement === button;
    }), true);
    await b.click('Remove link: Edge');
    await b.click('Stop');
    await b.waitFor(() => !document.querySelector('.bl-grid'));
    assert.deepEqual(await b.evaluate(() => window.log.map((a) => a.op)), ['tabs', 'read', 'table', 'apply', 'export', 'grants', 'revoke', 'check', 'remove', 'stop']);
  });
}
