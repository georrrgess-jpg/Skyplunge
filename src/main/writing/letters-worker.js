'use strict';
// Notices a typed mark in any program. Windows is asked to send a copy of what the keyboard does (raw input). That is not
// a hook: the key goes to its program first and at once, whatever happens here, so typing can't become slower.
//
// What is held is in marks.js: as many letters as the longest mark has. They are never written, sent or logged. After every
// change of the field nothing is listened to until the main process has said that it is no password box and no program
// that is switched off. Only the mark itself goes to the main process, never a letter.
const { parentPort } = require('node:worker_threads');
const koffi = require('koffi');
const { Marks } = require('./marks');
const { CapsLock, Accents } = require('./letters-keys');

const user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll');
koffi.struct('BOB_RAW_DEVICE', { page: 'uint16', usage: 'uint16', flags: 'uint32', hwnd: 'intptr' });
const Told = koffi.proto('void __stdcall BobFocusEvent(intptr hook, uint32 event, intptr hwnd, int32 object, int32 child, uint32 thread, uint32 time)');
const RegisterRawInputDevices = user32.func('bool __stdcall RegisterRawInputDevices(const BOB_RAW_DEVICE *devices, uint32 count, uint32 size)');
const GetRawInputData = user32.func('uint32 __stdcall GetRawInputData(intptr handle, uint32 what, _Out_ uint8 *data, _Inout_ uint32 *size, uint32 head)');
const CreateWindowExW = user32.func('intptr __stdcall CreateWindowExW(uint32 ex, str16 name, str16 title, uint32 style, int x, int y, int w, int h, intptr parent, intptr menu, intptr module, intptr data)');
const DestroyWindow = user32.func('bool __stdcall DestroyWindow(intptr hwnd)');
const DefWindowProcW = user32.func('intptr __stdcall DefWindowProcW(intptr hwnd, uint32 msg, uintptr w, intptr l)');
const PeekMessageW = user32.func('bool __stdcall PeekMessageW(_Out_ uint8 *msg, intptr hwnd, uint32 from, uint32 to, uint32 remove)');
const DispatchMessageW = user32.func('intptr __stdcall DispatchMessageW(const uint8 *msg)');
const MsgWaitForMultipleObjects = user32.func('uint32 __stdcall MsgWaitForMultipleObjects(uint32 count, void *handles, bool all, uint32 ms, uint32 wake)');
const SetWinEventHook = user32.func('intptr __stdcall SetWinEventHook(uint32 from, uint32 to, intptr module, BobFocusEvent *told, uint32 pid, uint32 thread, uint32 flags)');
const UnhookWinEvent = user32.func('bool __stdcall UnhookWinEvent(intptr hook)');
const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int vk)');
const GetKeyState = user32.func('int16 __stdcall GetKeyState(int vk)');
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()');
const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)');
const GetKeyboardLayout = user32.func('intptr __stdcall GetKeyboardLayout(uint32 thread)');
const ToUnicodeEx = user32.func('int __stdcall ToUnicodeEx(uint32 vk, uint32 scan, const uint8 *keys, _Out_ uint16 *buf, int max, uint32 flags, intptr layout)');
const GetCurrentProcessId = kernel32.func('uint32 __stdcall GetCurrentProcessId()');

const WM_INPUT = 0xff, KEYBOARD = 1, MOUSE = 0, SINK = 0x100, REMOVE_DEVICE = 1, READ = 0x10000003, HEAD = 24, ONLY_MESSAGES = -3;
const FRONT = 3, FOCUS = 0x8005, WAIT_MS = 25, STILL_MS = 600;
const SHIFT = 0x10, CTRL = 0x11, ALT = 0x12, CAPS = 0x14, RIGHT_ALT = 0xa5, WIN = [0x5b, 0x5c], PACKET = 0xe7, BACK = 8;
const SILENT = new Set([SHIFT, CTRL, ALT, CAPS, ...WIN, 0xa0, 0xa1, 0xa2, 0xa3, 0xa4, RIGHT_ALT, 0x90, 0x91, 0xff, 0xad, 0xae, 0xaf]);

const marks = new Marks(), self = GetCurrentProcessId();
const caps = new CapsLock(GetKeyState(CAPS) & 1), accents = new Accents();
let listening = false, place = 0, off = false, at = 0;
const down = (vk) => (GetAsyncKeyState(vk) & 0x8000) !== 0;

