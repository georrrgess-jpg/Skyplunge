'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const { Store, sound } = require('../src/main/widgets/store');
const { tools } = require('../src/main/daily/desktop');
const { playwright, serve } = require('./access-checks');

test('Desktop tools keeps only known pins and remains a single widget across restore and restart', (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-tools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'widgets.json'), store = new Store(file);
  const first = store.add({ kind: 'quick', key: 'bad', data: { pins: ['paper', 'paper', '__proto__', 'play', {}, ['finish']], private: 'ignored' } });
  assert.equal(first.key, 'desktop-tools');
  assert.equal(first.title, 'Desktop tools');
  assert.deepEqual(first.data, { pins: ['paper', 'play'] });
  store.edit(first.id, { open: false, folded: true, fit: { width: 420 } });
  const next = store.add({ kind: 'quick' });
  assert.equal(first.id, next.id);
  assert.equal(next.fit.width, 420);
  assert.equal(next.folded, false);
  assert.deepEqual(next.data.pins, ['paper', 'play']);
  store.remove(first.id);
  const fresh = store.add({ kind: 'quick', data: { pins: Object.keys(tools) } });
  assert.deepEqual(store.restore(first.id), []);
  assert.equal(fresh.data.pins.length, 8);
  store.save();
  fs.writeFileSync(file, JSON.stringify({ items: [fresh, first] }));
  const reopened = new Store(file);
  assert.deepEqual(reopened.of('quick').map((w) => w.id), [fresh.id]);
});

test('the gallery and voice command share a widget and only its visible pins can navigate', async (t) => {
  // Keep the widget IPC bus to exercise the same sender and action checks as a real window.
  const ipcMain = new EventEmitter(), load = Module._load;
  try {
    Module._load = function (name, ...rest) {
      return name === 'electron' ? { powerMonitor: new EventEmitter(), ipcMain } : load.call(this, name, ...rest);
    };
    require('../src/main/parts/widgets');
  } finally {
    Module._load = load;
  }
  const pages = new Map(), { ctx, widgets, last, quit } = await require('./whole').whole(t, { pages });
  const { store, wins, draw } = widgets.inside;
  ctx.parts.quick = require('../src/main/parts/quick')(ctx);
  const shown = [];
  const updates = [];
  ctx.home.open = (name) => shown.push(name);
  ctx.home.tell = (page, data) => { if (page === 'quick') updates.push(data); };
  const gallery = pages.get('widgets');
  const id = gallery.add({ what: 'quick' });
  ctx.talk.desktopCommand('Pin my desktop tools', 'spoken').run();
  assert.deepEqual(store.of('quick').map((w) => w.id), [id]);
  assert.equal(gallery.list().items.find((w) => w.id === id).sub, '6 shortcuts');
  draw();
  const [host] = wins.values(), sender = host.win.webContents;
  ipcMain.emit('widgets:ready', { sender });
  const card = last('widgets:list').items.find((w) => w.id === id);
  assert.equal(card.startCorner, 'top left');
  assert.deepEqual(card.data.shortcuts[0], ['paper', ...tools.paper]);
  const launch = (tool, from = sender) => ipcMain.emit('widgets:act', { sender: from }, { id, act: 'launch', tool });
  launch('paper', {});
  launch('play');
  launch('constructor');
  launch(['dinner']);
  store.edit(id, { folded: true });
  launch('dinner');
  store.edit(id, { folded: false });
  launch('paper');
  launch('shopping');
  launch('quick');
  ctx.parts.quick.pin(false);
  draw();
  assert.deepEqual(updates.at(-1), { update: true });
  launch('paper');
  assert.deepEqual(shown, ['paper', 'dinner', 'quick']);
  assert.equal(ipcMain.listenerCount('widgets:act'), 1);
  quit();
  assert.equal(ipcMain.listenerCount('widgets:act'), 0);
  assert.equal(launch('paper'), false, 'an old renderer cannot issue commands after shutdown');
});

