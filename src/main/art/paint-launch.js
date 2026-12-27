'use strict';
// One disposable Electron utility process for a Paint handoff. A shell
// extension can block indefinitely, even before Windows returns a process id.
// Neither the desktop mover nor UI Automation should be involved here.
const { setTimeout: pause } = require('node:timers/promises');
const { confirmDrawing, showsFile } = require('./paint-file');

const START_MS = 15000, WATCH_MS = 90000;

// If an existing Paint is stuck, don't give it another document. A single
// missed reply while it is busy is common enough to deserve a second look.
async function available(input, wait = pause) {
  const slow = () => input.listWindows().some((w) => !input.raw.responsive(w.id));
  if (!slow()) return true;
  await wait(600);
  return !slow();
}

// Some hangs occur well after Paint first displays the file. Check only the
// original handle and PID. Closing, hiding or changing the document ends the
// watch quietly. Nothing is ever closed, brought forward or reopened.
async function watch(input, file, target, wait = pause) {
  let missed = 0;
  for (let t = 0; t < WATCH_MS; t += 5000) {
    await wait(5000);
    const now = input.lookup(target.id);
    if (!now || now.pid !== target.pid || !showsFile(now, file)) break;
    if (input.raw.responsive(target.id)) missed = 0;
    else if (++missed === 2) return 'stalled';
  }
  return 'finished';
}

async function serve(port, native) {
  const input = native.windows();
  if (!(await available(input))) return port.postMessage('busy');
  const pending = new Promise((resolve) => port.once('message', ({ data }) => resolve(data)));
  port.postMessage('ready');
  const file = await pending;
  if (!native.launch(file)) return port.postMessage('failed');
  const target = await confirmDrawing(input, file, AbortSignal.timeout(12000), { interval: 750, attempts: 16 });
  if (!target) return port.postMessage('unconfirmed');
  port.postMessage('opened');
  port.postMessage(await watch(input, file, target));
}

if (process.parentPort) {
  const port = process.parentPort;
  serve(port, require('./paint-windows')).catch(() => port.postMessage('failed'));
}

function paintLauncher({ electron, talk, note, onQuit }, timeout = START_MS) {
  let current, waitUntil = 0;
  const stop = () => current?.end('stopped');
  talk.on?.('account-changed', stop);
  onQuit?.(stop);
  return (file, signal, stalled) => new Promise((resolve) => {
    if (signal.aborted) return resolve('stopped');
    if ((current && !current.opened) || Date.now() < waitUntil) return resolve('pending');
    stop();
    const child = electron.utilityProcess.fork(__filename, [], { serviceName: 'Bob Paint', stdio: 'ignore' });
    const session = talk.stopped?.signal;
    const job = { end, opened: false, sent: false };
    current = job;
    const cancel = () => end('stopped');
    let timer = setTimeout(() => end('timeout'), timeout);
    function end(status) {
      if (current !== job) return;
      current = null;
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      session?.removeEventListener('abort', cancel);
      // Stop only our helper, never Paint or the user's unsaved work.
      try { child.kill(); } catch {}
      if (!job.opened) {
        if (job.sent) waitUntil = Date.now() + 5000; // a delayed activation may still arrive
        resolve(status);
      }
      if (!['finished', 'stopped'].includes(status)) note?.('Paint handoff: ' + status);
      if (job.opened && status === 'stalled') stalled();
    }
    signal.addEventListener('abort', cancel, { once: true });
    session?.addEventListener('abort', cancel, { once: true });
    child.on('error', () => end('failed'));
    child.on('exit', () => end('exited'));
    child.on('message', (status) => {
      if (current !== job) return;
      if (status === 'ready' && !job.sent) {
        job.sent = true;
        try { child.postMessage(file); } catch { end('failed'); }
      } else if (status === 'opened' && job.sent && !job.opened) {
        job.opened = true;
        clearTimeout(timer);
        timer = setTimeout(() => end('finished'), WATCH_MS + 10000);
        timer.unref?.();
        resolve(status);
      } else if (['finished', 'busy', 'stalled', 'unconfirmed', 'failed'].includes(status)) end(status);
    });
  });
}

module.exports = { paintLauncher, serve, available, watch };
