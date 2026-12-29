'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Mover } = require('../src/main/desk/mover');
const { destination } = require('../src/main/pc/destinations');
const { target, goal, belongs, landmark, prepare } = require('../src/main/desk/task-room');
const win = process.env.SystemRoot || 'C:\\Windows';
const page = destination('open advanced display settings');
const screen = () => ({ id: 'left', scale: 1.5, work: { x: -1920, y: 0, w: 1920, h: 1040 } });
const start = () => ({ state: 'normal', x: -1400, y: 280, w: 660, h: 460 });

test('fit stays inside the original usable area on mixed DPI and portrait displays', () => {
  for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
    for (const work of [
      { x: -1920, y: -300, w: 1920, h: 1040 }, { x: 80, y: -1800, w: 1080, h: 1800 },
      { x: 0, y: 45, w: 1366, h: 723 }, { x: 3840, y: 240, w: 2560, h: 1400 },
    ]) {
      for (const kind of ['settings', 'explorer', 'manager', 'spreadsheet', 'editor']) {
        const now = { state: 'normal', x: work.x + 19, y: work.y + 12, w: 380 * scale, h: 210 * scale, monitor: { work, scale } };
        const next = goal(now, kind);
        assert.ok(next && next.w >= now.w && next.h >= now.h);
        assert.ok(next.x >= work.x && next.y >= work.y);
        assert.ok(next.x + next.w <= work.x + work.w && next.y + next.h <= work.y + work.h);
        assert.equal(goal({ ...next, monitor: now.monitor }, kind), null, 'a second fit must do nothing');
      }
    }
  }
});

test('a normal-sized, maximized, minimized, docked, spanning or implausibly small frame stays as it is', () => {
  const now = { ...start(), monitor: screen() };
  for (const change of [{ w: 1200, h: 720 }, { state: 'max' }, { state: 'min' }, { x: -1920, y: 0, w: 960, h: 520 }, { x: -500 }, { h: 80 }, { x: NaN }, { monitor: {} }]) {
    assert.equal(goal({ ...now, ...change }, 'settings'), null, JSON.stringify(change));
  }
  assert.equal(goal(now, 'unknown'), null);
  assert.equal(goal({ ...now, w: 1800, x: -1840 }, 'settings').w, 1800, 'a short frame only grows in height');
});

test('Explorer must be the requested folder, other apps need a new window and matching executable and class', () => {
  const w = { id: 7, exe: 'explorer', title: 'Downloads - File Explorer', front: true };
  const identity = { path: win + '\\explorer.exe', title: w.title, className: 'CabinetWClass', pid: 7 };
  const downloads = destination('take me to downloads in file explorer'), before = new Set([7]);
  assert.ok(belongs(w, identity, downloads, before));
  for (const changes of [{ className: '#32770' }, { title: 'Music' }, { path: 'C:\\Other\\explorer.exe' }, { pid: 0 }]) {
    assert.equal(belongs(w, { ...identity, ...changes }, downloads, before), false);
  }
  assert.equal(belongs(w, identity, destination('open my music folder'), before), false);
  assert.equal(belongs(w, identity, target('file explorer'), before), false);
  assert.equal(belongs(w, identity, target('file explorer'), new Set()), true);
  const excel = target('Microsoft Excel'), book = { ...w, exe: 'excel', title: 'Book1 - Excel' };
  const office = { ...identity, path: 'C:\\Office\\Excel.exe', className: 'XLMAIN', title: book.title };
  assert.ok(belongs(book, office, excel, new Set()));
  assert.equal(belongs(book, office, excel, before), false);
  assert.equal(belongs(book, { ...office, className: 'Splash' }, excel, new Set()), false);
  assert.equal(belongs({ ...book, front: false }, office, excel, new Set()), false);
  for (const name of ['a game', 'chrome', 'cmd.exe', 'password manager', 'Visual Studio Code - Settings', 'constructor']) assert.equal(target(name), undefined);
});

