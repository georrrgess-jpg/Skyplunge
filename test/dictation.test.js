'use strict';
// "Take dictation": what is said is written, at the right place, with signs and changes by voice, without the model.
const test = require('node:test');
const assert = require('node:assert/strict');
const { heard } = require('../src/main/dictation/words');
const { rig, sleep } = require('./rig');
const dictation = require('../src/main/parts/dictation');

const writes = (said, text, ends = false) => assert.deepEqual([heard(said).text, heard(said).ends], [text, ends], said);

test('signs are written, words that sound like signs stay words', () => {
  writes('Hello comma how are you question mark', 'Hello, how are you?');
  writes('Hello, comma, how are you? Question mark.', 'Hello, how are you?');
  writes('Dear Anna, comma, new line, thank you for the flowers. Period. New paragraph. We loved them.', 'Dear Anna,\nThank you for the flowers.\n\nWe loved them', true);
  writes('Shopping list, colon, bullet point, milk, bullet point, eggs.', 'Shopping list:\n- Milk\n- Eggs', true);
  writes('He said, open quote, I am late, close quote, and left.', 'He said, "I am late" and left', true);
  writes('It costs $20 open parenthesis with tax close parenthesis', 'It costs $20 (with tax)');
  writes('My email is anna dot smith at gmail dot com.', 'My email is anna.smith@gmail.com', true);
  writes('The meeting is on Monday, no, I mean Tuesday, at 3.', 'The meeting is on Tuesday at 3', true);
  writes('cap hello all caps urgent', 'Hello URGENT');
  writes('I would like, um, two of them.', 'I would like two of them', true);
  writes('Um, we are late.', 'We are late', true);
  writes('Um.', '');
  for (const t of ['The Victorian period was long', 'Add a dash of salt', 'A new line of products', 'The capital city of France', 'The word comma is long']) writes(t, t);
  // Said last, the name is the sign.
  writes('Dear John comma new line thank you for the letter period', 'Dear John,\nThank you for the letter.');
  writes('The Victorian period was long period', 'The Victorian period was long.');
  for (const t of ['I love the Victorian period', 'Write the word period', 'Write the letter period for me']) writes(t, t);
  // The names are everyday words as well, and then nobody has asked for a sign.
  for (const t of ['We had to dash to the store', 'I must dash', 'She ran the hundred yard dash', 'They want to slash prices', 'The company will slash the budget', 'It was a rough period for us', 'It is a busy period at work', 'He is in his golden period', 'A two week period before Easter',
    'There is a question mark over the deal', 'Put a question mark at the end', 'There is a big question mark', 'Faster than a speeding bullet']) writes(t, t);
  writes('Is it that one question mark', 'Is it that one?');
  writes('Is that right question mark I think so period', 'Is that right? I think so.');
  writes('Thanks for the update period', 'Thanks for the update.');
  writes('My bad period See you at five', 'My bad. See you at five');
  writes('and slash or', 'and/or');
  writes('He slash she can come', 'He/she can come');
  writes('I need to go dash now', 'I need to go – now');
  assert.equal(heard('Hi Bob, thanks for your letter.').text, 'Hi Bob, thanks for your letter', 'a letter to somebody of his name');
  assert.equal(heard('Bob, open Chrome.').aside, 'open Chrome.');
  assert.deepEqual(['spell that T I M', "it's spelled A N N.", 'spell that S-I-O-B-H-A-N', 'spell that I B M'].map((s) => heard(s).to), ['Tim', 'Ann', 'Siobhan', 'IBM']);
});

/** A document with a cursor, and Bob with nothing but the part for this. */
function desk(t, { pause = sleep, app = { exe: 'winword', title: 'Letter - Word' } } = {}) {
  const b = rig(t), doc = { text: '', from: 0, to: 0, keys: [], bold: [] };
  b.input.windows = [{ id: 2, front: true, ...app }];
  const put = (s) => ((doc.text = doc.text.slice(0, doc.from) + s + doc.text.slice(doc.to)), (doc.from = doc.to = doc.from + s.length));
  b.input.type = async (s) => put(s);
  b.input.combo = async (k) => {
    const keys = k.join('+');
    doc.keys.push(keys);
    if (keys === 'backspace') {
      if (doc.from === doc.to) doc.from = Math.max(0, doc.from - 1);
      put('');
    } else if (keys === 'shift+left') doc.from--;
    else if (keys === 'right') doc.from = doc.to;
    else if (keys === 'ctrl+b' && doc.from < doc.to) doc.bold.push(doc.text.slice(doc.from, doc.to));
    else if (/enter$/.test(keys)) put('\n');
  };
  b.uia.before = async (words, { select } = {}) => {
    const there = doc.text.slice(0, doc.to).endsWith(words);
    if (there && select) doc.from = doc.to - words.length;
    return there;
  };
  b.uia.behind = async (n) => ({ text: doc.text.slice(Math.max(0, doc.from - n), doc.from), readonly: null });
  doc.click = (at = doc.text.length) => ((doc.from = doc.to = at), b.input.emit('user', { x: 1, y: 1, pressed: true }));
  const buttons = {};
  const part = dictation({ talk: b.talk, agent: b.agent, input: b.input, uia: b.uia, settings: b.agent.settings, windows: () => ({}), listen: (_, ch, fn) => (buttons[ch] = fn), dictationTimes: { stopMs: 60, handsMs: 30 } });
  const said = async (...list) => {
    for (const s of list) {
      b.say(s);
      await part.scribe.busy;
      await pause(5);
    }
  };
  return { ...b, doc, said, part, buttons };
}

