'use strict';
// "Tell me if Dana hasn't answered by Friday": a task that looks into the mail by itself and is silent once she has.
const test = require('node:test');
const assert = require('node:assert/strict');
const { day, sleep } = require('./helpful-rig');
const { understood } = require('../src/main/connect/awaits');

test('whom, and by when', () => {
  const as = (s) => { const w = understood(s); return w && [w.how, w.who, w.when, w.todo].join('|'); };
  for (const [s, want] of [
    ['Tell me if Dana hasn’t answered by Friday.', 'missing|Dana|by Friday|'], ['follow up with Dana on Monday if she doesn’t reply', 'missing|Dana|on Monday|'], ['nudge Dana on Friday if I don’t hear back', 'missing|Dana|on Friday|'], ['chase Tom on Thursday if there’s still no reply', 'missing|Tom|on Thursday|'],
    ['if I haven’t heard from Mark Olsen by Thursday, remind me', 'missing|Mark Olsen|by Thursday|'], ['remind me to call Dana if she hasn’t replied by tomorrow at noon', 'missing|Dana|by tomorrow at noon|call Dana'],
    ['Bob, let me know when dana answers', 'comes|Dana||'], ['tell me when an email from Priya arrives', 'comes|Priya||'],
    ['tell me when Dana arrives', null], ['let me know when the download is done', null], ['remind me to call Dana on Friday', null], ['has Dana answered', null], ['when Dana answers, open the budget', null],
    ['tell me if nobody has answered by Friday', null], ['tell me when my boss writes back', null], ['tell me if it hasn’t answered by noon', null],
  ]) assert.equal(as(s), want, s);
});

const DAY = 86400e3;
/** A mailbox in which Dana was written to two days ago. */
async function office(t, { mail = true, chat = false } = {}) {
  const b = await day(t), link = b.ctx.parts.connections, me = 'me@example.com', dana = { name: 'Dana Reed', address: 'dana@example.com' };
  const inbox = [], sent = [{ n: 1, date: Date.now() - 2 * DAY, subject: 'Budget for spring', to: [dana], from: { address: me }, account: { id: 'm' } }], state = { down: false, looks: 0 };
  link.has = (kind) => kind !== 'mail' || mail;
  link.mail.list = async (q) => { state.looks++; if (state.down) throw new Error('No connection'); return { mails: q.folder === 'sent' ? sent : inbox, failed: [] }; };
  if (chat) link.skill.chatting = () => true;
  const answers = (from = dana, date = Date.now()) => inbox.unshift({ n: 9, date, subject: 'Re: Budget for spring', from, to: [{ address: me }], account: { id: 'm' } });
  const { clock, list } = b.ctx.parts.tasks.inside;
  const waits = () => list.items.find((x) => x.awaits);
  const due = async (id = waits().id) => { const s = b.said.length; clock.emit('due', list.get(id), Date.now()); await sleep(80); return b.said.slice(s).map((x) => x.text); };
  return { ...b, state, answers, due, waits, list, clock };
}

test('silent when she has answered, one line and an offer when she has not', async (t) => {
  const b = await office(t), r = await b.tell('Tell me if Dana hasn’t answered by the day after tomorrow');
  assert.equal(r.asked.length, 0);
  assert.match(r.said.at(-1), /^Okay\. I’ll look .* at 5 PM and only speak up if Dana hasn’t answered\.$/);
  const { id, title, prompt, awaits } = b.waits();
  assert.deepEqual([title, prompt, awaits.address, awaits.about], ['See if Dana has answered', '', 'dana@example.com', 'budget for spring']);
  assert.match((await b.due()).at(-1), /^Dana hasn’t answered your mail “budget for spring” from \w+\. Should I draft a short nudge\?$/);
  const yes = await b.tell('yes please');
  assert.match(yes.asked[0].last, /Draft a short, friendly mail to dana@example\.com[^]*do not send it/);
  b.answers({ name: 'Dana Other', address: 'dana@elsewhere.example' }); // another Dana is not her
  assert.equal((await b.due(id)).length, 1);
  b.answers();
  assert.deepEqual(await b.due(id), []);
  assert.ok(b.list.get(id).done && b.list.get(id).last.text === 'Dana has answered');
  await b.end?.();
});

test('without a day it is looked for again and again, and said once', async (t) => {
  const b = await office(t), r = await b.tell('let me know when Dana answers');
  assert.equal(r.said.at(-1), 'Okay, I’ll tell you when Dana writes.');
  const { id, when } = b.waits();
  assert.equal(when.type, 'every');
  assert.deepEqual(await b.due(), []);
  b.state.down = true;
  assert.deepEqual(await b.due(), []);
  assert.match(b.list.get(id).last.text, /couldn’t look into your mail: No connection$/);
  b.state.down = false;
  b.answers();
  assert.deepEqual(await b.due(), ['Dana has written: “Re: Budget for spring”. Should I read it to you?']);
  assert.equal(b.list.get(id).when.type, 'at');
  b.clock.look();
  await sleep(50);
  assert.equal(b.said.filter((x) => /Dana has written/.test(x.text)).length, 1);
});

test('what is there already is said at once, and what cannot be known is said too', async (t) => {
  const b = await office(t);
  b.answers(undefined, Date.now() - 3600e3);
  assert.match((await b.tell('tell me if Dana hasn’t answered by the day after tomorrow')).said.at(-1), /^Dana has already answered, today: “Re: Budget for spring”\.$/);
  assert.ok(!b.waits());
  const none = await office(t, { mail: false }), r = await none.tell('remind me to call Dana if she hasn’t replied by the day after tomorrow');
  assert.match(r.said.at(-1), /^Your mail isn’t connected, so I can’t see whether Dana answers\. I’ll remind you .* in any case\.$/);
  assert.equal(none.list.items.find((x) => x.title === 'Call Dana').prompt, '');
  const chat = await office(t, { chat: true });
  assert.equal((await chat.tell('let me know when Dana answers')).asked.length, 1, 'with a chat in front it is about the chat');
});

test('it outlives a restart, can be deleted, and says so when the mail cannot be read on the day', async (t) => {
  const b = await office(t);
  await b.tell('remind me to call Dana if she hasn’t replied by the day after tomorrow');
  const { id } = b.waits();
  b.list.mark(id, { fails: 1 });
  assert.equal(b.list.get(id).awaits.todo, 'call Dana');
  assert.match((await b.due()).at(-1), /hasn’t answered your mail .* You wanted to call Dana\.$/);
  b.state.down = true;
  assert.match((await b.due()).at(-1), /^You wanted to know if Dana has answered by now\. I couldn’t look into your mail: No connection\.$/);
  b.list.remove(id);
  assert.ok(!b.waits());
});
