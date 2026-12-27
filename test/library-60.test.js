'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { fixture } = require('./library-60-fixture');
const { Index } = require('../src/main/library/index');

test('Files opens and reveals concurrent matches through one real worker, including repeated and missing IDs', async (t) => {
  const { a, b, library, page, update, actions, workers } = fixture(t);
  await update();
  const [[first], [second]] = await Promise.all([page.search('orchard'), page.search('lighthouse')]);
  assert.deepEqual([first.name, second.name], [path.basename(a), path.basename(b)]);
  const start = performance.now();
  const [, , , , missing, more] = await Promise.all([
    page.open(first.id), page.reveal(second.id), page.open(second.id), page.reveal(first.id),
    library.path(888888), page.search('harbor'),
  ]);
  t.diagnostic('Six simultaneous worker requests finished in ' + (performance.now() - start).toFixed(1) + ' ms');
  assert.deepEqual(actions.sort(), [['open', a], ['reveal', b], ['open', b], ['reveal', a]].sort());
  assert.equal(missing, null);
  assert.equal(more[0].id, second.id);
  await assert.rejects(page.open(888888), /no longer|moved/);
  assert.equal(workers.length, 1);
  assert.equal(library.waiting.size, 0);
});

function responder(reply) {
  const worker = new EventEmitter();
  worker.terminate = () => { worker.stopped = true; };
  worker.postMessage = (request) => {
    const payload = reply(request);
    if (!payload) return;
    queueMicrotask(() => worker.emit('message', { requestId: request.requestId, ...payload }));
  };
  return worker;
}

test('a failed open can be retried without restarting Bob, and send failures leave no waiting requests', async (t) => {
  const bad = responder(() => ({ error: 'Drive busy' }));
  const { library, workers, update, page } = fixture(t, { spawn: (i) => !i ? bad : undefined });
  await assert.rejects(page.search('orchard'), /Drive busy/);
  assert.ok(bad.stopped);
  assert.equal(library.child, null);
  await update();
  assert.equal((await page.search('orchard'))[0]?.name, 'Orchard.txt');
  assert.equal(workers.length, 2);
  assert.equal(library.status.issue || '', '');
  await assert.rejects(library.ask('search', { question: 'plum', options: { cannotClone() {} } }));
  assert.equal(library.waiting.size, 0);
});

test('a stuck search releases its worker and every outstanding request before retrying', async (t) => {
  const bad = responder(({ act }) => act === 'open' && { value: {} });
  const { library, workers, update, page } = fixture(t, { spawn: (i) => !i ? bad : undefined });
  const hold = setTimeout(() => {}, 1000); // the real process keeps an event loop alive
  t.after(() => clearTimeout(hold));
  await Promise.all([
    assert.rejects(library.ask('search', { question: 'orchard' }, 10), /too long/),
    assert.rejects(page.reveal(1), /stopped/),
  ]);
  assert.equal(library.child, null);
  assert.equal(library.waiting.size, 0);
  assert.match(library.status.issue, /interrupted/);
  await assert.rejects(page.hurry(), /couldn’t speed up/);
  await update();
  assert.equal((await page.search('orchard'))[0]?.name, 'Orchard.txt');
  assert.equal(workers.length, 2);
});

test('a refresh already complete when its reply arrives never waits out the freshness deadline', async (t) => {
  const { library } = fixture(t, { spawn: () => responder(() => ({ value: { state: 'idle' } })) });
  const listeners = library.listenerCount('status'), start = performance.now();
  await library.fresh({ within: 500, old: 0 });
  const ms = performance.now() - start;
  t.diagnostic('Already idle refresh finished in ' + ms.toFixed(1) + ' ms');
  assert.ok(ms < 250);
  assert.equal(library.listenerCount('status'), listeners);
});

