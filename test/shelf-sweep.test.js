'use strict';
// The large files of an old version go only where nobody can miss them. A project in FL Studio or Live that has lost its sounds is
// far worse than a full disk, so each reason to keep them has a test.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Shelf } = require('../src/main/craft/shelf');

const DAY = 864e5;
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

test('what nobody has used goes after two newer versions and a day, and it is said how to have it again', async (t) => {
  const s = await song(t);
  await s.next(); assert.ok(s.there(), 'one newer version is not enough'); assert.equal(s.shelf.goneOf(s.one.id), '');
  await s.next(); assert.ok(!fs.existsSync(s.kick) && !fs.existsSync(path.dirname(s.kick)) && !fs.existsSync(path.join(s.one.folder, 'Night.wav')));
  assert.ok(fs.readFileSync(path.join(s.one.folder, 'Night.flac'), 'utf8') === 'Night.flac of 1' && fs.existsSync(path.join(s.one.folder, 'Earlier versions', 'Night v1.mid')), 'the small ones stay');
  assert.ok(fs.existsSync(path.join(s.one.folder, 'Stems v2', 'Kick.flac')) && fs.existsSync(path.join(s.one.folder, 'Stems v3', 'Kick.flac')));
  assert.equal(s.shelf.goneOf(s.one.id), 'The separate tracks of version 1 can be made again: say “bring back version 1”.');
  assert.equal(s.shelf.versionOf(s.one.id, 1).source, '1');
});
test('nothing goes within a day', async (t) => { const s = await song(t); await s.next(6e4); await s.next(DAY - 12e4); assert.ok(s.there()); });
for (const [why, what] of Object.entries({ 'its file was opened': (s) => s.kick, 'its folder was shown': (s) => s.one.folder, 'the folder above was opened': (s) => path.dirname(s.one.folder), 'it was put into a program or handed on': (s) => s.one.id })) {
  test(`it stays for good when ${why}`, async (t) => { const s = await song(t); s.shelf.use(what(s)); for (let i = 0; i < 4; i++) await s.next(); assert.ok(s.there()); });
}
test('it stays when it was opened only after a newer version was there', async (t) => { const s = await song(t); await s.next(); s.shelf.use(s.kick); await s.next(); await s.next(); assert.ok(s.there()); });
test('something else that was opened does not count', async (t) => { const s = await song(t); s.shelf.use(`${s.one.folder} 2`); await s.next(); await s.next(); assert.ok(!s.there()); });
test('it stays when one file of it was changed', async (t) => { const s = await song(t); fs.appendFileSync(path.join(s.one.folder, 'Night.flac'), 'x'); await s.next(); await s.next(); assert.ok(s.there()); });
test('it stays when a program has laid something beside the stems', async (t) => { const s = await song(t); fs.writeFileSync(`${s.kick}.asd`, 'x'); await s.next(); await s.next(); assert.ok(s.there()); });
test('it stays, without a word, while another program holds a file of it', async (t) => {
  const s = await song(t), { openSync } = fs, said = t.mock.method(console, 'error', () => {});
  await s.next(); fs.openSync = (f, ...more) => { if (f === s.kick) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return openSync(f, ...more); };
  try { await s.next(); } finally { fs.openSync = openSync; }
  assert.ok(s.there()); assert.equal(said.mock.callCount(), 0); assert.equal(s.shelf.goneOf(s.one.id), '');
});
test('it stays when it can not be made again', async (t) => { const s = await song(t, false); for (let i = 0; i < 3; i++) await s.next(); assert.ok(s.there()); });
