'use strict';
// By when something large has to be ready, read out of whole sentences.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { deadlineIn, dayIn, nice, long, add, between } = require('../src/main/goals/when');

const NOW = +new Date(2026, 11, 31, 10); // a Thursday
const at = (text, now = NOW, options) => { const d = deadlineIn(text, now, options); return d && [d.day, d.sure]; };

test('days in the middle of a wish, and whether they are only a guess', () => {
  for (const [text, day, sure] of [
    ['Get me ready for my trip to Lisbon in March', '2027-03-01', false],
    ['Help me with my science fair project, it is due on the 14th', '2027-01-14', true],
    ['I want to move flat by June', '2027-05-31', true],
    ['Plan Mum’s 60th, it’s on Saturday', '2027-01-02', true],
    ['Our wedding is on March 9', '2027-03-09', true], ['the wedding is on 9 March 2028', '2028-03-09', true], ['the ninth of March', '2027-03-09', true],
    ['the party is on Saturday the 16th', '2027-01-16', true], ['we fly on Tuesday, March 9th, 2027', '2027-03-09', true],
    ['get the flat ready before March', '2027-02-28', true], ['by the end of April', '2027-04-30', true], ['late April', '2027-04-30', false], ['in early May', '2027-05-01', false],
    ['learn Portuguese in three weeks', '2027-01-21', true], ['in about three weeks', '2027-01-21', false], ['in two months', '2027-02-28', false], ['three weeks from now', '2027-01-21', true],
    ['plan the renovation for next month', '2027-01-01', false], ['by next month', '2026-12-31', true], ['next year', '2027-01-01', false], ['by the end of the year', '2026-12-31', true],
    ['organise a party at Christmas', '2027-12-25', true], ['be done before Christmas', '2027-12-24', true], ['two weeks before Christmas', '2027-12-11', true], ['at Easter', '2027-03-28', true], ['for Thanksgiving', '2027-11-25', true],
    ['the exam is next week', '2027-01-04', false], ['by the end of the week', '2027-01-01', true], ['this summer', '2027-06-01', false], ['a trip from the 9th to the 13th', '2027-01-09', true],
    ['trip to Rome 9-13 March', '2027-03-09', true], ['trip to Rome March 9 to 13', '2027-03-09', true], ['2027-02-03', '2027-02-03', true], ['by 14/3', '2027-03-14', true],
    ['hand in the thesis by February 1, the party is on the 20th', '2027-02-01', true], ['the 29th of February', '2028-02-29', true], ['tomorrow', '2027-01-01', true],
    ['it is due in a fortnight', '2027-01-14', true], ['two weeks from Friday', '2027-01-15', true], ['on Sunday week', '2027-01-10', true], ['March', '2027-03-01', false], ['in the second week of May', '2027-05-08', false], ['by the end of 2027', '2027-12-31', true], ['the hotel from May 3 until May 8', '2027-05-03', true],
  ]) assert.deepEqual(at(text), [day, sure], text);
  assert.equal(deadlineIn('a trip from the 9th to the 13th', NOW).last, '2027-01-13');
  assert.equal(deadlineIn('my trip to Lisbon in March', NOW).said, 'in March');
  assert.equal(deadlineIn('my trip to Lisbon in March', NOW).label, 'March');
  assert.equal(at('on 3/4')[1], false, 'nobody can tell which is the month');
  assert.deepEqual(at('on 3/4', NOW, { monthFirst: false }), ['2027-04-03', true]);
});

test('what sounds like a day and is none', () => {
  for (const text of ['Plan Mum’s 60th birthday', 'my son’s 10th birthday party', 'the 3rd floor flat', 'I may move', 'march through the plan', 'help me with chapter 14', 'three days in Rome', 'the second one is cheaper', 'a 2.5 km run',
    'version 4.5', 'the 20th century project', 'plan a Christmas party', 'learn to second guess less', 'our 25th anniversary', '', null, 'I fall asleep']) assert.equal(deadlineIn(text, NOW), null, String(text));
});

test('a month that has begun, and one that was', () => {
  const march = +new Date(2027, 2, 11, 9);
  assert.deepEqual(at('in March', march), ['2027-03-21', false]);
  assert.deepEqual(at('by March', march), ['2028-02-29', true]);
  assert.deepEqual(at('in February', march), ['2028-02-01', false]);
  assert.deepEqual(at('on the 9th', march), ['2027-04-09', true]);
  assert.equal(at('in March 2020', march), null);
  assert.equal(at('on March 9, 2026', march), null);
});

test('one certain day, for answers and moves', () => {
  for (const [text, day] of [['The 9th.', '2027-01-09'], ['9', '2027-01-09'], ['the flight is on the 9th now', '2027-01-09'], ['Friday', '2027-01-01'], ['on Friday, March 12', '2027-03-12'], ['the flight was moved from the 9th to the 10th', '2027-01-10'],
    ['not on the 9th but on the 10th', '2027-01-10'], ['the 10th instead of the 9th', '2027-01-10'], ['we leave on the 9th and we stay a week', '2027-01-09'],
    ['in March', null], ['by June', null], ['not sure', null], ['the 9th or the 10th', null], ['next month', null], ['32', null], ['0', null]]) assert.equal(dayIn(text, NOW), day, text);
  const monday = +new Date(2027, 0, 4, 9);
  assert.equal(dayIn('next Friday', monday), null, 'this week’s for some and the next one’s for others');
  assert.deepEqual(at('next Friday', monday), ['2027-01-08', false]);
});

test('days in words, and reckoning over clock changes and leap days', () => {
  assert.deepEqual(['2026-12-31', '2027-01-01', '2026-12-30', '2027-01-04', '2027-01-07', '2028-03-09'].map((d) => nice(d, NOW)), ['today', 'tomorrow', 'yesterday', 'Monday', '7 January', '9 March 2028']);
  assert.equal(long('2027-03-09'), 'Tuesday, March 9, 2027');
  assert.equal(add('2028-02-28', 1), '2028-02-29');
  assert.equal(add('2027-03-27', 2), '2027-03-29');
  assert.equal(between('2027-03-01', '2027-11-01'), 245);
});

test('long and odd texts are over at once', () => {
  const from = process.hrtime.bigint();
  for (const text of ['the '.repeat(500), '1'.repeat(2000), 'in a '.repeat(400), '9th '.repeat(400), 'by the end of '.repeat(150)]) deadlineIn(text, NOW);
  assert.ok(Number(process.hrtime.bigint() - from) / 1e6 < 400);
});
