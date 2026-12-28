'use strict';
// The checklist is a gate. These use the real Session and disk planner with a pretend desktop and files.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { home } = require('./undo-rig');
const { whole } = require('./whole');
const { request, outline, Reviews } = require('../src/main/review');
const { Rounds } = require('../src/main/packs/repeat');

async function setup(t) {
  const pages = new Map(), b = await whole(t, { pages });
  const review = require('../src/main/parts/review')(b.ctx);
  await b.talk.start({ voice: false });
  const page = pages.get('review'), card = () => page.view().current;
  return { ...b, review, page, card, decide: (selected) => page.decide({ id: card().id, selected }) };
}

test('ordinary previews are local, and only checked requests reach the desktop', async (t) => {
  const b = await setup(t);
  const done = b.talk.submit('Show me first, open Chrome and open Spotify');
  assert.deepEqual(b.card().items.map((i) => i.title), ['open Chrome', 'open Spotify']);
  assert.deepEqual(b.log, []);
  assert.throws(() => b.decide([2]), /Choose/);
  b.decide([1, 1]);
  await done;
  assert.equal(b.log.length, 1);
  assert.match(b.log[0], /spotify/i);
  assert.equal(b.requests.length, 0);
});

test('standalone preview holds partial speech and cancellation never submits anything', async (t) => {
  const b = await setup(t);
  await b.talk.submit('Show me first');
  b.talk.onPartial('open Chrome and');
  assert.equal(b.talk.early.length, 0);
  const done = b.talk.submit('open Chrome');
  const id = b.card().id;
  b.decide(null);
  await done;
  assert.throws(() => b.page.decide({ id, selected: [0] }), /no longer/);
  assert.deepEqual(b.log, []);
  assert.equal(b.requests.length, 0);
});

test('a pending permission question cannot turn a request for preview into an action or an answer', async (t) => {
  const b = await setup(t), permission = { id: 8, question: 'Send it?' };
  b.agent.approval = permission;
  try {
    await b.talk.submit('show me first, open Chrome');
    assert.equal(b.agent.approval, permission);
    assert.deepEqual(b.requests, []);
    assert.deepEqual(b.log, []);
    assert.equal(b.card(), null);
  } finally {
    b.agent.approval = null;
  }
});

test('with the tick at the bar set, a wish shows its steps first and a question is simply answered', async (t) => {
  const b = await setup(t), wish = b.review.ahead('Set a timer for 5 minutes');
  assert.equal(wish, 'Show me first, Set a timer for 5 minutes');
  for (const text of ['What time is it?', 'how are you', 'what is 12 times 12', 'What’s the weather in Rome?', 'Show me first: open Paint', 'Open Paint, but show me first']) assert.equal(b.review.ahead(text), text, text);
  const work = b.talk.submit(wish);
  assert.deepEqual(b.card().items.map((i) => i.title), ['Set a timer for 5 minutes']);
  b.decide(null);
  await work;
});

test('questions, dictation and dependent steps are not reinterpreted as independent approvals', () => {
  assert.equal(request('What does show me first mean?'), null);
  assert.equal(request('type please show me first'), null);
  assert.equal(request('close 10 tabs'), null);
  assert.ok(request('close 11 tabs'));
  assert.ok(request('archive twenty emails'));
  assert.equal(request('open paint, but show me first').text, 'open paint');
  for (const text of ['type apples and open Chrome', 'open Paint and then close it', 'write "press Save and send it"', 'open Paint and open Chrome only if the report is ready', 'copy the folder and open Spotify unless I cancel', 'please write this down and open Chrome']) {
    assert.deepEqual(outline(text, { understand: () => ({}) }).map((x) => x.title), [text]);
  }
});

test('a corrected utterance replaces its checklist, even when the correction omits the preview phrase', async (t) => {
  const b = await setup(t), turn = { epoch: b.talk.epoch, outcome: 'sent', voiced: 2000 }, calls = [];
  b.talk.work = (text) => calls.push(text);
  const old = b.talk.submit('Show me first, open Chrome', { spoken: true, turn });
  const id = b.card().id;
  b.talk.onRevised('open Spotify', turn);
  await old;
  assert.throws(() => b.page.decide({ id, selected: [0] }), /no longer/);
  assert.deepEqual(calls, []);
  assert.deepEqual(b.log, []);
  assert.match(b.card().items[0].title, /spotify/i);
  b.decide(null);
  await new Promise((resolve) => setImmediate(resolve));
  b.talk.onRevised('open Chrome', turn);
  assert.deepEqual(calls, []);
  assert.equal(b.card(), null);
});

