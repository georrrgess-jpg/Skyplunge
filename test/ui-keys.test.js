'use strict';
// Typing while Bob waits for a yes: the real page of the bar, on a stand-in for the browser that presses keys the way Chromium does.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { open, working } = require('./bar-page');

test('a question that comes up while you type hears nothing of it, and nothing of it is lost', async (t) => {
  const p = await working(t);
  p.type('and then email it to ');
  p.ask();
  p.type('Sam at work', 90);
  p.wait(2000);
  p.type(' or at home');
  p.type(['Enter', ' ', 'Enter']);
  assert.deepEqual([p.answers, p.messages], [[], []]);
  assert.equal(p.text.value, 'and then email it to Sam at work or at home ');
  p.settled();
  p.type('too');
  assert.equal(p.focus, 'text');
  p.type(['Enter']);
  assert.deepEqual(p.messages, ['and then email it to Sam at work or at home too'], 'it can be sent once the question is settled');
});

test('with the keyboard opened for the question, a typed yes means yes and a typed no means no', async (t) => {
  for (const [words, yes] of [['yes', true], ['no', false], ['Yes.', true], ['NO!', false]]) {
    const p = await open(t);
    p.ask(8);
    p.wait(1500);
    p.keyboard();
    p.type(words);
    assert.deepEqual(p.answers, [], `${words}: not before Enter`);
    p.type(['Enter']);
    assert.deepEqual(p.answers, [{ id: 8, yes }], words);
    assert.deepEqual(p.messages, []);
    assert.equal(p.text.value, '');
    p.settled();
    assert.equal(p.focus, 'text', 'and one can type on');
  }
});

test('nothing else that is typed is an answer, wherever the keyboard was', async (t) => {
  for (const words of ['yes ', 'yes send it', 'no rush', 'y', 'n', 'ok', 'not now', 'yesno', 'yes no', ' ', '   ', 'what is this?']) {
    const p = await open(t);
    p.ask();
    p.wait(1500);
    p.keyboard();
    if (!words.trim()) for (let i = 0; i < 40 && p.focus !== 'text'; i++) p.type(['Tab']); // it starts on “Don’t”, which a space presses as it does every button
    p.type(words);
    assert.deepEqual(p.answers, [], `“${words}”`);
    if (words.trim() === 'yes') continue; // with Enter that is one
    p.type(['Enter']);
    assert.deepEqual([p.answers, p.messages, p.text.value], [[], [], words], `“${words}” and Enter`);
  }
});

test('a yes that was begun before the question is not an answer to it; typed again it is', async (t) => {
  for (const before of ['yes', 'ye', 'y', 'no']) {
    const p = await working(t);
    p.type(before);
    p.ask();
    p.wait(3000);
    if (before.startsWith('y')) p.type('yes'.slice(before.length));
    p.type(['Enter', 'Enter']);
    assert.deepEqual([p.answers, p.messages], [[], []], before);
    p.type('yes'); // the old word is marked, so this takes its place
    assert.equal(p.text.value, 'yes');
    p.type(['Enter']);
    assert.deepEqual(p.answers, [{ id: 7, yes: true }]);
  }
});

test('a yes typed for one question does not answer the next one', async (t) => {
  const p = await working(t);
  p.ask(7);
  p.wait(1500);
  p.type('yes');
  p.settled(); // by voice, or with the mouse
  p.ask(8, 'Empty the bin?');
  p.wait(1500);
  p.type(['Enter']);
  assert.deepEqual([p.answers, p.messages], [[], []]);
});

test('a yes one had typed before is not brought back as an answer', async (t) => {
  const p = await working(t);
  p.type([...'yes', 'Enter']);
  assert.deepEqual(p.messages, ['yes'], 'said to something else');
  p.ask();
  p.wait(1500);
  p.type(['ArrowUp', 'Enter']);
  assert.deepEqual(p.answers, []);
});

test('nobody answers within a second of the question, whatever they were typing', async (t) => {
  const p = await working(t);
  p.ask();
  p.type([...'yes', 'Enter'], 40);
  assert.deepEqual([p.answers, p.messages], [[], []]);
  p.wait(1000);
  p.type(['Enter']);
  assert.deepEqual(p.answers, [{ id: 7, yes: true }], 'it is still there to be sent');
});

test('a key that is held down answers nothing, nor sends what is half written', async (t) => {
  const p = await working(t);
  const hold = (key, ms) => { for (let i = 0; i < ms / 30; i++) (p.down(key, { repeat: true }), p.wait(30)); };
  p.type('and then');
  p.down(' ');
  p.ask();
  hold(' ', 1500);
  p.up(' ');
  assert.deepEqual(p.answers, []);
  // Enter, still down from the answer when that question is settled and the next one comes up.
  for (let i = 0; i < 40 && p.focus !== 'yes'; i++) p.type(['Tab']);
  assert.equal(p.focus, 'yes');
  p.down('Enter');
  assert.deepEqual(p.answers, [{ id: 7, yes: true }]);
  p.settled();
  hold('Enter', 300);
  p.ask(8);
  hold('Enter', 2500);
  p.up('Enter');
  assert.deepEqual([p.answers.length, p.messages], [1, []]);
  // Nor does one that was held on the way to a button.
  p.down('Enter');
  for (let i = 0; i < 40 && p.focus !== 'no'; i++) p.type(['Tab']);
  hold('Enter', 300);
  hold(' ', 300);
  p.up(' ');
  assert.equal(p.answers.length, 1);
});

