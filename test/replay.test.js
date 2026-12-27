'use strict';
// The rig uses an isolated home, pretend windows and scripted replies.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');

async function ready(t, options) {
  const r = rig(t, options);
  await r.talk.start();
  r.talk.on('approval', (a) => { if (a) setImmediate(() => r.agent.answer(true)); });
  r.run = async (wish, ...replies) => {
    r.script.push(...[...replies, 'done ok'].map((reply) => ({ text: reply + '\n' })));
    r.agent.send(wish);
    await r.idle();
  };
  r.report = () => JSON.stringify(r.requests.map((q) => q.input.filter((i) => i.role !== 'developer')));
  return r;
}

test('a quiet download cannot run again across replies, including by another method or an else', async (t) => {
  const r = await ready(t);
  r.uia.buttons.Download = { type: 50000, x: 25, y: 34 };
  await r.run('get the file', 'press Download', 'wait 20\nclick 27 33 | Download button\nelse key enter\nkey f5', 'press Download');
  assert.deepEqual(r.log, ['click 25']);
  assert.match(r.report(), /duplicate download.*Check Downloads/);
  assert.deepEqual(r.agent.ledger.lines.filter((l) => /^(press|click|key)/.test(l)), ['press Download']);
});

test('send, payment and submit replays stop before another approval or key, even in one key sequence', async (t) => {
  for (const name of ['Send', 'Place your order', 'Submit']) {
    const r = await ready(t);
    r.uia.name = name;
    await r.run('do this once', 'key tab enter space', 'click 50 20 button');
    assert.deepEqual(r.log, ['key tab', 'key enter'], name);
    assert.equal(r.questions.length, 1);
    assert.match(r.report(), /duplicate (send|purchase|submit)/);
  }
});

test('an approved send cannot be replayed via shortcut or with another generic confirm', async (t) => {
  const r = await ready(t);
  await r.run('send this', 'confirm Send this?\nclick 30 50 Send', 'key ctrl+enter', 'confirm Continue?\nclick 30 50 Send');
  assert.deepEqual(r.log, ['click 30']);
  assert.deepEqual(r.questions.map((a) => a.question), ['Send this?', 'Continue?']);
  assert.equal(r.agent.granted, false);
});

test('specific consent for another send permits one extra activation, never a third one on the same line', async (t) => {
  const r = await ready(t);
  await r.run('send this', 'key ctrl+enter', 'confirm Send it again?\nkey ctrl+enter ctrl+enter');
  assert.deepEqual(r.log, ['key ctrl+enter', 'key ctrl+enter']);
  assert.equal(r.questions.length, 2);
  assert.match(r.report(), /duplicate send/);
});

test('a changed addressee distinguishes two identical bodies, including when the same input runs again', async (t) => {
  const r = await ready(t);
  const { button } = require('../src/main/replay');
  const send = () => button(r.agent, { op: 'click', label: 'Send' }, { x: 10, y: 10 })();
  for (const address of ['A', 'B']) {
    r.agent.ledger.did({}, 'set To: ' + address);
    r.agent.ledger.did({}, 'type The same body');
    send();
  }
  assert.throws(send, /duplicate send/);
  assert.doesNotMatch(JSON.stringify(r.agent.kept().ledger.effects), /The same body|set To/);
});

test('new text goes out, but a replay of the same message is blocked even after Enter cleared the typing buffer', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  await r.run('post these', 'type First\nkey enter\ntype Second\nkey enter', 'type Second\nkey enter');
  assert.equal(r.log.filter((s) => s === 'key enter').length, 2);
  assert.equal(r.questions.length, 2);
  assert.match(r.report(), /duplicate send/);
});

test('a different row, page or request may use a button of the same name', async (t) => {
  const r = await ready(t);
  r.input.onKey = () => { r.input.title = 'Another page'; };
  await r.run('get both reports', 'click 50 20 Download\nclick 50 80 Download\nkey f5\nclick 50 20 Download');
  await r.run('get the report again', 'click 50 20 Download');
  assert.deepEqual(r.log, ['click 50', 'click 50', 'key f5', 'click 50', 'click 50']);
});

test('ordinary navigation, editing, download settings and search are repeatable', async (t) => {
  const r = await ready(t);
  await r.run('navigate', 'key enter enter space space\nclick 3 8 Download settings\nclick 3 8 Download settings\nclick 3 8 Submit search\nclick 3 8 Submit search\nclick 9 7 Next\nclick 9 7 Next');
  assert.equal(r.log.length, 10);
  assert.equal(r.questions.length, 0);
});

test('an explicit count has a limit and leaves normal approvals in place', async (t) => {
  const r = await ready(t);
  await r.run('please send it twice', 'click 5 5 Send\nclick 5 5 Send\nclick 5 5 Send');
  assert.deepEqual(r.log, ['click 5', 'click 5']);
  assert.equal(r.questions.length, 2);
  assert.match(r.report(), /duplicate send/);
});

