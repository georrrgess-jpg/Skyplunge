'use strict';
// Collects a list by its recipe, page after page in the background browser: calmly, with pauses, within what the robots
// file allows, and looking at each page before it is believed. When one looks different he stops, asks, and mends the recipe.
const { code } = require('./on-page');
const { differs } = require('./checks');
const { mend } = require('./recipe');
const { keyOf } = require('./diff');
const { WALL } = require('./allowed');

const MOST = 2000, PAGES = 250;
const PAUSE = { page: [2600, 5200], entry: [2000, 4200], press: [1500, 3000] };
const SETTLE = 5000; // so long he waits for what "load more" brings
const stop = (message, why) => Object.assign(Error(message), { short: true, why });

/** One question to the page. */
async function ask(tab, request) {
  const out = await tab.inside([{ code: code(request) }]);
  if (!out || out.error) throw stop('That page doesn’t answer me.', 'page');
  return out;
}

/** @param o { recipe, url, rules: robots, rulesOf(url), on: { rows(rows), row(n, row), step(text), odd({ what, rows, page }) -> true | false }, wait(ms, signal), hold(signal), random, most, start }
 *  @returns { recipe, rows: [{ cells, from, at }], pages, doubles, claim, stopped, lang, apart } `apart`: rows of the table that are built in another way */
