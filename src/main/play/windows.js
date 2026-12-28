'use strict';
// Read-only queries. No event hooks in other processes, no screenshots and no
// audio capture. These functions are bound lazily, only for an invited visit.
const { same } = require('./stage');

const STORE = 'Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore';
const DEVICES = ['graphicsCaptureProgrammatic', 'graphicsCaptureWithoutBorder', 'microphone', 'webcam'];
const HKCU = -2147483647, READ = 0x20019, QWORD = 0x40, MISSING = 2;

/** Which programs use the camera, the microphone or a picture of the screen at this
 * moment, even if the browser tab taking the call is no longer in front. A single
 * change notification keeps us from walking the list of clients on every poll.
 * It only says who: whether that is a call or a share is decided in context.js. */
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
  function active(root, group, found = new Set()) {
    const base = key(root, group);
    if (!base) return found;
    try {
      const buf = new Uint16Array(512);
      for (let i = 0; i < 2048; i++) {
        const len = [buf.length], code = child(base, i, buf, len, null, null, null, null);
        if (code !== 0) break; // END, or nothing more can be read
        const app = String.fromCharCode(...buf.subarray(0, len[0]));
        if (app === 'NonPackaged') {
          active(base, app, found);
          continue;
        }
        // Bob listens for his own name and looks at the screen: never about himself.
        if (app.replaceAll('#', '\\').toLowerCase() === self.toLowerCase()) continue;
        const start = time(base, app, 'LastUsedTimeStart');
        if (start && (time(base, app, 'LastUsedTimeStop') ?? 0n) < start) found.add(app.split(/[#\\]/).at(-1).replace(/\.exe$/i, '').replace(/_[a-z0-9]{13}$/i, ''));
      }
      return found;
    } finally {
      close(base);
    }
  }
  const nobody = { screen: [], talking: [] };
  let root = 0, changed = 0, cached = nobody, armed = false;
  return {
    /** @returns { screen: who takes pictures of it, talking: who uses the microphone or the camera }, by the names of their programs */
    users() {
      try {
        if (armed && wait(changed, 0) === 258) return cached; // WAIT_TIMEOUT, no change
        armed = false;
        root ||= key(HKCU, STORE);
        if (!root) return nobody; // no per-app indicators on older builds
        changed ||= event(null, 0, 0, null);
        armed = !!changed && notify(root, 1, 5, changed, 1) === 0;
        const of = (kind) => [...new Set(DEVICES.filter((d) => d.startsWith('graphics') === kind).flatMap((d) => [...active(root, d)]))];
        cached = { screen: of(true), talking: of(false) };
        return cached;
      } catch {
        return nobody; // what cannot be read is no evidence of anything
      }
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
  const info = (id) => {
    const look = style(id, -16), more = style(id, -20);
    return {
      className: String.fromCharCode(...buf.subarray(0, type(id, buf, buf.length))),
      caption: (look & 0x00c00000) === 0x00c00000, // WS_CAPTION
      maximized: !!(look & 0x01000000), // with a hidden taskbar it covers the monitor as well, and is a window all the same
      over: !!(more & (0x20 | 0x80 | 0x08000000)), // TRANSPARENT to the mouse, a TOOLWINDOW or NOACTIVATE: the overlays of graphics cards, games and wallpapers
    };
  };
  // Where the text cursor blinks. Programs that draw their own do not tell.
  const gui = user.func('int32 __stdcall GetGUIThreadInfo(uint32 thread, _Inout_ int32 *info)');
  const across = user.func('int32 __stdcall ClientToScreen(intptr hwnd, _Inout_ int32 *point)');
  const WORDS = process.arch === 'ia32' ? 12 : 18, HWND = process.arch === 'ia32' ? 7 : 12; // GUITHREADINFO in 32-bit words: hwndCaret, then rcCaret at the end
  return {
    info, dispose: signals.dispose,
    /**
     * What Windows itself says: { presenting, controlled: somebody else moves this mouse, exclusive: a game has the screen for
     * itself, screen and talking: see users(), less: its animations are off }.
     * "Busy" (2) and "an app is in full screen" (7) are not passed on: many an overlay sets them, and context.js looks for itself.
     */
    status() {
      const state = [0], animate = [0];
      const told = query(state) === 0 ? state[0] : 0;
      return {
        presenting: told === 4, exclusive: told === 3, controlled: !!metrics(0x2001), ...signals.users(),
        less: !!motion(0x1042, 0, animate, 0) && !animate[0], // SPI_GETCLIENTAREAANIMATION
      };
    },
    caret() {
      const it = new Int32Array(WORDS);
      it[0] = WORDS * 4;
      if (!gui(0, it) || !it[HWND]) return null;
      const [left, top, right, bottom] = it.slice(-4), point = [left, top];
      return bottom > top && across(it[HWND], point) ? { x: point[0], y: point[1], w: Math.max(1, right - left), h: bottom - top } : null;
    },
    /** The windows that Desk does not list, front to back. Those that it knows are told how deep they lie (z), like these. */
    *extra(raw, foreground, known) {
      const seen = new Map(known.map((w) => [String(w.id), w]));
      for (let h = top(0), n = 0; h && n < 2000; h = next(h, 2), n++) {
        const had = seen.get(String(h));
        if (had) had.z = n;
        if (had || !visible(h) || raw.ownWindow(h)) continue;
        const front = same(h, foreground);
        // Sharing controls can be untitled tool windows, always on top, or
        // incapable of taking focus (TOOLWINDOW, TOPMOST, NOACTIVATE).
        const title = raw.titleOf(h);
        // Desk's normal inventory omits untitled top-level windows. A game
        // on another monitor may have no title and no extended styles.
        if (!front && title && !(style(h, -20) & (0x80 | 0x8 | 0x08000000))) continue;
        if (raw.offscreen?.(h)) continue;
        const w = { id: h, z: n, front, title, exe: raw.exeOfWindow(h), ...info(h) };
        seen.set(String(h), w);
        yield w;
      }
    },
  };
}

module.exports = { windows, indicators };
