'use strict';
// What a voice says for what stands on the screen, and how fast.
const test = require('node:test');
const assert = require('node:assert/strict');
const { aloud } = require('../src/main/spoken');
const { rig } = require('./rig');
const speech = require('../src/main/parts/speech');

const says = (text, expected) => assert.equal(aloud(text, { dayFirst: false }), expected, text);

test('sums of money, times, dates and parts are said the way people say them', () => {
  says('It costs $1,250.50 now.', 'It costs 1,250 dollars and 50 cents now.');
  says('That is $0.05, or $1 for all.', 'That is 5 cents, or 1 dollar for all.');
  says('It is $20/month or $5-10 a day.', 'It is 20 dollars a month or 5 to 10 dollars a day.');
  says('They paid $3.2M and £1bn.', 'They paid 3.2 million dollars and 1 billion pounds.');
  says('It is C$7.20 or 12 €.', 'It is 7 Canadian dollars and 20 cents or 12 euros.');
  says('Use 3/4 cup of sugar and 2 1/2 cups of milk.', 'Use three quarters of a cup of sugar and 2 and a half cups of milk.');
  says('Rated 4/5 by users.', 'Rated 4 out of 5 by users.');
  says('The meeting is at 10:30.', 'The meeting is at 10:30.');
  says('It is from 10:00 to 15:00, or 9:00 am-11:00 am.', 'It is from 10 o’clock to 3 PM, or 9 AM to 11 AM.');
  says('He won 3-2 on 12/25/2026.', 'He won 3 to 2 on December 25, 2026.');
  assert.equal(aloud('Due 2026-12-25 and 3/4/2027.', { dayFirst: true }), 'Due December 25, 2026 and April 3, 2027.');
  says('It is -5°C, wind 12 km/h.', 'It is minus 5 degrees, wind 12 kilometers an hour.');
  says('The file has 1 GB, the other 1.5 GB.', 'The file has 1 gigabyte, the other 1.5 gigabytes.');
  says('5 + 3 = 8', '5 plus 3 is 8');
  says('Call +1 (555) 010-4477.', 'Call plus 1, 5 5 5, 0 1 0, 4 4 7 7.');
  says('Order 84739201 is on its way.', 'Order 8 4 7 3 9 2 0 1 is on its way.');
});

test('files, addresses and signs lose what nobody says', () => {
  says('Saved as Q3_report-final.v2.docx in C:\\Users\\me\\Documents.', 'Saved as Q3 report final v2 in Documents.');
  says('I changed main.js.', 'I changed main dot js.');
  says('See https://www.bbc.co.uk/news/articles/x?id=3 for more.', 'See bbc.co.uk for more.');
  says('Write to anna.smith@example.com.', 'Write to anna dot smith at example dot com.');
  says('Settings → Privacy → Microphone', 'Settings, then Privacy, then Microphone');
  says('Tea & cake, e.g. scones etc.', 'Tea and cake, for example scones and so on.');
  says('**Bold** and [the page](https://x.com/a)', 'Bold and the page');
});

test('code, tables and the end of a long list are left to the eyes', () => {
  says('Do this:\n```js\nconst a = 1;\nconsole.log(a);\n```\nThat is all.', 'Do this: The code is on your screen. That is all.');
  says('Prices:\n| Name | Price |\n|---|---|\n| A | €5 |', 'Prices: The table is on your screen.');
  says('Here are eight:\n- Apples\n- Pears\n- Plums\n- Figs\n- Kiwis\n- Limes\n- Dates\n- Mangos', 'Here are eight: Apples, Pears, Plums, and 5 more on your screen.');
  says('Two things:\n1. Open the door.\n2. Close it.', 'Two things: Open the door. Close it.');
  says('Run `git log --oneline --graph -n 20 | less` first.', 'Run the command on your screen first.');
  const long = aloud(`${'This is a sentence of some words. '.repeat(40)}`);
  assert.ok(long.length <= 700 && long.endsWith('.'), 'a cut comes after a sentence, never inside a word');
});

test('what is no English keeps its own numbers, and what is fine stays as it is', () => {
  says('Das ist um 10:00 und kostet 5 €.', 'Das ist um 10:00 und kostet 5 €.');
  for (const t of ['Volume at 40%', 'It’s 10:05.', 'Version 3.8.0 is out.', 'It is open 24/7.', 'See you on 3/4.', 'Opening Chrome.', '1:00:00 left', 'Dr. Who is on at 8:15 PM.']) says(t, t);
});

test('he knows his own voice, whichever way the numbers are written down', (t) => {
  const { voice } = rig(t);
  voice.say('That will be $1,250.50 for 3/4 of it.');
  for (const heard of ['That will be $1,250.50 for 3/4 of it.', 'that will be 1,250 dollars and 50 cents']) assert.ok(voice.isEcho(heard), heard);
  assert.ok(!voice.isEcho('No, make it 900 dollars'));
});

test('“speak slower” is done here, one step at a time, and goes back', async (t) => {
  const b = rig(t), kept = { voice: 'natural' };
  const settings = { get: (k) => kept[k] };
  b.talk.on('prefer', (p) => Object.assign(kept, p));
  speech({ settings, talk: b.talk, speaker: b.voice });
  await b.talk.start();
  assert.equal(b.voice.speed, 1.1);
  await b.talk.submit('Speak a bit slower, please.');
  assert.equal(kept.voicePace, 'slow');
  assert.ok(b.voice.speed < 1);
  await b.talk.submit('You’re talking too fast.');
  assert.equal(kept.voicePace, 'slowest');
  await b.talk.submit('No, faster.');
  assert.equal(kept.voicePace, 'slow');
  await b.talk.submit('Too fast.');
  assert.equal(kept.voicePace, 'slowest');
  await b.talk.submit('Speak slower.');
  assert.match(b.captions.at(-1), /as slow as I can/);
  await b.talk.submit('Talk at your normal speed');
  assert.equal(b.voice.speed, 1.1);
  await b.talk.submit('Talk faster');
  assert.ok(b.voice.speed > 1.1);
  assert.equal(b.requests.length, 0, 'without the model');
});

test('a dash in a sum is a minus, C# has a name, and tags are not read out', () => {
  for (const [text, said] of [['5 - 3 = 2', '5 minus 3 is 2'], ['17 × 23 = 391.', '17 times 23 is 391.'], ['pages 3 - 5', 'pages 3 to 5'], ['a 3 × 4 table', 'a 3 by 4 table'], ['C++ and C#', 'C++ and C sharp'], ['<b>Done</b>, issue #12', 'Done, issue number 12'], ['Use `<div>` here', 'Use the command on your screen here']]) assert.equal(aloud(text), said);
});
