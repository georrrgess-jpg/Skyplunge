'use strict';
// Windows input through user32.dll. No helper process, so a click costs
// microseconds. Coordinates are physical pixels on the virtual desktop.
const koffi = require('koffi');
const { usualPlace } = require('./placement');

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');

const POINT = koffi.struct('BOB_POINT', { x: 'int32', y: 'int32' });
const SendInput = user32.func('uint32 __stdcall SendInput(uint32 count, void *inputs, int size)');
const GetCursorPos = user32.func('bool __stdcall GetCursorPos(_Out_ BOB_POINT *p)');
// Timestamp only. A wheel turn counts as input even with a stationary pointer.
const GetLastInputInfo = user32.func('bool __stdcall GetLastInputInfo(void *info)');
const GetTickCount = kernel32.func('uint32 __stdcall GetTickCount()');
// Both timestamps wrap at 2^32 ms. Record only elapsed time, never a key.
const inputAge = (stamp) => (GetTickCount() - stamp) >>> 0;
function inputStamp() {
  const info = Buffer.alloc(8);
  info.writeUInt32LE(8);
  return GetLastInputInfo(info) ? info.readUInt32LE(4) : null;
}
const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int i)');
const GetAsyncKeyState = user32.func('int16 __stdcall GetAsyncKeyState(int vk)');
const MapVirtualKeyW = user32.func('uint32 __stdcall MapVirtualKeyW(uint32 code, uint32 type)');
const GetKeyboardLayout = user32.func('intptr __stdcall GetKeyboardLayout(uint32 thread)');
const MapVirtualKeyExW = user32.func('uint32 __stdcall MapVirtualKeyExW(uint32 code, uint32 type, intptr layout)');
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()');
const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(intptr hwnd)');
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(intptr hwnd, _Out_ uint16 *buf, int max)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *buf, int max)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr hwnd)');
const IsIconic = user32.func('bool __stdcall IsIconic(intptr hwnd)');
const IsZoomed = user32.func('bool __stdcall IsZoomed(intptr hwnd)');
const SetWindowPos = user32.func('bool __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int w, int h, uint32 flags)');
const MonitorFromWindow = user32.func('intptr __stdcall MonitorFromWindow(intptr hwnd, uint32 flags)');
const MonitorFromPoint = user32.func('intptr __stdcall MonitorFromPoint(int64 point, uint32 flags)');
const WindowFromPoint = user32.func('intptr __stdcall WindowFromPoint(int64 point)');
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 which)');
const GetMonitorInfoW = user32.func('bool __stdcall GetMonitorInfoW(intptr monitor, _Inout_ int32 *info)');
const GetWindowPlacement = user32.func('bool __stdcall GetWindowPlacement(intptr hwnd, _Inout_ int32 *place)');
const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr hwnd, int cmd)');
const GetWindowLongW = user32.func('int32 __stdcall GetWindowLongW(intptr hwnd, int index)');
const GetWindowThreadProcessId = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)');
const GetWindow = user32.func('intptr __stdcall GetWindow(intptr hwnd, uint32 cmd)');
const GetTopWindow = user32.func('intptr __stdcall GetTopWindow(intptr hwnd)');
const SendMessageTimeoutW = user32.func('intptr __stdcall SendMessageTimeoutW(intptr hwnd, uint32 msg, intptr w, intptr l, uint32 flags, uint32 ms, _Out_ intptr *result)');
const PostMessageW = user32.func('bool __stdcall PostMessageW(intptr hwnd, uint32 msg, intptr w, intptr l)');
const SetPropW = user32.func('bool __stdcall SetPropW(intptr hwnd, str16 name, intptr value)');
const GetDpiForWindow = user32.func('uint32 __stdcall GetDpiForWindow(intptr hwnd)');
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr hwnd, _Out_ int32 *rect)');
const GetClientRect = user32.func('bool __stdcall GetClientRect(intptr hwnd, _Out_ int32 *rect)');
const ClientToScreen = user32.func('bool __stdcall ClientToScreen(intptr hwnd, _Inout_ int32 *point)');
const OpenProcess = kernel32.func('intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)');
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr h)');
const QueryFullProcessImageNameW = kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr h, uint32 flags, _Out_ uint16 *buf, _Inout_ uint32 *size)');
const GetCurrentProcessId = kernel32.func('uint32 __stdcall GetCurrentProcessId()');

