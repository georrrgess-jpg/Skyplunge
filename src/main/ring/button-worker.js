'use strict';
// Takes one side button of the mouse for the ring, and only that one: Windows asks here first about everything the mouse
// does, and all else goes on untouched. It runs only while somebody has chosen a side button in Settings, in a worker of
// its own, so that no work of Bob's can hold up the pointer. Nothing of what passes by is looked at or kept.
const { parentPort, workerData } = require('worker_threads');
const koffi = require('koffi');
const { Watchdog } = require('./watchdog');

const MOUSE = 14, DOWN = 0x020b, UP = 0x020c, DOUBLE = 0x020d; // the low level hook for the mouse, and the messages of the side buttons
const REMOVE = 1, ALL_INPUT = 0x04ff, WAIT_MS = 50, FAKED = 1;
const user32 = koffi.load('user32.dll');
koffi.struct('RING_POINT', { x: 'int32', y: 'int32' });
koffi.struct('RING_MOUSE', { pt: 'RING_POINT', data: 'uint32', flags: 'uint32', time: 'uint32', extra: 'uintptr' });
const Heard = koffi.proto('intptr __stdcall RingMouse(int code, uintptr what, RING_MOUSE *about)');
const SetWindowsHookExW = user32.func('intptr __stdcall SetWindowsHookExW(int kind, RingMouse *fn, intptr module, uint32 thread)');
const UnhookWindowsHookEx = user32.func('bool __stdcall UnhookWindowsHookEx(intptr hook)');
const CallNextHookEx = user32.func('intptr __stdcall CallNextHookEx(intptr hook, int code, uintptr what, RING_MOUSE *about)');
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ RING_POINT *p)');
const MsgWaitForMultipleObjects = user32.func('uint32 __stdcall MsgWaitForMultipleObjects(uint32 n, void *handles, bool all, uint32 ms, uint32 wake)');
const PeekMessageW = user32.func('bool __stdcall PeekMessageW(_Out_ void *msg, intptr hwnd, uint32 min, uint32 max, uint32 remove)');
const DispatchMessageW = user32.func('intptr __stdcall DispatchMessageW(void *msg)');

const which = workerData.button === 'forward' ? 2 : 1;
const pass = new Int32Array(workerData.pass); // 1 while a game is in front: there the button stays with the game
let mine = false, off = false, calls = 0;

function heard(code, what, about) {
  calls++;
  const type = Number(what);
  if (code === 0 && type >= DOWN && type <= DOUBLE) {
    const m = koffi.decode(about, 'RING_MOUSE');
    if (m.data >>> 16 === which && !(m.flags & FAKED)) {
      if (type === UP ? mine : !Atomics.load(pass, 0)) {
        if (mine !== (type !== UP)) parentPort.postMessage((mine = type !== UP) ? 'down' : 'up');
        return 1; // nobody else gets it, or the browser would go back a page as well
      }
    }
  }
  return CallNextHookEx(0, code, what, about);
}
const callback = koffi.register(heard, koffi.pointer(Heard));
let hook = 0;
function take() {
  hook = SetWindowsHookExW(MOUSE, callback, 0, 0);
  if (!Number(hook)) throw new Error('Windows did not let me take the button of the mouse');
}
take();
// On a PC that was busy for too long Windows takes the button away from him, and tells nobody.
const dog = new Watchdog();
function alive() {
  const p = {};
  if (!GetCursorPos(p) || !dog.lost(p, calls, Date.now())) return;
  UnhookWindowsHookEx(hook);
  if (mine) parentPort.postMessage((mine = false) || 'up'); // that it was let go he has not heard either
  take();
}
parentPort.postMessage('ready');
parentPort.on('message', (m) => m === 'stop' && (off = true));
const msg = Buffer.alloc(64);
(function turn() {
  if (off) {
    UnhookWindowsHookEx(hook);
    koffi.unregister(callback);
    return parentPort.close();
  }
  MsgWaitForMultipleObjects(0, null, false, WAIT_MS, ALL_INPUT);
  for (let i = 0; i < 200 && PeekMessageW(msg, 0, 0, 0, REMOVE); i++) DispatchMessageW(msg);
  alive();
  setImmediate(turn);
})();
