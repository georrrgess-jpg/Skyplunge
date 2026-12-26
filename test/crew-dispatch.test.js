'use strict';
// Scheduling boundaries on a fake desktop, including a late user response during background work.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { AsyncLocalStorage } = require('node:async_hooks');
const { bob, until } = require('./crew-rig');
const { Desk } = require('./pretend-windows');
const { Hand } = require('../src/main/crew/hand');
const { parse } = require('../src/main/crew/plan');
const { wishes } = require('../src/main/crew/wishes');
const { clash } = require('../src/main/crew/claims');
const { preferApp } = require('../src/main/direct');

function oneLane(b) {
  const { get } = b.agent.settings;
  b.agent.settings.get = (k) => k === 'lanes' ? 1 : get(k);
  return b.talk.jobs;
}

test('a dependency that has no display name can still wait safely on the toolbar', async (t) => {
  const b = await bob(t), jobs = oneLane(b), shown = [];
  b.agent.on('jobs', ({ items }) => shown.push(...items));
  const target = jobs.lineUp('Open the results', { after: [{ id: 'pending' }] });
  assert.equal(shown.find((j) => j.id === target.id).detail, 'Waiting for another job');
  assert.equal(shown.find((j) => j.id === target.id).phase, 'blocked');
  assert.match(jobs.why(target), /another job/);
  jobs.drop(target.id);
});

test('parallel phrases split locally, and a sequence or absent prerequisite never becomes parallel by mistake', () => {
  for (const between of ['and at the same time', 'and meanwhile', ', and while that loads,', ', in parallel,']) {
    const plan = wishes(`Research whales ${between} draft a note to the club`);
    assert.ok(plan.sure, between);
    assert.deepEqual(plan.parts.map((p) => p.text), ['Research whales', 'Draft a note to the club']);
    assert.deepEqual(plan.parts.map((p) => p.after), [[], []]);
  }
  assert.deepEqual(wishes('Research whales, then write a toast').parts[1].after, [1]);
  assert.deepEqual(parse('1 pc after 7 | Write report | Build a report'), []);
  assert.deepEqual(parse('1 pc after 1 | Self | Run a task'), []);
});

test('one free place goes to the job that unlocks another, even when it was said second', async (t) => {
  const b = await bob(t), jobs = oneLane(b), seen = [];
  jobs.think = async (j) => (seen.push(j.text), 'Ready.');
  const list = await b.crew.split('Write a poem about cats, research whaling and draft a note about it');
  await Promise.all(list.map((j) => j.over));
  assert.equal(list.length, 3);
  assert.equal(seen[0], 'Research whaling');
  assert.equal(seen[2], 'Draft a note about it');
  let ran = false;
  assert.throws(() => jobs.bundle(Array(13).fill('pc'), () => (ran = true)), /room/);
  assert.equal(ran, false);
});

test('while I work starts one search, leaves the mouse alone and runs each dependent step only once', async (t) => {
  const b = await bob(t, { desk: null }), { jobs } = b.talk;
  const web = [], started = [], submit = b.talk.submit.bind(b.talk);
  b.ctx.parts.web.start = (text, options) => {
    const job = { ...options, id: 'search', kind: 'web', state: 'background', text };
    web.push(job);
    return job;
  };
  b.talk.submit = async (text) => { started.push(text); };
  b.input.idle = 0;
  jobs.freeAt = 0;
  await submit('While I work, find three hotels in Rome, put them in a sheet and tidy my downloads');
  assert.deepEqual(web.map((j) => j.text), ['Find three hotels in Rome']);
  assert.deepEqual(started, []);
  assert.deepEqual(jobs.queue.map((j) => j.text), ['Put them in a sheet', 'Tidy my downloads']);
  assert.ok(jobs.queue.every((j) => j.polite && j.group === web[0].group));
  assert.deepEqual(jobs.queue[0].after, web);
  assert.deepEqual(jobs.queue[1].after, []);
  b.input.idle = jobs.times.polite;
  jobs.pump();
  await until(() => started.length && !jobs.starting);
  assert.deepEqual(started, ['Tidy my downloads']);
  b.input.idle = 0;
  web[0].ended = 'done';
  jobs.pump();
  assert.equal(started.length, 1);
  await submit('You can have the mouse now');
  await until(() => !jobs.queue.length && !jobs.starting);
  assert.deepEqual(started, ['Tidy my downloads', 'Put them in a sheet']);
});