const heading = () => ({ type: 50020, name: 'Advanced display', x: -1340, y: 320, w: 112, h: 18 });
test('a heading must be on this page and screen, not a similarly named button or side menu', () => {
  for (const change of [{ type: 50000 }, { type: 50005 }, { name: 'Display' }, { x: 45 }, { y: -3 }]) {
    assert.equal(landmark({ items: [{ ...heading(), ...change }] }, page, start()), false);
  }
  assert.equal(landmark({ items: [heading()] }, page, start()), true);
});

function example() {
  const monitor = screen(), after = [], done = [], messages = [], controller = new AbortController();
  const w = { id: 31, exe: 'systemsettings', title: 'Settings', front: true };
  const identity = { pid: 144, path: win + '\\ImmersiveControlPanel\\SystemSettings.exe', className: 'ApplicationFrameWindow', title: w.title, scale: 1.5, work: { ...monitor.work } };
  const state = { stamp: 77, frame: start(), current: true, front: 31, game: false, identity, monitor, after, done, messages, controller };
  const input = {
    raw: { foreground: () => state.front, inputStamp: () => state.stamp, buttonDown: () => state.dragging },
    listWindows: () => [w], front: () => w, taskWindow: () => ({ ...identity }), placement: () => ({ ...state.frame }),
    frame: () => ({ ...state.frame }), programOf: () => ({ pid: identity.pid }),
    windowInfo: () => ({ x: -1920, y: 0, width: 1920, height: 1040 }),
    popupsOver: () => state.popup ? [7] : [],
    fitWindow(id, next, still) {
      state.atApply?.();
      if (!still()) return false;
      after.push({ id, next });
      state.frame = { ...next };
      return true;
    },
    raise: assert.fail, putWindow: assert.fail, combo: assert.fail, focusWindow: assert.fail,
  };
  const ctx = {
    input, isWin: true, agent: {}, eyes: {}, settings: { get: (key) => state[key], keyGeneration: 0 },
    talk: { env: {}, request: 0, epoch: 0, emit: (event, msg) => messages.push([event, msg]), use() {} },
    parts: { undo: { inside: { done: (step, info) => done.push({ step, info }) } }, sidekick: { isGame: () => state.game } },
    uia: { outline: async () => { state.onRead?.(); return { items: [heading()] }; } },
  };
  const mover = new Mover({ input, monitors: { list: () => [monitor], of: () => ({ ...monitor, work: { ...monitor.work } }) }, front: assert.fail });
  return Object.assign(state, { ctx, mover, prepare: () => prepare(ctx, mover, page, new Set(), () => state.current, controller.signal) });
}

test('fit records the original and observed frames once in Undo without moving focus or invoking held moves', async () => {
  const b = example();
  assert.ok(await b.prepare()());
  assert.equal(b.after.length, 1);
  assert.equal(b.done.length, 1);
  assert.equal(b.mover.last, null);
  assert.deepEqual(b.after[0].next, goal({ ...start(), monitor: b.monitor }, 'settings'));
  const identity = { id: 31, name: 'Windows Settings', exe: 'systemsettings' };
  assert.deepEqual(b.done[0].step, { op: 'windows', was: [{ ...identity, ...start() }], after: [{ ...identity, ...b.after[0].next }] });
  assert.equal(b.messages[0][0], 'local-caption');
  assert.match(b.messages[0][1].text, /Undo/);
});

test('intervening input, a stale request, protected activity or a race at the final frame check cancels a fit', async () => {
  await Promise.all([
    (b) => b.controller.abort(), (b) => b.current = false, (b) => b.stamp++, (b) => b.ctx.talk.request++,
    (b) => b.ctx.talk.epoch++, (b) => b.ctx.settings.keyGeneration++, (b) => b.approval = 'always',
    (b) => b.ctx.eyes.locked = true, (b) => b.ctx.agent.assistPrivate = () => true, (b) => b.ctx.input.share = { work: () => 5 },
    (b) => b.ctx.agent.running = true, (b) => b.ctx.agent.approval = {}, (b) => b.mover.holding.add(31),
    (b) => b.popup = true, (b) => b.dragging = true, (b) => b.game = true, (b) => b.front++,
    (b) => b.identity.pid++, (b) => b.identity.title = 'Other', (b) => b.identity.work.h--,
    (b) => b.monitor.scale = 1, (b) => b.monitor.id = 'changed', (b) => b.frame.x++, (b) => b.frame.state = 'max',
    (b) => b.ctx.input.taskWindow = () => null,
  ].map(async (change) => {
    const b = example();
    b.atApply = () => change(b);
    await b.prepare()();
    assert.deepEqual(b.after, [], String(change));
    assert.deepEqual(b.done, [], String(change));
  }));
  const b = example();
  b.onRead = () => b.stamp++;
  await b.prepare()();
  assert.deepEqual(b.after, []);
});

