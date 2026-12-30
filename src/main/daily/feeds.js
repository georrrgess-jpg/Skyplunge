'use strict';
// Public HTTPS pages only: feeds, the page of a site that names its feed, an article where the site allows reading it, one
// picture. The rules of each site are asked first. No cookies, account credentials, redirects of a feed to another site, steps
// down to http or XML entities.
const https = require('node:https');
const dns = require('node:dns');
const sax = require('sax');
const { problem, isNear, siteOf } = require('../web/address');
function address(value, base) {
  let url;
  try { url = new URL(value, base); } catch {}
  if (!url || !String(value || '').trim() || url.protocol !== 'https:' || url.port || url.href.length > 1500 ||
      problem(url.href, { frame: true }) || /[?&](?:access_token|key|token|pass|auth|signature)=/i.test(url.search))
    throw Error('I need a public address that begins with https://, without a password in it.');
  url.hash = '';
  return url.href;
}
function load(url, signal, { most = 1500000, accept = 'application/rss+xml, application/atom+xml, application/xml, text/plain, */*;q=0.1', raw = false } = {}) {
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
      r.on('end',() => resolve({ status:r.statusCode, headers:r.headers, ...(raw ? { bytes:Buffer.concat(chunks) } : { text:Buffer.concat(chunks).toString('utf8') }) }));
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
const ENTITIES = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', mdash:'—', ndash:'–', hellip:'…', lsquo:'‘', rsquo:'’', ldquo:'“', rdquo:'”', eacute:'é', middot:'·', pound:'£', euro:'€' };
const decoded = (s) => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi,(all,dec,hex,name) => {
  const code = dec ? +dec : hex ? parseInt(hex,16) : 0;
  if (name) return ENTITIES[name.toLowerCase()] ?? ' ';
  return code > 31 && code <= 0x10FFFF ? String.fromCodePoint(code) : ' ';
});
// A feed often has its HTML escaped, so that the entities in it are escaped twice.
const plain = (s,n) => decoded(decoded(s).replace(/<(?:script|style)\b[\s\S]*?<\/(?:script|style)>/gi,' ').replace(/<[^>]{0,2000}>/g,' ')).replace(/<[^>]{0,200}>/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const IMAGE = /\.(?:jpe?g|png|webp)(?:$|[?&])/i;
/** The largest picture that a feed gives with an entry. Those of one pixel only count the readers. */
function pictureOf(list, summary, base) {
  const inside = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']{8,1400})["'][^>]*>/i.exec(decoded(summary));
  const all = [...list];
  if (inside && !/(?:width|height)\s*=\s*["']?1["'\s>]/i.test(inside[0])) all.push({ url:decoded(inside[1]), width:0 });
  for (const x of all.sort((a,b) => (b.width || 1)-(a.width || 1))) try { return address(x.url,base); } catch {}
  return '';
}
function parse(xml, url) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported document.');
  const parser = sax.parser(true,{ trim:false }), items = [], stack = [];
  let row, field;
  parser.onopentag = (node) => {
    if (stack.length > 64) throw Error('Too many nested tags.');
    const name = node.name.toLowerCase().split(':').at(-1);
    stack.push(name);
    if (!row && ['entry','item'].includes(name)) row = { depth:stack.length, pictures:[] };
    if (row && (name === 'thumbnail' || (['content','enclosure'].includes(name) && node.attributes.url))) {
      const { url:at, type = '', medium = '', width } = node.attributes;
      if (at && (name === 'thumbnail' || /^image\//i.test(type) || medium === 'image' || IMAGE.test(at)) && row.pictures.length < 12) row.pictures.push({ url:at, width:Number(width) || 0 });
    }
    if (!row || stack.length !== row.depth + 1) return;
    field = name;
    if (name === 'link' && node.attributes.href && (!node.attributes.rel || (node.attributes.rel === 'alternate' && !row.link))) row.link = node.attributes.href;
  };
  parser.ontext = parser.oncdata = (s) => {
    if (field && row && ['title','description','summary','content','encoded','link','published','updated','pubdate','date','guid'].includes(field))
      row[field] = ((row[field] || '') + s).slice(0,field === 'encoded' || field === 'content' ? 24000 : 6000);
  };
  parser.onclosetag = () => {
    if (row && stack.length === row.depth) {
      row.link ||= /^https:/.test(row.guid?.trim() || '') ? row.guid : '';
      if (row.title && row.link && items.length < 30) {
        try {
          const link = address(decoded(row.link.trim()),url);
          const title = plain(row.title,140);
          const date = Date.parse(row.pubdate || row.published || row.updated || row.date);
          if (title && (!date || date > Date.now()-14*86400000)) items.push({ title, link, source:new URL(url).hostname,
            summary: plain(row.description || row.summary || row.encoded || row.content || '',460), date:date || 0,
            ...full(plain(row.encoded || row.content || row.description || '',9000)), ...seen(pictureOf(row.pictures,row.encoded || row.content || row.description || row.summary || '',url)) });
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
// Some feeds carry the whole article. Then nobody has to ask the site for the page.
const full = (text) => (text.split(' ').length >= 120 ? { text } : {}), seen = (picture) => (picture ? { picture } : {});
/** What the feed calls itself. */
function nameOf(xml) {
  const title = /<title[^>]*>\s*(?:<!\[CDATA\[)?([^<\]]{1,200})/i.exec(String(xml).split(/<(?:item|entry)\b/i)[0]);
  return title ? plain(title[1],80) : '';
}
const MOVED = [301,302,303,307,308];
/** Rules often live at www, or the other way round. Each step is a public https address again, and after five there are none. */
async function rulesOf(origin, signal, get) {
  let at = origin + '/robots.txt';
  for (let i=0;i<6;i++) {
    const r = await get(at,signal);
    if (MOVED.includes(r.status)) { at = address(r.headers?.location,at); continue; }
    if (r.status === 200 && !/<(?:!doctype\s+html|html|head|body)\b/i.test(r.text)) return r.text;
    if ([404,410].includes(r.status)) return '';
    break;
  }
  throw Error('Site rules unavailable.');
}
/** May this path be read? The rules are asked once for each site and visit. */
function gate(signal, get) {
  const rules = new Map();
  return async (at) => {
    if (!rules.has(at.origin)) rules.set(at.origin,rulesOf(at.origin,signal,get));
    const text = await rules.get(at.origin), path = at.pathname + at.search;
    let open = path;
    try { open = decodeURIComponent(path); } catch {}
    return allowed(text,path) && allowed(text,open);
  };
}
const CLOSED = /\b(?:none|noindex|nosnippet|noai)\b/i;
/** One page of a site, where the site allows it. It may move on to another address, whose rules count too. */
async function visit(url, signal, get, options, may = gate(signal,get)) {
  let at = new URL(address(url));
  for (let i=0;i<4;i++) {
    if (!(await may(at))) throw Error('Site opted out.');
    const r = await get(at.href,signal,options);
    // address() refuses what is not https or not public, and load() looks at the number behind the name before it connects.
    if (MOVED.includes(r.status)) { at = new URL(address(r.headers?.location,at)); continue; }
    if (r.status !== 200 || CLOSED.test(r.headers?.['x-robots-tag'] || '')) throw Error('Page unavailable.');
    return { ...r, url:at.href };
  }
  throw Error('Too many redirects.');
}
const attribute = (tag, name) => decoded(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i').exec(tag)?.slice(1).find((x) => x !== undefined) || '');
/** The feeds that a page names in its head, without those of its comments. */
function feedsIn(html, url) {
  const out = [];
  for (const tag of String(html).match(/<link\b[^>]{0,2000}>/gi) || []) {
    if (!/\balternate\b/i.test(attribute(tag,'rel')) || !/^application\/(?:rss|atom)\+xml/i.test(attribute(tag,'type'))) continue;
    if (/comments?\b/i.test(attribute(tag,'title') + ' ' + attribute(tag,'href'))) continue;
    try { out.push(address(attribute(tag,'href'),url)); } catch {}
  }
  return [...new Set(out)].slice(0,4);
}
/** Finds the feed of a site from its address, or from its name alone. @returns { url, name } */
async function discover(text, signal, get = load) {
  const said = String(text || '').trim().slice(0,300);
  // "The Daily Gazette" is most often dailygazette.com, and the feed's own name tells them whether it was.
  const place = /^https:\/\//i.test(said) ? said : /^http:\/\//i.test(said) ? said.replace(/^http/i,'https') : /^[^\s/]+\.[a-z]{2,}(?:\/|$)/i.test(said) ? 'https://' + said : 'https://' + said.toLowerCase().replace(/^the /,'').replace(/[^a-z0-9]/g,'') + '.com/';
  const may = gate(signal,get), html = { accept:'text/html,application/xhtml+xml,application/rss+xml;q=0.9,*/*;q=0.5' };
  if (place === 'https://.com/') throw Error('Type the name of a site or its address.');
  const start = address(place), www = new URL(start);
  www.hostname = www.hostname.split('.').length === 2 ? 'www.' + www.hostname : www.hostname;
  let page, wrong;
  for (const at of new Set([start,www.href])) {
    try { page = await visit(at,signal,get,html,may); break; } catch (e) { wrong = e; }
  }
  if (!page) throw Error(wrong?.message === 'Site opted out.' ? 'That site doesn’t allow this.' : `I can’t reach ${new URL(start).hostname}. Check the name, or paste its address.`);
  const read = async (url,done) => {
    const r = done || await visit(url,signal,get,undefined,may), items = parse(r.text,r.url);
    if (!items.length) throw Error('Empty.');
    return { url:r.url, name:nameOf(r.text) || new URL(r.url).hostname.replace(/^www\./,'') };
  };
  if (/<(?:rss|feed|rdf:RDF)\b/i.test(page.text.slice(0,2000))) try { return await read(page.url,page); } catch {}
  const root = new URL(page.url).origin, guesses = ['/feed/','/rss.xml','/rss','/feed.xml'].map((x) => root + x), named = feedsIn(page.text,page.url);
  for (const url of [...named,...guesses]) try { return await read(url); } catch (e) { if (signal?.aborted) throw e; }
  throw Error(`${new URL(page.url).hostname.replace(/^www\./,'')} has no feed that I can read. Try another site.`);
}
/** What an article says, from the page itself: only where the site allows it and nobody has to pay. '' otherwise. */
function articleOf(html) {
  const page = String(html).slice(0,3e6);
  for (const tag of page.match(/<meta\b[^>]{0,600}>/gi) || []) if (/^(?:robots|skyplungepaper)$/i.test(attribute(tag,'name')) && CLOSED.test(attribute(tag,'content'))) return '';
  if (/"isAccessibleForFree"\s*:\s*"?false/i.test(page)) return '';
  const body = [];
  for (const [,json] of page.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const all = [JSON.parse(json)].flat().flatMap((x) => [x,...(x?.['@graph'] || [])]);
      const text = all.find((x) => typeof x?.articleBody === 'string')?.articleBody;
      if (text) body.push(plain(text,9000));
    } catch {}
  }
  const bare = page.replace(/<(script|style|noscript|svg|nav|aside|footer|header|form|figure|template)\b[\s\S]*?<\/\1>/gi,' ');
  const inner = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(bare)?.[1] || /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(bare)?.[1] || '';
  const lines = (inner.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || []).map((p) => plain(p,2000)).filter((p) => p.split(' ').length > 7 && !/\b(?:newsletter|subscribe|sign up|cookies|all rights reserved)\b/i.test(p));
  body.push(lines.join(' ').slice(0,9000));
  return body.sort((a,b) => b.length-a.length)[0].trim();
}
async function article(url, signal, get = load) {
  const r = await visit(url,signal,get,{ most:3e6, accept:'text/html,application/xhtml+xml;q=0.9' });
  return articleOf(r.text);
}
const KINDS = [['image/jpeg',[0xff,0xd8,0xff]],['image/png',[0x89,0x50,0x4e,0x47]],['image/webp',[0x52,0x49,0x46,0x46]]];
/** One picture. What it is, is read from its first bytes and not believed from its name. @returns { type, bytes } */
async function picture(url, signal, get = load) {
  const { bytes } = await visit(url,signal,get,{ most:6e6, accept:'image/webp,image/jpeg,image/png', raw:true });
  const type = KINDS.find(([,first]) => first.every((b,i) => bytes?.[i] === b))?.[0];
  if (!type || (type === 'image/webp' && bytes.toString('latin1',8,12) !== 'WEBP')) throw Error('No picture.');
  return { type, bytes };
}
async function collect(feed, signal, get = load) {
  const first = address(feed), may = gate(signal,get);
  // A feed may move within its site, from example.org to www.example.org. Another site is another choice, and theirs.
  const within = async (at) => {
    if (siteOf(at.href) !== siteOf(first)) throw Error('Choose the new feed address directly.');
    return may(at);
  };
  const r = await visit(first,signal,get,undefined,within), url = new URL(r.url);
  if (/<(?:(?:\w+):)?(?:robots|rights)\b[^>]*>[^<]*(?:noai|nosnippet|do not fetch)/i.test(r.text)) throw Error('Feed unavailable.');
  return parse(r.text,url);
}
module.exports = { gate, visit, load, collect, parse, allowed, address, discover, feedsIn, article, articleOf, picture };
