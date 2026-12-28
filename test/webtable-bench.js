'use strict';
// How well does he turn lists into tables? node test/webtable-bench.js [--each] [--all] [part of a name]
// The fifty lists of webtable-lists.js, read as in earnest but without the pauses, and without the model.
const { LISTS, serve } = require('./webtable-lists');
const { tabs } = require('./webtable-tab');
const { draft } = require('../src/main/webtable/recipe');
const { ask, collect } = require('../src/main/webtable/run');
const { robots } = require('../src/main/webtable/allowed');

const args = process.argv.slice(2), each = args.includes('--each'), only = args.find((a) => !a.startsWith('--'));
const loose = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const holds = (cell, want) => !want ? !cell : loose(cell) === loose(want) || (loose(cell).includes(loose(want)) && loose(cell).length <= loose(want).length + 16);
const LIKE = { name: /^(?:name|title|article|product|club|team|item|event|course|stop|destination|position|station)/i, price: /^(?:price|fee|rent|cost|amount)/i, town: /^(?:town|place|location|city|venue|group|section|address)/i, phone: /^phone/i, company: /^(?:company|employer|firm)/i, date: /^(?:date|posted|starts?)/i, time: /^(?:time|departure)/i, line: /^line/i, platform: /^platform/i, rank: /^(?:rank|pos|#)/i, points: /^(?:points|pts|score)/i, wins: /^won|^wins/i, author: /^author|^by/i, about: /^(?:description|text)/i, rating: /^rating/i, stock: /^avail/i, brand: /^brand/i, sport: /^group/i, rooms: /^rooms/i, size: /^size/i, year: /^year/i, note: /^(?:note|badge)/i };

async function one(tab, base, site) {
  const url = `${base}/${site.id}`;
  await tab.go(url);
  const found = await ask(tab, { op: 'find' }), out = { site, entries: 0, extra: 0, cells: 0, of: 0, named: 0, names: site.fields.length + site.detail.length, claim: false, how: found.next.how };
  if (!found.lists[0]) return out;
  if (site.detail.length) {
    const link = found.lists[0].columns.find((c) => c.take === 'link')?.samples[0];
    if (link) { await tab.go(link); found.fields = (await ask(tab, { op: 'fields' })).fields; }
  }
  const recipe = draft(found, 0, { fields: true });
  const got = await collect(tab, { recipe, url, rules: robots(''), random: () => 0, wait: (ms) => new Promise((r) => setTimeout(r, ms > 1000 ? 0 : 40)), on: { rows() {}, step() {}, odd: ({ better }) => !!better } }, undefined);
  out.recipe = got.recipe; out.rows = got.rows; out.claim = got.claim?.n === site.n;
  // Which column holds which field: the one that is right most often.
  const fields = [...site.fields, ...site.detail], by = new Map();
  const lead = fields.includes('name') ? 'name' : fields[0], all = new Set(site.rows.map((e) => loose(e[lead]))), at = got.recipe.columns.map((_, i) => got.rows.filter((r, n) => all.has(loose(r.cells[i])) || holds(r.cells[i], site.rows[n]?.[lead] || '\u0000')).length).reduce((a, n, i, l) => (n > l[a] ? i : a), 0);
  const pool = new Map(got.rows.map((r, i) => [`${loose(r.cells[at])}`, r]).reverse());
  const mine = site.rows.map((e, n) => pool.get(loose(e[lead])) || (got.rows[n] && holds(got.rows[n].cells[at], e[lead]) ? got.rows[n] : null));
  out.entries = mine.filter(Boolean).length;
  out.extra = got.rows.length - new Set(mine.filter(Boolean)).size;
  for (const f of fields) {
    const best = got.recipe.columns.map((_, i) => mine.filter((r, n) => r && holds(r.cells[i], site.rows[n][f])).length).reduce((a, n, i) => (n > a.n ? { n, i } : a), { n: 0, i: -1 });
    by.set(f, best.i); out.cells += best.n; out.of += site.n;
    if (best.i >= 0 && best.n > site.n * 0.5 && LIKE[f]?.test(got.recipe.columns[best.i].name)) out.named++;
  }
  return out;
}

(async () => {
  const world = await serve(), chromium = await tabs(), tab = await chromium.open(), results = [], began = Date.now();
  for (const site of LISTS.filter((l) => !only || l.title.includes(only) || l.id === only)) {
    const r = await one(tab, world.url, site).catch((e) => ({ site, entries: 0, extra: 0, cells: 0, of: site.n * (site.fields.length + site.detail.length), named: 0, names: site.fields.length + site.detail.length, error: e.message }));
    results.push(r);
    if (each || r.error) console.log(`${site.held ? 'held ' : 'tuned'} ${site.id.padEnd(4)}${site.title.padEnd(40)} entries ${r.entries}/${site.n}${r.extra ? ` +${r.extra}` : ''}  values ${r.cells}/${r.of}  names ${r.named}/${r.names}  ${r.how || ''}/${site.next} ${r.claim ? 'count' : '-'} ${r.error || ''}  ${r.recipe ? r.recipe.columns.map((c) => c.name).join(' | ') : ''}`);
    if (args.includes('--rows') && r.rows) console.log(r.recipe.entry, r.rows.slice(0, 2).map((x) => x.cells), r.recipe.key);
  }
  const pct = (a, b) => `${b ? (Math.round((a / b) * 1000) / 10).toFixed(1) : '0'}%`, sum = (l, f) => l.reduce((n, r) => n + f(r), 0);
  for (const [name, list] of [['tuned on', results.filter((r) => !r.site.held)], ['held out', results.filter((r) => r.site.held)]]) if (list.length) {
    const n = sum(list, (r) => r.site.n), perfect = list.filter((r) => r.entries === r.site.n && !r.extra && r.cells === r.of).length;
    console.log(`${`${name} (${list.length})`.padEnd(16)} entries found ${pct(sum(list, (r) => r.entries), n)}  wrong rows ${pct(sum(list, (r) => r.extra), n)}  values right ${pct(sum(list, (r) => r.cells), sum(list, (r) => r.of))}  names that say it ${pct(sum(list, (r) => r.named), sum(list, (r) => r.names))}  count read ${list.filter((r) => r.claim).length}/${list.length}  without a fault ${perfect}/${list.length}`);
  }
  console.log(`${Math.round((Date.now() - began) / 1000)} s`);
  await chromium.close();
  world.close();
})();
