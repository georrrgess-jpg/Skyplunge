'use strict';
// What Bob 9.2 did right and 10 no longer did, found with sentences that nobody had listed: a wish at the screen stays one wish,
// and whoever answers hears all of it. With it, some deeds that were wrong in both.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { someone } = require('./a-turn');
const { wishes } = require('../src/main/crew/wishes');
const { classifyAnswer } = require('../src/main/risk');

test('a step through what is in front and what is to be read there are one wish, for the hand that stands there', async (t) => {
  const p = await someone(t, { windows: ['Your basket - Google Chrome'] });
  for (const s of ['scroll to the reviews and tell me what people complain about', 'scroll down to the comments, then tell me what they say about the size', 'click on shipping and tell me how long it takes', 'go to the checkout and see what the delivery costs']) {
    const r = await p.turn(s);
    assert.deepEqual(r.handed, [s], `${s}: nobody else can read what stands there`);
  }
  for (const s of ['go to page twelve and explain the table to me', 'scroll up to the top and check whether the date is right', 'open the second tab and tell me what it costs', 'zoom in and read me the small print']) assert.equal(wishes(s, { several: true }).sure, false, s);
  const three = wishes('scroll to the reviews and tell me what people complain about, and find three cafes in Leeds', { several: true }).parts;
  assert.deepEqual(three.map((x) => x.kind), ['front', 'web'], 'what needs nothing of the page is still a job of its own');
  assert.equal(wishes('find a hotel in Rome and tell me what people complain about').parts.length, 1, 'a search is as it was');
});

test('when nobody here does what a shorter reading stood for, the model hears the whole sentence', async (t) => {
  const p = await someone(t);
  for (const s of ['where did my toolbar go, it was there a minute ago, bring it back', 'where are my headings, they were there yesterday, get them back']) assert.deepEqual((await p.turn(s)).handed, [s]);
});

test('whom a list is for and who comes along is nothing to put on it', async (t) => {
  const p = await someone(t);
  for (const s of ['make a packing list for a week of skiing with two kids', 'make a shopping list for a barbecue with ten people', 'make a checklist for a flight with a baby', 'make a guest list for the party with names and phone numbers', 'make a packing list for Norway with my brother']) assert.equal((await p.turn(s)).where, 'model', s);
  assert.deepEqual(p.lists(), []);
  await p.turn('make a checklist for the camping trip with tent, stove and matches');
  await p.turn('make a guest list for the wedding with Tom, Lisa and Ana');
  assert.deepEqual(p.lists(), [['Camping trip', 'Tent', 'Stove', 'Matches'], ['Wedding list', 'Tom', 'Lisa', 'Ana']]);
});

test('a question back leaves the question open, and “sure, why not” is a yes', () => {
  for (const s of ['wait what does it say', 'wait, is that the right one', 'hang on, who is it going to', 'why not?', 'no problem']) assert.equal(classifyAnswer(s), 'other', s);
  for (const s of ['sure, why not', 'yes, no problem', 'no worries, send it']) assert.equal(classifyAnswer(s), 'yes', s);
  for (const s of ['yeah no, better not', 'wait', 'wait, no', 'no why would I', 'not sure', 'yes and no', 'ok no']) assert.equal(classifyAnswer(s), 'no', s);
  for (const s of ['sure, why not, but not now', 'no problem with the first one but not the second']) assert.notEqual(classifyAnswer(s), 'yes', s);
});

test('“bigger letters” right after a sign was made are those of the sign', async (t) => {
  const p = await someone(t), { craft } = p.b.parts, last = craft?.last;
  assert.match((await p.turn('bigger letters')).said, /^My text is at/);
  craft.last = () => ({ id: 'x', title: 'Door sign', tool: 'picture', at: Date.now() });
  t.after(() => { craft.last = last; });
  assert.doesNotMatch((await p.turn('bigger letters')).said, /My text is/);
});

test('a few words in front of an order that say what “it” is are not taken off it', async (t) => {
  const p = await someone(t, { windows: ['Harbour map - Google Chrome'] });
  for (const s of ['the map is stuck, refresh it', 'the captcha won’t load, can you refresh it', 'the second paragraph is wrong, undo it', 'the chat window is annoying, close it', 'get rid of the blank page at the end']) assert.deepEqual((await p.turn(s)).handed, [s], s);
  for (const s of ['the page is stuck, refresh it', 'the kids are asleep, turn it down', 'this tab is useless, close it']) assert.deepEqual((await p.turn(s)).handed, [], s);
});

