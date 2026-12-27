'use strict';
// Agent commands, voice follow-ups and the Files page share the very same isolated index.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fixture } = require('./library-60-fixture');
const { ops: { docs } } = require('../src/main/packs/library');

function documents(t) {
  const f = fixture(t);
  const web = f.save('Saved/Instructions.html', '<html><body>Skylark assembly instructions.</body></html>');
  const run = async (text, batch = { notes: [] }, signal = new AbortController().signal) => {
    await docs.run(f.agent, docs.parse(text), { batch, signal });
    return batch;
  };
  return { ...f, web, run };
}

test('numbered document actions retain no passages on the agent, open plain files and only reveal saved web pages', async (t) => {
  const { agent, run, update, a, web, actions } = documents(t);
  await update();
  const found = await run('orchard');
  assert.match(found.notes[0], /Plum harvest/);
  assert.doesNotMatch(JSON.stringify(agent.docsFound || []), /Plum harvest|September/);
  const opened = await run('open 1');
  assert.ok(opened.touched && opened.opened);
  await run('skylark');
  assert.match((await run('open 1')).notes[0], /shown in its folder/);
  assert.deepEqual(actions, [['open', a], ['reveal', web]]);
  agent.emit('finished');
  await assert.rejects(run('open 1'), /look|search/i);
  assert.equal(actions.length, 2);
});

for (const question of ['orchard', 'skylark']) {
  test('revocation immediately blocks numbered and already selected voice actions for ' + question, async (t) => {
    const { run, skill, agent, page, root, library, update, actions } = documents(t);
    await update();
    await run(question);
    const open = skill.match('open it'), reveal = skill.match('where is it');
    assert.ok(open && reveal);
    library.update = async () => true; // the old row and file both still exist
    const disabling = page.include({ dir: root, on: false });
    await assert.rejects(run('open 1'), /look|search|access|available/i);
    await disabling;
    assert.ok(!agent.docsFound?.length);
    assert.equal(await open.run(), null);
    assert.equal(await reveal.run(), null);
    assert.equal(skill.match('open it'), null);
    await page.include({ dir: root, on: true });
    await assert.rejects(run('open 1'));
    assert.deepEqual(actions, []);
  });

  test('a missing ' + question + ' match cannot reach the shell or be reused after a different file takes its place', async (t) => {
    const { run, skill, update, a, web, actions } = documents(t);
    await update();
    await run(question);
    const file = question === 'orchard' ? a : web;
    fs.renameSync(file, file + '.moved');
    await assert.rejects(run('open 1'), /moved|available|again/i);
    fs.writeFileSync(file, 'different document');
    await assert.rejects(run('open 1'));
    assert.equal(skill.match('open it'), null);
    assert.deepEqual(actions, []);
  });
}

test('removing an added folder forgets the numbered selection before the worker can delete the row', async (t) => {
  const { root, run, skill, library, page, update, actions } = documents(t);
  const extra = path.join(path.dirname(root), 'Extra');
  fs.mkdirSync(extra);
  fs.writeFileSync(path.join(extra, 'Loan.txt'), 'Outstanding payments.');
  await library.add(extra);
  await update();
  await run('loan');
  library.update = async () => true;
  await page.drop(extra);
  await assert.rejects(run('open 1'));
  assert.equal(skill.match('open it'), null);
  assert.deepEqual(actions, []);
});

test('switching off and back on forgets numbered matches and cancels any pending disclosures', async (t) => {
  const { run, skill, agent, library, update, switchTo, actions } = documents(t);
  await update();
  await run('orchard');
  const old = await library.search('skylark');
  const reply = Promise.withResolvers(), batch = { notes: [] };
  t.mock.method(library, 'search', () => reply.promise, { times: 1 });
  const pending = run('skylark', batch);
  switchTo(false);
  await assert.rejects(run('open 1'), /off/i);
  assert.ok(!agent.docsFound?.length);
  await library.clear();
  switchTo(true);
  await update();
  reply.resolve(old);
  await assert.rejects(pending);
  assert.deepEqual(batch.notes, []);
  assert.equal(skill.match('open it'), null);
  await assert.rejects(run('open 1'));
  assert.deepEqual(actions, []);
});

test('a pending command or voice search cannot disclose or remember results after a folder is unchecked', async (t) => {
  const { run, skill, library, update, root, page, actions } = documents(t);
  await update();
  const old = await library.search('orchard');
  const reply = Promise.withResolvers(), batch = { notes: [] };
  t.mock.method(library, 'search', () => reply.promise);
  const spoken = skill.match('what does my lease say about the orchard?').run();
  const pending = run('orchard', batch);
  library.update = async () => true;
  await page.include({ dir: root, on: false });
  await page.include({ dir: root, on: true });
  reply.resolve(old);
  await assert.rejects(pending);
  assert.equal(await spoken, null);
  assert.deepEqual(batch.notes, []);
  assert.equal(skill.match('open it'), null);
  await assert.rejects(run('open 1'));
  assert.deepEqual(actions, []);
});