test('concurrent checklists withhold work until Home hides and reject a different foreground', async (t) => {
  const b = await setup(t), win = new EventEmitter(), closed = [];
  let visible = false;
  b.ctx.home.window = () => win;
  b.ctx.home.open = () => { visible = true; };
  win.hide = () => { visible = false; };
  b.agent.shut = async (w) => { closed.push(w.id); return {}; };
  b.input.windows = [{ front: true, id: 4, title: 'Draft', exe: 'notepad' }];
  const a = b.talk.submit('show me first, close the window');
  const d = b.talk.submit('show me first, open Chrome');
  b.decide([0]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(visible);
  assert.deepEqual(closed, []);
  b.input.windows = [{ front: true, id: 6, title: 'Other', exe: 'notepad' }];
  b.decide(null);
  await Promise.all([a, d]);
  assert.ok(!visible);
  assert.deepEqual(closed, []);
  assert.deepEqual(b.requests, []);
});

test('quitting an app with many windows reviews exact windows before any are closed', async (t) => {
  const b = await setup(t), closed = [];
  b.input.windows = Array.from({ length: 11 }, (_, i) => ({ front: !i, id: i + 1, title: 'Document ' + i, exe: 'notepad' }));
  b.agent.shut = async (w) => { closed.push(w.id); return {}; };
  const close = () => b.talk.perform({ kind: 'close', name: 'Notepad', doing: 'Closing Notepad', windows: b.input.windows.map((w) => w.id) });
  const done = close();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(b.card().kind, 'windows');
  assert.equal(b.card().items.length, 11);
  assert.deepEqual(closed, []);
  b.decide([0, 4]);
  await done;
  assert.deepEqual(closed, [1, 5]);
  const changed = close();
  await new Promise((resolve) => setImmediate(resolve));
  b.input.windows[3].title = 'Different document';
  b.decide([3, 7]);
  await assert.rejects(changed, { refused: true });
  assert.deepEqual(closed, [1, 5]);
});

test('close all other windows respects selected items and rechecks process identity after approval', async (t) => {
  const b = await setup(t), closed = [], { Desk } = require('../src/main/desk/doer');
  b.input.windows = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, title: 'Document ' + i, exe: 'notepad' }));
  const desk = new Desk({ input: b.input, agent: b.agent, mover: { windows: () => b.input.windows } });
  desk.review = () => b.review;
  desk.closing = 0;
  b.input.closeWindow = (id) => closed.push(id);
  let pid = 80;
  b.input.programOf = () => ({ pid });
  b.agent.askApproval = async () => { pid++; return { yes: true }; };
  const changed = desk.closeMany({ act: 'closerest', keep: [] });
  assert.equal(b.card().items.length, 12);
  b.decide([0]);
  assert.match((await changed).answer, /changed/);
  assert.deepEqual(closed, []);
  b.agent.askApproval = async () => ({ yes: true });
  const valid = desk.closeMany({ act: 'closerest', keep: [] });
  b.decide([3, 9]);
  await valid;
  assert.deepEqual(closed, [4, 10]);
});

test('review IDs are single-use, FIFO and fail closed on abort and window close', async () => {
  const win = new EventEmitter(), q = new Reviews({ window: () => win, open() {}, tell() {} });
  const ctl = new AbortController();
  const a = q.ask('files', [{}], ctl.signal), b = q.ask('files', [{}]);
  assert.equal(q.view().waiting, 1);
  assert.throws(() => q.decide({ id: 2, selected: [0] }), /no longer/);
  ctl.abort();
  assert.equal(await a, null);
  assert.throws(() => q.decide({ id: 1, selected: [0] }), /no longer/);
  win.emit('closed');
  assert.equal(await b, null);
  assert.equal(q.view().current, null);
});

test('a large folder gets its own review, renames retain the original numbering, undo touches only chosen files', async (t) => {
  const b = await setup(t), h = home(t);
  for (let i = 1; i <= 11; i++) h.put(`Documents/item${i}.txt`, String(i));
  const plan = await h.plan('rename Documents\\*.txt => Page {nn}');
  const ready = b.review.disk(plan);
  assert.equal(b.card().items.length, 11);
  assert.equal(h.job.steps.length, 0);
  b.decide([10, 1]);
  await ready;
  assert.equal(plan.count, 2);
  await plan.run();
  assert.equal(h.read('Documents/Page 02.txt'), '2');
  assert.equal(h.read('Documents/Page 11.txt'), '11');
  assert.equal(h.read('Documents/item1.txt'), '1');
  assert.equal(h.job.steps.length, 2);
  await h.back.run(h.job);
  assert.equal(h.read('Documents/item11.txt'), '11');
});

