'use strict';
// Full desktop account lifecycle with fake providers and real loopback redirects.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { fake, ids } = require('./connect/oauth');
const connections = require('../src/main/parts/connections');
const { requested, granted } = require('../src/main/connect/rights');

function world(t, session) {
  const f = fake(), dir = fs.mkdtempSync(path.join(home, 'oauth-'));
  f.file = path.join(dir, 'connections.json');
  f.talk = session?.talk || Object.assign(new EventEmitter(), { use() {} });
  if (session) f.agent = session.agent;
  f.told = [];
  const start = () => {
    f.api = connections({
      ...f, app: { getPath: () => dir }, onQuit: (fn) => { f.quit = fn; },
      home: { tell: (_, d) => f.told.push(d), page: (_, api) => (f.page = api) },
    }, { wait: 3000 });
  };
  start();
  t.after(() => { f.quit(); require('../src/main/packs/connections').link = null; });
  f.restart = () => { f.quit(); start(); };
  f.register = (who, extra) => f.page.setClient({ who, id: ids[who], ...extra });
  f.join = async (who = 'google') => {
    if (!f.page.state().signIn[who].ready) f.register(who);
    await f.page.connectAccount({ who });
    return f.api.accounts(who).at(-1);
  };
  return f;
}

test('only the minimum per provider and per task, including implied rights', () => {
  assert.equal(requested('google'), 'openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly');
  assert.equal(requested('drive'), 'openid email https://www.googleapis.com/auth/drive.file');
  assert.equal(requested('microsoft'), 'offline_access User.Read Calendars.Read');
  const grant = (who, right) => requested(who, requested(who), [right]);
  assert.match(grant('google', 'mailSend'), /gmail\.send$/);
  assert.doesNotMatch(grant('google', 'calendarWrite'), /events\.readonly|gmail|drive/);
  assert.match(grant('google', 'mailDraft'), /gmail\.compose$/);
  assert.match(grant('microsoft', 'mailList'), /Mail.ReadBasic$/);
  assert.throws(() => grant('google', 'driveFile'), /not available/);
  assert.throws(() => grant('drive', 'mailRead'), /not available/);
  assert.throws(() => grant('drive', 'driveWrite'), /not available/);
  assert.deepEqual(granted('google', 'https://www.googleapis.com/auth/calendar.events.readonly'), []);
  const write = granted('microsoft', 'https://graph.microsoft.com/Mail.ReadWrite calendars.readwrite');
  assert.ok(['mailRead', 'mailList', 'mailModify', 'mailDraft', 'calendarRead', 'calendarWrite'].every((r) => write.includes(r)));
  assert.ok(!write.includes('mailSend'));
});

test('local desktop setup is encrypted, removable and isolated from secrets on the page', async (t) => {
  const f = world(t), { page } = f;
  assert.throws(() => f.register('drive', { pickKey: 'sample-key' }), /both/);
  f.register('drive', { pickKey: 'sample-key', projectNumber: '1234', secret: 'private-registration' });
  assert.throws(() => f.register('google', { id: ids.drive }), /different desktop/);
  assert.deepEqual(f.api.picker(), { pickKey: 'sample-key', projectNumber: '1234' });
  const a = await f.join('drive');
  assert.equal(f.trades[0].client_secret, 'private-registration');
  assert.equal(f.pages[0].code_challenge_method, 'S256');
  assert.match(f.pages[0].redirect_uri, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.ok(!f.pages[0].client_secret && !f.pages[0].code_verifier);
  assert.equal(f.api.mail.accounts().length + f.api.calendars.accounts().length, 0);
  assert.throws(() => page.setClient({ who: 'drive' }), /Disconnect/);
  assert.deepEqual(page.state().accounts[0].rights, ['driveFile']);
  for (const text of [fs.readFileSync(f.file, 'utf8'), JSON.stringify([page.state(), f.told, a])]) {
    assert.doesNotMatch(text, /private-registration|sample-key|test-access|test-refresh|apps\.googleusercontent/);
  }
  f.restart();
  await f.page.test({ id: a.id });
  assert.deepEqual(f.api.accounts('drive')[0].rights, ['driveFile']);
  await f.page.disconnect({ id: a.id, localOnly: true });
  assert.equal(f.revoked.length + f.permissions.length, 0);
  f.page.setClient({ who: 'drive' });
  assert.equal(f.api.picker(), null);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.file)), { accounts: [], clients: {} });
  assert.equal(fs.existsSync(f.file + '.bak'), false);
});

