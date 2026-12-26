'use strict';
// Every operation takes place in a disposable home with a simulated Recycle Bin.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { home } = require('./undo-rig');

test('a parent and descendant can never be independently approved, even with a wildcard and reversed order', async (t) => {
  const h = home(t, { 'Documents/Trip/Day/notes.txt': 'stay' });
  for (const files of ['Documents/Trip | Documents/Trip/Day/notes.txt', 'Documents/Trip/Day/*.txt | Documents/Trip', 'Documents/Trip/Day | Documents/Trip']) {
    for (const [act, to] of [['bin', ''], ['move', ' => Desktop'], ['copy', ' => Desktop'], ['rename', ' => Day {n}'], ['zip', ' => Desktop/trip.zip']]) {
      await assert.rejects(h.plan(act + ' ' + files + to), { refused: true, message: /whole folder or just the items/ });
    }
  }
  assert.equal(h.read('Documents/Trip/Day/notes.txt'), 'stay');
  assert.deepEqual(h.ls('Desktop'), []);
  assert.equal(h.job.steps.length, 0);
});

test('a directory alias cannot hide a parent and descendant conflict', async (t) => {
  const h = home(t, { 'Documents/Trip/Day/notes.txt': 'stay' });
  fs.symlinkSync(h.at('Documents/Trip/Day'), h.at('Documents/Shortcut'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(h.plan('bin Documents/Trip | Documents/Shortcut/notes.txt'), /whole folder or just the items/);
  await assert.rejects(h.plan('copy Documents/Trip => Documents/Shortcut/Export'), /outside the selected folders/);
  await assert.rejects(h.plan('zip Documents/Trip => Documents/Shortcut/Export.zip'), /outside the selected folders/);
  assert.equal(h.job.steps.length, 0);
});

test('a zip lists the leaves of a folder tree, counts nested folders, and excludes unchecked empty folders', async (t) => {
  const h = home(t, { 'Documents/Trip/Day/notes.txt': 'one' });
  for (let i = 0; i < 9; i++) fs.mkdirSync(h.at('Documents/Trip/Empty' + i));
  const plan = await h.plan('zip Documents/Trip => Desktop/trip.zip');
  assert.equal(plan.count, 12);
  assert.equal(plan.items.length, 10);
  const picked = plan.items.findIndex((item) => item.title.includes('notes.txt'));
  await plan.choose([picked]).run();
  const archive = h.read('Desktop/trip.zip');
  assert.match(archive, /notes\.txt/);
  assert.doesNotMatch(archive, /Empty/);
});

test('whole folders count their nested entries for automatic review, with one checkbox per folder', async (t) => {
  const h = home(t, { 'Documents/Trips/leave.txt': 'stay' });
  for (let n = 0; n < 11; n++) h.put('Documents/Trip/Day/' + n + '.txt', 'entry ' + n);
  for (const line of ['bin Documents/Trip', 'rename Documents/Trip => Past', 'move Documents/Trip => Desktop', 'copy Documents/Trip => Desktop']) {
    const plan = await h.plan(line);
    assert.equal(plan.count, 13);
    assert.equal(plan.items.length, 1);
    assert.match(plan.items[0].detail, /Whole folder including 12 items/);
  }
  const plan = await h.plan('copy Documents/Trip | Documents/Trips => Desktop');
  assert.equal(plan.items.length, 2);
  const one = plan.choose([0]);
  assert.equal(one.count, 13);
  assert.equal(one.items.length, 1);
  await one.run();
  assert.deepEqual(h.ls('Desktop'), ['Trip']);
  assert.equal(h.read('Desktop/Trip/Day/10.txt'), 'entry 10');
  assert.equal(h.read('Documents/Trips/leave.txt'), 'stay');
  assert.equal(h.job.steps.length, 1);
});

test('nested changes after review invalidate the whole selection before any file or undo step is created', async (t) => {
  const h = home(t, { 'Documents/a.txt': 'first', 'Documents/Trip/Day/notes.txt': 'old' });
  for (const [act, to] of [['bin', ''], ['move', ' => Desktop'], ['copy', ' => Desktop'], ['rename', ' => Item {n}']]) {
    const plan = (await h.plan(act + ' Documents/a.txt | Documents/Trip' + to)).choose([0, 1]);
    h.put('Documents/Trip/Day/notes.txt', 'changed by ' + act);
    await assert.rejects(plan.run(), { pushedBack: true, message: /changed during review/ });
  }
  const copy = (await h.plan('copy Documents/Trip => Desktop')).choose([0]);
  h.put('Documents/Trip/Day/new.txt', 'surprise');
  await assert.rejects(copy.run(), /changed during review/);
  assert.equal(h.read('Documents/a.txt'), 'first');
  assert.deepEqual(h.ls('Desktop'), []);
  assert.equal(h.job.steps.length, 0);
});

test('repeated zips reuse the original archive without an undo step, while changed bytes get a new file', async (t) => {
  const h = home(t, { 'Documents/Trip/notes.txt': 'one' });
  const line = 'zip Documents/Trip => Desktop/trip.zip';
  await h.run(line);
  const before = fs.readFileSync(h.at('Desktop/trip.zip'));
  let reused;
  const again = (await h.plan(line)).choose([0]);
  await again.run(undefined, (p) => (reused = p));
  assert.equal(reused, h.at('Desktop/trip.zip'));
  assert.deepEqual(h.ls('Desktop'), ['trip.zip']);
  assert.equal(h.job.steps.length, 1);
  h.put('Documents/Trip/notes.txt', 'two');
  await h.run(line);
  assert.deepEqual(h.ls('Desktop'), ['trip (2).zip', 'trip.zip']);
  assert.deepEqual(fs.readFileSync(h.at('Desktop/trip.zip')), before);
  assert.notDeepEqual(fs.readFileSync(h.at('Desktop/trip (2).zip')), before);
  assert.equal(h.job.steps.length, 2);
});

test('copy and text find matching numbered files after a gap and preserve equal-size distinct content', async (t) => {
  const h = home(t, { 'Documents/report.txt': 'next', 'Desktop/report.txt': 'base', 'Desktop/report (3).txt': 'next' });
  for (const line of ['text Desktop/report.txt: next', 'copy Documents/report.txt => Desktop']) {
    assert.equal((await h.plan(line)).count, 0);
    await h.run(line);
  }
  assert.equal(h.job.steps.length, 0);
  assert.deepEqual(h.ls('Desktop'), ['report (3).txt', 'report.txt']);
  await h.run('text Desktop/report.txt: last');
  assert.equal(h.read('Desktop/report.txt'), 'base');
  assert.equal(h.read('Desktop/report (2).txt'), 'last');
  assert.equal(h.read('Desktop/report (3).txt'), 'next');
  assert.equal(h.job.steps.length, 1);
});

test('folders are compared recursively and an identical tree never acquires a second undo step', async (t) => {
  const h = home(t, { 'Documents/Trip/Day/notes.txt': 'one', 'Desktop/Trip/Day/notes.txt': 'two' });
  const line = 'copy Documents/Trip => Desktop';
  await h.run(line);
  await h.run(line);
  assert.equal(h.job.steps.length, 1);
  assert.deepEqual(h.ls('Desktop'), ['Trip', 'Trip (2)']);
  assert.equal(h.read('Desktop/Trip/Day/notes.txt'), 'two');
  assert.equal(h.read('Desktop/Trip (2)/Day/notes.txt'), 'one');
});
