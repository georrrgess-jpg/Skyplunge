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
