'use strict';
require('./own-home');
// Start page with two independent streams of replies. Nothing here may use
// the real clipboard, foreground, saved accounts, network or model.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const tick = () => new Promise((resolve) => setImmediate(resolve));
function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}
function start(t, pages = {}) {
  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-start-60-'));
  const calls = [], reports = [], sent = [], opened = [], captions = [], quits = [], listeners = {}, packets = [];
  const settings = { key: 'test', keepUndo: 7 };
  const win = Object.assign(new EventEmitter(), { id: 10, minimized: false, minimize() { this.minimized = true; }, isMinimized() { return this.minimized; }, restore() { this.minimized = false; } });
  const talk = Object.assign(new EventEmitter(), { active: false, epoch: 0, submit: (...args) => sent.push(args) });
  talk.on('caption', (c) => captions.push(c));
  const ctx = {
    app: { getPath: () => own }, agent: new EventEmitter(), talk, parts: {},
    home: {
      window: () => win, page: (n, v) => { pages[n] = v; },
      pages: () => Object.keys(pages), has: (p) => !!pages[p],
      open: (p) => opened.push(p), tell: (p, v) => reports.push([p, v]),
      ask: (p, n, data) => { calls.push([p, n, data]); return pages[p]?.[n]?.(data); },
    },
    settings: { key: () => settings.key, get: (k) => settings[k], set: (obj) => Object.assign(settings, obj) },
    windows: () => ({}), send: (_, channel, data) => packets.push([channel, data]), listen: (_, channel, fn) => (listeners[channel] = fn),
    onSettings: (fn) => (listeners.settings = fn), onQuit: (fn) => quits.push(fn),
    wake: async () => { talk.active = true; },
  };
  const api = require('../src/main/parts/start')(ctx);
  t.after(() => {
    quits.forEach((fn) => fn());
    fs.rmSync(own, { recursive: true, force: true });
  });
  return { ctx, talk, win, settings, pages, reports, api, sent, opened, calls, captions, listeners, packets,
    run: (text) => pages.start.run({ direct: 'typed', text }), view: () => pages.start.view(),
    answers: () => reports.filter(([p, v]) => p === 'start' && v.answer).map(([, v]) => v.answer) };
}

test('“Show me first” beside the box asks for the plan in words, but not for a sum, a question or something said that way already', async (t) => {
  const p = start(t);
  p.ctx.parts.review = {};
  const go = (text, first) => p.pages.start.run({ direct: 'typed', text, first });
  await go('Tidy my downloads', true);
  await go('Tidy my downloads', false);
  await go('Show me first, tidy my downloads', true);
  await go('12 * 12', true);
  await tick();
  assert.deepEqual(p.sent.map(([text]) => text).filter((text) => /downloads/.test(text)), ['Show me first, Tidy my downloads', 'Tidy my downloads', 'Show me first, tidy my downloads']);
  assert.equal(p.sent.some(([text]) => /^Show me first.*12/.test(text)), false);
  delete p.ctx.parts.review;
  p.sent.length = 0;
  await go('Tidy my downloads', true);
  assert.deepEqual(p.sent.map(([text]) => text), ['Tidy my downloads'], 'without that part nothing is put in front that nobody would understand');
});

test('a burst of views reads each source once, reuses the same snapshot and only requests summary history', async (t) => {
  const slow = deferred();
  const p = start(t, {
    skills: { list: () => slow.promise }, connections: { state: () => ({ mail: [], apps: [], calendar: [] }) },
    widgets: { list: () => ({ items: [] }) }, history: { list: () => ({ days: 7, jobs: [{ at: Date.now(), text: 'Example' }] }) },
  });
  let tasks = 0;
  p.ctx.parts.tasks = { list: () => { tasks++; return [{ id: 'a', on: true, kind: 'todo', title: 'Water plants' }]; } };
  const first = p.view(), second = p.view();
  slow.resolve({ skills: [] });
  const [a, b] = await Promise.all([first, second]);
  assert.equal(p.calls.length, 7);
  assert.equal(new Set(p.calls.map(([name]) => name)).size, 7);
  assert.deepEqual(p.calls.find(([name]) => name === 'history')[2], { overview: true });
  assert.deepEqual(a.hints, ['widgets', 'connections', 'skills']);
  assert.deepEqual(a.hints, b.hints);
  assert.equal(tasks, 2);
  assert.equal(a.jobs[0].text, 'Example');
  assert.deepEqual([a.tasks, a.loose.map((x) => x.title)], [[], ['Water plants']], 'what has no date is not for today');
  assert.equal(a.headline, 'Nothing due today, 1 without a date.');
});

