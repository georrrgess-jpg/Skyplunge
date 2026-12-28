'use strict';
// Bob waits for something, and they have done it: he goes on by himself, and nothing is done twice.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { desk, thing, sleep, started } = require('./notice-world');

/** A mail that is ready, with what pressing Send leads to. */
function letter(d, { after = () => d.world.page(1, 'Inbox - Mail', { headings: [{ name: 'Inbox' }] }), ...more } = {}) {
  const sent = [];
  d.world.open(1, 'New message - Mail', { items: [
    thing('field', 'Message', 300, 200),
    thing('button', 'Send', 100, 100, { does: (who) => { sent.push(who); after(who); }, ...more }),
    thing('button', 'Attach', 300, 100),
  ] });
  return sent;
}
const asks = async (d, text, ...replies) => {
  d.talk.active = true;
  d.script.push(...replies.map((r) => ({ text: r })));
  d.agent.send(text);
  assert.ok(await d.until(() => d.agent.approval), 'he asks first');
  await sleep(60);
};
const told = (d) => JSON.stringify(d.requests.at(-1).input.filter((i) => i.role !== 'developer'));

test('they press Send while he asks whether to: it is done once, by them, and he goes on within a second', async (t) => {
  const d = await desk(t), sent = letter(d), ticks = [];
  await started();
  d.agent.on('caption', (c) => c.noticed && ticks.push(c.text));
  await asks(d, 'send this mail', 'press Send\npress Inbox\n', 'done It’s sent.\n');
  await d.person.click('Send');
  const at = Date.now();
  assert.ok(await d.until(() => !d.agent.approval, 1000), 'the question is taken back');
  assert.ok(Date.now() - at < 1000);
  await d.idle();
  assert.deepEqual(sent, ['person'], 'nobody else pressed it');
  assert.ok(d.captions.includes('You’ve sent it yourself. Going on.'), d.captions.join(' | '));
  assert.deepEqual(ticks, ['You’ve sent it yourself. Going on.'], 'with a tick on the bar');
  assert.match(told(d), /pressed “Send” themselves, and it worked/);
});

/** What listens to Windows in a thread of its own, played here: see src/main/notice/events-worker.js. */
const listener = () => {
  const made = [], make = () => {
    const w = Object.assign(new EventEmitter(), { postMessage() {}, unref() {} });
    made.push(w);
    setImmediate(() => w.emit('message', [{ what: 'ready' }]));
    return w;
  };
  return { make, tell: (...list) => made.at(-1).emit('message', list) };
};

test('the PC is held up, and he hears of their press only once it has turned the page: it counts all the same, once', async (t) => {
  const { make, tell } = listener(), d = await desk(t, { notice: { make } }), sent = letter(d);
  await started();
  await asks(d, 'send this mail', 'press Send\npress Inbox\n', 'done It’s sent.\n');
  const at = Date.now() - 10;
  sent.push('person');
  d.world.page(1, 'Inbox - Mail', { headings: [{ name: 'Inbox' }] });
  d.input.emit('user', { x: 100, y: 100, pressed: true, button: true }); // the main thread looks at last, and sees another page
  tell({ what: 'title', id: 1 });
  tell({ what: 'press', id: 1, title: 'New message - Mail', x: 100, y: 100, at });
  assert.ok(await d.until(() => !d.agent.approval, 1500), 'the question is taken back');
  await d.idle();
  assert.deepEqual(sent, ['person']);
  assert.equal(d.captions.filter((c) => c === 'You’ve sent it yourself. Going on.').length, 1, d.captions.join(' | '));
});

test('a press of his own that Windows tells of is none of theirs, and neither is one in their window on the other monitor', async (t) => {
  const { make, tell } = listener(), d = await desk(t, { notice: { make } }), sent = letter(d);
  await started();
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  const press = () => tell({ what: 'press', id: 1, title: 'New message - Mail', x: 100, y: 100, at: Date.now() });
  d.input.injectedAt = Date.now();
  press();
  d.input.injectedAt = 0;
  d.input.share = { active: true, isHis: () => false, displayAt: () => 2 };
  press();
  d.input.share = null;
  d.world.page(1, 'Inbox - Mail', { headings: [{ name: 'Inbox' }] });
  await sleep(700);
  assert.ok(d.agent.approval, 'the question is still open');
  d.agent.answer(false);
  await d.idle();
  assert.deepEqual(sent, []);
});

