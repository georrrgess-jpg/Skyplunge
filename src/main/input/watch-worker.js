'use strict';
// Looks at the mouse and keyboard while the user shows Bob how something is
// done. It asks Windows which keys are down, as Bob always does to notice that
// the user has taken over, only more often. It installs no hook, so it can slow
// nobody's typing down. A worker of its own, because a key pressed while the main
// process is busy must not be missed.
const { parentPort } = require('worker_threads');
const koffi = require('koffi');
const { Keys } = require('./keys');

const EVERY_MS = 7;
const STILL_MS = 45; // the pointer has come to rest

const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll'), winmm = koffi.load('winmm.dll');
koffi.struct('WATCH_POINT', { x: 'int32', y: 'int32' });
const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int vk)');
const GetKeyState = user32.func('int16 __stdcall GetKeyState(int vk)');
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ WATCH_POINT *p)');
const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int i)');
const WindowFromPoint = user32.func('intptr __stdcall WindowFromPoint(WATCH_POINT p)');
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 flags)');
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()');
const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *buf, int max)');
const GetKeyboardLayout = user32.func('intptr __stdcall GetKeyboardLayout(uint32 thread)');
const MapVirtualKeyExW = user32.func('uint32 __stdcall MapVirtualKeyExW(uint32 code, uint32 type, intptr layout)');
const ToUnicodeEx = user32.func('int __stdcall ToUnicodeEx(uint32 vk, uint32 scan, const uint8 *keys, _Out_ uint16 *buf, int max, uint32 flags, intptr layout)');
const GetCurrentProcessId = kernel32.func('uint32 __stdcall GetCurrentProcessId()');
const timeBeginPeriod = winmm.func('uint32 __stdcall timeBeginPeriod(uint32 ms)');
const timeEndPeriod = winmm.func('uint32 __stdcall timeEndPeriod(uint32 ms)');

const self = GetCurrentProcessId();
const pidOf = (hwnd) => {
  const pid = [0];
  GetWindowThreadProcessId(hwnd, pid);
  return pid[0];
};
const classOf = (hwnd) => {
  const buf = new Uint16Array(128);
  return String.fromCharCode(...buf.subarray(0, Math.max(0, GetClassNameW(hwnd, buf, 128))));
};

/** What a key writes in the window in front, on its keyboard. Flag 4 leaves the user's own half-typed accents alone. */
function charOf(vk, { shift, altgr, caps }) {
  const layout = GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), [0]));
  const keys = new Uint8Array(256), buf = new Uint16Array(8);
  if (shift) keys[0x10] = 0x80;
  if (altgr) keys[0x11] = keys[0x12] = 0x80;
  if (caps) keys[0x14] = 1;
  const n = ToUnicodeEx(vk, MapVirtualKeyExW(vk, 0, layout), keys, buf, 8, 4, layout);
  return n ? { text: String.fromCharCode(...buf.subarray(0, Math.abs(n))), dead: n < 0 } : null;
}

const swapped = GetSystemMetrics(23) !== 0; // left-handed: Windows tells of the button, not of what it does
const real = (vk) => (swapped && vk < 3 ? 3 - vk : vk);
const look = (vk) => {
  const s = GetAsyncKeyState(real(vk));
  return s & 0x8000 ? 2 : s & 1 ? 1 : 0;
};
const keys = new Keys(charOf, { caps: (GetKeyState(0x14) & 1) === 1 });
const point = () => {
  const p = {};
  GetCursorPos(p);
  return { x: p.x, y: p.y };
};

let last = point(), stillSince = Date.now(), told = true;
function round() {
  const now = Date.now(), p = point();
  const events = keys.feed(look, now);
  if (Math.abs(p.x - last.x) + Math.abs(p.y - last.y) > 2) [last, stillSince, told] = [p, now, false];
  if (!told && now - stillSince >= STILL_MS) {
    told = true;
    events.unshift({ kind: 'rest' });
  }
  if (!events.length) return;
  const front = GetForegroundWindow();
  for (const e of events) {
    if (e.kind === 'button' || e.kind === 'rest') {
      const root = GetAncestor(WindowFromPoint(p), 2) || 0;
      Object.assign(e, p, { root: Number(root), own: pidOf(root) === self, shell: /^(?:Shell_|Progman$|WorkerW$|TopLevelWindowForOverflow|TaskListThumbnail)/i.test(classOf(root)) });
    } else e.own = pidOf(front) === self;
    parentPort.postMessage({ ...e, at: now });
  }
}

timeBeginPeriod(1); // else Windows only looks every 16 ms
const timer = setInterval(round, EVERY_MS);
parentPort.on('message', () => {
  clearInterval(timer);
  timeEndPeriod(1);
  parentPort.close();
});
parentPort.postMessage({ kind: 'ready' });
