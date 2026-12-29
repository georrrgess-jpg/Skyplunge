'use strict';
// Connected calendar approvals, Undo and Outlook mail, all against local stand-ins.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./undo-rig');
const { safe } = require('./connect/servers');
const { requested } = require('../src/main/connect/rights');
const { Pass, PROVIDERS } = require('../src/main/connect/oauth');
const { Calendars, readWhen } = require('../src/main/connect/calendar');
const { GoogleCalendar } = require('../src/main/connect/google');
const { Outlook, OutlookCalendar } = require('../src/main/connect/graph');
const { Mail } = require('../src/main/connect/mail');
const mailPack = require('../src/main/packs/connections');
const calendarPack = require('../src/main/packs/calendar');
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

function provider(kind) {
  const google = kind === 'google', calls = [], writes = [];
  let event = null, revision = 0;
  const fetch = async (url, { method = 'GET', headers, body }) => {
    const { pathname } = new URL(url);
    calls.push({ method, pathname });
    if (pathname.endsWith('/calendarList')) return json({ items: [{ id: 'primary', primary: true, accessRole: 'owner' }] });
    if (method === 'GET') {
      if (/\/(?:calendarView|events)$/.test(pathname)) return json({ [google ? 'items' : 'value']: event ? [event] : [] });
      return event ? json(event) : json({ error: {} }, 404);
    }
    if (method !== 'POST' && headers['If-Match'] !== '"' + revision + '"') return json({}, 412);
    writes.push({ method, pathname, body: body && JSON.parse(body) });
    if (method === 'DELETE') {
      event = null;
      return new Response(null, { status: 204 });
    }
    event = { ...event, id: google ? 'event1' : 'event/1+', ...JSON.parse(body), [google ? 'etag' : '@odata.etag']: '"' + ++revision + '"' };
    return json(event, method === 'POST' ? 201 : 200);
  };
  return { calls, writes, fetch, event: () => event };
}

async function setup(t, kind) {
  const b = await bob(t, {}, { approval: 'never' });
  b.parts.undo = { inside: b.undo };
  const p = provider(kind), other = kind === 'google' ? 'microsoft' : 'google';
  const connections = require('../src/main/parts/connections');
  const api = b.parts.connections = connections({ ...b.ctx, parts: b.parts }, {
    safe, fetch: p.fetch, providers: { google: { client: { id: 'g' } }, microsoft: { client: { id: 'm' } } },
  });
  for (const k of [other, kind]) api.vault.add({ kind: k, name: k, address: k + '@example.org' }, {
    pass: { access: 'test', until: Date.now() + 3600e3, scope: requested(k, '', ['calendarRead', 'calendarWrite']) },
  });
  await b.talk.start();
  t.after(() => { mailPack.link = null; });
  const questions = [];
  let yes = true;
  b.talk.on('approval', (a) => {
    if (!a) return;
    questions.push(a.question);
    setImmediate(() => b.agent.answer(yes));
  });
  const say = async (words, answer = true) => {
    yes = answer;
    const before = b.captions.length;
    b.say(words);
    await b.answered();
    await b.idle();
    await b.undo.settled();
    return b.captions.slice(before).at(-1);
  };
  return { b, p, api, questions, say };
}