test('an intentional repeat keeps its counted approval, but replaying the whole block stops', async (t) => {
  const r = await ready(t);
  const block = 'repeat 3\nclick 5 5 Send\nend';
  await r.run('post one for each item', block, block);
  assert.deepEqual(r.log, ['click 5', 'click 5', 'click 5']);
  assert.equal(r.questions.length, 1);
  assert.match(r.questions[0].question, /3 times/);
  assert.match(r.report(), /duplicate send/);
});

test('a repeat count for an unrelated action does not allow a second purchase', async (t) => {
  const r = await ready(t, { approval: 'never' });
  await r.run('press Next twice and buy the item', 'double 5 5 Buy now', 'click 5 5 Buy now\nclick 5 5 Buy now');
  assert.deepEqual(r.log, ['click 5']);
  assert.match(r.report(), /double click could do this twice/);
  assert.match(r.report(), /duplicate purchase/);
});

test('a checked download stays protected and the next reply is directed back to the check', async (t) => {
  const r = await ready(t);
  r.agent.waitFor = async () => 'report.pdf';
  await r.run('get the file', 'click 6 7 Download\nuntil report.pdf', 'click 6 7 Download');
  assert.deepEqual(r.log, ['click 6']);
  assert.match(r.report(), /duplicate download.*already waited for/);
});

test('a chat message with a trailing Enter is protected before typing it a second time', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  await r.run('send this once', 'type Sent once\\n', 'type Sent once\\n');
  assert.deepEqual(r.log, ['type Sent once\n']);
  assert.equal(r.questions.length, 1);
  assert.match(r.report(), /duplicate send/);
});

test('each typed Enter checks its own chat message, and a duplicate stops the remainder', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  await r.run('post these', 'type First\\nSecond\\nFirst\\nThird\\n', 'type Second\\n');
  assert.deepEqual(r.log, ['type First\n', 'type Second\n']);
  assert.deepEqual(r.questions.map((q) => q.question), ['Send “First”?', 'Send “Second”?']);
  assert.equal(r.agent.ledger.effects.length, 2);
  assert.match(r.report(), /duplicate send/);
});

test('a confirm covers only the first line and a refusal stops at the next one', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  const asked = [];
  r.agent.askApproval = async (q) => ({ yes: asked.push(q) === 1 });
  await r.run('post these', 'confirm Send First?\ntype First\\nSecond\\n');
  assert.deepEqual(asked, ['Send First?', 'Send “Second”?']);
  assert.deepEqual(r.log, ['type First\n']);
  assert.equal(r.agent.ledger.effects.length, 1);
});

test('typed Enter checks the focused Buy button again after a Tab, even with approvals disabled', async (t) => {
  for (const approval of ['risky', 'never']) {
    const r = await ready(t, { approval });
    r.uia.focusedName = async () => r.log.length ? 'Buy' : '';
    await r.run('buy one', 'type \\t\\n\\n', 'key enter');
    assert.deepEqual(r.log, ['type \t', 'type \n']);
    assert.deepEqual(r.questions.map((q) => q.question), approval === 'never' ? [] : ['Press “Buy”?']);
    assert.match(r.report(), /duplicate purchase/);
  }
});

test('when every step needs approval a bare typed Enter names the purchase it would make', async (t) => {
  const r = await ready(t, { approval: 'always' });
  r.uia.name = 'Buy now';
  await r.run('buy one', 'type \\n\\n');
  assert.deepEqual(r.questions.map((q) => q.question), ['Press “Buy now”?']);
  assert.deepEqual(r.log, ['type \n']);
  assert.match(r.report(), /duplicate purchase/);
});

test('a multiline document stays intact while dangerous terminal lines each need approval', async (t) => {
  const r = await ready(t);
  r.input.windows = [{ front: true, title: 'Draft - Notepad', exe: 'notepad', id: 1 }];
  await r.run('write a draft', 'type First\\n\\nSecond\\n');
  assert.deepEqual(r.log, ['type First\n\nSecond\n']);
  assert.equal(r.questions.length, 0);
  r.input.title = 'PowerShell';
  r.input.windows = [];
  await r.run('run these', 'type del a\\ndel b\\n');
  assert.deepEqual(r.questions.map((q) => q.question), ['Run “del a”?', 'Run “del b”?']);
});

test('changing from typing to pasting or rich text cannot send the same message again', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  await r.run('send this once', 'type Hello\nkey enter', 'paste Hello\nkey enter', 'write **Hello**\nkey ctrl+enter');
  assert.equal(r.log.filter((s) => s.endsWith('enter')).length, 1);
  assert.equal(r.questions.length, 1);
  assert.match(r.report(), /duplicate send/);
});

