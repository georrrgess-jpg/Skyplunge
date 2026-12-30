'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, word, display } = require('./play-rig');
const { shares, fills, covers } = require('../src/main/play/context');
const { CHECK_MS, CLEAR_MS, READY_MS, SHOWN_MS } = require('../src/main/play/visit');
const { windows } = require('../src/main/play/windows');

const FULL = { x: 0, y: 0, w: 1440, h: 900 };
const two = [display(1, 0, 0, 1440, 900), display(2, 1440, 0, 1280, 720)];
/** @returns what he says to being asked out in front of this desktop, and whether a window was made for him */
function asked(desktop, text = 'Come out of the taskbar', source = 'spoken') {
  const b = rig({ desktop });
  b.request(text, source);
  return { b, out: b.made.length === 1 && b.api.view().active, said: b.said() };
}

test('programs that are only open, a microphone in use and overlays that let the mouse through never keep him in', () => {
  for (const exe of ['Zoom', 'ms-teams', 'Teams', 'Webex', 'Skype', 'Discord', 'slack', 'WhatsApp', 'obs64', 'AnyDesk', 'TeamViewer', 'quickassist', 'remoting_host', 'mstsc', 'steam', 'steamwebhelper', 'NVIDIA Overlay', 'GameBar']) {
    for (const minimized of [true, false]) {
      const { b, out, said } = asked({ windows: [word(), word({ id: 9, front: false, exe, title: exe, minimized, frame: { x: 300, y: 300, w: 700, h: 400 } })], talking: [exe], screen: ['obs64'] });
      assert.ok(out, `${exe}: ${said}`);
      b.quit();
    }
  }
  for (const title of ['Meet - abc-defg-hij', 'Microsoft Teams meeting', 'Zoom Webinar', 'In a call', 'Slack huddle', 'How to stop sharing your screen - Google Chrome', 'Screen sharing in Teams - Word', 'Presenting to everyone - Docs']) {
    const { b, out, said } = asked({ windows: [word({ exe: 'chrome', title })] });
    assert.ok(out, `${title}: ${said}`);
    b.quit();
  }
  // Overlays of a graphics card, a game launcher, a wallpaper, and Bob's own: they cover the monitor and do nothing with it.
  const over = { id: 30, title: '', exe: 'overlay', over: true, z: -5, className: 'CEF-OSC-WIDGET', frame: FULL };
  const { b, out } = asked({ extra: [over] });
  assert.ok(out);
  b.quit();
});

test('a screen that others see keeps him in, wherever the sign for it is, and he says who shows it', () => {
  const tool = (props) => [{ id: 40, z: -9, over: true, ...props }];
  for (const [desktop, who] of [
    [{ presenting: true }], [{ controlled: true }],
    [{ extra: tool({ title: 'Stop sharing', exe: 'msedge' }) }, /Edge is showing your screen/],
    [{ extra: tool({ title: 'meet.google.com is sharing your screen', exe: 'chrome' }) }, /Chrome/],
    [{ extra: tool({ title: 'zoom share toolbar window', className: 'ZPFloatToolbarClass', exe: 'Zoom' }) }, /Zoom/],
    [{ windows: [word(), word({ id: 23, exe: 'POWERPNT', className: 'screenClass', title: 'PowerPoint Slide Show - Plan', front: false, frame: FULL })] }, /PowerPoint/],
    [{ windows: [word(), word({ id: 23, exe: 'ms-teams', title: 'Weekly | Microsoft Teams', front: false })], screen: ['ms-teams'] }, /Teams/],
  ]) {
    const { b, out, said } = asked(desktop);
    assert.equal(out, false, JSON.stringify(desktop));
    assert.match(said, who || /others can see your screen/);
    assert.match(said, /“come out” again/);
    // Nothing overrides that, and he does not come by himself when it is over.
    b.request('Come out anyway', 'spoken');
    Object.assign(b.desk, { presenting: false, controlled: false, extra: [], windows: [], screen: [] });
    b.clock.pass(60000);
    assert.deepEqual([b.made.length, b.clock.count(), b.api.view().active], [0, 0, false]);
    b.request('Come out');
    assert.equal(b.made.length, 1);
    b.quit();
  }
  // Windows does not always cross out who has taken pictures of the screen. A program that is not there shows it to nobody.
  assert.ok(asked({ screen: ['ms-teams'] }).out);
});

