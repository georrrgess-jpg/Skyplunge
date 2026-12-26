'use strict';
// These checks use the actual destination. No DNS, page fetches, mail clients or model calls.
const { domainToUnicode } = require('node:url');
const { isIP } = require('node:net');

// Common aliases of the same service. Compare at DNS label boundaries, never by substring.
const FAMILIES = [
  ['Microsoft', 'microsoft.com microsoftonline.com live.com office.com office365.com outlook.com hotmail.com onedrive.com microsoft365.com windows.com sharepoint.com xbox.com msn.com skype.com azure.com microsoft.net windows.net onmicrosoft.com microsoftonline.us microsoftonline.cn microsoftonline.de msftauth.net microsoft.us microsoftsupport.com visualstudio.com'],
  ['Google', 'google.com gmail.com googlemail.com g.co youtube.com googleapis.com googleusercontent.com googleadservices.com youtube-nocookie.com google.co.uk google.de google.fr google.ca google.co.in google.com.br google.com.au google.co.jp'],
  ['Apple', 'apple.com icloud.com apple.co appleid.com me.com'],
  ['Amazon', 'amazon.com amazon.co.uk amazon.ca amazon.com.au amazon.de amazon.fr amazon.es amazon.it amazon.co.jp amazon.in amazon.com.br amazon.com.mx amazonaws.com amazonpay.com audible.com aws.amazon.com primevideo.com'],
  ['PayPal', 'paypal.com paypal.me paypal.co.uk paypalobjects.com venmo.com'],
  ['Meta', 'facebook.com fb.com facebookmail.com meta.com instagram.com mail.instagram.com whatsapp.com whatsapp.net messenger.com'],
  ['Netflix', 'netflix.com netflix.net'], ['Disney+', 'disneyplus.com disney.com disney.go.com go.com'],
  ['LinkedIn', 'linkedin.com lnkd.in'], ['GitHub', 'github.com githubusercontent.com'], ['Dropbox', 'dropbox.com'],
  ['Adobe', 'adobe.com adobe.net adobe.io acrobat.com'], ['DocuSign', 'docusign.com docusign.net'],
  ['Yahoo', 'yahoo.com yahoo.co.jp yahoo.co.uk yahoo.fr yahoo.de yahoo.ca aol.com'],
  ['Spotify', 'spotify.com'], ['Discord', 'discord.com discordapp.com discord.gg'], ['Steam', 'steampowered.com steamcommunity.com steamstatic.com'],
  ['Roblox', 'roblox.com'], ['Epic Games', 'epicgames.com'], ['TikTok', 'tiktok.com'], ['X', 'twitter.com x.com'],
  ['Coinbase', 'coinbase.com'], ['Binance', 'binance.com binance.us'], ['MetaMask', 'metamask.io'], ['Ledger', 'ledger.com'],
  ['Wells Fargo', 'wellsfargo.com'], ['Bank of America', 'bankofamerica.com bofa.com'], ['Chase', 'chase.com jpmorganchase.com jpmorgan.com'],
  ['Capital One', 'capitalone.com capitalone.co.uk'], ['American Express', 'americanexpress.com amex.com'], ['Santander', 'santander.com santander.co.uk santanderbank.com santander.com.br santander.es'],
  ['HSBC', 'hsbc.com hsbc.co.uk hsbc.com.hk hsbc.ca'], ['Citibank', 'citibank.com citi.com'], ['Barclays', 'barclays.co.uk barclays.com'],
  ['USPS', 'usps.com usps.gov'], ['UPS', 'ups.com'], ['FedEx', 'fedex.com'], ['DHL', 'dhl.com dhl.de dhl.co.uk'],
  ['Royal Mail', 'royalmail.com'], ['Canada Post', 'canadapost.ca canadapost-postescanada.ca'], ['Australia Post', 'auspost.com.au'],
  ['eBay', 'ebay.com ebay.co.uk ebay.de ebay.ca ebay.com.au'], ['Walmart', 'walmart.com walmart.ca'], ['Costco', 'costco.com costco.ca'],
  ['Shopify', 'shopify.com shop.app'], ['Stripe', 'stripe.com'], ['Cash App', 'cash.app'], ['Zelle', 'zellepay.com'],
  ['OpenAI', 'openai.com chatgpt.com'], ['Zoom', 'zoom.us zoom.com'], ['Booking.com', 'booking.com'], ['Airbnb', 'airbnb.com'],
  ['AT&T', 'att.com att.net'], ['Verizon', 'verizon.com verizon.net'], ['Comcast', 'comcast.com comcast.net xfinity.com'],
  ['IRS', 'irs.gov'], ['Social Security', 'ssa.gov'], ['Intuit', 'intuit.com turbotax.com'], ['McAfee', 'mcafee.com'], ['Norton', 'norton.com nortonlifelock.com'],
].map(([brand, domains]) => ({ brand, domains: domains.split(' ') }));
const under = (host, name) => host === name || host.endsWith('.' + name);
const belongs = (host, group) => group.domains.some((name) => under(host, name));
const aliases = new Map();
for (const g of FAMILIES) for (const domain of g.domains) {
  const a = domain.split('.')[0];
  if (a.length >= 4 && !['live', 'windows', 'prime', 'mail', 'shop', 'office', 'azure', 'ledger', 'chase', 'audible', 'steamstatic'].includes(a)) aliases.set(a, g);
}
for (const [name, label] of [['appleid', 'Apple'], ['office365', 'Microsoft'], ['onedrive', 'Microsoft'], ['steam', 'Steam'], ['chase', 'Chase'], ['ledger', 'Ledger'], ['usps', 'USPS']]) aliases.set(name, FAMILIES.find((g) => g.brand === label));
const fold = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('rn', 'm').replace(/[аα]/g, 'a').replace(/[еε]/g, 'e').replace(/[оο0]/g, 'o').replace(/[рρ]/g, 'p').replace(/[іι1ӏl]/g, 'i').replace(/[уγ]/g, 'y').replace(/[сϲ]/g, 'c').replace(/ѕ/g, 's').replace(/[хχ]/g, 'x').replace(/ԁ/g, 'd').replace(/ɡ/g, 'g');
const lookalikes = [...aliases].map(([name, group]) => ({ name, key: fold(name), group }));
const PAGES = /(?:^|\.)(?:github\.io|pages\.dev|workers\.dev|netlify\.app|vercel\.app|weebly\.com|weeblysite\.com|webflow\.io|cloudfront\.net|azurewebsites\.net|azurestaticapps\.net|blob\.core\.windows\.net|amazonaws\.com|web\.app|firebaseapp\.com|appspot\.com|onrender\.com|weebly\.site|wixsite\.com|godaddysites\.com|square\.site|glitch\.me|mystrikingly\.com|blogspot\.com|sites\.google\.com|forms\.gle|forms\.office\.com|forms\.cloud\.microsoft|docs\.google\.com|sharepoint\.com|ngrok-free\.app|duckdns\.org|ddns\.net|no-ip\.org|replit\.app|surge\.sh|myshopify\.com|framer\.app|r2\.dev)$/;
const COUNTRY = /^(?:ac|co|com|net|org|gov|edu|or|ne|id|go|gob|nom|asn|firm|gen|ind|sch|mil)$/;
const AUTH = /(?:sign[ -]?in|log[ -]?(?:in|on)|pass(?:word|code)|verif(?:y|ication)|validate|secure|billing|suspend|unusual activity|confirm|account (?:access|locked)|update (?:your|my) account|pay(?:ment| now)|refund|wallet|support|download|activate)/i;
const LURE = /(?:verif(?:y|ication)|auth(?:orize|entication)?|sign[io]n|login|logon|security|secure|password|suspend|unlock|approve|account|billing|reactivate|signin|validate|confirm|protect|wallet|payment|customer|service|refund|support|reward|shipping|delivery|parcel|updated?|tracking|recovery|notice|download|claim|helpdesk|webmail|relogin|redirect|connect|redeliver|authenticate|restore|alert|limited|bonus|online|banking)/i;
const URGENT = /\b(?:urgent(?:ly)?|immediately|final (?:notice|warning)|within \d+ (?:hours?|minutes?)|act now|right away|about to expire|suspend(?:ed)?|account (?:has been |is )?(?:locked|blocked)|unusual activity)\b/i;
const HOSTED_SUPPORT = /(?:^|\.)(?:anydesk\.com|teamviewer\.com|remotedesktop\.google\.com|splashtop\.com|logmein\.com|rustdesk\.com|screenconnect\.com|zoho\.com)$/;
const SHORT = /^(?:www\.)?(?:bit\.ly|tinyurl\.com|t\.co|lnkd\.in|is\.gd|tiny\.cc|rebrand\.ly|cutt\.ly|shorturl\.at|rb\.gy|ow\.ly|buff\.ly|s\.id|u\.to|urlz\.fr|t\.ly)$/;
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

