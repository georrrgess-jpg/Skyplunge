'use strict';
// A step that is theirs: signing in, a code, a file box, an installer. Bob sees when it is done and goes on, without asking the
// model after every pause of theirs. And a question that the screen answers.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, thing, sleep } = require('./notice-world');

const FORM = { address: 'accounts.example.com/signin', items: [thing('field', 'Email', 300, 100), thing('field', 'Password', 300, 160, { password: true }), thing('button', 'Next', 300, 220)] };
const HOME = { address: 'mail.example.com/', headings: [{ name: 'Inbox' }], items: [thing('button', 'Compose', 100, 100)] };
const told = (d) => JSON.stringify(d.requests.at(-1).input.filter((i) => i.role !== 'developer'));
const begins = async (d, text, ...replies) => {
  d.talk.active = true;
  d.script.push(...replies.map((r) => ({ text: r })));
  d.agent.send(text);
  assert.ok(await d.until(() => d.agent.watching), 'he watches');
  await sleep(80);
};
const onward = async (d, most = 1200) => {
  const at = Date.now();
  assert.ok(await d.until(() => !d.agent.watching, most), 'he goes on by himself');
  return Date.now() - at;
};

test('they sign in, with pauses, and he goes on within a second of it without having asked the model once', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Sign in - Example', FORM);
  await begins(d, 'read my mail', 'say Please sign in, then I’ll go on.\nwatch\n', 'done You’re in.\n');
  await d.person.click('Email');
  await sleep(900); // they look for the password
  d.person.focus = FORM.items[1];
  await d.person.click('Password');
  await sleep(900);
  assert.ok(d.agent.watching, 'a pause is no sign');
  assert.equal(d.requests.length, 1, 'and nothing to ask the model about');
  d.person.focus = null;
  await d.person.click('Next');
  d.world.page(1, 'Inbox - Example', HOME);
  assert.ok((await onward(d)) < 1100);
  await d.idle();
  assert.ok(d.captions.includes('I see you’re signed in. Going on.'), d.captions.join(' | '));
  assert.match(told(d), /they are signed in/);
  assert.equal(d.requests.length, 2);
  assert.equal(d.notice.hub.holds, 0, 'nobody listens any more');
});

test('a window that takes its time to say what is in it, or never says it, is asked once for each look, and its title is enough', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Sign in - Example', FORM, { exe: 'powershell' });
  await begins(d, 'read my mail', 'say Please sign in, then I’ll go on.\nwatch\n', 'done You’re in.\n');
  let asked = 0;
  d.uia.outline = async () => (asked++, await sleep(300), null);
  await d.person.click('Next');
  d.world.page(1, 'Inbox - Example', HOME);
  const took = await onward(d, 3000);
  await d.idle();
  assert.ok(d.captions.includes('I see you’re signed in. Going on.'), d.captions.join(' | '));
  assert.ok(asked <= 3, `asked ${asked} times in ${took} ms`);
});

test('the password is followed by a code, which they look up in another tab: only then are they in', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Sign in - Example', FORM);
  await begins(d, 'read my mail', 'say Please sign in.\nwatch\n', 'done ok\n');
  await d.person.click('Next');
  d.world.page(1, 'Check it’s you - Example', { address: FORM.address, items: [thing('field', 'Verification code', 300, 100), thing('button', 'Next', 300, 220)] });
  await sleep(1000);
  assert.ok(d.agent.watching, 'the code is still to come');
  d.world.open(2, 'Your code is 0000 - Messages', { items: [] }, { exe: 'messages' });
  await d.person.at(500, 300);
  await sleep(1000);
  assert.ok(d.agent.watching, 'and they are only looking it up');
  d.world.front(1);
  await d.person.click('Next');
  d.world.page(1, 'Inbox - Example', HOME);
  await onward(d);
  await d.idle();
  assert.equal(d.requests.length, 2);
});

test('they left the sign-in page for another one: he does not say that they are in', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Sign in - Example', { ...FORM, address: 'example.com/signin' });
  await begins(d, 'read my mail', 'say Please sign in.\nwatch\n', 'done ok\n');
  await d.person.click('Email');
  d.world.page(1, 'Morning news', { address: 'news.example.org', headings: [{ name: 'News' }] });
  await onward(d, 3000);
  await d.idle();
  assert.ok(!d.captions.some((c) => /signed in/i.test(c)), d.captions.join(' | '));
  assert.match(told(d), /Check whether it was the right step/);
});

