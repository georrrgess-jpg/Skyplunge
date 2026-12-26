'use strict';
// Where the features of 2.1 plug in: lore for the model, begin and did, and Bob's own window.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { makeHome } = require('../src/main/home');

test('what Bob knows goes along with a request, and a job tells when it begins and what it did', async (t) => {
  const r = rig(t), { agent } = r;
  const seen = [];
  agent.lore.push(({ texts, fresh }) => (/dana/i.test(texts.join(' ')) ? `Dana is the user's manager. fresh=${fresh}` : ''));
  agent.on('begin', (b) => seen.push(`begin ${b.text}`));
  agent.on('did', ({ cmd }) => seen.push(`did ${cmd.op}`));
  r.script.push({ text: 'key ctrl+s\ndone Saved.\n' });
  const over = new Promise((resolve) => agent.once('finished', resolve));
  agent.send('Write to Dana');
  await over;
  assert.match(JSON.stringify(r.requests[0].input), /\[Dana is the user's manager\. fresh=true\]/);
  assert.deepEqual(seen, ['begin Write to Dana', 'did key', 'did done']);
});

test('only Bob’s own window reaches the pages, and a failure comes back in words', async () => {
  let handler;
  const wc = {}, win = { isDestroyed: () => false, webContents: wc, once() {}, show() {}, focus() {} };
  const home = makeHome({ ipcMain: { handle: (_c, fn) => (handler = fn) }, makeWindow: () => win, send() {}, screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) }, ROOT: '/', isWin: true });
  home.page('memory', { list: () => [1], fail: () => { throw new Error('No such thing.'); } });
  await assert.rejects(handler({ sender: wc }, { page: 'memory', name: 'list' }), /not allowed/); // no window yet
  home.open('memory');
  assert.deepEqual(await handler({ sender: wc }, { page: 'home', name: 'start' }), { page: 'memory', pages: ['memory'] });
  assert.deepEqual(await handler({ sender: wc }, { page: 'memory', name: 'list' }), { ok: true, value: [1] });
  assert.deepEqual(await handler({ sender: wc }, { page: 'memory', name: 'fail' }), { ok: false, message: 'No such thing.' });
  await assert.rejects(handler({ sender: {} }, { page: 'memory', name: 'list' }), /not allowed/);
  await assert.rejects(handler({ sender: wc }, { page: 'memory', name: 'constructor' }), /not allowed/);
});

test('a page that is asked for while his window still loads is the one that comes up', async () => {
  let handler;
  const sent = [], wc = {}, win = { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, webContents: wc, once() {}, show() {}, focus() {} };
  const home = makeHome({ ipcMain: { handle: (_c, fn) => (handler = fn) }, makeWindow: () => win, send: (_w, ...what) => sent.push(what), screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) }, ROOT: '/', isWin: true });
  const says = (name) => handler({ sender: wc }, { page: 'home', name });
  home.open('welcome');
  assert.equal((await says('start')).page, 'welcome');
  home.open('study');
  assert.deepEqual(sent, [], 'nobody listens yet');
  assert.equal(await says('there'), 'study');
  home.open('tasks');
  assert.deepEqual(sent, [['home:go', 'tasks']], 'from then on it goes there at once');
});

test('opened quietly, his window leaves the keyboard where it is, also when it has to be made first', () => {
  const log = [];
  let ready, visible = false;
  const win = { isDestroyed: () => false, isVisible: () => visible, isMinimized: () => false, isFocused: () => false, webContents: {}, once: (_n, fn) => (ready = fn), show: () => log.push('show'), focus: () => log.push('focus'), showInactive: () => log.push('quiet'), flashFrame: () => log.push('flash') };
  let handler;
  const home = makeHome({ ipcMain: { handle: (_c, fn) => (handler = fn) }, makeWindow: () => win, send() {}, screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) }, ROOT: '/', isWin: true });
  home.open('review', { quiet: true });
  assert.ok(ready);
  return handler({ sender: win.webContents }, { page: 'home', name: 'there' }).then(() => {
    assert.deepEqual(log, ['quiet']);
    visible = true;
    home.open('review', { quiet: true });
    assert.deepEqual(log, ['quiet', 'flash']);
    home.open('review');
    assert.deepEqual(log.slice(2), ['show', 'focus']);
  });
});
