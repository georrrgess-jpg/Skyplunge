'use strict';
// Quiet until an hour: Windows and he himself are silent, what they have set still comes, and afterwards all is as it was.
const test = require('node:test'), assert = require('node:assert/strict');
const { day } = require('./helpful-rig');
const { wanted } = require('../src/main/pc/hush');

const now = new Date(2027, 2, 12, 15, 0).getTime(), at = (h, m = 0) => new Date(2027, 2, 12, h, m).getTime();
const W = (s, o) => wanted(s, { now, ...o });

test('which sentences want quiet, and until when', () => {
  for (const [s, until] of [
    ['Don’t disturb me until six.', at(18)], ['Do not disturb until 6', at(18)], ['Be quiet until six', at(18)], ['No messages until six, please.', at(18)], ['silence notifications for an hour', at(16)],
    ['I need to focus until five, no interruptions', at(17)], ['Bob, please don’t disturb me for the next 45 minutes', at(15, 45)], ['until 5:30 no notifications or messages please', at(17, 30)], ['turn on do not disturb until 7 pm', at(19)],
    ['mute all notifications for two hours', at(17)], ['I’m in a meeting until four, so don’t disturb me', at(16)], ['Nobody disturb me till half past four', at(16, 30)], ['I don’t want to be disturbed for half an hour', at(15, 30)], ['peace and quiet until eight', at(20)], ['turn off my notifications until 9 tonight', at(21)],
    ['I have to concentrate. No sounds, no messages, nothing at all until six. Not from you either.', at(18)], ['I need to write. Until five nothing, no notifications, and you too.', at(17)], ['Hold my messages till five, I have to finish this', at(17)], ['leave me alone until six', at(18)],
  ]) assert.equal(W(s)?.until, until, s);
  assert.equal(W('nothing until six'), null);
  assert.equal(W('stop talking until six')?.talk, true);
  for (const s of ['be quiet', 'turn on do not disturb', 'Don’t disturb me', 'keep the cake in until six', 'quiet please', 'no meetings until six', 'wait until six', 'don’t send messages until six', 'mute the game for an hour', 'don’t disturb my wife until six', 'how do I stop notifications for an hour', 'no messages until the meeting is over', 'be quiet for 3 days', 'write “do not disturb until six” on the sign', 'delete my messages for the last hour', 'hold the door for a minute']) assert.equal(W(s), null, s);
  assert.equal(W('turn off do not disturb'), null); // nothing is running: that is the switch of Windows
  assert.deepEqual(W('turn off do not disturb', { on: true }), { over: true });
  assert.deepEqual(W('you can talk again', { on: true }), { over: true });
  assert.deepEqual(W('until when are you quiet?', { on: true }), { left: true });
});

const soon = (min) => new Date(Date.now() + min * 60e3);
async function rig(t, flips, was = false, answer = (to) => ({ was: flips.length > 1 ? !to : was, now: to })) {
  const b = await day(t, { bare: true });
  b.ctx.isWin = true;
  b.ctx.parts.pc.inside.settings.flip = async (key, to) => (flips.push([key, to]), answer(to));
  require('../src/main/parts/hush')(Object.assign(Object.create(b.ctx), { isWin: true })); // it has Windows here
  return b;
}

test('Windows is switched, his own remarks are only shown, reminders still come, and it ends by itself', async (t) => {
  const flips = [], b = await rig(t, flips);
  const { title } = b.list.add({ title: 'Call the bank', when: { type: 'at', at: soon(20).getTime() } });
  const r = await b.tell('Don’t disturb me for the next hour');
  assert.equal(r.asked.length, 0);
  assert.match(r.said.join(' '), /^Quiet until .*no pop-ups from Windows, and nothing from me unless you ask\. “Call the bank” at .* still comes through\.$/);
  assert.ok(title);
  assert.deepEqual(flips, [['quiet', true]]);
  assert.equal(b.talk.jobs.inCall(), true);
  assert.match((await b.tell('until when are you quiet?')).said.join(' '), /^Quiet until/);
  const over = await b.tell('You can talk again');
  assert.match(over.said.join(' '), /the quiet is over\.$/);
  assert.deepEqual(flips, [['quiet', true], ['quiet', false]]);
  assert.equal(b.talk.jobs.inCall(), false);
  assert.deepEqual(b.ctx.settings.get('quietUntil'), {});
});

test('what was on before stays on, and what could not be switched is said', async (t) => {
  const on = [], b = await rig(t, on, true);
  await b.tell('no notifications for an hour');
  await b.tell('end the quiet time');
  assert.deepEqual(on, [['quiet', true]]);
  const c = await rig(t, [], false, () => ({ open: true }));
  assert.match((await c.tell('no notifications for an hour')).said.join(' '), /I’ll be quiet until .* I couldn’t switch off; the page for it is open/);
});

test('after the time, and after a restart, all is as before', async (t) => {
  const flips = [], b = await day(t, { bare: true }), said = [];
  b.talk.on('caption', (c) => said.push(c.text));
  b.ctx.settings.set({ quietUntil: { until: Date.now() - 1000, windows: true } });
  b.ctx.parts.pc.inside.settings.flip = async (key, to) => (flips.push([key, to]), { was: true, now: to });
  require('../src/main/parts/hush')(Object.assign(Object.create(b.ctx), { isWin: true }), { times: { start: 10, again: 20 } });
  for (let i = 0; i < 60 && !flips.length; i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual(flips, [['quiet', false]]);
  assert.deepEqual(b.ctx.settings.get('quietUntil'), {});
  assert.match(said.join(' '), /the quiet is over/);
});
