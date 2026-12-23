'use strict';
// Looking ahead and repeating: whole routes in one reply, each part only on the
// screen it was meant for, and many rounds from one set of lines.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { world } = require('./world');
const { parseLine } = require('../src/main/parser');
const { times } = require('../src/main/packs/look-ahead');
const { Rounds } = require('../src/main/packs/repeat');

const go = async (r, text = 'do the whole job') => {
  r.talk.submit(text);
  await sleep(5);
  await r.idle();
};
const until = async (ok, ms = 3000) => {
  for (const end = Date.now() + ms; Date.now() < end && !ok(); ) await sleep(5);
  assert.ok(ok());
};
const SHOP = {
  desk: { title: 'Notes', exe: 'notepad' },
  home: { title: 'Shop - Google Chrome', url: 'shop.com', words: 'Welcome', buttons: { Shoes: 'shoes' } },
  consent: { title: 'Shop - Google Chrome', words: 'We value your privacy', buttons: { 'Reject all': 'home' } },
  shoes: { title: 'Shoes | Shop - Google Chrome', words: 'Red shoe', buttons: { 'Red shoe': 'red' } },
  red: { title: 'Red shoe | Shop - Google Chrome', words: 'In stock', buttons: { 'Add to basket': 'basket' } },
  basket: { title: 'Basket | Shop - Google Chrome', words: '1 item' },
};

test('a whole route runs from one reply, across screens', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const w = world(r, SHOP, { start: 'desk' });
  r.script.push({ text: 'open shop.com\nif Reject all: press Reject all\nexpect Welcome\npress Shoes\nexpect Red shoe\npress Red shoe\nexpect In stock\npress Add to basket\nexpect 1 item\ndone The red shoes are in your basket.\n' });
  await go(r);
  assert.deepEqual(w.went, ['desk', 'home', 'shoes', 'red', 'basket']);
  assert.equal(r.requests.length, 1);
  assert.equal(r.captions.at(-1), 'The red shoes are in your basket.');
});

test('a usual detour is taken only when it is there', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const w = world(r, { ...SHOP, home: { ...SHOP.home, url: null }, consent: { ...SHOP.consent, url: 'shop.com' } }, { start: 'desk' });
  r.script.push({ text: 'open shop.com\nif Reject all | Decline: press\nexpect Welcome\nunless Basket | Checkout: press Shoes\nexpect Red shoe\ndone Here are the shoes.\n' });
  await go(r);
  assert.deepEqual(w.went, ['desk', 'consent', 'home', 'shoes']);
  assert.equal(r.requests.length, 1);
});

test('when the expected screen does not come, nothing after it runs and the model hears why', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, { ...SHOP, home: { ...SHOP.home, buttons: { Shoes: 'login' } }, login: { title: 'Sign in - Google Chrome', words: 'Password' } }, { start: 'home' });
  r.script.push({ text: 'press Shoes\nexpect Red shoe | Blue shoe\ntype my secret plans\nkey enter\ndone Bought.\n' }, { text: 'done It wants you to sign in first.\n' });
  const { expect } = times;
  t.after(() => (times.expect = expect));
  assert.ok(expect <= 8000, 'seconds, not long');
  times.expect = 400;
  const t0 = Date.now();
  r.talk.submit('get the shoes');
  await until(() => r.requests.length === 2, 3000);
  assert.ok(Date.now() - t0 >= 400);
  await r.idle();
  assert.ok(!r.log.some((l) => /secret|enter/.test(l)), r.log.join());
  assert.match(r.lastText(), /Expected “Red shoe” or “Blue shoe”.*“Sign in - Google Chrome” is in front.*3 later commands were not run/);
  assert.deepEqual(r.captions, ['It wants you to sign in first.']);
});

test('words left over from the last screen do not count as the next one', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const list = { title: 'Orders - Google Chrome', words: 'Sent orders', buttons: { Finish: 'sent' } };
  const w = world(r, { list, sent: { title: 'Orders - Google Chrome', words: 'Sent. Thank you', buttons: { Next: 'list' } } }, { start: 'list', ms: 300 });
  r.screen.settle = ({ expectChange }) => sleep(expectChange ? 350 : 5); // the picture changes when the page does
  let sawIt = '';
  const { type } = r.input;
  r.input.type = async (s) => ((sawIt = w.at), type(s));
  r.uia.nameAt = async () => '';
  r.script.push({ text: 'press Finish\nexpect Sent\ntype thanks\ndone ok\n' });
  await go(r);
  assert.equal(sawIt, 'sent', 'it waited for the new screen');
});