test('a game or a film in full screen keeps him off that monitor alone, and he offers another one', () => {
  for (const [w, why] of [
    [{ exe: 'example-game' }, /a game is in full screen/], [{ exe: 'cs2' }, /a game/], [{ className: 'UnrealWindow' }, /a game/],
    [{ exe: 'vlc' }, /a film/], [{ exe: 'chrome', title: 'Some film - YouTube' }, /a film/], [{ exe: 'unknown-thing' }, /a program has the whole screen/],
  ]) {
    const windows = [word({ frame: FULL, ...w })];
    const alone = asked({ windows });
    assert.equal(alone.out, false, JSON.stringify(w));
    assert.match(alone.said, why);
    assert.match(alone.said, /Say “come out anyway”/);
    assert.doesNotMatch(alone.said, /instead/);

    const { b, out, said } = asked({ windows, displays: two });
    assert.equal(out, false);
    assert.match(said, /Shall I come out on the right monitor instead\?/);
    b.request('Yes please', 'spoken');
    assert.equal(b.made.length, 1);
    b.ready();
    assert.equal(b.scene().room, '2');
    b.clock.pass(3000);
    assert.equal(b.api.view().visible, true, 'the game over there does not hide him here');
    b.quit();
  }
});

test('“anyway” brings him out over a game, also as the answer to his no, and a no is a no', () => {
  const windows = [word({ exe: 'example-game', frame: FULL })];
  const { b, out } = asked({ windows }, 'Come out anyway');
  assert.ok(out);
  b.ready();
  b.clock.pass(5000);
  assert.equal(b.api.view().visible, true);
  b.quit();
  const again = asked({ windows });
  assert.equal(again.out, false);
  again.b.request('I don’t care, come out anyway', 'spoken');
  assert.equal(again.b.made.length, 1);
  again.b.quit();
  const no = asked({ windows, displays: two });
  no.b.request('No thanks', 'spoken');
  assert.match(no.b.said(), /stay in my bar/);
  assert.equal(no.b.talk.play.match('yes'), null, 'the offer is gone');
  // A yes much later, or while Bob asks for permission, is no answer to it.
  const late = asked({ windows, displays: two }).b;
  late.clock.pass(31000);
  assert.equal(late.talk.play.match('yes'), null);
  const other = asked({ windows, displays: two }).b;
  other.ctx.agent.approval = { question: 'Send it?' };
  assert.equal(other.talk.play.match('yes'), null);
});

test('a page read with F11, a maximized document, a hidden taskbar and the Windows desktop are no games', () => {
  for (const w of [
    { frame: { x: -5, y: -5, w: 1450, h: 910 }, area: { x: 0, y: 52, w: 1440, h: 848 } },
    { frame: FULL, area: FULL, exe: 'chrome', title: 'News - Google Chrome', caption: false },
    { frame: FULL, area: FULL, exe: 'windowsterminal', title: 'Terminal', caption: false },
    { frame: { x: -8, y: -8, w: 1456, h: 916 }, area: { x: 0, y: 0, w: 1440, h: 900 }, exe: 'some-editor', maximized: true },
  ]) {
    const { b, out, said } = asked({ windows: [word(w)], extra: [{ id: 9, front: true, className: 'Progman' }] });
    assert.ok(out, said);
    b.ready();
    b.clock.pass(12000);
    assert.equal(b.api.view().visible, true);
    assert.equal(b.scene().y, 860);
    b.quit();
  }
  // What lies behind a window that covers the monitor does not count.
  assert.ok(asked({ windows: [word({ frame: FULL, maximized: true }), word({ id: 9, front: false, exe: 'example-game', frame: FULL })] }).out);
  assert.equal(fills({ exe: 'chrome', title: 'YouTube Music' }), '');
  assert.equal(shares({ title: 'Stop sharing' }, false), false);
  assert.ok(covers(FULL, FULL) && !covers({ ...FULL, h: 860 }, FULL));
});

test('a survey of the windows that fails costs him the windows to sit on, not the visit', () => {
  const { b, out } = asked({ error: true });
  assert.ok(out);
  b.ready();
  b.clock.pass(3000);
  assert.equal(b.api.view().visible, true);
  assert.match(b.said(), /Here I come/);
  assert.equal(b.scene().y, 860);
  b.input.raw.listWindows = () => { throw Error('survey unavailable'); };
  b.desk.error = false;
  b.clock.pass(20000);
  assert.equal(b.api.view().visible, true);
  b.quit();
});

test('where Windows cannot hide him from recordings he comes all the same, and with “seen” he is not hidden', () => {
  const { b, out } = asked({ unprotected: true });
  assert.ok(out);
  b.ready();
  b.clock.pass(3000);
  assert.equal(b.api.view().visible, true);
  b.quit();
  const seen = asked({ seen: true }).b;
  assert.deepEqual(seen.calls.find(([op]) => op === 'protected'), ['protected', false]);
  seen.quit();
});

test('no flash if sharing begins during load', () => {
  const b = rig();
  b.request();
  b.desk.presenting = true;
  b.ready();
  assert.equal(b.api.view().active, false);
  assert.equal(b.made[0].destroyed, true);
  assert.equal(b.calls.some(([op]) => op === 'showInactive'), false);
  assert.deepEqual(b.receive('play:away'), []);
  assert.doesNotMatch(b.said(), /Here I come/);
});

