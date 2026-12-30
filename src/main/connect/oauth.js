'use strict';
// Signing in with somebody else's page: the user's own browser opens it, and the answer
// comes back to this computer only (RFC 8252). Bob never sees the password. PKCE makes a
// stolen answer worthless, and `state` keeps out an answer that nobody here asked for.
const http = require('http');
const { createHash, randomBytes } = require('crypto');
const { Trouble, request, safeUrl } = require('./net');
const { granted, requested } = require('./rights');
const { isAddress } = require('./mime');

const PATIENCE_MS = 5 * 60e3; // for the user to sign in
const EARLY_MS = 90e3; // a pass this close to its end is renewed first

const PROVIDERS = {
  google: {
    kind: 'google', title: 'Google', who: 'Google', host: '127.0.0.1',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revoke: 'https://oauth2.googleapis.com/revoke',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo', issuer: 'https://accounts.google.com',
    scope: requested('google'),
    extra: { access_type: 'offline', prompt: 'consent select_account' },
  },
  microsoft: {
    kind: 'microsoft', title: 'Microsoft', who: 'Microsoft', host: 'localhost', // the name that their registration takes, with any port
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    profile: 'https://graph.microsoft.com/v1.0/me?$select=id,mail,userPrincipalName',
    scope: requested('microsoft'),
    extra: { prompt: 'select_account' },
  },
};
PROVIDERS.drive = { ...PROVIDERS.google, kind: 'drive', title: 'Google Drive', scope: requested('drive') };

// A pagination link or a file URL is provider data. It cannot choose a new
// destination for a bearer token, even if it happens to use HTTPS.
const API_HOSTS = {
  google: ['openidconnect.googleapis.com', 'www.googleapis.com', 'gmail.googleapis.com'],
  drive: ['openidconnect.googleapis.com', 'www.googleapis.com', 'docs.googleapis.com', 'sheets.googleapis.com'],
  microsoft: ['graph.microsoft.com'],
};

const code = (n = 32) => randomBytes(n).toString('base64url');
const PAGE = (title, line) => `<!doctype html><meta charset="utf-8"><title>Bob</title><style>body{font:17px/1.5 system-ui;background:#0c0d12;color:#f3efe6;display:grid;place-content:center;height:90vh;text-align:center}p{color:#a5a9b6}</style><h2>${title}</h2><p>${line}</p>`;