test('takes dictation until told to stop: sentences run on, and what is wrong is taken back by voice', async (t) => {
  // Keep the 5 ms between phrases separate from the 60 ms of deliberate
  // silence, even when a loaded test runner wakes two timers together.
  let pause = sleep;
  const b = desk(t, { pause: (ms) => pause(ms) });
  await b.talk.start();
  const bar = [];
  b.talk.on('state', (s) => s.state === 'ready' && bar.push(s.detail));
  await b.said('Take dictation.');
  assert.match(b.captions.at(-1), /stop dictation/);
  assert.equal(bar.at(-1), 'Writing down what you say');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  pause = (ms) => t.mock.timers.tick(ms);
  await b.said('Dear Anna, comma, new line.', 'Thank you for the flowers.', 'And for the cake.');
  assert.equal(b.doc.text, 'Dear Anna,\nThank you for the flowers and for the cake', 'a pause in a sentence does not end it');
  await b.said('We loved both of them.');
  assert.equal(b.doc.text, 'Dear Anna,\nThank you for the flowers and for the cake. We loved both of them');
  await b.said('Scratch that.');
  assert.equal(b.doc.text, 'Dear Anna,\nThank you for the flowers and for the cake.');
  await b.said('We loved it, and Tom took two pieces.', 'Change Tom to Peter.');
  assert.match(b.doc.text, /cake\. We loved it, and Peter took two pieces$/);
  await b.said('Delete the last two words.');
  assert.match(b.doc.text, /and Peter took$/);
  await b.said('three pieces.', 'Make that bold.', 'See you soon exclamation mark');
  assert.deepEqual(b.doc.bold, ['three pieces']);
  assert.match(b.doc.text, /took three pieces\. See you soon!$/);
  await b.said('Open Chrome and turn it up.');
  assert.match(b.doc.text, /See you soon! Open Chrome and turn it up$/, 'orders are words like any other');
  assert.ok(!b.log.some((l) => /launch|browser|volume/.test(l)), 'and nothing was done about them');
  t.mock.timers.tick(54); // 5 ms from said() plus 54 ms
  await b.part.scribe.busy;
  assert.match(b.doc.text, /turn it up$/, 'still waiting one millisecond before the deadline');
  t.mock.timers.tick(1);
  await b.part.scribe.busy;
  assert.match(b.doc.text, /turn it up\.$/, 'the full stop comes once they have been quiet for a while');
  t.mock.timers.reset();
  pause = sleep;
  await b.said('Stop dictation.');
  await sleep(10);
  assert.match(b.captions.at(-1), /Dictation is off\. \d+ words written/);
  assert.equal(bar.at(-1), '');
  const was = b.doc.text;
  await b.said('Open Chrome.');
  await sleep(20);
  assert.equal(b.doc.text, was);
  assert.ok(b.log.some((l) => /launch|browser/.test(l)), 'he works as ever again');
  assert.equal(b.requests.length + b.asides.length, 0, 'no model was asked');
});

test('the full stop also comes after a word was put right, and a cursor that has gone unnoticed erases nothing', async (t) => {
  const b = desk(t);
  await b.talk.start();
  await b.said('Take dictation.', 'Dear Anna, comma, new line.', 'Tom took two pieces.', 'Change Tom to Peter.');
  assert.equal(b.doc.text, 'Dear Anna,\nPeter took two pieces');
  await sleep(110);
  assert.equal(b.doc.text, 'Dear Anna,\nPeter took two pieces.');
  // They tap Home so quickly that nobody sees the key go down.
  b.doc.from = b.doc.to = 'Dear Anna,\n'.length;
  b.say('Scratch that.');
  await b.part.scribe.busy;
  assert.equal(b.doc.text, 'Dear Anna,\nPeter took two pieces.');
  assert.match(b.captions.at(-1), /cursor has moved/);
  b.doc.from = b.doc.to = b.doc.text.length; // and End, just as quickly
  await b.said('We went home.');
  assert.equal(b.doc.text, 'Dear Anna,\nPeter took two pieces. We went home');
});