const DwmGetWindowAttribute = dwmapi.func('int32 __stdcall DwmGetWindowAttribute(intptr hwnd, uint32 attr, _Out_ uint32 *value, uint32 size)');

const IsWindow = user32.func('bool __stdcall IsWindow(intptr hwnd)');
// Optional on older Windows 10. Automatic sizing is disabled when the OS
// cannot distinguish an arranged (snapped) window from an ordinary one.
let arranged;
function taskWindow(id) {
  if (arranged === undefined) {
    try { arranged = user32.func('bool __stdcall IsWindowArranged(intptr hwnd)'); }
    catch { arranged = null; }
  }
  if (!arranged || Number(GetForegroundWindow()) !== Number(id) || !IsWindow(id) || !IsWindowVisible(id) ||
      IsIconic(id) || IsZoomed(id) || arranged(id) || isCloaked(id) || Number(GetWindow(id, 4)) ||
      Number(GetAncestor(id, 2)) !== Number(id) || ownWindow(id) || outOfReach(id) || buttonDown() || menuOpen(id)) return null;
  const style = GetWindowLongW(id, -16), extra = GetWindowLongW(id, -20);
  // Top-level caption and sizing border, without popup, disabled, child,
  // topmost, tool, transparent or non-activating styles.
  if ((style & 0x00c40000) !== 0x00c40000 || (style & 0xc8000000) || (extra & 0x080000a8)) return null;
  const identity = programOf(id);
  if (!identity.pid || !identity.path) return null;
  return { ...identity, className: classOf(id), title: titleOf(id), scale: GetDpiForWindow(id) / 96, work: workArea(id) };
}
const GetGUIThreadInfo = user32.func('bool __stdcall GetGUIThreadInfo(uint32 thread, _Inout_ int32 *info)');

const INPUT_SIZE = 40; // sizeof(INPUT) on 64-bit Windows
const MOUSE = { MOVE: 0x1, LDOWN: 0x2, LUP: 0x4, RDOWN: 0x8, RUP: 0x10, MDOWN: 0x20, MUP: 0x40, WHEEL: 0x800, HWHEEL: 0x1000, VDESK: 0x4000, ABS: 0x8000 };
const KEY = { EXTENDED: 0x1, UP: 0x2, UNICODE: 0x4 };

function mouseInput(buf, i, flags, dx = 0, dy = 0, data = 0) {
  const o = i * INPUT_SIZE;
  buf.writeUInt32LE(0, o);
  buf.writeInt32LE(dx, o + 8);
  buf.writeInt32LE(dy, o + 12);
  buf.writeInt32LE(data, o + 16);
  buf.writeUInt32LE(flags, o + 20);
}

function keyInput(buf, i, vk, scan, flags) {
  const o = i * INPUT_SIZE;
  buf.writeUInt32LE(1, o);
  buf.writeUInt16LE(vk, o + 8);
  buf.writeUInt16LE(scan, o + 10);
  buf.writeUInt32LE(flags, o + 12);
}

function send(buf) {
  const n = buf.length / INPUT_SIZE;
  if (SendInput(n, buf, INPUT_SIZE) !== n) {
    throw new Error('Windows blocked that input. The window in front may be running as administrator.');
  }
}

const timeBeginPeriod = koffi.load('winmm.dll').func('uint32 __stdcall timeBeginPeriod(uint32 ms)');
const timeEndPeriod = koffi.load('winmm.dll').func('uint32 __stdcall timeEndPeriod(uint32 ms)');
const fineTimers = (on) => (on ? timeBeginPeriod : timeEndPeriod)(1);