for (const kind of ['google', 'microsoft']) test(kind + ' voice edits and Undo are approved on the selected account', async (t) => {
  const { say, questions, p, b } = await setup(t, kind);
  const name = kind === 'google' ? 'Google' : 'Outlook';
  const add = 'Add dentist to my ' + name + ' calendar tomorrow at 3 PM';
  assert.match(await say(add, false), /left your calendar alone/);
  assert.equal(p.writes.length, 0);
  assert.match(await say(add), /on your calendar/);
  assert.equal(p.writes[0].method, 'POST');
  const start = p.event().start;
  const job = b.undo.journal.jobs.find((j) => j.steps.some((s) => s.op === 'calendar'));
  assert.doesNotMatch(JSON.stringify(job.steps), /Dentist|example.org|Bearer/);
  const before = p.calls.length;
  assert.match((await b.page.preview({ id: job.id })).does.join(), /new event is gone/);
  assert.equal(p.calls.length, before);
  assert.match(await say('Move my dentist to 4 PM on my ' + name + ' calendar'), /is now/);
  assert.notDeepEqual(p.event().start, start);
  assert.match(await say('undo'), /back as before/);
  assert.deepEqual(p.event().start, start);
  assert.match(await say('Delete my dentist from my ' + name + ' calendar'), /off your calendar/);
  assert.equal(p.event(), null);
  assert.match(await say('undo that'), /copy of the event/);
  assert.deepEqual(p.event().start, start);
  assert.equal(questions.length, 6);
  assert.ok(questions.every((q) => q.includes(kind + '@example.org')), questions.join('\n'));
  assert.deepEqual(p.writes.map((x) => x.method), ['POST', 'PATCH', 'PATCH', 'DELETE', 'POST']);
  assert.ok(p.calls.every(({ pathname }) => pathname.startsWith(kind === 'google' ? '/calendar/' : '/v1.0/me/')));
  assert.equal(b.requests.length, 0);
});

test('the full spoken route leaves named providers to Connections, including a short Undo', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true, real: true, pages: new Map() });
  const { calendars, vault } = b.parts.connections;
  vault.safe = safe; // the cached part may have loaded before the all-parts Electron stub
  const p = provider('microsoft');
  const pass = new Pass({ fetch: p.fetch, about: PROVIDERS.microsoft, pass: {
    access: 'test', until: Date.now() + 3600e3, scope: requested('microsoft', '', ['calendarRead', 'calendarWrite']),
  } });
  const account = { id: 'test', kind: 'microsoft', name: 'Outlook', address: 'owner@example.org' };
  vault.all.push(account);
  const cal = new OutlookCalendar(pass);
  calendars.accounts = () => [{ ...account, cal }];
  b.talk.on('approval', (a) => { if (a) setImmediate(() => b.agent.answer(true)); });
  b.say('Add lunch to my Outlook calendar tomorrow at noon');
  await b.answered();
  assert.equal(p.event()?.subject, 'Lunch', b.captions.join(' '));
  assert.equal(b.parts.calendar.list().length, 0);
  b.say('undo');
  await b.answered();
  assert.equal(p.event(), null, b.captions.join(' '));
  assert.equal(b.requests.length, 0);
});

