'use strict';
// What the skills have said about a sentence is kept until he acts on it: the same answers as without, and only for as long as nothing
// has changed. See src/main/talk/notes.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Notes } = require('../src/main/talk/notes');
const { everyone, sleep } = require('./all-parts');

test('a no is kept with what was looked at, a yes never', () => {
  let front = 'Word', asked = 0;
  const notes = new Notes(() => [front]), skill = { match: (t, { running, direct } = {}) => (asked++, !running && /paint/.test(t) && direct ? { run() {} } : null) };
  const ask = (t, about) => (notes.settle(), notes.ask(skill, t, about));
  ask('open it', { running: false }), ask('open it', { running: false });
  assert.equal(asked, 2, 'outside of a sentence nothing is kept');
  notes.open();
  for (let i = 0; i < 3; i++) assert.equal(ask('open it', { running: false, heard: i }), null); // it never asked for that
  assert.equal(asked, 3);
  ask('open it', { running: true });
  assert.equal(asked, 4, 'while a job runs it may be another matter');
  assert.equal(ask('paint', { running: false }), null);
  assert.ok(ask('paint', { running: false, direct: 'typed' }));
  assert.ok(ask('paint', { running: false, direct: 'typed' }));
  assert.equal(asked, 7);
  front = 'Excel';
  ask('open it', { running: false });
  assert.equal(asked, 8, 'another window is in front');
  notes.open(true), ask('open it', { running: false });
  assert.equal(asked, 8, 'he has waited, and it is the same sentence');
  notes.open(), ask('open it', { running: false });
  assert.equal(asked, 9, 'and this is another one');
});

test('who asks back, who hands all of it on, and who says that it never holds', () => {
  const notes = new Notes(() => []), times = { back: 0, on: 0, fickle: 0 };
  const back = { match: (t, { beside }) => (times.back++, beside(), null) }, on = { match: (t, { ...all }) => (times.on++, all.whatever ? {} : null) }, fickle = { fickle: true, match: () => (times.fickle++, null) };
  notes.open();
  for (const about of [{ a: 1 }, { a: 1 }, { a: 1, whatever: 2 }]) for (const s of [back, on, fickle]) notes.ask(s, 'x', { beside: () => null, ...about });
  assert.deepEqual(times, { back: 3, on: 3, fickle: 3 });
  for (const about of [{ a: 1 }, { a: 1 }, { a: 1, whatever: 2 }]) notes.ask(on, 'y', about);
  assert.equal(times.on, 5);
});

test('whoever is asked by himself is asked through the notes, and is still the same', () => {
  const notes = new Notes(() => []), skill = { own: true, order: 3, n: 0, match() { this.n++; return null; } };
  notes.open();
  const it = notes.double(skill);
  assert.equal(notes.double(skill), it);
  it.match('x', {}), it.match('x', {});
  assert.deepEqual([skill.n, it.own, it.order], [1, true, 3]);
});

const SAID = [
  'Open Word and set a timer for 20 minutes.', 'What time is it in Tokyo?', 'Stick eggs on my shopping list.', 'Turn these notes into a table.', 'Remind me at five to call the dentist.', 'Draw a cat.',
  'Make a checklist for the trip and put it on the left.', 'What’s on my calendar tomorrow?', 'Translate this into Spanish.', 'Close Word, open my email and tell me if Dana wrote back.', 'What’s 18 percent of 240?',
  'Read this out loud.', 'Turn the volume down and open my downloads folder.', 'Shorten this paragraph and put it at the top.', 'Explain how a heat pump works.', 'Undo that.', 'Look for a dentist near here that takes new patients.',
  'What did I spend today?', 'Quiz me on chapter three.', 'Zip the folder and send it to Ana.', 'Put it off till Thursday.', 'Make it bigger.', 'Pause the music and mute the microphone.', 'Rename the pictures from last weekend to beach one and so on.',
];

test('with everything he can, each sentence goes to the same one with the notes as without', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { talk } = await everyone(t, { budget: 100, real: true });
  await sleep(30);
  const plain = (x) => JSON.stringify(x, (k, v) => (typeof v === 'function' ? 'does it' : ['at', 'id'].includes(k) ? undefined : v));
  const who = (said) => {
    talk.lastTalk = Date.now();
    const text = talk.onOne(() => (talk.personal(said), talk.heardAs(said).text)), read = talk.reading(text);
    const one = read.parts ? null : talk.skillsFor(read.text, { spoken: true, heard: true, direct: 'spoken' }).next().value;
    return plain([text, read, one, talk.knows(text), talk.knows(text, true)]);
  };
  for (const said of SAID) {
    talk.notes.close();
    const without = who(said);
    talk.notes.open();
    assert.equal(who(said), without, said);
    assert.equal(who(said), without, said);
  }
});