const browserTool = playwright();
test('desktop controls keep keyboard focus, fit narrow cards and respect reduced motion', { skip: !browserTool }, async (t) => {
  const place = await serve();
  t.after(() => place.close());
  const browser = await browserTool.chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const events = {};
    window.sent = [];
    window.bobApi = { ease: {}, on: (key, fn) => (events[key] ||= []).push(fn), send: (key, data) => window.sent.push([key, data]) };
    window.show = (card) => events['widgets:list'].forEach((fn) => fn({ items: [card] }));
  });
  await page.goto(place.base + '/widgets.html');
  const w = sound({ kind: 'quick' });
  const show = async (ids, width) => page.evaluate((card) => window.show(card), {
    ...w, startCorner: 'top left', fit: { width }, data: { shortcuts: ids.map((id) => [id, ...tools[id]]) },
  });
  const pins = ['paper', 'dinner', 'finish', 'play', 'paperwork', 'shopping', 'evidence', 'sidekick'];
  await show(pins, 276);
  await page.evaluate(() => document.fonts.ready);
  const paper = page.getByRole('button', { name: 'Morning paper' });
  assert.equal(await paper.count(), 1);
  assert.equal(await page.locator('.w-shortcut:has(svg path)').count(), pins.length);
  assert.ok(await paper.evaluate((b) => b.getBoundingClientRect().left < innerWidth / 2 && parseFloat(getComputedStyle(b).transitionDuration) <= 0.001));
  await paper.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await show(pins, 200);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.tool), 'dinner');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.w-quick button')].every((b) => b.scrollWidth <= b.clientWidth && b.getBoundingClientRect().bottom <= innerHeight)), true);
  await show(['paper', 'play'], 360);
  assert.equal(await page.getByRole('button', { name: 'Customize desktop tools' }).evaluate((b) => b === document.activeElement), true);
  await page.keyboard.press('Space');
  assert.deepEqual(await page.evaluate(() => window.sent.filter(([key]) => key === 'widgets:act').map(([, d]) => d.tool)), ['paper', 'quick']);
  assert.deepEqual(errors, []);
});

test('a countdown and the dice are added from the gallery, and what makes no sense is refused in plain words', async (t) => {
  const pages = new Map(), { widgets } = await require('./whole').whole(t, { pages }), { store } = widgets.inside, gallery = pages.get('widgets');
  const added = (data) => { const id = gallery.add(data); return store.items.find((w) => w.id === id); };
  const next = new Date().getFullYear() + 1, trip = added({ what: 'countdown', title: 'Lisbon', day: `${next}-06-05`, time: '' });
  assert.deepEqual([trip.kind, trip.title, trip.data.whole, trip.data.at], ['countdown', 'Lisbon', true, +new Date(next, 5, 5)]);
  const hour = added({ what: 'countdown', day: `${next}-06-05`, time: '18:30' });
  assert.deepEqual([hour.title, hour.data.whole, hour.data.at], ['Countdown', false, +new Date(next, 5, 5, 18, 30)]);
  assert.throws(() => gallery.add({ what: 'countdown', day: '2020-01-01' }), /over already/);
  for (const day of ['', undefined, 'June', { toString: () => '2030-01-01x' }]) assert.throws(() => gallery.add({ what: 'countdown', day }), /Pick the day/);
  const dice = added({ what: 'pick', mode: 'dice', n: 2 });
  assert.deepEqual([dice.title, dice.data.stay, dice.data.result.length], ['Dice', true, 2], 'they stay, and show a side from the start');
  const dinner = added({ what: 'pick', mode: 'choice', options: ['Pizza', '', 'Sushi'] });
  assert.deepEqual([dinner.data.options, dinner.data.result], [['Pizza', 'Sushi'], []]);
  assert.throws(() => gallery.add({ what: 'pick', mode: 'choice', options: ['Pizza'] }), /at least two/);
  assert.throws(() => gallery.add({ what: 'pick', mode: 'cards' }), /Choose a coin/);
});

test('a monitor that is plugged in again and again leaves nothing of the widgets behind', async (t) => {
  const { EventEmitter } = require('node:events');
  const { ctx: whole } = await require('./whole').whole(t, {}), made = [], quit = [];
  const at = (id, x) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 }, workArea: { x, y: 0, width: 1920, height: 1040 } });
  const one = at(1, 0), two = at(2, 1920);
  const { Reach } = require('../src/main/reach');
  const ctx = { ...whole, reach: new Reach(whole.input), onQuit: (fn) => quit.push(fn), screen: Object.assign(new EventEmitter(), { getCursorScreenPoint: () => ({ x: 5, y: 900 }) }), makeWindow: () => {
    const w = Object.assign(new EventEmitter(), { gone: false, isDestroyed: () => w.gone, destroy() { w.gone = true; w.emit('closed'); }, getBounds: () => one.bounds, webContents: { on() {} } });
    made.push(w);
    return new Proxy(w, { get: (o, k) => (k in o ? o[k] : () => {}) });
  } };
  let there = [one, two];
  ctx.screen.getAllDisplays = () => there;
  ctx.screen.getPrimaryDisplay = () => one;
  const { store, wins, draw } = require('../src/main/parts/widgets')(ctx).inside;
  t.after(() => quit.forEach((fn) => fn()));
  const w = store.add({ kind: 'note', data: { text: 'Milk' } });
  store.edit(w.id, { place: { corner: 'top left', screen: { id: 2, bounds: two.bounds } } });
  for (let i = 0; i < 5; i++) {
    there = [one, two];
    ctx.screen.emit('display-added');
    draw();
    assert.ok(wins.has(2));
    there = [one];
    ctx.screen.emit('display-removed');
    draw();
    assert.deepEqual([...wins.keys()], [1]);
  }
  assert.ok(made.length > 5);
  assert.equal(ctx.reach.all.length, 1, 'F6 does not go through windows that are no more');
  assert.equal(store.get(w.id).place.screen.id, 2, 'and the note goes home when its monitor is back');
});
