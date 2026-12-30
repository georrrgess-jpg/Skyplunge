'use strict';
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Use the real settings serializer and file writer in a disposable profile.
// The synthetic secrets never go through Windows or read the environment key.
function profile(t) {
  const dir = fs.mkdtempSync(path.join(home, 'settings-'));
  const electron = {
    app: { getPath: () => dir },
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('fixture-' + s) },
  };
  const load = Module._load, file = require.resolve('../src/main/settings'), cached = require.cache[file];
  const mockLoad = t.mock.method(Module, '_load', function (name, ...args) {
    return name === 'electron' ? electron : load.call(this, name, ...args);
  });
  delete require.cache[file];
  try {
    const { Settings } = require(file);
    return new Settings();
  } finally {
    mockLoad.mock.restore();
    if (cached) require.cache[file] = cached;
    else delete require.cache[file];
  }
}

function fullDisk(t, settings) {
  const original = fs.openSync;
  const blocked = t.mock.method(fs, 'openSync', function (file, ...args) {
    if (file === settings.file + '.tmp') throw Object.assign(Error('Simulated full disk'), { code:'ENOSPC' });
    return original.call(this, file, ...args);
  });
  return () => blocked.mock.restore();
}
const saved = (s) => JSON.parse(fs.readFileSync(s.file, 'utf8'));

test('strict saves reject the whole patch and do not leak it into the next successful write', (t) => {
  const s = profile(t), prior = { theme:'old' };
  s.set({ budget:2, styleKit:prior, voice:'natural' });
  const retry = fullDisk(t, s);
  const changed = { budget:3, styleKit:{ theme:'new' }, voice:'windows' };
  assert.throws(() => s.set(changed, { strict:true }), { code:'ENOSPC' });
  assert.equal(s.get('styleKit'),prior);
  assert.equal(s.get('budget'),2);
  assert.equal(s.get('voice'),'natural');
  retry();
  s.set({ pace:'saver' });
  assert.deepEqual(saved(s).styleKit,prior);
  assert.equal(saved(s).budget,2);
  s.set(changed, { strict:true });
  assert.equal(s.get('voice'),'windows');
  assert.equal(saved(s).budget,3);
});

test('best-effort saves still keep session changes and can flush them later', (t) => {
  const s = profile(t);
  s.set({ budget:2 });
  const retry = fullDisk(t, s), log = t.mock.method(console, 'error', () => {});
  s.set({ budget:3 });
  assert.equal(log.mock.callCount(),1);
  assert.equal(s.get('budget'),3);
  assert.equal(saved(s).budget,2);
  assert.throws(() => s.set({ budget:4 }, { strict:true }), { code:'ENOSPC' });
  assert.equal(s.get('budget'),3);
  retry();
  s.save();
  assert.equal(saved(s).budget,3);
});

test('failed replacement and removal preserve the previous secret and its recovery copy', (t) => {
  const s = profile(t);
  s.setKey('first');
  const old = saved(s).secret, backup = s.file + '.bak';
  fs.copyFileSync(s.file, backup);
  const retry = fullDisk(t, s);
  assert.throws(() => s.setKey('second'), { code:'ENOSPC' });
  assert.equal(s.secret,old);
  assert.throws(() => s.clearKey(), { code:'ENOSPC' });
  assert.equal(s.secret,old);
  assert.equal(saved(s).secret,old);
  assert.ok(fs.existsSync(backup));
  retry();
  s.set({ budget:2 });
  assert.equal(saved(s).secret,old);
  s.setKey('second');
  assert.notEqual(s.secret,old);
  assert.equal(saved(s).secret,s.secret);
  s.clearKey();
  assert.equal(s.secret,'');
  assert.equal(saved(s).secret,'');
  assert.ok(!fs.existsSync(backup));
});

test('a new key takes the old one out of the copy at once, and a key that could not be saved leaves both files alone', async (t) => {
  const s = profile(t), copy = `${s.file}.bak`, secretIn = (file) => Buffer.from(JSON.parse(fs.readFileSync(file, 'utf8')).secret, 'base64').toString();
  s.set({ onboarded: true, budget: 2 });
  s.setKey('old');
  fs.copyFileSync(s.file, copy); // as the start before made it
  const retry = fullDisk(t, s);
  assert.throws(() => s.setKey('new'), { code: 'ENOSPC' });
  assert.deepEqual([secretIn(s.file), secretIn(copy), saved(s).budget], ['fixture-old', 'fixture-old', 2]);
  retry();
  s.setKey('new');
  assert.equal(fs.existsSync(copy), false, 'gone at once');
  assert.equal(secretIn(s.file), 'fixture-new');
  for (let i = 0; i < 300 && !fs.existsSync(copy); i++) await new Promise((r) => setTimeout(r, 20));
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual([secretIn(copy), JSON.parse(fs.readFileSync(copy, 'utf8')).budget], ['fixture-new', 2], 'and there is a copy again');
});

test('a copy that something else holds does not keep a new key from being saved', (t) => {
  const s = profile(t), copy = `${s.file}.bak`, { rmSync } = fs;
  fs.writeFileSync(copy, '{}');
  t.after(() => { fs.rmSync = rmSync; });
  fs.rmSync = (file, ...a) => { if (file === copy) throw Object.assign(Error('held'), { code: 'EBUSY' }); return rmSync(file, ...a); };
  s.setKey('new');
  assert.ok(saved(s).secret && s.secret === saved(s).secret);
});