const VK = {
  ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12, win: 0x5b, meta: 0x5b, cmd: 0x5b, super: 0x5b,
  enter: 0x0d, return: 0x0d, tab: 0x09, esc: 0x1b, escape: 0x1b, space: 0x20, backspace: 0x08,
  delete: 0x2e, del: 0x2e, insert: 0x2d, home: 0x24, end: 0x23, pageup: 0x21, pgup: 0x21, pagedown: 0x22, pgdn: 0x22,
  up: 0x26, down: 0x28, left: 0x25, right: 0x27, arrowup: 0x26, arrowdown: 0x28, arrowleft: 0x25, arrowright: 0x27,
  numadd: 0x6b, numsub: 0x6d, capslock: 0x14, printscreen: 0x2c, menu: 0x5d, apps: 0x5d,
  volumemute: 0xad, volumedown: 0xae, volumeup: 0xaf, nexttrack: 0xb0, prevtrack: 0xb1, playpause: 0xb3,
  ';': 0xba, '=': 0xbb, plus: 0xbb, ',': 0xbc, '-': 0xbd, minus: 0xbd, '.': 0xbe, '/': 0xbf, '`': 0xc0, '[': 0xdb, '\\': 0xdc, ']': 0xdd, "'": 0xde,
};
for (let i = 1; i <= 24; i++) VK['f' + i] = 0x6f + i;
const EXTENDED = new Set([0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2d, 0x2e, 0x5b, 0x5d, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb3]);

function vkFor(name) {
  if (VK[name] !== undefined) return VK[name];
  if (/^[a-z0-9]$/.test(name)) return name.toUpperCase().charCodeAt(0);
  throw new Error(`unknown key "${name}"`);
}

function moveTo(x, y) {
  const left = GetSystemMetrics(76), top = GetSystemMetrics(77);
  const w = GetSystemMetrics(78), h = GetSystemMetrics(79);
  const buf = Buffer.alloc(INPUT_SIZE);
  // +0.5 lands in the middle of the target pixel after Windows rounds down.
  const nx = Math.floor(((x - left + 0.5) * 65536) / w), ny = Math.floor(((y - top + 0.5) * 65536) / h);
  mouseInput(buf, 0, MOUSE.MOVE | MOUSE.ABS | MOUSE.VDESK, nx, ny);
  send(buf);
}

const BUTTONS = { left: [MOUSE.LDOWN, MOUSE.LUP], right: [MOUSE.RDOWN, MOUSE.RUP], middle: [MOUSE.MDOWN, MOUSE.MUP] };

function button(name, down) {
  const buf = Buffer.alloc(INPUT_SIZE);
  mouseInput(buf, 0, BUTTONS[name][down ? 0 : 1]);
  send(buf);
}

function wheel(notches, horizontal) {
  const buf = Buffer.alloc(INPUT_SIZE);
  // Positive means down or right for us; Windows wheel-up is positive.
  mouseInput(buf, 0, horizontal ? MOUSE.HWHEEL : MOUSE.WHEEL, 0, 0, Math.round((horizontal ? notches : -notches) * 120));
  send(buf);
}

function keyEvent(name, down) {
  const vk = vkFor(name);
  const buf = Buffer.alloc(INPUT_SIZE);
  keyInput(buf, 0, vk, MapVirtualKeyW(vk, 0), (down ? 0 : KEY.UP) | (EXTENDED.has(vk) ? KEY.EXTENDED : 0));
  send(buf);
}

// Types any text, including emoji and accents, whatever the keyboard layout.
function typeChunk(text) {
  const units = [];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 13) continue;
    units.push(c);
  }
  const buf = Buffer.alloc(units.length * 2 * INPUT_SIZE);
  units.forEach((c, i) => {
    if (c === 10 || c === 9) {
      const vk = c === 10 ? 0x0d : 0x09;
      const scan = MapVirtualKeyW(vk, 0);
      keyInput(buf, i * 2, vk, scan, 0);
      keyInput(buf, i * 2 + 1, vk, scan, KEY.UP);
    } else {
      keyInput(buf, i * 2, 0, c, KEY.UNICODE);
      keyInput(buf, i * 2 + 1, 0, c, KEY.UNICODE | KEY.UP);
    }
  });
  if (units.length) send(buf);
}

