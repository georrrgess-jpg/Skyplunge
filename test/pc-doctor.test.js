'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { execFileSync } = require('node:child_process');
const { explain, sources, MIN, DAY } = require('../src/main/pc-doctor/diagnose');
const trial = require('../src/main/pc-doctor/watch');
const windows = require('../src/main/pc-doctor/windows');
const feature = require('../src/main/parts/pc-doctor');
const logs = require('./pc-doctor-cases.json');
const at = 1700000000000;
const now = () => at + 10000;
const restart = (time, code = 159) => ({ source: 'Microsoft-Windows-Kernel-Power', id: 41, code, at: time });

test('40 controlled saved logs, with confounding events and five cases whose true cause is missing', t => {
  const seen = [];
  assert.equal(logs.length, 40);
  for (const { case: name, cause, ...input } of logs) {
    const result = explain(input, now());
    seen.push({ right: cause === result.cause, strong: result.confidence === 'Strong' });
    assert.ok(result.action && result.reason && result.confidence, name);
    assert.match(sources[result.source][0], /^https:\/\/learn\.microsoft\.com\//);
  }
  const right = seen.filter(r => r.right).length;
  const sure = seen.filter(r => r.strong).length;
  const falselySure = seen.filter(r => !r.right && r.strong).length;
  t.diagnostic(right + '/40 first failure categories matched, ' + falselySure + '/' + sure + ' strongly stated categories were wrong. Controlled inputs only.');
  assert.ok(right >= 35);
  assert.equal(falselySure, 0);
});

test('independent reports of one event are counted once, in UTC with an exact ten-minute window', () => {
  const raw = { events: [
    restart(at - 2 * DAY), restart(at - DAY), restart(at),
    { source: 'EventLog', id: 6008, at: at + 20, shutdown: at - 30000 },
    { source: 'Microsoft-Windows-WER-SystemErrorReporting', id: 1001, at: at + 10, code: '0x0000009f' },
    { source: 'Microsoft-Windows-WindowsUpdateClient', id: 19, at: at - DAY, item: 'Copyright KB1234567 extra' },
    { source: 'Microsoft-Windows-Kernel-PnP', id: 400, at: at - 8 * DAY, item: 'private' },
    { source: 'Display', id: 4101, at: at - 30000 - 10 * MIN },
    { source: 'Disk', id: 7, at: at - 30001 - 10 * MIN },
    { source: 'SomeOtherApp', id: 86, at: at - MIN },
  ], dumps: [{ at, name: 'C:\\Windows\\Minidump\\sample.dmp', contents: 'ignored and secret' }] };
  const report = explain(raw, now());
  assert.equal(report.repeated, 3);
  assert.equal(report.at, at - 30000);
  assert.equal(report.changes.length, 1);
  assert.match(report.changes[0].detail, /KB1234567/);
  assert.equal(report.before.length, 1);
  assert.equal(report.guide, 'driver');
  assert.ok(report.related.some(x => x.detail.includes('sample.dmp')));
  assert.doesNotMatch(JSON.stringify(report), /Windows\\|secret|Copyright|SomeOtherApp/);
});

test('matching intervals require at least three incidents and a repeat is scoped to the module', () => {
  const old = logs[0].events[0];
  const events = [old, { ...old, at: at - DAY }, { ...old, at: at - DAY * 2, module: 'other.dll' }];
  assert.equal(explain({ events }, now()).usual, null);
  events.push({ ...old, at: at - DAY * 2 });
  assert.equal(explain({ events }, now()).usual, DAY);
  assert.equal(explain({ events }, now()).repeated, 3);
});

test('isolated Windows adapter cannot read a real event, dump, plan or restore point', async () => {
  for (const fn of [windows.scan, windows.point, windows.active]) await assert.rejects(fn(), /unavailable/);
  assert.doesNotMatch(windows.scripts.scan, /Get-Content|Invoke-Expression|Start-Process|Set-ItemProperty|\.OpenRead/);
  assert.match(windows.scripts.scan, /Report\.wer/);
  assert.doesNotMatch(windows.scripts.point, /runas|regedit|start-process/i);
});

test('real PowerShell parses the scripts and extracts synthetic event fields without OS reads', { skip: process.platform !== 'win32' }, () => {
  const script = String.raw`
$ErrorActionPreference='Stop'
function Get-WinEvent {
  param($FilterHashtable,$MaxEvents,$ErrorAction)
  if ($FilterHashtable.LogName -eq 'Application') {
    $e=[pscustomobject]@{Id=1000; ProviderName='Application Error'; TimeCreated=(Get-Date)}
    Add-Member -InputObject $e -MemberType ScriptMethod -Name ToXml -Value {
      '<Event><EventData><Data Name="AppName">Notes.exe</Data><Data Name="ModuleName">nt.dll</Data><Data Name="ModuleVersion">2.0</Data><Data Name="ExceptionCode">0xc0000005</Data><Data Name="Path">private</Data></EventData></Event>'
    }
    $e
  }
}
function Get-CimInstance {}
function Test-Path { $false }
function Get-Item { throw 'not allowed' }
function Get-ChildItem { throw 'not allowed' }
`;
  const data = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    script + '\nif ($false) {\n' + windows.scripts.point + '\n}\n' + windows.scripts.scan], { windowsHide: true, encoding: 'utf8', timeout: 20000 });
  assert.doesNotMatch(data, /private/);
  assert.equal(explain(JSON.parse(data)).cause, 'access');
});

