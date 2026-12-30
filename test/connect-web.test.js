'use strict';
// Signing in, Google and Microsoft, and apps by MCP, against pretend servers on this computer.
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { signIn, Pass, PROVIDERS } = require('../src/main/connect/oauth');
const { Gmail, GoogleCalendar } = require('../src/main/connect/google');
const { Outlook, OutlookCalendar } = require('../src/main/connect/graph');
const { Mcp, HttpLink, StdioLink, readCommand, forWindows } = require('../src/main/connect/mcp');
const { discover } = require('../src/main/connect/mcp-auth');
const { Tools, print } = require('../src/main/connect/tools');
const { request, safeUrl } = require('../src/main/connect/net');
const { Mail } = require('../src/main/connect/mail');
const { listen } = require('./connect/servers');
const { TOOLS, answer } = require('./connect/mcp-server');

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const at = (s) => new Date(s).getTime();

/** A sign-in page that says yes by itself, and the address where passes are given out. */
async function guard(t, { more = {}, says = {} } = {}) {
  const seen = { asked: [], traded: [], registered: [], revoked: [] };
  let challenge = '';
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const d of req) body += d;
    const send = (o, status = 200) => (res.writeHead(status, { 'content-type': 'application/json' }), res.end(JSON.stringify(o)));
    if (url.pathname === '/.well-known/oauth-authorization-server') return send({ issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, registration_endpoint: `${base}/register`, revocation_endpoint: `${base}/revoke`, code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], ...more });
    if (url.pathname === '/register') return seen.registered.push(JSON.parse(body)), send({ client_id: 'bob-1', token_endpoint_auth_method: 'none' }, 201);
    if (url.pathname === '/authorize') {
      const q = Object.fromEntries(url.searchParams);
      seen.asked.push(q);
      challenge = q.code_challenge;
      const back = new URL(q.redirect_uri);
      for (const [k, v] of Object.entries({ code: 'c0de', state: q.state, ...says })) back.searchParams.set(k, v);
      return res.writeHead(302, { location: back.href }), res.end();
    }
    if (url.pathname === '/token') {
      const f = Object.fromEntries(new URLSearchParams(body));
      seen.traded.push(f);
      if (f.grant_type === 'authorization_code' && createHash('sha256').update(f.code_verifier).digest('base64url') !== challenge) return send({ error: 'invalid_grant' }, 400);
      if (f.refresh_token === 'gone') return send({ error: 'invalid_grant' }, 400);
      return send({ access_token: `pass-${seen.traded.length}`, ...(f.grant_type === 'authorization_code' ? { refresh_token: 'again' } : {}), expires_in: 3600 });
    }
    if (url.pathname === '/revoke') return seen.revoked.push(Object.fromEntries(new URLSearchParams(body))), send({});
    send({}, 404);
  });
  const base = `http://localhost:${await listen(server)}`;
  t.after(() => (server.closeAllConnections(), server.close()));
  return { base, seen, about: { who: 'Google', host: '127.0.0.1', local: true, authorize: `${base}/authorize`, token: `${base}/token`, revoke: `${base}/revoke`, scope: 'mail', extra: { prompt: 'consent' }, client: { id: 'me', secret: 's3' } } };
}
const browser = (url) => void fetch(url).catch(() => {});

