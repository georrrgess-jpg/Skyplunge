'use strict';
// Which mails are from people, which of those wait for an answer, and who has not
// answered yet. Worked out on this PC, from what the mails say.
const { one } = require('./selection');
const { nameOf, cut } = require('./mail');

const DAY = 86400e3;
const RECENT = 14 * DAY;
const LOOK = 8; // mails that are opened to see what they ask
/** What no person writes: by the address, by the name, by the subject. */
const MACHINE = /^(?:no-?_?\.?reply|do-?_?not-?_?reply|mailer-daemon|postmaster|bounces?|notif\w*|alerts?|news(?:letters?)?|marketing|promo\w*|offers?|deals?|updates?|digest|info|hello|support|service|billing|receipts?|orders?|shipping|account\w*|security|team|automated|system|calendar-notification)(?:[+._-]|$)|(?:no-?reply|notifications?|newsletter)/i;
const BULK = /\b(?:newsletter|weekly|daily digest|digest|deals|offers|notifications?|team|store|shop|customer (?:care|service))\b/i;
const NOTICE = /\b(?:\d+ ?% off|sale\b|unsubscribe|newsletter|(?:your|order) (?:receipt|order|invoice|statement|booking|sign-?in code|password|verification)|verify your|security alert|has shipped|out for delivery|webinar|special offer|automatic reply|out of office|accepted:|declined:|tentative:|canceled:)/i;
const ASKS = /\?(?:\s|$|["”)])|\b(?:can|could|would|will) you\b|\bplease\b|\blet (?:me|us) know\b|\b(?:waiting|need) (?:for|to hear|your)\b|\bget back to me\b|\brsvp\b|\bconfirm\b|\byour (?:thoughts|feedback|answer|reply|approval)\b|\bby (?:mon|tues|wednes|thurs|fri|satur|sun|tomorrow|today|end of|noon)\w*\b/i;
const POLITE = /\b(?:how are you|hope you|please find|please see|please note|no (?:need to|reply)|let me know if you have any questions)\b/i;

const subject = (s) => String(s || '').toLowerCase().replace(/^(?:\s*(?:re|fwd?|aw|wg|sv|antw)\s*(?:\[\d+\])?:\s*)+/i, '').replace(/\s+/g, ' ').trim();
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

/** Whether a mail was written by somebody, to be read by the user. */
function personal(m) {
  const address = m.from.address || '', at = address.split('@')[0];
  return !MACHINE.test(at) && !BULK.test(m.from.name || '') && !NOTICE.test(m.subject || '');
}

/** The one sentence that wants something, or ''. */
function wants(text) {
  const all = text.replace(/<?https?:\/\/\S+>?/g, '').split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 3);
  const good = all.filter((s) => ASKS.test(s) && !POLITE.test(s));
  const best = good.find((s) => /\?/.test(s)) || good[0] || '';
  return cut(best.replace(/^(?:hi|hey|hello|dear)\b[^,!]{0,30}[,!]\s*/i, '').replace(/\s+/g, ' '), 110);
}

/** "by Thursday", when it says so. */
const due = (text) => /\bby ((?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|today|the end of (?:the )?(?:day|week|month)|noon|end of (?:day|week))\b/i.exec(text)?.[1] || '';

// Reading a set of headers must not turn into several simultaneous consent prompts.
async function bodies(mail, list, failed) {
  const accounts = [...new Map(list.map((m) => [m.account.id, m.account])).values()];
  if (accounts.length > 1 && accounts.some((a) => a.box?.pass?.has?.('mailRead') === false)) one(accounts, 'mail');
  const read = await Promise.allSettled(list.map((m) => mail.read(m.n)));
  const misses = read.filter((r) => r.status === 'rejected');
  if (misses.length && misses.length === read.length) throw misses[0].reason;
  if (misses.length) failed.push(misses[0].reason.message);
  return read;
}

/**
 * Mails from people that ask for something and got no answer, the most pressing first.
 * @returns { waiting: [{ mail, wants, due }], failed }
 */
async function waiting(mail, { now = Date.now(), most = LOOK, interactive = true } = {}) {
  const [inbox, sent] = await Promise.all([mail.list({ since: now - RECENT }, { count: 40, interactive }), mail.list({ since: now - RECENT, folder: 'sent' }, { count: 50, interactive }).catch(() => ({ mails: [] }))]);
  const answered = (m) => sent.mails.some((s) => s.account.id === m.account.id && s.date > m.date && [...s.to, ...(s.cc || [])].some((p) => same(p.address, m.from.address)) && subject(s.subject) === subject(m.subject));
  const seen = new Set(), list = inbox.mails.filter((m) => {
    if (!personal(m) || same(m.from.address, m.account.address) || answered(m)) return false;
    // Sent to a crowd with the user only in copy, it is rarely theirs to answer.
    if (m.to?.length && !m.to.some((p) => same(p.address, m.account.address)) && m.cc?.some((p) => same(p.address, m.account.address))) return false;
    const key = `${m.account.id} ${m.from.address} ${subject(m.subject)}`.toLowerCase();
    return !seen.has(key) && seen.add(key); // only the latest of an exchange
  });
  const read = await bodies(mail, list.slice(0, most), inbox.failed);
  const out = read.flatMap((r, i) => {
    const text = r.value?.text || '', ask = wants(text);
    return ask ? [{ mail: list[i], wants: ask, due: due(text) }] : [];
  });
  return { waiting: out.sort((a, b) => !!b.due - !!a.due || b.mail.unread - a.mail.unread || b.mail.date - a.mail.date), failed: inbox.failed };
}

/** Whom the user has asked something and who has not come back on it. */
async function silent(mail, { now = Date.now(), most = LOOK } = {}) {
  const [sent, inbox] = await Promise.all([mail.list({ since: now - RECENT, folder: 'sent' }, { count: 40 }), mail.list({ since: now - RECENT }, { count: 80 })]);
  const seen = new Set(), list = sent.mails.filter((s) => {
    const [to] = s.to || [], key = `${s.account.id} ${to?.address} ${subject(s.subject)}`.toLowerCase();
    if (!to || seen.has(key) || same(to.address, s.account.address) || MACHINE.test(to.address.split('@')[0])) return false;
    seen.add(key);
    return !inbox.mails.some((m) => m.account.id === s.account.id && m.date > s.date && same(m.from.address, to.address));
  });
  const read = await bodies(mail, list.slice(0, most), sent.failed);
  return { silent: read.flatMap((r, i) => (wants(r.value?.text || '') ? [{ mail: list[i], who: list[i].to[0], wants: wants(r.value.text) }] : [])), failed: sent.failed };
}

/**
 * All that went back and forth on one matter, the oldest first.
 * @returns the mails with their own words, without what they quote
 */
async function thread(mail, n, { most = 8 } = {}) {
  const m = await mail.read(n), about = subject(m.subject), others = [m.from, ...m.to].filter((p) => !same(p.address, m.account.address));
  const lists = await Promise.allSettled([mail.list({ subject: about || undefined }, { count: 25, account: m.account.address }), mail.list({ subject: about || undefined, folder: 'sent' }, { count: 25, account: m.account.address })]);
  const all = [m, ...lists.flatMap((r) => r.value?.mails || []).filter((x) => x.n !== m.n && subject(x.subject) === about && [x.from, ...(x.to || [])].some((p) => others.some((o) => same(o.address, p.address))))];
  const by = new Map(all.map((x) => [x.id || x.n, x]));
  const last = [...by.values()].sort((a, b) => a.date - b.date).slice(-most);
  const read = await Promise.allSettled(last.map((x) => (x.n === m.n ? m : mail.read(x.n))));
  return read.flatMap((r) => (r.value ? [r.value] : []));
}

/** How the user writes, from what they sent: to this person if there is some, else to anyone. */
async function tone(mail, address, { most = 3, account } = {}) {
  const to = address ? (await mail.list({ to: address, folder: 'sent' }, { count: 6, account, interactive: false }).catch(() => ({ mails: [] }))).mails : [];
  const list = to.length >= 2 ? to : [...to, ...(await mail.list({ folder: 'sent' }, { count: 8, account, interactive: false }).catch(() => ({ mails: [] }))).mails];
  const read = await Promise.allSettled([...new Map(list.map((m) => [m.n, m])).values()].slice(0, most + 2).map((m) => mail.read(m.n)));
  return read.flatMap((r) => (r.value?.text?.trim().length > 15 ? [cut(r.value.text.trim(), 420)] : [])).slice(0, most);
}

module.exports = { personal, wants, due, waiting, silent, thread, tone, subject, nameOf };