test('while a helper waits for a person, research can borrow the slot without taking the window or bypassing the limit', async (t) => {
  const b = await bob(t), jobs = oneLane(b), events = [];
  let current = [];
  b.agent.on('jobs', ({ items }) => { current = items; });
  const sign = Promise.withResolvers(), words = Promise.withResolvers();
  const first = jobs.aside('Edit the report file', { kind: 'pc', work: async (job, signal) => {
    await jobs.duringWait(job, signal, () => sign.promise);
    events.push('resume');
    return 'All set.';
  } });
  const second = jobs.aside('Rename the report file', { kind: 'pc', work: async () => (events.push('other'), 'Renamed.') });
  jobs.think = async () => (events.push('write'), words.promise);
  const third = jobs.aside('Write a toast');
  assert.equal(jobs.blockedBy(second), first);
  assert.equal(current.find((j) => j.id === first.id).phase, 'attention');
  assert.equal(jobs.going, 1);
  assert.deepEqual(events, ['write']);
  sign.resolve();
  await until(() => first.resume);
  const phase = current.find((j) => j.id === first.id)?.phase, going = jobs.going;
  words.resolve('Written.');
  await Promise.all([first.over, second.over, third.over]);
  assert.equal(phase, 'resume');
  assert.equal(going, 1);
  assert.deepEqual(events, ['write', 'resume', 'other']);
});

test('dropping a waiting or an interrupted job releases its listeners and never resumes an approved action', async (t) => {
  const b = await bob(t), jobs = oneLane(b), sign = Promise.withResolvers(), words = Promise.withResolvers();
  let ran = false;
  const first = jobs.aside('Edit a file', { kind: 'pc', work: async (job, signal) => {
    await jobs.duringWait(job, signal, () => sign.promise);
    ran = true;
    return 'Done.';
  } });
  jobs.think = () => words.promise;
  const writer = jobs.aside('Draft a letter'), waiting = jobs.aside('Write a toast');
  sign.resolve();
  await until(() => first.resume);
  jobs.drop(waiting.id);
  jobs.drop(first.id);
  words.resolve('Written.');
  assert.equal(await waiting.over, null);
  assert.equal(await first.over, null);
  await writer.over;
  assert.equal(ran, false);
  assert.equal(jobs.going, 0);
});

test('a paused helper lends its place at a checkpoint, never in the middle of a paid request', async (t) => {
  const b = await bob(t), jobs = oneLane(b), firstReply = Promise.withResolvers(), secondReply = Promise.withResolvers();
  const events = [];
  const first = jobs.aside('Edit the guide', { work: async (job, signal) => {
    await firstReply.promise;
    await jobs.hold(job, signal);
    events.push('continued');
    return 'Updated.';
  } });
  jobs.think = () => (events.push('second'), secondReply.promise);
  jobs.pause(first.id);
  const second = jobs.aside('Write a poem');
  assert.deepEqual(events, []);
  firstReply.resolve();
  await until(() => first.parked);
  jobs.pause(first.id, false);
  await until(() => first.resume);
  assert.deepEqual(events, ['second']);
  secondReply.resolve('Ready.');
  await Promise.all([first.over, second.over]);
  assert.deepEqual(events, ['second', 'continued']);
});

test('queued work runs in its own review context, without storing it on the job', async (t) => {
  const b = await bob(t), jobs = oneLane(b), storage = new AsyncLocalStorage(), gate = Promise.withResolvers();
  const review = b.talk.review = { current: () => storage.getStore(), run: (scope, fn) => storage.run(scope, fn) };
  const seen = [], scope = { review: true };
  const work = async () => (seen.push(storage.getStore()), 'All set.');
  const first = jobs.aside('Sort photos', { work: () => gate.promise });
  const next = review.run(scope, () => jobs.aside('Rename files', { work }));
  const last = jobs.aside('Find prices', { work });
  gate.resolve('Done.');
  await Promise.all([first.over, next.over, last.over]);
  assert.deepEqual(seen, [scope, undefined]);
  assert.doesNotMatch(JSON.stringify(next), /"review"/);
});

test('declining a background disk preview stops the entire batch without rerunning it', async (t) => {
  const b = await bob(t);
  let asked = 0, writes = 0;
  b.ctx.parts.undo = { inside: {
    beside: () => ({ job: { steps: [] }, run: (fn) => fn(), over() {} }),
    diskOf: () => ({ plan: async () => ({ count: 11, run: async () => (writes++, 'Changed.') }) }),
  } };
  b.ctx.parts.review = { disk: async () => {
    asked++;
    throw Object.assign(new Error('Cancelled in preview.'), { cancelled: true });
  } };
  b.answers.push({ re: /./, replies: ['disk rename *.txt => File {nn}\ndisk rename *.txt => Other {nn}\ndone All set.'] });
  const job = b.crew.start({ kind: 'pc', text: 'Rename files' });
  await job.over;
  assert.deepEqual([asked, writes, b.asides.length, job.ended], [1, 0, 1, 'failed']);
});

test('concurrent duplicate model requests use one lane but distinct files stay distinct', async (t) => {
  const b = await bob(t), jobs = oneLane(b), gate = Promise.withResolvers();
  jobs.think = () => gate.promise;
  const first = jobs.aside('Research volcanic rocks', { own: true });
  assert.equal(jobs.aside('Please research volcanic rocks.', { own: true }), first);
  const a = jobs.aside('Read draft-1.txt'), other = jobs.aside('Read draft+1.txt');
  assert.notEqual(a, other);
  gate.resolve('Done.');
  await Promise.all([first.over, a.over, other.over]);
  assert.ok(clash({ text: 'Edit report.pdf' }, { text: 'Rename “report.pdf”' }));
  assert.ok(clash({ text: 'Sort Downloads' }, { kind: 'web', text: 'Download report.pdf' }));
});