test('waiting ends the moment the title changes, not at the next slow look', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, SHOP, { start: 'home', ms: 100 });
  r.uia.sees = () => sleep(1200).then(() => false); // a big page takes its time
  r.uia.text = () => sleep(1200).then(() => '');
  r.agent.before = 'something else';
  r.script.push({ text: 'press Shoes\nexpect Shoes\ndone ok\n' });
  let at = 0;
  r.input.click = async (x) => { r.log.push(`click ${x}`); setTimeout(() => { r.input.windows = [{ id: 1, exe: 'chrome', front: true, title: 'Shoes | Shop - Google Chrome' }]; at = Date.now(); }, 60); };
  r.uia.nameAt = async () => '';
  r.talk.submit('show me shoes');
  await until(() => at);
  await r.idle();
  assert.ok(Date.now() - at < 1600);
  assert.equal(r.requests.length, 1);
});

test('conditions keep the safety checks, and an odd line is told, not guessed', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, { mail: { title: 'Mail - Google Chrome', words: '', buttons: { 'Send now': 'mail' } } }, { start: 'mail' });
  r.uia.nameAt = async () => 'Send now';
  r.script.push({ text: 'if Send now: press\n' }, { text: 'done ok\n' });
  r.talk.submit('look at my mail');
  await until(() => r.questions.length === 1);
  r.agent.answer(false);
  await r.idle();
  assert.ok(!r.log.some((l) => /click/.test(l)));
  assert.deepEqual(parseLine('if 9:00 | Error: retry: key f5'), { op: 'if', names: ['9:00', 'Error: retry'], then: { op: 'key', combos: [['f5']] } });
  assert.throws(() => parseLine('if Error press Retry'), /needs words, a colon/);
  assert.throws(() => parseLine('expect  '), /needs words/);
  assert.throws(() => parseLine('if Error: fly away'), /needs words, a colon/);
});

test('a condition always gets its one look, however slow the machine is', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, { home: { title: 'Shop', words: 'Reject all', buttons: { 'Reject all': 'home' } } }, { start: 'home' });
  const { foregroundTitle } = r.input;
  r.input.foregroundTitle = () => { for (const end = Date.now() + 4; Date.now() < end; ); return foregroundTitle(); };
  r.script.push({ text: 'if Reject all: press\ndone ok\n' });
  await go(r, 'open the shop and look around');
  assert.ok(r.log.includes('click 100'));
});

// --- repeating ---------------------------------------------------------------------
const FILES = { files: { title: 'Downloads - File Explorer', exe: 'explorer', words: 'files', buttons: { 'a.pdf': null, 'b.pdf': null, 'c.pdf': null, 'd.pdf': null } } };
const lines = (r) => r.log.filter((l) => !/^focus/.test(l));

test('one set of lines does every item, and the first round runs while they are still coming', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, FILES, { start: 'files' });
  const states = [];
  r.talk.on('state', (s) => states.push(s.detail));
  r.script.push({ text: 'each a.pdf ; 2024-a.pdf | b.pdf ; 2024-b.pdf | c.pdf ; 2024-c.pdf\n  press {1}\n  key f2\n  type {2}\\n\nend\ndone All three are renamed.\n' });
  await go(r, 'rename the three files');
  assert.deepEqual(lines(r), ['click 100', 'key f2', 'type 2024-a.pdf\n', 'click 101', 'key f2', 'type 2024-b.pdf\n', 'click 102', 'key f2', 'type 2024-c.pdf\n']);
  assert.equal(r.requests.length, 1);
  assert.ok(states.includes('Pressing b.pdf (2 of 3)'), states.join('; '));
  assert.equal(r.captions.at(-1), 'All three are renamed.');
});

