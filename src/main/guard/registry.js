'use strict';
// HTTPS only, from https://data.iana.org/rdap/dns.json (2026-12-02).
// No fallback service, redirects or automated requests. The user must see the recipient first.
const { parse } = require('./check');
const routes = new Map();
const add = (suffixes, base) => suffixes.split(' ').forEach((tld) => routes.set(tld, base));
add('com', 'rdap.verisign.com/com/v1');
add('net', 'rdap.verisign.com/net/v1');
add('cc', 'tld-rdap.verisign.com/cc/v1');
add('org charity foundation', 'rdap.publicinterestregistry.org/rdap');
add('uk', 'rdap.nominet.uk/uk');
add('in', 'rdap.nixiregistry.in/rdap');
add('ca', 'rdap.ca.fury.ca/rdap');
add('au', 'rdap.cctld.au/rdap');
add('br', 'rdap.registro.br');
add('nl', 'rdap.sidn.nl');
add('pl', 'rdap.dns.pl');
add('fr', 'rdap.nic.fr');
add('app dev zip', 'pubapi.registry.google/rdap');
add('ai asia company email finance info life live pro services studio support', 'rdap.identitydigital.services/rdap');
add('fun host online press pw site space store tech', 'rdap.radix.host/rdap');
add('link', 'rdap.uniregistry.net/rdap');
add('shop', 'rdap.gmoregistry.net/rdap');
add('top', 'rdap.zdnsgtld.com/top');
for (const tld of ['xyz', 'help', 'bond', 'sbs', 'lol']) add(tld, `rdap.centralnic.com/${tld}`);
for (const tld of ['bank', 'biz', 'buzz', 'club', 'tv', 'vip', 'work']) add(tld, `rdap.nic.${tld}`);
for (const tld of ['click', 'cloud']) add(tld, `rdap.registry.${tld}/rdap`);
const DAY = 86400000;

function registry(host) {
  const domain = parse(host)?.site;
  const route = domain && routes.get(domain.split('.').at(-1));
  if (!route || !domain.split('.').every((s) => s.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(s))) return null;
  return { domain, recipient: route.split('/')[0], url: `https://${route}/domain/${domain}` };
}

// The response can contain personal contact information. Parse only a bounded response and
// keep only the registration event belonging to the exact domain shown in the preview.
async function lookup(host, signal, fetch = globalThis.fetch) {
  const target = registry(host);
  if (!target) throw new Error('No registry is available.');
  const response = await fetch(target.url, {
    signal, redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { Accept: 'application/rdap+json, application/json' },
  });
  if (!response.ok || response.redirected || !response.body) throw new Error('No registration date returned.');
  const pieces = [];
  let length = 0;
  for await (const chunk of response.body) {
    if ((length += chunk.byteLength) > 512 * 1024) throw new Error('Response too large.');
    pieces.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(pieces).toString('utf8'));
  const date = data?.events?.find((e) => e.eventAction === 'registration')?.eventDate;
  const at = Date.parse(date);
  if (String(data?.ldhName).toLowerCase().replace(/\.$/, '') !== target.domain || !Number.isFinite(at) || at > Date.now() || at < 0) throw new Error('No matching registration date.');
  return at;
}

/** Local, memory-only cache of approved lookups, cleared with the rest of the checks. */
class Dates {
  constructor() {
    this.cache = new Map();
  }
  add(host, at) {
    const domain = registry(host)?.domain;
    if (!domain) return;
    this.cache.set(domain, { at, expires: Date.now() + DAY });
    if (this.cache.size > 100) this.cache.delete(this.cache.keys().next().value);
  }
  age(host) {
    const entry = this.cache.get(registry(host)?.domain);
    return entry && entry.expires > Date.now() ? Math.max(0, Math.floor((Date.now() - entry.at) / DAY)) : null;
  }
  clear() { this.cache.clear(); }
}
module.exports = { registry, lookup, Dates };