test('turning search off invalidates actions and OCR, while an explicit one-file read leaves no index', async (t) => {
  const { a, page, library, workers, update, switchTo, actions } = fixture(t);
  await update();
  const [hit] = await page.search('plum');
  await library.pace(true);
  switchTo(false);
  await library.clear();
  await assert.rejects(page.open(hit.id), /switched off/);
  await assert.rejects(page.reveal(hit.id), /switched off/);
  await assert.rejects(page.search('orchard'), /switched off/);
  await library.pace(true);
  await library.fresh({ old: 0, within: 25 });
  assert.equal(await library.nextScan([]), null);
  assert.equal(await library.seen({ file: a }, []), false);
  assert.equal(library.child, null);
  assert.equal(workers.length, 1);
  assert.deepEqual(actions, []);
  assert.match((await library.words(a)).passages[0].text, /Plum harvest/);
  assert.equal(workers.length, 2);
  assert.deepEqual(fs.readdirSync(library.dir).filter((n) => n.startsWith('index.db')), []);
});

test('clearing also removes orphaned SQLite journals and forgotten document names without starting a worker', async (t) => {
  const { library, workers, page } = fixture(t, { enabled: false, prepare(dir, file) {
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'folders.json'), JSON.stringify({ avoid: [file] }));
    fs.writeFileSync(path.join(dir, 'folders.json.tmp'), JSON.stringify({ avoid: [file] }));
    for (const end of ['-shm', '-wal', '-journal']) fs.writeFileSync(path.join(dir, 'index.db' + end), 'private');
  } });
  await library.clearing;
  await assert.rejects(page.refresh(), /Turn on/);
  await assert.rejects(page.rebuild(), /Turn on/);
  assert.deepEqual(fs.readdirSync(library.dir), ['folders.json']);
  assert.deepEqual(JSON.parse(fs.readFileSync(library.config, 'utf8')).avoid, []);
  assert.equal(workers.length, 0);
});

test('an abandoned settings write with a document name is cleared even if the active configuration is already clean', async (t) => {
  const { library, a, page, workers } = fixture(t, { enabled: false, prepare(dir, file) {
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'folders.json.tmp'), JSON.stringify({ avoid: [file] }));
  } });
  await library.clearing;
  assert.equal(fs.existsSync(library.config + '.tmp'), false);
  assert.equal(fs.existsSync(a), true);
  assert.equal(page.view().status.issue, '');
  assert.equal(workers.length, 0);
});

test('a failed privacy cleanup can be retried without losing the names that still need removal', async (t) => {
  const { library, a, page } = fixture(t, { enabled: false });
  await library.clearing;
  library.save({ ...library.folders, avoid: [a] });
  t.mock.method(library, 'save', () => { throw new Error('Volume busy'); }, { times: 1 });
  await library.clear();
  assert.match(page.view().status.issue, /remove/);
  await page.clear();
  assert.equal(page.view().status.issue, '');
  assert.deepEqual(JSON.parse(fs.readFileSync(library.config, 'utf8')).avoid, []);
});

test('turning search back on while clearing waits for the old worker and starts just one replacement', async (t) => {
  const { library, workers, update, switchTo, page } = fixture(t);
  await update();
  switchTo(false);
  const same = library.clear();
  assert.equal(same, library.clear());
  switchTo(true);
  await same;
  await library.fresh({ old: 0 });
  assert.equal((await page.search('lighthouse'))[0]?.name, 'Lighthouse.txt');
  assert.equal(workers.length, 2);
  assert.equal(library.waiting.size, 0);
});

test('unchecking a folder immediately hides previous matches and prevents opening one while indexing catches up', async (t) => {
  const { page, root, actions, update, library } = fixture(t);
  await update();
  const [hit] = await page.search('plum');
  library.update = async () => {}; // old rows are still in SQLite
  await page.include({ dir: root, on: false });
  await page.drop(root); // only user-added folders may be removed
  assert.equal(page.view().folders[0].on, false);
  assert.deepEqual(await page.search('plum'), []);
  await assert.rejects(page.open(hit.id));
  await assert.rejects(page.reveal(hit.id));
  assert.deepEqual(actions, []);
});

