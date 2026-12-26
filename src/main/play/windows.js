'use strict';
// Read-only queries. No event hooks in other processes, no screenshots and no
// audio capture. These functions are bound lazily, only for an invited visit.
const { same } = require('./stage');

const STORE = 'Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore';
const DEVICES = ['graphicsCaptureProgrammatic', 'graphicsCaptureWithoutBorder', 'microphone', 'webcam'];
const HKCU = -2147483647, READ = 0x20019, QWORD = 0x40, MISSING = 2, END = 259;

/** Check the system's camera, microphone and graphics-capture indicators, even
 * if the browser tab taking the call is no longer in front. A single change
 * notification keeps us from walking the list of clients on every poll. */
function indicators(reg, kernel, self) {
  const open = reg.func('int32 __stdcall RegOpenKeyExW(intptr key, str16 name, uint32 flags, uint32 rights, _Out_ intptr *out)');
  const close = reg.func('int32 __stdcall RegCloseKey(intptr key)');
  const child = reg.func('int32 __stdcall RegEnumKeyExW(intptr key, uint32 i, _Out_ uint16 *name, _Inout_ uint32 *len, void *reserved, void *cls, void *clen, void *time)');
  const read = reg.func('int32 __stdcall RegGetValueW(intptr key, str16 sub, str16 value, uint32 flags, void *type, void *data, _Inout_ uint32 *size)');
  const notify = reg.func('int32 __stdcall RegNotifyChangeKeyValue(intptr key, int32 tree, uint32 filter, intptr event, int32 asyncMode)');
  const event = kernel.func('intptr __stdcall CreateEventW(void *desc, int32 manual, int32 on, str16 name)');
  const wait = kernel.func('uint32 __stdcall WaitForSingleObject(intptr event, uint32 ms)');
  const release = kernel.func('int32 __stdcall CloseHandle(intptr handle)');
  const key = (parent, name) => {
    const out = [0], code = open(parent, name, 0, READ, out);
    if (code === MISSING) return 0;
    if (code !== 0) throw new Error('Cannot check capture status');
    return out[0];
  };
  const time = (base, app, name) => {
    const data = Buffer.alloc(8), code = read(base, app, name, QWORD, null, data, [8]);
    if (code === MISSING) return null;
    if (code !== 0) throw new Error('Cannot check capture status');
    return data.readBigUInt64LE();
  };
  function active(root, group) {
    const base = key(root, group);
    if (!base) return false;
    try {
      const buf = new Uint16Array(512);
      for (let i = 0; i < 2048; i++) {
        const len = [buf.length], code = child(base, i, buf, len, null, null, null, null);
        if (code === END) return false;
        if (code !== 0) break;
        const app = String.fromCharCode(...buf.subarray(0, len[0]));
        if (app === 'NonPackaged') {
          if (active(base, app)) return true;
          continue;
        }
        // Bob can be listening for his own name. A different app using the
        // microphone might be a call, even with a blank or unrelated title.
        if (app.replaceAll('#', '\\').toLowerCase() === self.toLowerCase()) continue;
        const start = time(base, app, 'LastUsedTimeStart');
        if (start && (time(base, app, 'LastUsedTimeStop') ?? 0n) < start) return true;
      }
      return true; // could not enumerate all clients
    } finally {
      close(base);
    }
  }
  let root = 0, changed = 0, cached = '', armed = false;
  return {
    reason() {
      if (armed) {
        const status = wait(changed, 0);
        if (status === 258) return cached; // WAIT_TIMEOUT, no change
        if (status !== 0) return 'unknown';
      }
      armed = false;
      root ||= key(HKCU, STORE);
      if (!root) return ''; // no per-app indicators on older builds
      changed ||= event(null, 0, 0, null);
      if (!changed || notify(root, 1, 5, changed, 1) !== 0) return 'unknown';
      armed = true;
      cached = 'unknown';
      const device = DEVICES.find((d) => active(root, d));
      cached = device ? (device.startsWith('graphics') ? 'sharing' : 'capture') : '';
      return cached;
    },
    dispose() {
      if (root) close(root);
      if (changed) release(changed);
      changed = root = 0;
      armed = false;
    },
  };
}

function windows(koffi = require('koffi')) {
  const user = koffi.load('user32.dll');
  const metrics = user.func('int __stdcall GetSystemMetrics(int index)');
  const query = koffi.load('shell32.dll').func('int32 __stdcall SHQueryUserNotificationState(_Out_ int32 *state)');
  const motion = user.func('int32 __stdcall SystemParametersInfoW(uint32 action, uint32 param, _Out_ int32 *value, uint32 flags)');
  const style = user.func('int32 __stdcall GetWindowLongW(intptr hwnd, int index)');
  const type = user.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *buf, int size)');
  const top = user.func('intptr __stdcall GetTopWindow(intptr hwnd)');
  const next = user.func('intptr __stdcall GetWindow(intptr hwnd, uint32 cmd)');
  const visible = user.func('int32 __stdcall IsWindowVisible(intptr hwnd)');
  const signals = indicators(koffi.load('advapi32.dll'), koffi.load('kernel32.dll'), process.execPath);
  const buf = new Uint16Array(120);
  const info = (id) => ({
    className: String.fromCharCode(...buf.subarray(0, type(id, buf, buf.length))),
    caption: (style(id, -16) & 0x00c00000) === 0x00c00000, // WS_CAPTION
  });
  return {
    info, dispose: signals.dispose,
    status() {
      if (metrics(0x1000) || metrics(0x2001)) return { reason: 'sharing' }; // remote session/control
      const state = [0], animate = [0];
      if (query(state) !== 0) return { reason: 'unknown' };
      // QUNS_NOT_PRESENT, BUSY, RUNNING_D3D_FULL_SCREEN, PRESENTATION_MODE, APP.
      const reason = { 1: 'away', 2: 'full', 3: 'game', 4: 'sharing', 7: 'full' }[state[0]];
      if (reason) return { reason };
      if (![5, 6].includes(state[0])) return { reason: 'unknown' };
      return { reason: signals.reason(), less: !motion(0x1042, 0, animate, 0) || !animate[0] }; // SPI_GETCLIENTAREAANIMATION
    },
    *extra(raw, foreground, known) {
      const seen = new Set(known.map((w) => String(w.id)));
      for (let h = top(0), n = 0; h && n < 2000; h = next(h, 2), n++) {
        if (seen.has(String(h)) || !visible(h) || raw.ownWindow(h)) continue;
        const front = same(h, foreground);
        // Sharing controls can be untitled tool windows, always on top, or
        // incapable of taking focus (TOOLWINDOW, TOPMOST, NOACTIVATE).
        const title = raw.titleOf(h);
        // Desk's normal inventory omits untitled top-level windows. A game
        // on another monitor may have no title and no extended styles.
        if (!front && title && !(style(h, -20) & (0x80 | 0x8 | 0x08000000))) continue;
        if (raw.offscreen?.(h)) continue;
        seen.add(String(h));
        yield { id: h, front, title, exe: raw.exeOfWindow(h), ...info(h) };
      }
    },
  };
}

module.exports = { windows, indicators };
