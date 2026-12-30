'use strict';
// These checks use the actual destination. No DNS, page fetches, mail clients or model calls.
const { isIP } = require('node:net');
const { FAMILIES, PLAIN, names: aliases, belongs } = require('./brands');
const { address, split } = require('./address');

const COUNTRY = /^(?:ac|co|com|net|org|gov|edu|or|ne|id|go|gob|nom|asn|firm|gen|ind|sch|mil)$/;
const AUTH = /(?:sign[ -]?in|log[ -]?(?:in|on)|pass(?:word|code)|verif(?:y|ication)|validate|secure|billing|suspend|unusual activity|confirm|account (?:access|locked)|update (?:your|my) account|pay(?:ment| now)|refund|wallet|support|download|activate)/i;
const LURE = /(?:verif(?:y|ication)|auth(?:orize|entication)?|sign[io]n|login|logon|security|secure|password|suspend|unlock|approve|account|billing|reactivate|signin|validate|confirm|protect|wallet|payment|customer|service|refund|support|reward|shipping|delivery|parcel|updated?|tracking|recovery|notice|download|claim|helpdesk|webmail|relogin|redirect|connect|redeliver|authenticate|restore|alert|limited|bonus|online|banking)/i;
const URGENT = /\b(?:urgent(?:ly)?|immediately|final (?:notice|warning)|within \d+ (?:hours?|minutes?)|act now|right away|about to expire|suspend(?:ed)?|account (?:has been |is )?(?:locked|blocked)|unusual activity)\b/i;
const HOSTED_SUPPORT = /(?:^|\.)(?:anydesk\.com|teamviewer\.com|remotedesktop\.google\.com|splashtop\.com|logmein\.com|rustdesk\.com|screenconnect\.com|zoho\.com)$/;
const SHORT = /^(?:www\.)?(?:bit\.ly|tinyurl\.com|t\.co|lnkd\.in|is\.gd|v\.gd|tiny\.cc|tiny\.one|rebrand\.ly|cutt\.ly|shorturl\.at|shorturl\.asia|rb\.gy|ow\.ly|buff\.ly|s\.id|u\.to|urlz\.fr|t\.ly|goo\.gl|goo\.su|dub\.sh|dub\.co|bit\.do|bl\.ink|clck\.ru|vk\.cc|n9\.cl|adf\.ly|soo\.gd|shorte\.st|short\.gy|kutt\.it|kutt\.to|snip\.ly|t2m\.io|qrco\.de|qr\.link|me-qr\.com|l1nq\.com|linktw\.in|surl\.li|lnk\.ink|x\.gd)$/;
// Pages of well-known companies that only pass a visitor on, and the part of the address that says where to. Asking
// "is this real?" about such a link asks about the place behind it.
const DOORS = [
  [/^(?:www\.)?google\.[a-z.]{2,6}$/, /^\/url$/, ['q', 'url']], [/^(?:www\.)?youtube\.com$/, /^\/redirect$/, ['q']], [/^(?:www\.)?linkedin\.com$/, /^\/(?:redir\/redirect|safety\/go)\/?$/, ['url']],
  [/^lm?\.(?:facebook|instagram|messenger)\.com$/, /^\/l?(?:\.php)?$/, ['u']], [/^(?:www\.)?steamcommunity\.com$/, /^\/linkfilter\/?$/, ['url', 'u']], [/^slack-redir\.net$/, /^\/link$/, ['url']],
  [/(?:^|\.)safelinks\.protection\.outlook\.com$/, /^\//, ['url']], [/^(?:www\.)?(?:duckduckgo\.com)$/, /^\/l\/?$/, ['uddg']], [/^t\.umblr\.com$/, /^\/redirect$/, ['z']], [/^(?:[\w-]+\.)*doubleclick\.net$/, /^\//, ['adurl', 'url']],
];
/** Where a link leads that goes through one of these doors, or null. */
function beyond({ u, host }) {
  const door = DOORS.find(([names, path]) => names.test(host) && path.test(u.pathname));
  if (door) for (const name of door[2]) { const to = u.searchParams.get(name); if (/^https?:\/\//i.test(to || '')) return parse(to); }
  // "google.com/amp/s/example.org/page" shows somebody else's page.
  const amp = /^(?:www\.)?google\.[a-z.]{2,6}$/.test(host) && /^\/amp\/(?:s\/)?([a-z0-9.-]+\.[a-z]{2,}\/.*)/i.exec(u.pathname);
  return amp ? parse('https://' + amp[1]) : null;
}
// Mail services that count clicks. The link in a newsletter leads through them, and its words name the sender's own site.
const COUNTERS = /(?:^|\.)(?:sendgrid\.net|mailgun\.(?:org|net)|mandrillapp\.com|list-manage\.com|awstrack\.me|sparkpostmail\d?\.com|hubspotlinks\.com|klclick\d?\.com|customeriomail\.com|pstmrk\.it|mailjet\.com|sendibt\d?\.com|createsend\d?\.com|exacttarget\.com|sfmc-content\.com|mlsend\d?\.com|convertkit-mail\d?\.com|intercom-mail\.com|intercom-clicks\.com)$/;
/** Text that opens a page without a website: nobody is behind it, and nothing says who wrote it. */
function strange(value) {
  const start = limited(value, 64);
  if (/^data:(?:image\/(?!svg)|font\/|audio\/|video\/)/i.test(start)) return null;
  return /^(?:(data):(?:[a-z]+\/[\w.+-]+)?[;,]|(blob):(?:https?:|null\/)|(javascript|vbscript):\S)/i.exec(start)?.slice(1).find(Boolean).toLowerCase() || null;
}
const limited = (s, n = 4096) => typeof s === 'string' ? s.slice(0, n).replace(/[\p{Cf}\p{Cc}]/gu, ' ').trim() : '';
function site(host) {
  if (!host || isIP(host)) return host || '';
  const labels = host.split('.');
  return labels.slice(labels.at(-1).length === 2 && COUNTRY.test(labels.at(-2)) ? -3 : -2).join('.');
}
function parse(value) {
  const s = limited(value, 8192);
  if (!s || /^(?!(?:https?):)[a-z][\w+.-]*:(?!\d)/i.test(s)) return null;
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : 'https://' + s.replace(/^\/\//, '')); } catch { return null; }
  const host = u.hostname.replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!/^https?:$/.test(u.protocol) || host.length > 253 || !host || !(isIP(host) || /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host))) return null;
  return { u, host, site: site(host), address: (isIP(host) === 6 ? `[${host}]` : host) + (u.port ? ':' + u.port : '') };
}

// Companies whose name is an ordinary word: "Phantom threads" is not about the wallet.
const WORDS = new Set(['phantom', 'gemini', 'exodus', 'kraken', 'allegro', 'telegram', 'correos', 'evri', 'uphold', 'robinhood', 'raiffeisen', 'temu', 'crypto.com', 'an post']);
const ABOUT = /\b(?:wallet|log|sign|account|exchange|support|verif\w*|secur\w*|bank\w*|app|delivery|parcel)\b/;
const KEPT = new Set(['steam', 'chase', 'ledger', 'apple', 'amazon', 'google', 'github', 'discord', 'stripe', 'zoom', 'booking', 'meta', 'messenger', 'norton', 'disney']);
function familyOf(s) {
  const first = limited(s, 100).toLowerCase().replace(/^(?:welcome to |sign in (?:to )?|log in (?:to )?|my |the )/i, '');
  if (/^(?:continue|sign in|log in|pay) (?:with|using) /.test(first)) return null;
  for (const g of FAMILIES) {
    const key = g.brand.toLowerCase();
    if (key !== 'x' && first.startsWith(key) && !/[a-z0-9]/.test(first[key.length] || '') && (!WORDS.has(key) || ABOUT.test(first.slice(key.length)))) return g;
  }
  const word = first.split(/[^a-z0-9]/)[0];
  return !PLAIN.has(word) || KEPT.has(word) ? aliases.get(word) : undefined;
}
function mailbox(value) {
  const full = limited(typeof value === 'string' ? value : value?.address, 340);
  const address = (/<([^<>@ ]+@[^<>@ ]+)>/.exec(full)?.[1] || full);
  const m = /^([^<>@\s]{1,64})@([a-z0-9\p{L}.-]+)$/iu.exec(address);
  const dest = m && parse(m[2]);
  return dest && { ...dest, address: `${m[1]}@${dest.host}`, name: limited(value?.name || (full !== address ? full.split('<')[0] : ''), 120) };
}
const flag = (weight, reason) => ({ weight, reason });
/** Every reason to doubt one address. What it says by itself is in address.js; here is what the page or mail adds. */
function assess(dest, { asked, brand, ageDays, card, password, signin, seed, download, mail, reply, pasted }) {
  const { host, site: base, u } = dest;
  const family = FAMILIES.find((g) => belongs(host, g)), hosted = !!split(host, base).service;
  // A page that asks for the mail address first asks for the password on the next one.
  const form = !!(password || card || signin || seed), flags = [];
  const hit = (weight, reason) => flags.push(flag(weight, reason));
  if (u.username || u.password) hit(6, `What stands before the @ is only decoration. This leads to ${base}.`);
  if (!mail && u.protocol === 'http:' && (password || card || seed)) hit(6, 'This page asks for private details, but the connection is not encrypted: others can read along.');
  if (isIP(host) && (asked || mail || pasted)) hit(form ? 5 : 3, 'This is only a number instead of a site’s name. Real companies use their name.');
  if (Number.isFinite(ageDays) && ageDays >= 0 && ageDays < 30) hit(ageDays < 7 && form ? 5 : 2, 'This address was registered less than a month ago.');
  if (brand && !belongs(host, brand) && !reply && (!family || hosted || form || mail)) hit(asked ? 5 : 2, `This says it is ${brand.brand}, but the address belongs to someone else.`);
  if (isIP(host)) return flags;
  for (const f of address(dest, { form, asked: asked && !pasted, pasted, mail })) hit(f.weight, f.reason);
  if (SHORT.test(host) && /^\/[^/]+\/?$/.test(u.pathname) && (asked || mail || pasted)) hit(2, 'This is a short link, so it does not show where it leads.');
  if (!family || hosted) {
    if (!mail && download && /\.(?:scr|ps1|cmd|bat|vbs|js|hta|lnk|msi|exe)(?:$|\/)/i.test(u.pathname.slice(0, 512))) hit(2, 'This download can run a program on your PC.');
    if (u.protocol === 'http:' && !mail && asked && !form && !pasted) hit(2, 'This asks you to act, but the connection is not encrypted.');
  }
  return flags;
}

function signals(text) {
  const s = limited(text, 14000).replace(/\b(?:never|do not|don't|won't|will not)\s+(?:ask you to\s+)?(?:send|tell|share|pay|buy|install|download|give|grant|allow|provide)\b[^.!?]{0,90}/gi, '');
  const gift = /\b(?:pay(?:ment)? (?:with|in|using|by|via)|send (?:me|us))\b.{0,40}\bgift ?cards?\b/i.test(s) ||
    /\b(?:buy|purchase|get|pick up)\b.{0,40}\bgift ?cards?\b/i.test(s) &&
    (/\b(?:codes?|pin|numbers?|back of|scratch|send (?:me|us)|urgently|immediately|asap|refund|(?:can|could|would) you|i need you to)\b/i.test(s) || URGENT.test(s)) ||
    /\bgift ?cards?\b.{0,64}\b(?:send|share|tell|read|email|text|give)\b.{0,42}\b(?:codes?|numbers?|pin|photos?|pictures?)\b/i.test(s);
  const remote = /\b(?:download|install|run|open|use|start|allow|enable|grant|give|need|access)\b.{0,60}\b(?:remote (?:control|access|desktop|support)|anydesk|teamviewer|quick assist|ultraviewer|rustdesk|screenconnect|supremo|logmein)\b/i.test(s) ||
    /\b(?:take control of|connect to|access) your (?:computer|pc|device) (?:remotely|now)\b/i.test(s);
  const secret = /\b(?:send|tell|share|give|read|provide|forward)\b.{0,25}\b(?:me|us|your|the)\b.{0,28}\b(?:password|one[ -]?time (?:code|passcode)|verification code|recovery phrase|seed phrase|security code|gift ?card (?:pin|code))\b/i.test(s);
  return { gift, remote, secret, urgent: URGENT.test(s) };
}
// The words that open a wallet. Only the wallet itself may ask for them, and a mail service that uses such words too.
const OWN_WORDS_ASKED = /(?:^|\.)(?:proton\.me|myetherwallet\.com|mycrypto\.com)$/;
const SEED = 'This asks for the secret words of a wallet. Whoever has them has the money. Only ever type them into the wallet’s own app.';
function check(data = {}) {
  const sender = mailbox(data.from), page = parse(data.url), origin = sender || page;
  const text = [limited(data.title, 240), limited(data.subject, 260), limited(data.text, 13000)].join(' ');
  const { gift, remote, secret, urgent } = signals(text);
  const password = !!data.password, card = !!data.card, download = !!data.download;
  const signin = !!data.signin, seed = !!data.seed;
  const asked = password || card || signin || seed || download || gift || remote || secret || AUTH.test(text);
  const brand = familyOf(data.brand) || familyOf(sender?.name) || (asked && familyOf(data.title));
  const rows = [];
  const add = (dest, flags) => {
    if (!dest || !flags.length) return;
    const score = flags.reduce((sum, f) => sum + f.weight, 0) + (urgent ? 1 : 0);
    const best = flags.reduce((a, b) => a.weight >= b.weight ? a : b);
    rows.push({ level: score >= 5 ? 2 : 1, address: dest.address, reason: best.reason, score });
  };
  const kind = !origin && strange(data.url);
  if (kind) {
    if (kind === 'blob' && !password && !card && !signin && !seed) return { level: 0, reason: 'Nothing found.', address: 'blob:' };
    const reason = kind.endsWith('script') ? 'This is not a link but a small program. Do not open it.' : 'This page is not on any website. It was built inside the link, and nothing says who made it.';
    return { level: 2, reason, address: kind + ':' };
  }
  if (origin) {
    const input = { asked, brand, password, card, signin, seed, download, mail: !!sender, ageDays: data.ageDays, pasted: !!data.pasted };
    const list = assess(origin, input);
    if (!sender && (card || password) && !list.length && !FAMILIES.some((g) => belongs(origin.host, g))) {
      const note = require('./credential').concern(origin, data.title);
      if (note) list.push(flag(2, note));
    }
    if (seed && !OWN_WORDS_ASKED.test(origin.host)) list.push(flag(FAMILIES.some((g) => belongs(origin.host, g)) ? 2 : 7, SEED));
    if (gift) list.push(flag(7, 'This wants to be paid in gift cards. Only scammers do.'));
    if (remote && !HOSTED_SUPPORT.test(origin.host)) list.push(flag(sender || urgent ? 6 : 3, 'This would let someone else control your computer.'));
    if (secret) list.push(flag(7, 'This asks for your password or a code. No company ever needs it from you.'));
    add(origin, list);
    const next = !sender && data.pasted && beyond(origin);
    if (next) {
      add(next, assess(next, { pasted: true, asked }));
      if (!rows.length) return { level: 0, reason: 'Nothing found.', address: next.address };
    }
    if (sender) {
      const replies = Array.isArray(data.replyTo) ? data.replyTo : [data.replyTo];
      for (const r of replies.slice(0, 10)) {
        const other = mailbox(r);
        if (!other || other.site === sender.site || FAMILIES.some((g) => belongs(other.host, g) && belongs(sender.host, g))) continue;
        add(other, [...assess(other, { mail: true, asked, reply: true }), flag(asked || urgent ? 4 : 2, `An answer would not go to the sender, but to ${other.site}.`)]);
      }
    }
  }
  if (sender || !page) {
    const links = Array.isArray(data.links) ? data.links.slice(0, 30) : [];
    for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
      if (links.length >= 40) break;
      links.push(match[0].replace(/[),.;!?]+$/, ''));
    }
    for (const item of links) {
      const first = parse(typeof item === 'string' ? item : item?.href || item?.url);
      const dest = first && (beyond(first) || first);
      if (!dest) continue;
      const label = parse(item?.text || item?.label);
      const link = assess(dest, { asked, mail: true, password, card, download });
      const counted = label && COUNTERS.test(dest.host) && label.site === sender?.site;
      if (label && label.site !== dest.site && !counted) link.push(flag(6, `The link says ${label.site}, but it leads to ${dest.site}.`));
      if (sender && asked && brand && !belongs(dest.host, brand) && !belongs(sender.host, brand) && LURE.test(dest.u.pathname)) link.push(flag(4, `This says it is ${brand.brand}, but its link leads to ${dest.site}.`));
      add(dest, link);
    }
  }
  const winner = rows.sort((a, b) => b.score - a.score)[0];
  return winner ? { level: winner.level, reason: winner.reason, address: winner.address } : { level: 0, reason: 'Nothing found.', address: origin?.address || '' };
}
module.exports = { check, strange, beyond, parse, site, signals, mailbox, familyOf };
