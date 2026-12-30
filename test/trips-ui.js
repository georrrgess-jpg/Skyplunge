// Exercise real Trip Keeper IPC, private visits and both Home themes in a synthetic local page.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, clean, skip } = require('./documents-home');
const sample = 'Flight AA123 JFK to LHR\nDeparture: 2027-06-03 20:00\nArrival: 2027-06-04 08:00\nBooking reference: TEST42\n' +
  'Train 9034\nFrom: London\nTo: Paris\nDeparture: 2027-06-04 08:15 Europe/London\nArrival: 2027-06-04 12:20 Europe/Paris\n' +
  'Hotel: River House\nAddress: 125 Elm Street\nCheck-in: 2027-06-04 16:00 Europe/Paris\nCheck-out: 2027-06-06 11:00 Europe/Paris\n' +
  'Ticket: Museum\nDate: June 4, 2027 2:30 PM Europe/Paris';
for (const [width, theme] of [[1180, 'dark'], [470, 'light']]) test('Trip Keeper review, local dates and transfer warnings at ' + width, { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'trips', also: ['trips'], width, theme, key: false });
  const { p } = r;
  const text = p.getByLabel('Booking text');
  await text.waitFor();
  await clean(r, 'Trip Keeper start ' + width);
  await text.fill(sample);
  await r.press('Review booking');
  await p.getByLabel('Trip name').fill('Paris weekend');
  assert.equal(await p.getByLabel('Kind', { exact: true }).count(), 4);
  await clean(r, 'Trip Keeper review ' + width);
  await r.press('Save trip');
  await p.locator('.trip-leg').first().waitFor();
  assert.equal(await p.locator('.trip-leg').count(), 4);
  assert.match(await p.locator('.trip-page').innerText(), /Only 15 min/);
  assert.doesNotMatch(await p.locator('.trip-page').innerText(), /TEST42/);
  await clean(r, 'Trip Keeper plan ' + width);
  const show = p.getByText('Show booking code');
  await show.focus();
  await p.keyboard.press('Enter');
  assert.match(await p.locator('.trip-page').innerText(), /TEST42/);
  await p.locator('.trip-strip [aria-pressed]').nth(1).click();
  assert.equal(await p.locator('.trip-leg').count(), 1);
  await r.press('All days');
  assert.equal(await p.locator('.trip-leg').count(), 4);
  await r.press('New trip', { exact: true });
  await text.waitFor();
  assert.equal(await text.inputValue(), '');
  await r.press('Cancel', { exact: true });
  await p.getByText('Paris weekend').waitFor();
  r.talk.daily.trips.match('What’s the plan for Friday?', { direct: 'spoken' }).run();
  await p.locator('.trip-match').first().waitFor();
  assert.equal(await p.locator('.trip-match').count(), 3);
  assert.equal(r.state.sent.length, 0);
  r.fine();
});

test('A refresh or a changed choice in Trip Keeper leaves the cursor and unfinished words where they are', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'trips', also: ['trips'], width: 1180, theme: 'dark', key: false }), { p } = r;
  const at = () => p.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '');
  await p.getByLabel('Booking text').fill(sample);
  await r.press('Review booking');
  // Changing the kind draws the review again.
  const kind = p.getByLabel('Kind', { exact: true }).nth(1);
  await kind.focus();
  await kind.selectOption('ticket');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('[aria-label="Kind"]')].indexOf(document.activeElement)), 1);
  await p.getByLabel('Kind', { exact: true }).nth(1).selectOption('train');
  await p.getByLabel('Trip name').fill('Paris');
  await r.press('Save trip');
  await p.locator('.trip-leg').first().waitFor();
  await p.getByText('Check another fare').click();
  const quote = p.getByLabel('Quoted option with route, times and total');
  await quote.fill('Option AA125 JFK');
  await quote.evaluate((e) => e.setSelectionRange(3, 3));
  r.ctx.home.tell('trips', { refresh: true });
  await p.waitForTimeout(600);
  assert.equal(await quote.inputValue(), 'Option AA125 JFK');
  assert.ok(await quote.isVisible());
  assert.equal(await at(), 'Quoted option with route, times and total');
  assert.equal(await quote.evaluate((e) => e.selectionStart), 3);
  r.fine();
});