/** Listens on this computer for one answer. @returns { redirect, answer: Promise of the parameters, stop() } */
async function listen({ host = '127.0.0.1', state, wait = PATIENCE_MS }) {
  let settle, fail, taken = false;
  const answer = new Promise((resolve, reject) => ((settle = resolve), (fail = reject)));
  answer.catch(() => {});
  const hear = (req, res) => {
    const params = new URLSearchParams(req.url.slice(2)), q = Object.fromEntries(params);
    const mine = !taken && req.method === 'GET' && req.url.startsWith('/?') && q.state === state && (q.code || q.error) &&
      ['state', 'code', 'error', 'iss'].every((k) => params.getAll(k).length <= 1);
    res.writeHead(mine ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" });
    res.end(mine ? PAGE(q.error ? 'Nothing was connected' : 'Return to Bob', 'Close this tab and check the result in Bob.') : '');
    if (mine) {
      taken = true;
      settle(q);
    }
  };
  const open = (port, address) => new Promise((resolve, reject) => {
    const server = http.createServer(hear);
    server.once('error', reject);
    server.listen(port, address, () => resolve(server));
  });
  const servers = [];
  for (let tries = 0; !servers.length; tries++) {
    const first = await open(0, '127.0.0.1').catch(() => null);
    // "localhost" has two addresses, and some browsers take the other one first. When this PC has none of that kind, nobody can
    // sit there. But when somebody else has that port, the answer would go to them, so another port is taken.
    let taken = !first, second = null;
    if (first && host === 'localhost') second = await open(first.address().port, '::1').catch((e) => void (taken = !['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EPROTONOSUPPORT', 'EINVAL', 'ENETUNREACH'].includes(e.code)));
    if (!taken) servers.push(...[first, second].filter(Boolean));
    else {
      first?.close();
      if (!first || tries > 6) throw new Trouble('I could not open the local return address for sign-in. Check your firewall and try again.', 'refused');
    }
  }
  const { port } = servers[0].address();
  const timer = setTimeout(() => fail(new Trouble('Nobody signed in, so I stopped waiting. Try again when you are ready.', 'slow')), wait);
  return {
    redirect: `http://${host}:${port}`, answer,
    stop(e) {
      clearTimeout(timer);
      if (e) fail(e);
      for (const s of servers) s.close(), s.closeAllConnections?.();
    },
  };
}

/** Asks a token address for a pass. */
async function trade(fetch, about, form, signal) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  const { client } = about, body = new URLSearchParams({ ...form, client_id: client.id });
  if (client.secret && about.basic) headers.Authorization = `Basic ${Buffer.from(`${encodeURIComponent(client.id)}:${encodeURIComponent(client.secret)}`).toString('base64')}`;
  else if (client.secret && about.kind !== 'microsoft') body.set('client_secret', client.secret);
  if (about.resource) body.set('resource', about.resource);
  const r = await request(fetch, about.token, { method: 'POST', headers, body: body.toString(), who: about.who, signal, redirect: 'error', credentials: 'omit' });
  let got = {};
  try {
    got = JSON.parse(r.text) || {};
  } catch {}
  if (!r.ok || typeof got.access_token !== 'string' || !got.access_token) {
    const over = got.error === 'invalid_grant';
    if (r.status >= 500) throw new Trouble(`${about.who} has a problem of its own right now. Try again later.`, 'offline');
    if (r.status === 429) throw new Trouble(`${about.who} asks me to slow down. Try again in a minute.`, 'slow');
    if (got.error === 'access_denied') throw new Trouble(`${about.who} declined the permission. I stopped.`, 'refused');
    if (['invalid_client', 'unauthorized_client'].includes(got.error)) throw new Trouble(`${about.who} did not accept this desktop registration. Check it in Connections.`, 'auth');
    throw Object.assign(new Trouble(over ? `Your sign-in with ${about.who} has ended. Sign in again under Connections.` : `${about.who} did not accept the sign-in. Try signing in again.`, 'auth'), { over });
  }
  const lifetime = Number(got.expires_in ?? 3600);
  if (!Number.isFinite(lifetime) || lifetime <= 0) throw new Trouble(`${about.who} returned an expired sign-in. Please sign in again.`, 'auth');
  // Microsoft defines an omitted scope as the requested scopes. Google lets
  // people uncheck individual boxes, so only count what Google confirms.
  const scope = got.scope ?? (about.kind === 'microsoft' && !form.refresh_token ? about.scope : undefined);
  return { access: got.access_token, refresh: got.refresh_token || form.refresh_token || '', until: Date.now() + lifetime * 1000, scope };
}

const stopped = () => new Trouble('Okay, I stopped.', 'stopped');

/**
 * The whole way: the page in the browser, the answer, the pass.
 * @param about { who, host, authorize, token, scope, extra, client: { id, secret }, resource, issuer, namesItself: its answers always say who they are from }
 * @param signal ends the waiting when the user gives up
 * @param register(redirect) gives { client, basic } where a program introduces itself on the spot
 * @returns { pass, about }
 */