test('a press on anything else is no yes, and neither is one on the same spot of another window', async (t) => {
  const d = await desk(t), sent = letter(d);
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await d.person.click('Attach');
  d.person.at(500, 400);
  await sleep(700);
  assert.ok(d.agent.approval, 'the question is still open');
  d.world.open(2, 'Notes', { items: [thing('button', 'Bold', 100, 100, { does: () => d.world.page(2, 'Notes, bold') })] }, { exe: 'notepad' });
  await d.person.click('Bold');
  await sleep(700);
  assert.ok(d.agent.approval, 'and still');
  assert.deepEqual(sent, []);
  d.agent.answer(false);
  await d.idle();
  assert.deepEqual(sent, [], 'and it was never sent');
});

test('a press on the same spot in another tab of the window is no yes', async (t) => {
  const d = await desk(t), sent = letter(d);
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await sleep(200);
  d.world.page(1, 'News of today - Paper', { items: [thing('link', 'Weather', 100, 100, { does: () => d.world.page(1, 'Weather - Paper') })] });
  await d.person.click('Weather');
  await sleep(700);
  assert.ok(d.agent.approval, 'the question is still open');
  assert.ok(!d.captions.some((c) => /sent it yourself/.test(c)), d.captions.join(' | '));
  d.agent.answer(false);
  await d.idle();
  assert.deepEqual(sent, []);
});

test('he asks with words of his own, and they press the button: his step is left out and the rest runs', async (t) => {
  const d = await desk(t), sent = letter(d, { after: () => d.world.page(1, 'Inbox - Mail', { items: [thing('button', 'Refresh', 700, 100, { does: (who) => d.log.push(`refresh ${who}`) })] }) });
  await asks(d, 'send this mail', 'confirm Send this mail to Dana?\npress Send\npress Refresh\ndone Sent.\n');
  await d.person.click('Send');
  await d.idle();
  assert.deepEqual(sent, ['person']);
  assert.ok(d.log.includes('refresh bob'), 'what comes after it is his again');
});

test('a yes to one thing is none to another: their press leaves nothing allowed behind', async (t) => {
  const d = await desk(t);
  letter(d, { after: () => d.world.page(1, 'Inbox - Mail', { items: [thing('button', 'Delete', 700, 100, { does: () => d.log.push('deleted') })] }) });
  await asks(d, 'send this mail and delete the old one', 'confirm Send this mail to Dana?\npress Send\npress Delete\n', 'done ok\n');
  await d.person.click('Send');
  assert.ok(await d.until(() => /Delete/.test(d.agent.approval?.question || '')), 'deleting is a question of its own');
  assert.ok(!d.log.includes('deleted'));
  d.agent.answer(false);
  await d.idle();
  assert.ok(!d.log.includes('deleted'));
});

test('Windows or the page asks them once more: he waits until that is answered too', async (t) => {
  const d = await desk(t);
  letter(d, { after: () => d.world.box(1, 9, 'Mail', { notes: [{ name: 'Send without a subject?' }], items: [thing('button', 'Yes', 420, 260, { does: () => { d.world.close(9); d.world.page(1, 'Inbox - Mail'); } })] }) });
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await d.person.click('Send');
  await sleep(900);
  assert.ok(d.agent.approval, 'it is not done yet');
  await d.person.click('Yes');
  assert.ok(await d.until(() => !d.agent.approval, 1500));
  await d.idle();
  assert.match(told(d), /pressed “Send” themselves/);
});

test('nothing shows that it went through: one short question, and a yes to that presses nothing', async (t) => {
  const d = await desk(t), sent = letter(d, { after() {} });
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await d.person.click('Send');
  assert.ok(await d.until(() => /go through\?/.test(d.agent.approval?.question || ''), 3000), d.agent.approval?.question);
  d.agent.answer(true);
  await d.idle();
  assert.deepEqual(sent, ['person']);
  assert.match(told(d), /pressed “Send” themselves/);
});

test('it did not go through after all: he asks his question again', async (t) => {
  const d = await desk(t), sent = letter(d, { after: (who) => who === 'bob' && d.world.page(1, 'Inbox - Mail') });
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await d.person.click('Send');
  assert.ok(await d.until(() => /go through\?/.test(d.agent.approval?.question || ''), 3000));
  d.agent.answer(false);
  assert.ok(await d.until(() => /Send/.test(d.agent.approval?.question || '') && !/go through/.test(d.agent.approval.question)), 'the first question stands again');
  d.agent.answer(true);
  await d.idle();
  assert.deepEqual(sent, ['person', 'bob']);
});

