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
    // Nobody asks for a password in a real Google form: that case is in guard-addresses.json.
    if (!/github\.io|\/forms\//.test(url)) assert.equal(check({ url, password: true }).level, 0, url + ' with a password box');
  }
});

test('a name made of chance letters is told from an ordinary one', () => {
  for (const word of ['garden', 'shopping', 'newsletter', 'photography']) assert.ok(usual(word) > 4.4, word);
  for (const word of ['xkqzvtrp', 'qwzxjkvb']) assert.ok(usual(word) < 3.3, word);
});

test('a page inside the link itself, a program in a link and a door to another site are told apart from ordinary text', () => {
  assert.equal(judge('data:text/html,<form>').level, 2);
  assert.match(judge('javascript:alert(1)').reason, /small program/);
  assert.equal(read('data:image/png;base64,iVBORw0KGgo='), null);
  for (const text of ['Data: we meet at noon, bring the slides', 'javascript: what is it good for?', 'blob: my cat’s new name']) {
    assert.equal(read(text).kind, 'message', text);
    assert.equal(judge(text).level, 0, text);
  }
  const door = check({ url: 'https://www.google.com/url?q=https://www.example.org/page', pasted: true });
  assert.deepEqual([door.level, door.address], [0, 'www.example.org'], 'the place behind the door is what one is told about');
  assert.equal(judge('https://www.google.com/url?q=https://paypal-login.top/verify').address, 'paypal-login.top');
});

test('an ordinary “reset your password” mail of a small service gives no alarm, a borrowed one does', () => {
  const honest = {
    from: { name: 'Acme Tools', address: 'no-reply@acme-tools.io' }, subject: 'Reset your password',
    text: 'Hi Sam,\n\nSomeone asked for a new password for your Acme Tools account. Click the button below to choose one. The link expires within 24 hours.\n\nIf this was not you, you can ignore this email. Never share your password with anyone.\n\nhttps://app.acme-tools.io/reset?token=abc123',
  };
  const mail = (more) => check({ ...honest, ...more });
  assert.equal(mail().level, 0);
  assert.equal(mail({ links: [{ href: 'https://u123.ct.sendgrid.net/ls/click?upn=abc', text: 'Reset password' }] }).level, 0);
  assert.equal(mail({ links: [{ href: 'https://u123.ct.sendgrid.net/ls/click?upn=abc', text: 'https://app.acme-tools.io/reset' }] }).level, 0, 'a counter of clicks stands between them');
  assert.equal(mail({ links: [{ href: 'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fapp.acme-tools.io%2Freset&data=05', text: 'https://app.acme-tools.io/reset' }] }).level, 0, 'Outlook wraps every link');
  assert.equal(judge(`${honest.subject}\n${honest.text}`).level, 0, 'pasted');
  assert.equal(judge('We received a request to reset your password. This link will expire in 1 hour: https://app.acme-tools.io/reset/abc. If you didn’t request a password reset, please disregard this message.').level, 0);
  assert.equal(judge('Your password for Acme Tools was changed. If you did not do this, contact us at help@acme-tools.io or visit https://acme-tools.io/security').level, 0);

  assert.equal(mail({ from: { name: 'PayPal', address: 'no-reply@acme-tools.io' } }).level, 2);
  assert.equal(mail({ links: [{ href: 'https://u123.ct.sendgrid.net/ls/click?upn=abc', text: 'https://www.paypal.com/reset' }] }).level, 2, 'the words name somebody else');
  assert.ok(judge('Your mailbox password expires today. Keep your password here: https://mail-update.example.net/login').level);
  assert.ok(judge('Reset your password within 2 hours or your account will be suspended: https://portal-check.example.net/login. If you did not request this, ignore this email.').level, 'a threat is no reset mail');
  assert.ok(judge('Netflix: reset your password here https://nf-reset.example.net. If you didn’t ask for this, ignore this message.').level);
});