test('the short forms: one line, a number of times, until something shows', async (t) => {
  const r = rig(t);
  await r.talk.start();
  let left = 3;
  const w = world(r, { feed: { title: 'Feed - Google Chrome', words: 'posts', buttons: { 'Load more': (x) => { if (!--left) x.screens.feed.words = 'No more posts'; x.show('feed'); } } } }, { start: 'feed' });
  r.uia.sees = async (_w, names) => names.some((n) => r.uia.words.includes(n));
  r.script.push({ text: 'repeat 30 until No more posts\npress Load more\nend\neach Home | Mail: tab {item}\nrepeat 3\nkey down\ntype row {n*2+1}\n' }, { text: 'done ok\n' });
  r.agent.goToTab = async (name) => r.log.push(`tab ${name}`);
  await go(r);
  assert.equal(w.went.length, 4);
  assert.deepEqual(lines(r), ['click 100', 'click 100', 'click 100', 'tab Home', 'tab Mail', 'key down', 'type row 3', 'key down', 'type row 5', 'key down', 'type row 7'], 'a missing end closes with the reply');
  assert.match(r.lastText(), /“No more posts” showed after 3 rounds.*All 2 rounds are done.*All 3 rounds are done/);
});

test('the first surprise pauses it, and resume goes on from there', async (t) => {
  const r = rig(t, { approval: 'never' });
  await r.talk.start();
  world(r, FILES, { start: 'files' });
  delete r.uia.buttons['c.pdf'];
  r.input.onKey = () => r.views.splice(0, 9, String.fromCharCode(33 + r.log.length * 11)); // every key shows
  r.script.push({ text: 'each a.pdf | b.pdf | c.pdf | d.pdf\npress {item}\nkey delete\nend\ndone Gone.\n' }, { text: 'resume 4\ndone Three are gone, c.pdf was not there.\n' });
  await go(r, 'clear these files');
  assert.match(JSON.stringify(r.requests[1].input), /press c\.pdf\W+ failed.*paused in round 3 of 4 \(c\.pdf\)\. Rounds 1 to 2 are done.*resume 4\W+ leaves it out/);
  assert.equal(r.log.filter((l) => l === 'key delete').length, 3);
  assert.equal(r.captions.at(-1), 'Three are gone, c.pdf was not there.');
});

test('another window or a screen that stands still counts as a surprise', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'list.txt - Notepad', exe: 'notepad', front: true }];
  let n = 0;
  r.input.onKey = (k) => k === 'ctrl+d' && ++n === 3 && (r.input.windows = [{ id: 9, title: 'Save changes?', exe: 'notepad', front: true }, { ...r.input.windows[0], front: false }]);
  r.script.push({ text: 'repeat 10\nkey down\nkey ctrl+d\nend\ndone Done.\n' }, { text: 'done It asks whether to save.\n' });
  await go(r, 'delete every second line');
  assert.equal(n, 3);
  assert.match(r.lastText(), /“Save changes\?” came to the front.*paused before round 4 of 10.*Rounds 1 to 3 are done/);
  // At the end of a list the keys do nothing any more.
  r.input.windows = [{ id: 1, title: 'list.txt - Notepad', exe: 'notepad', front: true }];
  let downs = 0;
  r.input.onKey = (k) => k === 'ctrl+d' && r.views.splice(0, 9, String.fromCharCode(33 + Math.min(4, ++downs) * 13));
  r.views.push('!');
  r.script.push({ text: 'repeat 50\nkey down\nkey ctrl+d\nend\ndone Done.\n' }, { text: 'done That was the end of the list.\n' });
  await go(r, 'delete every second line');
  assert.equal(downs, 5);
  assert.match(r.lastText(), /did not change in that round/);
});

const MAIL = { list: { title: 'Trash - Google Chrome', exe: 'chrome', words: 'mail', buttons: { Ann: null, Bob: null, Cy: null, 'Delete forever': null } } };
const deletes = (r) => r.log.filter((l) => l === 'click 103').length;
const named = (r) => (r.uia.nameAt = async (x) => Object.entries(r.uia.buttons).find(([, b]) => b.x === x)?.[0] || '');

test('one yes covers every round only when the question gave the number', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, MAIL, { start: 'list' });
  named(r);
  r.script.push({ text: 'each Ann | Bob | Cy\npress {item}\npress Delete forever\nend\ndone Gone.\n' });
  r.talk.submit('clear out the trash');
  await until(() => r.questions.length === 1);
  assert.equal(r.questions[0].question, 'Click “Delete forever”, 3 times in all: Ann, Bob and Cy?');
  r.agent.answer(true);
  await r.idle();
  assert.equal(r.questions.length, 1);
  assert.equal(deletes(r), 3);
  // A yes in advance counts when it named the number and the deed.
  for (const [confirm, questions] of [['Delete these 3 messages?', 1], ['Delete these messages?', 2], ['Tidy up 3 messages?', 2]]) {
    r.questions.length = r.log.length = 0;
    r.script.push({ text: `confirm ${confirm}\neach Ann | Bob | Cy\npress {item}\npress Delete forever\nend\ndone Gone.\n` });
    r.talk.submit('clear out the trash');
    for (let i = 1; i <= questions; i++) {
      await until(() => r.questions.length === i);
      r.agent.answer(true);
    }
    await r.idle();
    assert.equal(r.questions.length, questions, confirm);
    assert.equal(deletes(r), 3);
  }
});

