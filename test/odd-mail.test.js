'use strict';
// What the scam rules know reaches the mails that Bob reads and answers himself: new bank details, and a name that writes from elsewhere.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Senders, doubt } = require('../src/main/guard/mail');
const { Mail, lines } = require('../src/main/connect/mail');

const from = (name, address) => ({ name, address }), m = (subject, text, who = from('Hillside Lettings', 'office@hillside.example')) => ({ subject, text, from: who, date: 5e12 });

test('new bank details and a request for money from a new address are said, ordinary mail is not', () => {
  for (const x of [m('New bank account for your rent', 'From now on the rent goes to a new bank account, IBAN GB00 TEST.'), m('Invoice 12', 'Please note that our bank details have changed.'), m('Payroll', 'I have changed my bank, please use the new account details for my salary.')]) assert.match(doubt(x)?.say || '', /bank details are new.*Ring them/, x.subject);
  for (const x of [m('Your rent statement', 'Dear tenant, here is your statement. Rent paid: 850.'), m('Lunch?', 'Shall we meet at the bank at one?'), m('Invoice 12', 'Attached is the invoice for March, payable within 30 days to the usual account.'), m('Inspection', 'The inspection is on 14 May at 10:00.')]) assert.equal(doubt(x), null, x.subject);
  assert.match(doubt(m('Overdue', 'Please pay 850 today.'), 'office@hillside-real.example').say, /not the usual one \(office@hillside\.example, before that office@hillside-real\.example\)/);
  assert.equal(doubt(m('Photos', 'Here are the photos of the trip.'), 'old@home.example'), null);
});

test('the usual address of a name is the one it wrote from first, and a second one of the same house is no stranger', () => {
  const s = new Senders(), at = (address, date, name = 'Hillside Lettings') => ({ from: from(name, address), date });
  s.add([at('office@hillside.example', 100), at('office@hillside-pay.example', 200), at('info@hillside.example', 150)]);
  assert.equal(s.usual(at('office@hillside-pay.example', 200)), 'office@hillside.example');
  assert.equal(s.usual(at('info@hillside.example', 150)), '');
  assert.equal(s.usual(at('office@hillside.example', 100)), '');
  assert.equal(s.usual(at('dana@example.com', 300, 'Dana Fox')), '');
});

test('when it is read, earlier mails of that name are looked up once, and the list shows the address', async () => {
  const account = { id: 'a', kind: 'mail', address: 'me@example.com' }, old = { ref: 2, ...m('Your rent statement', ''), from: from('Hillside Lettings', 'office@hillside.example'), date: 100 }, new_ = { ref: 1, ...m('Rent', 'Please pay 850 today to the account below.'), from: from('Hillside Lettings', 'office@hillside-pay.example'), date: 200 };
  const mail = new Mail({ accounts: { ready: () => [account], of: () => [account] } });
  const asked = [];
  mail.list = async function (q) { asked.push(q); const mails = [new_, old]; this.senders.add(mails); for (const x of mails) x.usual = this.senders.usual(x); return { mails, failed: [] }; };
  const odd = await mail.doubt({ ...new_, account });
  assert.match(odd.say, /not the usual one \(office@hillside-pay\.example/);
  assert.equal(asked.length, 1);
  assert.match(lines([{ ...new_, n: 1, account }]), /<office@hillside-pay\.example, not the usual office@hillside\.example>/);
  assert.equal(await mail.doubt({ ...m('Lunch', 'At one?'), account }), null);
  assert.equal(asked.length, 1, 'nothing is looked up for an ordinary mail');
});