test('Google upgrades only the selected stable identity, even if the address is reused', async (t) => {
  const f = world(t), a = await f.join();
  Object.assign(f.options, { address: 'second@example.org', subject: 'second' });
  const b = await f.join();
  assert.equal(f.api.accounts('google').length, 2);
  f.options.address = a.address;
  await assert.rejects(a.pass.ensure('mailSend'), /different Google account/);
  assert.equal(a.pass.has('mailSend'), false);
  f.options.subject = 'first';
  await Promise.all([a.pass.ensure('mailSend'), a.pass.ensure('mailSend')]);
  assert.equal(f.asks.length, 2); // wrong identity, then one question for the parallel calls
  assert.match(f.asks.at(-1), /send this message.*first@example.org/);
  assert.equal(f.pages.at(-1).login_hint, 'first');
  assert.equal(f.pages.at(-1).include_granted_scopes, undefined);
  assert.ok(a.pass.has('mailSend') && a.pass.has('calendarRead') && !a.pass.has('mailRead'));
  assert.ok(!b.pass.has('mailSend'));
  await a.pass.ensure('calendarWrite');
  assert.match(f.pages.at(-1).scope, /gmail\.send/);
  assert.ok(a.pass.has('calendarRead') && a.pass.has('calendarWrite'));
  assert.doesNotMatch(f.pages.at(-1).scope, /events\.readonly/);
  await Promise.all([a.pass.request('https://www.googleapis.com/a'), b.pass.request('https://www.googleapis.com/b')]);
  assert.deepEqual(f.calls.map((c) => c.who.subject).sort(), ['first', 'second']);
  assert.equal(f.page.state().accounts[0].rights.includes('mailSend'), true);
  assert.equal(f.page.state().accounts[1].rights.includes('mailSend'), false);
});

test('refusal, scheduled work and partial consent cannot authorize a task or expose mail', async (t) => {
  const f = world(t);
  f.options.deny = true;
  await assert.rejects(f.join(), { code: 'refused' });
  assert.equal(f.api.accounts().length, 0);
  f.options.deny = false;
  const { id, pass } = await f.join();
  const run = () => pass.request('https://gmail.googleapis.com/test', { right: 'mailRead' });
  await assert.rejects(pass.request('https://www.googleapis.com.example.org/test', { right: 'mailRead' }), { code: 'refused' });
  f.talk.by = 'scheduled';
  await assert.rejects(run(), /directly/);
  f.talk.by = null;
  f.options.decline = true;
  await assert.rejects(run(), { code: 'refused' });
  assert.equal(f.pages.length, 2);
  f.options.decline = false;
  f.options.deny = true;
  await assert.rejects(run(), { code: 'refused' });
  assert.ok(pass.has('calendarRead'));
  f.options.deny = false;
  f.options.scope = 'openid email';
  await assert.rejects(run(), /did not grant/);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(f.page.state().accounts[0].rights, []);
  await f.page.test({ id });
  assert.equal(f.asks.length, 3);
  assert.equal(f.calls.length, 0);
});

test('Microsoft uses a public client and localhost, then adds headers, messages and drafts separately from sending', async (t) => {
  const f = world(t);
  f.register('microsoft', { secret: 'ignored' });
  f.options.noScope = true; // Microsoft may omit scope on initial exchange
  const { pass, id } = await f.join('microsoft');
  assert.match(f.pages[0].redirect_uri, /^http:\/\/localhost:\d+$/);
  assert.equal(f.trades[0].client_secret, undefined);
  assert.deepEqual(f.page.state().accounts[0].rights, ['calendarRead']);
  await f.api.mail.list({}, { interactive: true });
  assert.ok(pass.has('mailList') && !pass.has('mailRead'));
  await pass.ensure('mailRead');
  assert.ok(pass.has('mailList') && pass.has('mailRead'));
  await pass.ensure('mailDraft');
  assert.ok(pass.has('mailModify') && !pass.has('mailSend'));
  assert.doesNotMatch(f.pages.at(-1).scope, /Mail.ReadBasic|Mail.Read\b|Mail.Send/);
  const result = await f.page.disconnect({ id, work: true });
  assert.equal(result.revoked, false);
  assert.match(result.left, /remove the app/);
  assert.deepEqual(f.permissions, ['https://myapplications.microsoft.com/']);
  assert.equal(f.api.accounts('microsoft').length, 0);
  await assert.rejects(pass.get(), { code: 'gone' });
});

