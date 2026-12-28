'use strict';
// What is pasted into Scam guard: a link, an address or a message, judged on the PC. The measure on real addresses is
// in guard-fresh.md; here stand the rules that must hold, and hand-written messages, half of them honest.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { read, message } = require('../src/main/guard/read');
const { check } = require('../src/main/guard/check');
const { usual } = require('../src/main/guard/address');
const samples = require('./guard-messages.json');

const judge = (text) => { const got = read(text); return got.kind === 'message' ? message(got.data) : check(got.data); };

test('a pasted text is a link, an address or a message', () => {
  assert.equal(read('https://example.org/x').kind, 'link');
  assert.equal(read('  example.org ').kind, 'link');
  assert.equal(read('help@example.org').kind, 'address');
  assert.equal(read('https://name:word@example.org/').kind, 'link', 'a link with a sign-in in it is no mail address');
  assert.equal(read('Hello, are we still on for tomorrow?').kind, 'message');
  for (const nothing of ['', '   ', 'x']) assert.equal(read(nothing), null);
});

test('hand-written tricks are caught, and honest messages are left alone', () => {
  const missed = samples.scams.filter((t) => !judge(t).level), wrong = samples.ordinary.filter((t) => judge(t).level);
  assert.deepEqual(missed, []);
  assert.deepEqual(wrong, [], 'a false alarm teaches people to ignore the next one');
  for (const t of samples.scams) assert.match(judge(t).reason, /^[^\n]{12,170}\.$/, 'one sentence with the reason');
});

test('what gives a bare link away', () => {
  for (const url of [
    'https://paypal-account-verify.top/login', 'https://netflix.billing-update.click', 'https://usps-redelivery-help.top/track',
    'https://amazon.com.order-check.info/signin', 'https://metamask-wallet-restore.pages.dev', 'https://www.dhl.parcel-fee.xyz/pay',
  ]) assert.ok(judge(url).level, url);
});

test('ordinary addresses give no alarm, with a password box or without', () => {
  for (const url of [
    'https://www.paypal.com/signin', 'https://accounts.google.com/v3/signin', 'https://login.microsoftonline.com/common/oauth2', 'https://www.amazon.co.uk/ap/signin',
    'https://www.ebay.nl/signin', 'https://auth.openai.com/log-in', 'https://github.com/login', 'https://mail.yahoo.com', 'https://my.usps.com/login',
    'https://www.library.example.org/login', 'https://portal.university.example.edu/login', 'https://en.wikipedia.org/wiki/PayPal', 'https://apple.stackexchange.com/questions/1',
    'https://support.zendesk.com/hc/en-us', 'https://docs.google.com/forms/d/e/abc/viewform', 'https://someone.github.io/notes/', 'https://www.bankofamerica.com/login',
  ]) {
    assert.equal(judge(url).level, 0, url);
    if (!/github\.io/.test(url)) assert.equal(check({ url, password: true }).level, 0, url + ' with a password box');
  }
});

test('a name made of chance letters is told from an ordinary one', () => {
  for (const word of ['garden', 'shopping', 'newsletter', 'photography']) assert.ok(usual(word) > 4.4, word);
  for (const word of ['xkqzvtrp', 'qwzxjkvb']) assert.ok(usual(word) < 3.3, word);
});
