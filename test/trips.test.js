// Local booking messages, synthetic mailboxes and mock airline pages. No real travel or live credentials.
'use strict';
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const make = require('../src/main/parts/trips');
const { Mail } = require('../src/main/connect/mail');
const { local, instant, clockOf, dateOf } = require('../src/main/trips/time');
const { email, parse, reviewed } = require('../src/main/trips/booking');
const { mergeStatus, answer, command, combine, timeline } = require('../src/main/trips/plan');
const { keeper } = require('../src/main/trips/keeper');
const { provider, observe, official, statusAddress, statusRequest, travelDay, publicReader, offer } = require('../src/main/trips/status');
const { updates } = require('../src/main/trips/mail');

const message = `Flight AA123 JFK to LHR
Departure: 2027-06-03 20:00
Arrival: 2027-06-04 08:00
Booking reference: ABCDEF
Train 9034
From: London
To: Paris
Departure: 2027-06-04 09:00 Europe/London
Arrival: 2027-06-04 12:20 Europe/Paris
Hotel: River House
Address: 125 Elm Street
Check-in: 2027-06-04 16:00 Europe/Paris
Check-out: 2027-06-06 11:00 Europe/Paris
Ticket: Museum
Date: June 4, 2027 2:30 PM Europe/Paris`;
const today = Date.parse('2027-06-03T18:00Z');
const url = 'https://www.aa.com/flightstatus?flight=AA123&date=2027-06-03';
const delayed = 'Flight AA123\nJune 3, 2027\nStatus: delayed\nEstimated arrival: 2027-06-04 09:30';
const alternative = 'Option AA125 JFK to LHR departs 17:00 arrives 07:30 USD 40';
const itinerary = () => parse(message).map(reviewed);
function rig(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(home, 'trips-')), pages = {}, shutdown = [];
  const talks = [], opened = [], approvals = [], events = [];
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection() {} });
  const talk = Object.assign(new EventEmitter(), { use() {} });
  talk.on('local-caption', (d) => talks.push(d));
  const ctx = {
    app: { getPath: () => dir }, settings: { key: () => 'test-key' }, talk, onQuit: (fn) => shutdown.push(fn), parts: {},
    agent: { askApproval: async (what, how) => { approvals.push({ what, how }); return { yes: options.yes !== false }; } },
    home: { page: (name, api) => { pages[name] = api; }, window: () => win, open: (name) => opened.push(name), tell: (n, d) => events.push([n, d]) },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
  };
  t.after(() => shutdown.forEach((fn) => fn()));
  return { dir, ctx, win, pages, talks, opened, approvals, events };
}
function fixture(t, options = {}, deps = {}) {
  const r = rig(t, options), k = keeper(r.ctx, { now: () => today, ...deps });
  t.after(k.stop);
  const act = (op, data = {}) => k.act(op, data);
  const save = (data = {}) => act('save', { name: 'Summer', rows: parse(message), ...data });
  return { ...r, k, act, save };
}
const ref = (v) => ({ id: v.id, revision: v.revision });
function connected(ctx, content = delayed, from = 'alerts@updates.aa.com') {
  const calls = [], mailbox = { id: 'mail1', address: 'traveler@example.invalid', kind: 'google',
    box: { pass: { has: () => true, ensure: async () => {} },
      async list(q, count) {
        calls.push(['list', q, count]);
        return [{ subject: 'Flight AA123', date: today - 60000, from: { address: from }, ref: { id: 'ref1' } },
          { subject: 'Birthday party', date: today - 120000, from: { address: 'test@example.invalid' }, ref: { id: 'ref2' } }];
      },
      async read(r) { calls.push(['read', r]); return { text: content }; },
    } };
  const other = { id: 'mail2', address: 'second@example.invalid', kind: 'mail', box: { list() { assert.fail('unselected mailbox'); } } };
  const accounts = [mailbox, other];
  ctx.parts.connections = { vault: { all: accounts }, mail: new Mail({ accounts: () => accounts }) };
  return { calls, mailbox, accounts };
}
test('one message yields flights, trains, hotels and tickets without moving times to PC time', () => {
  const legs = itinerary();
  assert.deepEqual(legs.map((r) => r.kind), ['flight', 'train', 'hotel', 'ticket']);
  assert.deepEqual(legs.map((r) => r.code), ['ABCDEF', '', '', '']);
  assert.equal(legs[0].begin, Date.parse('2027-06-04T00:00Z'));
  assert.equal(legs[0].finish, Date.parse('2027-06-04T07:00Z'));
  assert.equal(legs[1].finish, Date.parse('2027-06-04T10:20Z'));
  assert.equal(legs[2].address, '125 Elm Street');
  assert.equal(legs[3].start, '2027-06-04T14:30');
  assert.equal(legs[3].title, 'Museum');
  assert.equal(legs[0].hint, undefined);
  assert.equal(timeline({ legs }, today).issues.length, 0);
});
test('date ambiguity, overnight rollover, half-hour offsets and both DST transitions', () => {
  assert.equal(dateOf('3/4/2027'), '');
  assert.equal(dateOf('25/9/2027'), '2027-09-25');
  assert.equal(dateOf('8 Sep 2027'), '2027-09-08');
  assert.equal(clockOf('12:00 AM'), '00:00');
  assert.equal(clockOf('9 pm'), '21:00');
  assert.equal(local(instant('2027-01-02T01:00', '+05:30'), 'UTC'), '2027-01-01T19:30');
  for (const text of ['2027-03-14T02:05', '2027-11-07T01:55']) assert.throws(() => instant(text, 'America/New_York'), /clocks/);
  assert.throws(() => instant('2027-02-30T12:00', 'UTC'));
  assert.throws(() => instant('2027-10-01T09:00', 'CST'));
  assert.throws(() => reviewed({ ...parse(message)[0], end: '2027-06-03T08:00' }), /overnight/);
});
test('folded lines and separate local dates are read without discarding a segment', () => {
  const sample = 'Flight: BA117\nFrom: London (LHR)\nTo: New York (JFK)\nDate: 30 Apr 2027\nDeparture: 08:25 Arrival: 11:10 Booking reference: DEMO22';
  const [leg] = parse(sample).map(reviewed);
  assert.equal(leg.number, 'BA117');
  assert.equal(leg.from, 'LHR');
  assert.equal(leg.to, 'JFK');
  assert.equal(leg.finish, Date.parse('2027-04-30T15:10Z'));
  assert.equal(leg.code, 'DEMO22');
});
test('a MIME booking skips attachments and never takes a URL out of an email', () => {
  const body = Buffer.from('Hotel: Inn\nCheck-in: 2027-07-24 12:00 UTC\nhttps://www.aa.com/flightstatus').toString('base64');
  const bytes = Buffer.from('Content-Type: multipart/mixed; boundary="sample"\r\n\r\n--sample\r\nContent-Type: text/plain\r\nContent-transfer-encoding: base64\r\n\r\n' + body +
    '\r\n--sample\r\nContent-Type: text/plain\r\nContent-Disposition: attachment\r\n\r\nHidden attachment\r\n--sample--');
  const text = email(bytes);
  assert.match(text, /Hotel: Inn/);
  assert.doesNotMatch(text, /Hidden/);
  assert.equal(parse(text)[0].statusUrl, '');
  assert.throws(() => email(Buffer.alloc(2000001)));
});
test('the trip stays local, deduplicated and in chronological order', () => {
  const legs = itinerary();
  const all = combine([], [...legs, ...itinerary()]);
  assert.deepEqual(all.map((r) => r.kind), ['flight', 'train', 'ticket', 'hotel']);
  assert.throws(() => combine(legs, [{ ...legs[1], to: 'Amsterdam' }]), /versions/);
  const rows = timeline({ legs }, today).rows, q = command('What’s the plan for Friday?');
  assert.match(answer(rows, q, today), /Train 9034.*Museum.*River House/);
  assert.doesNotMatch(answer(rows, q, today), /AA123|ABCDEF/);
  assert.equal(command('Plan a flight with the cheapest fare'), undefined);
  assert.equal(command('When is my flight?').kind, 'flight');
});
test('alert identity needs the whole number, actual departure date and one flight', () => {
  const [leg] = itinerary();
  assert.equal(travelDay(leg, Date.parse('2027-06-04T02:00Z')), true);
  assert.equal(travelDay(leg, Date.parse('2027-06-04T04:00Z')), false);
  for (const text of [delayed.replace('AA123', 'AA1234'), delayed.replace('June 3', 'June 1'), delayed + '\nFlight DL123', 'Flight AA123 delayed']) assert.equal(observe(text, leg, 'site', today), undefined);
  assert.equal(observe(delayed, leg, 'site', today).finish, Date.parse('2027-06-04T08:30Z'));
  assert.equal(observe('Flight AA123 is canceled\n2027-06-03', leg, 'site', today).cancelled, true);
});
test('public result labels can sit above a time, or share a line without borrowing the other clock', () => {
  const [leg] = itinerary();
  const split = observe('AA123\n3 Jun 2027\nEstimated departure\n20:15\nExpected arrival\n08:40', leg, 'site', today);
  assert.equal(split.begin, leg.begin + 900000);
  assert.equal(split.finish, leg.finish + 2400000);
  const joined = observe('AA123\n3 Jun 2027\nEstimated departure 20:15 Estimated arrival 08:40', leg, 'site', today);
  assert.deepEqual(joined, split);
  assert.equal(observe('AA123\n3 Jun 2027\nNew departure 00:10', leg, 'site', today), undefined);
});
test('comparison flags a missed connection, ranks only feasible priced fixes and shows at most two', () => {
  const legs = itinerary(), leg = legs[0];
  leg.live = observe([delayed, alternative, alternative.replace('125', '126').replace('40', '30'), alternative.replace('125', '127'),
    alternative.replace('125', '129').replace('07:30', '09:30'), alternative.replace('JFK', 'BOS'), alternative.replace('USD', 'from USD')].join('\n'), leg, 'site', today);
  const plan = timeline({ legs, margin: 45 }, today);
  assert.deepEqual(plan.issues.map((r) => r.id), [legs[1].id]);
  assert.match(plan.issues[0].text, /30 min before/);
  assert.equal(plan.fixes.length, 2);
  assert.deepEqual(plan.fixes.map((f) => f.fare), ['USD 40.00', 'USD 30.00']);
  assert.equal(leg.end, '2027-06-04T08:00');
  assert.equal(offer(alternative.replace('USD 40', '$80 plus tax'), leg), undefined);
  assert.equal(offer(alternative.replace('LHR', 'LGW'), leg), undefined);
  assert.equal(offer(alternative.replace('USD 40', '$20 or $90'), leg), undefined);
});
test('conflicting reports do not overwrite the booked times or recommend another fare', () => {
  const legs = itinerary(), leg = legs[0];
  leg.live = mergeStatus(observe(delayed, leg, 'site', today), observe(delayed.replace('09:30', '10:00'), leg, 'mail', today));
  const p = timeline({ legs }, today);
  assert.match(p.issues[0].text, /disagree/);
  assert.equal(p.fixes.length, 0);
  assert.equal(p.rows[0].arrival, leg.finish);
});
test('allow only carrier HTTPS pages and private GET requests with no forms, payments or sign-in details', () => {
  assert.ok(official('delay@messages.aa.com', 'AA123'));
  for (const sender of ['a@evilaa.com', 'a@aa.com.example', 'a@united.com', 'x@y@aa.com']) assert.equal(official(sender, 'AA123'), false);
  assert.equal(statusAddress(url, 'AA123'), url);
  for (const link of [url.replace('https:', 'http:'), url.replace('aa.com', 'aa.com.example'), url + '&pnr=abc', url + '&name=Ann', url.replace('status', 'status/logIn'),
      url.replace('www.', 'me@www.'), 'https://127.0.0.1/flightstatus', url.replace('flightstatus', 'flightstatus/ABCDEF')]) assert.equal(statusAddress(link, 'AA123', 'ABCDEF'), '');
  const request = { method: 'GET', resourceType: 'mainFrame', url };
  assert.ok(statusRequest(url, 'AA123', request));
  for (const change of [{ method: 'POST' }, { url: url + '&key=password' }, { resourceType: 'subFrame' }, { url: 'https://elsewhere.test/file', resourceType: 'script' }]) {
    assert.equal(statusRequest(url, 'AA123', { ...request, ...change }), false);
  }
});
test('Bob’s own browser is isolated, read-only and immediately released, including on failure', async () => {
  const seen = [];
  let broken = false;
  class Browser {
    constructor(options) { assert.equal(options.statusOnly, true); }
    async clear() { seen.push('clear'); }
    open() { return { url, status: 200, async go() { seen.push('go'); }, async look() { if (broken) throw Error('offline'); }, run(op) { assert.equal(op, 'read'); seen.push('read'); return delayed; }, close() { seen.push('closed'); } }; }
  }
  const read = publicReader({ Browser }), leg = { ...itinerary()[0], statusUrl: url };
  assert.equal(await read(leg, new AbortController().signal), delayed);
  broken = true;
  await assert.rejects(read(leg, new AbortController().signal), /offline/);
  assert.deepEqual(seen, ['clear', 'go', 'read', 'closed', 'clear', 'clear', 'go', 'closed', 'clear']);
});
test('a future provider receives public fields only', async () => {
  const read = provider({}, { read: async (data) => {
    assert.deepEqual(data, { number: 'AA123', day: '2027-06-03', from: 'JFK', to: 'LHR' });
    return delayed;
  } });
  assert.equal((await read(itinerary()[0], new AbortController().signal, today)).source, 'Flight provider');
});
test('opt-in mailbox search previews headers and only opens explicitly selected messages', async (t) => {
  const { ctx, act } = fixture(t);
  const { calls } = connected(ctx, message);
  const { hits } = await act('search', { mailId: 'mail1' });
  assert.deepEqual(calls.map((c) => c[0]), ['list']);
  assert.equal(hits.length, 1);
  await assert.rejects(act('import', { mailId: 'mail1', ns: [2] }));
  await assert.rejects(act('import', { mailId: 'mail2', ns: [1] }));
  const { draft } = await act('import', { mailId: 'mail1', ns: [1] });
  assert.equal(draft.length, 4);
  assert.deepEqual(calls.map((c) => c[0]), ['list', 'read']);
});
test('background checks skip lookalikes, do not request consent or read a disconnected account', async (t) => {
  const { ctx } = fixture(t), [leg] = itinerary();
  const { calls, mailbox, accounts } = connected(ctx, delayed, 'a@aa.com.fake');
  assert.equal(await updates(ctx, mailbox.id, leg, today, () => {}), undefined);
  assert.equal(calls.length, 1);
  mailbox.box.pass.has = () => false;
  await assert.rejects(updates(ctx, mailbox.id, leg, today, () => {}), /allow/);
  assert.equal(calls.length, 1);
  accounts.shift();
  await assert.rejects(updates(ctx, mailbox.id, leg, today, () => {}), /mailbox/);
});
test('encrypted, scoped storage excludes original messages and pauses checks on changes', async (t) => {
  const { ctx, dir, k, act, save, approvals } = fixture(t);
  const v = await save();
  assert.equal(k.list().length, 1);
  const disk = fs.readFileSync(path.join(dir, 'trips-private.json'), 'utf8');
  assert.doesNotMatch(disk, /ABCDEF|JFK|River House|Summer/);
  assert.doesNotMatch(JSON.stringify(JSON.parse(Buffer.from(JSON.parse(disk).accounts[0].secret, 'base64'))), /hint|Booking reference:/);
  const w = await act('save', { ...ref(v), name: 'Summer', rows: [{ ...parse(message)[0], title: 'Return' }], edit: v.plan.rows[0].id });
  assert.equal(w.watching, false);
  assert.ok(approvals[0].how.local);
  await assert.rejects(act('delete', ref(v)), /changed/);
  ctx.settings.key = () => 'another';
  assert.equal(k.list().length, 0);
  await assert.rejects(act('view'), /private mode/);
});
test('refused monitoring, edits and deletion leave the original schedule untouched', async (t) => {
  const { ctx, act, save } = fixture(t, { yes: false });
  const { calls } = connected(ctx);
  const original = await save();
  const no = await act('watch', { ...ref(original), on: true, mailId: 'mail1' });
  assert.equal(no.watching, false);
  assert.deepEqual(calls, []);
  const still = await act('save', { ...ref(no), name: 'Other', rows: [parse(message)[1]], edit: no.plan.rows[0].id });
  assert.deepEqual(still, original);
  assert.deepEqual(await act('delete', ref(no)), original);
});
test('travel day only, one alert for a change and no readings after disable', async (t) => {
  let now = today - 86400000;
  const { ctx, act, save, k, talks } = fixture(t, {}, { now: () => now });
  const { calls } = connected(ctx);
  const v = await save();
  const on = await act('watch', { ...ref(v), on: true, mailId: 'mail1' });
  assert.equal(on.watching, true);
  assert.deepEqual(calls, []);
  now = today;
  await k.poll();
  assert.deepEqual(calls.map((c) => c[0]), ['list', 'read']);
  assert.equal(k.view().plan.issues.length, 1);
  await k.poll();
  assert.equal(calls.length, 2);
  now += 900000;
  await k.poll();
  assert.equal(talks.length, 1);
  assert.doesNotMatch(talks[0].text, /AA123|LHR|JFK/);
  await act('watch', { ...ref(k.view()), on: false });
  now += 900000;
  await k.poll();
  assert.equal(calls.length, 4);
});
test('an offline page keeps the last report and clearly marks it stale', async (t) => {
  let available = true;
  const { save, act } = fixture(t, {}, { readStatus: async (leg) => {
    if (!available) throw Error('offline');
    return observe(delayed, leg, 'site', today);
  } });
  const rows = parse(message);
  rows[0].statusUrl = url;
  const v = await save({ rows });
  const yes = await act('watch', { ...ref(v), on: true });
  assert.equal(yes.plan.issues.length, 1);
  available = false;
  const stale = await act('check', ref(yes));
  assert.equal(stale.plan.issues.length, 1);
  assert.match(stale.report, /out of date/);
});
test('a deleted trip cannot return when a late read resolves', async (t) => {
  let started, finish;
  const begun = new Promise((resolve) => { started = resolve; });
  const { save, act, k } = fixture(t, {}, { readStatus: (leg) => { started(); return new Promise((ok) => { finish = () => ok(observe(delayed, leg, 'site', today)); }); } });
  const rows = parse(message);
  rows[0].statusUrl = url;
  const v = await save({ rows });
  const old = act('watch', { ...ref(v), on: true });
  await begun;
  k.drop(v.id);
  finish();
  await assert.rejects(old);
  assert.deepEqual(k.list(), []);
});
test('voice day request opens the private page, only speaks locally and revokes pending visits on account change', async (t) => {
  const r = rig(t), { ctx, pages, opened, talks } = r;
  const api = make(ctx, { now: () => today });
  assert.equal(fs.readdirSync(r.dir).length, 0);
  const id = pages.trips.enter();
  const v = await pages.trips.save({ id, data: { name: 'Summer', rows: parse(message) } });
  const skill = ctx.talk.daily.trips;
  assert.ok(skill.match('What’s the plan for Friday?', { direct: 'spoken' }).run());
  assert.deepEqual(opened, ['trips']);
  assert.match(talks[0].text, /Train 9034/);
  assert.ok(talks[0].read);
  assert.equal(skill.match('Show my trip', { direct: null }), undefined);
  assert.equal(skill.match('Show my trip', { practice: true }), undefined);
  assert.equal(api.list()[0].id, v.id);
  ctx.talk.emit('account-changed');
  assert.throws(() => pages.trips.view({ id }), /again/);
});
