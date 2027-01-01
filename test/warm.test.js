'use strict';
// Getting ready for the first sentence, also while they use the PC and after they have begun to talk. See src/main/talk/warm.js.
const test = require('node:test');
const assert = require('node:assert/strict');
require('./own-home');
const { warm, betweenKeys } = require('../src/main/talk/warm');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const busyFor = (ms) => { for (const end = performance.now() + ms; performance.now() < end;); };
function talker({ costs = 0 } = {}) {
  const asked = [], skills = [1, 2, 3, 4].map((n) => ({ match: (text, info) => (busyFor(costs), asked.push([n, text, !!info.practice]), null) }));
  return { asked, talk: { skills, agent: {}, rehearse() {}, understand() {}, personal: () => asked.push(['personal']), knownAs: () => asked.push(['known']) } };
}

test('somebody who types without a break does not keep him from getting ready', async () => {
  const { talk, asked } = talker({ costs: 7 });
  void warm(talk, { said: ['One.', 'Two.'], still: () => false });
  await sleep(700);
  assert.ok(asked.length >= 2, String(asked.length));
  const slow = asked.length;
  await sleep(4000);
  assert.ok(asked.length > slow && asked.length >= 8, String(asked.length));
});

test('he goes on while they speak, waits while he waits for the rest, and is done with it once they have asked for something', async () => {
  const { talk, asked } = talker({ costs: 7 });
  Object.assign(talk, { speaking: true });
  const over = warm(talk, { said: ['One.', 'Two.', 'Three.'] });
  await sleep(60);
  assert.ok(asked.length > 0, 'they speak');
  talk.held = {};
  await sleep(30);
  const { length } = asked;
  await sleep(120);
  assert.equal(asked.length, length, 'he waits for the rest');
  talk.held = null;
  await sleep(40);
  assert.ok(asked.length > length);
  const then = asked.length;
  talk.request = 1;
  await over;
  assert.equal(asked.length, then);
});

test('between two keys: right after one he holds back, a moving pointer is none, and where nothing can be told he goes by the other way', () => {
  let age = 40, at = { x: 1, y: 1 };
  const still = betweenKeys({ cursor: () => ({ ...at }), inputStamp: () => 7, inputAge: () => age });
  still();
  assert.equal(still(), false);
  at = { x: 5, y: 1 };
  assert.equal(still(), true);
  assert.equal(still(), false);
  age = 200;
  assert.equal(still(), true);
  assert.equal(betweenKeys({}, () => false)(), false);
});

test('somebody goes to another field while he gets ready: whether marks count there is known before they type', async () => {
  // Everything that is asked of a program comes back a few milliseconds later, as on Windows, and each sentence holds him up.
  const after = (v) => sleep(4).then(() => v), { letters } = require('../src/main/writing/letters');
  const raw = { foreground: () => 7, frontWindow: () => ({ id: 7, exe: 'notepad', title: 'Notes' }) };
  const went = async (waits) => {
    let hear, told;
    const ears = letters({ input: { raw, windowInfo: () => null }, uia: { focused: () => after({ type: 50004, name: 'Message' }), focusedIsPassword: () => after(false) } },
      { marks: () => [';adr'], blocked: () => [], found() {} }, { make: () => ({ on: (what, f) => what === 'message' && (hear = f), postMessage: (m) => 'listen' in m && (told = m.listen) }) });
    ears.start();
    const { talk, asked } = talker({ costs: 60 }), over = warm(talk, { said: ['One.', 'Two.', 'Three.'], ...(waits && { due: () => ears.due }) });
    await sleep(70);
    const before = asked.length;
    hear({ place: 2, hwnd: 7 });
    while (told === undefined) await sleep(1);
    const between = asked.length - before;
    await over;
    assert.equal(told, true);
    return [between, asked.length];
  };
  const [with_, all] = await went(true), [without, same] = await went(false);
  assert.ok(with_ <= 1, `${with_} sentences came between`);
  assert.ok(without > with_, 'otherwise it would be no test');
  assert.equal(all, same, 'and he does all of it later');
});
