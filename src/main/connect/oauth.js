'use strict';
// Signing in with somebody else's page: the user's own browser opens it, and the answer
// comes back to this computer only (RFC 8252). Bob never sees the password. PKCE makes a
// stolen answer worthless, and `state` keeps out an answer that nobody here asked for.
const http = require('http');
const { createHash, randomBytes } = require('crypto');
const { Trouble, request, safeUrl } = require('./net');

const PATIENCE_MS = 5 * 60e3; // for the user to sign in
const EARLY_MS = 90e3; // a pass this close to its end is renewed first

const PROVIDERS = {
  google: {
    title: 'Google', who: 'Google', host: '127.0.0.1',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke',
    // Reading, drafting, sending and archiving mail, but not deleting it for good; events, and the names of the calendars.
    scope: 'https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    extra: { access_type: 'offline', prompt: 'consent' },
  },
  microsoft: {
    title: 'Microsoft', who: 'Microsoft', host: 'localhost', // the name that their registration takes, with any port
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'offline_access User.Read Mail.ReadWrite Mail.Send Calendars.ReadWrite',
    extra: { prompt: 'select_account' },
  },
};

const code = (n = 32) => randomBytes(n).toString('base64url');
const PAGE = (title, line) => `<!doctype html><meta charset="utf-8"><title>Bob</title><style>body{font:17px/1.5 system-ui;background:#0c0d12;color:#f3efe6;display:grid;place-content:center;height:90vh;text-align:center}p{color:#a5a9b6}</style><h2>${title}</h2><p>${line}</p>`;

/** Listens on this computer for one answer. @returns { redirect, answer: Promise of the parameters, stop() } */
async function listen({ host = '127.0.0.1', state, wait = PATIENCE_MS }) {
  let settle, fail;
  const answer = new Promise((resolve, reject) => ((settle = resolve), (fail = reject)));
  answer.catch(() => {});
  const hear = (req, res) => {
    const url = new URL(req.url, 'http://here');
    const q = Object.fromEntries(url.searchParams);
    const mine = url.pathname === '/' && q.state === state && (q.code || q.error);
    res.writeHead(mine ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
    res.end(mine ? PAGE(q.code ? 'That worked' : 'Nothing was connected', 'You can close this page and go back to Bob.') : '');
    if (mine) settle(q);
  };
  const open = (server, port, address) => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, address, () => resolve(server.address().port));
  });
  const first = http.createServer(hear), second = http.createServer(hear);
  const port = await open(first, 0, '127.0.0.1');
  if (host === 'localhost') await open(second, port, '::1').catch(() => {}); // some browsers take that way first
  const timer = setTimeout(() => fail(new Trouble('Nobody signed in, so I stopped waiting. Try again when you are ready.', 'slow')), wait);
  return {
    redirect: `http://${host}:${port}`, answer,
    stop(e) {
      clearTimeout(timer);
      if (e) fail(e);
      for (const s of [first, second]) s.close(), s.closeAllConnections?.();
    },
  };
}

/** Asks a token address for a pass. */
async function trade(fetch, about, form) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  const { client } = about, body = new URLSearchParams({ ...form, client_id: client.id });
  if (client.secret && about.basic) headers.Authorization = `Basic ${Buffer.from(`${encodeURIComponent(client.id)}:${encodeURIComponent(client.secret)}`).toString('base64')}`;
  else if (client.secret) body.set('client_secret', client.secret);
  if (about.resource) body.set('resource', about.resource);
  const r = await request(fetch, about.token, { method: 'POST', headers, body: body.toString(), who: about.who });
  let got = {};
  try {
    got = JSON.parse(r.text);
  } catch {}
  if (!r.ok || !got.access_token) {
    const over = got.error === 'invalid_grant';
    if (r.status >= 500) throw new Trouble(`${about.who} has a problem of its own right now. Try again later.`, 'offline');
    throw new Trouble(over ? `Your sign-in with ${about.who} has ended. Sign in again under Connections.` : `${about.who} did not accept the sign-in${got.error ? ` (${String(got.error).slice(0, 60)})` : ''}.`, 'auth');
  }
  return { access: got.access_token, refresh: got.refresh_token || form.refresh_token || '', until: Date.now() + (Number(got.expires_in) || 3600) * 1000, scope: got.scope || '' };
}