test('if his window does not load, or Windows does not show it, he tries once more in a simpler way and then says so', () => {
  for (const problem of ['late', 'crash', 'unseen', 'empty', 'silent']) {
    const b = rig({ sees: false, desktop: { unseen: problem === 'unseen' } });
    const fail = () => {
      const win = b.made.at(-1);
      if (problem === 'late') return b.clock.pass(READY_MS + 1);
      if (problem === 'crash') return win.webContents.emit('render-process-gone');
      b.ready();
      if (problem === 'silent') return b.clock.pass(SHOWN_MS + 5);
      b.ipc['play:shown'](problem === 'unseen');
    };
    b.request('Come out of the taskbar', 'spoken');
    fail();
    assert.equal(b.made.length, 2, problem);
    assert.equal(b.made[0].destroyed, true);
    assert.equal(b.calls.filter(([op]) => op === 'protected').length, 1, 'the second time without the protection');
    assert.deepEqual(b.captions, [], 'nothing is claimed yet');
    fail();
    assert.equal(b.made.length, 2);
    assert.equal(b.made[1].destroyed, true);
    assert.equal(b.api.view().active, false);
    assert.equal(b.captions.length, 1);
    assert.match(b.said(), /tried to come out twice/);
    assert.equal(b.captions[0].voice, undefined, 'he says it aloud, for there is nothing to see');
    assert.deepEqual([b.receive('play:away'), b.clock.count()], [[], 0], 'his face never left the bar');
  }
  // The second try is as good as the first.
  const b = rig();
  b.request();
  b.made[0].webContents.emit('render-process-gone');
  b.ready();
  b.clock.pass(5);
  assert.match(b.said(), /Here I come/);
  assert.equal(b.api.view().visible, true);
  b.quit();
});

test('the second try is kept out of recordings too, as soon as it stands there', () => {
  const kept = (b) => b.calls.filter(([op]) => op === 'protected').map(([, on]) => on);
  const b = rig();
  b.request();
  b.made[0].webContents.emit('render-process-gone');
  assert.deepEqual(kept(b), [true], 'not before it is seen');
  b.ready();
  b.clock.pass(5);
  assert.equal(b.api.view().visible, true);
  assert.deepEqual(kept(b), [true, true]);
  b.quit();
  // Where the picture did not come through with the protection, it stays without.
  const other = rig({ sees: false });
  other.request();
  other.ready();
  other.ipc['play:shown'](false);
  assert.equal(other.made.length, 2);
  other.ready();
  other.ipc['play:shown'](true);
  assert.equal(other.api.view().visible, true);
  assert.deepEqual(kept(other), [true]);
  other.quit();
});

test('an interruption hides immediately, stays hidden through a flickering indicator, then resumes the same invitation', () => {
  const b = rig();
  b.settled();
  b.desk.windows = [word({ id: 88, exe: 'example-game', frame: FULL })];
  b.clock.pass(140);
  assert.equal(b.scene(), null);
  assert.equal(b.made[0].visible, false);
  assert.equal(b.api.view().active, true);
  assert.match(b.api.view().reason, /game/);
  const reads = b.desk.looks;
  b.desk.windows = [word()];
  b.clock.pass(CHECK_MS);
  assert.equal(b.made[0].visible, false);
  b.desk.presenting = true;
  b.clock.pass(CLEAR_MS + CHECK_MS);
  assert.match(b.api.view().reason, /others can see your screen/);
  assert.equal(b.desk.looks, reads, 'no pointer tracking while hidden');
  b.request('Come out anyway');
  assert.equal(b.made[0].visible, false, 'not while others see the screen');
  b.desk.presenting = false;
  b.clock.pass(CHECK_MS + CLEAR_MS + 100);
  assert.equal(b.made[0].visible, true);
  assert.equal(b.made.length, 1);
  assert.deepEqual(b.receive('play:away'), [true, false, true]);
  b.desk.presenting = true;
  b.clock.pass(CHECK_MS + 100);
  assert.equal(b.made[0].visible, false);
  b.request('go home', 'spoken');
  b.desk.presenting = false;
  b.clock.pass(60000);
  assert.equal(b.api.view().active, false);
  assert.equal(b.made[0].destroyed, true);
});

test('a game that begins on his monitor sends him over to a free one', () => {
  const b = rig({ desktop: { displays: two } });
  b.settled();
  assert.equal(b.scene().room, '1');
  b.desk.windows = [word({ id: 88, exe: 'example-game', frame: FULL })];
  b.clock.pass(300);
  assert.equal(b.api.view().visible, true);
  assert.equal(b.scene().room, '2');
  b.quit();
});

