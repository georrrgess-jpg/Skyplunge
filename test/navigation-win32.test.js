'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// Exercise the production Win32 checks against a simulated kernel and user32,
// including the optional API which only exists on recent versions of Windows.
function desktop(change = {}) {
  const words = (s, out) => { out.set([...s].map((c) => c.charCodeAt(0))); return s.length; };
  const file = 'C:\\Windows\\explorer.exe', calls = [];
  const native = {
    GetForegroundWindow: () => 5, IsWindow: () => true, IsWindowVisible: () => true, GetAncestor: () => 5,
    GetWindowThreadProcessId: (_, output) => (output[0] = 144, 3), GetCurrentProcessId: () => 78,
    GetGUIThreadInfo: () => true, GetTopWindow: () => 5,
    GetWindowLongW: (_, field) => field === -16 ? (change.style ?? 0xcf0000) : (change.extra ?? 0),
    GetWindowTextW: (_, out) => words('Downloads', out), GetClassNameW: (_, out) => words('CabinetWClass', out),
    GetWindowRect: (id, box) => (box.set([93, 40, 607, 347]), true),
    DwmGetWindowAttribute: (id, attr, out) => { if (attr === 9) out.set([100, 40, 600, 340]); return 0; },
    GetDpiForWindow: () => 144, GetMonitorInfoW: (_, out) => (out.set([0, 0, 1920, 1040], 5), true),
    OpenProcess: () => 6, OpenProcessToken: () => true,
    QueryFullProcessImageNameW: (_, flags, out, size) => (size[0] = words(file, out), true),
    SetWindowPos: (...args) => (calls.push(args), true),
    SendInput: assert.fail, ShowWindow: assert.fail, SetForegroundWindow: assert.fail,
    ...change,
  };
  const koffi = { struct() {}, load: () => ({ func: (sig) => {
    const method = /(\w+)\(/.exec(sig)[1];
    if (change.old && method === 'IsWindowArranged') throw Error('Unavailable');
    return native[method] || (() => 0);
  } }) };
  const load = Module._load, name = require.resolve('../src/main/input/win32'), cache = require.cache[name];
  delete require.cache[name];
  Module._load = function (what, ...args) { return what === 'koffi' ? koffi : load.call(this, what, ...args); };
  try { return { raw: require(name), calls }; }
  finally {
    Module._load = load;
    if (cache) require.cache[name] = cache;
    else delete require.cache[name];
  }
}

test('native eligibility checks physical geometry and sends one non-activating frame correction', () => {
  const { raw, calls } = desktop();
  assert.deepEqual(raw.taskWindow(5), { pid: 144, path: 'C:\\Windows\\explorer.exe', className: 'CabinetWClass', title: 'Downloads', scale: 1.5, work: { x: 0, y: 0, w: 1920, h: 1040 } });
  assert.equal(raw.setFrame(5, { x: 40, y: 22, w: 960, h: 680 }), true);
  assert.deepEqual(calls, [[5, 0, 33, 22, 974, 687, 0x4 | 0x10 | 0x4000]]);
});

test('unverified, minimized, maximized, snapped, inaccessible, popup, tool and fixed-size windows are ineligible', () => {
  for (const change of [
    { old: true }, { IsWindowArranged: () => true }, { IsIconic: () => true }, { IsZoomed: () => true }, { GetAncestor: () => 7 },
    { GetWindow: () => 9 }, { GetForegroundWindow: () => 1 }, { GetCurrentProcessId: () => 144 }, { GetAsyncKeyState: () => 0x8000 },
    { OpenProcessToken: () => false }, { OpenProcess: () => 0 }, { IsWindowVisible: () => false }, { IsWindow: () => false },
    { DwmGetWindowAttribute: (_, attr, out) => (out[0] = 1, 0) }, { GetGUIThreadInfo: (_, out) => (out[1] = 0x08, true) },
    { style: 0xc00000 }, { style: 0x80cf0000 }, { style: 0x08cf0000 }, { style: 0x40cf0000 },
    { extra: 8 }, { extra: 0x20 }, { extra: 0x80 }, { extra: 0x08000000 },
  ]) {
    const { raw, calls } = desktop(change);
    assert.equal(raw.taskWindow(5), null, Object.keys(change).join(' '));
    assert.deepEqual(calls, []);
  }
});

test('the list of windows says where each of them stands, as one sees it, so that Bob can move his things out of their way', () => {
  const names = { 5: 'Letter.docx - Word', 9: 'Down in the taskbar', 11: 'Old program' }, next = { 5: 9, 9: 11 };
  const words = (s, out) => { out.set([...s].map((c) => c.charCodeAt(0))); return s.length; };
  let asked = 0;
  const { raw } = desktop({
    GetTopWindow: () => 5, GetWindow: (id, way) => (way === 2 ? next[id] || 0 : 0), GetWindowTextW: (id, out) => words(names[id], out), IsIconic: (id) => id === 9,
    // The unseen edge that Windows 10 and 11 have around a window is not part of what one sees.
    GetWindowRect: (id, box) => (box.set(id === 9 ? [-32000, -32000, -31840, -31972] : [93, 40, 607, 347]), true),
    DwmGetWindowAttribute: (id, attr, out) => {
      if (attr !== 9) return 0;
      asked++;
      if (id === 11) return 1; // it does not say, and then the whole of it counts
      new Int32Array(out.buffer).set([-1820, 40, -1320, 340]); // on a screen to the left
      return 0;
    },
  });
  const [word, down, old] = raw.listWindows();
  assert.deepEqual(word, { id: 5, title: names[5], exe: 'explorer', minimized: false, front: true, x: -1820, y: 40, w: 500, h: 300 });
  assert.deepEqual(down, { id: 9, title: names[9], exe: 'explorer', minimized: true, front: false }, 'its place in the taskbar is none');
  assert.deepEqual([old.x, old.y, old.w, old.h], [93, 40, 514, 307]);
  assert.equal(asked, 2, 'one question for each of them that can be seen');
});

test('without Windows the bounds come from what xdotool says', () => {
  const { boundsIn } = require('../src/main/input/linux');
  assert.deepEqual(boundsIn('WINDOW=12\nX=-10\nY=20\nWIDTH=640\nHEIGHT=480\nSCREEN=0'), { x: -10, y: 20, w: 640, h: 480 });
  assert.equal(boundsIn(''), null);
});