test('one yes never covers another question that comes up in a later round', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const w = world(r, MAIL, { start: 'list' });
  // The third time the same button is called something else.
  r.uia.nameAt = async (x) => { const n = Object.entries(r.uia.buttons).find(([, b]) => b.x === x)?.[0] || ''; return n === 'Delete forever' && deletes(r) === 1 ? 'Delete the whole account' : n; };
  assert.equal(w.at, 'list');
  r.script.push({ text: 'each Ann | Bob | Cy\npress {item}\npress Delete forever\nend\ndone Gone.\n' }, { text: 'done I left it at one.\n' });
  r.talk.submit('clear out the trash');
  await until(() => r.questions.length === 1);
  assert.match(r.questions[0].question, /3 times in all/);
  r.agent.answer(true);
  await until(() => r.questions.length === 2);
  assert.equal(r.questions[1].question, 'Click “Delete the whole account”, 2 times in all: Bob and Cy?');
  assert.equal(deletes(r), 1, 'nothing is pressed before the answer');
  r.agent.answer(false);
  await r.idle();
  assert.equal(deletes(r), 1);
});

test('a yes ends with a stop: what is left is asked about again', async (t) => {
  const r = rig(t);
  await r.talk.start();
  world(r, MAIL, { start: 'list' });
  named(r);
  const { click } = r.input;
  r.input.click = async (x, ...a) => (await click(x, ...a), x === 103 && r.talk.stopEverything());
  r.script.push({ text: 'each Ann | Bob | Cy\npress {item}\npress Delete forever\nend\ndone Gone.\n' });
  r.talk.submit('clear out the trash');
  await until(() => r.questions.length === 1);
  r.agent.answer(true);
  await r.idle();
  assert.equal(deletes(r), 1);
  r.talk.submit('carry on');
  await until(() => r.questions.length === 2);
  assert.match(r.questions[1].question, /2 times in all: Bob and Cy|3 times in all/);
  r.agent.answer(false);
  await r.idle();
  assert.equal(deletes(r), 1);
});

test('stopped in the middle of a round, it goes on with the very next line', async (t) => {
  const run = async (stopAt, script = 'each Ann | Bob | Cy\nkey f2\ntype {item}\\n\nkey tab\nend\ndone Named.\n') => {
    const r = rig(t);
    await r.talk.start();
    r.input.windows = [{ id: 1, title: 'Names - Sheet', exe: 'sheet', front: true }];
    r.screen.settle = () => sleep(5);
    const { type, combo } = r.input;
    const watch = (f) => async (...a) => { await f(...a); if (r.log.length === stopAt) r.talk.stopEverything(); };
    Object.assign(r.input, { type: watch(type), combo: watch(combo) });
    r.script.push({ text: script });
    await go(r, 'fill in the three names');
    assert.equal(r.log.length, stopAt);
    await r.talk.submit('carry on');
    await r.idle();
    return r;
  };
  const all = ['key f2', 'type Ann\n', 'key tab', 'key f2', 'type Bob\n', 'key tab', 'key f2', 'type Cy\n', 'key tab'];
  for (const stopAt of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = await run(stopAt);
    assert.deepEqual(r.log, all, `stopped after ${stopAt}`);
    assert.equal(r.requests.length, 1);
  }
  // A text that was cut short is for the model to look at.
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'Names - Sheet', exe: 'sheet', front: true }];
  const { Aborted } = require('../src/main/input');
  let n = 0;
  r.input.type = async (s, signal) => { r.log.push(`type ${s.slice(0, 2)}`); if (++n === 2) { r.talk.stopEverything(); assert.ok(signal.aborted); throw new Aborted(); } };
  r.script.push({ text: 'each Anna | Bella | Cleo: type {item}\ndone Named.\n' }, { text: 'done Bella is only half there.\n' });
  await go(r, 'fill in the three names');
  await r.talk.submit('carry on');
  await r.idle();
  assert.equal(n, 2);
  assert.match(r.lastText(), /Bella.*Each round was: type \{item\}/);
});

