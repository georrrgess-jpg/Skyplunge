'use strict';
// Several small wishes while a larger job is running: each is done here, the job hears of none of them, and what could be meant
// for the job still goes to it as a whole. See Session.amid() and talk/wishes.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');

async function working(t) {
  const x = await someone(t);
  Object.assign(x.b.agent, { running: true, wish: 'write the report in Word' });
  t.after(() => (x.b.agent.running = false));
  return x;
}

test('a list and a timer, both, while a job is running', async (t) => {
  const x = await working(t), r = await x.turn('add milk to my shopping list and set a timer for 5 minutes');
  assert.equal(r.where, 'here');
  assert.deepEqual(x.lists(), [['Shopping list', 'Milk']]);
  assert.match(r.said, /shopping list.*5 minutes/i);
  assert.ok(x.b.agent.running, 'and the job goes on');
});

test('the sound and a program need no job of their own either', async (t) => {
  const x = await working(t), r = await x.turn('mute the sound and open Notepad');
  assert.equal(r.where, 'here');
  assert.ok(r.log.some((l) => /volumemute/.test(l)) && r.log.some((l) => /Notepad/.test(l)), r.log.join());
});

test('what the job could be meant by goes to it in one piece', async (t) => {
  for (const s of ['set a timer for 5 minutes and make the title bold', 'pause the music and press enter', 'open Notepad and type hello', 'make the title bold and add a chart']) {
    const x = await working(t), r = await x.turn(s);
    assert.deepEqual(r.handed, [s], s);
    assert.deepEqual(r.log, [], s);
    x.b.agent.running = false;
  }
});

test('an entry in the calendar and another wish are both done', async (t) => {
  const x = await someone(t), r = await x.turn('add lunch with Tom to my calendar tomorrow at noon and mute the sound');
  assert.equal(r.where, 'here');
  assert.ok(r.log.some((l) => /volumemute/.test(l)), r.log.join());
  assert.match(r.said, /calendar.*12.PM/i);
});