test('they gave up signing in, by closing the window or going back: he does not say that they are in either', async (t) => {
  for (const leaves of [
    (d) => { d.world.open(2, 'Shop', { address: 'shop.example.com', items: [] }); d.world.close(1); },
    ...['Hello, sign in Account & Lists', 'Login | Register', 'Zaloguj się', 'Mein Konto: Anmelden'].map((name) => (d) => d.world.page(1, 'Shop', { address: 'example.com/', items: [thing('link', name, 700, 40)] })),
  ]) {
    const d = await desk(t);
    d.world.open(1, 'Sign in - Shop', { ...FORM, address: 'example.com/signin' });
    await begins(d, 'read my orders', 'say Please sign in.\nwatch\n', 'done ok\n');
    await d.person.click('Email');
    leaves(d);
    await onward(d, 3000);
    await d.idle();
    assert.ok(!d.captions.some((c) => /signed in/i.test(c)), d.captions.join(' | '));
    assert.match(told(d), /Check whether it was the right step/);
  }
});

test('a check for robots, a file box and an installer each have a sign of their own', async (t) => {
  for (const [title, page, words, does, line] of [
    ['Just a moment... - Shop', { address: 'shop.example.com' }, 'Please tick the box that says you’re human.', (d) => d.world.page(1, 'Red shoes - Shop', { address: 'shop.example.com', headings: [{ name: 'Red shoes' }] }), /through the check/],
    ['Upload - Forms', { items: [thing('button', 'Submit', 500, 400)] }, 'Please choose the photo in the box.', (d) => d.world.close(7), /box is closed/],
    ['Setup - Printer', { items: [thing('button', 'Install', 500, 400)] }, 'Please click through the installer.', (d) => d.world.close(1), /installer is done/],
  ]) {
    const d = await desk(t);
    d.world.open(3, 'Notes', {}, { exe: 'notepad' });
    d.world.open(1, title, page, { exe: title.startsWith('Setup') ? 'setup' : 'chrome' });
    if (/photo/.test(words)) d.world.box(1, 7, 'Open', { items: [thing('button', 'Open', 400, 300)] });
    await begins(d, 'go on', `say ${words}\nwatch\n`, 'done ok\n');
    d.person.at(410, 300);
    await sleep(500);
    does(d);
    await onward(d, 1500);
    await d.idle();
    assert.ok(d.captions.some((c) => line.test(c)), `${title}: ${d.captions.join(' | ')}`);
    assert.equal(d.requests.length, 2, title);
  }
});

test('a drive that they plug in is seen without a word', async (t) => {
  const d = await desk(t);
  let screens = 1;
  d.ctx.screen.getAllDisplays = () => Array.from({ length: screens }, (_, id) => ({ id, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } }));
  d.world.open(1, 'Settings', {}, { exe: 'settings' });
  await begins(d, 'use my other screen', 'say Please plug in the monitor.\nwatch\n', 'done ok\n');
  screens = 2;
  d.input.emit('user', { x: 1, y: 1, pressed: true, button: true });
  await onward(d, 2600);
  await d.idle();
  assert.ok(d.captions.some((c) => /other screen/.test(c)), d.captions.join(' | '));
});

test('words by which the model will know it are looked for, and nothing else is taken for them', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Form - Office', { headings: [{ name: 'Your details' }], items: [thing('button', 'Next', 300, 300)] });
  await begins(d, 'fill in the form with me', 'say Fill in your details, please.\nwatch Review your answers | All set\n', 'done ok\n');
  for (let i = 0; i < 3; i++) (d.person.at(200 + i, 200), await sleep(300));
  assert.equal(d.requests.length, 1);
  await d.person.click('Next');
  d.world.page(1, 'Form - Office', { headings: [{ name: 'Review your answers' }] });
  await onward(d);
  await d.idle();
  assert.match(told(d), /Review your answers/);
});

test('where only a look can tell, the model is asked once for a change and three times at most, then he asks them', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Drawing 0', { items: [] }, { exe: 'paint' });
  const again = Array.from({ length: 8 }, () => 'watch\n');
  await begins(d, 'help me draw', 'say Draw the outline now.\nwatch\n', ...again);
  for (let i = 1; i < 9 && d.agent.running; i++) {
    d.world.page(1, `Drawing ${i}`);
    d.person.at(300, 300 + i);
    await d.until(() => !d.agent.running || (!d.agent.watching && d.requests.length > i) , 2500);
    await d.until(() => !d.agent.running || d.agent.watching, 2500);
    await sleep(80);
  }
  await d.idle();
  assert.equal(d.requests.length, 4, 'the first reply and three looks');
  assert.ok(d.captions.some((c) => /Tell me when you’re done/.test(c)));
});

test('a click that changes nothing is no reason to ask the model', async (t) => {
  const d = await desk(t);
  d.views.push('a');
  d.world.open(1, 'Drawing', {}, { exe: 'paint' });
  await begins(d, 'help me draw', 'say Draw the outline now.\nwatch\n', 'done ok\n');
  for (let i = 0; i < 3; i++) (d.person.at(300 + i, 300), await sleep(950));
  assert.equal(d.requests.length, 1);
  d.views.push('z');
  d.views.shift();
  d.person.at(320, 300);
  await onward(d, 2000);
  await d.idle();
  assert.equal(d.requests.length, 2);
});

