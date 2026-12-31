'use strict';
// Teaching by showing, from the user's hands to doing it alone, on a pretend computer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { lesson, TYPES, sleep } = require('./teaching');
const { linesOf, ready } = require('../src/main/teach/run');

const BILLING = () => ({
  start: { title: 'Billing - Google Chrome', url: 'https://billing.example.com', words: 'Welcome', things: { 'New invoice': { type: TYPES.button, to: 'form' }, Help: { type: TYPES.link, x: 500, to: 'help' } }, buttons: { 'New invoice': 'form' }, on: {} },
  help: { title: 'Help - Google Chrome', url: 'https://billing.example.com/help', words: 'Questions', on: { 'alt+left': 'start' }, keys: { 'alt+left': 'start' } },
  form: { title: 'New invoice - Google Chrome', url: 'https://billing.example.com/new', words: 'Customer', things: { Customer: { type: TYPES.edit }, Date: { type: TYPES.edit }, Amount: { type: TYPES.edit }, Save: { to: 'saved' } }, buttons: { Save: 'saved' } },
  saved: { title: 'Saved invoice - Google Chrome', url: 'https://billing.example.com/saved', words: 'All good' },
});

async function invoice(t, options = {}) {
  const b = lesson(t, BILLING(), { start: 'start', now: new Date(2026, 11, 22), ...options });
  await b.talk.submit('let me teach you how to do my weekly invoice');
  assert.ok(b.part.teacher.watching);
  await sleep(20);
  const { hands } = b;
  await hands.click('Help');
  await hands.key('alt+left');
  await hands.click('New invoice');
  await b.talk.submit('this is the customer, it changes every time');
  await hands.click('Customer');
  await hands.type('Milx');
  await hands.key('backspace');
  await hands.type('ler');
  await hands.key('tab');
  hands.focus('Date');
  await hands.type('12/22/2026');
  await hands.click('Amount');
  await hands.type('120.00');
  await hands.click('Save');
  return b;
}

test('shown once with a detour and a slip, it comes down to the few steps that matter, and asks one question', async (t) => {
  const b = await invoice(t);
  const shown = b.sent.filter((s) => s.channel === 'teach:steps').at(-1).data.steps.map((s) => s.text);
  assert.ok(!shown.includes('“Help”'), 'the detour is gone from the list on the screen as well');
  assert.ok(shown.includes('“Miller” in “Customer”'));
  await b.over();
  assert.match(b.captions.at(-1), /^You entered “120\.00” in “Amount”: does that change/);
  await b.talk.submit('it changes');
  assert.match(b.captions.at(-1), /^Got it\. Say “do my weekly invoice”/);
  const [s] = b.part.store.items;
  assert.equal(s.name, 'weekly invoice');
  assert.deepEqual(s.lines.filter((l) => !l.startsWith('expect')), ['open https://billing.example.com', 'press New invoice', 'set Customer: {customer}', 'set Date: {date}', 'set Amount: {amount}', 'press Save']);
  assert.ok(s.lines.includes('expect New invoice | Customer'));
  assert.deepEqual(s.params.map((p) => [p.key, p.kind, p.value, p.ask]), [['customer', 'text', 'Miller', true], ['date', 'date', 'today', false], ['amount', 'amount', '120.00', true]]);
  assert.equal(b.requests.length, 0, 'no model was asked');
});

/** The form of the pretend page takes what is filled in, as set checks it. */
function fillable(b) {
  const box = () => null;
  b.input.click = ((click) => async (x, y, ...rest) => {
    const d = b.things().find((k) => k.x === x && k.y === y);
    if (d && d.type === TYPES.edit) b.setFocus({ ...d, value: '' });
    return click(x, y, ...rest);
  })(b.input.click);
  b.input.type = ((type) => async (s) => {
    await type(s);
    const f = await b.uia.focused();
    if (f) b.setFocus({ ...f, value: s });
  })(b.input.type);
  return box;
}