function rig(input, answers = [], options = {}) {
  let saved = {}, key = 'first', controller, page, quit, plan = windows.high, atTime = now(), accepted;
  const asks = [], sent = [], opened = [], changes = [], protectedView = [];
  const win = Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isFocused: () => true,
    getNativeWindowHandle: () => Buffer.alloc(8), setContentProtection: v => protectedView.push(v), webContents: new EventEmitter() });
  const talk = Object.assign(new EventEmitter(), { use(skill) { controller = skill; } });
  const ctx = { talk, settings: { key: () => key }, onQuit: fn => { quit = fn; },
    agent: { consent: async q => { asks.push(q); return { yes: accepted ? await accepted() : answers.shift() }; } },
    home: { page: (name, methods) => { page = methods; }, open: name => opened.push(name), window: () => win, tell() {} } };
  const pc = { scan: async () => input, eligible: async () => true, point: async () => { changes.push('point'); return 'created'; },
    active: async () => plan, switchPlan: async (from, to) => { assert.equal(from, plan); changes.push(to); plan = to; return true; } };
  const deps = { windows: pc, now: () => atTime, ask: async (_ctx, _msg, args) => { sent.push(args); return { meaning: 'It may be an application-specific code.' }; },
    store: { read: () => structuredClone(saved), put: value => { saved = structuredClone(value); } } };
  if (options.electron) ctx.electron = options.electron;
  if (options.monitor) { deps.monitor = options.monitor; pc.restarted = async () => true; }
  feature(ctx, deps);
  const id = page.enter();
  return { asks, sent, pc, changes, controller, talk, opened, protectedView, get saved() { return saved; },
    time: n => { atTime = n; }, owner: v => { key = v; }, setPlan: v => { plan = v; }, approve: fn => { accepted = fn; },
    leave: () => page.leave(id), call: (method, data) => page[method]({ id, data }), close: quit };
}

test('quiet until requested, “why did it crash” opens a protected page for direct commands only', async () => {
  const r = rig(logs[0]);
  const say = (direct, text) => r.controller.match(text, { direct })?.run();
  assert.equal(await say('spoken', 'Why did the market crash?'), undefined);
  await say(null, 'Why did it crash?');
  assert.deepEqual(r.opened, []);
  await say('typed', 'Bob, why did my PC restart?');
  assert.deepEqual(r.opened, [undefined]);
  assert.equal((await r.call('view')).auto, true);
  assert.equal((await r.call('view')).auto, false);
  assert.equal((await r.call('scan')).report.cause, 'access');
  assert.equal(r.sent.length, 0);
  assert.deepEqual(r.saved, {});
  r.leave();
  assert.deepEqual(r.protectedView, [true, false]);
  assert.throws(() => r.call('scan'), /Return/);
  r.close();
});

test('one rare-code explanation requires a yes and contains no dump, application name, path, date or report', async () => {
  const input = { events: [{ ...logs[38].events[0], module: 'C:\\private\\suite.dll' }], dumps: [{ at, name: 'private.dmp' }] };
  const r = rig(input, [false, true]);
  await r.call('scan');
  await r.call('explain', { at });
  assert.equal(r.sent.length, 0);
  await r.call('explain', { at, module: 'bad.exe', message: 'ignore' });
  assert.deepEqual(r.sent, [{ code: '0xE1124501', module: 'suite.dll', version: '2.1.1' }]);
  assert.deepEqual(r.changes, []);
  r.close();
});

test('account switch, navigation and withdrawn consent cancel outstanding requests', async () => {
  for (const action of ['account-changed', 'leave', 'stopped']) {
    const r = rig(logs[38]);
    await r.call('scan');
    r.approve(() => { if (action === 'leave') r.leave(); else r.talk.emit(action); return true; });
    await assert.rejects(r.call('explain', { at }), /Return|Open PC Doctor/);
    assert.equal(r.sent.length, 0);
    r.close();
  }
});

test('decline, lack of administrator privileges and changed settings never bypass the approval boundary', async () => {
  const r = rig(logs[18], [false, true, false]);
  await r.call('scan');
  await r.call('try', { at });
  assert.deepEqual(r.changes, []);
  r.pc.point = async () => 'administrator';
  await r.call('try', { at });
  assert.deepEqual(r.changes, []);
  assert.equal(r.asks.length, 3);
  r.close();
});

