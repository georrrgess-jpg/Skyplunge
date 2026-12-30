'use strict';
// Where the background browser may go: public web pages, and nothing on this
// PC or in this home. A page could otherwise have it open the router, a printer
// or a program that listens on this computer.
const net = require('net');

const NEAR = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) NEAR.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) NEAR.addSubnet(ip, bits, 'ipv6');
// All that begins with noughts is kept back for this PC and for old addresses written anew: no public page lives there.
// A list of its own, as the one above would take every old address for one of these.
const NOUGHTS = new net.BlockList();
NOUGHTS.addSubnet('::', 8, 'ipv6');

/** @param ip as text, without brackets */
function isNear(ip) {
  const inner = /^(?:::ffff:|64:ff9b::)(.+)$/i.exec(ip)?.[1]; // an old address in the new way of writing
  if (inner) {
    if (net.isIPv4(inner)) return NEAR.check(inner, 'ipv4');
    const [a, b] = inner.split(':').map((h) => parseInt(h, 16));
    return b === undefined || NEAR.check([a >> 8, a & 255, b >> 8, b & 255].join('.'), 'ipv4');
  }
  return net.isIPv4(ip) ? NEAR.check(ip, 'ipv4') : net.isIPv6(ip) ? NEAR.check(ip, 'ipv6') || NOUGHTS.check(ip, 'ipv6') : false;
}

const LOCAL = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|home\.arpa|localdomain)$/i;

/** What the words of an address say already. @returns '' when it is fine, or why not */
function problem(url, { frame = false } = {}) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'that is no web address';
  }
  if (!frame && ['data:', 'blob:', 'about:'].includes(u.protocol)) return ''; // made by the page itself, and part of it
  if (!['http:', 'https:', ...(frame ? [] : ['ws:', 'wss:'])].includes(u.protocol)) return 'only web pages can be opened here';
  if (u.username || u.password) return 'addresses with a name and password in them are not opened';
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isNear(host) || LOCAL.test(host) || (!host.includes('.') && !net.isIP(host))) return 'that is an address on this PC or network, which this browser stays out of';
  return '';
}

const AGAIN_MS = 1000; // a page asks for a hundred things of one host at once
const RETRY_MS = 300;

/**
 * The same with the name looked up, as a public name can stand for a private address. The browser looks names up in the same
 * place as `resolve` and remembers them there. An answer is not kept here for long: a name that stood for a public address
 * a minute ago may stand for the router by now.
 * @param resolve (host) => addresses
 * @param proxied (url) => whether a proxy fetches it. Then names are its business, and this PC may not be able to look them up.
 * @param online () => whether there is a network at all, for the words only
 */
class Gate {
  constructor({ resolve, proxied = () => false, online = () => true, allow = [], now = Date.now, wait = RETRY_MS }) {
    Object.assign(this, { resolve, proxied, online, allow: new Set(allow), now, wait });
    this.known = new Map();
  }

  /** @returns '' or why not; sometimes a promise of it */
  check(url, options) {
    if (this.allow.size && URL.canParse(url) && this.allow.has(new URL(url).host)) return ''; // only in tests
    const why = problem(url, options);
    if (why || /^(?:data|blob|about):/.test(url)) return why;
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host)) return '';
    const known = this.known.get(host);
    if (known && this.now() - known.at < AGAIN_MS) return known.why;
    const entry = { at: this.now(), why: this.look(host, url) };
    if (this.known.size > 2000) this.known.clear();
    this.known.set(host, entry);
    entry.why.then((why) => Object.assign(entry, { why, at: this.now() }));
    return entry.why;
  }

  /** A name that cannot be looked up is not let through: the next moment it could stand for something at home. */
  async look(host, url) {
    let ips = [], trouble = '';
    for (let tries = 0; tries < 2 && !ips.length; tries++) {
      if (tries) await new Promise((done) => setTimeout(done, this.wait));
      try {
        ips = await this.resolve(host);
      } catch (e) {
        trouble = String(e?.message || e);
        if (await Promise.resolve(url).then(this.proxied).catch(() => false)) return '';
      }
    }
    if (ips.length) return ips.some(isNear) ? 'that name stands for an address on this PC or network' : '';
    return /INTERNET_DISCONNECTED/.test(trouble) || !this.online() ? 'there is no connection to the internet' : 'there is no such site';
  }
}

/** The part of a host that belongs to one owner, as far as that can be told without a list. */
function siteOf(url) {
  const host = (/^https?:/.test(url) && URL.canParse(url) ? new URL(url).hostname : String(url).replace(/:\d+$/, '')).replace(/^www\./, '');
  if (net.isIP(host.replace(/^\[|\]$/g, ''))) return host;
  const parts = host.split('.');
  return parts.slice(parts.length > 2 && parts.at(-1).length === 2 && parts.at(-2).length <= 3 ? -3 : -2).join('.');
}

/** Where a link of a search engine really leads, which packs the address into one of its own to count the press. */
function unwrap(url) {
  if (!/^https?:\/\/(?:www\.)?(?:bing\.com\/ck\/|(?:html\.)?duckduckgo\.com\/l\/|google\.[a-z.]{2,6}\/url\?)/i.test(url || '')) return url;
  const q = new URL(url).searchParams, packed = q.get('u') || '';
  let to = q.get('uddg') || q.get('q') || q.get('url') || '';
  if (/^a1/.test(packed)) to = Buffer.from(packed.slice(2), 'base64url').toString('utf8');
  return /^https?:\/\/[^\s"<>]+$/.test(to) && URL.canParse(to) ? to : url;
}

module.exports = { problem, isNear, Gate, siteOf, unwrap };