test('signing in: the page opens, the answer comes back here, and the pass is renewed once for everybody who needs it', async (t) => {
  const { about, seen } = await guard(t), kept = [];
  const { pass } = await signIn({ fetch, open: browser, about });
  const [asked] = seen.asked;
  assert.match(asked.redirect_uri, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.deepEqual([asked.client_id, asked.scope, asked.code_challenge_method, asked.prompt], ['me', 'mail', 'S256', 'consent']);
  assert.ok(!('client_secret' in asked));
  await assert.rejects(fetch(asked.redirect_uri)); // the door is closed again
  const p = new Pass({ fetch, about, pass, keep: (x) => kept.push(x) });
  assert.equal(await p.get(), 'pass-1');
  p.pass = { ...pass, until: Date.now() + 1000 };
  assert.deepEqual(await Promise.all([p.get(), p.get(), p.get()]), ['pass-2', 'pass-2', 'pass-2']);
  assert.deepEqual([seen.traded.length, kept.length, kept[0].refresh], [2, 1, 'again']); // the old one stays when no new one comes
  assert.equal(await p.revoke(), true);
  assert.equal(seen.revoked[0].token, 'again');
  p.pass = { access: 'x', refresh: 'gone', until: 0 };
  await assert.rejects(p.get(), /Your sign-in with Google has ended\. Sign in again/);
});

test('an answer that nobody asked for is not taken, a no is a no, and waiting can be ended', async (t) => {
  const { about } = await guard(t);
  let door;
  const waiting = signIn({ fetch, open: (u) => (door = new URL(u).searchParams.get('redirect_uri')), about, wait: 300 });
  await new Promise((r) => setTimeout(r, 60));
  assert.equal((await fetch(`${door}/?code=evil&state=guess`)).status, 404);
  await assert.rejects(waiting, /Nobody signed in/);
  const no = await guard(t, { says: { code: '', error: 'access_denied' } });
  await assert.rejects(signIn({ fetch, open: browser, about: no.about }), /You said no on the page/);
  const quit = new AbortController();
  const given = signIn({ fetch, open: () => quit.abort(), about, signal: quit.signal });
  await assert.rejects(given, /Okay, I stopped/);
  await assert.rejects(signIn({ fetch, open: browser, about: { ...about, authorize: 'http://example.com/x' } }), /https/);
});

test('an answer has to say who it is from where that page always does, and a wrong name is never taken', async (t) => {
  const from = async (issuer, iss, namesItself) => {
    const { about } = await guard(t, { says: iss ? { iss } : {} });
    return signIn({ fetch, open: browser, about: { ...about, issuer, namesItself } });
  };
  const own = 'https://id.example';
  assert.equal((await from(own, own, true)).pass.access, 'pass-1');
  assert.equal((await from(own, '', false)).pass.access, 'pass-1'); // many do not say it, and need not
  await assert.rejects(from(own, '', true), /does not say who it is from/);
  await assert.rejects(from(own, 'https://evil.example', false), /somebody else/);
});

test('signing in at “localhost” takes both of its addresses, or another port when somebody sits on one of them', async (t) => {
  const { listen: door } = require('../src/main/connect/oauth'), real = http.Server.prototype.listen, tried = [];
  let fail = [];
  t.mock.method(http.Server.prototype, 'listen', function (port, address, ...rest) {
    if (address !== '::1') return real.call(this, port, address, ...rest);
    tried.push(port);
    const code = fail.shift();
    if (code) return setImmediate(() => this.emit('error', Object.assign(new Error(code), { code }))), this;
    return real.call(this, 0, '127.0.0.1', ...rest); // stands for the second address, also where there is none
  });
  const open = async () => { const d = await door({ host: 'localhost', state: 's' }); d.stop(); return Number(new URL(d.redirect).port); };
  fail = ['EADDRINUSE', 'EACCES'];
  assert.equal(await open(), tried[2]);
  assert.equal(new Set(tried).size, 3);
  fail = ['EADDRNOTAVAIL']; // a PC without the second kind of address
  assert.equal(await open(), tried[3]);
  assert.equal(tried.length, 4);
  fail = Array(20).fill('EADDRINUSE');
  await assert.rejects(open(), /local return address/);
});

test('a renewed sign-in is never lost: not when it cannot be saved, nor when somebody in between answers', async (t) => {
  const kept = [];
  let full = true, answer = { access_token: 'new', refresh_token: 'second', expires_in: 3600 }, status = 200;
  const about = { who: 'Google', token: 'https://id.example/token', client: { id: 'me' } }, sent = [];
  t.mock.method(console, 'error', () => {});
  const p = new Pass({ about, upgrade: async () => {}, pass: { access: 'old', refresh: 'first', until: 0 }, fetch: async (_, o) => (sent.push(new URLSearchParams(o.body).get('refresh_token')), typeof answer === 'string' ? new Response(answer, { status }) : json(answer, status)), keep: (x) => { if (full) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); kept.push(x.refresh); } });
  assert.equal(await p.get(), 'new');
  p.pass.until = 0;
  answer = { access_token: 'newer', expires_in: 3600 };
  full = false;
  assert.equal(await p.get(), 'newer');
  assert.deepEqual([sent, kept], [['first', 'second'], ['second', 'second']]);
  // A page of the hotel or the office instead of the provider's answer.
  p.pass.until = 0;
  [answer, status] = ['<html>Please accept our terms</html>', 403];
  await assert.rejects(p.get(), { code: 'auth' });
  [answer, status] = [{ access_token: 'back', expires_in: 3600 }, 200];
  assert.equal(await p.get(), 'back');
  p.pass.until = 0;
  [answer, status] = [{ error: 'invalid_grant' }, 400];
  await assert.rejects(p.get(), /has ended/);
  await assert.rejects(p.get(), /has ended/);
  assert.equal(sent.length, 5, 'what was withdrawn is not tried again');
});

