'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { home } = require('./own-home');
const { Skills } = require('../src/main/teach/store');

for (const edit of [false, true]) {
  test('quit during a staged routine save keeps the latest steps' + (edit ? ' including a second edit' : ''), { timeout: 5000 }, async (t) => {
    const file = path.join(fs.mkdtempSync(path.join(home, 'routines-')), 'skills.json');
    const begin = Promise.withResolvers(), resume = Promise.withResolvers(), closed = Promise.withResolvers();
    const open = fs.promises.open.bind(fs.promises);
    t.mock.method(fs.promises, 'open', async (name, ...rest) => {
      const f = await open(name, ...rest);
      if (name !== file + '.new') return f;
      const sync = f.sync.bind(f), close = f.close.bind(f);
      f.sync = async () => { begin.resolve(); await resume.promise; return sync(); };
      f.close = async () => { await close(); closed.resolve(); };
      return f;
    });
    const store = new Skills(file);
    const one = store.add({ name: 'Morning list', lines: ['open Notepad'] });
    await begin.promise;
    const want = edit ? 'open Calculator' : 'open Notepad';
    if (edit) store.update(one.id, { lines: [want] });
    const saved = () => JSON.parse(fs.readFileSync(file, 'utf8')).skills[0].lines[0];
    try {
      store.close();
      assert.equal(saved(), want, 'available immediately on exit');
    } finally {
      resume.resolve();
      await closed.promise;
      await store.writing;
    }
    assert.equal(fs.existsSync(file + '.new'), false, 'the old writer finished before restart');
    assert.equal(saved(), want, 'a delayed writer cannot restore old steps');
    assert.deepEqual(new Skills(file).named('Morning list').lines, [want]);
  });
}