test('expired access rotates once and survives restart, a withdrawn refresh is never retried', async (t) => {
  const f = world(t), { pass, id } = await f.join();
  pass.pass.until = 0;
  await Promise.all([pass.ensure('calendarRead'), pass.ensure('calendarRead')]);
  assert.deepEqual(f.trades.map((q) => q.grant_type), ['authorization_code', 'refresh_token']);
  assert.equal(f.api.vault.secret(id).pass.refresh, 'test-refresh-2');
  f.restart();
  const restored = f.api.accounts('google')[0].pass;
  assert.ok(restored.has('calendarRead'));
  f.options.expired = true;
  restored.pass.until = 0;
  await assert.rejects(restored.ensure('calendarRead'), /has ended/);
  assert.equal(f.trades.at(-1).refresh_token, 'test-refresh-2');
  assert.equal(restored.has('calendarRead'), false);
  f.restart();
  const ended = f.api.accounts('google')[0].pass;
  await assert.rejects(ended.get(), /Sign in again/);
  assert.match(f.page.state().accounts[0].trouble, /Sign in again/);
  assert.equal(f.trades.length, 3);
  f.options.expired = false;
  await f.page.connectAccount({ id, who: 'google' });
  assert.equal(f.page.state().accounts[0].trouble, '');
  assert.ok(f.api.accounts('google')[0].pass.has('calendarRead'));
  await assert.rejects(ended.get(), { code: 'gone' });
});

test('a reduced refresh grant blocks the pending write before it leaves the PC', async (t) => {
  const f = world(t), { pass } = await f.join('microsoft');
  await pass.ensure('mailSend');
  pass.pass.until = 0;
  f.options.scope = 'User.Read Calendars.Read';
  await assert.rejects(pass.request('https://graph.microsoft.com/v1.0/me/sendMail', { right: 'mailSend', method: 'POST' }), /no longer allows/);
  assert.ok(pass.has('calendarRead') && !pass.has('mailSend'));
  assert.deepEqual(f.page.state().accounts[0].rights, ['calendarRead']);
  assert.equal(f.calls.length, 0);
  assert.equal(f.asks.length, 1);
});

test('an expired single-session token stops rather than reopening a browser for a task', async (t) => {
  const f = world(t), { pass } = await f.join();
  pass.pass.refresh = '';
  pass.pass.until = 0;
  await assert.rejects(pass.ensure('calendarRead'), { code: 'auth' });
  assert.deepEqual(f.page.state().accounts[0].rights, []);
  assert.equal(f.asks.length, 0);
  assert.equal(f.pages.length, 1);
});

for (const error of ['withdrawn', 'unauthorized']) test('revoked access stops use of the account after ' + error, async (t) => {
  const f = world(t), { pass } = await f.join();
  f.options[error] = true;
  await assert.rejects(pass.request('https://www.googleapis.com/test', { right: 'calendarRead' }), { code: 'auth' });
  await assert.rejects(pass.get(), { code: 'auth' });
  assert.equal(f.calls.length, error === 'unauthorized' ? 2 : 1);
  assert.deepEqual(f.page.state().accounts[0].rights, []);
  assert.equal(f.asks.length, 0);
});

test('Google revokes the project for that person only and closes existing handles', async (t) => {
  const f = world(t), a = await f.join(), files = await f.join('drive');
  assert.notEqual(files.pass, a.pass);
  assert.deepEqual(f.api.accounts().map((x) => x.id), [a.id]);
  await assert.rejects(files.pass.ensure('mailRead'), /not available/);
  await assert.rejects(a.pass.ensure('driveFile'), /not available/);
  assert.equal(f.asks.length, 0);
  await files.pass.ensure('driveMetadata');
  assert.match(f.pages.at(-1).scope, /drive\.file .*drive\.metadata\.readonly/);
  assert.doesNotMatch(f.pages.at(-1).scope, /calendar|gmail/);
  Object.assign(f.options, { subject: 'second', address: 'second@example.org' });
  const second = await f.join('drive');
  const result = await f.page.disconnect({ id: a.id });
  assert.equal(result.revoked, true);
  assert.deepEqual(f.revoked, ['test-refresh-1']);
  assert.equal(files.pass.has('driveFile'), false);
  assert.equal(second.pass.has('driveFile'), true);
  await assert.rejects(a.pass.get(), { code: 'gone' });
  await assert.rejects(files.pass.get(), { code: 'auth' });
  assert.equal(f.api.accounts('google').length, 0);
});