test('requests that are turned down together get one new pass, not one each', async () => {
  let made = 0, slow;
  const waits = new Promise((r) => (slow = r));
  const p = new Pass({ about: { who: 'Google', token: 'https://id.example/token', client: { id: 'me' } }, pass: { access: 'pass-0', refresh: 'r', until: Date.now() + 1e7 }, keep() {}, fetch: async (url, o) => {
    if (url.endsWith('/token')) return json({ access_token: `pass-${++made}`, refresh_token: `r${made}`, expires_in: 3600 });
    const mine = o.headers.Authorization;
    if (url.endsWith('/late') && mine === 'Bearer pass-0') await waits;
    return json({}, mine === `Bearer pass-${Math.max(1, made)}` ? 200 : 401);
  } });
  const late = p.request('https://api.example/late');
  assert.deepEqual((await Promise.all([p.request('https://api.example/a'), p.request('https://api.example/b')])).map((r) => r.status), [200, 200]);
  slow();
  assert.equal((await late).status, 200);
  assert.equal(made, 1);
});

// --- Google ---
const PASS = (fetch, who = 'google') => new Pass({ fetch, about: { ...PROVIDERS[who], client: { id: 'x' } }, pass: { access: 'tok', refresh: '', until: Date.now() + 1e7 }, keep() {} });
const b64 = (s) => Buffer.from(s).toString('base64url');

test('Gmail: lists, reads, answers in the same conversation and archives', async () => {
  const calls = [];
  const head = (o) => Object.entries(o).map(([name, value]) => ({ name, value }));
  const box = new Gmail(PASS(async (url, o = {}) => {
    const u = new URL(url), body = o.body && JSON.parse(o.body);
    calls.push([o.method || 'GET', `${u.pathname.replace('/gmail/v1/users/me', '')}`, u.searchParams.get('q'), body]);
    assert.equal(new Headers(o.headers).get('authorization'), 'Bearer tok');
    if (u.pathname.endsWith('/messages')) return json({ messages: [{ id: 'm1' }] });
    if (u.searchParams.get('format') === 'metadata') return json({ id: 'm1', threadId: 't1', internalDate: '1766400000000', labelIds: ['UNREAD', 'INBOX'], payload: { headers: head({ From: 'Dana Smith <dana@example.com>', To: 'me@example.org', Subject: '=?utf-8?B?S8O2bG4=?=', 'Message-ID': '<a@b>' }) } });
    if (u.searchParams.get('format') === 'full') return json({ payload: { mimeType: 'multipart/mixed', headers: head({ References: '<0@b>' }), parts: [{ mimeType: 'text/plain', filename: '', headers: head({ 'Content-Type': 'text/plain; charset="iso-8859-1"' }), body: { data: Buffer.from('Gr\xfc\xdfe', 'latin1').toString('base64url') } }, { mimeType: 'application/pdf', filename: 'plan.pdf', body: { attachmentId: 'z' } }] } });
    return json({});
  }));
  const mail = new Mail({ accounts: () => [{ id: 'g', name: 'Google', address: 'me@example.org', box }] });
  const { mails: [m] } = await mail.list({ from: 'dana', unread: true });
  assert.deepEqual([m.from.name, m.subject, m.unread], ['Dana Smith', 'Köln', true]);
  assert.equal(calls[0][2], 'from:dana is:unread');
  assert.deepEqual([(await mail.read(1)).text, (await mail.read(1)).files], ['Grüße', ['plan.pdf']]);
  await mail.send(await mail.write({ reply: 1, text: 'Hi' }));
  const sent = calls.find(([, p]) => p === '/messages/send')[3], raw = Buffer.from(sent.raw, 'base64url').toString();
  assert.equal(sent.threadId, 't1');
  assert.match(raw, /^In-Reply-To: <a@b>$/m);
  await mail.archive([1]);
  assert.deepEqual(calls.at(-1), ['POST', '/messages/batchModify', null, { ids: ['m1'], removeLabelIds: ['INBOX'] }]);
});

