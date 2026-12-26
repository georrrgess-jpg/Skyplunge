'use strict';
// A thread that Windows keeps waiting is let go, and never ended from outside: within a call to Windows that would take Bob down with it.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Worker } = require('worker_threads');
const { Uia } = require('../src/main/uia');
const { sign, leave } = require('../src/main/leave');

/** A Uia with threads that answer only when told to. */
function slow() {
  const u = new Uia({ slow: true }), made = [];
  u.make = () => {
    const heard = {}, w = { asked: [], ended: 0, on: (e, f) => (heard[e] = f), once: (e, f) => (heard[`once ${e}`] = f), unref() {}, terminate() { w.ended++; }, postMessage: (m) => w.asked.push(m) };
    w.says = (m) => { heard.message(m); heard['once message']?.(m); };
    made.push(w);
    return w;
  };
  u.spawn();
  made[0].says({ ready: true });
  return { u, made };
}

test('several questions that come too late cost one thread, and the fresh one is left alone', async () => {
  const { u, made } = slow();
  const answers = Promise.all([u.ask({ kind: 'tabs' }, 30), u.ask({ kind: 'press' }, 45), u.ask({ kind: 'named' }, 60)]);
  assert.deepEqual(await answers, [null, null, null]);
  await new Promise((go) => setTimeout(go, 60));
  assert.equal(made.length, 2);
  made[0].says({ id: 1, result: ['late'] }); // it got free in the end
  made[1].says({ ready: true });
  const next = u.ask({ kind: 'tabs' }, 500);
  made[1].says({ id: made[1].asked.at(-1).id, result: ['a tab'] });
  assert.deepEqual(await next, ['a tab']);
  assert.deepEqual(made.map((w) => w.ended), [0, 0], 'nobody is ended from outside');
  assert.equal(Atomics.load(made[0].stop, 0), 1);
  assert.equal(Atomics.load(made[1].stop, 0), 0);
  u.close();
  assert.equal(Atomics.load(made[1].stop, 0), 1);
  assert.equal(await u.ask({ kind: 'tabs' }, 50), null);
});

test('a real thread finishes what it is in, does nothing of what is in line, and ends by itself', async () => {
  const stop = sign(), said = [];
  const w = new Worker(`const { parentPort, workerData } = require('worker_threads'), { left } = require(workerData.file);
    parentPort.on('message', (m) => { if (left(workerData)) return; const end = Date.now() + (m.ms || 0); while (Date.now() < end); parentPort.postMessage(m.id); });
    parentPort.postMessage('ready');`, { eval: true, workerData: { stop, file: require.resolve('../src/main/leave') } });
  w.on('message', (m) => said.push(m));
  await new Promise((go) => w.once('message', go));
  w.postMessage({ id: 1, ms: 150 });
  w.postMessage({ id: 2 });
  await new Promise((go) => setTimeout(go, 60));
  leave(w, stop);
  assert.equal(await new Promise((go) => w.once('exit', go)), 0);
  assert.deepEqual(said, ['ready', 1]);
});
