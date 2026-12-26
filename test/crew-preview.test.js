'use strict';
// Synthetic windows and a manually advanced preview timer. No desktop access.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./crew-rig');
const { Desk } = require('../src/main/crew/desk');
const { Preview } = require('../src/main/crew/preview');
const { protect } = require('../src/main/private-view');

function windows() {
  const editor = { id: 10, pid: 4, title: 'Draft', exe: 'editor', front: true };
  const match = { id: 11, pid: 5, title: 'Arena', exe: 'game' };
  const notes = { id: 12, pid: 6, title: 'Notes', exe: 'notes' };
  const list = [editor, match, notes];
  const raw = Object.fromEntries([['titleOf', 'title'], ['pidOf', 'pid'], ['exeOfWindow', 'exe']].map(([key, field]) =>
    [key, (id) => list.find((w) => w.id === id)?.[field]]));
  const select = (win) => list.forEach((w) => { w.front = w === win; });
  const sidekick = { isGame: (w) => w.exe === 'game' || w.title === 'Competitive match' };
  return { raw, editor, match, notes, select, list, sidekick };
}

async function watch(t, first = 'editor') {
  const { ctx, input, page, told, desk, talk, agent } = await bob(t);
  const w = windows(), reads = [], owner = { webContents: {}, isVisible: () => true };
  w.select(w[first]);
  Object.assign(input, { raw: w.raw, windows: w.list });
  ctx.parts.sidekick = w.sidekick;
  ctx.eyes.blocked = () => w.sidekick.isGame(input.front());
  ctx.home.window = () => owner;
  desk.picture = async (id) => (reads.push(id), 'jpeg-' + id);
  const { jobs } = talk;
  jobs.begin('Update the draft');
  agent.emit('begin', { text: 'Update the draft' });
  const { setInterval } = global;
  let tick;
  try {
    global.setInterval = (fn) => ({ unref() { tick = fn; } });
    page.look(jobs.current.id);
  } finally { global.setInterval = setInterval; }
  const shots = () => told.filter(([n, d]) => n === 'crew' && d?.shot).map(([, d]) => d.shot.src);
  return { ...w, owner, tick, shots, reads, page, desk, jobs, agent };
}

test('Workshop watches the job, never a newly focused window, and clears existing previews during play', async (t) => {
  const b = await watch(t);
  await b.tick();
  b.select(b.notes);
  await b.tick();
  assert.deepEqual(b.reads, [10, 10]);
  assert.deepEqual(b.shots(), ['jpeg-10']);
  b.select(b.match);
  await b.tick();
  assert.deepEqual(b.shots(), ['jpeg-10', '']);
  assert.deepEqual(b.page.state().shots, {});
  b.agent.emit('did', { cmd: { op: 'focus', target: 'Arena' } });
  b.select(b.notes);
  await b.tick();
  assert.deepEqual(b.reads, [10, 10]);
  b.agent.emit('did', { cmd: { op: 'focus', target: 'Notes' } });
  await b.tick();
  assert.deepEqual(b.shots(), ['jpeg-10', '', 'jpeg-12']);
  b.select(b.editor);
  b.agent.emit('did', { cmd: { op: 'focus', target: 'Draft' } });
  assert.equal(b.shots().at(-1), '', 'the last window is cleared before the next timer tick');
  assert.deepEqual(b.page.state().shots, {});
});

test('a job that starts in a game never borrows a later foreground app', async (t) => {
  const b = await watch(t, 'match');
  await b.tick();
  b.select(b.editor);
  await b.tick();
  assert.deepEqual(b.reads, []);
  assert.deepEqual(b.shots(), []);
});

test('a preview that outlives its job, process, viewer or game-free desktop is dropped', async (t) => {
  for (const change of [
    (b) => b.editor.pid++,
    (b) => { b.editor.title = 'Competitive match'; },
    (b) => { b.jobs.current = null; },
    (b) => { b.owner.isVisible = () => false; },
    (b) => b.page.look(null),
    (b) => b.select(b.match),
  ]) {
    const b = await watch(t);
    let finish;
    b.desk.picture = () => new Promise((resolve) => { finish = resolve; });
    const reading = b.tick();
    assert.ok(finish);
    change(b);
    finish('stale');
    await reading;
    assert.deepEqual(b.shots(), []);
    assert.deepEqual(b.page.state().shots, {});
  }
});

test('leaving Workshop immediately clears frames and a state query never restarts filming', async (t) => {
  const b = await watch(t);
  await b.tick();
  assert.deepEqual(b.shots(), ['jpeg-10']);
  b.page.look(null);
  assert.deepEqual(b.shots(), ['jpeg-10', '']);
  assert.deepEqual(b.page.state().shots, {});
  await b.tick();
  assert.deepEqual(b.reads, [10]);
});

test('the background hand also refuses games, races and transient protected views', async () => {
  const w = windows(), reads = [];
  const input = { raw: w.raw, listWindows: () => w.list };
  const preview = new Preview({ input, parts: { sidekick: w.sidekick } });
  let during;
  const uia = { async picture(id, width, area, expected) {
    reads.push({ id, expected });
    during?.();
    return { bits: [0, 0, 0, 0], w: 1, h: 1 };
  } };
  const nativeImage = { createFromBitmap: () => ({ toJPEG: () => Buffer.from('jpeg') }) };
  const desk = new Desk({ uia, input, preview, nativeImage });
  assert.deepEqual(desk.windows().map((w) => w.id), [10, 12]);
  assert.equal(await desk.picture(11), '');
  assert.deepEqual(reads, []);
  assert.match(await desk.picture(10), /^data:image\/jpeg/);
  assert.deepEqual(reads, [{ id: 10, expected: { pid: 4, title: 'Draft' } }]);
  during = () => protect({ getNativeWindowHandle: () => Buffer.from([10, 0, 0, 0]) })();
  assert.equal(await desk.picture(10), '');
  during = () => { w.editor.exe = 'game'; };
  assert.equal(await desk.picture(10), '');
  assert.equal(reads.length, 3);
});
