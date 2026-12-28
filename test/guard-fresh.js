'use strict';
// Measures Scam guard on two lists of addresses given as text files, one address in each line:
//   node test/guard-fresh.js FAKE.txt [REAL.txt]
// Nothing is opened or looked up. It prints totals only, and no list belongs into this repository. See guard-fresh.md.
const fs = require('fs');
const { createHash } = require('crypto');
const { check, parse } = require('../src/main/guard/check');

const MOST = 200, EACH = 10;
const order = (host) => createHash('sha256').update(`guard-${host}`).digest('hex');
/** One address of each name, ten of an owner at the most, so that one large campaign does not decide the number. */
function sample(file, most = Infinity) {
  const seen = new Set(), owners = new Map(), out = [];
  const all = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((url) => ({ url: url.trim(), dest: parse(url.trim()) })).filter((r) => r.dest);
  for (const { url, dest } of all.sort((a, b) => (order(a.dest.host) < order(b.dest.host) ? -1 : 1))) {
    const n = owners.get(dest.site) || 0;
    if (seen.has(dest.host) || n >= EACH || out.length >= most) continue;
    seen.add(dest.host); owners.set(dest.site, n + 1); out.push(url);
  }
  return out;
}
function score(name, urls, more) {
  const n = [0, 0, 0];
  for (const url of urls) n[check({ url, ...more }).level]++;
  console.log(`${name.padEnd(44)} nothing ${n[0]}, second look ${n[1]}, stop ${n[2]}, of ${urls.length}`);
}
const [fake, real] = process.argv.slice(2);
if (!fake) { console.log('node test/guard-fresh.js FAKE.txt [REAL.txt]'); process.exit(1); }
const safe = (urls) => urls.map((u) => u.replace(/^http:/, 'https:'));
for (const [name, urls] of [['fake', sample(fake, MOST)], real && ['real', sample(real)]].filter(Boolean)) {
  score(`${name}, page with a password box`, urls, { password: true });
  score(`${name}, the same as if all were encrypted`, safe(urls), { password: true });
  score(`${name}, only the link, pasted`, urls, { pasted: true });
}
