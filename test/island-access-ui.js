// The real floating bar, with an offline preload and no connection to the desktop.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser?.close());

async function open(t, width, height, look) {
  const p = await browser.page(t);
  const ease = easeOf({ textSize: 200, typeface: 'easy', motion: 'less', contrast: look === 'dark' ? 'high' : 'auto' });
  await p.open('island', width, height, (ease) => {
    const listeners = {};
    window.actions = [];
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = {
      ease,
      on(channel, fn) { (listeners[channel] ||= []).push(fn); },
      send(channel, data) {
        if (channel === 'island:ready') window.ready = true;
        if (['island:answer', 'island:submit'].includes(channel)) actions.push([channel, data]);
      },
    };
  }, ease);
  await p.evaluate(async (look) => {
    tell('settings', { look, accent: '#FFB020', shortcut: 'Control+Shift+Space' });
    tell('state', { state: 'ready' });
    tell('mode', { typing: true, voice: true, muted: false });
    await document.fonts.ready;
  }, look);
  await p.waitFor(() => document.activeElement.id === 'text');
  return p;
}

for (const [width, height, look] of [[368, 560, 'dark'], [720, 760, 'light']]) {
  test(`200% bar at ${width}px keeps the selected command readable and approval controls in view`, async (t) => {
    const p = await open(t, width, height, look);
    await p.type('/summarize');
    assert.deepEqual(await p.evaluate(() => {
      const field = document.activeElement, line = document.getElementById(field.getAttribute('aria-activedescendant'));
      const label = line.querySelector('span');
      return [field.ariaExpanded, line.ariaSelected, label.textContent, label.clientWidth >= label.scrollWidth, field.clientHeight >= field.scrollHeight];
    }), ['true', 'true', 'Summarize this page', true, true]);
    await p.evaluate(() => {
      tell('state', { state: 'asking' });
      tell('approval', { id: 2, question: 'Permanently delete the 14 files in “C:\\Projects\\Samples\\' + 'Old versions '.repeat(18) + '”?' });
    });
    assert.deepEqual(await p.evaluate(() => {
      const field = document.activeElement, copy = document.getElementById('approvalText');
      const bounds = document.getElementById('drawerIn').getBoundingClientRect();
      const visible = ['no', 'yes', 'text'].every((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.height > 0 && r.top >= bounds.top && r.bottom <= bounds.bottom && r.left >= bounds.left && r.right <= bounds.right;
      });
      return [field.id, field.ariaExpanded, field.getAttribute('aria-activedescendant'), copy.tabIndex, copy.scrollHeight > copy.clientHeight, visible];
    }), ['text', 'false', null, 0, true, true]);
    await p.evaluate(() => document.getElementById('approvalText').focus());
    await p.keyboard.press('ArrowDown');
    await p.waitFor(() => document.getElementById('approvalText').scrollTop > 0);
    await p.keyboard.press('ArrowUp');
    await p.waitFor(() => document.getElementById('approvalText').scrollTop === 0);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'approvalText');
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'no');
    await p.evaluate(() => { tell('approval', null); tell('state', { state: 'ready' }); });
    assert.deepEqual(await p.evaluate(() => [document.activeElement.value, document.activeElement.ariaExpanded, actions]), ['/summarize', 'true', []]);
    assert.deepEqual(p.errors, []);
  });
}

test('a multiline draft keeps its arrows, and the bar offers speech only with a working microphone', async (t) => {
  const p = await open(t, 720, 760, 'light');
  await p.type('draw\na');
  await p.keyboard.press('ArrowUp');
  assert.deepEqual(await p.evaluate(() => {
    const field = document.activeElement;
    return [field.ariaExpanded, field.value, field.selectionStart < field.value.indexOf('\n')];
  }), ['false', 'draw\na', true]);
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => actions), [['island:submit', { text: 'draw\na', direct: 'typed' }]]);
  await p.evaluate(() => {
    tell('mode', { typing: false, voice: true, muted: false });
    tell('deaf', 'No microphone');
    tell('state', { state: 'asking' });
    tell('approval', { id: 7, question: 'Send the sample?' });
  });
  assert.equal(await p.evaluate(() => document.getElementById('hint').hidden), true);
  await p.evaluate(() => tell('deaf', ''));
  assert.equal(await p.evaluate(() => document.getElementById('hint').hidden), false);
  assert.deepEqual(p.errors, []);
});
