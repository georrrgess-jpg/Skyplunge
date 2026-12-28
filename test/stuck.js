'use strict';
// When the main process stands still for seconds, no check can say where: its own timers wait as well. So a thread beside it
// looks whether it still moves, and writes down what it is doing at that moment. For the checks on Windows.
const { Worker } = require('node:worker_threads');

const BESIDE = `
const { workerData: beat } = require('node:worker_threads'), { Session } = require('node:inspector'), fs = require('node:fs');
const tell = (s) => { try { fs.writeSync(1, 'note  ' + s + '\\n'); } catch {} };
let last = -1, since = Date.now(), told = 0;
// How the PC itself is doing: a machine without memory or with a busy processor stands still through nobody's fault here.
const os = require('node:os'), sum = () => os.cpus().reduce((a, { times: t }) => [a[0] + t.idle, a[1] + t.user + t.nice + t.sys + t.idle + t.irq], [0, 0]);
let load = sum();
const pc = () => { const was = load, all = (load = sum())[1] - was[1]; return Math.round(os.freemem() / 1048576) + ' MB free, processor ' + (all ? Math.round(100 - (load[0] - was[0]) / all * 100) : 0) + ' %'; };
setInterval(() => {
  const now = Atomics.load(beat, 0);
  if (now !== last) { if (told) tell('the main process goes on after ' + (Date.now() - since) + ' ms, ' + pc()); else if (!(now % 10)) load = sum(); last = now; since = Date.now(); told = 0; return; }
  if (Date.now() - since < 4000 * (told + 1) || told > 2) return;
  told++;
  tell('it stands still, ' + pc());
  const s = new Session(), files = new Map();
  try {
    s.connectToMainThread();
    s.on('Debugger.scriptParsed', ({ params }) => files.set(params.scriptId, params.url));
    s.on('Debugger.paused', ({ params }) => {
      tell('stands still at ' + params.callFrames.slice(0, 12).map((f) => (f.functionName || 'fn') + ' ' + (files.get(f.location.scriptId) || f.url).split(/[\\\\\\\\/]/).slice(-2).join('/') + ':' + (f.location.lineNumber + 1)).join(' < '));
      s.post('Debugger.resume', () => s.disconnect());
    });
    s.post('Debugger.enable');
    s.post('Debugger.pause');
    setTimeout(() => tell('it was asked at ' + new Date().toISOString() + ' where it stands; without an answer it is inside Windows'), 1500);
  } catch (e) { tell('nobody can look inside: ' + e.message); }
}, 500);
`;

/** @returns stop() */
function watch() {
  const beat = new Int32Array(new SharedArrayBuffer(4)), timer = setInterval(() => Atomics.add(beat, 0, 1), 200);
  const worker = new Worker(BESIDE, { eval: true, workerData: beat });
  worker.unref();
  timer.unref();
  return () => (clearInterval(timer), worker.terminate());
}

module.exports = { watch };
