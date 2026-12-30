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
  const u = new Uia({ slow: true, native: false }), made = [];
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

test('closing UI Automation retires all three workers, including during startup', async () => {
  const main = slow(), reader = slow(), outline = slow();
  Object.assign(main.u, { scout: reader.u, lister: outline.u });
  const all = [main, reader, outline];
  const waits = all.map(({ u }) => u.ask({ kind: 'tabs' }, 500));
  main.u.close();
  main.u.close();
  assert.deepEqual(await Promise.all(waits), [null, null, null]);
  for (const { u, made } of all) {
    assert.equal(u.worker, null);
    assert.equal(made[0].ended, 0);
    assert.equal(Atomics.load(made[0].stop, 0), 1);
    assert.equal(u.pending.size, 0);
  }
  // An already retired worker exits before loading any Windows libraries.
  const stop = sign();
  Atomics.store(stop, 0, 1);
  const w = new Worker(require.resolve('../src/main/uia-worker'), { workerData: { stop } });
  const seen = [];
  w.on('message', (m) => seen.push(m));
  const [code] = await require('node:events').once(w, 'exit');
  assert.equal(code, 0);
  assert.deepEqual(seen, []);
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

// --- closing Bob -------------------------------------------------------------------------------------------------
// The registry is one per process, so each of these runs in a program of its own.
const { spawnSync } = require('node:child_process');
const closes = (script) => {
  const run = spawnSync(process.execPath, ['-e', `
    const { Worker } = require('node:worker_threads'), path = ${JSON.stringify(require.resolve('../src/main/leave'))};
    const { parting, known, sign, leave, inside } = require(path);
    /** A thread that asks for messages as the real ones do; busy: it is within a call for so long. */
    const thread = (busy = 0) => {
      const stop = sign(), w = new Worker(\`const { parentPort, workerData } = require('worker_threads'), { left } = require(workerData.path);
        const lock = new Int32Array(new SharedArrayBuffer(4));
        parentPort.on('message', (m) => { if (left(workerData, () => parentPort.postMessage('gave back'))) return; if (m.busy) Atomics.wait(lock, 0, 0, m.busy); });
        parentPort.postMessage('up');\`, { eval: true, workerData: { stop, path } });
      w.on('message', (m) => m !== 'up' && said.push(m));
      known(w, () => leave(w, stop));
      return new Promise((go) => w.once('message', () => { if (busy) w.postMessage({ busy }); go(w); }));
    };
    const said = [], event = { held: 0, preventDefault() { event.held++; } }, ends = [], from = () => Date.now();
    const tell = (o) => { console.log(JSON.stringify(o)); process.kill(process.pid, 'SIGKILL'); };
    (async () => { ${script} })();`], { encoding: 'utf8', timeout: 20000 });
  assert.ok(run.stdout, run.stderr);
  return JSON.parse(run.stdout);
};

test('he closes only once every thread has let go of Windows by itself', () => {
  const r = closes(`await Promise.all([thread(), thread(), thread(120)]);
    await new Promise((r) => setTimeout(r, 40));
    const at = from(), quit = parting({ end: (hung) => tell({ hung, ms: from() - at, held: event.held, said, inside: inside(), second }) });
    quit(event); let second = quit(event) === undefined;`);
  assert.equal(r.hung, 0);
  assert.equal(r.inside, 0);
  assert.equal(r.held, 2, 'an impatient second “Quit” does not cut it short');
  assert.deepEqual(r.said, ['gave back', 'gave back', 'gave back']);
  assert.ok(r.ms < 1400, `${r.ms} ms`);
});

test('a thread that hangs in a program that does not answer keeps him for a moment, and no longer', () => {
  const r = closes(`await Promise.all([thread(), thread(60000)]);
    await new Promise((r) => setTimeout(r, 40));
    const at = from();
    parting({ ms: 300, end: (hung) => tell({ hung, ms: from() - at }) })(event);`);
  assert.equal(r.hung, 1);
  assert.ok(r.ms >= 290 && r.ms < 2000, `${r.ms} ms`);
});

test('without such a thread he closes at once, and when Windows closes nothing is held up', () => {
  assert.deepEqual(closes(`parting({ end: () => ends.push(1) })(event); setTimeout(() => tell({ held: event.held, ends }), 30);`), { held: 0, ends: [] });
  const r = closes(`const w = await thread(); let off = 0; w.once('exit', () => tell({ held: event.held, ends }));
    parting({ over: () => true, end: () => ends.push(1) })(event);`);
  assert.deepEqual(r, { held: 0, ends: [] }, 'the threads are asked all the same');
});

test('a thread that is started while he closes is sent away again', () => {
  const r = closes(`await thread(60000); await new Promise((r) => setTimeout(r, 40));
    parting({ ms: 400, end: (hung) => tell({ hung, said }) })(event); thread();`);
  assert.deepEqual(r, { hung: 1, said: ['gave back'] });
});