test('resume does not type into whatever is in front', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const list = { id: 1, title: 'list.txt - Notepad', exe: 'notepad', front: true }, mail = { id: 2, title: 'Compose - Gmail - Google Chrome', exe: 'chrome', front: true };
  r.input.windows = [list];
  let n = 0;
  r.input.onKey = (k) => k === 'ctrl+d' && ++n === 2 && (r.input.windows = [mail, { ...list, front: false }]);
  r.script.push({ text: 'repeat 5\nkey ctrl+d\nend\ndone Done.\n' }, { text: 'resume\ndone Done.\n' }, { text: 'focus Notepad\nresume\ndone All done.\n' });
  await go(r, 'delete five lines');
  assert.match(r.lastText(), /“Compose - Gmail - Google Chrome” is in front, but the rounds belong in “list\.txt - Notepad”/);
  assert.equal(n, 5);
  assert.equal(r.captions.at(-1), 'All done.');
});

test('a round looks without taking a whole picture, and waits only as long as the first ones needed', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'list.txt - Notepad', exe: 'notepad', front: true }];
  let grabs = 0, looks = 0;
  const { grab } = r.screen, waits = [];
  r.screen.grab = async () => (grabs++, grab());
  r.screen.look = async () => new Uint8Array(400).fill(++looks * 20);
  r.screen.settle = ({ max, idle }) => (idle === 60 ? (waits.push(max), sleep(100)) : sleep(5)); // each round takes 100 ms to come to rest
  r.script.push({ text: 'repeat 6\nkey ctrl+d\nend\ndone Gone.\n' });
  await go(r, 'delete six rows');
  assert.equal(grabs, 1, 'only the one for the model');
  assert.equal(looks, 5);
  assert.deepEqual(waits.slice(0, 2), [700, 700]);
  assert.ok(waits.slice(2).every((w) => w >= 120 && w <= 350), waits.join());
  const patience = (...waits) => Object.assign(new Rounds({ count: 9 }), { waits }).patience();
  assert.equal(patience(710, 705), 120, 'next to a film it never comes to rest, so it is not waited for every time');
  assert.equal(patience(100, 200, 310), 465, 'one that takes longer gets longer');
  assert.equal(patience(20, 690), 700);
});

test('rounds that only move about do not wait for the screen each time, but still notice a standstill and another window', async (t) => {
  const run = async (body, { onKey = () => {}, rounds = 20 } = {}) => {
    const r = rig(t);
    await r.talk.start();
    const n = { keys: 0, looks: 0, waits: 0, shown: 0 };
    r.input.windows = [{ id: 1, title: 'list.txt - Notepad', exe: 'notepad', front: true }];
    r.input.onKey = () => (n.keys++, n.shown++, onKey(r, n));
    r.screen.look = async () => (n.looks++, new Uint8Array(400).fill((n.shown % 12) * 20));
    r.screen.settle = ({ idle }) => (idle === 60 && n.waits++, sleep(2));
    r.script.push({ text: `repeat ${rounds}\n${body}\nend\ndone ok\n` });
    await go(r, 'go down the list');
    return { r, ...n };
  };
  const light = await run('key shift+down');
  assert.deepEqual([light.keys, light.r.requests.length], [20, 1]);
  assert.ok(light.looks <= 5 && light.waits <= 6, `${light.looks} looks and ${light.waits} waits for 20 rounds`);
  // Enter could agree to something, and so could a letter, so there every round is looked at.
  for (const body of ['key down\nkey enter', 'key y', 'key delete', 'key tab\ntype x', 'key alt+down']) assert.equal((await run(body, { rounds: 6 })).looks, 5, body);
  const end = await run('key down', { onKey: (_r, n) => (n.shown = Math.min(n.keys, 6)) });
  assert.ok(end.keys <= 12, `${end.keys} keys, of which 6 did something`);
  assert.match(end.r.lastText(), /did not change in the last rounds/);
  const other = await run('key down', { onKey: (r, n) => n.keys === 6 && (r.input.windows = [{ id: 9, title: 'Save changes?', exe: 'other', front: true }]) });
  assert.equal(other.keys, 6, 'at once');
  assert.match(other.r.lastText(), /“Save changes\?” came to the front.*paused before round 7 of 20/);
});