test('hung history, accounts and skills never strand Home or show stale setup hints', { timeout: 3000 }, async (t) => {
  const slow = deferred(), hung = () => new Promise(() => {});
  const p = start(t, { history: { list: hung }, connections: { state: hung }, skills: { list: () => slow.promise },
    widgets: { list() { throw Error('bad widget'); } } });
  p.ctx.agent.emit('begin', { text: 'not a history substitute' });
  const a = await p.view();
  assert.deepEqual([a.hints, a.jobs], [[], []]);
  slow.resolve({ skills: [] });
  await tick();
  const b = await p.view();
  assert.deepEqual(b.hints, ['skills']);
  assert.equal(p.calls.filter(([page]) => page === 'history').length, 1);
  assert.equal(p.calls.filter(([page]) => page === 'skills').length, 1);
});

test('history turned off cancels an outstanding lookup, with no fallback summaries or suggested old requests', async (t) => {
  const p = start(t, { history: { list: () => new Promise(() => {}) } });
  const first = p.view();
  p.settings.keepUndo = 0;
  p.listeners.settings();
  p.ctx.agent.emit('begin', { text: 'a hidden task' });
  assert.deepEqual((await first).jobs, []);
  assert.deepEqual((await p.view()).jobs, []);
  assert.equal(p.calls.filter(([page]) => page === 'history').length, 1);
  assert.deepEqual(await p.api.jobs({ jobs: [{ text: 'old' }] }), []);
});

test('a calendar disconnect and a new account reject earlier late replies and discard cached events', async (t) => {
  const p = start(t), old = deferred(), fresh = deferred();
  let accounts = [{ id: 1, address: 'A' }], reads = 0;
  p.ctx.parts.connections = { calendars: { accounts: () => accounts, list: () => (++reads === 1 ? old : fresh).promise } };
  const events = (title) => ({ events: [{ title, allDay: true }] });
  assert.deepEqual((await p.view()).events, []);
  accounts = [{ id: 2, address: 'B' }];
  assert.deepEqual((await p.view()).events, []);
  fresh.resolve(events('Today'));
  await tick();
  assert.equal((await p.view()).events[0].title, 'Today');
  old.resolve(events('Other account'));
  await tick();
  assert.equal((await p.view()).events[0].title, 'Today');
  assert.equal(reads, 2);
  accounts = [];
  assert.deepEqual((await p.view()).events, []);
  p.ctx.parts.connections.calendars.list = () => { throw Error('disconnected'); };
  accounts = [{ id: 1, address: 'A' }];
  assert.deepEqual((await p.view()).events, []);
  await tick();
  assert.deepEqual((await p.view()).events, []);
});

test('only a matching completion can answer the question on Start, even for identical words', async (t) => {
  const p = start(t), first = deferred(), second = deferred();
  const replies = [first, second];
  p.talk.submit = async (words) => {
    p.talk.emit('asked', words);
    const text = await replies.shift().promise;
    p.talk.emit('caption', { kind: 'done', text });
    p.talk.emit('caption', { kind: 'done', text: 'duplicate' });
  };
  const words = 'How far is the Moon?';
  await p.run(words);
  await p.run(words);
  for (const extra of [{ aside: true }, { by: 'some-job' }, { spent: { by: true } }, {}]) {
    p.talk.emit('caption', { kind: 'done', text: 'A different answer', ...extra });
  }
  first.resolve('late');
  await tick();
  assert.deepEqual(p.answers(), []);
  second.resolve('correct');
  await tick();
  assert.deepEqual(p.answers(), [{ asked: words, text: 'correct', failed: false }]);
});

test('stopping or closing the window detaches outstanding answers, and a rejected submission can recover', async (t) => {
  const p = start(t), focus = deferred();
  p.talk.submit = async () => { await focus.promise; p.talk.emit('caption', { kind: 'done', text: 'old' }); };
  await p.run('What is the Moon?');
  p.talk.emit('stopped', true);
  await p.run('What is the Sun?');
  p.win.id++;
  focus.resolve();
  await tick();
  assert.deepEqual(p.answers().map((x) => x.text), ['Stopped.']);
  p.talk.submit = async () => { throw Error('private error text'); };
  await p.run('What is Earth?');
  await tick();
  assert.equal(p.answers().at(-1).failed, true);
  assert.doesNotMatch(p.answers().at(-1).text, /private/);
  p.talk.submit = async () => p.talk.emit('caption', { kind: 'done', text: 'ready' });
  await p.run('Who wrote Hamlet?');
  assert.equal(p.answers().at(-1).text, 'ready');
});

