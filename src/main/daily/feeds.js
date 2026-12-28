'use strict';
// Only public HTTPS subscriptions selected in the editor. No cookies, account
// credentials, article scraping, cross-site redirects or XML entities.
const https = require('node:https');
const dns = require('node:dns');
const sax = require('sax');
const { problem, isNear } = require('../web/address');
function address(value, base) {
  let url;
  try { url = new URL(value, base); } catch {}
  if (!url || !String(value || '').trim() || url.protocol !== 'https:' || url.port || url.href.length > 1500 ||
      problem(url.href, { frame: true }) || /[?&](?:access_token|key|token|pass|auth|signature)=/i.test(url.search))
    throw Error('Use a public HTTPS feed address without login details.');
  url.hash = '';
  return url.href;
}
function load(url, signal, { most = 1500000, accept = 'application/rss+xml, application/atom+xml, application/xml, text/plain, */*;q=0.1' } = {}) {
  return new Promise((resolve,reject) => {
    const req = https.get(url, { signal, agent: false, family: 4, headers: { 'User-Agent':'SkyplungePaper/1.0', Accept:accept },
      lookup(host, options, callback) {
        dns.lookup(host, { family: 4 }, (err, ip) => {
          if (err || !ip || isNear(ip)) callback(Error('Unavailable feed.'));
          else callback(null,ip,4);
        });
      },
    }, (r) => {
      const chunks = [];
      let size = 0;
      r.on('error',reject);
      r.on('data',(b) => {
        size += b.length;
        if (size > most) r.destroy(Error('Feed too large.'));
        else chunks.push(b);
      });
      r.on('end',() => resolve({ status:r.statusCode, headers:r.headers, text:Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error',reject);
  });
}
// Longest applicable path wins, Allow wins a tie. Avoid regular expressions
// built from server input. A wildcard consumes any number of characters.
function allowed(text, path) {
  const groups = [];
  let group;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const [,key,raw] = m, value = raw.trim();
    if (key.toLowerCase() === 'user-agent') {
      if (!group || group.rules.length) groups.push(group = { agents:[], rules:[] });
      group.agents.push(value.toLowerCase());
    } else if (group) group.rules.push({ rule:value, allow:key.toLowerCase() === 'allow' });
  }
  const applicable = (agent) => groups.filter((g) => g.agents.includes(agent));
  const specific = applicable('skyplungepaper');
  const rules = (specific.length ? specific : applicable('*')).flatMap((g) => g.rules);
  let length = -1, ok = true;
  for (const { rule, allow } of rules) {
    if (!rule || rule.length < length) continue;
    const exact = rule.endsWith('$');
    const parts = (exact ? rule.slice(0,-1) : rule).split('*');
    let at = 0;
    if (!parts.every((piece,i) => {
      const j = exact && i === parts.length-1 ? path.length - piece.length : path.indexOf(piece,at);
      if (j < at || (!i && j !== 0) || !path.startsWith(piece,j)) return false;
      at = j + piece.length;
      return true;
    })) continue;
    if (rule.length > length || allow) { length = rule.length; ok = allow; }
  }
  return ok;
}
const plain = (s,n) => s.replace(/<[^>]{0,800}>/g,' ').replace(/&(?:amp|nbsp|quot|apos|#39);/gi,' ').replace(/\s+/g,' ').trim().slice(0,n);
function parse(xml, url) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported document.');
  const parser = sax.parser(true,{ trim:false }), items = [], stack = [];
  let row, field;
  parser.onopentag = (node) => {
    if (stack.length > 64) throw Error('Too many nested tags.');
    const name = node.name.toLowerCase().split(':').at(-1);
    stack.push(name);
    if (!row && ['entry','item'].includes(name)) row = { depth:stack.length };
    if (!row || stack.length !== row.depth + 1) return;
    field = name;
    if (name === 'link' && node.attributes.href && (!node.attributes.rel || node.attributes.rel === 'alternate')) row.link = node.attributes.href;
  };
  parser.ontext = parser.oncdata = (s) => {
    if (field && row && ['title','description','summary','content','encoded','link','published','updated','pubdate'].includes(field))
      row[field] = ((row[field] || '') + s).slice(0,3500);
  };
  parser.onclosetag = () => {
    if (row && stack.length === row.depth) {
      if (row.title && row.link && items.length < 30) {
        try {
          const link = address(row.link.trim(),url);
          const title = plain(row.title,140);
          const date = Date.parse(row.pubdate || row.published || row.updated);
          if (title && (!date || date > Date.now()-14*86400000)) items.push({ title, link, source:new URL(url).hostname,
            summary: plain(row.description || row.summary || row.encoded || row.content || '',460), date:date || 0 });
        } catch {}
      }
      row = null;
    }
    if (row && stack.length === row.depth+1) field = '';
    stack.pop();
  };
  parser.write(xml).close();
  return items;
}
async function collect(feed, signal, get = load) {
  let url = new URL(address(feed));
  const rule = await get(url.origin + '/robots.txt',signal);
  if (![200,404,410].includes(rule.status) || (rule.status === 200 && /<html/i.test(rule.text))) throw Error('Site rules unavailable.');
  for (let i=0;i<3;i++) {
    const path = url.pathname + url.search;
    if (rule.status === 200 && (!allowed(rule.text,path) || !allowed(rule.text,decodeURIComponent(path)))) throw Error('Site opted out.');
    const r = await get(url.href,signal);
    if ([301,302,303,307,308].includes(r.status)) {
      const next = new URL(address(r.headers.location,url));
      if (next.origin !== url.origin) throw Error('Choose the new feed address directly.');
      url = next;
      continue;
    }
    if (r.status !== 200 || /\b(?:none|noindex|nosnippet|noai)\b/i.test(r.headers['x-robots-tag'] || '') || /<(?:(?:\w+):)?(?:robots|rights)\b[^>]*>[^<]*(?:noai|nosnippet|do not fetch)/i.test(r.text)) throw Error('Feed unavailable.');
    return parse(r.text,url);
  }
  throw Error('Too many redirects.');
}
module.exports = { load, collect, parse, allowed, address };