function cursor() {
  const p = {};
  GetCursorPos(p);
  return { x: p.x, y: p.y };
}

const isDown = (vk) => (GetAsyncKeyState(vk) & 0x8000) !== 0;
const escapeDown = () => isDown(0x1b);
/** Down now, or pressed and let go since the last question: on a busy PC a quick tap falls between two of them. */
const escape = () => { const s = GetAsyncKeyState(0x1b); return { down: (s & 0x8000) !== 0, tapped: (s & 1) !== 0 }; };

const WATCHED = [];
for (let vk = 0x08; vk <= 0xde; vk++) if (vk !== 0x1b && !(vk >= 0xa6 && vk <= 0xb9)) WATCHED.push(vk);
const anyKeyDown = () => isDown(1) || isDown(2) || WATCHED.some(isDown);

/** Whether these keys are all down, by their names. */
const holding = (names) => names.every((n) => isDown(vkFor(n)));

const buttonDown = () => isDown(1) || isDown(2) || isDown(4);

function titleOf(hwnd, ask = GetWindowTextW) {
  const buf = new Uint16Array(256);
  const n = ask(hwnd, buf, 256);
  return String.fromCharCode(...buf.subarray(0, n));
}
const classOf = (hwnd) => titleOf(hwnd, GetClassNameW);

// Windows keeps some invisible windows "visible", such as Start and Search.
function isCloaked(hwnd) {
  const v = [0];
  return DwmGetWindowAttribute(hwnd, 14, v, 4) === 0 && v[0] !== 0;
}

function pidOf(hwnd) {
  const pid = [0];
  GetWindowThreadProcessId(hwnd, pid);
  return pid[0];
}

// "chrome" for C:\\...\\chrome.exe. Remembered, because names do not change.
const exeNames = new Map();
function exeOf(pid) {
  if (exeNames.has(pid)) return exeNames.get(pid);
  let name = '';
  const h = OpenProcess(0x1000, false, pid);
  if (h) {
    const buf = new Uint16Array(512), size = [512];
    if (QueryFullProcessImageNameW(h, 0, buf, size)) name = String.fromCharCode(...buf.subarray(0, size[0])).split('\\').pop().replace(/\.exe$/i, '').toLowerCase();
    CloseHandle(h);
  }
  exeNames.set(pid, name);
  return name;
}

const foreground = () => GetForegroundWindow();
const exeOfWindow = (hwnd) => exeOf(pidOf(hwnd));

/**
 * Does the program of a window run as administrator, and Bob does not? Windows then drops what he clicks and types
 * there without telling him. Its token shows it: only an equal may open that.
 */
const OpenProcessToken = koffi.load('advapi32.dll').func('bool __stdcall OpenProcessToken(intptr process, uint32 access, _Out_ intptr *token)');
const above = new Map(); // process id -> true or false
function outOfReach(hwnd) {
  const pid = hwnd && pidOf(hwnd);
  if (!pid) return false;
  if (above.has(pid)) return above.get(pid);
  const h = OpenProcess(0x1000, false, pid), token = [0];
  let is = false; // one that says nothing about itself may be a guarded process of Windows, which mostly takes input
  if (h) {
    is = !OpenProcessToken(h, 8, token);
    if (!is) CloseHandle(token[0]);
    CloseHandle(h);
  }
  above.set(pid, is);
  return is;
}
const foregroundTitle = () => titleOf(GetForegroundWindow());

/** The window that the user would say is in front. A bubble of Chrome's, such as “Restore pages?”, is a window without a name. */
function inFront() {
  let id = GetForegroundWindow();
  for (let k = 0; k < 5 && !titleOf(id); k++) {
    const owner = GetWindow(id, 4);
    if (!owner || !Number(owner)) break;
    id = owner;
  }
  return id;
}

