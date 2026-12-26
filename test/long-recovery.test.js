'use strict';
// Scripted interruptions of the streaming agent. No desktop, account or network.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { rig, sleep } = require('./rig');
const { bob, page, hurry } = require('./long-world');
const { Ledger } = require('../src/main/long/ledger');
const { Tally } = require('../src/main/long/tally');
const { undone } = require('../src/main/long/truth');
const { OPS } = require('../src/main/ops');
const { Aborted } = require('../src/main/input');
const check = require('../src/main/check');
const { usable } = require('../src/main/long/recovery');
const network = () => Object.assign(new Error('connection lost'), { code: 'network' });

test('the owner of a failed route can inspect the batch and stop before model fallback', async (t) => {
  const r = rig(t);
  let seen;
  r.agent.follow({
    text: 'use the saved steps', lines: ['key down', 'this-is-not-a-command', 'key enter'],
    failed(batch) { seen = batch; r.agent.halt(); },
  });
  await r.idle();
  assert.equal(seen.ran, 1);
  assert.match(seen.report(), /Could not read/);
  assert.deepEqual(r.log, ['key down']);
  assert.deepEqual(r.requests, []);
  assert.deepEqual(r.agent.inbox, []);
});

test('alternating stages and changing status notes cannot keep a motionless job alive', async (t) => {
  const r = bob(t, page('Nothing here'), { model: (_, __, n) => n === 1 ? 'plan First | Last' : n < 90 ? `step ${n % 2 + 1}\nnote Attempt ${n}\nlook` : 'done Gave up.' });
  const question = await r.ask('read the offer and compare prices');
  assert.match(question, /Should I keep going/);
  assert.ok(r.told.length < 32);
  assert.ok(r.told.some((text) => /calls have brought nothing/.test(text)));
  r.agent.send('yes', { goingOn: true });
  await r.ended();
  assert.ok(r.told.length > 40 && r.told.length < 65, 'another bounded chance');
});

test('bookkeeping and reading about an action cannot establish that it ran', () => {
  for (const [words, action, claim] of [
    ['Saved.', 'plan Save a copy\nread for save', 'saved'],
    ['I printed it.', 'note print two copies\nexpect Print', 'printed'],
    ['I moved it.', 'disk check move x => y', 'moved'],
    ['I deleted it.', 'items Delete\nmiss Delete: blocked', 'deleted'],
    ['I sent it.', 'mail search send', 'sent'],
  ]) assert.deepEqual(undone(words, action), [claim]);
});

test('a repeated claim cannot cancel an explicit failure still on screen', async (t) => {
  const r = bob(t, page('Payment failed: your card was declined', { buttons: { Submit: (d) => d.mark('tried') } }), {
    model: (_, __, n) => n === 1 ? 'press Submit' : 'done Your bill is paid.',
  });
  r.agent.on('approval', () => r.agent.answer(true));
  assert.match(await r.ask('pay the bill'), /can’t confirm/);
  assert.equal(r.told.length, 3);
  assert.deepEqual(r.pc.did, ['tried']);
});

test('incomplete lists override blanket claims, including a single open item and a failed round', () => {
  const l = new Ledger(), tally = l.tally = new Tally(['Row 1', 'Row 2', 'Row 3'], { own: true });
  l.did({}, 'press Row 1', true);
  assert.equal(tally.done, 0, 'the first line of a multi-line round does not finish the round');
  l.did({}, 'press Row 1');
  assert.equal(tally.done, 1);
  for (const words of ['Done.', '3 of 3 done.', 'I processed 3 rows.', '3/3 complete.', 'Everything is finished.']) assert.equal(l.honest(words), tally.sum(), words);
  l.tally = new Tally(['Phone']);
  assert.equal(l.honest('All set.'), '0 of 1 are done. Not done: Phone.');
});

test('a lock revokes an unanswered approval and new speech cannot release the lock', { timeout: 5000 }, async (t) => {
  const r = rig(t);
  r.script.push({ text: 'confirm Send now?\nkey ctrl+enter\n' }, { text: 'key ctrl+enter\ndone Sent.\n' });
  const first = once(r.agent, 'approval');
  r.agent.send('send this');
  const [{ id }] = await first;
  r.agent.hold('locked');
  r.agent.answer(true, '', id);
  r.agent.send('also tell me when you finish');
  await sleep(40);
  assert.deepEqual(r.log, []);
  assert.equal(r.requests.length, 1);
  assert.ok(!r.agent.approval);
  const next = once(r.agent, 'approval');
  r.agent.release('locked');
  const [fresh] = await next;
  assert.notEqual(fresh.id, id);
  r.agent.answer(true, '', id);
  assert.equal(r.agent.approval.id, fresh.id);
  r.agent.answer(true, '', fresh.id);
  await r.idle();
  assert.deepEqual(r.log, ['key ctrl+enter']);
});