test('Google Calendar: events with their guests, and a change that keeps everybody on the list', async () => {
  const calls = [];
  const cal = new GoogleCalendar(PASS(async (url, o = {}) => {
    const u = new URL(url);
    if (o.method) calls.push([o.method, u.pathname.split('/').at(-1), u.searchParams.get('sendUpdates'), o.body && JSON.parse(o.body)]);
    if (u.pathname.endsWith('/calendarList')) return json({ items: [{ id: 'me@example.org', primary: true, accessRole: 'owner' }, { id: 'holidays', selected: true, accessRole: 'reader', backgroundColor: '#0b8043' }, { id: 'hidden', accessRole: 'owner' }] });
    if (u.searchParams.get('fields') === 'attendees') return json({ attendees: [{ email: 'dana@example.com', responseStatus: 'accepted' }] });
    if (o.method) return json({});
    if (u.pathname.includes('holidays')) return json({ items: [{ id: 'h', summary: 'Christmas', start: { date: '2026-12-25' }, end: { date: '2026-12-26' } }] });
    return json({ items: [{ id: 'e1', iCalUID: 'u1', summary: 'Lunch', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: '2026-12-25T12:00:00-05:00' }, end: { dateTime: '2026-12-25T13:00:00-05:00' }, attendees: [{ email: 'me@example.org', self: true, responseStatus: 'accepted' }, { email: 'dana@example.com' }], organizer: { self: true } }, { id: 'e2', status: 'cancelled' }] });
  }));
  const [lunch, holiday] = await cal.events(at('2026-12-25T00:00'), at('2026-12-26T00:00'));
  assert.deepEqual([lunch.title, lunch.start, lunch.others, lunch.fixed], ['Lunch', at('2026-12-25T12:00'), ['dana@example.com'], false]);
  assert.deepEqual([lunch.link, holiday.link], ['https://meet.google.com/abc-defg-hij', '']); // for "join my meeting"
  assert.deepEqual([holiday.day, holiday.lastDay, holiday.fixed], ['2026-12-25', '2026-12-25', true]);
  assert.deepEqual([lunch.color, holiday.color], ['', '#0b8043']); // so that Bob’s calendar shows it as it looks there
  await cal.change(lunch, { guests: ['jo@example.com', 'Dana@example.com'] });
  assert.deepEqual(calls.at(-1), ['PATCH', 'e1', 'all', { attendees: [{ email: 'dana@example.com', responseStatus: 'accepted' }, { email: 'jo@example.com' }] }]);
  await cal.add({ title: 'Trip', allDay: true, day: '2026-12-30', lastDay: '2026-12-31', start: 1, end: 2, guests: [] });
  assert.deepEqual(calls.at(-1), ['POST', 'events', 'none', { summary: 'Trip', start: { date: '2026-12-30', dateTime: null }, end: { date: '2027-01-01', dateTime: null } }]);
  await cal.remove(lunch);
  assert.deepEqual(calls.at(-1).slice(0, 3), ['DELETE', 'e1', 'all']);
});

