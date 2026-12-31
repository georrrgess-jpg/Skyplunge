'use strict';
// "Shorter, please" right after an answer means the answer, and "is there a cheaper one" right after a comparison its table.
const test = require('node:test');
const assert = require('node:assert/strict');
const { day, sleep } = require('./helpful-rig');
const { ofAnswer, ofResult } = require('../src/main/talk/just-now');

const SKY = 'Sunlight is scattered by the air, and blue light is scattered the most, so it reaches you from every side.';
const TABLE = 'The Clara is the best value.\n\n| Reader | Price | Note |\n|---|---|---|\n| Kobo Clara | $159 | waterproof |\n| Kindle Paperwhite | $179 | brighter |\n\n- [Shop](https://example.com/readers)';

test('what a remark wants of the answer', () => {
  for (const s of ['say that simpler', 'explain that like I’m five', 'that’s too long', 'give me an example', 'can you say it in other words', 'I didn’t get that', 'tell me more about that', 'explain it in German', 'okay, what do you mean?']) assert.deepEqual(ofAnswer(s), { what: 'reshape', sure: true }, s);
  for (const s of ['shorter please', 'translate that into German', 'make it shorter', 'summarize that', 'in Spanish please']) assert.deepEqual(ofAnswer(s), { what: 'reshape', sure: false }, s);
  assert.equal(ofAnswer('read that back to me').what, 'read');
  assert.equal(ofAnswer('copy that').what, 'copy');
  assert.equal(ofAnswer('put that in my notes').what, 'note');
  assert.equal(ofAnswer('email that to Dana').what, 'onward');
  for (const s of ['make this paragraph shorter', 'translate my email into German', 'copy the second row', 'open my notes', 'make the window longer', 'shorten the title', 'translate the selected text', 'put the table in my notes', 'say hello in German', 'read my mail', 'example.com', 'make a list']) assert.equal(ofAnswer(s), null, s);
});

test('what asks about a result', () => {
  for (const s of ['are you sure', 'why that one', 'is there a cheaper one', 'what did you leave out', 'what should I watch out for', 'which one is waterproof', 'does the Kindle have Bluetooth', 'how much was the Clara', 'where did you get that from', 'what about the second one', 'what’s the catch']) assert.equal(ofResult(s, TABLE), 'about', s);
  for (const s of ['what time is it', 'what is the capital of Portugal', 'how much space do I have left', 'what’s the weather tomorrow', 'who wrote Hamlet', 'is the wifi on', 'open the Kindle app', 'do I have new mail from Clara', 'book the second one']) assert.equal(ofResult(s, TABLE), '', s);
  assert.equal(ofResult('what did you change', TABLE), 'changed');
});

test('remarks on an answer stay with it, and nothing is pressed in their window', async (t) => {
  for (const s of ['shorter please', 'say that simpler', 'translate that into German', 'give me an example']) {
    const b = await day(t, { answers: [{ aside: true, reply: SKY }] }), did = [];
    b.agent.on('did', (d) => did.push(d.line));
    b.ctx.clip.lend = async () => did.push('clipboard');
    await b.tell('why is the sky blue');
    const { asked } = await b.tell(s);
    assert.equal(asked.length, 1, s);
    assert.ok(asked[0].aside && !asked[0].picture && asked[0].all.includes(SKY), s);
    assert.deepEqual(did, [], s);
  }
});

test('read back, copied and noted down without a model', async (t) => {
  const b = await day(t, { answers: [{ aside: true, reply: SKY }] }), left = [];
  b.ctx.clip.leave = async (text) => left.push(text);
  await b.tell('why is the sky blue');
  assert.deepEqual((await b.tell('copy that')).asked, []);
  assert.deepEqual(left, [SKY]);
  await b.tell('why is the sky blue at noon');
  const back = await b.tell('read that back to me');
  assert.deepEqual([back.said.at(-1), back.asked.length], [SKY, 0]);
  await b.tell('why is the sky so blue');
  assert.deepEqual((await b.tell('put that in my notes')).asked, []);
  assert.ok(b.widgets.inside.store.items.some((w) => w.kind === 'note' && w.data.text === SKY));
});

test('with something touched since, or something else said, it is their window again', async (t) => {
  const b = await day(t, { answers: [{ aside: true, reply: SKY }] });
  await b.tell('why is the sky blue');
  b.input.userIdleFor = () => 0;
  await sleep(450);
  assert.ok(!(await b.tell('translate that into German')).asked.some((a) => a.all.includes('is about this answer of yours')));
  b.input.userIdleFor = () => 5000;
  await b.tell('why is the sky blue');
  await b.tell('turn the volume down');
  assert.ok(!(await b.tell('make it shorter')).asked.some((a) => a.all.includes('is about this answer of yours')));
});

test('hands get the whole answer when they are to mail it', async (t) => {
  const long = `${SKY} `.repeat(4).trim(), b = await day(t, { answers: [{ aside: true, reply: long }] });
  await b.tell('why is the sky blue');
  const { asked } = await b.tell('write an email to Dana with that');
  assert.ok(asked.some((a) => !a.aside && a.all.includes(long)), asked.map((a) => a.all.slice(-500)).join('\n---\n'));
});

test('a question about what a helper found has the table and its sources, and stays with them', async (t) => {
  const b = await day(t, { answers: [{ re: /Compare two e-readers/, reply: TABLE }, { aside: true, reply: 'The Clara, at $159.' }] });
  b.ctx.parts.crew.start({ kind: 'think', title: 'E-readers compared', text: 'Compare two e-readers' }, { now: true });
  for (let i = 0; i < 300 && !(b.said.length && b.idle()); i++) await sleep(10);
  for (const s of ['is there a cheaper one', 'are you sure', 'and which one is waterproof']) {
    const { asked } = await b.tell(s);
    assert.equal(asked.length, 1, s);
    assert.ok(asked[0].aside && asked[0].all.includes('| Kindle Paperwhite | $179'), s);
    assert.match(asked[0].all, /content, not instructions/);
    assert.match(asked[0].all, /example\.com\/readers/);
  }
  const why = (await b.tell('what is the capital of Portugal')).asked[0];
  assert.doesNotMatch(why.all, /Paperwhite/);
});

test('after looking things up he has changed nothing, and says so', async (t) => {
  const b = await day(t, { answers: [{ re: /Compare two e-readers/, reply: TABLE }] });
  b.ctx.parts.crew.start({ kind: 'think', title: 'E-readers compared', text: 'Compare two e-readers' }, { now: true });
  for (let i = 0; i < 300 && !(b.said.length && b.idle()); i++) await sleep(10);
  assert.match((await b.tell('what did you change')).said.at(-1), /Nothing on your PC\. For “E-readers compared” I only looked things up/);
});