test('offline sign-in and refresh are recoverable, disconnect still removes the local token', async (t) => {
  const f = world(t);
  f.options.offline = true;
  await assert.rejects(f.join(), { code: 'offline' });
  assert.deepEqual(f.page.state().accounts, []);
  f.options.offline = false;
  const { id, pass } = await f.join();
  f.options.offline = true;
  pass.pass.until = 0;
  await assert.rejects(f.page.test({ id }), { code: 'offline' });
  assert.match(f.page.state().accounts[0].trouble, /internet connection/);
  assert.ok(pass.has('calendarRead'));
  f.options.offline = false;
  await f.page.test({ id });
  assert.equal(f.page.state().accounts[0].trouble, '');
  f.options.offline = true;
  const result = await f.page.disconnect({ id });
  assert.equal(result.revoked, false);
  assert.equal(result.providerPage, 'permissions:google');
  assert.deepEqual(f.permissions, ['https://myaccount.google.com/connections']);
  f.restart();
  assert.deepEqual(f.api.accounts(), []);
});

test('disconnect during browser consent and cancel during token exchange cannot resurrect a sign-in', async (t) => {
  const f = world(t), a = await f.join();
  f.options.hold = true;
  const pending = assert.rejects(a.pass.ensure('mailRead'), { code: 'stopped' });
  for (let n = 0; n < 100 && f.pages.length < 2; n++) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(f.page.state().accounts[0].waiting, true);
  await f.page.disconnect({ id: a.id, localOnly: true });
  await pending;
  f.options.hold = false;
  f.options.onTrade = () => f.page.cancel();
  await assert.rejects(f.join(), { code: 'stopped' });
  assert.deepEqual(f.page.state().accounts, []);
});

test('the task ending while a token is in flight cannot silently add rights to a saved account', async (t) => {
  const f = world(t), { pass } = await f.join();
  f.options.onTrade = () => { f.talk.request = 2; };
  await assert.rejects(pass.ensure('mailRead'), { code: 'stopped' });
  assert.equal(pass.has('mailRead'), false);
  assert.equal(f.page.state().accounts[0].waiting, false);
  assert.deepEqual(f.page.state().accounts[0].rights, ['calendarRead']);
});

test('unverified identity, missing Google scope and unavailable Windows encryption all fail closed', async (t) => {
  const f = world(t);
  f.options.unverified = true;
  await assert.rejects(f.join(), /verify the account/);
  f.options.unverified = false;
  f.options.noScope = true;
  await assert.rejects(f.join(), /did not confirm/);
  f.api.vault.safe = { isEncryptionAvailable: () => false };
  await assert.rejects(f.page.connectAccount({ who: 'google' }), /cannot encrypt/);
  assert.throws(() => f.register('microsoft'), /cannot encrypt/);
  assert.equal(f.pages.length, 2);
  assert.deepEqual(f.api.accounts(), []);
});

test('background checks stay quiet and a direct voice request asks before opening the browser', async (t) => {
  const session = require('./rig').rig(t, { approval: 'never' });
  const f = world(t, session), a = await f.join('microsoft');
  await assert.rejects(f.api.mail.list(), /permission/);
  assert.equal(f.pages.length, 1);
  await session.talk.start();
  session.talk.on('approval', (q) => {
    if (q) setImmediate(() => session.agent.answer(true));
  });
  session.say('Any new mail?');
  for (let i = 0; i < 1000 && !session.captions.length; i++) await new Promise((r) => setTimeout(r, 10)); // the browser goes there and back in the meantime
  await session.answered();
  assert.equal(session.questions.length, 1);
  assert.match(session.questions[0].question, /senders and subjects.*first@example.org/);
  assert.equal(f.pages.length, 2);
  assert.ok(a.pass.has('mailList') && !a.pass.has('mailRead'));
  assert.equal(f.calls.length, 1);
  assert.equal(session.requests.length, 0);
});
