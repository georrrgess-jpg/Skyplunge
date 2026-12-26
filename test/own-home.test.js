'use strict';
// No test may see the files of whoever runs it. See own-home.js.
const { home, outside } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const bin = require('../src/main/undo/bin');
const { Where, within } = require('../src/main/undo/where');
const { filesOf } = require('../src/main/spaces/history');
const { facts } = require('../src/main/spaces/facts');
const { explorer } = require('../src/main/toolkit/explorer');

test('the home folder is one of the tests, and no OneDrive is known', () => {
  assert.equal(os.homedir(), home);
  assert.match(path.basename(home), /^bob-home-/);
  for (const n of ['OneDrive', 'OneDriveCommercial', 'OneDriveConsumer']) assert.equal(process.env[n], undefined, n);
  for (const n of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'XDG_DATA_HOME']) assert.ok(within(process.env[n], home), n);
  const where = new Where();
  assert.deepEqual(where.cloud, []);
  for (const [name, dir] of Object.entries(where.known())) assert.ok(within(dir, home), name);
});

test('no history of a browser, no Recycle Bin and nothing of the real desktop is found', async () => {
  for (const key of ['chrome', 'edge', 'brave', 'vivaldi', 'firefox']) assert.deepEqual(filesOf(key), [], key);
  assert.deepEqual(await bin.places(path.join(home, 'a.txt')), []);
  assert.deepEqual(await explorer(), []);
  const { folders, office } = await facts([process.pid]);
  assert.deepEqual([folders.size, office.size], [0, 0]);
});

test('a program that a test starts has the same home, and only outside() knows the real one', () => {
  const { stdout } = spawnSync(process.execPath, ['-p', 'require("os").homedir()'], { encoding: 'utf8' });
  assert.equal(stdout.trim(), home);
  const real = outside();
  assert.ok(!within(real.USERPROFILE || real.HOME, home));
});

test('it is there before any test begins, also when a single file is run', () => {
  const { scripts } = require('../package.json');
  assert.match(scripts.test, /--require \.\/test\/own-home\.js/);
  const first = fs.readFileSync(path.join(__dirname, 'rig.js'), 'utf8').match(/require\('([^']+)'\)/)[1];
  assert.equal(first, './own-home');
});
