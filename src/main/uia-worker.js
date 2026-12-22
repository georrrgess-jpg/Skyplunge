'use strict';
// Asks Windows UI Automation what is really under a point, and whether the
// focused box is a password field. It runs in a worker because a frozen app
// can make these calls hang.
const { parentPort } = require('worker_threads');
const koffi = require('koffi');

const ole32 = koffi.load('ole32.dll');
const oleaut32 = koffi.load('oleaut32.dll');
const CoInitializeEx = ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)');
const CoCreateInstance = ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)');
const SysFreeString = oleaut32.func('void __stdcall SysFreeString(void *s)');
const SysStringLen = oleaut32.func('uint32 __stdcall SysStringLen(void *s)');

const PT = koffi.struct('UIA_POINT', { x: 'int32', y: 'int32' });
const FromPoint = koffi.proto('int32 __stdcall UiaFromPoint(void *self, UIA_POINT pt, _Out_ void **el)');
const Focused = koffi.proto('int32 __stdcall UiaFocused(void *self, _Out_ void **el)');
const GetStr = koffi.proto('int32 __stdcall UiaGetStr(void *self, _Out_ void **s)');
const GetInt = koffi.proto('int32 __stdcall UiaGetInt(void *self, _Out_ int32 *v)');
const Release = koffi.proto('uint32 __stdcall UiaRelease(void *self)');

function guid(s) {
  const h = s.replace(/-/g, '');
  const b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}

// vtable slots from UIAutomationClient.h
const AUTOMATION = { ElementFromPoint: 7, GetFocusedElement: 8 };
const ELEMENT = { ControlType: 21, Name: 23, IsPassword: 35 };

function method(obj, slot, proto) {
  const vtable = koffi.decode(obj, 'void *');
  return koffi.decode(koffi.decode(vtable, slot * 8, 'void *'), proto);
}

const release = (obj) => method(obj, 2, Release)(obj);

function readString(el, slot) {
  const out = [null];
  if (method(el, slot, GetStr)(el, out) !== 0 || !out[0]) return '';
  const n = SysStringLen(out[0]);
  const text = n ? String.fromCharCode(...koffi.decode(out[0], koffi.array('uint16', Math.min(n, 200)))) : '';
  SysFreeString(out[0]);
  return text;
}

function readInt(el, slot) {
  const out = [0];
  return method(el, slot, GetInt)(el, out) === 0 ? out[0] : 0;
}

CoInitializeEx(null, 0);
const slot = [null];
const hr = CoCreateInstance(guid('ff48dba4-60ef-4201-aa87-54103eef594e'), null, 1, guid('30cbe57d-d9d0-452a-ab13-7ac5ac4825ee'), slot);
const uia = hr === 0 ? slot[0] : null;

parentPort.on('message', ({ id, kind, x, y }) => {
  let result = null;
  try {
    if (uia) {
      const out = [null];
      const ok = kind === 'point' ? method(uia, AUTOMATION.ElementFromPoint, FromPoint)(uia, { x, y }, out) : method(uia, AUTOMATION.GetFocusedElement, Focused)(uia, out);
      if (ok === 0 && out[0]) {
        const el = out[0];
        result = { name: readString(el, ELEMENT.Name), type: readInt(el, ELEMENT.ControlType), password: readInt(el, ELEMENT.IsPassword) !== 0 };
        release(el);
      }
    }
  } catch (e) {
    result = { error: e.message };
  }
  parentPort.postMessage({ id, result });
});
parentPort.postMessage({ ready: !!uia, hr });