test('a short breath in the middle of a sentence is no full stop, a longer one is', async (t) => {
  const b = desk(t), { talk } = b;
  await talk.start();
  await b.said('Take dictation.');
  const speaks = async (text, pause) => {
    await sleep(pause);
    talk.speechStart();
    talk.sounded({ quiet: 256, sinks: 2, bends: 0, fades: 3, held: 0 });
    talk.speechEnd(true);
    talk.onFinal(text);
    await b.part.scribe.busy;
  };
  await speaks('The first column of this table.', 0);
  await speaks('Is much too narrow.', 20);
  assert.equal(b.doc.text, 'The first column of this table is much too narrow');
  talk.lastWord -= 700;
  await speaks('Nobody can read it.', 0);
  assert.equal(b.doc.text, 'The first column of this table is much too narrow. Nobody can read it');
});

test('never a word into a password box or into nothing: they wait until a place is clicked', async (t) => {
  const b = desk(t, { app: { exe: 'chrome', title: 'Sign in - Google Chrome' } });
  await b.talk.start();
  await b.said('Start dictation');
  b.uia.focusedIsPassword = async () => true;
  await b.said('Hello there.');
  assert.equal(b.doc.text, '');
  assert.match(b.captions.at(-1), /password/);
  b.uia.focusedIsPassword = async () => false;
  b.uia.editable = false;
  await b.said('This is for the comment box.');
  assert.equal(b.doc.text, '');
  b.uia.editable = true;
  b.doc.click();
  // Catch-up and the final punctuation run on separate timers after the click.
  for (let i = 0; i < 120 && !b.doc.text.endsWith('box.'); i++) await sleep(10);
  assert.equal(b.doc.text, 'Hello there. This is for the comment box.', 'nothing was lost');
  b.uia.editable = false;
  b.uia.behind = async () => ({ text: '', readonly: true });
  await b.said('Not on the page itself.');
  assert.ok(!/itself/.test(b.doc.text));
  b.uia.behind = async () => ({ text: 'ox.', readonly: false }); // a box that does not say it is one
  b.doc.click();
  for (let i = 0; i < 120 && !b.doc.text.includes('itself'); i++) await sleep(10);
  assert.match(b.doc.text, /comment box\. Not on the page itself/);
});

test('once they have clicked somewhere else he takes back only what he can be sure of', async (t) => {
  const b = desk(t);
  await b.talk.start();
  await b.said('Take dictation', 'One sentence for the end of it.');
  b.doc.click(3);
  await b.said('Scratch that.');
  assert.equal(b.doc.text, 'One sentence for the end of it', 'the cursor stands elsewhere, so nothing is erased');
  assert.match(b.captions.at(-1), /cursor has moved/);
});

test('at another place he sees what stands before the cursor, and a key pressed by the way changes nothing', async (t) => {
  const b = desk(t);
  b.doc.text = 'They said yes.';
  b.doc.click();
  await b.talk.start();
  await b.said('Take dictation');
  await b.said('We were glad about it.');
  assert.equal(b.doc.text, 'They said yes. We were glad about it');
  b.doc.click(); // the cursor is where it was
  await b.said('Scratch that.', 'and went home');
  assert.equal(b.doc.text, 'They said yes. And went home');
  b.doc.click(9);
  await b.said('at once');
  assert.equal(b.doc.text, 'They said at once yes. And went home');
});

test('“stop” ends it at once, and Bob can be asked for something in between', async (t) => {
  const b = desk(t);
  await b.talk.start();
  await b.said('Take dictation', 'Some words.', 'Bob, open Spotify.');
  await sleep(20);
  assert.equal(b.doc.text, 'Some words');
  assert.ok(b.log.some((l) => /spotify/i.test(l)));
  await b.said('Stop.');
  assert.equal(b.part.scribe.active, false);
});