test('a moved file or malformed selection never reaches the shell, even with a cached search result', async (t) => {
  const { page, update, a, actions } = fixture(t);
  await update();
  const [hit] = await page.search('plum');
  for (const id of [[hit.id], true, -1, 2.5, Infinity, 'C:\\another.txt']) await assert.rejects(page.open(id));
  fs.renameSync(a, a + '.moved');
  await assert.rejects(page.open(hit.id), /moved|no longer/);
  await assert.rejects(page.reveal(hit.id), /moved|no longer/);
  assert.deepEqual(actions, []);
});

test('typed filenames beat partial content, same-name copies stay distinguishable, and an absent name is not a file type search', async (t) => {
  const { page, save, update, root } = fixture(t);
  save('Client A/Shared/Reports/TravelBudget2026.txt', 'Opening balance and expenses.');
  save('Client B/Shared/Reports/TravelBudget2026.txt', 'Opening balance and expenses.');
  save('Misc/Appendix.txt', '2026');
  await update();
  const hits = await page.search('TravelBudget2026.txt');
  assert.deepEqual(hits.map((h) => h.name), ['TravelBudget2026.txt', 'TravelBudget2026.txt']);
  assert.equal(new Set(hits.map((h) => h.folder)).size, 2);
  assert.deepEqual(hits.map((h) => h.folder).sort(), ['Client A › Shared › Reports', 'Client B › Shared › Reports']);
  assert.equal(new Set(hits.map((h) => h.id)).size, 2);
  assert.ok(hits.every((h) => !h.path && !h.folder.includes(root)));
  assert.equal((await page.search('travelbudg'))[0]?.name, 'TravelBudget2026.txt');
  assert.deepEqual(await page.search('nonexistentquartz.txt'), []);
  assert.ok((await page.search('txt')).length >= 5);
});

test('a long unbroken code before a match never pushes the highlighted word outside the preview', async (t) => {
  const { save, page, update } = fixture(t);
  save('Saved.txt', 'X'.repeat(420) + ' apricots ripen in July. ' + 'Y'.repeat(190));
  await update();
  const [hit] = await page.search('apricots');
  assert.equal(hit?.parts.find((p) => p.hit)?.text, 'apricots');
  assert.ok(hit.parts.map((p) => p.text).join('').length <= 332);
});

test('a temporary database error preserves the index while invalid SQLite data is rebuilt', (t) => {
  const { library, root, a } = fixture(t);
  const first = new Index(library.file);
  first.put({ file: a, root, mtime: 2, size: 20 }, { passages: [{ text: 'orchard' }] });
  first.close();
  t.mock.method(Index.prototype, 'open', () => { throw Object.assign(new Error('Drive busy'), { errcode: 5 }); }, { times: 1 });
  assert.throws(() => new Index(library.file), /Drive busy/);
  const second = new Index(library.file);
  assert.equal(second.search('orchard')[0].path, a);
  second.close();
  fs.writeFileSync(library.file, 'This is not a valid SQLite database.');
  const recovered = new Index(library.file);
  assert.equal(recovered.numbers().files, 0);
  recovered.close();
});

test('a recent document of a specific kind is found even behind hundreds of newer unrelated files', (t) => {
  const { root } = fixture(t);
  const index = new Index(':memory:');
  t.after(() => index.close());
  const put = (name, mtime, state) => index.put({ file: path.join(root, name), root, mtime, size: 18 }, { state });
  put('Only.pdf', 1, 'cloud');
  for (let i = 0; i < 405; i++) put('Note-' + i + '.txt', i + 2, 'empty');
  const first = index.search('latest pdf', { typing: true })[0];
  assert.equal(first?.name, 'Only.pdf');
  assert.equal(first?.away, true);
});

test('the privacy filter also skips ordinary filenames inside folders for recovery keys or passwords', async (t) => {
  const { save, page, update } = fixture(t);
  save('Passwords/Work.txt', 'unsearchablealpha');
  save('Recovery codes/Notes.txt', 'unsearchablebeta');
  await update();
  assert.deepEqual(await page.search('unsearchable'), []);
  assert.equal(page.view().status.files, 2);
});