test('“How many are left?” after two timers is asked of the timers', async (t) => {
  const p = await someone(t), lore = (s) => p.b.talk.chat.lore(s);
  await p.turn('set a timer for 5 minutes for the eggs');
  await p.turn('set a timer for 20 minutes for the bread');
  for (const s of ['how many are left?', 'which one goes first?']) assert.match(lore(s), /Bread timer.*Eggs timer/, s);
  for (const s of ['how many countries are there in Africa?', 'who was the first man on the moon?', 'shorter, please']) assert.doesNotMatch(lore(s), /timer/, s);
});

test('a question that only their sheet or their mail answers is no job beside, and what follows it stays with it', async (t) => {
  const p = await someone(t, { windows: ['Club fees.xlsx - Excel'] });
  for (const s of ['who hasn’t paid yet, and write them a short reminder each, don’t send anything', 'who still owes me money, and write them a short reminder each', 'how many are missing and order them', 'what did she say about the price, and find me something cheaper',
    'check if pets are allowed and ask about the deposit', 'save the photos and make a note of the address', 'find out when the match starts and tell the boys']) {
    const r = await p.turn(s);
    assert.deepEqual(r.handed, [s], `${s}: ${r.handed.join(' | ')}`);
  }
  const parts = (s) => wishes(s, { several: true }).parts.map((x) => [x.kind, x.after.length]);
  assert.deepEqual(parts('find a hotel in Rome and make a note of the address'), [['web', 0], ['think', 1]]);
  assert.deepEqual(parts('who wrote Dune and find me a cheap copy'), [['think', 0], ['web', 0]]);
  assert.deepEqual(parts('when is the next train to Leeds and write a poem about rain'), [['web', 0], ['think', 0]]);
});

test('“Is it a good price?” is about what is before them, and the meeting of a mail is read off it', async (t) => {
  const { isQuestion } = require('../src/main/quick'), calendar = require('../src/main/packs/calendar');
  for (const s of ['is it a good price', 'is it a good price and what should I watch out for', 'is it okay?', 'was it a good deal']) assert.deepEqual([isQuestion(s), isQuestion(s, { after: true })], [false, true], s);
  for (const s of ['is it okay to freeze milk', 'is it a good idea to drink milk at night', 'is it normal that my ears ring', 'is it a good time to sell a house', 'my son bites other children, is it normal']) assert.equal(isQuestion(s), true, s);
  for (const s of ['put the meeting in my calendar and say I’ll be there', 'highlight the dates and put them in my calendar']) assert.equal(calendar.noScreen.test(s), false, s);
  for (const s of ['put the dentist in my calendar on Friday at 3', 'what is in my calendar today', 'move the meeting in my calendar to Monday']) assert.equal(calendar.noScreen.test(s), true, s);
});

test('no word is taken for a slip of the ear only because the crew would take the sentence then', async (t) => {
  const p = await someone(t, { windows: ['Flat in Ghent - Google Chrome'] });
  for (const s of ['save the photos and make a note of the address', 'print the page and make a note of the address']) assert.equal(p.b.talk.heardAs(s).text, s);
});

test('“How much is he asking?” is no question about Bob', async (t) => {
  const p = await someone(t);
  for (const s of ['how much is he asking', 'how much does he ask']) assert.notEqual((await p.turn(s)).where, 'here', s);
});

test('“Write down the rules of hearts” wants the rules, and no note with these five words', async (t) => {
  const p = await someone(t);
  for (const s of ['write down the rules of hearts on one page for the kids', 'write down the lyrics of Yesterday', 'write down the differences between frogs and toads', 'write down the things we need for the party']) assert.equal((await p.turn(s)).where, 'model', s);
  assert.deepEqual(p.notes(), []);
  for (const s of ['write down the plumber comes at four', 'write down the spare key is in the shed', 'jot down milk and eggs', 'write down the code for the gate is 4711']) assert.equal((await p.turn(s)).where, 'here', s);
  assert.equal(p.notes().length, 4);
});
