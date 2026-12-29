'use strict';
// Fake Google and Microsoft. Only the return trip opens a socket, always on
// this PC. No browser, network provider, real registration or credential.
require('../own-home');
const { createHash } = require('node:crypto');
const { safe } = require('./servers');

const ids = { google: '1234-assistant.apps.googleusercontent.com', drive: '1234-files.apps.googleusercontent.com', microsoft: '12345678-1111-2222-3333-123456789abc' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

function fake() {
  const asks = [], pages = [], trades = [], calls = [], revoked = [], permissions = [];
  const options = {}, tickets = new Map(), tokens = new Map();
  const agent = { lore: [], consent: async (line) => (asks.push(line), { yes: !options.decline }) };
  const openExternal = async (href) => {
    const url = new URL(href);
    if (!url.searchParams.has('redirect_uri')) return void permissions.push(href);
    const params = Object.fromEntries(url.searchParams);
    pages.push(params);
    if (options.hold) return;
    const back = new URL(params.redirect_uri);
    if (!['localhost', '127.0.0.1'].includes(back.hostname)) throw Error('Unexpected redirect');
    back.searchParams.set('state', params.state);
    if (options.deny) back.searchParams.set('error', 'access_denied');
    else {
      const ticket = String(pages.length);
      tickets.set(ticket, params);
      back.searchParams.set('code', ticket);
    }
    await (await fetch(back)).text();
  };
  const serve = async (href, init) => {
    if (options.offline) throw Object.assign(Error('offline'), { code: 'ENOTFOUND' });
    const url = new URL(href);
    const form = Object.fromEntries(new URLSearchParams(init.body));
    if (url.pathname.endsWith('/revoke')) {
      revoked.push(form.token);
      return json({});
    }
    if (url.pathname.endsWith('/token')) {
      trades.push(form);
      if (options.expired) return json({ error: 'invalid_grant' }, 400);
      const q = tickets.get(form.code);
      if (q && (createHash('sha256').update(form.code_verifier).digest('base64url') !== q.code_challenge || form.redirect_uri !== q.redirect_uri || form.client_id !== q.client_id)) {
        return json({ error: 'invalid_grant' }, 400);
      }
      const n = trades.length, access = 'test-access-' + n, refresh = 'test-refresh-' + n;
      const account = q ? { subject: options.subject || 'first', address: options.address || 'first@example.org' } : tokens.get(form.refresh_token);
      if (!account) return json({ error: 'invalid_grant' }, 400);
      tokens.set(access, account);
      tokens.set(refresh, account);
      if (options.onTrade) await options.onTrade();
      return json({ access_token: access, refresh_token: refresh, expires_in: 3600, scope: options.noScope ? undefined : options.scope ?? q?.scope });
    }
    const who = tokens.get(init.headers.Authorization?.slice(7));
    if (!who) return json({}, 401);
    if (url.pathname.endsWith('/userinfo')) return json({ sub: who.subject, email: who.address, email_verified: !options.unverified });
    if (url.pathname === '/v1.0/me') return json({ id: who.subject, mail: who.address });
    calls.push({ url, who });
    if (options.withdrawn) return json({ error: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }, 403);
    if (options.unauthorized) return json({}, 401);
    return json({ items: [], messages: [], value: [] });
  };
  return { agent, shell: { openExternal }, electron: { safeStorage: safe, net: { fetch: serve } }, options, asks, pages, trades, calls, permissions, revoked };
}

module.exports = { fake, ids };