async function collect(tab, o, signal) {
  const { rules, on, wait, hold = async () => {}, random = Math.random, most = MOST } = o;
  let { recipe } = o, url = o.url, claim = null, doubles = 0, pages = 0, seen = 0, stopped = '', mended = false, empty = 0, lang = o.lang || '', apart = 0;
  const rows = [], known = new Set(), visited = new Set(), links = [];
  const pause = async (kind) => {
    const [low, high] = PAUSE[kind], ms = low + random() * (high - low);
    await wait(Math.max(ms, rules.delay * 1000), signal);
    await hold(signal);
    signal?.throwIfAborted();
  };
  // Another site has rules and terms of its own, which nobody has read. "www." in front, or a lock on the door, is the same site with a file of its own.
  const host = (at) => new URL(at).hostname.replace(/^www\./, '');
  const check = async (at) => {
    if (host(at) !== host(o.url)) throw stop('The list goes on at another site. I only collect from the one that you chose.', 'away');
    const own = new URL(at).origin === new URL(o.url).origin || !o.rulesOf ? rules : await o.rulesOf(at);
    if (!own?.allows(at)) throw stop('robots', 'robots');
  };
  const alright = (got) => {
    if (got.wall) throw stop(WALL[got.wall], got.wall);
    if ([401, 402, 403].includes(tab.status)) throw stop('The site doesn’t let me on any further.', 'refused');
    if (tab.status === 429 || tab.status === 503) throw stop('The site asks me to slow down, so I stopped there.', 'busy');
    return got;
  };
  const go = async (to) => { await check(to); await tab.go(to, signal); if (tab.url && tab.url !== to) await check(tab.url); };

  const take = (got) => {
    const key = keyOf(recipe), fresh = [];
    got.rows.forEach((cells, i) => {
      if (rows.length + fresh.length >= most) return;
      if (!cells.some(Boolean)) return;
      // The same entry on two pages counts once. Two trains at the same minute differ in something, so all of the row decides.
      const id = got.links[i] ? key(cells) + '\u001e' + got.links[i] + '\u001e' + JSON.stringify(cells) : JSON.stringify(cells);
      if (known.has(id)) return void doubles++;
      known.add(id);
      fresh.push({ cells, from: got.url, at: Date.now() });
      links.push(got.links[i] || '');
    });
    rows.push(...fresh);
    if (fresh.length) on.rows(rows, { claim, pages });
    return fresh.length;
  };

  try {
    await go(url);
    visited.add(url);
    for (;;) {
      signal?.throwIfAborted();
      let got = alright(await ask(tab, { op: 'read', recipe, from: seen }));
      claim ||= got.claim;
      lang ||= got.lang || '';
      if (!seen) apart += got.odd || 0;
      pages++;
      const grown = seen > 0;
      const what = grown && !got.rows.length ? '' : differs(recipe, rows.map((r) => r.cells), got, { first: pages === 1 });
      if (what) {
        // A last page may well be empty.
        if (!got.rows.length && rows.length && claim && rows.length + doubles >= claim.n) break;
        const found = alright(await ask(tab, { op: 'find' })), better = mend(recipe, found, [...rows.map((r) => r.cells), ...(o.known || [])]);
        const yes = await on.odd({ what, page: pages, url: got.url, better, count: better && found.lists.find((l) => l.entry.css === better.recipe.entry.css)?.count });
        signal?.throwIfAborted();
        if (!yes || !better) { stopped = 'odd'; break; }
        recipe = better.recipe;
        mended = true;
        seen = 0;
        got = alright(await ask(tab, { op: 'read', recipe, from: 0 }));
        if (differs(recipe, [], got)) { stopped = 'odd'; break; }
      }
      const added = take(got);
      on.step(`Page ${pages}: ${rows.length.toLocaleString('en-US')}${claim ? ` of ${claim.n.toLocaleString('en-US')}` : ''} entries`);
      if (rows.length >= most) break;
      empty = added ? 0 : empty + 1;
      if (empty > 1 || pages >= PAGES) break;
      const { how, url: to, name } = got.next;
      if (how === 'link') {
        if (visited.has(to)) break;
        visited.add(to);
        await pause('page');
        await go(to);
        seen = 0;
      } else if (how === 'press') {
        await pause('page');
        const before = JSON.stringify(got.rows.slice(0, 3)), was = tab.url;
        if (!(await ask(tab, { op: 'press', name })).pressed) break;
        await tab.settle(signal);
        if (tab.url !== was) await check(tab.url);
        // The same rows again: "next" did nothing, or takes its time.
        for (let i = 0; i < 12 && JSON.stringify((await ask(tab, { op: 'read', recipe, from: 0 })).rows.slice(0, 3)) === before; i++) await wait(SETTLE / 12, signal);
        seen = 0;
      } else {
        // More of the same page: by a button, or by scrolling to its end.
        const more = how === 'more';
        if (!more && recipe.next.how !== 'scroll' && !(pages === 1 && (!claim || claim.n > rows.length + doubles))) break;
        const all = got.entries;
        await pause('press');
        if (more ? !(await ask(tab, { op: 'press', name })).pressed : !(await ask(tab, { op: 'scroll', entry: recipe.entry }))) break;
        let now = all;
        for (let i = 0; i < 12 && now <= all; i++) { await wait(SETTLE / 12, signal); now = (await ask(tab, { op: 'count', entry: recipe.entry })).entries; if (!more && i > 5 && now <= all && !(claim?.n > rows.length + doubles)) break; }
        if (now <= all) break;
        if (!more) recipe = { ...recipe, next: { how: 'scroll' } };
        await tab.settle(signal);
        seen = all;
      }
    }

    // What only stands on the page of the entry.
    const inside = recipe.columns.map((c, i) => [c, i]).filter(([c]) => c.detail && !c.gone);
    if (inside.length && !stopped) {
      const home = new URL(url).origin;
      let missing = 0;
      for (let n = 0; n < rows.length; n++) {
        const to = links[n];
        if (!to || new URL(to).origin !== home || !rules.allows(to)) continue;
        await pause('entry');
        on.step(`Opening entry ${n + 1} of ${rows.length}`);
        // An entry that leads to another site stays as it is.
        try { await go(to); } catch (e) { if (e.why === 'away' || e.why === 'robots') continue; throw e; }
        const got = alright(await ask(tab, { op: 'field', at: inside.map(([c]) => c.detail) }));
        inside.forEach(([, i], k) => (rows[n].cells[i] = String(got.values[k] || '').slice(0, 2000)));
        missing = got.values.some(Boolean) ? 0 : missing + 1;
        on.row?.(n, rows[n]);
        if (missing === 4 && n < 8 && !(await on.odd({ what: `the pages of the entries don’t say “${inside[0][0].name}”`, page: 0, url: to, better: { same: true } }))) { stopped = 'odd'; break; }
      }
    }
  } catch (e) {
    if (!rows.length || !(e.why || signal?.aborted)) throw e;
    // What is there already is worth keeping, and it is said that it is not all.
    stopped = signal?.aborted ? 'user' : e.why;
  }
  return { recipe, rows, pages, doubles, claim, stopped, mended, lang, apart };
}

module.exports = { collect, ask, MOST };
