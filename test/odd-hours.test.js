'use strict';
// What people say at an hour or on a day when the same words mean something else: shortly after midnight, when nobody knows
// which day is their "tomorrow"; on a Sunday, when the weekend is not over; on the last day of a month or of a year, and in
// the night in which the clocks change.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { at } = require('./daytime');
const { day } = require('./helpful-rig');
const { twoDays } = require('../src/main/crew/day');

const sunday = '2026-09-20T14:00-04:00', night = '2027-01-02T00:30-05:00';
const say = async (t, when, text) => { at(when); const b = await day(t), r = await b.tell(text); return { b, said: r.said.join(' '), asked: r.asked.length }; };

test('shortly after midnight nothing goes into the calendar for a “tomorrow” that may be either day', async (t) => {
  for (const text of ['put dentist in my calendar for tomorrow at two', 'dentist tomorrow at two', 'set a reminder for tomorrow at 9']) {
    const { said, asked } = await say(t, night, text);
    assert.match(said, /^Did you mean today, Saturday, or Sunday\?$/, text);
    assert.equal(asked, 0);
  }
  const { b } = await say(t, night, 'put dentist in my calendar for tomorrow at two');
  assert.match((await b.tell('Saturday')).said.join(' '), /Dentist.*today.* 2 PM/);
  const other = (await say(t, night, 'dentist tomorrow at two')).b;
  assert.match((await other.tell('Sunday')).said.join(' '), /Dentist.*tomorrow.* 2 PM/);
});

test('what names its day, or only looks, is not asked about, and neither is anything in the daytime', async (t) => {
  assert.match((await say(t, night, 'put dentist in my calendar for Sunday at two')).said, /Added Dentist/);
  assert.match((await say(t, night, 'what is on tomorrow')).said, /^Tomorrow/);
  assert.match((await say(t, '2027-01-02T06:00-05:00', 'dentist tomorrow at two')).said, /Added Dentist/);
  assert.match((await say(t, '2026-12-31T23:30-05:00', 'remind me tomorrow at nine to call the bank')).said, /tomorrow at 9 AM/);
  assert.doesNotMatch((await say(t, night, 'add a note: tomorrow bring cake')).said, /Did you mean/, 'a note keeps their words');
  assert.equal(twoDays('find a train to Ottawa tomorrow at nine', new Date(2027, 0, 2, 0, 30)), null, 'the model knows the hour itself');
});

test('on a Sunday “this weekend” is today, and “the weekend” the next one', async (t) => {
  assert.match((await say(t, sunday, 'remind me this weekend to clean')).said, /today at 4 PM to clean/);
  assert.match((await say(t, sunday, 'remind me on the weekend to clean')).said, /on Saturday at 10 AM/);
  assert.match((await say(t, sunday, 'remind me on Sunday at six to run')).said, /September 27 at 6 PM/);
  assert.match((await say(t, '2026-09-19T14:00-04:00', 'remind me this weekend to clean')).said, /today at 4 PM/);
  assert.match((await say(t, '2026-09-16T14:00-04:00', 'remind me this weekend to clean')).said, /on Saturday at 10 AM/);
});

test('the last day of a month and of a year, a 29 February, and the nights in which the clocks change', async (t) => {
  for (const [when, text, answer] of [
    ['2027-01-31T14:00-05:00', 'remind me in a month to pay', /Sunday, February 28/],
    ['2027-01-31T14:00-05:00', 'put a party in my calendar on the 30th at 5 pm', /Tuesday, March 30/],
    ['2027-01-31T14:00-05:00', 'remind me on February 29 to celebrate', /February 29, 2028/],
    ['2028-02-29T14:00-05:00', 'remind me tomorrow at 8 to call', /tomorrow at 8 AM/],
    ['2026-12-31T14:00-05:00', 'remind me on January 1 at 9 to call', /tomorrow at 9 AM/],
    ['2027-03-13T23:40-05:00', 'remind me in three hours to check the oven', /tomorrow at 3:40 AM/],
    ['2027-03-13T23:40-05:00', 'remind me at 2:30 am to check', /3:30 AM.*there is no 2:30 AM/],
    ['2027-11-07T00:40-04:00', 'remind me in two hours to check the oven', /1:40 AM/],
  ]) assert.match((await say(t, when, text)).said, answer, `${when} ${text}`);
});