test('a failed welcome example is restored once and cannot pick up a background result', async (t) => {
  const p = start(t), done = deferred();
  p.talk.submit = async (words) => {
    p.talk.emit('asked', words);
    await done.promise;
    p.talk.emit('caption', { kind: 'error', text: 'Check that window.' });
    p.talk.emit('caption', { kind: 'done', text: 'second answer' });
  };
  await p.pages.welcome.run('Look at my screen');
  assert.equal(p.win.minimized, true);
  p.talk.emit('caption', { kind: 'done', text: 'elsewhere', by: 'background' });
  assert.equal(p.win.minimized, true);
  done.resolve();
  await tick();
  assert.deepEqual(p.reports.filter(([key]) => key === 'welcome'), [
    ['welcome', { tried: 'Look at my screen', text: 'Check that window.', failed: true }],
  ]);
  assert.equal(p.win.minimized, false);
});

test('Home restores the intended window before a typed pointer request and passes its handle', async (t) => {
  const p = start(t), target = { id: 9, title: 'Invoice 42' };
  p.ctx.parts.lens = { targeted: () => true };
  p.ctx.input = { raw: { listWindows: () => [{ id: 5, minimized: true }, target], pidOf: () => 18, frontWindow: () => p.win.minimized && target } };
  const words = 'What is under my cursor?';
  assert.deepEqual(await p.run(words), { taken: true, stays: false });
  assert.deepEqual(p.sent, [[words, { direct: 'typed', anchor: 9 }]]);
  assert.equal(p.win.minimized, true);
});

test('a changed foreground, reused process handle, missing target, open popup or Stop during wake blocks pointer dispatch', async (t) => {
  for (const reason of ['title', 'pid', 'missing', 'bubble', 'stop', 'win']) {
    const p = start(t), target = { id: 9, title: 'Invoice 42' };
    let front = target, pid = 18;
    p.ctx.parts.lens = { targeted: () => true };
    p.ctx.input = { raw: { listWindows: () => reason === 'missing' ? [] : [target], pidOf: () => pid, frontWindow: () => front } };
    p.ctx.wake = async () => {
      p.talk.active = true;
      if (reason === 'title') front = { ...target, title: 'Different' };
      if (reason === 'pid') pid++;
      if (reason === 'bubble') front = { ...target, bubble: 8 };
      if (reason === 'stop') p.talk.emit('stopped', true);
      if (reason === 'win') p.win.id++;
    };
    await p.run('Click Edit next to invoice 42');
    assert.deepEqual(p.sent, [], reason);
    if (!['stop', 'win'].includes(reason)) assert.match(p.captions.at(-1).text, /front/);
  }
});

test('no-key answers use local arithmetic, conversion or tool help without waking, typing or saving credentials', async (t) => {
  const p = start(t);
  p.settings.key = '';
  for (const words of ['What is 12 + 7?', 'Convert 5 miles to km']) assert.deepEqual(await p.run(words), { taken: true, stays: true });
  assert.match(p.answers()[0].text, /^19/);
  assert.match(p.answers()[1].text, /8\.05/);
  p.talk.daily = { featureHelp: { match: (s) => s === 'Where is Cost coach?' ? { run: () => true } : null } };
  await p.run('Where is Cost coach?');
  assert.match(p.answers().at(-1).text, /open Cost/);
  assert.equal(p.talk.active, false);
  assert.deepEqual([p.opened, p.sent], [[], []]);
  for (const text of ['API key = sensitive', 'my password is mango', 'Authorization: Bearer abcdefghijk', 'person@example.invalid']) {
    assert.deepEqual(await p.run(text), { taken: false });
    assert.equal((await p.view()).typed, '');
  }
  await p.run('Open the Downloads folder');
  assert.equal((await p.view()).typed, 'Open the Downloads folder');
});

for (const why of ['closed', 'window replaced', 'account changed', 'timed out']) {
  test('a Home setup draft expires when ' + why + ' and stays gone on the next open', async (t) => {
    const p = start(t);
    p.settings.key = '';
    await p.run('Open Downloads');
    await p.run('Open the documents folder');
    assert.equal(p.win.listenerCount('closed'), 1);
    assert.equal((await p.view()).typed, 'Open the documents folder');
    if (why === 'closed') p.win.emit('closed');
    else if (why === 'window replaced') p.win.id++;
    else if (why === 'account changed') p.talk.emit('account-changed');
    else {
      const future = Date.now() + 31 * 60e3;
      t.mock.method(Date, 'now', () => future);
    }
    assert.equal((await p.view()).typed, '');
    assert.equal(p.win.listenerCount('closed'), 0);
    p.win.id = 10;
    assert.equal((await p.view()).typed, '');
  });
}