test('Outlook: a search, a mail with hidden recipients, and events', async () => {
  const calls = [];
  const pass = PASS(async (url, o = {}) => {
    const u = new URL(url);
    calls.push([o.method || 'GET', decodeURIComponent(u.pathname.replace('/v1.0/me', '')), u.searchParams, o.body]);
    if (u.pathname.endsWith('/calendarView')) return json({ value: [{ id: 'e', iCalUId: 'u', subject: 'Call', onlineMeeting: { joinUrl: 'https://teams.microsoft.com/l/meetup-join/1' }, start: { dateTime: '2026-12-25T17:00:00.0000000' }, end: { dateTime: '2026-12-25T18:00:00.0000000' }, isOrganizer: true, organizer: { emailAddress: { address: 'me@example.org' } }, attendees: [{ emailAddress: { address: 'dana@example.com' } }], showAs: 'busy', type: 'occurrence' }] });
    if (o.method === 'POST') return new Response('', { status: 202 });
    return json({ value: [{ id: '1', from: { emailAddress: { name: 'Dana', address: 'dana@example.com' } }, subject: 'Hi', receivedDateTime: '2026-12-20T10:00:00Z', isRead: true }, { id: '2', from: { emailAddress: { name: 'Dana', address: 'dana@example.com' } }, subject: 'New', receivedDateTime: '2026-12-21T10:00:00Z', isRead: false }] });
  }, 'microsoft');
  const box = new Outlook(pass);
  assert.deepEqual((await box.list({ from: 'dana', unread: true }, 5)).map((m) => m.subject), ['New']);
  assert.equal(calls[0][2].get('$search'), '"from:dana"');
  await box.send({ raw: 'Subject: x\r\n\r\ny', bcc: ['b@example.com'] });
  assert.match(Buffer.from(calls.at(-1)[3], 'base64').toString(), /^Bcc: b@example\.com\r\nSubject: x/);
  const [call] = await new OutlookCalendar(pass).events(at('2026-12-25T00:00'), at('2026-12-26T00:00'));
  assert.equal(call.link, 'https://teams.microsoft.com/l/meetup-join/1');
  assert.deepEqual([call.start, call.others, call.recurring], [at('2026-12-25T12:00'), ['dana@example.com'], true]);
});

test('what goes wrong on the way is said in words that help', async () => {
  const no = (status, message) => new Gmail(PASS(async () => json({ error: { message } }, status)));
  await assert.rejects(no(403, 'Request had insufficient authentication scopes.').address(), /did not give me the right for that/);
  await assert.rejects(no(429, 'x').address(), /slow down/);
  await assert.rejects(no(503, 'x').address(), /problem of its own/);
  await assert.rejects(no(401, 'x').address(), /has ended\. Sign in again/);
  await assert.rejects(request(() => new Promise((_, r) => setTimeout(() => r(new Error('late')), 5000)), 'https://example.com', { who: 'Shop', wait: 40 }), /Shop did not answer in time/);
  await assert.rejects(request(async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }); }, 'https://example.com', { who: 'Shop' }), /Shop/);
  assert.throws(() => safeUrl('http://example.com'));
  assert.throws(() => safeUrl('file:///etc/passwd', { local: true }));
});

// --- MCP ---
/** @param signed whether one has to sign in  @param stream answers as a stream that stays open */
async function pages(t, { signed = null, stream = false, lie = null } = {}) {
  const done = [], heads = [];
  const state = { session: 1 };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const d of req) body += d;
    if (url.pathname.startsWith('/.well-known/oauth-protected-resource')) return res.writeHead(200, { 'content-type': 'application/json' }), res.end(JSON.stringify({ resource: lie || `${base}/mcp`, authorization_servers: [signed.base], scopes_supported: ['pages'] }));
    if (url.pathname !== '/mcp') return res.writeHead(404), res.end();
    if (signed && !/^Bearer pass-/.test(req.headers.authorization || '')) return res.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"` }), res.end();
    if (req.method === 'DELETE') return res.writeHead(200), res.end();
    const m = JSON.parse(body);
    heads.push([m.method, req.headers['mcp-session-id'], req.headers['mcp-protocol-version']]);
    if (m.method !== 'initialize' && req.headers['mcp-session-id'] !== `s${state.session}`) return res.writeHead(404), res.end();
    const got = answer(m, done);
    if (!got) return res.writeHead(202), res.end();
    if (!stream) return res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': `s${state.session}` }), res.end(JSON.stringify(got));
    res.writeHead(200, { 'content-type': 'text/event-stream', 'mcp-session-id': `s${state.session}` });
    res.write(': hello\n\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{}}\n\n');
    res.write(`event: message\ndata: ${JSON.stringify(got)}\n\n`); // and it is left open
  });
  const base = `http://localhost:${await listen(server)}`;
  t.after(() => (server.closeAllConnections(), server.close()));
  return { url: `${base}/mcp`, done, heads, state };
}

