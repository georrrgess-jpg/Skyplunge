'use strict';
// A named program can be the thing to open or the place to save a task.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { whole } = require('./whole');
const { understand } = require('../src/main/tasks/phrases');

const search = 'Create a task to open Windows Search every 5 minutes';
const budget = 0.10;

test('a scheduled task to open a program means the same as a task that opens it', async (t) => {
  const b = await whole(t);
  const c = { ...b.skill.context(), now: new Date(2026, 11, 22, 10, 17).getTime() };
  for (const words of [
    search,
    'Make a task for tomorrow at 3 PM to open the Windows Search box',
    'Every weekday at 8, create a task to open Windows Search',
    'Set up a task to open Windows Run every hour',
    'Please create a daily task to open File Explorer',
    'Schedule a task to open Windows Settings in 10 minutes',
    'Add a task to open Microsoft Word at 8 tomorrow',
    'Create a task to open Spotify every hour',
  ]) {
    const result = understand(words, c);
    assert.ok(result?.tasks?.[0]?.when && result.tasks[0].prompt, words);
    assert.deepEqual(result, understand(words.replace('to open', 'that opens'), c), words);
  }
});

test('destinations, household windows, unclear times and extra instructions stay out of the shortcut', async (t) => {
  const c = (await whole(t)).skill.context();
  for (const words of [
    'Create a task to open Windows Search',
    'Create a task to open Windows Search later',
    'Create a task to open Windows Search in a bit',
    'Create a task to open Windows Search every 5 minutes every 10 minutes',
    'Create a task to open Windows Search every 5 minutes at noon',
    'Create a task to open the windows every morning',
    'Create a task to open this page every 5 minutes',
    'Add a task to my Windows calendar every morning',
    'Create a task in Excel to open Windows Search every 5 minutes',
    'Create a task to open Windows Search in Jira every 5 minutes',
    'Create a task to open Windows Search and press Enter every 5 minutes',
    'Create a task to open Windows Search every 5 minutes and paste my clipboard',
    'Create a task to open Windows Search or Word every 5 minutes',
    'Create a task to open Windows Search every 5 minutes if I ask first',
    '"' + search + '"',
  ]) assert.equal(understand(words, c), null, words);
});

test('personal tasks, list items and quoted names stay reminders or to-dos', async (t) => {
  const c = (await whole(t)).skill.context();
  for (const words of [
    'Create a task for me to open Windows Search every 5 minutes',
    'Remind me to open Windows Search every 5 minutes',
    'Add open Windows Search to my list',
    'Add a task to open Windows Search to my list every 5 minutes',
    'Create a task called "Open Windows Search" every 5 minutes',
    'Create a task to "open Windows Search" every 5 minutes',
    'Create a to-do to open Spotify tomorrow',
    'Create a task to buy milk',
  ]) assert.equal(understand(words, c)?.tasks?.[0]?.prompt, '', words);
});

test('the same words from a page cannot schedule the shortcut', async (t) => {
  const b = await whole(t);
  b.skill.own = () => false;
  const request = b.skill.match(search, { spoken: true });
  assert.equal(request.care, 'soon');
  await request.run();
  assert.deepEqual([b.list.open(), b.log], [[], []]);
});

async function due(b, task) {
  const signal = AbortSignal.timeout(5000);
  b.runner.due(task, Date.now());
  while (b.runner.current) await once(b.runner, 'change', { signal });
}

test('Windows Search stays local at the daily limit and still needs action approval', async (t) => {
  const b = await whole(t, { budget, approval: 'always' });
  await b.talk.start({ voice: false });
  b.runner.ANNOUNCE_MS = 0;
  b.list.spend(budget);
  await b.talk.submit(search);
  const [task] = b.list.open();
  assert.deepEqual([task.prompt, task.when.ms, task.localOnly], ['open Windows Search', 300000, true]);
  assert.equal(b.skill.asked, null);
  assert.deepEqual(b.log, []);
  let allow = false;
  b.talk.on('approval', (a) => a && setImmediate(() => b.agent.answer(allow, '', a.id)));
  await due(b, task);
  assert.deepEqual([task.last.how, b.log], ['failed', []]);
  allow = true;
  await due(b, task);
  assert.deepEqual([task.last.how, task.last.usd, b.log], ['done', 0, ['key win+s']]);
  assert.equal(b.questions.length, 2);
  assert.deepEqual([b.list.spentToday(), b.requests, b.asides], [budget, [], []]);
});

test('a named installed app opens only when its task is due', async (t) => {
  const b = await whole(t, { budget });
  await b.talk.start({ voice: false });
  b.runner.ANNOUNCE_MS = 0;
  b.apps.find = (name) => /^excel$/i.test(name) ? { name: 'Excel' } : null;
  await b.talk.submit('Set up a task to open Excel every 5 minutes');
  const [task] = b.list.open();
  assert.equal(task.localOnly, true);
  assert.deepEqual(b.log, []);
  await due(b, task);
  assert.deepEqual([task.last.how, b.log, b.requests], ['done', ['launch Excel'], []]);
});

test('a frequent app task that would need the model still asks first and respects the daily limit', async (t) => {
  const b = await whole(t, { budget });
  await b.talk.start({ voice: false });
  const request = 'Create a task to open Excel every 5 minutes';
  await b.talk.submit(request);
  assert.equal(b.skill.asked?.ask, 'sure');
  assert.equal(b.list.open().length, 0);
  await b.talk.submit('no');
  assert.equal(b.list.open().length, 0);
  await b.talk.submit(request);
  await b.talk.submit('yes');
  const [task] = b.list.open();
  assert.equal(task.prompt, 'open Excel');
  assert.ok(!task.localOnly);
  b.list.spend(budget);
  await due(b, task);
  assert.deepEqual([task.last.how, b.log, b.requests, b.asides], ['limit', [], [], []]);
});