test('the buttons can be reached with Tab and pressed, but letters always go into the text box', async (t) => {
  for (const key of ['Enter', ' ']) for (const id of ['yes', 'no']) {
    const p = await open(t);
    p.ask();
    p.wait(1500);
    p.keyboard();
    for (let i = 0; i < 40 && p.focus !== id; i++) p.type(['Tab']);
    p.wait(400); // it may begin there, and a key that comes with the opening of the box does not count
    p.type([key]);
    assert.deepEqual(p.answers, [{ id: 7, yes: id === 'yes' }]);
  }
  const p = await open(t);
  p.ask();
  p.wait(1500);
  p.keyboard();
  for (let i = 0; i < 40 && p.focus !== 'no'; i++) p.type(['Tab']);
  p.type([...'yes', 'Enter']);
  assert.deepEqual(p.answers, [{ id: 7, yes: true }], 'not a press on “Don’t”');
});

test('Escape and Ctrl+D put the text box away and leave the question open', async (t) => {
  const p = await working(t);
  p.type('and then');
  p.ask();
  p.wait(1500);
  p.type(['Escape']);
  assert.equal(p.text.value, '');
  p.type(['Escape']);
  p.down('d', { ctrlKey: true });
  assert.deepEqual([p.answers, p.messages], [[], []]);
});

test('a button that was used last does not catch the next key', async (t) => {
  // With the mouse, too soon after the question to count.
  const p = await open(t);
  p.ask();
  p.wait(100);
  p.mouse('no');
  p.wait(2000);
  p.type([' ', 'Enter']);
  assert.deepEqual(p.answers, []);
  // With Tab, and then the keyboard was put away and opened again.
  p.keyboard();
  for (let i = 0; i < 40 && p.focus !== 'no'; i++) p.type(['Tab']);
  p.keyboard(false);
  p.tell('mode', { typing: true, voice: true, muted: false });
  p.type([' '], 10);
  assert.deepEqual(p.answers, []);
  p.mouse('yes');
  assert.deepEqual(p.answers, [{ id: 7, yes: true }], 'and the mouse works as ever');
});

test('while a question is open the bar says how to answer it from the keyboard', async (t) => {
  const p = await open(t);
  p.ask();
  assert.equal(p.byId.hint.textContent, 'or say yes or no');
  assert.ok(!p.byId.composer.shown);
  p.keyboard();
  assert.match(p.byId.hint.textContent, /type yes or no/);
  p.tell('mode', { typing: true, voice: false, muted: false });
  assert.ok(p.byId.hint.shown, 'also with the voice off');
  assert.ok(p.byId.composer.shown);
});

test('Enter on other words during a question says what to do first and keeps the words', async (t) => {
  const p = await open(t);
  p.ask();
  p.keyboard();
  p.type([...'then mail it', 'Enter'], 10);
  assert.deepEqual(p.answers, []);
  assert.match(p.byId.hint.textContent, /first answer yes or no/i);
  assert.equal(p.byId.text.value, 'then mail it');
});

test('a yes that was sent just before a question came up does not approve it', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it?\nclick 5 5 Send\n' });
  r.talk.submit('send it');
  await sleep(30);
  assert.equal(r.questions.length, 1);
  r.talk.submit('yes'); // the page answers with the number of the question, so this was meant for something else
  await sleep(30);
  assert.ok(r.agent.approval, 'still waiting');
  assert.ok(!r.log.includes('click 5'));
  r.agent.answer(true, '', r.questions[0].id);
  await r.idle();
  assert.ok(r.log.includes('click 5'));
});

test('the list under the text box is worked with the arrows, and Enter sends what was typed unless a line is marked', async (t) => {
  const p = await open(t);
  p.tell('state', { state: 'ready', detail: '' });
  p.keyboard();
  p.type('draw');
  p.type(['Enter']);
  assert.deepEqual(p.messages, ['draw'], 'words are sent as they are, whatever is offered');
  p.type(['ArrowDown']);
  assert.equal(p.focus, 'text', 'the keyboard stays in the box');
  assert.equal(p.text['aria-activedescendant'], 'line0', 'a screen reader hears which line is marked');
  p.type(['Enter']);
  assert.deepEqual(p.messages, ['draw', 'What’s on my screen?']);
  p.type('/draw a f');
  p.type(['Enter']);
  assert.equal(p.text.value, 'Draw a flowchart of ', 'a line that needs more words waits for them');
  p.type('tea');
  p.type(['Enter']);
  assert.deepEqual(p.messages.at(-1), 'Draw a flowchart of tea');
  p.type('/zebra');
  p.type(['Enter']);
  assert.equal(p.messages.length, 3, 'a name that is not in the list is sent nowhere');
});

test('during a question the list is out of the way and answers nothing', async (t) => {
  const p = await working(t);
  p.type('/dra');
  p.ask();
  p.wait(1500);
  assert.equal(p.byId.palette.hidden, true);
  p.type(['ArrowDown', 'Enter']);
  assert.deepEqual([p.answers, p.messages], [[], []]);
});