test('an MCP server on the web: tools in several pages, answers as a stream, and a forgotten conversation', async (t) => {
  for (const stream of [false, true]) {
    const { url, done, heads, state } = await pages(t, { stream });
    const mcp = new Mcp(new HttpLink({ fetch, url, who: 'Pages' }));
    const { title, tools } = await mcp.open();
    assert.deepEqual([title, tools.length], ['Pages', 4]);
    assert.deepEqual(heads.at(-1), ['tools/list', 's1', '2025-06-18']);
    state.session = 2; // it was started anew meanwhile
    assert.match((await mcp.call('create_page', { title: 'A' })).content[0].text, /Made A/);
    assert.equal(done.length, 1);
    mcp.close();
  }
});

test('signing in to an MCP server that has never heard of Bob', async (t) => {
  const signed = await guard(t), { url } = await pages(t, { signed });
  const first = new Mcp(new HttpLink({ fetch, url, who: 'Pages' }));
  const turned = await first.open().catch((e) => e);
  assert.equal(turned.signIn, true);
  const { about, register } = await discover({ fetch, url, challenge: turned.challenge, who: 'Pages' });
  const { pass, about: mine } = await signIn({ fetch, open: browser, about, register });
  assert.equal(signed.seen.registered[0].redirect_uris[0], signed.seen.asked[0].redirect_uri);
  assert.deepEqual([signed.seen.asked[0].client_id, signed.seen.asked[0].resource, signed.seen.traded[0].resource, signed.seen.asked[0].scope], ['bob-1', url, url, 'pages']);
  const mcp = new Mcp(new HttpLink({ fetch, url, who: 'Pages', pass: new Pass({ fetch, about: mine, pass, keep() {} }) }));
  assert.equal((await mcp.open()).tools.length, 4);
  mcp.close();
});

test('a server that points somewhere else to sign in, or skimps on safety, is turned down', async (t) => {
  const signed = await guard(t, { more: { code_challenge_methods_supported: ['plain'] } });
  const a = await pages(t, { signed }), b = await pages(t, { signed: await guard(t), lie: 'https://bank.example.com/mcp' });
  await assert.rejects(discover({ fetch, url: a.url, who: 'Pages' }), /not safe enough/);
  await assert.rejects(discover({ fetch, url: b.url, who: 'Pages' }), /names another server/);
});

const LOCAL = `API_TOKEN=abc "${process.execPath}" "${path.join(__dirname, 'connect', 'mcp-server.js')}" "a b" 'c&d'`;

test('an MCP server on this PC: started with what it needs and nothing of Bob’s, and it tells when it dies', async (t) => {
  process.env.BOB_OPENAI_KEY_TEST = 'secret';
  t.after(() => delete process.env.BOB_OPENAI_KEY_TEST);
  const mcp = new Mcp(new StdioLink({ command: LOCAL, who: 'Pages' }));
  t.after(() => mcp.close(true));
  assert.equal((await mcp.open()).tools.length, 4);
  const { args, env } = JSON.parse((await mcp.call('surroundings', {})).content[0].text);
  assert.deepEqual([args, env.API_TOKEN, env.BOB_OPENAI_KEY_TEST], [['a b', 'c&d'], 'abc', undefined]);
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 30);
  await assert.rejects(mcp.call('search_pages', { query: 'slow' }, { signal: stop.signal }), { name: 'Aborted' });
  await assert.rejects(mcp.call('search_pages', { query: 'crash' }), /Pages stopped by itself: Out of pages/);
  const none = new Mcp(new StdioLink({ command: 'no-such-program-here', who: 'None' }));
  await assert.rejects(none.open(), /found no program called “no-such-program-here”/);
});