test('after three announcements without commands he asks instead of presenting a promise as done', async (t) => {
  const r = rig(t);
  let n = 0;
  r.agent.socket.create = async () => ({ id: 'a' + ++n, usage: {}, output: [{ type: 'message', content: [{ text: 'I will save it now.' }] }] });
  r.agent.send('save this file');
  await r.idle();
  assert.equal(n, 3);
  assert.equal(r.agent.ended.op, 'ask');
  assert.match(r.captions.at(-1), /try again/);
});

test('a dropped reply carries only executed commands and protects irreversible operations across the retry', async (t) => {
  const r = bob(t, page('Mail'));
  hurry(t, r);
  const changes = [];
  OPS.set('postit', {
    parse: (text) => ({ text }), describe: () => '', lasting: () => true,
    run: async (_, cmd) => changes.push(cmd.text),
  });
  t.after(() => OPS.delete('postit'));
  const { create } = r.agent.socket;
  let first = true;
  r.agent.socket.create = async (body, options) => {
    if (!first) return create(body, options);
    first = false;
    const ran = once(r.agent, 'did');
    options.onDelta('tool', 'postit one\npostit unwritten');
    await ran;
    throw network();
  };
  r.script.push({ text: 'postit one\nelse key enter\n' }, { text: 'postit two\ndone Both are here.\n' });
  await r.ask('put up both notices');
  assert.equal(r.errors.length, 0);
  assert.deepEqual(changes, ['one', 'two']);
  assert.match(JSON.stringify(r.requests[0].input), /connection dropped.*postit one/);
  assert.doesNotMatch(JSON.stringify(r.requests[0].input), /unwritten/);
  assert.deepEqual(r.log, []);
  assert.ok(r.waited > 0);
});

test('a lost stream after a delivered answer cannot start the work or say it a second time', async (t) => {
  const r = bob(t, page('Ready'));
  hurry(t, r);
  let tries = 0;
  r.agent.socket.create = async (_, options) => {
    tries++;
    const given = once(r.agent, 'caption');
    options.onDelta('tool', 'done It is here.\n');
    await given;
    throw network();
  };
  await r.ask('where is the register');
  assert.deepEqual(r.captions, ['It is here.']);
  assert.equal(tries, 1);
  assert.equal(r.errors.length, 0);
});

test('retry delays have one ceiling even if the socket always opens and the service keeps asking for an hour', async (t) => {
  const r = bob(t, page('Working'));
  hurry(t, r);
  const { create } = r.agent.socket;
  let attempts = 0;
  r.script.push({ text: 'items Row 1 to 12\n' });
  r.agent.socket.create = async (...args) => {
    if (r.requests.length === 0) return create(...args);
    attempts++;
    throw Object.assign(new Error('rate limited'), { code: 'rate', after: 3600e3 });
  };
  await r.ask('sort all 12 rows');
  assert.equal(attempts, 7);
  assert.equal(r.waited, 6 * 3600e3);
  assert.deepEqual(r.errors, ['rate limited']);
});

test('a connection that repeatedly breaks mid-command does not get the long unattended retry budget', async (t) => {
  const r = bob(t, page('Working'));
  hurry(t, r);
  const delays = [], pause = r.agent.pause;
  r.agent.pause = async (ms) => { delays.push(ms); await pause(ms); };
  let tries = 0;
  r.agent.socket.create = async (_, options) => {
    if (!tries++) {
      const ran = once(r.agent, 'did');
      options.onDelta('tool', 'items Row 1 to 12\n');
      await ran;
    }
    throw network();
  };
  await r.ask('read all 12 rows');
  assert.equal(tries, 4);
  assert.deepEqual(delays, [1500, 3000, 4500]);
  assert.equal(r.errors.length, 1);
});

test('stop releases a pending socket opening without another request', async (t) => {
  const r = rig(t);
  let opening;
  const started = new Promise((r) => (opening = r));
  r.agent.socket.ready = () => new Promise(() => opening());
  r.agent.send('take a look');
  await started;
  r.agent.halt();
  await r.idle();
  assert.equal(r.requests.length, 0);
});

test('an interrupted accessibility click that landed is counted with its receipt', async (t) => {
  const r = rig(t);
  let presses = 0;
  r.uia.canPress = () => true;
  r.uia.buttons.Download = { type: 50000, x: 15, y: 22 };
  r.input.windows = [{ id: 1, title: 'Downloads', front: true }];
  r.uia.pressIn = async () => { presses++; throw Object.assign(new Aborted(), { landed: true }); };
  r.script.push({ text: 'press Download\n' }, { text: 'done Please check Downloads.\n' });
  r.agent.send('get it');
  await r.idle();
  assert.equal(presses, 1);
  assert.equal(r.agent.ledger.effects?.[0].kind, 'download');
  assert.equal(r.agent.ledger.lines[0], 'press Download');
});

