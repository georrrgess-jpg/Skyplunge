'use strict';
// A folder as 3.7.0 left it (corpus/files-3.7.0.json was written by that version itself, but for the connections and the
// playlist): whoever updates finds everything where it was, and nothing of it is lost when it is saved again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const files = require('./corpus/files-3.7.0.json');

test('everything that 3.7.0 kept is there in this version, and stays when it is saved', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-old-')), at = (n) => path.join(dir, n), now = () => Date.parse('2026-12-25T10:15:00Z');
  const text = (v) => (Array.isArray(v) ? `${v.map((x) => JSON.stringify(x)).join('\n')}\n` : JSON.stringify(v));
  fs.mkdirSync(at('undo'));
  for (const [name, v] of Object.entries(files)) fs.writeFileSync(at(name), text(v));
  const load = Module._load;
  Module._load = (name, ...rest) => (name === 'electron' ? { app: { getPath: () => dir }, safeStorage: {} } : load.call(Module, name, ...rest));
  t.after(() => (Module._load = load));
  const main = (n) => require(`../src/main/${n}`), was = (n) => files[`${n}.json`];

  const settings = new (main('settings').Settings)();
  // Which version wrote the file is the one thing that goes up by itself.
  const chosen = Object.entries(was('settings')).filter(([k]) => k !== 'format');
  for (const [k, v] of chosen) if (k !== 'secret') assert.deepEqual(settings.get(k), v, k);
  settings.set({ rewindDays: 10 });
  const kept = JSON.parse(fs.readFileSync(at('settings.json'), 'utf8'));
  for (const [k, v] of chosen) assert.deepEqual(kept[k], v, `${k}, saved again`);
  assert.equal(kept.format, 3);

  const holds = (got, wanted, what) => {
    assert.equal(got.length, wanted.length, what);
    wanted.forEach((w, i) => assert.deepEqual({ ...got[i], ...w }, got[i], what));
  };
  const read = (n, key) => JSON.parse(fs.readFileSync(at(`${n}.json`), 'utf8'))[key];
  const { Memory } = main('memory/store'), memory = new Memory({ file: at('memory.json'), now });
  holds(memory.items, was('memory').items, 'what he remembers');
  holds(new (main('learned/mistakes').Mistakes)(at('corrections.json'), now).list, was('corrections').list, 'what they put right');
  const lessons = new (main('lessons').Lessons)();
  lessons.load(at('lessons.json'));
  holds(lessons.list, was('lessons').list, 'lessons');
  holds(new (main('teach/store').Skills)(at('skills.json')).items, was('skills').skills, 'skills');
  const tasks = new (main('tasks/list').TaskList)(at('tasks.json'), { now });
  holds([...tasks.items].sort((a, b) => a.made - b.made), [...was('tasks').items].sort((a, b) => a.made - b.made), 'tasks');
  const widgets = new (main('widgets/store').Store)(at('widgets.json'), { now });
  holds(widgets.items.map(({ data, ...w }) => w), was('widgets').items.map(({ data, ...w }) => w), 'widgets');
  holds(widgets.items.map((w) => w.data), was('widgets').items.map((w) => w.data), 'what is on them');
  widgets.save();
  assert.equal(read('widgets', 'items').length, was('widgets').items.length);
  clearTimeout(tasks.timer);

  const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() };
  const vault = new (main('connect/vault').Vault)({ file: at('connections.json'), safe });
  holds(vault.all, was('connections').accounts, 'connections');
  assert.equal(vault.secret('a1b2'), 'a password');
  holds(new (main('music/links').Playlists)(at('playlists.json')).items, was('playlists').items, 'playlists');
  const journal = new (main('undo/journal').Journal)(at('undo'), { now }), job = Object.entries(files).find(([k]) => k.startsWith('undo/'))[1][0].job;
  journal.load();
  assert.equal(journal.get(job.id)?.text, 'move the bills');
  assert.equal(journal.get(job.id).steps.length, 1);
});
