'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, word, display } = require('./play-rig');
const { pauseFor, covers } = require('../src/main/play/context');
const { CHECK_MS, CLEAR_MS, READY_MS } = require('../src/main/play/visit');
const { windows } = require('../src/main/play/windows');

test('calls and screen sharing stay hidden even behind other windows and while muted or minimized', () => {
  for (const exe of ['Zoom', 'cpthost', 'ms-teams.exe', 'Teams', 'Webex', 'Skype', 'atmgr']) {
    assert.equal(pauseFor({ exe, title: 'Chat', minimized: true }), 'call', exe);
  }
  for (const title of ['Meet - abc-defg-hij', 'weekly standup | Google Meet - Chrome', 'Microsoft Teams meeting', 'Zoom Webinar', 'In a call', 'Slack huddle']) {
    assert.equal(pauseFor({ exe: 'chrome', title }), 'call', title);
  }
  for (const title of ['Sharing your screen', 'meet.google.com is sharing a window', 'Stop sharing', 'Your display is being shared', 'Screen sharing', 'Presenting to everyone']) {
    assert.equal(pauseFor({ title }), 'sharing', title);
  }
  for (const exe of ['mstsc', 'quickassist', 'obs64', 'AnyDesk.exe', 'RustDesk', 'TeamViewer', 'remoting_host']) {
    assert.equal(pauseFor({ exe, title: '' }), 'sharing', exe);
  }
  for (const w of [word(), { exe: 'chrome', title: 'Zooming a picture' }, { exe: 'excel', title: 'Meeting schedule' }, { exe: 'discord', title: 'General' }]) {
    assert.equal(pauseFor(w), '');
  }
});

test('a direct invitation while blocked never creates a window or waits to launch later', () => {
  const full = { x: -1920, y: -380, w: 1920, h: 1080 };
  const displays = [display(1, 0, 0, 1440, 900), display(2, -1920, -380, 1920, 1080)];
  assert.ok(covers(full, [full]));
  for (const desktop of [
    { reason: 'sharing' }, { reason: 'capture' }, { reason: 'away' }, { reason: 'game' }, { reason: 'unknown' }, { error: true },
    { windows: [word({ exe: 'example-game' })] }, { windows: [word({ exe: 'cs2' })] }, { windows: [word({ className: 'UnrealWindow' })] },
    { displays, windows: [word(), word({ id: 19, front: false, frame: full })] },
    { extra: [{ title: 'Stop sharing', exe: 'msedge' }] },
    { extra: [{ id: 8, front: true, className: 'UnityWndClass', title: '' }] },
    { windows: [word(), word({ id: 23, title: 'Meet - Room', exe: 'chrome', minimized: true, front: false })] },
  ]) {
    const b = rig({ desktop });
    b.request();
    assert.equal(b.api.view().active, false, JSON.stringify(desktop));
    assert.equal(b.made.length, 0);
    assert.equal(b.clock.count(), 0);
    assert.equal(b.desk.disposed, 1);
    assert.equal(b.captions.at(-1).voice, '');
    b.desk.reason = '';
    b.desk.windows = [];
    b.clock.pass(60000);
    assert.equal(b.made.length, 0);
  }
});

test('a failed window survey cannot be mistaken for a clear desktop', () => {
  const b = rig();
  b.input.listWindows = () => []; // the wrapper returns an empty list on a native error
  b.input.raw.listWindows = () => { throw Error('survey unavailable'); };
  b.request();
  assert.equal(b.api.view().active, false);
  assert.equal(b.made.length, 0);
  assert.match(b.api.view().notice, /check the desktop/);
  b.input.raw.listWindows = () => [word({ exe: 'ms-teams', minimized: true })];
  b.request();
  assert.match(b.api.view().notice, /meeting app/);
  b.input.raw.listWindows = () => [];
  b.request();
  b.ready();
  assert.equal(b.api.view().visible, true);
  b.quit();
});