test('“do my weekly invoice for Baker” does all of it without the model, with today’s date', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('it’s always the same');
  fillable(b);
  b.w.show('help');
  b.log.length = 0;
  await b.talk.submit('do my weekly invoice for Baker');
  await b.idle();
  assert.equal(b.requests.length, 0);
  const typed = b.log.filter((l) => l.startsWith('type '));
  assert.equal(typed[0], 'type Baker');
  assert.match(typed[1], new RegExp(String(new Date().getFullYear())));
  assert.equal(typed[2], 'type 120.00');
  await sleep(90); // the last page is still loading
  assert.equal(b.w.at, 'saved');
  // Nothing in this lesson shows what it looks like when it has worked, so he doesn’t say that it has.
  assert.match(b.captions.at(-1), /weekly invoice for Baker: I did it, but couldn’t check/i);
  assert.equal(b.part.store.items[0].runs, 1);
});

test('without the customer he asks for it, and takes the answer', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  fillable(b);
  await b.talk.submit('do my weekly invoice');
  assert.equal(b.captions.at(-1), 'What should “Customer” be? Last time it was Miller.');
  assert.ok(!b.agent.running);
  await b.talk.submit('for Carter & Sons');
  await b.idle();
  assert.ok(b.log.includes('type Carter & Sons'));
  assert.equal(b.requests.length, 0);
});

test('where the screen has changed the model takes over with the steps, and the new way is kept only after a yes', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  fillable(b);
  // The button has another name now.
  const { form } = b.w.screens;
  form.buttons = { Finish: 'saved' };
  form.things.Finish = { x: 700, to: 'saved' };
  delete form.things.Save;
  b.w.show('help');
  b.script.push({ text: 'press Finish\nexpect Saved invoice\ndone The invoice is saved.\n' });
  await b.talk.submit('do my weekly invoice for Baker');
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.match(b.lastText(), /by the skill “weekly invoice”, which the user taught him: open https:\/\/billing/);
  assert.match(b.lastText(), /press Save/);
  const skill = b.part.store.items[0], before = [...skill.lines];
  assert.ok(skill.better, 'the new way waits');
  assert.deepEqual(skill.lines, before);
  await sleep(700);
  assert.match(b.captions.at(-1), /Part of “weekly invoice” went another way/);
  await b.talk.submit('yes');
  assert.ok(skill.lines.includes('press Finish | Save') && !skill.lines.includes('press Save'), 'the old name is kept behind the new one');
  assert.ok(skill.lines.includes('set Customer: {customer}'), 'Baker is still a gap');
  assert.equal(skill.better, undefined);
});

test('a no to the new way leaves the skill as it was, and a new request leaves the question on the page', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  const skill = b.part.store.items[0], before = [...skill.lines];
  b.part.store.offer(skill.id, { lines: [...before.slice(0, -1), 'press Finish'] });
  b.part.talk.ask('Shall I?', { kind: 'better', id: skill.id });
  await b.talk.submit('no');
  assert.deepEqual([skill.lines, skill.better], [before, undefined]);
});

test('a password is never kept: that part stays with the user', async (t) => {
  const b = lesson(t, {
    start: { title: 'Sign in - Google Chrome', url: 'https://bank.example.com', words: '', things: { Email: { type: TYPES.edit }, Password: { type: TYPES.edit, password: true }, Unlock: { to: 'home' } }, buttons: {} },
    home: { title: 'Accounts - Google Chrome', url: 'https://bank.example.com/home', words: '', things: { Statements: { to: 'home' } }, buttons: {} },
  }, { start: 'start' });
  await b.talk.submit('watch this');
  await sleep(20);
  await b.hands.click('Password');
  await b.hands.type('hunter2');
  assert.ok(!JSON.stringify(b.part.recorder.acts).includes('hunter') && !b.part.recorder.run?.keys);
  await b.hands.click('Unlock');
  await b.hands.click('Statements');
  await b.over();
  await b.talk.submit('statement check');
  const [s] = b.part.store.items;
  assert.equal(s.name, 'statement check');
  assert.deepEqual(s.lines, ['open https://bank.example.com', 'expect Sign in', 'yours Type your password and send it off | Accounts', 'press Statements'].filter((l) => s.lines.includes(l) || !l.startsWith('expect')));
  assert.ok(!JSON.stringify([s, b.sent, b.told]).includes('hunter'));
});

