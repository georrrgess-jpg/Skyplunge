'use strict';
// The large files of old versions go only when the user asks, and even then only where nobody can miss them. A project in FL Studio or Live that has lost its sounds is
// far worse than a full disk, so each reason to keep them has a test.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Shelf } = require('../src/main/craft/shelf');

const DAY = 864e5;
const ask = (s) => s.shelf.sweep(s.one.id, s.shelf.spare(s.one.id).spare.map((v) => v.version));
/** A shelf with a clock of its own; `next` hands over one more version of a song. */
async function song(t, again = true) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-sweep-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const s = { now: Date.now() }, shelf = new Shelf({ dir: path.join(d, 'own'), home: () => path.join(d, 'Bob'), now: () => s.now });
  let n = 0, entry = null;
  s.next = async (after = 2 * DAY) => {
    n++; s.now += after;
    const at = path.join(d, `w${n}`), stems = n > 1 ? `Stems v${n}` : 'Stems', file = (name, folder = '') => { const f = path.join(at, folder, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, `${name} of ${n}`); return f; }, mark = again ? { again: true } : { stay: true };
    entry = (await shelf.put({ tool: 'music', title: 'Night', request: 'a beat', source: String(n), files: [{ path: file('Night.wav'), ...mark }, { path: file('Night.flac'), stay: true }, { path: file('Night.mid') }, { path: file('Kick.flac', stems), folder: stems, ...mark }] }, { project: entry && shelf.get(entry.id) }));
    return entry;
  };
  s.one = await s.next(); s.kick = path.join(s.one.folder, 'Stems', 'Kick.flac'); s.shelf = shelf;
  s.there = () => fs.existsSync(s.kick) && fs.existsSync(path.join(s.one.folder, 'Night.wav'));
  return s;
}

test('nothing ever goes by itself', async (t) => { const s = await song(t); for (let i = 0; i < 5; i++) await s.next(30 * DAY); assert.ok(s.there() && fs.existsSync(path.join(s.one.folder, 'Stems v5', 'Kick.flac'))); });
test('when it is asked for, the large files of the earlier versions go, and those of the newest and all small ones stay', async (t) => {
  const s = await song(t); await s.next(); await s.next();
  const { spare, kept } = s.shelf.spare(s.one.id);
  assert.deepEqual([spare.map((v) => v.version), kept, spare[0].size], [[1, 2], [], 'Night.wav of 1Kick.flac of 1'.length]);
  assert.deepEqual(ask(s), [1, 2]);
  assert.ok(!fs.existsSync(path.dirname(s.kick)) && !fs.existsSync(path.join(s.one.folder, 'Night.wav')) && !fs.existsSync(path.join(s.one.folder, 'Stems v2')));
  assert.ok(fs.existsSync(path.join(s.one.folder, 'Night.flac')) && fs.existsSync(path.join(s.one.folder, 'Earlier versions', 'Night v1.mid')) && fs.existsSync(path.join(s.one.folder, 'Stems v3', 'Kick.flac')));
  assert.equal(s.shelf.versionOf(s.one.id, 1).source, '1', 'it can be made again');
  assert.deepEqual(s.shelf.spare(s.one.id), { spare: [], kept: [] });
});
for (const [why, what] of Object.entries({ 'its file was opened': (s) => s.kick, 'its folder was shown': (s) => s.one.folder, 'the folder above was opened': (s) => path.dirname(s.one.folder), 'it was put into a program or handed on': (s) => s.one.id })) {
  test(`it stays for good when ${why}`, async (t) => { const s = await song(t); s.shelf.use(what(s)); for (let i = 0; i < 4; i++) await s.next(); ask(s); assert.ok(s.there()); assert.ok(s.shelf.spare(s.one.id).kept.includes(1)); });
}
test('it stays when it was opened only after a newer version was there', async (t) => { const s = await song(t); await s.next(); s.shelf.use(s.kick); await s.next(); await s.next(); ask(s); assert.ok(s.there()); assert.ok(s.shelf.spare(s.one.id).kept.includes(1)); });
test('something else that was opened does not count', async (t) => { const s = await song(t); s.shelf.use(`${s.one.folder} 2`); await s.next(); await s.next(); ask(s); assert.ok(!s.there()); });
test('it stays when one file of it was changed', async (t) => { const s = await song(t); fs.appendFileSync(path.join(s.one.folder, 'Night.flac'), 'x'); await s.next(); await s.next(); ask(s); assert.ok(s.there()); assert.ok(s.shelf.spare(s.one.id).kept.includes(1)); });
test('it stays when a program has laid something beside the stems', async (t) => { const s = await song(t); fs.writeFileSync(`${s.kick}.asd`, 'x'); await s.next(); await s.next(); ask(s); assert.ok(s.there()); assert.ok(s.shelf.spare(s.one.id).kept.includes(1)); });
test('it stays, without a word, while another program holds a file of it', async (t) => {
  const s = await song(t), { openSync } = fs, said = t.mock.method(console, 'error', () => {});
  await s.next(); fs.openSync = (f, ...more) => { if (f === s.kick) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return openSync(f, ...more); };
  await s.next(); try { assert.deepEqual(ask(s), [2]); } finally { fs.openSync = openSync; }
  assert.ok(s.there()); assert.equal(said.mock.callCount(), 0);
});
test('it stays when it can not be made again', async (t) => { const s = await song(t, false); for (let i = 0; i < 3; i++) await s.next(); ask(s); assert.ok(s.there()); });

test('they keep no history: what a program may be using is still known after a restart, and nothing that was said is', async (t) => {
  const s = await song(t);
  s.shelf.withdraw();
  await s.next();
  s.shelf.use(s.one.id);
  const { dir, home } = s.shelf, again = new Shelf({ dir, home });
  assert.deepEqual([again.spare(s.one.id).spare.length, again.spare(s.one.id).kept], [0, [1]]);
  assert.ok(again.get(s.one.id).used && again.get(s.one.id).passing);
  const written = fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => f.endsWith('.json')).map((f) => fs.readFileSync(f, 'utf8')).join();
  assert.doesNotMatch(written, /a beat/);
});