function clear() {
  marks.clear();
  accents.clear();
}
/** The field is another one. Whether this one may be listened to, main finds out. */
function moved() {
  clear();
  listening = false;
  place++;
  parentPort.postMessage({ place, hwnd: Number(GetForegroundWindow()) });
}
const found = (hit) => {
  if (!hit) return;
  parentPort.postMessage({ hit: hit.mark, after: hit.after, place, hwnd: Number(GetForegroundWindow()), at: Date.now() });
};

/** @returns { text } or { accent } for one that waits for its letter, or null */
function charOf(vk, scan) {
  const pid = [0], layout = GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), pid)), altgr = down(RIGHT_ALT) && down(CTRL);
  if (pid[0] === self) return null;
  if (!altgr && (down(CTRL) || down(ALT) || WIN.some(down))) return null;
  const keys = new Uint8Array(256), buf = new Uint16Array(8);
  if (down(SHIFT)) keys[SHIFT] = 0x80;
  if (altgr) keys[CTRL] = keys[ALT] = 0x80;
  if (caps.on) keys[CAPS] = 1;
  const n = ToUnicodeEx(vk, scan, keys, buf, 8, 4, layout); // 4: the user's own half-typed accents stay as they are
  return n < 0 ? { accent: String.fromCharCode(buf[0]) } : n > 0 ? { text: String.fromCharCode(...buf.subarray(0, n)) } : null;
}

const data = new Uint8Array(256), size = [0];
function raw(handle) {
  size[0] = data.length;
  const n = GetRawInputData(handle, READ, data, size, HEAD);
  if (n > data.length || n < HEAD) return;
  const view = new DataView(data.buffer), kind = view.getUint32(0, true);
  if (kind === MOUSE) {
    if (view.getUint16(HEAD + 4, true) & 0x15) clear(); // a button went down
    return;
  }
  if (kind !== KEYBOARD) return;
  const scan = view.getUint16(HEAD, true), flags = view.getUint16(HEAD + 2, true), vk = view.getUint16(HEAD + 6, true);
  if (vk === CAPS) return caps.key(!(flags & 1)); // the one key that is noticed everywhere, as it says nothing of what is typed
  if (!listening) return;
  if (flags & 1 || SILENT.has(vk)) return; // let go, or Shift and the like
  at = Date.now();
  if (vk === BACK) return down(CTRL) || accents.waits ? clear() : marks.back();
  if (vk === PACKET) return clear(); // put in by a program, such as Bob himself
  const letters = accents.next(charOf(vk, scan));
  if (letters === null) return clear();
  let hit = null;
  for (const c of letters) hit = marks.char(c) || hit;
  found(hit);
}

const callback = koffi.register((_hook, event, hwnd) => { if (hwnd || event === FRONT) moved(); }, koffi.pointer(Told));
const hooks = [FRONT, FOCUS].map((e) => SetWinEventHook(e, e, 0, callback, 0, 0, 2)).filter((h) => Number(h)); // 2: nothing of Bob's own
const inbox = CreateWindowExW(0, 'STATIC', '', 0, 0, 0, 0, 0, ONLY_MESSAGES, 0, 0, 0);
const DEVICES = [6, 2]; // the keyboard, the mouse
const listen = (on) => RegisterRawInputDevices(DEVICES.map((usage) => ({ page: 1, usage, flags: on ? SINK : REMOVE_DEVICE, hwnd: on ? inbox : 0 })), DEVICES.length, koffi.sizeof('BOB_RAW_DEVICE'));
if (!Number(inbox) || !hooks.length || !listen(true)) throw new Error('Windows did not let me notice the marks');

parentPort.on('message', (m) => {
  if (m === 'stop') off = true;
  else if (m.marks) marks.set(m.marks);
  else if (m.place === place) listening = m.listen === true;
});
parentPort.postMessage({ ready: true });
moved();
const msg = new Uint8Array(64), look = new DataView(msg.buffer);
(function turn() {
  if (off) {
    listen(false);
    hooks.forEach((h) => UnhookWinEvent(h));
    koffi.unregister(callback);
    DestroyWindow(inbox);
    return parentPort.close();
  }
  MsgWaitForMultipleObjects(0, null, false, WAIT_MS, 0x4ff);
  for (let i = 0; i < 400 && PeekMessageW(msg, 0, 0, 0, 1); i++) {
    if (look.getUint32(8, true) !== WM_INPUT) { DispatchMessageW(msg); continue; }
    const w = look.getBigUint64(16, true), l = look.getBigInt64(24, true);
    raw(Number(l));
    DefWindowProcW(Number(look.getBigInt64(0, true)), WM_INPUT, Number(w), Number(l));
  }
  if (marks.waits && Date.now() - at > STILL_MS) found(marks.still());
  setImmediate(turn);
})();