async function signIn({ fetch, open, about, signal, wait, register }) {
  if (signal?.aborted) throw stopped();
  const state = code(), verifier = code(48);
  const door = await listen({ host: about.host, state, wait });
  const quit = () => door.stop(stopped());
  signal?.addEventListener('abort', quit, { once: true });
  try {
    if (signal?.aborted) throw stopped();
    if (register) about = { ...about, ...(await register(door.redirect)) };
    if (signal?.aborted) throw stopped();
    const url = safeUrl(about.authorize, { local: about.local });
    for (const [k, v] of Object.entries({
      ...about.extra, response_type: 'code', client_id: about.client.id, redirect_uri: door.redirect, state,
      ...(about.scope ? { scope: about.scope } : {}), ...(about.resource ? { resource: about.resource } : {}),
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    })) url.searchParams.set(k, v);
    try {
      await open(url.href);
    } catch {
      throw new Trouble('I could not open your browser for sign-in. Check your default browser and try again.', 'refused');
    }
    const got = await door.answer;
    if (got.iss && about.issuer && got.iss !== about.issuer) throw new Trouble('The answer came from somebody else than the page I opened, so I did not use it.', 'refused');
    if (got.error) throw new Trouble(/denied|cancel/.test(got.error) ? 'You said no on the page, so nothing was connected.' : `${about.who} did not let you sign in. Check the registration in Connections.`, 'refused');
    if (!got.iss && about.issuer && about.namesItself) throw new Trouble('The answer does not say who it is from, though that page always does, so I did not use it.', 'refused'); // RFC 9207
    const pass = await trade(fetch, about, { grant_type: 'authorization_code', code: got.code, redirect_uri: door.redirect, code_verifier: verifier }, signal);
    if (signal?.aborted) throw stopped();
    return { pass, about };
  } finally {
    signal?.removeEventListener('abort', quit);
    door.stop();
  }
}

// Use the provider's protected profile endpoint. Email can change and a
// login_hint can be ignored. Only the stable subject binds a later upgrade.
async function identity(pass, signal) {
  const { kind, profile, who } = pass.about;
  const r = await pass.request(profile, { signal, redirect: 'error', credentials: 'omit' });
  if (r.status >= 500) throw new Trouble(`${who} could not check this account. Try again later.`, 'offline');
  if (r.status === 429) throw new Trouble(`${who} asks me to try again in a minute.`, 'slow');
  const data = r.ok && r.json();
  const subject = kind === 'microsoft' ? data?.id : data?.sub;
  const address = kind === 'microsoft' ? data?.mail || data?.userPrincipalName : data?.email;
  if (typeof subject !== 'string' || !subject || typeof address !== 'string' || !isAddress(address) || data?.email_verified === false) {
    throw new Trouble(`I could not verify the account with ${who}. Sign in again and allow access to your email address.`, 'auth');
  }
  return { subject, address };
}

/** Keeps a pass fresh. @param keep(pass) saves a renewed one */
class Pass {
  constructor({ fetch, about, pass, keep, upgrade }) {
    Object.assign(this, { fetch, about, pass, keep, upgrade });
    this.life = new AbortController();
  }

  toJSON() {
    return undefined; // a numbered message or event can reference this transport
  }

  close() {
    this.life.abort();
  }

  check() {
    if (this.life.signal.aborted) throw new Trouble('That connection changed. Ask me again.', 'gone');
    if (this.pass.ended) throw this.expired();
    if (!this.pass.refresh && this.pass.until <= Date.now()) {
      this.end();
      throw this.expired();
    }
  }

  expired() {
    return new Trouble(`Your sign-in with ${this.about.who} has ended. Sign in again under Connections.`, 'auth');
  }

  has(right) {
    if (this.life.signal.aborted || this.pass.ended || (!this.pass.refresh && this.pass.until <= Date.now())) return false;
    if (!this.about.kind || (!this.upgrade && this.pass.scope === undefined)) return true; // an unmanaged transport
    return granted(this.about.kind, this.pass.scope).includes(right);
  }

  async ensure(right, reason) {
    this.check();
    if (!this.has(right) && this.upgrade) {
      // Several pages of one search may discover a missing permission together.
      if (!this.asking) this.asking = this.upgrade(right, reason).finally(() => (this.asking = null));
      await this.asking;
      this.check();
    }
    if (!this.has(right)) throw new Trouble(`${this.about.who} did not grant access for that task.`, 'refused');
    await this.get();
    this.require(right);
  }

