'use strict';
// Nothing of his may fail without a word: files that cannot be read, pages and workers that die, a microphone that
// falls silent, and what he says when somebody asks what is wrong with him.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { read, write, writeSync, forget, news } = require('../src/main/safe-file');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok, ms = 9000) => {
  for (const end = Date.now() + ms; !ok(); await sleep(10)) if (Date.now() > end) throw new Error('it never came');
};
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-dep-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('a file cut off by a power cut is put aside, the copy takes its place, and he knows of it', async (t) => {
  const { Store } = require('../src/main/spaces/store');
  const file = path.join(folder(t), 'setups.json'), was = news.hurt.length;
  new Store(file).put('Work', { items: [] });
  new Store(file);
  await until(() => fs.existsSync(`${file}.bak`));
  await sleep(50);
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').slice(0, 40));
  const s = new Store(file);
  assert.deepEqual(s.items.map((x) => x.name), ['Work'], 'from the copy');
  assert.deepEqual(news.hurt.slice(was), [{ file, from: 'copy' }]);
  assert.ok(fs.existsSync(`${file}.broken`));
});

test('no list of his is emptied without a word when its file cannot be read', async (t) => {
  const dir = folder(t), was = news.hurt.length, CUT = '{"items":[{"a":1},';
  const KINDS = {
    'setups.json': (f) => new (require('../src/main/spaces/store').Store)(f),
    'rules.json': (f) => new (require('../src/main/rules/store').Store)(f),
    'connections.json': (f) => new (require('../src/main/connect/vault').Vault)({ file: f, safe: {} }),
    'playlists.json': (f) => new (require('../src/main/music/links').Playlists)(f),
    'skills.json': (f) => new (require('../src/main/teach/store').Skills)(f),
    'study.json': (f) => new (require('../src/main/study/store').Decks)(f),
    'study-guides.json': (f) => new (require('../src/main/study-guides/store').Guides)(f),
    'widgets.json': (f) => new (require('../src/main/widgets/store').Store)(f),
    'corrections.json': (f) => new (require('../src/main/learned/mistakes').Mistakes)(f),
    'tasks.json': (f) => new (require('../src/main/tasks/list').TaskList)(f),
    'memory.json': (f) => new (require('../src/main/memory/store').Memory)({ file: f }),
    'routines.json': (f) => new (require('../src/main/routines').Routines)(f),
    'lessons.json': (f) => new (require('../src/main/lessons').Lessons)(f),
  };
  for (const [name, open] of Object.entries(KINDS)) {
    const f = path.join(dir, name);
    open(f);
    assert.ok(!news.hurt.some((h) => h.file === f), `${name}: there is none yet, and that is no trouble`);
    fs.writeFileSync(f, CUT);
    open(f);
    assert.equal(news.hurt.filter((h) => h.file === f).length, 1, name);
    await until(() => [`${f}.broken`, `${f}.damaged`].some((x) => {
      try {
        return fs.readFileSync(x, 'utf8') === CUT;
      } catch {
        return false; // not there yet, or Windows is just writing it
      }
    }));
  }
  assert.equal(news.hurt.length - was, Object.keys(KINDS).length);
});

test('two writes to one file at once do not mix, the last one counts, and what was deleted leaves no copy', async (t) => {
  const file = path.join(folder(t), 'x.json'), long = JSON.stringify({ a: 'x'.repeat(400000) });
  await Promise.all([write(file, long), write(file, '{"b":1}'), write(file, '{"b":2}')]);
  assert.deepEqual(read(file, { copy: true }), { b: 2 });
  forget(file); // before the copy is made
  await sleep(2300);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['x.json']);
});

test('a full disk is told, not only to the log', async (t) => {
  const file = path.join(folder(t), 'x.json'), told = [], fsync = fs.fsyncSync;
  const hear = (e) => told.push(e.code);
  news.on('unsaved', hear);
  t.after(() => (news.off('unsaved', hear), (fs.fsyncSync = fsync)));
  fs.fsyncSync = () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); };
  assert.throws(() => writeSync(file, '{}'), /disk is full/);
  assert.deepEqual(told, ['ENOSPC']);
});

/** Lets one step on the disk fail, as Windows does while something else has the file. */
function failing(t, on, name, times, code = 'EBUSY') {
  const real = on[name], left = { times };
  on[name] = (...a) => (left.times-- > 0 ? (left.hit = (left.hit || 0) + 1, name in fs.promises && on === fs.promises ? Promise.reject(Object.assign(new Error(code), { code })) : (() => { throw Object.assign(new Error(code), { code }); })()) : real.apply(on, a));
  t.after(() => { on[name] = real; });
  return left;
}
const beside = (file) => fs.readdirSync(path.dirname(file)).filter((f) => f !== path.basename(file));