test('a maximized ordinary document and the Windows desktop are not full-screen games', () => {
  const b = rig({ desktop: {
    windows: [word({ frame: { x: -5, y: -5, w: 1450, h: 910 }, area: { x: 0, y: 52, w: 1440, h: 848 } })],
    extra: [{ id: 9, front: true, className: 'Progman' }],
  } });
  b.request();
  b.ready();
  b.clock.pass(1800);
  assert.equal(b.api.view().visible, true);
  assert.equal(b.scene().y, 860);
  b.desk.windows[0].frame = { x: 0, y: 0, w: 1440, h: 900 };
  b.desk.windows[0].area = b.desk.windows[0].frame;
  b.clock.pass(310);
  assert.equal(b.api.view().visible, false);
  assert.match(b.api.view().reason, /full screen/);
  b.quit();
});

test('no flash if sharing begins during load, capture protection fails or the renderer is late', () => {
  for (const problem of ['sharing', 'protection', 'late']) {
    const b = rig({ desktop: { unprotected: problem === 'protection' } });
    b.request();
    if (problem === 'sharing') { b.desk.reason = 'sharing'; b.ready(); }
    if (problem === 'late') b.clock.pass(READY_MS + 1);
    b.ready();
    assert.equal(b.api.view().active, false, problem);
    assert.equal(b.made[0].destroyed, true);
    assert.equal(b.calls.some(([op]) => op === 'showInactive'), false);
    assert.deepEqual(b.receive('play:away'), []);
  }
});

test('losing capture protection ends the visit and explains the refusal on Home without activity details', () => {
  const b = rig();
  b.request();
  b.ready();
  b.desk.unprotected = true;
  b.clock.pass(CHECK_MS + 200);
  assert.equal(b.api.view().active, false);
  assert.equal(b.made[0].destroyed, true);
  assert.match(b.page.view().notice, /screen capture/);
  assert.doesNotMatch(JSON.stringify(b.events), /winword|Private note/);
  b.desk.unprotected = false;
  b.clock.pass(60000);
  assert.equal(b.made.length, 1);
  b.request();
  assert.equal(b.page.view().notice, '');
  b.quit();
});

test('an interruption hides immediately, stays hidden through a flickering indicator, then resumes the same invitation', () => {
  const b = rig();
  b.request();
  b.ready();
  b.desk.windows = [word({ id: 88, exe: 'example-game' })];
  b.clock.pass(140);
  assert.equal(b.scene(), null);
  assert.equal(b.made[0].visible, false);
  assert.equal(b.api.view().active, true);
  assert.match(b.api.view().reason, /game/);
  const reads = b.desk.looks;
  b.desk.windows = [word()];
  b.clock.pass(CHECK_MS);
  assert.equal(b.made[0].visible, false);
  b.desk.reason = 'sharing';
  b.clock.pass(CLEAR_MS + CHECK_MS);
  assert.match(b.api.view().reason, /shared/);
  assert.equal(b.desk.looks, reads, 'no pointer tracking while hidden');
  b.desk.reason = '';
  b.clock.pass(CHECK_MS + CLEAR_MS);
  assert.equal(b.made[0].visible, true);
  assert.equal(b.made.length, 1);
  assert.deepEqual(b.receive('play:away'), [true, false, true]);
  b.desk.reason = 'call';
  b.clock.pass(CHECK_MS + 100);
  assert.equal(b.made[0].visible, false);
  b.request('go home', 'spoken');
  b.desk.reason = '';
  b.clock.pass(60000);
  assert.equal(b.api.view().active, false);
  assert.equal(b.made[0].destroyed, true);
});

