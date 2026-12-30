'use strict';
// What Windows itself knows about the music: title, artist, program, shuffle and
// repeat, and the same buttons as on its volume flyout. This is the part that calls
// Windows (GlobalSystemMediaTransportControlsSessionManager), so it only loads there,
// inside media-worker.js. Slots are counted off in Windows.Media.Control's metadata;
// the first six of every interface belong to IInspectable.
const koffi = require('koffi');

const base = koffi.load('combase.dll');
const RoInitialize = base.func('int32 __stdcall RoInitialize(int32 kind)');
const RoUninitialize = base.func('void __stdcall RoUninitialize()');
const RoGetActivationFactory = base.func('int32 __stdcall RoGetActivationFactory(void *name, void *iid, _Out_ void **factory)');
const WindowsCreateString = base.func('int32 __stdcall WindowsCreateString(str16 text, uint32 length, _Out_ void **string)');
const WindowsDeleteString = base.func('int32 __stdcall WindowsDeleteString(void *string)');
const WindowsGetStringRawBuffer = base.func('str16 __stdcall WindowsGetStringRawBuffer(void *string, void *length)');

const Ask = koffi.proto('int32 __stdcall MediaAsk(void *self, void *iid, _Out_ void **out)');
const Into = koffi.proto('int32 __stdcall MediaInto(void *self, void *out)'); // a number, a yes or no, or a time
const Get = koffi.proto('int32 __stdcall MediaGet(void *self, _Out_ void **out)');
const GetAt = koffi.proto('int32 __stdcall MediaGetAt(void *self, uint32 i, _Out_ void **out)');
const Mode = koffi.proto('int32 __stdcall MediaMode(void *self, int32 mode, _Out_ void **out)');
const Flag = koffi.proto('int32 __stdcall MediaFlag(void *self, bool on, _Out_ void **out)');
const Time = koffi.proto('int32 __stdcall MediaTime(void *self, int64 ticks, _Out_ void **out)');
const Release = koffi.proto('uint32 __stdcall MediaRelease(void *self)');

function guid(s) {
  const h = s.replace(/-/g, ''), b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}
const NAME = 'Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager';
const STATICS = guid('2050c4ee-11a0-57de-aed7-c97c70338245'), ASYNC = guid('00000036-0000-0000-c000-000000000046');

const MANAGER = { Current: 6, Sessions: 7 };
const VIEW = { GetAt: 6, Size: 7 };
const SESSION = { App: 6, Media: 7, Timeline: 8, Playback: 9, Play: 10, Pause: 11, Next: 16, Previous: 17, Repeat: 21, Shuffle: 23, Position: 24 };
const MEDIA = { Title: 6, AlbumArtist: 8, Artist: 9, Album: 10 };
const PLAYBACK = { Controls: 6, Status: 7, Repeat: 9, Shuffle: 11 };
const CONTROLS = { Play: 6, Pause: 7, Next: 12, Previous: 13, Shuffle: 17, Repeat: 18, Position: 20 };
const TIMELINE = { End: 7, Position: 10, Updated: 11 };
const REPEAT = ['off', 'one', 'all'], PLAYING = 4;
const TICKS = 10000; // to a millisecond
const EPOCH = 11644473600000; // from 1601, where Windows begins to count, to 1970

const must = (hr, what) => {
  if (hr < 0) throw new Error(`${what} failed (0x${(hr >>> 0).toString(16)})`);
};
const method = (obj, slot, proto) => koffi.decode(koffi.decode(koffi.decode(obj, 'void *'), slot * 8, 'void *'), proto);
const release = (obj) => method(obj, 2, Release)(obj);

/** Calls something that hands back an object, which may be null. */
function get(obj, slot, proto = Get, ...args) {
  const out = [null];
  must(method(obj, slot, proto)(obj, ...args, out), `slot ${slot}`);
  return out[0];
}

/** Runs `fn` with an object and lets go of it afterwards, whatever happens. */
function using(obj, fn, otherwise = null) {
  if (!obj) return otherwise;
  try {
    return fn(obj);
  } finally {
    release(obj);
  }
}

const cell = Buffer.alloc(16);
function read(obj, slot) {
  cell.fill(0);
  must(method(obj, slot, Into)(obj, cell), `slot ${slot}`);
  return cell;
}
const yes = (obj, slot) => read(obj, slot)[0] !== 0;
const time = (obj, slot) => Number(read(obj, slot).readBigInt64LE(0)) / TICKS;
/** Text that Windows hands over is ours to give back; none at all is a null pointer. */
function words(obj, slot) {
  const s = get(obj, slot);
  if (!s) return '';
  try {
    return WindowsGetStringRawBuffer(s, null) || '';
  } finally {
    WindowsDeleteString(s);
  }
}