test('a file that a virus scanner holds for a moment is replaced all the same, and nothing is left beside it', async (t) => {
  for (const code of ['EBUSY', 'EPERM', 'EACCES']) {
    const file = path.join(folder(t), 'a.json');
    writeSync(file, '1');
    const held = failing(t, fs, 'renameSync', 2, code), naps = t.mock.method(Atomics, 'wait');
    writeSync(file, '2');
    const waited = naps.mock.calls.reduce((ms, c) => ms + c.arguments[3], 0);
    naps.mock.restore();
    assert.equal(held.hit, 2, code);
    assert.ok(waited > 0 && waited <= 200, `${waited} ms`); // his own waiting, whatever the disk takes
    assert.deepEqual([fs.readFileSync(file, 'utf8'), beside(file)], ['2', []]);
    const later = failing(t, fs.promises, 'rename', 2, code);
    await write(file, '3');
    assert.equal(later.hit, 2, code);
    assert.deepEqual([fs.readFileSync(file, 'utf8'), beside(file)], ['3', []]);
    failing(t, fs, 'renameSync', 2, code);
    await write(file, '4', { signal: new AbortController().signal });
    assert.deepEqual([fs.readFileSync(file, 'utf8'), beside(file)], ['4', []]);
  }
});

test('a file that can never be replaced does not make him stand still at every save, and no secret stays beside it', async (t) => {
  const file = path.join(folder(t), 'settings.json'), told = [], hear = (x) => told.push(x.code);
  news.on('unsaved', hear);
  t.after(() => news.off('unsaved', hear));
  failing(t, fs, 'renameSync', Infinity, 'EPERM');
  const from = Date.now();
  for (let i = 0; i < 10; i++) writeSync(file, `secret ${i}`);
  assert.ok(Date.now() - from < 700, `${Date.now() - from} ms for ten`);
  assert.deepEqual([fs.readFileSync(file, 'utf8'), beside(file), told], ['secret 9', [], []]);
  const { writeFileSync } = fs;
  t.after(() => { fs.writeFileSync = writeFileSync; });
  fs.writeFileSync = (f, ...a) => { if (f === file) throw Object.assign(new Error('held'), { code: 'EBUSY' }); return writeFileSync(f, ...a); };
  assert.throws(() => writeSync(file, 'secret new'), /held/);
  assert.deepEqual([fs.readFileSync(file, 'utf8'), beside(file), told], ['secret 9', [], ['EBUSY']], 'the old one is whole, and he is told');
  await assert.rejects(write(file, 'secret new', { signal: new AbortController().signal }), { code: 'EPERM' });
  assert.deepEqual([beside(file), told], [[], ['EBUSY', 'EPERM']]);
});

test('what is forgotten is gone from a save that was cut off as well, even if one of them is held', (t) => {
  const file = path.join(folder(t), 'settings.json');
  for (const end of ['.bak', '.broken', '.tmp', '.new']) fs.writeFileSync(file + end, 'secret');
  forget(file);
  assert.deepEqual(beside(file), []);
  for (const end of ['.bak', '.tmp']) fs.writeFileSync(file + end, 'secret');
  const { rmSync } = fs;
  t.after(() => { fs.rmSync = rmSync; });
  fs.rmSync = (f, o) => { if (f.endsWith('.bak')) throw Object.assign(new Error('held'), { code: 'EBUSY' }); return rmSync(f, o); };
  assert.throws(() => forget(file), /held/);
  assert.deepEqual(beside(file), ['settings.json.bak']);
});

test('a new password or token replaces the old one in the copy too', async (t) => {
  const { Vault } = require('../src/main/connect/vault'), file = path.join(folder(t), 'connections.json');
  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => String(b) };
  const v = new Vault({ file, safe }), a = v.add({ kind: 'mail', name: 'Post' }, { token: 'old' });
  const again = new Vault({ file, safe }); // the copy is made at the next start
  await until(() => fs.existsSync(`${file}.bak`));
  again.update(a.id, {}, { token: 'new' });
  await until(() => fs.readFileSync(`${file}.bak`, 'utf8') === fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, '{');
  assert.deepEqual(new Vault({ file, safe }).secret(a.id), { token: 'new' });
});