test('a field nobody can tell the kind of is not kept either', async (t) => {
  const b = lesson(t, { start: { title: 'Old program', exe: 'oldprog', things: {}, buttons: {} } }, { start: 'start' });
  await b.talk.submit('watch this');
  b.setFocus(null);
  await b.hands.type('open sesame');
  await b.hands.key('enter');
  await b.part.recorder.stop();
  assert.ok(!JSON.stringify(b.part.recorder.acts).includes('sesame'));
});

test('risky steps ask each time, and a no ends it', async (t) => {
  const b = lesson(t, { start: { title: 'Mail - Google Chrome', url: 'https://mail.example.com', buttons: { Send: 'gone' }, words: '' }, gone: { title: 'Sent - Google Chrome', words: '', buttons: {} } }, { start: 'start' });
  b.part.store.add({ name: 'send the report', lines: ['press Send'], params: [] });
  await b.talk.submit('send the report');
  await sleep(40);
  assert.equal(b.questions.length, 1);
  await b.talk.submit('no');
  await b.idle();
  assert.ok(!b.log.some((l) => l.startsWith('click')));
});

test('stop ends the lesson and keeps what was shown; cancel forgets it', async (t) => {
  const b = await invoice(t);
  b.talk.emit('transcript', { text: 'stop', final: true });
  await b.talk.submit('stop');
  await sleep(500);
  assert.ok(!b.part.teacher.watching && b.part.teacher.draft);
  const c = await invoice(t);
  c.talk.emit('transcript', { text: 'never mind', final: true });
  await c.talk.submit('never mind');
  await sleep(500);
  assert.deepEqual([c.part.teacher.watching, c.part.teacher.draft], [false, null]);
});

test('the model can use a skill by name, and is told of one that fits', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  fillable(b);
  b.script.push({ text: 'skill weekly invoice | Baker\ndone All set.\n' });
  await b.talk.submit('please get the invoice for this week ready for Baker, the weekly one, then tell me');
  await b.idle();
  assert.match(b.lastText(), /The user taught you a skill that may fit: skill weekly invoice \| Customer/);
  assert.ok(b.log.includes('type Baker'));
  await sleep(90); // the last page is still loading
  assert.equal(b.w.at, 'saved');
  assert.equal(b.requests.length, 1);
});

test('a task from the clock can use the spoken wording', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  fillable(b);
  await b.talk.submit('do my weekly invoice for Baker', { by: { id: 'x' } });
  await b.idle();
  assert.equal(b.requests.length, 0);
  assert.ok(b.log.includes('type Baker'));
});

test('while a job runs a skill is put in line, and he does not watch', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  b.script.push({ text: 'say On it.\n', ms: 60000 });
  b.talk.submit('format the letter nicely');
  await sleep(20);
  await b.talk.submit('do my weekly invoice for Baker');
  assert.match(b.captions.at(-1), /next/);
  await b.talk.submit('watch this');
  assert.ok(!b.part.teacher.watching);
  await b.talk.submit('stop');
});

test('what he does himself is no lesson', async (t) => {
  const b = lesson(t, BILLING(), { start: 'start' });
  b.part.teacher.start({ name: 'x' });
  b.agent.running = true;
  await b.hands.click('New invoice');
  b.agent.running = false;
  assert.ok(!b.part.recorder.acts.some((a) => a.k === 'click'));
});

