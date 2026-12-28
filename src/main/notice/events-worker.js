'use strict';
// Listens to what Windows itself tells about windows: which one came to the front, opened, closed or changed its title, and
// that the keyboard went elsewhere. It sits in no other program and slows nothing down (WINEVENT_OUTOFCONTEXT). Only the
// number of the window goes on from here. In a worker of its own, as the messages have to be waited for.
//
// A press of the mouse is seen here as well: on a busy PC the main thread can be held up for longer than a click takes, or look
// only once the click has turned the page. So with a press goes where it was, and which window with which title was in front of
// it at that moment. It stays in Bob's memory for as long as somebody waits, like all of this.
const { parentPort } = require('worker_threads');
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const Told = koffi.proto('void __stdcall BobWindowEvent(intptr hook, uint32 event, intptr hwnd, int32 object, int32 child, uint32 thread, uint32 time)');
const SetWinEventHook = user32.func('intptr __stdcall SetWinEventHook(uint32 from, uint32 to, intptr module, BobWindowEvent *told, uint32 pid, uint32 thread, uint32 flags)');
const UnhookWinEvent = user32.func('bool __stdcall UnhookWinEvent(intptr hook)');
const MsgWaitForMultipleObjects = user32.func('uint32 __stdcall MsgWaitForMultipleObjects(uint32 count, void *handles, bool all, uint32 ms, uint32 wake)');
const PeekMessageW = user32.func('bool __stdcall PeekMessageW(void *msg, intptr hwnd, uint32 from, uint32 to, uint32 remove)');
const DispatchMessageW = user32.func('intptr __stdcall DispatchMessageW(void *msg)');
const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int key)');
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()');
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(intptr hwnd, _Out_ uint16 *text, int most)');
const Point = koffi.struct('BobPressPoint', { x: 'int32', y: 'int32' });
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ BobPressPoint *point)');
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 which)');

const FRONT = 0x3, DIALOG = [0x10, 0x11], DESTROYED = 0x8001, SHOWN = 0x8002, HIDDEN = 0x8003, FOCUS = 0x8005, NAME = 0x800c;
const RANGES = [[FRONT, FRONT], DIALOG, [DESTROYED, HIDDEN], [FOCUS, FOCUS], [NAME, NAME]];
const APART = 0, NOT_OURS = 2, ALL_INPUT = 0x4ff, REMOVE = 1, ROOT = 2;
const TELL_MS = 20; // a window that opens is told of many times over
const WAIT_MS = 12; // so long at most between two looks at the mouse, and until a "stop" is heard
const BUTTONS = [1, 2, 4];

const news = new Map();
let since = 0, off = false;

function told(_hook, event, hwnd, object, child) {
  if (!hwnd || (event !== FOCUS && event !== FRONT && !DIALOG.includes(event) && (object !== 0 || child !== 0))) return;
  let id = hwnd, what = 'title';
  if (event === FRONT) what = 'front';
  else if (event === DIALOG[0] || event === SHOWN) what = 'shown';
  else if (event === DIALOG[1] || event === DESTROYED || event === HIDDEN) what = 'gone';
  else if (event === FOCUS) what = 'focus';
  if (event !== DESTROYED) {
    const root = GetAncestor(hwnd, ROOT);
    // The parts of a window have numbers as well, and come and go all the time.
    if (what !== 'focus' && Number(root) !== Number(hwnd)) return;
    id = root || hwnd;
  }
  news.set(`${what} ${id}`, { what, id: Number(id) });
  since ||= Date.now();
}

let down = BUTTONS.map((b) => (GetAsyncKeyState(b) & 0x8000) !== 0);
function presses() {
  const now = BUTTONS.map((b) => (GetAsyncKeyState(b) & 0x8000) !== 0), fresh = now.some((d, i) => d && !down[i]);
  down = now;
  if (!fresh) return;
  const at = Date.now(), id = GetForegroundWindow(), p = {}, text = new Uint16Array(256), n = id ? GetWindowTextW(id, text, 256) : 0;
  if (GetCursorPos(p)) parentPort.postMessage([{ what: 'press', id: Number(id), title: String.fromCharCode(...text.subarray(0, n)), x: p.x, y: p.y, at }]);
}

const callback = koffi.register(told, koffi.pointer(Told));
const hooks = RANGES.map(([from, to]) => SetWinEventHook(from, to, 0, callback, 0, 0, APART | NOT_OURS)).filter((h) => Number(h));
if (!hooks.length) throw new Error('Windows did not let me listen to its windows');

parentPort.postMessage([{ what: 'ready' }]);
const msg = Buffer.alloc(64);
parentPort.on('message', (m) => m === 'stop' && (off = true));
(function turn() {
  if (off) {
    hooks.forEach((h) => UnhookWinEvent(h));
    koffi.unregister(callback);
    return parentPort.close();
  }
  MsgWaitForMultipleObjects(0, null, false, WAIT_MS, ALL_INPUT);
  presses();
  for (let i = 0; i < 200 && PeekMessageW(msg, 0, 0, 0, REMOVE); i++) DispatchMessageW(msg);
  if (news.size && Date.now() - since >= TELL_MS) {
    parentPort.postMessage([...news.values()].slice(0, 60));
    news.clear();
    since = 0;
  }
  setImmediate(turn);
})();