test('a key change during a Home answer removes ownership of the late reply', async (t) => {
  const p = start(t), delayed = deferred();
  p.talk.submit = async (words) => {
    p.talk.emit('asked', words);
    const text = await delayed.promise;
    p.talk.emit('caption', { kind: 'done', text });
  };
  await p.run('How far is the Moon?');
  p.talk.emit('account-changed');
  delayed.resolve('old answer');
  await tick();
  assert.deepEqual(p.answers(), []);
});

test('a receipt for the previous session updates daily spend and its breakdown without charging the next session', (t) => {
  const { talk, api } = start(t);
  talk.emit('cost', .01);
  talk.emit('paid', { kind: 'think', usd: .01 });
  talk.emit('late-paid', { kind: 'search', usd: .02 });
  talk.emit('cost', .04);
  assert.equal(api.purse.last, .04);
  assert.ok(Math.abs(api.purse.view().today - .06) < 1e-8);
  assert.equal(api.purse.where().find((c) => c.kind === 'search').usd, .02);
});

test('Undo requires an actual offer, is single use, and cannot announce a result across accounts', async (t) => {
  const gate = deferred(), undone = [];
  const { talk, listeners, captions } = start(t, { history: { turn({ id }) { undone.push(id); return gate.promise; } } });
  const offer = (id) => talk.emit('caption', { kind: 'acts', acts: [{ label: 'Undo', send: 'island:undo', data: id }] });
  const undo = listeners['island:undo'];
  await undo(7);
  offer(7);
  const first = undo(7);
  await undo(7);
  await tick();
  assert.deepEqual(undone, [7]);
  offer(8);
  talk.emit('account-changed');
  gate.resolve('Old result.');
  await first;
  await undo(8);
  assert.deepEqual(undone, [7]);
  assert.equal(captions.some((c) => c.text === 'Old result.'), false);
});

test('changing keys invalidates a pending Undo offer even if history arrives after the change', async (t) => {
  const history = deferred();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { ctx, talk, calls, packets } = start(t, { history: { list: () => history.promise } });
  const offers = () => packets.filter(([channel, data]) => channel === 'caption' && data.kind === 'acts');
  ctx.agent.emit('finished');
  t.mock.timers.tick(1200);
  assert.ok(calls.some(([page]) => page === 'history'));
  talk.emit('account-changed');
  history.resolve({ jobs: [{ id: 7, text: 'Old action', undo: true, at: Date.now() }] });
  await tick();
  assert.deepEqual(offers(), []);
  ctx.agent.emit('finished');
  t.mock.timers.tick(1200);
  await tick();
  assert.equal(offers().length, 1);
});

test('full strength for today ends the cheapest way for today as well, so that the sentence is true', (t) => {
  const p = start(t), today = [];
  p.ctx.settings.sessionSaver = true;
  p.ctx.settings.forToday = (level) => today.push(level);
  p.listeners['island:full']();
  assert.match(p.captions.at(-1).text, /Full strength for the rest of the day/);
  assert.deepEqual(today, ['']);
});

test('after a dear day he is back at full strength at midnight, without anything having to cost money first', (t) => {
  const p = start(t), { settings } = p.ctx, dear = () => { p.api.purse.add(2); p.talk.emit('late-paid', { kind: 'think', usd: 0.01 }); };
  p.settings.easyAfter = 1;
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 11, 28, 23, 0) });
  dear();
  assert.equal(settings.sparing, true);
  t.mock.timers.tick(3602e3);
  assert.equal(settings.sparing, false);
  dear();
  assert.equal(settings.sparing, true);
  // The PC slept through the next midnight, so no clock rang. The first request finds it out.
  t.mock.timers.setTime(new Date(2026, 11, 30, 8, 0).getTime());
  p.talk.emit('asked', 'hello', {});
  assert.equal(settings.sparing, false);
});

test('“Full strength today” also takes back the cheapest step for today, and the pages hear of it', (t) => {
  const p = start(t);
  let heard = 0;
  Object.assign(p.ctx, { broadcast: () => heard++ });
  Object.assign(p.ctx.settings, { sessionSaver: true, forToday(level) { this.sessionSaver = level === 'cheapest'; } });
  p.listeners['island:full']();
  assert.deepEqual([p.ctx.settings.sessionSaver, heard], [false, 1]);
});
