'use strict';
// The part of the registry that belongs to the person who is signed in, and only that: no administrator, no shell, no other
// account. A pretend one with the same four functions is in test/right-click.test.js.
const USER = -2147483647; // HKEY_CURRENT_USER
const MISSING = 2;

function windowsRegistry(koffi = require('koffi')) {
  const lib = koffi.load('advapi32.dll');
  const get = lib.func('int32 __stdcall RegGetValueW(intptr root, str16 key, str16 name, uint32 flags, void *type, void *data, _Inout_ uint32 *size)');
  const set = lib.func('int32 __stdcall RegSetKeyValueW(intptr root, str16 key, str16 name, uint32 type, void *data, uint32 size)');
  const tree = lib.func('int32 __stdcall RegDeleteTreeW(intptr root, str16 key)');
  const one = lib.func('int32 __stdcall RegDeleteKeyValueW(intptr root, str16 key, str16 name)');
  return {
    /** @returns the text there, or null */
    read(key, name = '') {
      const data = Buffer.alloc(65536), size = [data.length], code = get(USER, key, name, 2, null, data, size); // REG_SZ only
      if (code) return null;
      return data.toString('utf16le', 0, Math.max(0, size[0] - 2));
    },
    write(key, name, value) {
      const number = typeof value === 'number', data = number ? Buffer.alloc(4) : Buffer.from(`${value}\0`, 'utf16le');
      if (number) data.writeUInt32LE(value);
      const code = set(USER, key, name, number ? 4 : 1, data, data.length);
      if (code) throw new Error(`Windows would not take the menu (${code}).`);
    },
    /** With all that is in it. */
    remove(key) {
      const code = tree(USER, key);
      if (code && code !== MISSING) throw new Error(`Windows would not let go of the menu (${code}).`);
    },
    drop(key, name) {
      const code = one(USER, key, name);
      if (code && code !== MISSING) throw new Error(`Windows would not let go of the menu (${code}).`);
    },
  };
}

/** Tells File Explorer that the kinds of files have changed, or the line would only come after the next sign-in. */
function tell(koffi = require('koffi')) {
  koffi.load('shell32.dll').func('void __stdcall SHChangeNotify(int32 event, uint32 flags, void *a, void *b)')(0x08000000, 0, null, null);
}

module.exports = { windowsRegistry, tell };