test('small jobs keep their own review scope and a replacement file invalidates the preview', async (t) => {
  const b = await setup(t), h = home(t, { 'Documents/a.txt': 'old', 'Documents/b.txt': 'leave' });
  const plan = await h.plan('bin Documents\\*.txt');
  const pending = b.review.run({ review: true }, () => b.review.disk(plan));
  await b.review.disk(await h.plan('copy Documents\\*.txt => Desktop'));
  assert.equal(b.page.view().waiting, 0);
  b.decide([0]);
  await pending;
  assert.match(plan.question, /Recycle Bin/);
  h.put('Documents/a.txt', 'changed while waiting');
  await assert.rejects(plan.run(), /changed during review/);
  assert.equal(h.job.steps.length, 0);
  assert.equal(h.ls('Documents').length, 2);
});

test('cancelling a file plan throws instead of returning an executable selection', async (t) => {
  const b = await setup(t), h = home(t, { 'Documents/a.txt': 'stay' });
  const plan = await h.plan('move Documents\\*.txt => Desktop');
  const pending = b.review.disk(plan, undefined, { force: true });
  b.talk.stopEverything();
  await assert.rejects(pending, { cancelled: true });
  assert.equal(h.job.steps.length, 0);
});

test('partial copies and archives leave unchecked sources out, including new files that appeared meanwhile', async (t) => {
  const h = home(t, { 'Documents/a.txt': 'a', 'Documents/b.txt': 'b' });
  const copy = (await h.plan('copy Documents\\*.txt => Desktop')).choose([1]);
  const zip = (await h.plan('zip Documents\\*.txt => Downloads\\example.zip')).choose([0]);
  h.put('Documents/c.txt', 'c');
  await copy.run();
  await zip.run();
  assert.deepEqual(h.ls('Desktop'), ['b.txt']);
  const data = h.read('Downloads/example.zip');
  assert.match(data, /a\.txt/);
  assert.doesNotMatch(data, /[bc]\.txt/);
});

test('a reviewed swap refuses to replace a file the user unticked', async (t) => {
  const h = home(t, { 'Documents/1.txt': 'one', 'Documents/2.txt': 'two' });
  const { look } = require('../src/main/undo/pick');
  const files = await Promise.all(['1.txt', '2.txt'].map(async (name) => ({ name, ...await look(h.at('Documents/' + name)) })));
  const plan = await h.disk.shift(files, [files[1].file, files[0].file], 'rename');
  assert.throws(() => plan.choose([0]), /left out/);
  assert.equal(h.job.steps.length, 0);
});

test('repeat previews preserve item numbers and never execute an omitted round', async (t) => {
  const b = await setup(t), batch = { notes: [], signal: new AbortController().signal }, cmd = { count: 12, items: Array.from({ length: 12 }, (_, i) => [`row${i + 1}`]) };
  const pending = b.agent.reviewRounds(cmd, batch);
  b.decide([2, 8]);
  assert.ok(await pending);
  assert.equal(cmd.count, 2);
  const rounds = new Rounds(cmd);
  assert.equal(rounds.put('type {item} {n}', 1), 'type row3 3');
  assert.equal(rounds.put('type {item} {n*2}', 2), 'type row9 18');
});

test('retrying an identical copy or text save leaves no extra artifact or undo step', async (t) => {
  const h = home(t, { 'Documents/a.txt': 'one', 'Desktop/a.txt': 'different' });
  for (let i = 0; i < 2; i++) {
    await h.run('copy Documents\\a.txt => Desktop');
    await h.run('text Desktop\\note.txt: same');
  }
  assert.deepEqual(h.ls('Desktop'), ['a (2).txt', 'a.txt', 'note.txt']);
  assert.equal(h.job.steps.length, 2);
  assert.equal(h.read('Desktop/a.txt'), 'different');
  await h.run('text Desktop\\note.txt: different');
  assert.equal(h.read('Desktop/note (2).txt'), 'different');
});

test('a job beside the user shows its changes without the keyboard, and leaves their view of him alone', async (t) => {
  const b = await setup(t), opened = [], hidden = [], win = Object.assign(new EventEmitter(), { hide: () => hidden.push(1), isVisible: () => visible });
  let visible = true;
  b.ctx.home.window = () => win;
  b.ctx.home.open = (page, how) => opened.push([page, how?.quiet]);
  const plan = () => ({ count: 12, items: Array.from({ length: 12 }, (_, i) => ({ title: `Photo ${i}` })), run: async () => '' });
  const ask = async (more) => {
    const done = b.talk.review.disk(plan(), undefined, more);
    await new Promise((resolve) => setImmediate(resolve));
    const { beside } = b.card();
    b.decide(b.card().items.map((_, i) => i));
    await done;
    return !!beside;
  };
  assert.equal(await ask({ beside: true }), true);
  assert.deepEqual([opened, hidden.length], [[['review', true]], 0], 'they had his window open, and it stays');
  visible = false;
  await ask({ beside: true });
  assert.equal(hidden.length, 1, 'it came up only for this');
  visible = true;
  assert.equal(await ask({}), false);
  assert.deepEqual([opened.at(-1)[1], hidden.length], [false, 2], 'what they asked for in front of them works in their windows');
});
