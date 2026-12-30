'use strict';
// Windows keeps the filter and signals our handle. No PowerShell process, event payload,
// hook or log scan in the app-crash notification path. See Microsoft's pull model at
// https://learn.microsoft.com/windows/win32/wes/subscribing-to-events
function subscribe(notice, windows = process.platform === 'win32', ffi) {
  if (!ffi && (!windows || process.env.BOB_TEST || process.env.BOB_TEST_HOME)) return;
  ffi ||= require('koffi');
  const kernel = ffi.load('kernel32.dll'), events = ffi.load('wevtapi.dll');
  const create = kernel.func('intptr __stdcall CreateEventW(void *, int32 manual, int32 state, str16 name)');
  const wait = kernel.func('uint32 __stdcall WaitForSingleObject(intptr h, uint32 ms)');
  const reset = kernel.func('int32 __stdcall ResetEvent(intptr h)');
  const release = kernel.func('int32 __stdcall CloseHandle(intptr h)');
  const watch = events.func('intptr __stdcall EvtSubscribe(intptr session, intptr signal, str16 channel, str16 filter, intptr bookmark, void *context, void *callback, uint32 flags)');
  const next = events.func('int32 __stdcall EvtNext(intptr sub, uint32 count, _Out_ intptr *evt, uint32 ms, uint32 flags, _Out_ uint32 *size)');
  const close = events.func('int32 __stdcall EvtClose(intptr handle)');
  let signal = create(null, 1, 0, null);
  if (!signal) return;
  let subscription, timer, more = false;
  function stop() {
    clearInterval(timer);
    if (subscription) { close(subscription); subscription = null; }
    // Windows gives the same number to the next handle. Closing it twice would close somebody else's.
    if (signal) { release(signal); signal = null; }
  }
  try {
    subscription = watch(0, signal, 'Application', "*[System[(Provider[@Name='Application Error'] and EventID=1000) or (Provider[@Name='Application Hang'] and EventID=1002)]]", 0, null, null, 1);
    if (!subscription) { stop(); return; }
    timer = setInterval(() => {
      if (!signal || !more && wait(signal, 0) !== 0) return;
      reset(signal);
      const evt = [0], size = [0];
      let count = 0;
      while (count < 32 && next(subscription, 1, evt, 0, 0, size) && size[0]) { close(evt[0]); count++; }
      // Windows signals once for all that is there. What is left over is fetched next time without a new signal.
      more = count === 32;
      if (count) notice();
    }, 15000);
    timer.unref?.();
    return stop;
  } catch (e) { stop(); throw e; }
}
module.exports = { subscribe };