test('a repeated done cannot certify a missing final result, but an actual correction can', async (t) => {
  for (const fixed of [false, true]) {
    const r = rig(t);
    let observations = 0;
    r.agent.awaited = async () => ++observations > 1 && fixed;
    r.script.push({ text: 'plan Look | Check totals [Total 250]\nstep 2\ndone Everything is done.\n' }, { text: 'done Everything is done.\n' });
    r.agent.send('check totals');
    await r.idle();
    assert.equal(observations, 2);
    assert.equal(r.requests.length, 2);
    assert.equal(r.asides.length, 0);
    assert.match(r.captions.at(-1), fixed ? /^Everything is done\.$/ : /couldn’t verify “Check totals”/);
  }
});

test('a stalled verification is cancellable during capture, password detection or the independent review', { timeout: 2500 }, async (t) => {
  for (const stage of ['capture', 'password', 'review']) {
    const { agent, input, uia, screen } = rig(t);
    agent.wish = 'check the totals';
    input.windows = [{ id: 1, title: 'Summary', front: true }];
    let began;
    const started = new Promise((r) => (began = r));
    const hung = () => new Promise(() => began());
    if (stage === 'capture') screen.grab = hung;
    if (stage === 'password') uia.focusedIsPassword = hung;
    if (stage === 'review') agent.socket.create = hung;
    const ctl = new AbortController();
    const saw = check.look(agent, { words: 'Here they are.' }, ctl.signal);
    await started;
    ctl.abort();
    assert.equal(await saw, '');
  }
});

test('a failed password check and a window switch both prevent reading the wrong window', async (t) => {
  const { agent, input, uia } = rig(t);
  input.windows = [{ id: 1, title: 'Summary', front: true }];
  let reads = 0;
  uia.text = async () => { reads++; return 'other'; };
  uia.focusedIsPassword = async () => { throw new Error('gone'); };
  assert.equal(await check.wordsInFront(agent), '');
  uia.focusedIsPassword = async () => { input.windows[0].id++; return false; };
  assert.equal(await check.wordsInFront(agent), '');
  assert.equal(reads, 0);
});

test('damaged progress, replay or approval state is not a resumable job', () => {
  const job = { wish: 'finish the list', at: Date.now(), ledger: { turns: 7, tally: { items: [['one', 1], ['two', 0]] } } };
  const okay = (changes) => usable({ version: 1, job: { ...job, ...changes } });
  assert.ok(okay({}));
  for (const changes of [
    { ledger: { turns: 'seven' } }, { ledger: { recovery: null } },
    { ledger: { recovery: { done: [], pending: false } } },
    { plan: { list: ['one'], at: 1, before: [], proof: [[]], unverified: 2 } },
    { ledger: { tally: { items: [null] } } }, { ledger: { effects: [null] } },
    { ledger: { recovery: { pending: { kind: 'other' } } } }, { plan: { list: ['one'], at: 4 } },
    { noReplay: true }, { wish: 42 }, { made: 'step 1' }, { at: 'yesterday' },
  ]) assert.equal(okay(changes), false);
});

test('failure to save a pending action prevents both the action and the fallback', async (t) => {
  const r = rig(t);
  r.agent.checkpoint = async () => { throw new Error('disk full'); };
  r.script.push({ text: 'items Row 1 to 5\nkey enter\nelse key down\n' }, { text: 'ask Can you free some disk space?\n' });
  r.agent.send('submit the list');
  await r.idle();
  assert.deepEqual(r.log, []);
  assert.equal(r.agent.recovery.pending, null);
  assert.match(JSON.stringify(r.requests[1].input), /disk full/);
});

test('an uncertain timeout interrupts an unattended change and gets no automatic replay, even with approval disabled', async (t) => {
  const r = rig(t, { approval: 'never' });
  let calls = 0;
  OPS.set('postit', {
    parse: (text) => ({ text }), describe: () => '', lasting: () => true,
    run: async () => { calls++; throw Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' }); },
  });
  t.after(() => OPS.delete('postit'));
  const prompt = once(r.agent, 'approval');
  r.script.push({ text: 'items Row 1 to 5\npostit announcement\nelse key enter\ndone Sent.\n' });
  r.agent.send('post the announcement');
  const [q] = await prompt;
  assert.match(q.question, /may have gone through/);
  r.agent.answer(false, '', q.id);
  await r.idle();
  assert.equal(calls, 1);
  assert.equal(r.requests.length, 1);
  assert.deepEqual(r.log, []);
  assert.deepEqual(r.agent.made, []);
  assert.ok(r.agent.kept().ledger.recovery.pending);
});