  require(right) {
    this.check();
    if (right && !this.has(right)) throw new Trouble(`${this.about.who} no longer allows that task. Sign in again under Connections.`, 'auth');
  }

  // Preserve the encrypted token for revocation, but never use it again for
  // provider data after a failed refresh or a second authentication failure.
  end() {
    if (!this.upgrade || this.pass.ended || this.life.signal.aborted) return;
    this.pass = { ...this.pass, ended: true, scope: '' };
    this.save();
  }

  /** A pass that cannot be written down, on a full disk for example, still counts while Bob runs, and is written down with the next one asked for. */
  save() {
    try {
      this.keep(this.pass);
      this.unsaved = false;
    } catch (e) {
      this.unsaved = true;
      console.error(`Connections: the renewed sign-in could not be saved (${e.code || e.name})`);
    }
  }

  /**
   * @param again the last one was turned down
   * @param refused the one that was, if known: several requests that are turned down together need only one new pass
   */
  async get({ again = false, refused } = {}) {
    this.check();
    if (this.unsaved) this.save();
    if (refused && refused !== this.pass.access) again = false; // it has been renewed meanwhile
    if (!again && this.pass.until - Date.now() > EARLY_MS) return this.pass.access;
    if (!this.pass.refresh) {
      if (!again && this.pass.until > Date.now()) return this.pass.access;
      this.end();
      throw this.expired();
    }
    const before = this.pass;
    this.busy ||= trade(this.fetch, this.about, { grant_type: 'refresh_token', refresh_token: before.refresh }, this.life.signal)
      .then((p) => {
        this.check();
        if (this.pass !== before) return; // a newer sign-in won
        p.scope ??= before.scope;
        // The old one is worthless from the moment the new one was handed out, so the new one is not lost whatever saving it does.
        this.pass = p;
        this.save();
      }, (e) => {
        if (this.pass !== before) return;
        if (e.over) this.end(); // anything else, such as a page in between that answers for them, says nothing about the sign-in
        throw e;
      })
      .finally(() => (this.busy = null));
    await this.busy;
    this.check();
    return this.pass.access;
  }

  /** A request with the pass on it, and once more with a new pass if it is turned down. */
  async request(url, { right, reason, signal, ...options } = {}) {
    if (signal?.aborted) throw stopped();
    if (this.upgrade) {
      const target = safeUrl(url, { local: this.about.local });
      if (!API_HOSTS[this.about.kind].includes(target.host) && !this.about.local) throw new Trouble('I can’t use this sign-in at that address.', 'refused');
      options.redirect = 'error';
      options.credentials = 'omit';
    }
    if (right) await this.ensure(right, reason);
    signal = signal ? AbortSignal.any([this.life.signal, signal]) : this.life.signal;
    let token;
    for (const again of [false, true]) {
      token = right && !again ? this.pass.access : await this.get({ again, refused: token });
      this.require(right);
      const r = await request(this.fetch, url, { who: this.about.who, ...options, signal, headers: { ...options.headers, Authorization: `Bearer ${token}` } });
      this.require(right);
      // A resource ACL, disabled API or quota can also return 403. Only a
      // provider's explicit scope failure means the saved grant cannot be used.
      if (r.status === 403 && this.upgrade && (/insufficient_scope/i.test(r.headers?.get?.('www-authenticate')) || /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient authentication scopes/i.test(r.text))) {
        this.end();
        throw this.expired();
      }
      if (r.status !== 401) return r;
    }
    this.end();
    throw this.expired();
  }

  /** @returns whether the other side was told */
  async revoke() {
    if (!this.about.revoke) return false;
    const r = await request(this.fetch, this.about.revoke, { method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: this.pass.refresh || this.pass.access }).toString(), who: this.about.who, wait: 8000 });
    return r.ok;
  }
}

module.exports = { PROVIDERS, signIn, listen, trade, identity, Pass };
