'use strict';
// Puts a picture on the Windows desktop, and the old one back. Only on request.
let call = null;
function windows() {
  if (process.platform !== 'win32') throw new Error('The desktop picture can only be changed on Windows.');
  if (call) return call;
  const koffi = require('koffi'), user32 = koffi.load('user32.dll');
  const set = user32.func('int __stdcall SystemParametersInfoW(uint32 action, uint32 size, str16 path, uint32 flags)');
  const get = user32.func('int __stdcall SystemParametersInfoW(uint32 action, uint32 size, _Out_ uint8_t *path, uint32 flags)');
  return (call = {
    get: () => {
      const b = Buffer.alloc(1040);
      return get(0x73, 520, b, 0) ? b.toString('utf16le').split('\0')[0] : '';
    },
    set: (file) => {
      if (!set(0x14, 0, file, 3)) throw new Error('Windows did not accept the picture.');
    },
  });
}

module.exports = { get: () => windows().get(), set: (file) => windows().set(file) };
