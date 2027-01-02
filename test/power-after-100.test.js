'use strict';
// Switching the computer off while Bob still makes something for them (src/main/pc/after.js, parts/pc.js, crew/remarks.js): the
// question names it, "when it's finished" is an answer and "now" is one as well, and what fails leaves the computer on.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');
const { sleep } = require('./rig');
const over = require('../src/main/pc/after');

/** With the part for the PC, whose grace is over at once. */
async function desk(t) {
  const b = await bob(t), did = [];
  Object.assign(b.ctx, { pc: { power: async (k) => (did.push(k), true), getVolume: () => null }, graceMs: 5, awayMs: 5, electron: {} });
  b.ctx.parts.pc = require('../src/main/parts/pc')(b.ctx);
  const open = (title, kind = 'craft') => { const end = {}; end.job = b.talk.jobs.aside(`Make the ${title}`, { title, kind, work: (_j, signal) => new Promise((yes, no) => { end.done = () => yes('There it is.'); end.fail = () => no(new Error('Blender has crashed')); signal.addEventListener('abort', () => no(new Error('stopped'))); }) }); return end; };
  return { ...b, did, work: open, says: (text) => b.talk.submit(text, { direct: 'typed' }) };
}

test('the words of an answer: when it is finished, now, or anything else', () => {
  for (const t of ['when it’s finished', 'No, when it’s done.', 'after that', 'wait for it', 'let it finish first', 'Yes, but only when the film is done', 'not until it’s ready', 'finish the film first', 'afterwards']) assert.equal(over.reply(t), 'after', t);
  for (const t of ['Now!', 'I said now', 'just do it, now', 'shut it down anyway', 'never mind the film', 'the film doesn’t matter']) assert.equal(over.reply(t), 'now', t);
  for (const t of ['yes', 'no', 'what film?', 'when is it finished?', 'don’t', 'how long until it’s done?']) assert.equal(over.reply(t), null, t);
});

test('the question names what is still under way, and “when it’s finished” shuts down after that without a second question', async (t) => {
  const b = await desk(t), film = b.work('Holiday film');
  await sleep(20);
  const asked = b.says('Shut down the computer');
  await until(() => b.agent.approval);
  assert.match(b.agent.approval.question, /“Holiday film” is still under way.*cut off.*when it’s finished.*unsaved work/);
  await b.says('When it’s finished');
  await asked;
  await until(() => b.captions.some((c) => /as soon as “Holiday film” is finished/.test(c)));
  await sleep(30);
  assert.deepEqual(b.did, []);
  film.done();
  await until(() => b.did.length);
  assert.deepEqual(b.did, ['off']);
  assert.ok(!b.agent.approval);
});

test('“now” is obeyed, and with nothing under way the question is the usual one', async (t) => {
  const b = await desk(t);
  b.work('Holiday film');
  await sleep(20);
  const asked = b.says('Put the computer to sleep');
  await until(() => b.agent.approval);
  assert.match(b.agent.approval.question, /stands still meanwhile/);
  await b.says('I said now');
  await asked;
  await until(() => b.did.length);
  assert.deepEqual(b.did, ['sleep']);
  b.talk.jobs.clear();
  const plain = b.says('Shut down the computer');
  await until(() => b.agent.approval);
  assert.equal(b.agent.approval.question, 'Shut down the computer? A program with unsaved work will ask you about it first.');
  await b.says('no');
  await plain;
  assert.deepEqual(b.did, ['sleep']);
});

test('“when the film is done” in the wish itself is asked at once, and a film that fails leaves the computer on', async (t) => {
  const b = await desk(t), film = b.work('Holiday film');
  await sleep(20);
  const asked = b.says('Shut the computer down when the film is done');
  await until(() => b.agent.approval);
  assert.match(b.agent.approval.question, /as soon as “Holiday film” is finished\?/);
  b.agent.answer(true);
  await asked;
  await until(() => b.captions.some((c) => /I leave the computer on/.test(c)));
  film.fail();
  await until(() => b.captions.some((c) => /couldn’t finish|didn’t finish|crashed/i.test(c)));
  await sleep(50);
  assert.deepEqual(b.did, []);
  assert.match(b.captions.at(-1), /Shut down the computer|computer/i);
});
