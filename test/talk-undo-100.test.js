'use strict';
// "Undo that" over several things, as it was examined for Bob 10: what cannot be taken back is said once and hides nothing that came
// before it, "redo that" is about what he has just taken back, and ctrl+z and ctrl+y never go into a program in place of an answer.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { Last, wish, decide } = require('../src/main/undo/last');
const { day } = require('./helpful-rig');

const NOW = 1e12;
/** Entries, the newest first, each of a request of its own. */
function book(...list) {
  const last = new Last({ now: () => NOW, request: () => list.length });
  list.forEach((e, i) => last.own.push({ at: NOW - (i + 1) * 5000, request: list.length - 1 - i, label: 'x', back: async () => 'ok', ...e }));
  return last;
}

test('the last three are three, also when one of them is out for good', () => {
  const last = book({ label: 'put Choir back' }, { label: 'take back “send the mail to Tom”', closed: true, job: {} }, { label: 'move it back' }, { label: 'the note' });
  const d = decide(wish('undo the last three things you did'), last);
  assert.deepEqual([d.back.map((e) => e.label), d.stays.length, d.cut], [['put Choir back', 'move it back'], 1, false]);
  const cut = decide(wish('undo the last three things'), book({ label: 'a' }, { keys: true }, { label: 'b' }));
  assert.deepEqual([cut.back.length, cut.cut], [1, true], 'what was done in the program itself is not passed over in silence');
  assert.equal(decide(wish('undo that'), book({ closed: true, quiet: true, job: {} }, { label: 'the note' })).back[0].label, 'the note', 'a job that changed nothing hides nothing');
});

test('"redo that", "put it back" and "bring that last one back again" are about what was just taken back', () => {
  for (const text of ['redo that', 'no, put it back', 'hm, no, put that back', 'bring that last one back again', 'Hm, no, bring that last one back again.', 'undo the undo']) {
    const last = book({});
    last.undone = { entry: { again: async () => 'Done again.' }, at: NOW - 3000, request: last.request() - 1 };
    assert.ok(decide(wish(text), last)?.again, text);
  }
  const last = book({});
  last.undone = { entry: {}, at: NOW - 3000, request: last.request() - 1 };
  assert.match(decide(wish('redo that'), last).tell, /by myself/, 'no ctrl+y in place of it');
  assert.equal(decide(wish('redo that'), last, { writing: true, typedAt: NOW - 500 }), null, 'after their own ctrl+z in Word it is ctrl+y');
  assert.equal(decide(wish('redo that'), book({})), null);
});

test('the volume goes back also after the first change, and what cannot is said once', async (t) => {
  const b = await day(t), sound = { level: 30, muted: false };
  b.uia.sound = async () => ({ ...sound });
  b.talk.system = { ...b.talk.system, setVolume: (n) => ((sound.level = n), true), setBrightness: async () => 40 };
  await b.tell('add eggs to my shopping list');
  await b.tell('set the volume to 20');
  assert.equal(sound.level, 20);
  assert.match((await b.tell('undo that')).said.join(' '), /back at 30%/);
  assert.equal(sound.level, 30);
  await b.tell('redo that');
  assert.equal(sound.level, 20);
  await b.tell('undo that');
  await b.tell('set the brightness to 40');
  const keys = () => b.log.filter((l) => /ctrl\+[zy]/.test(l)).length, was = keys();
  assert.match((await b.tell('undo that')).said.join(' '), /nothing in that/);
  assert.match((await b.tell('undo that')).said.join(' '), /shopping list|eggs/i, 'the one before it is next');
  assert.equal(keys(), was, 'and ctrl+z went nowhere');
});

test('what was called off comes back once, and not away again at the same time', async (t) => {
  const b = await day(t);
  for (const off of ['cancel it', 'never mind', 'call it off']) {
    await b.tell('remind me tomorrow at 5 pm to call Peter');
    await b.tell(off);
    const back = (await b.tell('undo that')).said.join(' ');
    assert.match(back, /is back/, off);
    assert.doesNotMatch(back, /gone/, off);
    await b.tell('delete it');
  }
});