test('Outlook lists headers, opens mail with attachments, replies, drafts and archives on the right account', async (t) => {
  const calls = [], rights = [], prompts = [], questions = [];
  const address = 'news@example.org', other = 'other@example.org', to = (address) => ({ emailAddress: { address } });
  const pass = new Pass({ about: PROVIDERS.microsoft, pass: { access: 'test', until: Date.now() + 3600e3, scope: '' },
    upgrade: async (right) => {
      prompts.push(right);
      pass.pass.scope = requested('microsoft', pass.pass.scope, [right]);
    },
    fetch: async (url, options) => {
      const u = new URL(url);
      calls.push({ url: u, options });
      if (u.pathname.endsWith('/sendMail')) return new Response(null, { status: 202 });
      if (options.method === 'POST') return json({ id: 'saved' }, 201);
      if (u.pathname.endsWith('/attachments')) return json({ value: [{ name: 'agenda.txt' }, { name: 'inline', isInline: true }] });
      if (!u.pathname.endsWith('/messages')) return json({ body: { contentType: 'html', content: '<p>Ready?</p>' }, hasAttachments: true });
      if (!u.searchParams.has('page')) return json({ value: [], '@odata.nextLink': 'https://graph.microsoft.com/v1.0/me/messages?page=2' });
      return json({ value: [{ id: 'a/b+', from: to('writer@example.org'), replyTo: [to('reply@example.org')], subject: 'Budget',
        internetMessageId: '<original@example.org>', receivedDateTime: '2026-11-02T12:00:00Z', isRead: false }] });
    } });
  const check = pass.ensure.bind(pass);
  pass.ensure = async (right, reason) => { rights.push(right); return check(right, reason); };
  const box = new Outlook(pass);
  const accounts = [{ id: '1', kind: 'microsoft', address: other, box: new Outlook({ has: () => false }) }, { id: '2', kind: 'microsoft', address, box }];
  const mail = new Mail({ accounts: () => accounts });
  const old = mailPack.link;
  mailPack.link = { mail, has: () => true, count: () => 2 };
  t.after(() => { mailPack.link = old; });
  const op = mailPack.ops.mail, batch = { notes: [], deny() {} }, signal = new AbortController().signal;
  const run = (text, yes = true) => op.run({ consent: async (q) => (questions.push(q), { yes }) }, op.parse(text, (s) => s), { signal, batch });
  await assert.rejects(run('send someone@example.org | Subject | Test'), /Which mail account/);
  await assert.rejects(run('list'), /Which mail account/);
  await run('list unread in:' + address);
  assert.deepEqual(prompts, ['mailList']);
  assert.ok(!calls[0].url.searchParams.get('$select').includes('body'));
  assert.match(batch.notes.at(-1), /Budget/);
  await run('read 1');
  assert.match(batch.notes.at(-1), /agenda.txt/);
  assert.match(batch.notes.at(-1), /Ready/);
  assert.doesNotMatch(batch.notes.at(-1), /inline/);
  assert.match(calls[2].url.pathname, /a%2Fb%2B$/);
  await run('reply 1 | Yes', false);
  assert.deepEqual(prompts, ['mailList', 'mailRead']);
  assert.equal(calls.length, 4);
  await run('reply 1 | Yes');
  assert.match(questions.at(-1), /reply@example.org.*news@example.org/);
  assert.equal(calls.at(-1).url.pathname, '/v1.0/me/sendMail');
  assert.match(Buffer.from(calls.at(-1).options.body, 'base64').toString(), /In-Reply-To: <original@example.org>/);
  await run('draft someone@example.org as ' + address + ' | Note | Hi');
  assert.equal(calls.at(-1).url.pathname, '/v1.0/me/messages');
  await run('archive 1');
  assert.equal(calls.at(-1).url.pathname, '/v1.0/me/messages/a%2Fb%2B/move');
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { destinationId: 'archive' });
  assert.deepEqual(prompts, ['mailList', 'mailRead', 'mailSend', 'mailDraft']);
  assert.deepEqual(rights, ['mailList', 'mailList', 'mailRead', 'mailRead', 'mailSend', 'mailDraft', 'mailModify']);
  assert.throws(() => mail.get(1), /no mail/);
});

test('mail refusal and an account disconnected during approval cannot send or fall through', async () => {
  const calls = [];
  const pass = new Pass({ about: PROVIDERS.microsoft, pass: { access: 'test', until: Date.now() + 3600e3, scope: '' },
    upgrade: async (right) => calls.push(right), fetch: async () => assert.fail('must not reach the network') });
  const accounts = [{ id: 'first', address: 'one@example.org', box: new Outlook(pass) }];
  const mail = new Mail({ accounts: () => accounts });
  await assert.rejects(mail.list({}, { interactive: false }), /permission/);
  const draft = await mail.write({ to: 'person@example.com', text: 'Test' });
  assert.deepEqual(calls, []);
  await assert.rejects(mail.send(draft), /did not grant/);
  assert.deepEqual(calls, ['mailSend']);
  accounts[0] = { ...accounts[0], id: 'replacement' };
  await assert.rejects(mail.send(draft), /disconnected/);
  assert.deepEqual(calls, ['mailSend']);
});