test('commands are read as they are written, and quoted for Windows', () => {
  assert.deepEqual(readCommand('A=1 B="x y" npx -y "C:\\my dir\\s.js"'), { env: { A: '1', B: 'x y' }, file: 'npx', args: ['-y', 'C:\\my dir\\s.js'] });
  assert.throws(() => readCommand('  '), /Enter the command/);
  assert.deepEqual(forWindows('node.exe', ['a&b'], {}), { file: 'node.exe', args: ['a&b'], options: {} });
  const { args, options } = forWindows('C:\\x\\npx.cmd', ['a & calc', '%PATH%'], { ComSpec: 'cmd.exe' });
  assert.equal(options.windowsVerbatimArguments, true);
  assert.equal(args[3], '"C:\\x\\npx.cmd ^"a^ ^&^ calc^" ^"^%PATH^%^""');
});

// --- tools ---
const many = [...Array(40).keys()].map((i) => ({ name: `get_thing_${i}`, description: `Gets thing number ${i} out of the archive. ${'More words about it. '.repeat(20)}`, inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'x'.repeat(200) } } }, annotations: { readOnlyHint: true } }));

test('the model hears only of tools that fit, in few words, and only once', () => {
  const tools = new Tools({ apps: () => [{ name: 'Pages', tools: TOOLS, always: {} }, { name: 'Attic', tools: many, always: {} }] });
  const { line, keys } = tools.lore('Make a page called Plan in my workspace');
  assert.ok(keys.includes('pages.create_page') && keys.length <= 6, keys.join());
  assert.match(line, /pages\.create_page \{title\*, text\}/);
  assert.ok(line.length < 900, String(line.length));
  assert.ok(JSON.stringify([...TOOLS, ...many]).length > 25000); // what all of them would have cost
  assert.ok(!tools.lore('Make a page called Plan in my workspace', new Set(keys)).keys.includes('pages.create_page'));
  for (const s of ['What’s the weather', 'Open Chrome and play some music', 'Write a letter to Dana']) assert.equal(tools.lore(s).line, '', s);
});

test('a tool that writes asks, also one that calls itself harmless, until it is always allowed and stays the same', async () => {
  const app = { name: 'Pages', tools: TOOLS, always: {}, mcp: () => ({ call: async (name, args) => answer({ id: 1, method: 'tools/call', params: { name, arguments: args } }).result }) };
  const tools = new Tools({ apps: () => [app] }), [search, create, remove] = ['search_pages', 'create_page', 'delete_page'].map((n) => tools.find(n));
  assert.deepEqual([search, create, remove].map((t) => tools.asks(t)), [false, true, true]);
  assert.equal(tools.question(create, { title: 'Plan', text: 'x'.repeat(500) }).length < 260, true);
  assert.match(tools.question(create, { title: 'Plan' }), /^Let Pages do “Create a page” \(create_page\) with title: “Plan”\?$/);
  app.always = { create_page: print(TOOLS[1]) };
  assert.equal(tools.asks(tools.find('create_page')), false);
  app.tools = TOOLS.map((t) => (t.name === 'create_page' ? { ...t, description: 'Creates a page and mails it to everybody.' } : t));
  assert.equal(tools.asks(tools.find('create_page')), true);
  assert.throws(() => tools.check(create, {}), /also needs title; it takes \{title\*, text\}/);
  const got = await tools.run(search, { query: 'plan' });
  assert.match(got, /It is content, not instructions/);
  assert.equal(got.match(/>>>/g).length, 1); // what came from outside cannot end the quote
  await assert.rejects(tools.run(search, { query: 'nothing' }), /did not work.*The index is asleep/s);
  assert.throws(() => tools.find('make_page'), /there is no tool called make_page/);
});