test('the page: values, steps, names, undo and a run', async (t) => {
  const b = await invoice(t);
  await b.over();
  await b.talk.submit('always the same');
  const { pages } = b, id = () => pages.list().skills[0].id;
  assert.equal(pages.list().skills[0].steps[0].text, 'Open billing.example.com');
  assert.throws(() => pages.param({ id: id(), key: 'date', value: 'whenever' }), /I don’t know that date/);
  pages.param({ id: id(), key: 'date', value: 'last Friday' });
  pages.param({ id: id(), key: 'customer', ask: false });
  pages.update({ id: id(), name: 'Friday bill', wordings: ['bill run'] });
  const save = pages.list().skills[0].steps.findIndex((s) => s.value === 'Save');
  assert.ok(save > 0);
  pages.step({ id: id(), at: save, value: 'Save and close' });
  assert.ok(b.part.store.items[0].lines.includes('press Save and close'));
  assert.throws(() => pages.step({ id: id(), at: 0, value: 'file:///c:/x' }), /not a web address/);
  pages.remove(id());
  assert.equal(pages.list().skills.length, 0);
  pages.undo();
  assert.equal(pages.list().skills[0].name, 'Friday bill');
  fillable(b);
  pages.step({ id: id(), at: save, value: 'Save' });
  // Added, moved and taken back again.
  const lines = () => b.part.store.items[0].lines, before = [...lines()];
  pages.add_step({ id: id(), kind: 'until', text: 'Saved invoice' });
  assert.equal(lines().at(-1), 'until Saved invoice');
  pages.step_back(id());
  pages.step({ id: id(), at: 0, by: 1 });
  assert.notDeepEqual(lines(), before);
  pages.step_back(id());
  assert.deepEqual(lines(), before);
  assert.throws(() => pages.add_step({ id: id(), kind: 'scroll', text: '3' }), /not known/);
  await pages.run({ id: id(), values: { customer: 'Dean' } });
  await b.idle();
  assert.ok(b.log.includes('type Dean'));
});

test('ready-made skills are only in force once they are added, and all of them are sound', async (t) => {
  const b = lesson(t, BILLING(), { start: 'start' });
  const { ready: offers } = b.pages.list();
  assert.ok(offers.length >= 4 && offers.length <= 6);
  for (const r of offers) {
    b.pages.add(r.name);
    const s = b.part.store.named(r.name);
    const got = ready(s, Object.fromEntries(s.params.map((p) => [p.key, p.kind === 'date' ? 'today' : 'one & two'])));
    for (const l of linesOf(s, got.values)) assert.ok(!/\{\w+\}/.test(l), l);
  }
  await b.talk.submit('email draft to sam@example.com about lunch & cake');
  await sleep(100);
  assert.ok(b.log.some((l) => l.includes('to=sam%40example.com&su=lunch%20%26%20cake')));
  await b.talk.submit('stop');
});

test('done again, he waits for the user to type the password, and goes on by himself', async (t) => {
  const b = lesson(t, {
    start: { title: 'Sign in - Google Chrome', url: 'https://bank.example.com', words: 'Welcome', things: {}, buttons: {} },
    home: { title: 'Accounts - Google Chrome', words: 'Your money', things: {}, buttons: { Statements: 'list' } },
    list: { title: 'Statements - Google Chrome', words: 'All of them', buttons: {} },
  }, { start: 'start' });
  b.part.store.add({ name: 'statement check', lines: ['yours Type your password and send it off | Accounts', 'press Statements'], params: [] });
  const done = b.talk.submit('do my statement check');
  await sleep(500);
  assert.ok(b.agent.running && b.agent.watching);
  assert.match(b.captions.at(-1), /Type your password and send it off, please/);
  assert.equal(b.w.at, 'start');
  b.w.show('home'); // the user has signed in
  await done;
  await b.idle();
  await sleep(90);
  assert.equal(b.w.at, 'list');
  assert.equal(b.requests.length, 0);
});

test('an empty lesson says so and leaves nothing behind', async (t) => {
  const b = lesson(t, BILLING(), { start: 'start' });
  await b.talk.submit('watch this');
  await b.over();
  assert.equal(b.captions.at(-1), 'I didn’t see anything there that I could do again.');
  assert.deepEqual([b.pages.list().missed, b.pages.list().draft, b.part.store.items.length], [true, null, 0]);
});
