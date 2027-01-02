'use strict';
// The clock of the tests: always a Tuesday morning, whenever somebody runs them. Shortly after midnight many of them used
// to fail, as Bob then rightly asks which day "tomorrow" is, and near the end of a month or a year a few others did.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Worker } = require('node:worker_threads');
const { execFileSync } = require('node:child_process');
const { page } = require('./daytime');

const TORONTO = { timeZone: 'America/Toronto', weekday: 'long', hour: 'numeric', hourCycle: 'h23' };
const there = (d) => d.toLocaleString('en-US', TORONTO);

test('each test begins on a Tuesday at ten in the morning in Toronto, and time goes on', async () => {
  if (process.env.BOB_TEST_NOW) return; // somebody tries another hour on purpose
  assert.match(there(new Date()), /^Tuesday.* 10$/);
  const then = Date.now(), a = new Date();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(Date.now() - then >= 15 && Date.now() - then < 60e3);
  assert.ok(a instanceof Date && Math.abs(a - then) < 1000 && structuredClone(a).getTime() === a.getTime());
  assert.equal(new Date(2027, 1, 29).getMonth(), 2, 'a day that is named is that day');
  assert.equal(new Date(0).toISOString(), '1970-01-01T00:00:00.000Z');
});

test('a file that is written meanwhile is as old as the clock says, and one that was given a time keeps it', async () => {
  const f = path.join(home, 'clock.txt');
  fs.writeFileSync(f, 'x');
  for (const s of [fs.statSync(f), await fs.promises.stat(f), await new Promise((ok) => fs.stat(f, (_, s) => ok(s)))]) {
    assert.ok(Math.abs(Date.now() - s.mtimeMs) < 60e3);
    assert.ok(Math.abs(new Date() - s.mtime) < 60e3);
  }
  const plain = fs.statSync(f), exact = fs.statSync(f, { bigint: true });
  assert.deepEqual([exact.mtimeMs, exact.mtimeNs / 1000000n], [BigInt(Math.floor(plain.mtimeMs)), BigInt(Math.floor(plain.mtimeMs))]);
  for (let i = 0; i < 2; i++) {
    const open = await fs.promises.open(f);
    assert.equal((await open.stat()).mtimeMs, plain.mtimeMs);
    await open.close();
  }
  const hour = new Date(Date.now() - 3600e3);
  fs.utimesSync(f, hour, hour);
  assert.ok(Math.abs(fs.statSync(f).mtimeMs - hour) < 1000);
});

test('a thread with settings of its own goes by the same clock, for files too', async () => {
  const f = path.join(home, 'thread.txt');
  fs.writeFileSync(f, 'x');
  const w = new Worker(`require('node:worker_threads').parentPort.postMessage([Date.now(), require('node:fs').statSync(${JSON.stringify(f)}).mtimeMs])`, { eval: true, execArgv: [] });
  const [now, written] = await new Promise((ok, no) => w.once('message', ok).once('error', no));
  assert.ok(Math.abs(Date.now() - now) < 30e3);
  assert.equal(written, fs.statSync(f).mtimeMs);
});

test('a page in a browser can go by the same clock', () => {
  const world = vm.createContext({});
  vm.runInContext(page, world);
  assert.ok(Math.abs(vm.runInContext('Date.now()', world) - Date.now()) < 5000);
  assert.ok(Math.abs(vm.runInContext('new Date().getTime()', world) - Date.now()) < 5000);
});

test('another hour can be tried for all of them', () => {
  const env = { ...process.env, BOB_TEST_NOW: '2028-02-29T00:30-05:00' };
  for (const k of ['BOB_TEST_CLOCK', 'BOB_TEST_BEGAN', 'NODE_TEST_CONTEXT']) delete env[k];
  const said = execFileSync(process.execPath, ['--require', './test/own-home.js', '-p', 'new Date().toISOString()'], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
  assert.match(said, /^2028-02-29T05:30/);
});
