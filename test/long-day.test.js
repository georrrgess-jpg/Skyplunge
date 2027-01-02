'use strict';
// He runs from morning to night: what he holds on to may not grow with what is said to him. See day.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFile } = require('node:child_process');

test('hours of sentences, jobs and reminders leave no timers, listeners, open files or memory behind', async () => {
  const out = await new Promise((resolve, reject) => execFile(process.execPath, ['--expose-gc', path.join(__dirname, 'day.js'), '3', '35'], { maxBuffer: 1e7 }, (e, text) => (e ? reject(new Error(`${e.message}\n${text}`)) : resolve(text))));
  const hours = out.trim().split('\n').map((l) => JSON.parse(l)), [, first] = hours, last = hours.at(-1), all = JSON.stringify(hours);
  assert.equal(last.said, 105);
  assert.ok(last.timers <= first.timers + 3, `timers: ${all}`);
  assert.ok(last.listeners <= first.listeners + 3, `listeners: ${all}`);
  assert.ok(last.files <= first.files + 3, `open files: ${all}`);
  assert.ok(last.heapMB <= first.heapMB + 3, `memory: ${all}`);
  assert.ok(last.codeMB <= first.codeMB + 10, `compiled: ${all}`);
  assert.ok(last.disk.bytes < 2e6, `on the disk: ${all}`);
});
