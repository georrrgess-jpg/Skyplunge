// Only the chosen account. Searches return headers to the user before the selected messages are opened.
'use strict';
const { clean, probablyBooking, parse } = require('./booking');
const { DAY } = require('./time');
const { carrier, official, observe } = require('./status');
function mailboxes(ctx) {
  const all = ctx.parts.connections?.vault?.all || [];
  return all.filter((a) => ['google', 'microsoft', 'mail'].includes(a.kind)).map(({ id, address }) => ({ id, address }));
}
function accountOf(ctx, id) {
  const mail = ctx.parts.connections?.mail;
  const a = mail?.accounts?.().find((a) => a.id === id);
  if (!a || !mailboxes(ctx).some((v) => v.id === id && v.address === a.address)) throw Error('Choose a connected mailbox again.');
  return { a, mail };
}
async function search(ctx, id, since, sender, check) {
  const { a, mail } = accountOf(ctx, id);
  if (mail.chosen(a.address).length !== 1) throw Error('More than one connection uses this address. Choose a unique mailbox.');
  const { mails } = await mail.list({ since, ...(sender ? { from: sender } : {}) }, { account: a.address, interactive: true, count: 60 });
  check();
  return mails.filter((m) => m.account.id === id && m.date >= since && probablyBooking(m.subject)).map((m) => ({
    n: m.n, title: clean(m.subject), sender: clean(m.from.address), at: m.date,
  }));
}
async function open(ctx, id, ns, check) {
  const { a, mail } = accountOf(ctx, id), rows = [];
  for (const n of ns) {
    check();
    if (mail.get(n).account.id !== a.id) throw Error('Search this account again.');
    const m = await mail.read(n);
    check();
    mail.current(a);
    if (m.account.id !== a.id || mail.guard?.cached?.(n)?.level === 2) throw Error('I couldn’t trust one of these messages. Check the sender before importing.');
    if (m.text) rows.push(...parse(m.text.slice(0, 100000)));
  }
  if (!rows.length) throw Error('These messages have no readable booking text. Paste the details from the confirmation.');
  return rows;
}
async function updates(ctx, id, leg, now, check) {
  const { a, mail } = accountOf(ctx, id), domain = carrier(leg.number);
  if (!domain) return;
  function allowed() {
    check();
    mail.current(a);
    if (a.box.pass?.has && !a.box.pass.has('mailRead')) throw Error('Choose the mailbox again to allow reading booking updates.');
  }
  // Use the selected mailbox directly. Background reads never populate the conversation's numbered inbox.
  allowed();
  const headers = await mail.with(a, (box) => box.list({ from: domain, since: now - 2 * DAY }, 20));
  allowed();
  const flight = new RegExp('\\b' + leg.number.slice(0, 2) + '[ -]?' + leg.number.slice(2) + '\\b', 'i');
  const candidates = headers.filter((m) => official(m.from?.address, leg.number) && m.date <= now && m.date >= now - 2 * DAY &&
      (flight.test(m.subject) || /\b(delay|delayed|cancelled|canceled|updated|schedule change|flight change|flight status)\b/i.test(m.subject)))
    .sort((a, b) => b.date - a.date).slice(0, 4);
  for (const m of candidates) {
    allowed();
    const body = await mail.with(a, (box) => box.read(m.ref));
    allowed();
    const { text } = require('../connect/mime').withoutQuotes(body.text || '');
    const observation = observe(m.subject + '\n' + text, leg, 'Airline email', m.date);
    if (observation) return observation;
  }
}
module.exports = { mailboxes, accountOf, search, open, updates };