// One insertion, omission, substitution or adjacent swap. Avoid allocating an edit matrix on every navigation.
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) ||
    a[i] === b[i + 1] && b[i] === a[i + 1] && a.slice(i + 2) === b.slice(i + 2);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}
function familyOf(s) {
  const first = limited(s, 100).toLowerCase().replace(/^(?:welcome to |sign in (?:to )?|log in (?:to )?|my |the )/i, '');
  if (/^(?:continue|sign in|log in|pay) (?:with|using) /.test(first)) return null;
  for (const g of FAMILIES) {
    const key = g.brand.toLowerCase();
    if (key !== 'x' && first.startsWith(key) && !/[a-z0-9]/.test(first[key.length] || '')) return g;
  }
  return aliases.get(first.split(/[^a-z0-9]/)[0]);
}
function mailbox(value) {
  const full = limited(typeof value === 'string' ? value : value?.address, 340);
  const address = (/<([^<>@ ]+@[^<>@ ]+)>/.exec(full)?.[1] || full);
  const m = /^([^<>@\s]{1,64})@([a-z0-9\p{L}.-]+)$/iu.exec(address);
  const dest = m && parse(m[2]);
  return dest && { ...dest, address: `${m[1]}@${dest.host}`, name: limited(value?.name || (full !== address ? full.split('<')[0] : ''), 120) };
}
const flag = (weight, reason) => ({ weight, reason });
const compact = (s) => s.replace(/[^a-z0-9]/g, '');
function assess(dest, { asked, brand, ageDays, card, password, download, mail, reply }) {
  const { host, site: base, u } = dest;
  const hosted = PAGES.test(host), family = FAMILIES.find((g) => belongs(host, g));
  const labels = domainToUnicode(host).toLowerCase().split('.'), core = domainToUnicode(base).split('.')[0] || '';
  const extra = labels.slice(0, -base.split('.').length), form = password || card;
  const flags = [];
  const hit = (weight, reason) => flags.push(flag(weight, reason));
  if (u.username || u.password) hit(6, 'Text before the @ sign conceals the destination.');
  if (!mail && u.protocol === 'http:' && form) hit(6, 'This page asks for private details over an unencrypted connection.');
  if (isIP(host) && (asked || mail)) hit(form ? 5 : 3, 'This request uses a numeric address instead of a site name.');
  if (Number.isFinite(ageDays) && ageDays >= 0 && ageDays < 30) hit(ageDays < 7 && form ? 5 : 2, 'The domain was registered less than a month ago.');
  if (brand && !belongs(host, brand) && !reply && (!family || hosted || form || mail)) hit(asked ? 5 : 2, `The claimed ${brand.brand} name does not match this address.`);
  if (!family || hosted) {
    const path = u.pathname.slice(0, 512), words = compact(host), k = fold(core);
    // A subdomain can spell a complete well-known address even when a different site owns it.
    const pretend = FAMILIES.find((g) => g.domains.some((d) => !under(host, d) && ('.' + host + '.').includes('.' + d + '.')));
    if (pretend) hit(6, `A ${pretend.brand} address is embedded in a different site’s name.`);
    for (const { key, name, group } of lookalikes) {
      if (belongs(host, group)) continue;
      const disguised = k === key && core !== name;
      const typo = name.length >= 5 && near(k, key) && core !== name && !['mail', 'login', 'docs', 'admin', 'cloud', 'store'].includes(core);
      if (disguised || typo && (asked || mail || base.endsWith('.com') || name.length >= 6)) {
        hit(asked || disguised ? 5 : 2, `The spelling of this address closely resembles ${group.brand}.`);
        break;
      }
      if ((core === name && asked) || (words.includes(name) && (LURE.test(host.replace(name, '')) || extra.includes(name) && asked))) {
        hit(asked ? 5 : 3, `This address uses the ${group.brand} name on another domain.`);
        break;
      }
    }
    if (hosted && form) hit(3, 'A page on a shared hosting service asks for private details.');
    if (SHORT.test(host) && (asked || mail)) hit(2, 'This short link conceals the destination.');
    if (/^(?:.*\.)?xn--/.test(host) && /[a-z][а-яёα-ω]|[а-яёα-ω][a-z]/i.test(labels.join('.'))) hit(3, 'This address mixes similar-looking letters from different alphabets.');
    if (!mail && download && /\.(?:scr|ps1|cmd|bat|vbs|js|hta|lnk|msi|exe)(?:$|\/)/i.test(path)) hit(2, 'This download can run a program.');
    if (asked && !family && LURE.test(host) && (extra.length >= 3 || core.split('-').length >= 3 || /\d{4}/.test(core) || /\.(?:zip|top|click|buzz|icu|cfd|sbs|monster|quest|xin|cam|lol|cyou|cc|xyz|shop|live|site|online|help|support|info|work|bond|vip|fit)$/.test(host))) hit(3, 'This unusual address combines a request for action with a hard-to-check domain name.');
    if (form && !family && (core.length > 28 || /(?:[a-z]+\d+){4}/i.test(core) || extra.length >= 4 || /^[a-f0-9]{13,}$/.test(core))) hit(2, 'The address asking for private details is unusually difficult to identify.');
    if (u.protocol === 'http:' && !mail && asked && !form) hit(2, 'This request uses an unencrypted connection.');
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
function check(data = {}) {
  const sender = mailbox(data.from), page = parse(data.url), origin = sender || page;
  const text = [limited(data.title, 240), limited(data.subject, 260), limited(data.text, 13000)].join(' ');
  const { gift, remote, secret, urgent } = signals(text);
  const password = !!data.password, card = !!data.card, download = !!data.download;
  const asked = password || card || download || gift || remote || secret || AUTH.test(text);
  const brand = familyOf(data.brand) || familyOf(sender?.name) || (asked && familyOf(data.title));
  const rows = [];
  const add = (dest, flags) => {
    if (!dest || !flags.length) return;
    const score = flags.reduce((sum, f) => sum + f.weight, 0) + (urgent ? 1 : 0);
    const best = flags.reduce((a, b) => a.weight >= b.weight ? a : b);
    rows.push({ level: score >= 5 ? 2 : 1, address: dest.address, reason: best.reason, score });
  };
  if (origin) {
    const input = { asked, brand, password, card, download, mail: !!sender, ageDays: data.ageDays };
    const list = assess(origin, input);
    if (!sender && (card || password) && !list.length) {
      const note = require('./credential').concern(origin, data.title);
      if (note) list.push(flag(2, note));
    }
    if (gift) list.push(flag(7, 'Someone is asking for payment or codes from a gift card.'));
    if (remote && !HOSTED_SUPPORT.test(origin.host)) list.push(flag(sender || urgent ? 6 : 3, 'This request could give someone remote control of your computer.'));
    if (secret) list.push(flag(7, 'Someone is asking you to share a private password or code.'));
    add(origin, list);
    if (sender) {
      const replies = Array.isArray(data.replyTo) ? data.replyTo : [data.replyTo];
      for (const r of replies.slice(0, 10)) {
        const other = mailbox(r);
        if (!other || other.site === sender.site || FAMILIES.some((g) => belongs(other.host, g) && belongs(sender.host, g))) continue;
        add(other, [...assess(other, { mail: true, asked, reply: true }), flag(asked || urgent ? 4 : 2, 'Replies go to a different domain from the sender.')]);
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
      const dest = parse(typeof item === 'string' ? item : item?.href || item?.url);
      if (!dest) continue;
      const label = parse(item?.text || item?.label);
      const link = assess(dest, { asked, mail: true, password, card, download });
      if (label && label.site !== dest.site) link.push(flag(6, 'The text of a link shows a different domain from its destination.'));
      if (sender && asked && brand && !belongs(dest.host, brand) && !belongs(sender.host, brand) && LURE.test(dest.u.pathname)) link.push(flag(4, `A link asking for action goes outside ${brand.brand}.`));
      add(dest, link);
    }
  }
  const winner = rows.sort((a, b) => b.score - a.score)[0];
  return winner ? { level: winner.level, reason: winner.reason, address: winner.address } : { level: 0, reason: 'Nothing found.', address: origin?.address || '' };
}
module.exports = { check, parse, site, signals, mailbox, familyOf };