function listWindows(includeUntitled = false) {
  const self = GetCurrentProcessId();
  const out = [], pids = new Set();
  const front = Number(frontOwner());
  for (let h = GetTopWindow(0), i = 0; h && Number(h) !== 0 && i < 2000; h = GetWindow(h, 2), i++) {
    if (!IsWindowVisible(h)) continue;
    if (GetWindowLongW(h, -20) & 0x80) continue; // tool windows
    const title = titleOf(h);
    const pid = pidOf(h);
    if ((!title && includeUntitled !== true) || title === 'Program Manager' || pid === self || isCloaked(h)) continue;
    pids.add(pid);
    const minimized = IsIconic(h);
    // Down in the taskbar a window has a place far outside of every screen, which would pass for a real one.
    out.push({ id: h, title, exe: exeOf(pid), minimized, front: Number(h) === front, ...(!minimized && frame(h)),
      ...(includeUntitled === true && { className: classOf(h) }) });
  }
  // Windows reuses the numbers of programs that have ended.
  for (const known of [exeNames, above]) for (const pid of known.keys()) if (!pids.has(pid)) known.delete(pid);
  return out;
}

const countsAsWindow = (id, title = titleOf(id)) => !!title && title !== 'Program Manager' && pidOf(id) !== GetCurrentProcessId() && !(GetWindowLongW(id, -20) & 0x80);

/**
 * What is in front, or the window that it belongs to where it is only a bubble of one: "Restore pages?" in Chrome
 * has the keys, and yet Chrome is what they look at.
 */
function frontOwner() {
  let id = inFront();
  for (let k = 0; Number(id) && k < 5; id = GetWindow(id, 4), k++) if (countsAsWindow(id)) return id;
  return 0;
}

/**
 * The window in front as listWindows() gives it, without going through all the others.
 * With `bubble`, what of it has the keys, when that is not the window itself.
 */
function frontWindow() {
  const id = frontOwner(), top = inFront();
  if (!Number(id)) return undefined;
  return { id, title: titleOf(id), exe: exeOf(pidOf(id)), minimized: false, front: true, ...(Number(top) !== Number(id) && { bubble: top }) };
}

// Tool tips, and the taskbar and desktop, which belong to the same program as File Explorer.
const NO_POPUP = /tooltip|^Shell_|^Progman$|^WorkerW$|^SysShadow$|^TopLevelWindowForOverflow/i;

/**
 * Whether a window belongs on top of another one of the same program: a dialog
 * it opened, a menu or a drop-down list. A video floating above everything
 * (picture-in-picture) or a second browser window does not: nobody owns them,
 * and they have a frame to move or resize them by.
 */
