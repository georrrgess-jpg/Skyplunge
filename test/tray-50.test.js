'use strict';
// Exercise the native menu templates without loading Electron or opening the desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { trayTip, trayMenu, barMenu } = require('../src/main/tray');

const find = (items, label) => items.find((item) => item.label === label);
const actions = (calls) => Object.fromEntries(['toggle', 'type', 'stop', 'mic', 'tasks', 'home', 'settings', 'quit', 'place']
  .map((name) => [name, () => calls.push(name)]));

for (const build of [trayMenu, barMenu]) {
  test(`${build.name} offers registered pages through one submenu and only navigates on a click`, () => {
    const calls = [];
    let pages = ['dinner', 'settings', 'quick', 'coach', 'other'];
    const does = { ...actions(calls), pages: () => pages, openPage: (...args) => calls.push(args) };
    const now = { state: 'off' };
    const menu = build(now, does);
    const links = find(menu, 'Quick access').submenu;
    assert.deepEqual(links.map((item) => item.label), ['Cost coach', 'Desktop tools', 'Dinner planner']);
    assert.equal(menu.length, build(now, actions(calls)).length + 1);
    assert.deepEqual(calls, []);
    for (const link of links) link.click({ id: 'other' });
    assert.deepEqual(calls, [['coach'], ['quick'], ['dinner']]);
    pages = ['coach'];
    assert.deepEqual(find(build(now, does), 'Quick access').submenu.map((item) => item.label), ['Cost coach']);
    pages = [];
    links[0].click();
    assert.equal(calls.length, 3, 'a stale menu cannot open an unavailable page');
    assert.equal(find(build(now, does), 'Quick access'), undefined);
  });

  test(`${build.name} keeps Stop in reach and opening an approval never answers it`, () => {
    const calls = [], does = actions(calls);
    const now = { state: 'ready', muted: true, tasksOpen: true, question: 'Send it?', stopKey: 'Control+Alt+S', muteKey: 'Control+Alt+M' };
    const menu = build(now, does);
    const stop = find(menu, 'Stop everything'), mic = find(menu, 'Microphone'), tasks = find(menu, 'Your tasks');
    assert.deepEqual([stop.accelerator, stop.registerAccelerator], [now.stopKey, false]);
    assert.deepEqual([mic.type, mic.checked, mic.accelerator, mic.registerAccelerator], ['checkbox', false, now.muteKey, false]);
    assert.deepEqual([tasks.type, tasks.checked], ['checkbox', true]);
    find(menu, 'Answer him').click();
    stop.click();
    assert.deepEqual(calls, ['type', 'stop']);
    for (const state of [{ state: 'off' }, { state: 'ready', dozing: true }]) {
      assert.equal(find(build(state, does), 'Microphone'), undefined);
    }
    const waiting = build({ state: 'ready', jobs: { items: [{ state: 'waiting' }] } }, does);
    assert.equal(find(waiting, 'Stop everything').click, does.stop);
    assert.equal(find(waiting, 'Your tasks').checked, false);
  });
}

test('paused, waiting and failed work never looks like a running step or live listening', () => {
  const plan = { steps: ['Open file', 'Save changes'], at: 2 };
  assert.equal(trayTip({ state: 'yielding', detail: 'Paused', plan }), 'Bob: Paused');
  assert.equal(trayTip({ state: 'yielding', plan }), 'Bob: Waiting for you');
  assert.equal(trayTip({ state: 'asking', plan }), 'Bob: Waiting for your answer');
  assert.equal(trayTip({ state: 'acting', detail: 'Checking', plan: { ...plan, at: 3 } }), 'Bob: Checking');
  assert.equal(trayTip({ state: 'ready', jobs: { items: [{ state: 'waiting' }, { state: 'done' }] } }), 'Bob: 1 job waiting');
  assert.equal(trayTip({ state: 'error' }), 'Bob: Something went wrong');
  const [status] = trayMenu({ state: 'asking', question: 'Send\r\nQ&A?\tToday?' }, actions([]));
  assert.equal(status.enabled, false);
  assert.equal(status.label, 'Bob asks: Send Q&&A? Today?');
});

test('missing optional panels leave no dead commands and writing only offers native editing', () => {
  const does = { ...actions([]), tasks: undefined, place: undefined };
  const bar = barMenu({ state: 'ready' }, does);
  for (const name of ['Your tasks', 'Bar position', 'Quit Bob']) assert.equal(find(bar, name), undefined);
  assert.notEqual(bar.at(-1).type, 'separator');
  const editing = barMenu({}, { ...does, pages: () => assert.fail(), openPage: () => assert.fail() }, { writing: true });
  assert.deepEqual(editing.map((i) => i.role || i.type), ['cut', 'copy', 'paste', 'separator', 'selectAll']);
});
