'use strict';
// An hour that somebody names in the time of another place: which one it is here, on that very date. The clock stands at Monday,
// March 9, 2026, in Vienna: in Toronto the clocks have gone forward already, here they have not.
process.env.TZ = 'Europe/Vienna';
require('./own-home');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { elsewhere, asked } = require('../src/main/tasks/zones');

const now = +new Date(2026, 2, 9, 9, 0), here = 'Europe/Vienna', read = (said) => elsewhere(said, { now, here });
const at = (said) => { const got = read(said); return got?.at ? new Date(got.at).toLocaleString('sv').slice(0, 16) : got && 'unsure'; };

test('the hour of another place is worked out for its date', () => {
  for (const [said, want] of [
    ['The Toronto people want the call on Thursday at four in the afternoon, their time. Put it in and remind me ten minutes before.', '2026-03-12 21:00'], ['put the call with Toronto in for April 9 at four in the afternoon their time', '2026-04-09 22:00'],
    ['call with Tokyo on Monday at 9 am their time', '2026-03-16 01:00'], ['meeting tomorrow at 3 pm London time', '2026-03-10 16:00'], ['call on Friday at 10 am, Berlin time', '2026-03-13 10:00'],
    ['remind me at 3 pm New York time to call the office', '2026-03-09 20:00'], ['webinar Friday at 1 pm EST', '2026-03-13 18:00'], ['team call Friday at 11 am eastern time', '2026-03-13 16:00'],
    ['call Priya at 5 pm India time on Friday', '2026-03-13 12:30'], ['set an alarm for 6 am Tokyo time', '2026-03-09 22:00'], ['call at half past four tomorrow their time with the Lisbon team', '2026-03-10 17:30']]) assert.equal(at(said), want, said);
});

test('what is not certain is not worked out, and the hours of here stay as they are', () => {
  for (const said of ['call with Priya at 5 pm her time tomorrow', 'standup every Monday at 9 am London time', 'call between Toronto and Tokyo on Friday at 9 am their time', 'call on Friday at 9 am Springfield time', 'call next Friday at 9 am London time', 'set an alarm for 7 tomorrow London time'])
    assert.equal(at(said), 'unsure', said);
  for (const said of ['remind me at 7 to call Tokyo', 'lunch in Paris on Friday at 1', 'movie at 8 family time', 'remind me at 3 pm time to go', 'remind me at 5 it’s time to call', 'lunch on Friday at noon local time', 'be there at 7 this time', 'remind me at 7 in time for dinner'])
    assert.equal(read(said), null, said);
});

test('what he says with it is the hour there, and why the gap is not the usual one', () => {
  const got = read('call with Toronto on Thursday at 4 pm their time');
  assert.equal(got.text, 'call with Toronto on 2026-03-12 at 21:00');
  assert.equal(`${got.theirs}, ${got.here}.${got.odd}`.replace(/\s/g, ' '), '4 PM in Toronto, 9 PM. It is 5 hours apart then, not the usual 6, as the clocks change on other days there.');
  assert.equal(asked('what time is it here when it is 3 pm in Tokyo', { now, here }).replace(/\s/g, ' '), '3 PM in Tokyo is 7 AM here.');
  assert.equal(asked('what is 9 am in London here', { now, here }).replace(/\s/g, ' '), '9 AM in London is 10 AM here.');
  assert.equal(asked('What’s 9 am London time here?', { now, here }).replace(/\s/g, ' '), '9 AM in London is 10 AM here.');
  assert.equal(asked('what is on at 3 pm in London', { now, here }), '');
});