test('a different message each time names everybody, or asks each time; a no ends it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: '#general - Discord', exe: 'discord', front: true }];
  r.input.title = '#general - Discord';
  r.script.push({ text: 'each Hi Ann | Hi Bob | Hi Cy\ntype {item}\\n\nend\ndone Sent.\n' });
  r.talk.submit('greet them');
  await until(() => r.questions.length === 1);
  assert.equal(r.questions[0].question, 'Send “Hi Ann”, and the same for Hi Bob and Hi Cy?');
  r.agent.answer(false);
  await r.idle();
  assert.deepEqual(r.log, []);
  assert.doesNotMatch(r.lastText(), /resume/, 'a no is final');
  const many = Array.from({ length: 12 }, (_, i) => `Hello number ${i}`).join(' | ');
  r.questions.length = 0;
  r.script.push({ text: `each ${many}\ntype {item}\\n\nend\ndone Sent.\n` });
  r.talk.submit('greet them all');
  await until(() => r.questions.length === 1);
  assert.equal(r.questions[0].question, 'Send “Hello number 0”?', 'too many to name');
  r.agent.answer(true);
  await until(() => r.questions.length === 2);
  assert.equal(r.log.length, 1);
  r.talk.stopEverything();
  await r.idle();
  assert.equal(r.log.length, 1);
});

test('stop ends a repetition at once, and there is a limit to it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'repeat 100\nkey down\nwait 40\nend\n' });
  r.screen.settle = () => sleep(15);
  r.talk.submit('keep going down');
  await until(() => r.log.length >= 3);
  r.talk.stopEverything();
  const n = r.log.length;
  await sleep(120);
  assert.ok(r.log.length <= n + 1);
  assert.ok(!r.agent.running);
  for (const bad of ['repeat 5000', 'repeat', 'repeat some', 'each  ', `each ${'x | '.repeat(120)}`]) assert.throws(() => parseLine(bad), bad);
  r.script.push({ text: 'each a | b\nrepeat 3\nkey down\nend\nend\n' }, { text: 'done ok\n' });
  await go(r);
  assert.match(r.lastText(), /cannot hold another/);
});

test('a program that shows what was done only a moment later is not taken for a standstill', async (t) => {
  const r = rig(t);
  await r.talk.start();
  let shown = 0, keys = 0;
  r.input.windows = [{ id: 1, title: 'Orders - Chrome', exe: 'chrome', front: true }];
  r.input.onKey = () => setTimeout(() => shown++, ++keys > 2 ? 300 : 0);
  r.screen.look = async () => new Uint8Array(400).fill((shown % 12) * 20);
  r.screen.settle = () => sleep(5);
  r.script.push({ text: 'repeat 5\nkey enter\nend\ndone ok\n' });
  await go(r, 'confirm the five orders');
  assert.equal(keys, 5);
  assert.equal(r.requests.length, 1);
});

test('rounds that only copy or look things up are not taken for a standstill', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.views.push('a');
  r.chats.push('One.', 'Two.', 'Three.', 'Four.');
  r.script.push({ text: 'each Ana | Ben | Cleo | Dan: aside {item}: write two lines of thanks for {item}\ndone They are on their way.\n' });
  r.talk.submit('write a thank-you note for each of the four');
  await r.idle();
  assert.equal(r.requests.length, 1);
  assert.equal(r.captions[0], 'They are on their way.');
  // Typing that never shows up does count.
  r.script.push({ text: 'each a | b | c | d: type {item} and more\ndone ok\n' }, { text: 'done Clicked first.\n' });
  r.talk.submit('type these into the list');
  await r.idle();
  assert.match(r.lastText(), /did not change in that round/);
});

test('a list for a round may have commas, as long as there is no bar', () => {
  const items = (line) => parseLine(line).items.map((x) => x[0]);
  assert.deepEqual(items('each Alice, Bob, Carol'), ['Alice', 'Bob', 'Carol']);
  assert.deepEqual(items('each Alice, Bob and Carol: press {item}'), ['Alice', 'Bob', 'Carol']);
  assert.deepEqual(items('each Doe, Jane | Smith, John'), ['Doe, Jane', 'Smith, John']);
  assert.deepEqual(items('each report.pdf'), ['report.pdf']);
  assert.deepEqual(items('each Report.pdf, Notes.txt: file {item}'), ['Report.pdf', 'Notes.txt']);
  assert.deepEqual(items('each Paris, France: type {item}'), ['Paris, France']);
  assert.equal(items('each New York, NY and Boston, MA: type {item}').length, 1, 'no telling what belongs together');
});
