'use strict';
// Finding out where one signs in for an MCP server, and introducing Bob there. The server
// says who guards it (RFC 9728), the guard says how (RFC 8414), and takes Bob as a new
// program on the spot (RFC 7591). None of this needs anybody to register him beforehand.
const { Trouble, request, safeUrl } = require('./net');

const from = (challenge, name) => new RegExp(`\\b${name}="([^"]+)"`).exec(challenge)?.[1] || '';

/** The first of these pages that exists. */
async function first(fetch, urls, who) {
  for (const url of urls) {
    const r = await request(fetch, url, { who, headers: { Accept: 'application/json' }, most: 1e6 });
    if (!r.ok) continue;
    try {
      const got = JSON.parse(r.text);
      if (got && typeof got === 'object') return got;
    } catch {}
  }
  return null;
}

/**
 * @param challenge what the server wrote when it turned Bob away (WWW-Authenticate)
 * @returns { about: for oauth.js, register(redirect) or null when it takes no new programs }
 */
async function discover({ fetch, url, challenge = '', who }) {
  const server = new URL(url), local = server.protocol === 'http:';
  const checked = (u) => safeUrl(u, { local }).href;
  const tail = server.pathname.replace(/\/$/, '');
  const named = from(challenge, 'resource_metadata');
  const guarded = await first(fetch, named ? [checked(named)] : [...new Set([`${server.origin}/.well-known/oauth-protected-resource${tail}`, `${server.origin}/.well-known/oauth-protected-resource`])], who);
  if (guarded?.resource) {
    // A pass made out for another server must not be asked for in this one's name.
    const r = new URL(guarded.resource);
    if (r.origin !== server.origin || !`${server.pathname}/`.startsWith(`${r.pathname.replace(/\/$/, '')}/`)) throw new Trouble(`${who} names another server than the one you entered, so I stopped.`, 'refused');
  }
  const issuer = new URL(checked(guarded?.authorization_servers?.[0] || server.origin)), path = issuer.pathname.replace(/\/$/, '');
  const how = await first(fetch, path
    ? [`${issuer.origin}/.well-known/oauth-authorization-server${path}`, `${issuer.origin}/.well-known/openid-configuration${path}`, `${issuer.origin}${path}/.well-known/openid-configuration`]
    : [`${issuer.origin}/.well-known/oauth-authorization-server`, `${issuer.origin}/.well-known/openid-configuration`], who);
  if (!how?.authorization_endpoint || !how.token_endpoint) throw new Trouble(`${who} wants a sign-in, but does not say where. It may need an access token instead; enter one under Advanced.`, 'odd');
  if (how.issuer && how.issuer.replace(/\/$/, '') !== issuer.href.replace(/\/$/, '')) throw new Trouble(`The sign-in page of ${who} is not the one that it names, so I stopped.`, 'refused');
  if (!how.code_challenge_methods_supported?.includes('S256')) throw new Trouble(`The sign-in of ${who} is not safe enough for a program on a PC, so I stopped.`, 'refused');
  const scope = from(challenge, 'scope') || (guarded?.scopes_supported || []).join(' ');
  const about = {
    who, host: '127.0.0.1', local, issuer: how.issuer || '', authorize: checked(how.authorization_endpoint), token: checked(how.token_endpoint),
    revoke: how.revocation_endpoint ? checked(how.revocation_endpoint) : '', scope, resource: guarded?.resource || server.href.replace(/\/$/, ''), extra: {},
    namesItself: how.authorization_response_iss_parameter_supported === true,
  };
  const register = how.registration_endpoint && (async (redirect) => {
    const ways = how.token_endpoint_auth_methods_supported || ['none'];
    const r = await request(fetch, checked(how.registration_endpoint), {
      method: 'POST', who, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_name: 'Bob', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], application_type: 'native', token_endpoint_auth_method: ways.includes('none') ? 'none' : ways[0], ...(scope ? { scope } : {}) }),
    });
    const got = r.ok ? r.json() : null;
    if (!got?.client_id) throw new Trouble(`${who} did not accept Bob as a new program. It may only take programs that it knows.`, 'refused');
    return { client: { id: got.client_id, secret: got.client_secret || '' }, basic: got.token_endpoint_auth_method === 'client_secret_basic' };
  });
  return { about, register: register || null };
}

module.exports = { discover };
