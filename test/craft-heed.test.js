'use strict';
// What the PC tells a maker that he would overlook: the weekday of a date, shares that make no pie, and that a wished look is
// somebody's brand, see ../src/main/craft/heed.js. And a seating plan, which is a page to print.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const { heed, dates, likened, whole } = require('../src/main/craft/heed'), { madeBy } = require('../src/main/craft/parts'), { beyond } = require('../src/main/packs/beyond');
const pack = require('../src/main/packs/craft');
const NOW = new Date(2026, 3, 20), told = (s) => dates(s, NOW).join('; ').replace(/,(?= \d)/g, '');

test('the weekday of a date in the wish goes into the brief', () => {
  for (const [said, is] of [['an invitation for 13 June', 'Saturday 13 June 2026'], ['open house on May 4th, 10 to 2', 'Monday 4 May 2026'], ['the fair is on the third of March', 'Wednesday 3 March 2027'], ['a deck for 3 Jan 2027', 'Sunday 3 January 2027'], ['on the twenty first of december', 'Monday 21 December 2026'], ['20 April, tonight', 'Monday 20 April 2026'], ['from 30 May to 2 June', 'Tuesday 2 June 2026']]) assert.ok(told(said).includes(is), `${said}: ${told(said)}`);
  for (const said of ['we may 12 of us come', 'a card for her, born 4 March 1950', 'slides on 12 October 1492', 'on 31 April', 'a poster for the fair', 'marching band, 12 people', 'born on 3 May, so a card', '5 marbles']) assert.equal(told(said), '', said);
  const wrong = heed({ request: 'a card for Friday the 13th of June 2026', now: NOW }).join('\n');
  assert.match(wrong, /Saturday,? 13 June 2026.*They said Friday: leave the weekday out/);
  assert.doesNotMatch(heed({ request: 'a card for 13 June', now: NOW }).join('\n'), /They said/);
  assert.deepEqual(heed({ request: 'a card for Friday 13 June\n(The right date is Friday 12 June 2026, whatever is said above.)', now: NOW }), []); // it has been settled
});

test('shares that are no whole are bars, and nothing is stretched', () => {
  const note = 'Survey way to work, 45 people. Bike 42 %, bus 38 %, car 21 %, on foot 11 %.';
  assert.equal(whole('an infographic with a pie', note).sum, 112);
  assert.equal(whole('an infographic with a pie', `${note}\n${note}`).sum, 112); // its first line is its title as well
  assert.match(heed({ request: 'a pie chart of it', given: note }).join(), /112 percent.*bars/);
  assert.match(whole('a pie chart', 'Rent 45%\nFood 30%\nFun 12%').line, /only 87 percent.*not given/);
  for (const [wish, given] of [['a pie chart', 'Rent 45%\nFood 30%\nRest 25%'], ['a pie chart', '33.3%, 33.3%, 33.3%'], ['a chart of it', note], ['bars, no pie', note], ['a menu with apple pie', note], ['a pie', 'sales grew 42 %, costs 60 %']]) assert.equal(whole(wish, given), null, wish);
});

test('a look that somebody else owns gives its mood and not its logo', () => {
  for (const s of ['You know the green one with the mermaid? Basically that, but she’s holding a croissant', 'a logo that looks like Nike', 'a poster in the style of Apple', 'a Netflix-style intro', 'make it so people still think of it a bit', 'a menu like the one at Starbucks', 'something like Lego for my shop']) assert.ok(likened(s), s);
  for (const s of ['a poster like the last one', 'a flyer like my other one', 'I would like a poster for Anna', 'I’d like Friday on it', 'a card, he likes football', 'a menu, Italian style', 'same as before but blue', 'make it look like our logo', 'you know the drill, a flyer', 'a logo for my coffee van']) assert.ok(!likened(s), s);
  assert.match(heed({ request: 'a logo like Nike' }).join(), /never its name, logo/);
});

test('a seating plan is a page to print, and what is there already stays as it is', () => {
  for (const s of ['Bob, could you do a seating plan for the wedding? Eight tables of ten.', 'make a seating plan for 40 guests', 'I need a table plan for the anniversary', 'can you put together a seating arrangement for the dinner on Saturday']) assert.ok(madeBy(s)?.key === 'picture' && madeBy(s).sure, s);
  for (const s of ['show me the seating plan', 'make a seating plan in Excel', 'do my invoice', 'do a poster', 'do a backup for me']) assert.ok(!madeBy(s)?.sure, s);
  assert.match(beyond('do a seating plan for the wedding'), /every table with its number/);
});

test('whoever works on the screen hears of a date that does not fit, before he has it made', () => {
  const before = pack.craft;
  pack.craft = { fits: () => ['x'], here: () => [] };
  try {
    pack.fits = [];
    assert.ok(pack.when.test('an invitation with the old photo, Friday the 13th of June 2029'));
    assert.match(pack.amiss, /13 June 2029 is a \w+day, and they said Friday\. Ask/);
    pack.when.test('an invitation with the old photo');
    assert.equal(pack.amiss, '');
  } finally { pack.craft = before; }
});
