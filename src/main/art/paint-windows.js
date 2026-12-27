'use strict';
// Open a finished PNG as Explorer's "Edit with Paint" would. Keep native shell
// extensions and any wait on Paint's window thread outside Bob's main process.
const fs = require('node:fs');
const path = require('node:path').win32;
const koffi = require('koffi');

const registry = koffi.load('advapi32.dll');
const open = registry.func('int32 __stdcall RegOpenKeyExW(intptr key, str16 sub, uint32 flags, uint32 rights, _Out_ intptr *out)');
const close = registry.func('int32 __stdcall RegCloseKey(intptr key)');
const next = registry.func('int32 __stdcall RegEnumValueW(intptr key, uint32 i, void *name, _Inout_ uint32 *size, void *reserved, void *type, void *data, void *len)');
const read = registry.func('int32 __stdcall RegGetValueW(intptr key, str16 sub, str16 name, uint32 flags, void *type, void *data, _Inout_ uint32 *size)');
const system = koffi.load('kernel32.dll').func('uint32 __stdcall GetSystemDirectoryW(void *buf, uint32 size)');
const ole = koffi.load('ole32.dll');
const initialize = ole.func('int32 __stdcall CoInitializeEx(void *reserved, uint32 flags)');
const uninitialize = ole.func('void __stdcall CoUninitialize()');
const Execute = koffi.struct({
  size: 'uint32', mask: 'uint32', hwnd: 'intptr', verb: 'str16', file: 'str16', params: 'str16', cwd: 'str16',
  show: 'int32', instance: 'intptr', idList: 'intptr', className: 'str16', classKey: 'intptr',
  hotkey: 'uint32', icon: 'intptr', process: 'intptr',
});
const execute = koffi.load('shell32.dll').func('ShellExecuteExW', 'int32', [koffi.pointer(Execute)]);
const ping = koffi.load('user32.dll').func('intptr __stdcall SendMessageTimeoutW(intptr hwnd, uint32 msg, uintptr w, intptr l, uint32 flags, uint32 ms, void *result)');
const HKCR = -2147483648;
const APP = 'Microsoft.Paint_8wekyb3d8bbwe!App';

function value(key, name) {
  const buf = Buffer.alloc(1024), size = [buf.length];
  return read(HKCR, key, name, 2, null, buf, size) === 0 ? buf.toString('utf16le', 0, size[0] - 2) : '';
}

// PNG's default viewer may be Photos or any other app. The package owns its
// own file class and Edit verb. Do not assume that the AppX class is constant.
function paintClass() {
  const key = [0];
  if (open(HKCR, '.png\\OpenWithProgids', 0, 1, key)) return null;
  try {
    const buf = Buffer.alloc(512);
    for (let i = 0; i < 512; i++) {
      const size = [buf.length / 2], code = next(key[0], i, buf, size, null, null, null, null);
      if (code === 259) break;
      if (code) continue;
      const id = buf.toString('utf16le', 0, size[0] * 2);
      if (/^AppX[a-z0-9]+$/i.test(id) && value(id + '\\Application', 'AppUserModelID') === APP &&
          value(id + '\\shell\\Edit', 'AppUserModelID') === APP) return id;
    }
  } finally {
    close(key[0]);
  }
  return null;
}

function request(file) {
  if (!path.isAbsolute(file) || /["\0]/.test(file) || !/\.png$/i.test(file)) return null;
  // NOASYNC lets the shell finish dispatching before the helper exits.
  // FLAG_NO_UI suppresses launch errors. No console, command line or URL
  // is built from the name of the drawing on the packaged Paint route.
  const base = { size: koffi.sizeof(Execute), mask: 0x100 | 0x400, show: 1 };
  const className = paintClass();
  if (className) return { ...base, mask: base.mask | 1, className, verb: 'Edit', file };
  // Classic Windows 10 Paint has no package. Never run a PATH or cwd match.
  const buf = Buffer.alloc(2048), n = system(buf, buf.length / 2);
  if (!n || n >= buf.length / 2) return null;
  const classic = path.join(buf.toString('utf16le', 0, n * 2), 'mspaint.exe');
  if (!fs.lstatSync(classic, { throwIfNoEntry: false })?.isFile()) return null;
  return { ...base, verb: 'open', file: classic, params: '"' + file + '"' };
}

function launch(file) {
  const action = request(file);
  if (!action || !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return false;
  const hr = initialize(null, 2 | 4); // apartment threaded, disable OLE 1 DDE
  if (hr < 0) return false;
  try { return !!execute(action); }
  finally { uninitialize(); }
}

// WM_NULL changes nothing. BLOCK | ABORTIFHUNG | ERRORONEXIT also prevents
// reentrancy and treats a vanishing window as a failed check.
function windows() {
  const desk = require('../input/win32');
  return {
    raw: { responsive: (id) => !!ping(id, 0, 0, 0, 0x23, 250, null) },
    listWindows: () => desk.listWindows().filter((w) => w.exe === 'mspaint').map((w) => ({ ...w, pid: desk.pidOf(w.id) })),
    lookup: (id) => {
      if (!desk.exists(id)) return null;
      const { pid, path: exe } = desk.programOf(id);
      if (!pid || path.basename(exe).toLowerCase() !== 'mspaint.exe') return null;
      return { id, pid, exe: 'mspaint', minimized: desk.offscreen(id), title: desk.titleOf(id) };
    },
  };
}

module.exports = { launch, request, windows };
