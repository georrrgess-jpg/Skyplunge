'use strict';
// A “job object” of Windows around a program that Bob has started: all that the program starts is in it as well, and ends
// with it, also when the program itself has gone long before, or Bob. Without it, only a program that is still there can be
// asked for its children. Elsewhere the group of processes does this, see ./run.js.
const ENDS_WITH_US = 0x2000, LIMITS = 9, SIZE = 144; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JobObjectExtendedLimitInformation

let api; // undefined: not looked yet, null: not here
function native() {
  if (api !== undefined) return api;
  try {
    if (process.platform !== 'win32') return (api = null);
    const kernel = require('koffi').load('kernel32.dll');
    api = {
      make: kernel.func('intptr __stdcall CreateJobObjectW(void *security, str16 name)'),
      set: kernel.func('int __stdcall SetInformationJobObject(intptr job, int kind, void *data, uint32 size)'),
      open: kernel.func('intptr __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)'),
      put: kernel.func('int __stdcall AssignProcessToJobObject(intptr job, intptr process)'),
      end: kernel.func('int __stdcall TerminateJobObject(intptr job, uint32 code)'),
      close: kernel.func('int __stdcall CloseHandle(intptr handle)'),
    };
  } catch (e) {
    console.error('Fence:', e.message);
    api = null;
  }
  return api;
}

/** @param pid of a child that has just been started @returns a function that ends all that is left of it, or null where it can't be done */
function fence(pid) {
  const k = pid && native();
  if (!k) return null;
  const job = k.make(null, null);
  if (!job) return null;
  const limits = Buffer.alloc(SIZE);
  limits.writeUInt32LE(ENDS_WITH_US, 16);
  const process_ = k.set(job, LIMITS, limits, SIZE) ? k.open(0x0101, 0, pid) : 0; // PROCESS_SET_QUOTA | PROCESS_TERMINATE
  const inside = process_ && k.put(job, process_);
  if (process_) k.close(process_);
  if (!inside) return k.close(job), null;
  let over = false;
  return () => {
    if (over) return;
    over = true;
    k.end(job, 1);
    k.close(job);
  };
}

module.exports = { fence };
