'use strict';
// Only temporary documents and simulated drive mappings. Never probe a share.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { safeStat } = require('../src/main/evidence/local');
const { readDocument } = require('../src/main/evidence/reader');
const { Tables, unchanged } = require('../src/main/evidence/tables');

test('only a plain, absolute path reaches a local file, including in the worker', async (t) => {
  const dir = await fs.mkdtemp(path.join(home, 'local-'));
  const file = path.join(dir, 'total.txt');
  await fs.writeFile(file, 'Total: 12');
  const stat = await safeStat(file);
  assert.equal(stat.size, 9n);
  assert.equal(typeof stat.mtimeNs, 'bigint');
  await assert.rejects(safeStat(dir), /regular document/);
  const lstat = t.mock.method(fs, 'lstat', () => assert.fail('unexpected file lookup'));
  const traversal = [dir, 'missing', '..', 'total.txt'].join(path.sep);
  for (const invalid of [undefined, '', 'total.txt', traversal, file + '\0', file + ':stream.txt',
    '//example.invalid/share/total.txt', '\\\\example.invalid\\share\\total.txt', '\\\\?\\C:\\total.txt']) {
    await assert.rejects(safeStat(invalid), /local file/);
  }
  assert.equal(lstat.mock.callCount(), 0);
  await assert.rejects(readDocument(traversal, []), /local file/);
});

test('a linked parent stops reads and refreshes before even a lookup of the original document', async (t) => {
  const dir = await fs.mkdtemp(path.join(home, 'linked-'));
  const folder = path.join(dir, 'docs'), target = path.join(dir, 'original');
  const file = path.join(folder, 'total.txt');
  await fs.mkdir(folder);
  await fs.writeFile(file, 'Total: 12');
  const read = t.mock.fn(async () => ({ cells: [] }));
  const db = new Tables(path.join(dir, 'tables.json'), { readDocument: read });
  const id = await db.start({ name: 'Costs', fields: ['Total'], files: [file] });
  await db.work?.done;
  const row = db.row(id, db.view(id).table.rows[0].id);
  await unchanged(row);
  // The same file and its identity remain reachable through the new junction.
  await fs.rename(folder, target);
  await fs.symlink(target, folder, process.platform === 'win32' ? 'junction' : 'dir');
  const lstat = t.mock.method(fs, 'lstat');
  await assert.rejects(safeStat(file), /linked/i);
  await assert.rejects(unchanged(row), /changed/i);
  await db.start({ id, mode: 'refresh' });
  await db.work?.done;
  assert.equal(db.view(id).table.failed, 1);
  assert.equal(read.mock.callCount(), 1);
  assert.ok(lstat.mock.calls.every(({ arguments: [name] }) => name !== file));
});

test('a reader checks both identities in the parent and can stop during a pending check', async (t) => {
  const dir = await fs.mkdtemp(path.join(home, 'identity-'));
  const file = path.join(dir, 'total.txt');
  await fs.writeFile(file, 'Total: 12');
  const stop = new AbortController(), lstat = fs.lstat;
  let checks = 0, release;
  t.mock.method(fs, 'lstat', async (at, options) => {
    const stat = await lstat(at, options);
    if (at === file) {
      checks++;
      if (checks === 2) stat.mtimeNs += 1n;
      if (checks === 3) {
        stop.abort();
        await new Promise((resolve) => { release = resolve; });
      }
    }
    return stat;
  });
  await assert.rejects(readDocument(file, []), /changed/);
  try {
    await assert.rejects(readDocument(file, [], { signal: stop.signal }), { name: 'AbortError' });
    assert.equal(checks, 3);
  } finally {
    release?.();
  }
});

test('Windows rechecks the drive first and never descends into a reparse point or cloud placeholder', async (t) => {
  // Load the checker with simulated Windows calls even on a non-Windows host.
  const Module = require('node:module'), load = Module._load;
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  const id = require.resolve('../src/main/evidence/local'), original = require.cache[id];
  t.after(() => {
    Object.defineProperty(process, 'platform', platform);
    require.cache[id] = original;
  });
  delete require.cache[id];
  const { safeStat: inspect } = require(id);
  const calls = [];
  let drive = 4, flags = 0x10, available = false;
  const kernel = {
    func(signature) {
      const root = signature.includes('GetDriveTypeW');
      return { async(name, done) {
        calls.push(name);
        if (root) return done(null, drive);
        done(null, name.endsWith('\\docs') ? flags : 0x80);
      } };
    },
  };
  t.mock.method(Module, '_load', function (name, ...args) {
    if (name !== 'koffi') return load.call(this, name, ...args);
    if (!available) throw new Error('Native module unavailable');
    return { load: () => kernel };
  });
  const lstat = t.mock.method(fs, 'lstat', async () => ({ isSymbolicLink: () => false, isFile: () => true }));
  Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
  const file = 'Z:/docs/total.txt';
  await assert.rejects(inspect(file), /local file/);
  available = true;
  for (const name of ['Z:docs\\total.txt', '\\docs\\total.txt', '\\\\?\\UNC\\example.invalid\\docs\\total.txt',
    'Z:/docs:other/total.txt', 'Z:\\docs\\NUL.txt', 'Z:\\docs.\\total.txt', 'Z:\\docs\\..\\total.txt']) {
    await assert.rejects(inspect(name), /local file/);
  }
  assert.deepEqual(calls, []);
  for (drive of [4, 0, 1, 99]) {
    await assert.rejects(inspect(file), /local file/);
    assert.deepEqual(calls.splice(0), ['Z:\\']);
  }
  drive = 3;
  for (flags of [0x410, 0x1010, 0x40010, 0x400010, 0xffffffff]) {
    await assert.rejects(inspect(file), /links|local copy|not be found/i);
    assert.deepEqual(calls.splice(0), ['Z:\\', '\\\\?\\Z:\\docs']);
  }
  assert.equal(lstat.mock.callCount(), 0);
  flags = 0x10;
  await inspect(file);
  assert.deepEqual(calls.splice(0), ['Z:\\', '\\\\?\\Z:\\docs', '\\\\?\\Z:\\docs\\total.txt']);
  drive = 4; // The same name is now a mapped drive.
  await assert.rejects(inspect(file), /local file/);
  assert.deepEqual(calls, ['Z:\\']);
  assert.equal(lstat.mock.callCount(), 1);
});