const doze = new Int32Array(new SharedArrayBuffer(4));
/** Waits for something that Windows does in its own time, and hands its result to `fn`. This is a worker, so it may block. */
function wait(operation, fn, most = 1500) {
  return using(operation, (op) => {
    using(get(op, 0, Ask, ASYNC), (info) => {
      for (const end = Date.now() + most; ; Atomics.wait(doze, 0, 0, 1)) {
        const state = read(info, 7).readInt32LE(0);
        if (state === 1) return;
        if (state > 1) throw new Error('Windows gave up on it');
        if (Date.now() > end) throw new Error('Windows took too long');
      }
    });
    return fn(op, 8);
  });
}

let manager = null;
/** @returns the list of what is playing or paused, kept for the next time */
function open() {
  if (manager) return manager;
  const name = [null];
  must(WindowsCreateString(NAME, NAME.length, name), 'naming it');
  try {
    const factory = [null];
    must(RoGetActivationFactory(name[0], STATICS, factory), 'finding the media controls');
    manager = using(factory[0], (f) => wait(get(f, 6), (op, slot) => get(op, slot), 3000));
  } finally {
    WindowsDeleteString(name[0]);
  }
  if (!manager) throw new Error('Windows has no media controls');
  return manager;
}

/** Runs fn with every session. */
function each(fn) {
  using(get(open(), MANAGER.Sessions), (list) => {
    for (let i = 0, n = read(list, VIEW.Size).readUInt32LE(0); i < n; i++) using(get(list, VIEW.GetAt, GetAt, i), (s) => fn(s, i));
  });
}

const reference = (obj, slot, fn) => using(get(obj, slot), (r) => fn(read(r, 6)), null);
const quiet = (fn, otherwise) => {
  try {
    return fn();
  } catch {
    return otherwise;
  }
};

/** What one session is about. One that closes just now has nothing to tell any more. */
function describe(s) {
  const about = { id: words(s, SESSION.App) };
  using(get(s, SESSION.Playback), (p) => {
    about.playing = read(p, PLAYBACK.Status).readInt32LE(0) === PLAYING;
    about.shuffle = reference(p, PLAYBACK.Shuffle, (b) => b[0] !== 0);
    about.repeat = reference(p, PLAYBACK.Repeat, (b) => REPEAT[b.readInt32LE(0)] || 'off');
    about.can = quiet(() => using(get(p, PLAYBACK.Controls), (c) => Object.fromEntries(Object.entries(CONTROLS).map(([k, slot]) => [k.toLowerCase(), yes(c, slot)])), {}), {});
  });
  quiet(() => using(get(s, SESSION.Timeline), (t) => {
    about.length = time(t, TIMELINE.End);
    about.at = time(t, TIMELINE.Position);
    const since = Date.now() - (time(t, TIMELINE.Updated) - EPOCH);
    if (about.playing && since > 0 && since < 36e5) about.at = Math.min(about.length || Infinity, about.at + since);
  }));
  // A web page that has just begun to play may have no name yet.
  Object.assign(about, quiet(() => wait(get(s, SESSION.Media), (op, slot) => using(get(op, slot), (m) => ({ title: words(m, MEDIA.Title), artist: words(m, MEDIA.Artist) || words(m, MEDIA.AlbumArtist), album: words(m, MEDIA.Album) }), {})), {}));
  return { title: '', artist: '', album: '', ...about };
}

const DEEDS = {
  play: (s) => get(s, SESSION.Play),
  pause: (s) => get(s, SESSION.Pause),
  next: (s) => get(s, SESSION.Next),
  previous: (s) => get(s, SESSION.Previous),
  shuffle: (s, on) => get(s, SESSION.Shuffle, Flag, !!on),
  repeat: (s, how) => get(s, SESSION.Repeat, Mode, Math.max(0, REPEAT.indexOf(how))),
  seek: (s, ms) => get(s, SESSION.Position, Time, Math.max(0, Math.round(ms * TICKS))),
};

/** @returns every session, with `current` on the one that Windows would give a media key to */
function sessions() {
  const out = [];
  each((s) => out.push(quiet(() => describe(s), null)));
  const current = quiet(() => using(get(open(), MANAGER.Current), (s) => words(s, SESSION.App), ''), '');
  const list = out.filter(Boolean), it = list.find((s) => s.id === current);
  if (it) it.current = true;
  return list;
}

/** Presses one button of the program with this id. @returns whether the program took it */
function act(id, deed, value) {
  let done = false, met = false;
  each((s) => {
    if (met || words(s, SESSION.App) !== id) return;
    met = true;
    done = wait(DEEDS[deed](s, value), (op, slot) => yes(op, slot));
  });
  return done;
}

module.exports = { start: () => must(RoInitialize(1), 'starting'), sessions, act, reset: () => (manager = null), end: () => { if (manager) release(manager); manager = null; RoUninitialize(); } };