test('an independent draft sends no prior chat or web tools, research keeps search, and follow-ups keep relevant context', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  b.agent.remember('user', 'Unrelated earlier conversation');
  b.answers.push({ re: /./, replies: ['A poem.\n\nRoses.', 'A report.\n\nHere it is.', 'A new one.\n\nRoses.'] });
  for (const text of ['Write a poem about the sea', 'Research prices of train tickets', 'Rewrite that poem']) await jobs.aside(text).over;
  const [draft, research, rewrite] = b.asides;
  assert.equal(draft.tools, undefined);
  assert.doesNotMatch(JSON.stringify(draft.input), /Unrelated earlier/);
  assert.equal(research.tools[0].type, 'web_search');
  assert.match(JSON.stringify(rewrite.input), /Unrelated earlier/);
});

test('a helper does not close a single-instance window that was open before the job', async () => {
  const desk = new Desk([{ title: 'Notes', items: [{ type: 50004, name: 'Text' }] }]);
  desk.open = async () => desk.windows()[0];
  const hand = new Hand({ desk, ask: async () => '' });
  await hand.do_open({ target: 'Notes' });
  await assert.rejects(hand.do_close(), /not opened by you/);
  assert.equal(desk.windows().length, 1);
});

test('a foreground transfer carries ownership and the original preview before submission starts', async (t) => {
  const b = await bob(t), { jobs } = b.talk, storage = new AsyncLocalStorage();
  const context = { review: true }, seen = [];
  b.talk.review = { current: () => storage.getStore(), run: (scope, fn) => storage.run(scope, fn) };
  b.talk.workspace = { transfer: (from, next) => seen.push(['transfer', from.title, next.id]) };
  b.talk.submit = async () => seen.push(['submit', storage.getStore(), jobs.starting.id]);
  const job = storage.run(context, () => jobs.aside('Check the chart', { work: async () => 'SCREEN' }));
  await job.over;
  await until(() => seen.length === 2);
  assert.deepEqual(seen, [['transfer', job.title, seen[0][2]], ['submit', context, seen[0][2]]]);
});

test('a fresh app window is marked unsafe for cleanup before the first edit', async () => {
  const desk = new Desk(), seen = [];
  desk.programs.Editor = { title: 'Notes', items: [{ type: 50004, name: 'Text' }] };
  const open = desk.open.bind(desk);
  desk.open = async (name) => ({ ...await open(name), freshApp: true });
  const hand = new Hand({ desk, ask: async () => '', on: { opened: (w, name) => {
    seen.push([name, w.id]);
    return () => seen.push('edited');
  } } });
  await hand.do_open({ target: 'Editor' });
  assert.deepEqual(seen, [['Editor', 1]]);
  hand.ahead = 'fill';
  await hand.do_fill({ n: 1, text: 'A note' });
  assert.deepEqual(seen, [['Editor', 1], 'edited']);
});

test('image-heavy sessions retain the current picture and notes without repeating identical frames', async () => {
  const sizes = [];
  const hand = new Hand({ desk: new Desk(), ask: async ({ input }) => {
    sizes.push(input.flatMap((m) => m.content).filter((c) => c.type === 'input_image').length);
    return 'picture';
  } });
  hand.job = 'Inspect the diagrams';
  hand.notes.push('First diagram reviewed');
  hand.fresh();
  for (let i = 0; i < 30; i++) {
    hand.pictured = 'data:image/jpeg;base64,' + Math.max(1, i);
    await hand.think('Look again');
  }
  assert.deepEqual(sizes.slice(0, 3), [1, 1, 2]);
  assert.ok(Math.max(...sizes) < 22);
  assert.match(JSON.stringify(hand.input), /First diagram reviewed/);
  assert.match(JSON.stringify(hand.input), /base64,29/);
});

test('a routine request cannot launch a shell by name or through Start, while explicit shell work still reaches the normal approval checks', async (t) => {
  const b = await bob(t);
  for (const target of ['cmd', 'Windows PowerShell', 'PowerShell.exe -NoProfile', 'Windows Terminal', 'pwsh', 'Command Prompt']) {
    await assert.rejects(b.agent.execute({ op: 'open', target }, {}), /No terminal/);
    assert.throws(() => preferApp({ op: 'type', text: target }, 'Sort downloads', { title: 'Run' }), /No terminal/);
    assert.doesNotThrow(() => preferApp({ op: 'open', target }, 'Open the terminal'));
  }
  assert.throws(() => preferApp({ op: 'open', target: 'cmd' }, 'Do this without the command prompt'), /No terminal/);
  assert.doesNotThrow(() => preferApp({ op: 'type', text: 'PowerShell' }, 'Type this', { title: 'Notepad' }));
  assert.deepEqual(b.log.filter((line) => line.startsWith('launch')), []);
});