test('a newer command stays selected even when the previous query responds last', async (t) => {
  const { run, update, library, b, actions } = documents(t);
  await update();
  const old = await library.search('orchard');
  const reply = Promise.withResolvers(), first = { notes: [] };
  t.mock.method(library, 'search', () => reply.promise, { times: 1 });
  const pending = run('orchard', first);
  const second = await run('lighthouse');
  assert.match(second.notes[0], /harbor/);
  reply.resolve(old);
  await assert.rejects(pending);
  assert.deepEqual(first.notes, []);
  await run('open 1');
  assert.deepEqual(actions, [['open', b]]);
});

test('revocation during a path lookup cancels both the command and a concurrent voice reveal', async (t) => {
  const { run, update, library, skill, root, page, a, actions } = documents(t);
  await update();
  await run('orchard');
  const reply = Promise.withResolvers();
  t.mock.method(library, 'path', () => reply.promise);
  const pending = run('open 1'), spoken = skill.match('show it in its folder').run();
  library.update = async () => true;
  await page.include({ dir: root, on: false });
  reply.resolve(a);
  await assert.rejects(pending);
  assert.equal(await spoken, null);
  assert.deepEqual(actions, []);
});

test('reusing a stale index ID for a different file never redirects a numbered open', async (t) => {
  const { run, update, library, b, actions } = documents(t);
  await update();
  await run('orchard');
  t.mock.method(library, 'path', async () => b);
  await assert.rejects(run('open 1'));
  assert.deepEqual(actions, []);
});

test('only sources actually quoted in the reply are numbered, even if the index found more', async (t) => {
  const { run, update, library, actions, a } = documents(t);
  await update();
  const [[first], [other]] = await Promise.all([library.search('orchard'), library.search('lighthouse')]);
  t.mock.method(library, 'search', async () => [{ ...first, text: 'A very long note. '.repeat(300) }, other]);
  const { notes } = await run('orchard');
  assert.match(notes[0], /Orchard/);
  assert.doesNotMatch(notes[0], /Lighthouse/);
  await assert.rejects(run('open 2'));
  await run('open 1');
  assert.deepEqual(actions, [['open', a]]);
});

test('a changed file with the same path cannot be opened or quoted from an old match', async (t) => {
  const { run, update, a, actions, library, skill } = documents(t);
  await update();
  await run('orchard');
  fs.writeFileSync(a, 'An unrelated letter now occupies this name.');
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(a, later, later);
  assert.match((await skill.match('where is it').run()).answer, /may have moved/);
  await assert.rejects(run('open 1'), /moved/);
  assert.match((await library.search('orchard'))[0].text, /Plum harvest/, 'ordinary local search keeps the offline index');
  assert.doesNotMatch((await run('orchard')).notes[0], /Plum harvest|September/);
  assert.deepEqual(actions, []);
});

test('aborted document searches and replies after a job ends cannot supply the next job with a source', async (t) => {
  const { run, update, agent, library, skill, actions } = documents(t);
  await update();
  const old = await library.search('orchard');
  for (const stop of ['abort', 'finish']) {
    const reply = Promise.withResolvers(), controller = new AbortController(), batch = { notes: [] };
    t.mock.method(library, 'search', () => reply.promise, { times: 1 });
    const pending = run('orchard', batch, controller.signal);
    if (stop === 'abort') controller.abort();
    else agent.emit('finished');
    reply.resolve(old);
    await assert.rejects(pending);
    assert.deepEqual(batch.notes, []);
    assert.equal(skill.match('open it'), null);
    await assert.rejects(run('open 1'));
  }
  assert.deepEqual(actions, []);
});

test('a voice question alone cannot share a late passage when the folder was removed and re-enabled', async (t) => {
  const { update, library, skill, root, page, actions } = documents(t);
  await update();
  const old = await library.search('orchard'), reply = Promise.withResolvers();
  t.mock.method(library, 'search', () => reply.promise, { times: 1 });
  const pending = skill.match('what does my lease say about the orchard?').run();
  library.update = async () => true;
  await page.include({ dir: root, on: false });
  await page.include({ dir: root, on: true });
  reply.resolve(old);
  assert.equal(await pending, null);
  assert.equal(skill.match('open it'), null);
  assert.deepEqual(actions, []);
});

test('a later request cancels an earlier voice action that is still resolving its file', async (t) => {
  const { run, update, a, library, talk, skill, actions } = documents(t);
  await update();
  await run('orchard');
  const reply = Promise.withResolvers();
  t.mock.method(library, 'path', () => reply.promise, { times: 1 });
  const pending = skill.match('open it').run();
  talk.request = 1;
  reply.resolve(a);
  assert.equal(await pending, null);
  assert.deepEqual(actions, []);
});