test('a streamed message and the same pasted text have one receipt, even beyond the ledger line limit', async (t) => {
  const r = await ready(t);
  r.input.title = 'Chat - Discord';
  const message = 'A long message '.repeat(26) + 'ends here';
  const create = r.agent.socket.create;
  r.agent.socket.create = (body, opts) => create(body, { ...opts, onDelta(kind, text) {
    for (let i = 0; i < text.length; i += 45) opts.onDelta(kind, text.slice(i, i + 45));
  } });
  await r.run('post this', 'type ' + message + '\\n', 'paste ' + message + '\nkey enter');
  assert.ok(r.log.filter((s) => s.startsWith('type ')).length > 2);
  assert.equal(r.log.some((s) => s === 'key enter'), false);
  assert.equal(r.questions.length, 1);
  assert.match(r.report(), /duplicate send/);
  assert.doesNotMatch(JSON.stringify(r.agent.ledger.effects), /A long message|ends here/);
});

test('inside uses the target window, includes its recipient and shares receipts with the foreground', async (t) => {
  const r = await ready(t);
  const target = { id: 2, title: 'Outbox', exe: 'mail' };
  r.input.windows = [{ id: 1, title: 'App', exe: 'app', front: true }, target];
  r.uia.quiet = true;
  r.uia.buttons = { Send: { type: 50000, x: 20, y: 40 }, To: { type: 50004 }, Message: { type: 50004 } };
  const sent = [];
  r.uia.pressIn = async (id) => (sent.push(id), { quiet: true, way: 'invoke' });
  r.uia.setIn = async () => ({ quiet: true });
  const send = (to) => 'inside Outbox | set To: ' + to + '\ninside Outbox | set Message: Hello\ninside Outbox | press Send';
  r.input.foregroundTitle = () => r.input.front().title;
  await r.run('send both', send('A'), send('B'), send('b'), 'focus Outbox\npaste Hello\nkey ctrl+enter');
  assert.deepEqual(sent, [2, 2]);
  assert.equal(r.log.includes('key ctrl+enter'), false);
  assert.equal(r.questions.length, 2);
  assert.match(r.report(), /duplicate send/);
});

test('the background hand cannot repeat a purchase or pass it to the mouse for another try', async (t) => {
  const { bob } = require('./crew-rig');
  const { Desk } = require('./pretend-windows');
  const desk = new Desk([{ title: 'Orders', items: [{ type: 50000, name: 'Buy' }] }]);
  const r = await bob(t, { desk });
  r.input.windows = [{ id: 1, title: 'Orders', front: true, exe: 'app' }];
  r.input.title = 'Orders';
  r.uia.name = 'Buy';
  r.talk.on('approval', (a) => { if (a) setImmediate(() => r.agent.answer(true)); });
  desk.onPress = () => { desk.of(1).notes = ['Checking']; };
  r.answers.push({ re: /desk hand/, replies: ['click 1', 'click 1', 'hands Check the order.'] });
  r.script.push({ text: 'key enter\n' }, { text: 'done Checked.\n' });
  const worker = r.crew.start({ kind: 'pc', text: 'Check the item in Orders' });
  await worker.over;
  await r.idle();
  assert.deepEqual(desk.log, ['press 1 Buy']);
  assert.deepEqual(r.log, []);
  assert.match(JSON.stringify(r.asides), /duplicate purchase/);
  // No further foreground turn is allowed after the purchase, even to
  // verify it. In particular, the scripted Enter above must remain unused.
  assert.equal(r.requests.length, 0);
  const entry = r.crew.past.find((job) => job.id === worker.id);
  assert.equal(entry.state, 'failed');
  assert.equal(entry.retryBlocked, true);
  assert.match(entry.line, /already|partial|check|made changes|changed|may have/i);
});

test('a refusal leaves no record of a click and does not let an else through', async (t) => {
  const r = await ready(t);
  r.agent.askApproval = async () => ({ yes: false });
  await r.run('submit this', 'click 7 7 Submit\nelse key enter');
  assert.deepEqual(r.log, []);
  assert.equal(r.agent.ledger.effects, undefined);
});

test('a failed input leaves no receipt, but a landed click survives resuming the saved job', async (t) => {
  const r = await ready(t);
  const { click } = r.input;
  r.input.click = async () => { r.input.click = click; throw new Error('no click'); };
  await r.run('get it', 'click 4 2 Download', 'click 4 2 Download');
  assert.deepEqual(r.log, ['click 4']);
  const from = JSON.parse(JSON.stringify(r.agent.kept()));
  r.script.push({ text: 'click 4 2 Download\n' }, { text: 'done ok\n' });
  r.agent.send('continue', { from });
  await r.idle();
  assert.deepEqual(r.log, ['click 4']);
  assert.match(r.report(), /duplicate download/);
});