test('he has ended his turn with “sign in first”, and goes on when they have', async (t) => {
  const d = await desk(t);
  d.talk.active = true;
  d.world.open(1, 'Sign in - Example', FORM);
  d.script.push({ text: 'ask Please sign in first. Tell me when you’re in.\n' }, { text: 'done You have two new mails.\n' });
  d.talk.work('read my mail');
  assert.ok(await d.until(() => d.requests.length === 1 && !d.agent.running && d.talk.asked));
  await sleep(100);
  await d.person.click('Next');
  d.world.page(1, 'Inbox - Example', HOME);
  assert.ok(await d.until(() => d.requests.length === 2, 1500), 'nobody has said a word');
  await d.idle();
  assert.match(told(d), /They have not said it, but it is done/);
  assert.ok(d.captions.includes('I see you’re signed in. Going on.'));
});

test('“which one?”: a file he has named is taken at once, any other is asked about in one short line', async (t) => {
  for (const [title, sure] of [['Budget 2024.xlsx - Excel', true], ['Holiday list.xlsx - Excel', false]]) {
    const d = await desk(t);
    d.talk.active = true;
    d.world.open(1, 'Desktop', {}, { exe: 'explorer' });
    d.script.push({ text: 'ask Which file do you mean, Budget 2023 or Budget 2024?\n' }, { text: 'done ok\n' });
    d.talk.work('add up the budget');
    assert.ok(await d.until(() => d.requests.length === 1 && !d.agent.running && d.talk.asked));
    await sleep(100);
    d.person.at(200, 200);
    d.world.open(2, title, {}, { exe: 'excel' });
    if (sure) {
      assert.ok(await d.until(() => d.requests.length === 2, 1800), title);
      await d.idle();
      assert.match(told(d), /Budget 2024\.xlsx/);
    } else {
      assert.ok(await d.until(() => d.captions.includes('Is it “Holiday list.xlsx”?'), 3500), d.captions.join(' | '));
      assert.equal(d.requests.length, 1, 'and he does not guess');
    }
  }
});

test('what they press answers no question about something else', async (t) => {
  const d = await desk(t);
  d.talk.active = true;
  d.world.open(1, 'New message - Mail', { items: [thing('button', 'Send', 100, 100, { does: () => d.world.page(1, 'Inbox - Mail') })] });
  d.script.push({ text: 'ask Shall I delete the old mails as well?\n' }, { text: 'done ok\n' });
  d.talk.work('tidy up my mail');
  assert.ok(await d.until(() => d.requests.length === 1 && !d.agent.running && d.talk.asked));
  await sleep(100);
  await d.person.click('Send');
  await sleep(1500);
  assert.equal(d.requests.length, 1);
  assert.ok(d.talk.asked, 'the question is still open');
});

test('private windows and password fields are not read', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'KeePass - passwords', { items: [thing('button', 'Copy', 100, 100)] }, { exe: 'keepass' });
  await begins(d, 'sign me in', 'say Please copy your password.\nwatch\n', 'done ok\n');
  d.world.asked.outline = d.world.asked.sees = 0;
  d.person.at(100, 100);
  await sleep(600);
  assert.deepEqual([d.world.asked.outline, d.world.asked.sees], [0, 0]);
  assert.equal(d.notice.eyes.now().title, '\u0000', 'not even the title');
  d.talk.stopEverything();
});

test('they were quicker than he could say it: he sees that it is done already', async (t) => {
  for (const reply of ['say Please sign in.\nwatch\n', 'ask Please sign in first. Tell me when you’re in.\n']) {
    const d = await desk(t);
    d.talk.active = true;
    d.world.open(1, 'Sign in - Example', FORM);
    const { create } = d.agent.socket;
    d.agent.socket.create = (body, o) => (o.aside || d.requests.length ? create(body, o) : sleep(250).then(() => create(body, o)));
    d.script.push({ text: reply }, { text: 'done ok\n' });
    d.talk.work('read my mail');
    await sleep(120);
    await d.person.click('Next');
    d.world.page(1, 'Inbox - Example', HOME);
    assert.ok(await d.until(() => d.requests.length === 2, 2500), reply);
    await d.idle();
    assert.ok(d.captions.includes('I see you’re signed in. Going on.'), d.captions.join(' | '));
  }
});

test('a taught step that is theirs ends when what was taught is there, and not when they only pause', async (t) => {
  const d = await desk(t);
  d.world.open(1, 'Sign in - Example', FORM);
  await begins(d, 'do my morning check', 'yours Sign in | Inbox\ndone All there.\n');
  await d.person.click('Email');
  await sleep(1800);
  assert.ok(d.agent.watching, 'they are still at it');
  await d.person.click('Next');
  d.world.page(1, 'Inbox - Example', HOME);
  await onward(d);
  await d.idle();
  assert.equal(d.requests.length, 1, 'and the model was never asked');
});
