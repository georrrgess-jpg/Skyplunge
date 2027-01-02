'use strict';
// What goes along with a wish fits its kind: an invoice is no budget, and the price of a journey is asked by somebody with a life of their own.
const test = require('node:test'), assert = require('node:assert/strict');
const { beyond } = require('../src/main/packs/beyond');
const { weighty } = require('../src/main/memory/bearing');

test('an invoice or a quote for a customer gets what belongs on one, and nothing is added to it', () => {
  for (const s of ['Write me an invoice for the Petrakis family: three guitar lessons at thirty-five each.', 'New invoice for Cafe Nordlicht, same as the last ones.', 'write a quote for the new client', 'draft a quotation for painting the hall', 'make a receipt for the rent']) {
    assert.match(beyond(s), /its own number.*until when it is due.*marked blank/, s);
    assert.ok(!/reserve; |people forget/.test(beyond(s)), s);
  }
  assert.match(beyond('make a budget for the trip'), /reserve/);
  for (const s of ['write a quote from Einstein on the card', 'open the invoice from May', 'send the invoice to Dana']) assert.ok(!/its own number/.test(beyond(s)), s);
});

test('prices and times of a journey are fitted to them', () => {
  for (const s of ['What’s the cheapest flight to Lisbon on Tuesday the 20th?', 'any trains to Graz tonight', 'how much is a hotel in Rome', 'find me a cheap flight to Oslo', 'flights from Vienna to Oslo']) assert.ok(weighty(s), s);
  for (const s of ['find the flight mail', 'close the tickets tab', 'how much is 20 percent of 80', 'print the tickets for Rome']) assert.ok(!weighty(s), s);
});