test('less motion chosen in Bob or told by his page prevents every hop, look and task move', () => {
  for (const flag of ['setting', 'renderer']) {
    const b = rig({ desktop: { setting: flag === 'setting' ? 'less' : 'auto' } });
    b.request();
    b.ready(flag === 'renderer');
    b.clock.pass(5);
    assert.match(b.said(), /less motion in my settings/);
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
    b.touch('poke');
    assert.ok(b.receive('play:scene').every((s) => s.less && !s.look && !s.trick && s.x === x && s.y === y));
    assert.equal(b.desk.looks, count);
    b.quit();
  }
});

test('turning less motion on while perched ignores the loss of his window and suspends all travel', () => {
  const b = rig();
  b.settled();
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

test('locking, suspending, resting, quitting and losing his window dispose exactly once, without a farewell', () => {
  for (const action of ['lock-screen', 'suspend', 'rest', 'quit', 'crash', 'close']) {
    const b = rig();
    b.settled();
    if (action === 'crash') b.made[0].webContents.emit('render-process-gone');
    else if (action === 'close') b.made[0].destroy();
    else if (action === 'rest') b.talk.emit('state', { state: 'off' });
    else if (action === 'quit') b.quit();
    else b.power.emit(action);
    assert.equal(b.api.view().active, false, action);
    assert.equal(b.clock.count(), 0);
    assert.equal(b.desk.disposed, 1);
    assert.equal(b.made.length, 1);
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

test('only a presentation, somebody else at the mouse and an exclusive game are taken from what Windows says', () => {
  const { api, f } = simulated();
  // "Busy" (2) and "an app is in full screen" (7) are set by many an overlay, and an unknown answer is no evidence.
  for (const [state, presenting, exclusive] of [[1, false, false], [2, false, false], [3, false, true], [4, true, false], [5, false, false], [6, false, false], [7, false, false], [0, false, false]]) {
    f.status = state;
    const told = api.status();
    assert.deepEqual([told.presenting, told.exclusive, told.controlled], [presenting, exclusive, false], String(state));
  }
  f.status = 4;
  f.code = -1;
  assert.equal(api.status().presenting, false);
  f.status = 5;
  f.code = 0;
  f.motion = 0;
  assert.equal(api.status().less, true);
  f.remote = 0x2001;
  assert.equal(api.status().controlled, true);
  f.remote = 0x1000; // their own remote desktop: they are the one who looks at it
  assert.equal(api.status().controlled, false);
  api.dispose();
});

test('who uses the microphone or takes pictures of the screen is told by name, without Bob and without constant re-enumeration', () => {
  const { api, f } = simulated();
  const quiet = { presenting: false, exclusive: false, controlled: false, screen: [], talking: [], less: false };
  assert.deepEqual(api.status(), quiet, 'his own open microphone is nobody’s call');
  for (let i = 0; i < 100; i++) assert.deepEqual(api.status(), quiet);
  assert.equal(f.watch, 1);
  const device = (kind, state) => {
    f.clients[kind] = { NonPackaged: { 'C:#Apps#Browser.exe': state } };
    f.pending = true;
    const { screen, talking } = api.status();
    return [screen, talking];
  };
  for (const kind of ['microphone', 'webcam', 'graphicsCaptureWithoutBorder', 'graphicsCaptureProgrammatic']) {
    assert.deepEqual(device(kind, { start: 9, stop: 0 }), kind.startsWith('graphics') ? [['Browser'], []] : [[], ['Browser']]);
    assert.deepEqual(device(kind, { start: 9, stop: 10 }), [[], []]);
  }
  f.clients.webcam = { StoreApp: { start: 19 } };
  f.pending = true;
  assert.deepEqual(api.status().talking, ['StoreApp']);
  api.dispose();
  assert.equal(f.released, 1);
});

test('an untitled game on another monitor is found even without special window flags', () => {
  const { api } = simulated();
  const raw = { ownWindow: () => false, titleOf: () => '', exeOfWindow: () => 'game', offscreen: () => false };
  const extra = () => [...api.extra(raw, 1, [])].find((w) => w.id === 3);
  assert.equal(fills(extra()), 'game');
  raw.offscreen = (id) => id === 3;
  assert.equal(extra(), undefined);
  api.dispose();
});

test('tool windows and an untitled foreground are checked, in their order, and his own windows never', () => {
  const { api } = simulated();
  const raw = { ownWindow: (h) => h === 3, titleOf: (h) => h === 2 ? 'Stop sharing' : '', exeOfWindow: () => 'chrome' };
  const known = [{ id: 4 }], found = [...api.extra(raw, 1, known)];
  assert.deepEqual(found.map((w) => w.id), [5, 2, 1]);
  assert.equal(known[0].z, 1, 'those that Desk knows are told how deep they lie');
  assert.ok(shares(found[1], true));
  assert.equal(found[2].front, true);
  assert.equal(found[2].caption, true);
  api.dispose();
});
