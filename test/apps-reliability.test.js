'use strict';
// Synthetic Start menu entries and windows only. No enumeration or launch on the host.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Apps, findWindow } = require('../src/main/apps');
const { plan } = require('../src/main/local');

const catalog = (...names) => Object.assign(new Apps(), { list: names.map((name) => ({ name })) });

test('exact names and aliases skip fuzzy scoring, even on the first lookup after a refresh', () => {
  const apps = catalog('Paint.NET', 'Paint', 'Task Manager', 'Google Chrome', 'Chrome');
  apps.search = () => assert.fail('scanned the catalogue for a known app');
  assert.equal(apps.find('MS Paint', 80), apps.list[1]);
  assert.equal(apps.find('mspaint.exe'), apps.list[1]);
  assert.equal(apps.find('taskmgr'), apps.list[2]);
  assert.equal(apps.find('chrome'), apps.list[3], 'first exact match in menu order');
  apps.list = [...apps.list].reverse();
  assert.equal(apps.find('Chrome', 80), apps.list[0]);
  apps.list.push({ name: 'Calculator' });
  assert.equal(apps.find('calc'), apps.list[5]);
});

test('an explicit request for Paint is never redirected to a different editor', () => {
  for (const app of ['Paint 3D', 'Paint.NET']) {
    const apps = catalog(app);
    assert.equal(apps.find('Microsoft Paint', 80), null);
    assert.equal(apps.find('MS Paint'), null);
    assert.equal(apps.find(app, 80), apps.list[0]);
  }
  assert.equal(catalog('Git Bash', 'Git GUI').find('git', 80), null);
});

test('recognizes already-open native applications by process despite translated or changing titles', () => {
  for (const [name, exe] of [['MS Paint', 'mspaint'], ['calc', 'calculatorapp'], ['Task Manager', 'taskmgr'], ['Windows Settings', 'systemsettings'], ['Windows Terminal', 'windowsterminal'], ['Outlook', 'olk'], ['cmd', 'cmd']]) {
    const page = { title: name, exe: 'chrome' }, native = { title: 'Sin título', exe, minimized: true };
    assert.equal(findWindow([page], name, true), null, name);
    assert.equal(findWindow([page, native, { ...native }], name, true), native, name);
    assert.equal(findWindow([page], name), page, 'explicit title lookup remains possible');
  }
  const host = { title: 'Calculator', exe: 'applicationframehost' };
  assert.equal(findWindow([host], 'calc', true), host);
  assert.equal(findWindow([host], 'settings', true), null);
  assert.equal(findWindow([{ title: 'PowerShell', exe: 'windowsterminal' }], 'cmd', true), null);
});

test('a local switch goes straight to the running Paint window, and opening MS Paint resolves locally', () => {
  const apps = catalog('Paint.NET', 'Paint');
  const windows = [{ id: 9, title: 'Apple.png', exe: 'mspaint' }];
  const env = { findApp: (n) => apps.find(n, 80), findWindow: (n, exact) => findWindow(windows, n, exact) };
  const focus = plan('Switch to MS Paint', env), open = plan('Open MS Paint', env);
  assert.ok(focus.complete && open.complete);
  assert.equal(focus.steps[0].kind, 'focus');
  assert.equal(focus.steps[0].window, 9);
  assert.equal(open.steps[0].app, apps.list[1]);
});

test('a broken shortcut cannot shadow a built-in or discard healthy entries', async () => {
  const apps = catalog();
  const read = (rows) => apps.loadWindows((file, args, opts, done) => done(null, JSON.stringify(rows)));
  const healthy = { Name: 'Notes', AppID: 'vendor.notes!App' };
  const rows = await read([null, {}, { Name: 'Paint', AppID: ' ' }, { Name: 1, AppID: 'a' }, healthy]);
  assert.deepEqual(rows, [{ name: 'Notes', cmd: ['explorer.exe', 'shell:AppsFolder\\vendor.notes!App'] }]);
  assert.deepEqual(await read(healthy), rows);
  await assert.rejects(read([null]), /no usable/);
});