test('model commands, changed events, Undo refusal and disconnection', async (t) => {
  const { api, b, p } = await setup(t, 'microsoft');
  const op = calendarPack.ops.calendar, signal = new AbortController().signal, batch = { notes: [], denied: 0, deny() { this.denied++; } };
  const run = (text, yes = true) => op.run({ consent: async () => ({ yes }) }, op.parse(text, (s) => s), { signal, batch });
  await assert.rejects(run('add 2030-04-01 | Trip'), /Which calendar/);
  await run('add in:outlook 2030-04-01 | Trip', false);
  assert.equal(batch.denied, 1);
  assert.equal(p.writes.length, 0);
  api.vault.safe = { ...safe, isEncryptionAvailable: () => false };
  await assert.rejects(run('add in:outlook 2030-04-01 | Trip'), /cannot encrypt/);
  assert.equal(p.writes.length, 0);
  api.vault.safe = safe;
  await run('add in:outlook 2030-04-01 | Trip');
  const job = b.undo.journal.jobs[0];
  assert.equal(job.steps[0].op, 'calendar');
  const no = api.calendars.undoStep(job.steps[0], async () => ({ yes: false }));
  await assert.rejects(no.act(), /left the calendar alone/);
  assert.equal(p.writes.length, 1);
  await run('list in:outlook 2030-04-01');
  const [item] = api.calendars.all.values();
  p.event()['@odata.etag'] = '"outside"';
  await assert.rejects(run('move ' + item.n + ' | 2030-04-02'), /changed/);
  await assert.rejects(api.calendars.undoStep(job.steps[0], async () => ({ yes: true })).act(), /changed/);
  p.event()['@odata.etag'] = '"1"';
  await run('delete ' + item.n, false);
  assert.equal(p.writes.length, 1);
  assert.match(await b.page.turn({ id: job.id }), /new event is gone/);
  assert.equal(p.event(), null);
  assert.throws(() => api.calendars.get(item.n), /no event/);
  const selected = api.calendars.target({}, 'outlook');
  api.vault.remove(selected.id);
  assert.throws(() => api.calendars.current(selected), /disconnected/);
  assert.match(api.calendars.undoStep(job.steps[0], () => {}).why, /disconnected/);
});

test('no background upgrade, no writes after refused access, no fallback on offline', async () => {
  for (const kind of ['google', 'microsoft']) {
    const prompts = [], fetched = [];
    const pass = new Pass({ about: PROVIDERS[kind], pass: { access: 'test', until: Date.now() + 3600e3, scope: '' },
      upgrade: async (right) => prompts.push(right), fetch: async (url) => { fetched.push(url); throw new TypeError('offline'); } });
    const cal = kind === 'google' ? new GoogleCalendar(pass) : new OutlookCalendar(pass);
    const calendars = new Calendars({ accounts: () => [{ id: 'one', name: kind, cal }] });
    await assert.rejects(calendars.list(0, 1), /permission/);
    assert.deepEqual(prompts, []);
    const event = { ...readWhen('2030-01-01'), title: 'Trip' };
    await assert.rejects(calendars.add(event), /did not grant/);
    assert.deepEqual(prompts, ['calendarWrite']);
    assert.deepEqual(fetched, []);
    pass.pass.scope = requested(kind, '', ['calendarWrite']);
    await assert.rejects(calendars.add(event), (e) => e.code === 'offline');
    assert.equal(fetched.length, 1);
  }
});

test('a secondary Google calendar stays selected for an all-day move and a restored deletion', async (t) => {
  const { api, b, p } = await setup(t, 'google');
  const account = api.calendars.target({}, 'google');
  const key = 'group@example.org';
  const holiday = { ...readWhen('2030-03-09 to 2030-03-11'), title: 'Break', guests: ['guest@example.org'] };
  const raw = await account.cal.add(holiday, key);
  const item = api.calendars.number(account, account.cal.saved(raw, key));
  const moved = await api.calendars.change(item, readWhen('2030-03-13 to 2030-03-15'));
  assert.equal(p.writes.at(-1).body.end.date, '2030-03-16');
  assert.equal(moved.ref.calendar, key);
  await api.calendars.remove(moved);
  const job = b.undo.journal.jobs[0];
  assert.match(await b.page.turn({ id: job.id }), /copy of the event/);
  assert.equal(p.writes.at(-1).body.attendees, undefined);
  assert.equal(p.writes.at(-1).body.start.date, '2030-03-13');
  assert.ok(p.calls.every((c) => c.pathname.includes('/calendars/group%40example.org/')));
});