test('the window says that it failed: he does not call it done, and does not press it again either', async (t) => {
  const d = await desk(t), sent = letter(d, { after: () => d.world.page(1, 'Message not sent - Mail', { notes: [{ name: 'Your message could not be sent. Check the address.' }] }) });
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  await d.person.click('Send');
  await d.idle();
  assert.deepEqual(sent, ['person']);
  assert.match(told(d), /could not be sent/);
  assert.ok(!d.captions.some((c) => /sent it yourself/.test(c)));
});

test('the keyboard counts as well: Enter on the button, or the shortcut that sends', async (t) => {
  for (const [keys, focus] of [[['enter'], thing('button', 'Send', 100, 100)], [['ctrl', 'enter'], thing('field', 'Message', 300, 200)]]) {
    const d = await desk(t), sent = letter(d);
    await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
    d.person.focus = focus;
    await d.person.key(keys, () => { sent.push('keys'); d.world.page(1, 'Inbox - Mail'); });
    assert.ok(await d.until(() => !d.agent.approval, 1500), keys.join('+'));
    await d.idle();
    assert.deepEqual(sent, ['keys']);
  }
  const d = await desk(t);
  letter(d);
  await asks(d, 'send this mail', 'press Send\n', 'done ok\n');
  d.person.focus = thing('field', 'Message', 300, 200);
  await d.person.key(['enter'], () => d.world.page(1, 'New message, 2 lines - Mail', { items: [thing('button', 'Send', 100, 100)] }));
  await sleep(700);
  assert.ok(d.agent.approval, 'a new line in the text is no press of Send');
  d.agent.answer(false);
  await d.idle();
});

test('he says something between his question and the step, and their press still counts for that step', async (t) => {
  const d = await desk(t), sent = letter(d);
  await asks(d, 'send this mail', 'confirm Send this mail to Dana?\nsay Sending it now.\npress Send\n', 'done ok\n');
  await d.person.click('Send');
  await d.idle();
  assert.deepEqual(sent, ['person']);
  assert.equal(d.notice.hub.holds, 0);
});

test('they press before he has found out which button it is, and it counts all the same', async (t) => {
  for (const slow of [120, 400]) {
    const d = await desk(t), sent = letter(d), { outline } = d.uia;
    d.uia.outline = async (id) => (await sleep(slow), outline(id)); // a large window
    d.talk.active = true;
    d.script.push({ text: 'confirm Send this mail to Dana?\npress Send\n' }, { text: 'done ok\n' });
    d.agent.send('send this mail');
    assert.ok(await d.until(() => d.agent.approval));
    await d.person.click('Send', { takes: 10 }); // in the same moment
    assert.ok(await d.until(() => !d.agent.approval, 3000), `the question is taken back, ${slow}`);
    await d.idle();
    assert.deepEqual(sent, ['person'], slow);
  }
});

test('the Delete of another row is no press of the one he asks about, however quick they are', async (t) => {
  const d = await desk(t), gone = [];
  const row = (name, y) => thing('button', 'Delete', 300, y, { rowLabel: name, does: () => gone.push(name) });
  d.world.open(1, 'Files', { items: [row('a.txt', 100), row('b.txt', 200)] });
  const { outline } = d.uia;
  d.uia.outline = async (id) => (await sleep(150), outline(id));
  d.talk.active = true;
  d.script.push({ text: 'confirm Delete a.txt?\nclick 300 100 | Delete\n' }, { text: 'done ok\n' });
  d.agent.send('delete a.txt');
  assert.ok(await d.until(() => d.agent.approval));
  d.person.at(300, 200);
  await sleep(700);
  assert.ok(d.agent.approval, 'the question stays');
  assert.ok(!d.captions.some((c) => /yourself/.test(c)), d.captions.join(' | '));
});

test('a second question ends the first one with a no, and a yes is for the one that stands there', async (t) => {
  const d = await desk(t), first = d.agent.askApproval('Send the letter?'), old = d.agent.approval.id, second = d.agent.askApproval('Close the tab?');
  assert.equal((await Promise.race([first, sleep(200).then(() => ({ yes: 'nobody knows' }))])).yes, false);
  d.agent.answer(true, '', old); // a press on the card that is gone
  assert.equal(d.agent.approval?.question, 'Close the tab?');
  d.agent.answer(true);
  assert.equal((await second).yes, true);
});