test('no resize without a working undo path, input timestamp, UI Automation or permission', () => {
  for (const change of [(b) => b.ctx.parts.undo = null, (b) => b.stamp = null, (b) => b.ctx.uia = null, (b) => b.approval = 'always', (b) => b.ctx.isWin = false]) {
    const b = example();
    change(b);
    assert.equal(b.prepare(), undefined, String(change));
  }
});

test('a page replaced inside Settings or a new account during an asynchronous move cannot inherit the old action', async () => {
  const a = example(), b = example();
  let reads = 0;
  a.ctx.uia.outline = async () => ({ items: [++reads === 1 ? heading() : { ...heading(), name: 'Power' }] });
  const frame = b.ctx.input.fitWindow;
  b.ctx.input.fitWindow = (...args) => {
    const sent = frame(...args);
    b.ctx.settings.keyGeneration++;
    return sent;
  };
  await Promise.all([a.prepare()(), b.prepare()()]);
  assert.equal(reads, 2);
  assert.deepEqual(a.after, []);
  assert.equal(b.after.length, 1);
  assert.deepEqual(b.done, []);
  assert.deepEqual(b.messages, []);
});

test('the real desktop launch hook handles a Settings page and a folder and cancels a superseded launch', async () => {
  const b = example(), { ctx } = b, launches = [];
  const bounds = { x: -1280, y: 0, width: 1280, height: 720 }, workArea = { ...bounds, height: 693.33 };
  ctx.screen = { getAllDisplays: () => [{ id: 'left', scaleFactor: 1.5, bounds, workArea }] };
  ctx.agent.open = async (name) => launches.push(name);
  ctx.agent.openFolder = async (name) => launches.push(name);
  ctx.parts.desk = require('../src/main/parts/desk')(ctx);
  const wait = async (n) => {
    for (let tick = 0; b.done.length < n && tick < 100; tick++) await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(b.done.length, n);
  };
  const app = { name: page.name, cmd: page.cmd, destination: page };
  await ctx.agent.open(page.name, app);
  assert.equal(b.after.length, 0, 'ordinary opening is never held up by a fit');
  await wait(1);
  b.frame = start();
  await ctx.agent.open(page.name, app);
  await ctx.agent.open('Calculator');
  await new Promise((resolve) => setTimeout(resolve, 220));
  assert.equal(b.done.length, 1);
  // The established local launcher passes a normal app descriptor. It
  // carries no extra destination metadata from the PC skill.
  ctx.uia.outline = async () => ({ items: [{ ...heading(), name: 'Bluetooth' }] });
  await ctx.agent.open('Bluetooth settings', { name: 'Bluetooth settings', cmd: ['explorer.exe', 'ms-settings:bluetooth'] });
  await wait(2);
  assert.equal(b.done[1].step.was[0].name, 'Windows Settings');
  b.frame = start();
  Object.assign(ctx.input.front(), { exe: 'explorer', title: 'Downloads' });
  Object.assign(b.identity, { title: 'Downloads', className: 'CabinetWClass', path: win + '\\explorer.exe' });
  await ctx.agent.openFolder('downloads');
  await wait(3);
  assert.deepEqual(launches, [page.name, page.name, 'Calculator', 'Bluetooth settings', 'downloads']);
  assert.equal(b.done[2].step.was[0].name, 'File Explorer');
});
