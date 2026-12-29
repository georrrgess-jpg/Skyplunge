'use strict';
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { Photos } = require('../src/main/photos/photos');

const FIVE = 5 * 60e3;
const empty = { waiting: 0, faceless: 0 };
function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const children = [];
  const photos = new Photos({
    dir: fs.mkdtempSync(path.join(home, 'photo-worker-')),
    usual: () => [], wanted: () => true, darkroom: { end() {} },
    spawn() {
      const child = new EventEmitter();
      children.push(child);
      child.terminate = () => { child.stopped = true; };
      child.postMessage = ({ requestId, act }) => {
        const reply = () => child.emit('message', { requestId, value: empty });
        if (act === 'scan') child.finishScan = reply;
        else reply();
      };
      return child;
    },
  });
  t.after(() => photos.close());
  return { photos, children, tick: ms => t.mock.timers.tick(ms) };
}

test('a long scan with nothing left to index gets a full five minutes at rest, then releases the worker', async t => {
  const { photos, children, tick } = setup(t);
  const scan = photos.look();
  await new Promise(resolve => setImmediate(resolve));
  const child = children[0];
  tick(12 * 60e3);
  assert.equal(photos.worker.child, child);
  child.finishScan();
  assert.deepEqual(await scan, empty);
  tick(FIVE - 1);
  assert.equal(photos.worker.child, child);
  tick(1);
  assert.equal(photos.worker.child, null);
  assert.ok(child.stopped);
  assert.equal(photos.ready, null);
});

test('an overlapping question cannot interrupt a scan, and a new question restarts the idle clock', async t => {
  const { photos, children, tick } = setup(t);
  const scan = photos.look();
  await photos.ask('numbers');
  tick(FIVE + 1);
  assert.equal(photos.worker.child, children[0]);
  children[0].finishScan();
  await scan;
  tick(FIVE - 1);
  await photos.ask('numbers');
  tick(FIVE - 1);
  assert.equal(photos.worker.child, children[0]);
  tick(1);
  assert.equal(photos.worker.child, null);
  await photos.ask('numbers');
  assert.equal(photos.worker.child, children[1]);
});

test('indexing between questions keeps the worker alive without losing the next chance to release it', async t => {
  const { photos, children, tick } = setup(t);
  photos.going = Promise.resolve();
  await photos.ask('numbers');
  tick(FIVE);
  assert.equal(photos.worker.child, children[0]);
  photos.going = null;
  tick(FIVE);
  assert.equal(photos.worker.child, null);
});
