'use strict';
// A slow outline must leave the search worker free for the user's command.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Agent } = require('../src/main/agent');
const { Uia } = require('../src/main/uia');
const { protect } = require('../src/main/private-view');

const box = { x: 0, y: 100, width: 1200, height: 900, scale: 1.5 };
const go = { type: 50000, name: 'Go 7', x: 90, y: 350, w: 80, h: 30 };
const tab = { type: 50019, name: 'Inbox - Audio playing', x: 100, y: 181, w: 150, h: 30 };
const direct = { name: 'Live - Inactive tab', x: 100, y: 130, runtime: '1.7', selected: true };

// Supply both workers without starting Windows UI Automation. The scout handles one request at a time.
function browser(t, tabs = [direct]) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 });
  const list = Promise.withResolvers(), requests = [];
  let queue = Promise.resolve();
  const input = { front: () => ({ id: 7, title: 'Big', exe: 'chrome' }), windowInfo: () => box };
  const uia = Object.assign(Object.create(Uia.prototype), {
    changed: () => 0, quiet: true, toldTabs: new Set(),
    desk: { ...input, exeOfWindow: () => 'chrome', popupsOver: () => [] },
    lister: { ready: true, ask: () => list.promise },
    scout: { ready: true, ask: (m) => queue = queue.then(() => {
      requests.push(m);
      if (m.kind === 'named') return [go];
      if (m.kind === 'press') return { way: 'invoke', took: true };
      return tabs;
    }) },
  });
  const agent = Object.assign(Object.create(Agent.prototype), { input, uia });
  return { agent, uia, list, requests };
}

test('opening the typing bar starts one shared local scan without querying tabs separately', async (t) => {
  const { agent, list, requests } = browser(t);
  agent.prepare({ speculate: false });
  list.resolve([go, tab]);
  await agent.strip.ready;
  assert.deepEqual(agent.strip.names, ['Inbox']);
  assert.deepEqual(requests, []);
});

test('a named press gets the scout after 120 ms even while the outline is unfinished', async (t) => {
  const traversal = Promise.withResolvers();
  const { agent, uia, list, requests } = browser(t, traversal.promise);
  const outline = uia.outline(7);
  await Promise.resolve();
  t.mock.timers.tick(30);
  const command = agent.knowTabs().then(async () => {
    const target = await uia.find(7, ['Go 7'], { exact: true });
    return uia.pressIn(7, target);
  });
  t.mock.timers.tick(119);
  await new Promise(setImmediate);
  assert.deepEqual(requests, [], 'only the lister should be busy');
  t.mock.timers.tick(1);
  await new Promise(setImmediate);
  assert.deepEqual(requests.map((m) => m.kind), ['named', 'press']);
  assert.equal((await command).sure, true);
  traversal.resolve([direct]);
  list.resolve(null);
  await Promise.all([outline, agent.strip.ready]);
  assert.deepEqual(requests.map((m) => m.kind), ['named', 'press'], 'no late traversal either');
});

test('only visible strip names come from the outline, explicit tabs and identities still ask directly', async (t) => {
  const { agent, uia, list, requests } = browser(t);
  const outline = uia.outline(7);
  const context = agent.knowTabs();
  assert.equal((await uia.tabs(7, box))[0].name, 'Live');
  assert.deepEqual(await uia.tabs(7, box, { identity: true }), [direct]);
  list.resolve([go, tab, { ...tab, name: 'Work - Memory usage: 123 MB', x: 300 },
    { ...tab, front: true, layer: 8 }, { ...tab, w: 12 }, { ...tab, y: 182 },
    { type: 50030, x: 600, y: 600, w: 1200, h: 800 }]);
  await Promise.all([outline, context]);
  assert.deepEqual(agent.strip.names, ['Inbox', 'Work']);
  assert.deepEqual(requests.map((m) => [m.kind, m.identity]), [['tabs', false], ['tabs', true]]);
});

test('missing, unrelated, outdated and empty outlines leave direct discovery available', async (t) => {
  const { agent, uia, list, requests } = browser(t);
  await agent.knowTabs();
  assert.deepEqual(agent.strip.names, ['Live']);
  agent.input.front = () => ({ id: 8, title: 'Big', exe: 'chrome' });
  const other = uia.outline(7);
  await agent.knowTabs();
  assert.equal(agent.strip.id, 8, 'same title in a different window');
  uia.changed = () => Date.now();
  agent.input.front = () => ({ id: 7, title: 'New', exe: 'chrome' });
  await agent.knowTabs();
  list.resolve([go, tab]);
  await other;
  assert.deepEqual(requests.map((m) => m.hwnd), [7, 8, 7]);
  uia.changed = () => 0;
  uia.lister.ask = async () => [go];
  agent.strip = null;
  await Promise.all([uia.outline(7), agent.knowTabs()]);
  assert.deepEqual(agent.strip.names, ['Live']);
  assert.equal(requests.length, 4);
});

test('a click or private visit during the outline invalidates its names', async (t) => {
  const { agent, uia, list, requests } = browser(t);
  const outline = uia.outline(7);
  await Promise.resolve();
  const context = agent.knowTabs();
  uia.changed = () => Date.now();
  list.resolve([go, tab]);
  await Promise.all([outline, context]);
  assert.ok(!agent.strip?.names?.length);
  uia.changed = () => 0;
  agent.strip = null;
  const next = uia.outline(7);
  await Promise.resolve();
  const pending = agent.knowTabs();
  const release = protect({ getNativeWindowHandle: () => Buffer.from([7, 0, 0, 0]) });
  release();
  await Promise.all([next, pending]);
  assert.ok(!agent.strip?.names?.length);
  assert.deepEqual(requests, []);
});

test('an outline arriving after a window switch cannot populate the tab cache', async (t) => {
  const { agent, uia, list, requests } = browser(t);
  const outline = uia.outline(7), context = agent.knowTabs();
  agent.input.front = () => ({ id: 8, title: 'Big', exe: 'chrome' });
  list.resolve([go, tab]);
  await Promise.all([outline, context]);
  assert.equal(agent.strip, null);
  assert.deepEqual(requests, []);
});

test('optional context never keeps retrying a slow empty browser after a named request', async (t) => {
  const { uia } = browser(t);
  let reads = 0;
  uia.scout.ask = async () => ++reads === 1 ? [] : [direct];
  assert.deepEqual(await uia.tabs(7, box, { contextUntil: Date.now() + 120 }), []);
  assert.equal(reads, 1);
  assert.equal((await uia.tabs(7, box))[0].name, 'Live');
});