/**
 * The whole way: the page in the browser, the answer, the pass.
 * @param about { who, host, authorize, token, scope, extra, client: { id, secret }, resource, issuer }
 * @param signal ends the waiting when the user gives up
 * @param register(redirect) gives { client, basic } where a program introduces itself on the spot
 * @returns { pass, about }
 */
async function signIn({ fetch, open, about, signal, wait, register }) {
  const state = code(), verifier = code(48);
  const door = await listen({ host: about.host, state, wait });
  const quit = () => door.stop(new Trouble('Okay, I stopped.', 'stopped'));
  signal?.addEventListener('abort', quit, { once: true });
  try {
    if (signal?.aborted) quit();
    if (register) about = { ...about, ...(await register(door.redirect)) };
    const url = safeUrl(about.authorize, { local: about.local });
    for (const [k, v] of Object.entries({
      ...about.extra, response_type: 'code', client_id: about.client.id, redirect_uri: door.redirect, state,
      ...(about.scope ? { scope: about.scope } : {}), ...(about.resource ? { resource: about.resource } : {}),
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    })) url.searchParams.set(k, v);
    await open(url.href);
    const got = await door.answer;
    if (got.error) throw new Trouble(/denied|cancel/.test(got.error) ? 'You said no on the page, so nothing was connected.' : `${about.who} did not let you sign in (${got.error.slice(0, 60)}).`, 'refused');
    if (got.iss && about.issuer && got.iss !== about.issuer) throw new Trouble('The answer came from somebody else than the page I opened, so I did not use it.', 'refused');
    const pass = await trade(fetch, about, { grant_type: 'authorization_code', code: got.code, redirect_uri: door.redirect, code_verifier: verifier });
    return { pass, about };
  } finally {
    signal?.removeEventListener('abort', quit);
    door.stop();
  }
}

/** Keeps a pass fresh. @param keep(pass) saves a renewed one */
class Pass {
  constructor({ fetch, about, pass, keep }) {
    Object.assign(this, { fetch, about, pass, keep });
  }

  /** @param again the last one was turned down */
  async get({ again = false } = {}) {
    if (!again && this.pass.until - Date.now() > EARLY_MS) return this.pass.access;
    if (!this.pass.refresh) {
      if (!again && this.pass.until > Date.now()) return this.pass.access;
      throw new Trouble(`Your sign-in with ${this.about.who} has ended. Sign in again under Connections.`, 'auth');
    }
    this.busy ||= trade(this.fetch, this.about, { grant_type: 'refresh_token', refresh_token: this.pass.refresh })
      .then((p) => this.keep((this.pass = p)))
      .finally(() => (this.busy = null));
    await this.busy;
    return this.pass.access;
  }

  /** A request with the pass on it, and once more with a new pass if it is turned down. */
  async request(url, options = {}) {
    for (const again of [false, true]) {
      const r = await request(this.fetch, url, { who: this.about.who, ...options, headers: { ...options.headers, Authorization: `Bearer ${await this.get({ again })}` } });
      if (r.status !== 401) return r;
    }
    throw new Trouble(`Your sign-in with ${this.about.who} has ended. Sign in again under Connections.`, 'auth');
  }

  /** @returns whether the other side was told */
  async revoke() {
    if (!this.about.revoke) return false;
    const r = await request(this.fetch, this.about.revoke, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: this.pass.refresh || this.pass.access }).toString(), who: this.about.who, wait: 8000 });
    return r.ok;
  }
}

module.exports = { PROVIDERS, signIn, listen, trade, Pass };
