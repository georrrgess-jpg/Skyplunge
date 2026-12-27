'use strict';
// "That finished task is still in your HUD": he knows what stands on his own bar and what the pointer is on, although
// his pictures of the screen leave him out, and takes it away.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const pack = require('../src/main/packs/features');

async function bar(t, { jobs = [], under = '', on = false, answer = '' } = {}) {
  const heard = {}, island = { isDestroyed: () => false, getBounds: () => ({ x: 600, y: 0, width: 620, height: 560 }), setBounds() {}, webContents: {} };
  const b = await everyone(t, { without: ['own'] }), { ctx } = b;
  Object.assign(ctx, { windows: () => ({ island }), listen: (_w, channel, fn) => (heard[channel] = fn) });
  ctx.screen.getCursorScreenPoint = () => (on ? { x: 800, y: 40 } : { x: 50, y: 900 });
  const own = require('../src/main/parts/own')(ctx);
  ctx.parts.own = own;
  heard['island:rect']({ x: 0, y: 0, width: 620, height: 200 });
  const show = (more) => heard['island:shows']({ jobs, under, answer, plan: [], notes: [], question: '', at: 0, ...more });
  show();
  const said = [], lore = (text) => ctx.agent.lore.map((f) => f({ texts: [text] })).filter(Boolean).join('\n');
  ctx.talk.on('caption', (c) => said.push(c.kind));
  return { b, ctx, own, show, said, lore, say: (text) => b.route(text) };
}
const DONE = [{ id: 'job-1', title: 'Fill in my worksheet', state: 'done' }];

test('what is finished goes off the bar, however they ask', async (t) => {
  for (const text of ['Get rid of that finished task in your HUD', 'remove the completed task from your bar', 'clear your hud', 'Can you close that task that is still in your hud?', 'that task is still there', 'why is that finished task still in your HUD', 'the x button doesn\'t work', 'clear the finished job',
    'there\'s a finished task stuck in your hud', 'it\'s still in your hud', 'the task in your hud won\'t go away', 'I pressed the x and it didn\'t go away', 'you finished the task but it\'s still showing in your hud', 'get the finished task off your hud', 'get that off your hud', 'get rid of the task you just finished']) {
    const { b, say, said } = await bar(t, { jobs: DONE });
    const got = await say(text);
    assert.match(got.said || '', /off my bar now|bar is clear/, text);
    assert.ok(said.includes('clear'), text);
    b.quit();
  }
});

test('he knows what the pointer is on', async (t) => {
  const at = { jobs: DONE, under: 'the job “Fill in my worksheet”, done', on: true };
  const a = await bar(t, at);
  assert.equal((await a.say('Can you see what my cursor is on?')).said, 'That’s the job “Fill in my worksheet”, done, on my own bar.');
  assert.match((await a.say('get rid of this')).said, /off my bar now/);
  assert.match(a.lore('look at the thing under my cursor'), /“Fill in my worksheet” \(done\).*pointer is on the job “Fill in my worksheet”/s);
  assert.equal(a.lore('open spotify').includes('Your own bar'), false);
  for (const text of ['what am i pointing at', 'do you see what I\'m pointing at', 'look at what I\'m pointing at', 'what\'s under my cursor', 'what is my cursor hovering over', 'can you see this task']) assert.match((await a.say(text)).said || '', /^That’s the job/, text);
  a.show();
  assert.match((await a.say('get rid of what I\'m pointing at')).said, /off my bar now/);
  const b = await bar(t, { ...at, on: false });
  for (const text of ['get rid of this', 'what is this', 'can you see this', 'close it']) assert.ok(!/bar/.test((await b.say(text)).said || ''), text);
  assert.match((await b.say('what is on your hud')).said, /On my bar: jobs: “Fill in my worksheet” \(done\)/);
});

test('a job that hangs without anybody at it is taken off as well', async (t) => {
  const { ctx, own } = await bar(t), { jobs } = ctx.talk, lists = [];
  ctx.agent.on('jobs', (j) => lists.push(j.items.map((i) => i.title)));
  jobs.current = { id: 'job-9', title: 'Stuck', text: 'x' };
  jobs.recent = [{ id: 'job-8', title: 'Over', state: 'done' }];
  jobs.show();
  assert.deepEqual(lists.at(-1), ['Stuck', 'Over']);
  ctx.talk.dropJob('job-9');
  assert.deepEqual(lists.at(-1), ['Over']);
  jobs.current = { id: 'job-10', title: 'Stuck again', text: 'x' };
  own.sweep();
  assert.deepEqual([jobs.current, lists.at(-1)], [null, []]);
  assert.deepEqual(pack.ops.bob.parse('sweep'), { sweep: true });
});

test('the to-do list and other programs keep their own', async (t) => {
  const { say } = await bar(t);
  for (const text of ['clear the finished tasks', 'close the window', 'delete the last row', 'remove the top bar in excel', 'close this', 'take a screenshot of this', 'clear the search bar', 'hide the task bar', 'delete the text in the bar', 'delete the text in the status bar', 'hide the notifications on my display', 'what\'s in the bar', 'delete the message at the top bar']) assert.ok(!/my bar/.test((await say(text)).said || ''), text);
});

test('a list on the screen and the to-do list are not his bar, also with a finished job on it', async (t) => {
  const { say, b, show } = await bar(t, { jobs: DONE }), { store } = b.widgets.inside, bread = () => store.of('list')[0].data.items.map((i) => i.text).join();
  await say('make a shopping list with milk and bread');
  await say('take bread off the list');
  assert.equal(bread(), 'Milk');
  await say('add eggs to my to do list');
  for (const text of ['clear my finished tasks', 'remove the completed tasks', 'clear completed tasks', 'delete the item from my list', 'remove the finished tasks from my list', 'delete the last task on my list']) {
    show();
    assert.ok(!/my bar/.test((await say(text)).said || ''), text);
  }
});