test('“type hello comma world” writes that, on this PC; what has to be made up goes to the model', async (t) => {
  const b = desk(t);
  await b.talk.start();
  await b.said('Type hello comma world exclamation mark');
  await sleep(20);
  assert.equal(b.doc.text, 'Hello, world!');
  b.doc.text = '';
  b.doc.click(0);
  await b.said('Type Bob is here.');
  await sleep(60);
  assert.equal(b.doc.text, 'Bob is here');
  assert.equal(b.requests.length, 0);
  for (const wish of ['Type an email to Anna about lunch.', 'Type my address.', 'Type hello into the search box.', 'Type three sentences about cats.', 'Write a poem.', 'Write a comma separated list of countries.', 'Type a new paragraph about dogs.', 'Type hello in French.']) {
    b.script.push({ text: 'done ok\n' });
    const n = b.requests.length;
    await b.said(wish);
    await b.idle();
    assert.equal(b.requests.length, n + 1, wish);
  }
});

test('“change it to that one” finds the word, and never a piece of another', async (t) => {
  const b = desk(t);
  await b.talk.start();
  await b.said('Take dictation.', 'Please wait in the window, it is late.', 'Change it to that.');
  assert.match(b.doc.text, /^Please wait in the window, that is late/);
  await b.said('Change in to by.');
  assert.match(b.doc.text, /^Please wait by the window, that is late/);
  await b.said('Tom’s dog can’t come.', 'Change Tom to Peter.');
  assert.match(b.doc.text, /Peter’s dog can’t come/);
  await b.said('Change can to will.');
  assert.match(b.doc.text, /dog can’t come/, 'a piece of a word stays as it is');
  assert.ok(!/windthat|wathat|windby|wilt/i.test(b.doc.text), b.doc.text);
});

test('a word at the door in the middle of a letter stays out of it, in one breath or in several', async (t) => {
  const { between, closing } = require('../src/main/dictation/between');
  const clean = (s) => between(s)?.text ?? s;
  assert.equal(clean('We would like two rooms from the third to the sixth of June and look forward to, hang on, coming! No, put it down there, thanks, yes, I\'ll sign. Okay sorry, where was I, and look forward to seeing your garden again.'),
    'We would like two rooms from the third to the sixth of June and look forward to seeing your garden again.');
  assert.equal(clean('The price is, just a second, no, the blue one! Right, where was I? The price is four hundred pounds.'), 'The price is four hundred pounds.');
  assert.equal(clean('I will pay on Friday. Hold on. Dinner is in the oven! So, where were we, please send me the bill.'), 'I will pay on Friday. please send me the bill.');
  for (const s of ['Please hang on to the tickets.', 'Hold on tight, it will be a wild ride.', 'Where was I when the lights went out?', 'It took one moment and it was over.', 'Give me a second chance.', 'We hold on to what we have, as ever.']) assert.equal(between(s), null, s);
  assert.deepEqual(closing('Kind regards, your family. Okay, save it as neighbours.'), { text: 'Kind regards, your family.', then: 'save it as neighbours' });
  for (const s of ['Okay, save it for a rainy day.', 'Please save it as a draft.', 'All right, send it to me by Friday.', 'We can save it.']) assert.equal(closing(s), null, s);

  const b = desk(t);
  await b.talk.start();
  await b.said('Take this down. Dear Ms Lund, we would like to book two rooms and look forward to, hang on, coming!');
  await sleep(60);
  assert.match(b.doc.text, /look forward to$/);
  await b.said('No, put it down there, thanks.', 'Yes, I\'ll sign.', 'Okay sorry, where was I, and look forward to seeing your garden.');
  assert.equal(b.doc.text.trim(), 'Dear Ms Lund, we would like to book two rooms and look forward to seeing your garden');
  assert.ok(b.captions.some((c) => /left out what you said/.test(c)));
  b.script.push({ text: 'done ok\n' });
  await b.said('Kind regards, the family. Okay, save it as neighbours.');
  await sleep(60);
  await b.idle();
  assert.match(b.doc.text, /garden\. Kind regards, the family\.?$/);
  assert.equal(b.part.scribe.active, false, 'the letter is done');
  assert.match(JSON.stringify(b.requests.at(-1)), /save it as neighbours/);
});

test('"take a letter" begins one, and a line for the shopping does not', async (t) => {
  for (const s of ['Bob, take a letter.', 'Take this down.', 'Write this down for me.', 'Write this down: Dear Mr Hill, thank you.', 'Take a memo, please.']) {
    const b = desk(t);
    await b.talk.start();
    await b.said(s);
    assert.equal(b.part.scribe.active, true, s);
    await b.part.scribe.end();
  }
  const b = desk(t);
  await b.talk.start();
  for (const s of ['Write this down: buy milk.', 'Write that down.', 'Take a letter to the post office.', 'Take the note down.']) {
    b.script.push({ text: 'done ok\n' });
    await b.said(s);
    await b.idle();
    assert.equal(b.part.scribe.active, false, s);
  }
});