test('motion reduction from the system, app or renderer prevents every hop, look and task move', () => {
  for (const flag of ['native', 'setting', 'renderer']) {
    const b = rig({ desktop: { less: flag === 'native', setting: flag === 'setting' ? 'less' : 'auto' } });
    b.request();
    b.ready(flag === 'renderer');
    const { x, y } = b.scene(), count = b.desk.looks;
    assert.equal(b.api.view().less, true);
    assert.equal(y, 860);
    b.talk.emit('state', { state: 'acting' });
    b.input.emit('click', { x: -42, y: 5 });
    b.desk.pointer = { x: 99, y: 112 };
    b.clock.pass(58e3);
    b.desk.windows = [];
    b.clock.pass(5000);
    b.talk.emit('state', { state: 'ready' });
    b.clock.pass(5000);
    assert.ok(b.receive('play:scene').every((s) => s.less && !s.look && s.x === x && s.y === y));
    assert.equal(b.desk.looks, count);
    b.quit();
  }
});

test('turning less motion on while perched ignores the loss of his window and suspends all travel', () => {
  const b = rig();
  b.request();
  b.ready();
  b.clock.pass(1700);
  b.ipc['play:motion'](true);
  b.clock.pass(1);
  const perch = b.scene();
  assert.equal(perch.y, 160);
  b.desk.windows = [];
  b.clock.pass(24000);
  assert.equal(b.scene().y, perch.y);
  b.ipc['play:motion'](false);
  b.clock.pass(5);
  assert.equal(b.scene().less, false);
  assert.equal(b.scene().y, 860);
  b.quit();
});

test('locking, suspending, resting, quitting, renderer loss and context failures dispose exactly once', () => {
  for (const action of ['lock-screen', 'suspend', 'rest', 'quit', 'crash', 'close', 'error', 'page']) {
    const b = rig();
    b.request();
    b.ready();
    if (action === 'crash') b.made[0].webContents.emit('render-process-gone');
    else if (action === 'close') b.made[0].destroy();
    else if (action === 'rest') b.talk.emit('state', { state: 'off' });
    else if (action === 'error') { b.desk.error = true; b.clock.pass(CHECK_MS + 100); }
    else if (action === 'page') b.page.home();
    else if (action === 'quit') b.quit();
    else b.power.emit(action);
    assert.equal(b.api.view().active, false, action);
    assert.equal(b.clock.count(), 0);
    assert.equal(b.desk.disposed, 1);
    assert.equal(b.made[0].destroyed, true);
    assert.equal(b.input.listenerCount('click'), 0);
    assert.equal(b.power.listenerCount('suspend'), 0);
    assert.equal(b.screen.listenerCount('display-removed'), 0);
    if (action !== 'quit') assert.equal(b.receive('play:away').at(-1), false);
  }
});

// Simulate the read-only Win32 calls, including the privacy store. No real
// system DLL is loaded, no actual devices, windows or registry are consulted.
function simulated() {
  const f = {
    motion: 1, remote: 0, code: 0, status: 5, pending: true, watch: 0, released: 0,
    clients: { microphone: { NonPackaged: { [process.execPath.replaceAll('\\', '#')]: { start: 9, stop: 0 } } } },
  };
  const mock = {
    SHQueryUserNotificationState: (a) => { a[0] = f.status; return f.code; },
    SystemParametersInfoW: (_, __, a) => { a[0] = f.motion; return 1; },
    GetSystemMetrics: (index) => Number(f.remote === index),
    RegOpenKeyExW(parent, child, _, __, out) {
      const v = typeof parent === 'number' ? f.clients : parent[child];
      if (!v) return 2;
      out[0] = v;
      return 0;
    },
    RegEnumKeyExW(base, i, out, len) {
      const name = Object.keys(base)[i];
      if (!name) return 259;
      for (let n = 0; n < name.length; n++) out[n] = name.charCodeAt(n);
      len[0] = name.length;
      return 0;
    },
    RegGetValueW(base, app, field, flags, type, out) {
      const value = base[app][field.endsWith('Start') ? 'start' : 'stop'];
      if (value === undefined) return 2;
      out.writeBigUInt64LE(BigInt(value));
      return 0;
    },
    RegNotifyChangeKeyValue() { f.watch++; f.pending = false; return 0; },
    RegCloseKey: () => 0, CreateEventW: () => 11, WaitForSingleObject: () => f.pending ? 0 : 258,
    CloseHandle: () => f.released++,
    GetTopWindow: () => 5, GetWindow: (h) => h - 1, IsWindowVisible: () => 1,
    GetWindowLongW: (h, offset) => offset === -16 ? 0x00c00000 : ({ 2: 0x80, 4: 0x8, 5: 0x08000000 }[h] || 0),
    GetClassNameW: (h, target) => {
      if (h !== 3) return 0;
      const text = 'UnityWndClass';
      target.set(Array.from(text, (c) => c.charCodeAt(0)));
      return text.length;
    },
  };
  const api = windows({ load() { return { func: (sig) => mock[/__stdcall (\w+)/.exec(sig)[1]] }; } });
  return { api, f };
}