function belongsTo(h, id) {
  for (let owner = GetWindow(h, 4), k = 0; Number(owner) && k < 5; owner = GetWindow(owner, 4), k++) if (Number(owner) === Number(id)) return true;
  const style = GetWindowLongW(h, -16), popup = 0x80000000, caption = 0xc00000, resizable = 0x40000;
  return ((style & popup) !== 0 && (style & caption) !== caption && !(style & resizable)) || /^(?:#32768|ComboLBox)$/i.test(classOf(h));
}

/** Menus, drop-down lists, dialogs and the like that a program has put on top of one of its windows, topmost first. */
function popupsOver(id) {
  const pid = pidOf(id), out = [];
  for (let h = GetTopWindow(0), i = 0; h && Number(h) !== Number(id) && i < 400 && out.length < 4; h = GetWindow(h, 2), i++) {
    if (!IsWindowVisible(h) || pidOf(h) !== pid || GetWindowLongW(h, -20) & 0x20 || isCloaked(h)) continue; // 0x20: the mouse goes right through it
    const { width, height } = windowInfo(h);
    if (width >= 24 && height >= 16 && !NO_POPUP.test(classOf(h)) && belongsTo(h, id)) out.push(h);
  }
  return out;
}

/**
 * All windows of the same program that can be seen, but for whole ones with a frame of their own. Not each program gives
 * its menus the marks of a menu: one that was not there before something was opened is what has opened.
 */
function siblings(id) {
  const pid = pidOf(id), out = [], whole = 0xc40000;
  for (let h = GetTopWindow(0), i = 0; h && Number(h) && i < 1000 && out.length < 40; h = GetWindow(h, 2), i++) {
    if (Number(h) === Number(id) || !IsWindowVisible(h) || pidOf(h) !== pid || GetWindowLongW(h, -20) & 0x20 || (GetWindowLongW(h, -16) & whole) === whole || isCloaked(h)) continue;
    const { width, height } = windowInfo(h);
    if (width >= 24 && height >= 16 && !NO_POPUP.test(classOf(h))) out.push(h);
  }
  return out;
}

/** What Windows holds each window of a program for, seen or not, topmost first. Used by the tests on real Windows. */
function tellWindows(id) {
  const pid = pidOf(id), out = [], over = popupsOver(id).map(Number), hex = (n) => (n >>> 0).toString(16);
  for (let h = GetTopWindow(0), i = 0; h && Number(h) && i < 2000; h = GetWindow(h, 2), i++) {
    if (pidOf(h) !== pid) continue;
    const seen = !!IsWindowVisible(h);
    out.push({ id: Number(h), class: classOf(h), title: titleOf(h), style: hex(GetWindowLongW(h, -16)), more: hex(GetWindowLongW(h, -20)), owner: Number(GetWindow(h, 4)), seen, cloaked: seen && isCloaked(h), counts: over.includes(Number(h)), front: Number(h) === Number(GetForegroundWindow()), frame: seen ? frame(h) : null });
  }
  return out;
}

function focusWindow(id, options) {
  // Giving the keyboard to or from Bob's own windows is never permission
  // to send input to the foreground app. Accept a refusal from Windows.
  if (options?.keys === false) return Number(GetForegroundWindow()) === Number(id) || SetForegroundWindow(id);
  if (IsIconic(id)) ShowWindow(id, 9);
  if (Number(GetForegroundWindow()) === Number(id)) return true;
  // Windows only lets the process that had the last input take the front, so tap a harmless key first.
  const buf = Buffer.alloc(INPUT_SIZE * 2);
  keyInput(buf, 0, 0xff, 0, 0);
  keyInput(buf, 1, 0xff, 0, KEY.UP);
  send(buf);
  return SetForegroundWindow(id);
}

const exists = (id) => IsWindow(id);

// WM_NULL asks the window's thread for a reply without changing anything. Never
// wait indefinitely on the thread whose drawing queue we're trying to relieve.
const responsive = (id) => !!SendMessageTimeoutW(id, 0, 0, 0, 0x2, 35, [0]);

/** Whether a menu of this window is open: one of Windows' own, or a list or menu that the program has put up in a window of its own. */
function menuOpen(id) {
  const info = new Int32Array(18); // GUITHREADINFO on 64-bit Windows
  info[0] = 72;
  if (GetGUIThreadInfo(GetWindowThreadProcessId(id, [0]), info) && info[1] & 0x1c) return true; // in a menu, a system menu, a popup menu
  return popupsOver(id).some((h) => (GetWindowLongW(h, -16) & 0xc00000) !== 0xc00000); // with a title bar it is a dialog
}

const showForeground = (how, id) => ShowWindow(id || GetForegroundWindow(), how === 'minimize' ? 6 : 3);

/** Asks a window to close, the way its X button does, so apps can offer to save. */
const closeWindow = (id) => PostMessageW(id, 0x10, 0, 0);

/** What a window says is at a point of it, by Windows' own numbers: 20 is its X, 2 its title bar, 1 its inside. 0 when it does not answer. */
function partAt(id, x, y) {
  const said = [0], at = ((Math.round(y) & 0xffff) << 16) | (Math.round(x) & 0xffff);
  return SendMessageTimeoutW(id, 0x84, 0, at, 0x2, 60, said) ? Number(said[0]) : 0;
}

/** The window that a click at a point of the screen would go to. */
const windowAt = (x, y) => GetAncestor(WindowFromPoint((BigInt(Math.round(y)) << 32n) | BigInt.asUintN(32, BigInt(Math.round(x)))), 2);

/** The window whose own X is at a point of the screen, or 0. */
function closerAt(x, y) {
  const top = windowAt(x, y);
  return Number(top) && partAt(top, x, y) === 20 ? top : 0;
}

/** Where the X of a window is: { x, y, w, h } around its middle, or null when it has none that Windows knows of. The window itself is asked, point by point. */
function closeSpot(id) {
  const f = frame(id), { scale } = windowInfo(id), step = Math.max(2, Math.round(3 * scale));
  if (!f || IsIconic(id)) return null;
  for (const down of [16, 9, 24]) {
    const y = Math.round(f.y + down * scale), on = [];
    for (let x = f.x + f.w - 2; x > f.x + Math.max(0, f.w - 90 * scale); x -= step) {
      if (partAt(id, x, y) === 20) on.push(x);
      else if (on.length) break;
    }
    if (!on.length) continue;
    const x = Math.round((on[0] + on.at(-1)) / 2);
    let top = y, bottom = y;
    while (top - step > f.y && partAt(id, x, top - step) === 20) top -= step;
    while (bottom + step < f.y + 60 * scale && partAt(id, x, bottom + step) === 20) bottom += step;
    return { x, y: Math.round((top + bottom) / 2), w: on[0] - on.at(-1) + step, h: bottom - top + step };
  }
  return null;
}

function windowInfo(id) {
  const r = new Int32Array(4);
  GetWindowRect(id, r);
  return { x: r[0], y: r[1], width: r[2] - r[0], height: r[3] - r[1], scale: (GetDpiForWindow(id) || 96) / 96 };
}

/** What a window takes up as a person sees it: { x, y, w, h }. Windows 10 and 11 count an unseen edge around it as well. */
function frame(id) {
  const v = new Uint32Array(4), r = new Int32Array(v.buffer);
  if (DwmGetWindowAttribute(id, 9, v, 16) !== 0 && !GetWindowRect(id, r)) return null;
  return { x: r[0], y: r[1], w: r[2] - r[0], h: r[3] - r[1] };
}

/** The part of its screen a window may cover: all but the taskbar. */
const workArea = (id) => workAreaOf(MonitorFromWindow(id, 2));
function workAreaOf(monitor) {
  const m = new Int32Array(10);
  m[0] = 40;
  if (!GetMonitorInfoW(monitor, m)) return null;
  return { x: m[5], y: m[6], w: m[7] - m[5], h: m[8] - m[6] };
}

/** The monitor at a point as Windows knows it: { x, y, w, h, work, device }, where `device` ends in the number that Windows counts it by. */
function monitorAt(x, y) {
  const m = new Int32Array(26); // MONITORINFOEXW
  m[0] = 104;
  if (!GetMonitorInfoW(MonitorFromPoint((BigInt(Math.round(y)) << 32n) | BigInt.asUintN(32, BigInt(Math.round(x))), 2), m)) return null;
  const device = Buffer.from(m.buffer, 40, 64).toString('utf16le').replace(/\0.*$/s, '');
  return { x: m[1], y: m[2], w: m[3] - m[1], h: m[4] - m[2], work: { x: m[5], y: m[6], w: m[7] - m[5], h: m[8] - m[6] }, device };
}

/** Takes a window out of its full size. @returns whether it was in it */
const unfold = (id) => (IsZoomed(id) || IsIconic(id)) && (ShowWindow(id, 9), true);
const sizable = (id) => (GetWindowLongW(id, -16) & 0x40000) !== 0;

/** Puts what is seen of a window exactly there. @returns false when it may not be moved, as with programs run as administrator */
function setFrame(id, want) {
  const r = new Int32Array(4), seen = frame(id);
  if (!seen || !GetWindowRect(id, r)) return false;
  // Not on top, not to the front, and without waiting for a program that hangs.
  return SetWindowPos(id, 0, want.x - (seen.x - r[0]), want.y - (seen.y - r[1]), want.w + (r[2] - r[0] - seen.w), want.h + (r[3] - r[1] - seen.h), 0x4 | 0x10 | 0x4000);
}

/**
 * Where a window is, and where it goes back to when it is not at full size or down in the taskbar any more.
 * @returns { state: 'normal' | 'max' | 'min', x, y, w, h }
 */
function placement(id) {
  const p = new Int32Array(11), seen = frame(id);
  p[0] = 44;
  if (!seen || !GetWindowPlacement(id, p)) return null;
  const state = IsIconic(id) ? 'min' : IsZoomed(id) ? 'max' : 'normal';
  if (state === 'normal') return { state, ...seen };
  const rect = [...p.subarray(7)], [x, y, right, bottom] = rect;
  return { state, ...usualPlace(rect, monitorAt((x + right) / 2, (y + bottom) / 2), (GetDpiForWindow(id) || 96) / 96, sizable(id)) };
}

/** Shows a window at its usual, full or no size, and leaves the keyboard where it is as far as Windows lets it. */
const setState = (id, state) => ShowWindow(id, { max: 3, min: 7, normal: 4 }[state] || 4);
/** Lays a window over the others, without giving it the keyboard. */
const raise = (id) => SetWindowPos(id, 0, 0, 0, 0, 0, 0x1 | 0x2 | 0x10 | 0x4000);

/** Lays it under all the others, without giving the keyboard to anything. */
const lower = (id) => SetWindowPos(id, 1, 0, 0, 0, 0, 0x1 | 0x2 | 0x10 | 0x4000);

/** The program that a window belongs to: { pid, path } */
function programOf(id) {
  const pid = pidOf(id), buf = new Uint16Array(1024), size = [1024];
  let file = '';
  const h = OpenProcess(0x1000, false, pid);
  if (h) {
    if (QueryFullProcessImageNameW(h, 0, buf, size)) file = String.fromCharCode(...buf.subarray(0, size[0]));
    CloseHandle(h);
  }
  return { pid, path: file };
}

/** The inside of a window on the screen, without its frame and title bar. */
function area(id) {
  const r = new Int32Array(4), p = new Int32Array(2);
  if (!GetClientRect(id, r) || !ClientToScreen(id, p)) return null;
  return { x: p[0], y: p[1], w: r[2], h: r[3] };
}

/** Chromium looks for this when a window is clicked that must not take the keyboard, and removes it again. */
const letClick = (hwnd) => SetPropW(hwnd, 'Chrome.IgnoreMouseActivate', 1);

/** The letters on the three rows of the keyboard that a window is typed into with, from the left: QWERTY, AZERTY, Dvorak or whatever it is. */
function keyRows(id) {
  const layout = GetKeyboardLayout(GetWindowThreadProcessId(id, [0]));
  return [[0x10, 0x1b], [0x1e, 0x28], [0x2c, 0x35]].map(([from, to]) => {
    let row = '';
    for (let scan = from; scan <= to; scan++) {
      // From the place of the key to what it is called there, and from that to its letter without shift.
      const c = String.fromCharCode(MapVirtualKeyExW(MapVirtualKeyExW(scan, 1, layout), 2, layout) & 0xffff).toLowerCase();
      if (/\p{L}/u.test(c)) row += c;
    }
    return row;
  });
}

const ownWindow = (id) => pidOf(id) === GetCurrentProcessId();
/** What Windows holds two windows for, in its own flags: 8 is on top, 20 lets the mouse through, 80000 is layered. */
const styles = (...ids) => ids.map((id) => (GetWindowLongW(id, -20) >>> 0).toString(16)).join(' over ');

module.exports = { taskWindow, keyRows, inputAge, inputStamp, escape, titleOf: (id) => titleOf(id), ownWindow, styles, windowAt, partAt, closerAt, closeSpot, exists, responsive, menuOpen, buttonDown, holding, letClick, placement, monitorAt, setState, raise, lower, pidOf, programOf, frame, workArea, unfold, sizable, setFrame, frontWindow, popupsOver, siblings, tellWindows, exeOfWindow, outOfReach, fineTimers, closeWindow, windowInfo, area, showForeground, moveTo, button, wheel, keyEvent, typeChunk, cursor, escapeDown, anyKeyDown, foreground, foregroundTitle, listWindows, focusWindow, vkFor };
module.exports.classOf = classOf;
module.exports.offscreen = (id) => !!IsIconic(id) || isCloaked(id);