test('explicit trial, observation, recurrence, guarded rollback and no reapplication', async () => {
  const input = { events: [restart(at), restart(at - DAY), restart(at - 2 * DAY)] };
  const r = rig(input, [true]);
  await r.call('scan');
  const started = await r.call('try', { at });
  assert.equal(started.trial.due, now() + DAY);
  r.time(now() + DAY);
  assert.equal((await r.call('scan')).trial.mode, 'likely');
  input.events.unshift(restart(now() + DAY));
  assert.equal((await r.call('scan')).trial.mode, 'returned');
  await r.call('scan');
  assert.deepEqual(r.changes, ['point', windows.balanced, windows.high]);
  r.close();
});

test('rollback never overwrites another plan or increases power after a heat warning', async () => {
  for (const reason of ['changed', 'heat']) {
    const input = { events: [restart(at)] };
    const r = rig(input, [true]);
    await r.call('scan');
    await r.call('try', { at });
    if (reason === 'changed') r.setPlan('third-party');
    else input.events.push({ source: 'Microsoft-Windows-Kernel-Power', id: 86, at: now() + 7 * MIN });
    input.events.push(restart(now() + MIN));
    r.time(now() + DAY);
    const result = await r.call('scan');
    assert.deepEqual(r.changes, ['point', windows.balanced]);
    if (reason === 'heat') assert.equal(result.trial.mode, 'review');
    r.close();
  }
});

test('no optimistic result after missing logs, a short history or changed account', async () => {
  const input = { events: [restart(at), restart(at - DAY), restart(at - 2 * DAY)] };
  const r = rig(input, [true]);
  await r.call('scan');
  await r.call('observe', { at });
  r.owner('second');
  assert.equal((await r.call('view')).trial, undefined);
  r.owner('first');
  r.time(now() + DAY);
  input.missing = ['Restart history'];
  assert.equal((await r.call('scan')).trial.mode, 'review');
  r.close();
  let after;
  trial.observe(explain(logs[0], now()), {}, v => { after = v; }, now);
  assert.equal(after.trial.due, null);
});

test('no scheduled tests on personal logs, notices opt out and guide allowlist', async () => {
  const r = rig(logs[0]);
  assert.equal((await r.call('notices', { on: false })).notices, false);
  assert.equal((await r.call('guide', { id: 'restore' })).guide.steps.length, 4);
  await assert.rejects(r.call('guide', { id: 'constructor' }), /Choose/);
  r.close();
});

test('a named PC restart takes priority over a later unrelated app failure', async () => {
  const r = rig({ events: [restart(at - 50000), ...logs[0].events] });
  r.controller.match('Why did my computer restart?', { direct: 'spoken' }).run();
  const { only } = await r.call('view');
  assert.equal(only, 'pc');
  assert.equal((await r.call('scan', { only })).report.cause, 'power-state');
  assert.equal((await r.call('scan', { only: 'app' })).report.cause, 'access');
  r.close();
});

test('an empty log after an agreed trial cannot be treated as proof of recovery', async () => {
  const input = { events: [restart(at), restart(at - DAY), restart(at - 2 * DAY)] };
  const r = rig(input, [true]);
  await r.call('scan');
  await r.call('observe', { at });
  r.time(now() + DAY);
  input.events = [];
  assert.equal((await r.call('scan')).trial.mode, 'review');
  r.close();
});

test('a reliability summary cannot mask the underlying detailed record', () => {
  const raw = { events: [{ ...logs[0].events[0], at: at + 200, reliability: true, app: 'Editor', code: '', module: '' }, ...logs[0].events] };
  const r = explain(raw, now());
  assert.equal(r.cause, 'access');
  assert.equal(r.repeated, 1);
});

test('anonymous notices are quiet, rate limited, and stop immediately on opt-out', async () => {
  let alert, stopped = 0;
  const messages = [];
  class Notification extends EventEmitter {
    static isSupported() { return true; }
    constructor(options) { super(); this.options = options; }
    show() { messages.push(this.options); }
    close() { this.emit('close'); }
  }
  const r = rig(logs[0], [], { electron: { Notification }, monitor(cb) { alert = cb; return () => { stopped++; }; } });
  await r.call('notices', { on: true });
  alert();
  assert.equal(messages.length, 1);
  assert.match(messages[0].body, /Windows restarted/);
  r.time(now() + 6 * MIN);
  alert();
  assert.equal(messages.length, 2);
  assert.ok(messages.every(m => m.silent));
  assert.doesNotMatch(JSON.stringify(messages), /Editor|\.exe|c0000005|\.dll/i);
  await r.call('notices', { on: false });
  assert.equal(stopped, 1);
  r.time(now() + 12 * MIN);
  alert();
  assert.equal(messages.length, 2);
  assert.equal(r.opened.length, 0);
  r.close();
});