test('Windows presentation, exclusive D3D, remote session, secure screen, OS animation and notification-query errors', () => {
  const { api, f } = simulated();
  for (const [state, reason] of [[1, 'away'], [2, 'full'], [3, 'game'], [4, 'sharing'], [5, ''], [6, ''], [7, 'full'], [0, 'unknown']]) {
    f.status = state;
    assert.equal(api.status().reason, reason);
  }
  f.status = 5;
  f.motion = 0;
  assert.equal(api.status().less, true);
  for (const key of [0x1000, 0x2001]) {
    f.remote = key;
    assert.equal(api.status().reason, 'sharing');
  }
  f.remote = 0;
  f.code = -1;
  assert.equal(api.status().reason, 'unknown');
  api.dispose();
});

test('native indicator changes detect background captures and ignore Bob’s own mic, without constant re-enumeration', () => {
  const { api, f } = simulated();
  assert.deepEqual(api.status(), { reason: '', less: false });
  for (let i = 0; i < 100; i++) assert.equal(api.status().reason, '');
  assert.equal(f.watch, 1);
  const device = (kind, state) => {
    f.clients[kind] = { NonPackaged: { 'Example browser': state } };
    f.pending = true;
    return api.status().reason;
  };
  for (const kind of ['microphone', 'webcam', 'graphicsCaptureWithoutBorder', 'graphicsCaptureProgrammatic']) {
    assert.equal(device(kind, { start: 9, stop: 0 }), kind.startsWith('graphics') ? 'sharing' : 'capture');
    assert.equal(device(kind, { start: 9, stop: 10 }), '');
  }
  f.clients.webcam = { StoreApp: { start: 19 } };
  f.pending = true;
  assert.equal(api.status().reason, 'capture');
  api.dispose();
  assert.equal(f.released, 1);
});

test('an untitled game on another monitor counts even without special window flags', () => {
  const { api } = simulated();
  const raw = { ownWindow: () => false, titleOf: () => '', exeOfWindow: () => 'game', offscreen: () => false };
  const extra = () => [...api.extra(raw, 1, [])].find((w) => w.id === 3);
  assert.equal(pauseFor(extra()), 'game');
  raw.offscreen = (id) => id === 3;
  assert.equal(extra(), undefined);
  api.dispose();
});

test('tool windows and an untitled foreground are checked without enumerating them as platforms', () => {
  const { api } = simulated();
  const raw = { ownWindow: (h) => h === 3, titleOf: (h) => h === 2 ? 'Stop sharing' : '', exeOfWindow: () => 'chrome' };
  const found = [...api.extra(raw, 1, [])];
  assert.deepEqual(found.map((w) => w.id), [5, 4, 2, 1]);
  assert.equal(pauseFor(found[2]), 'sharing');
  assert.equal(found[3].front, true);
  assert.equal(found[3].caption, true);
  api.dispose();
});
