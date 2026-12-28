'use strict';
// The page "Table from a website" in Chromium, with a real list behind it: columns, collecting, the finished table, what is
// new, what a site forbids, and the saved lists. Light, dark, narrow and wide.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { open, clean, skip } = require('./documents-home');
const { LISTS, serve } = require('./webtable-lists');
const { tabs } = require('./webtable-tab');

async function bob(t, options = {}, world = {}) {
  const site = await serve(world), chromium = await tabs(), tab = await chromium.open(), jobs = new Map(), opened = [], tasks = [];
  t.after(async () => { await chromium.close(); site.close(); });
  tab.close = () => {};
  tab.picture = async () => 'data:image/jpeg;base64,' + (await tab.page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64');
  const gate = { held: null }, talk = Object.assign(new EventEmitter(), { active: true, request: 0, use() {}, addCost() {}, jobs: { room: true, show() {}, async hold(job, signal) { while ((job.paused || gate.held) && !signal.aborted) await new Promise((r) => setTimeout(r, 10)); }, duringWait: (_j, _s, fn) => fn(),
    aside(_text, { work }) { const ctl = new AbortController(), job = { id: 'side-' + jobs.size, ctl, spent: { usd: 0 } }; jobs.set(job.id, job); job.over = Promise.resolve().then(() => work(job, ctl.signal)).catch(() => {}); return job; },
    drop: (id) => jobs.get(id).ctl.abort(), pause: (id, on) => { jobs.get(id).paused = on; return true; } } });
  const r = await open(t, { page: 'webtable', also: ['webtable'], key: false, ...options, parts: { web: { engine: () => ({ open: () => tab }), askUser: async () => true }, tasks: { add: (x) => tasks.push(x) } },
    ctx: { talk, isWin: true, openLink: async (u) => opened.push(u), shell: { openPath: async (f) => (opened.push(f), '') }, clip: { leave: async () => {} }, webtablePace: async (ms, signal) => { signal?.throwIfAborted(); await new Promise((d) => setTimeout(d, ms > 1000 ? 5 : 30)); },
      webtableGet: async (url) => { const got = await fetch(url); return { status: got.status, text: await got.text() }; }, wake: async () => {} } });
  return { ...r, site, gate, opened, tasks, jobs, at: (title) => `${site.url}/${LISTS.find((l) => l.title === title).id}` };
}

/** All rows look alike, and one that lies half under the edge cannot be read by anybody: the first few are looked at. */
async function tidy(r, name) {
  if (process.env.BOB_DOCUMENTS_SHOTS) await r.shot(`${process.env.BOB_DOCUMENTS_SHOTS}/${name}-all.png`);
  const style = await r.p.addStyleTag({ content: '.wt-grid tbody tr:nth-child(n + 4) { display: none }' });
  await clean(r, name);
  await style.evaluate((e) => e.remove());
}

for (const [width, theme] of [[1180, 'dark'], [1180, 'light'], [460, 'dark'], [460, 'light']]) test(`From an address to the table at ${width} px, ${theme}`, { skip }, async (t) => {
  const r = await bob(t, { width, theme, height: 900 }), { p } = r;
  await clean(r, `webtable-empty-${width}-${theme}`);
  await r.press('Look at the page');
  await p.getByText('Paste the address of a page').first().waitFor();
  await p.getByLabel('The page with the list').fill(r.at('shop cards'));
  await r.press('Look at the page');
  await p.getByRole('button', { name: 'Collect them' }).waitFor();
  assert.match(await p.locator('.wt-choose').innerText(), /12 entries on this page, 48 in all/);
  await clean(r, `webtable-columns-${width}-${theme}`);
  await p.getByRole('button', { name: 'Leave out Availability' }).click();
  await p.waitForFunction(() => document.querySelectorAll('.wt-columns li').length === 3);
  await p.getByRole('button', { name: 'Add Availability' }).click();
  await p.waitForFunction(() => document.querySelectorAll('.wt-columns li').length === 4);
  const name = p.getByLabel('Name of the column Title');
  await name.fill('Product');
  await name.press('Enter');
  await p.getByLabel('Name of the column Product').waitFor();
  r.gate.held = true;
  await r.press('Collect them');
  await p.getByRole('button', { name: 'Pause' }).waitFor();
  await p.waitForFunction(() => document.querySelectorAll('.wt-grid tbody tr').length === 12);
  await tidy(r, `webtable-running-${width}-${theme}`);
  r.gate.held = false;
  await p.getByRole('button', { name: 'Open in Excel' }).waitFor();
  assert.equal(await p.locator('.wt-grid tbody tr').count(), 48);
  assert.match(await p.locator('.wt-done').innerText(), /The page speaks of 48, and that is what I have\./);
  await tidy(r, `webtable-done-${width}-${theme}`);
  await r.press('Open in Excel');
  await p.getByText('in Documents, Bob').first().waitFor();
  assert.match(r.opened.at(-1), /\.xlsx$/);

  // The same again: one is new, one is gone, one has another price.
  const rows = structuredClone(LISTS[0].rows);
  const [gone] = rows.splice(7, 1);
  rows[1].price = '9.99 €';
  rows.unshift({ ...rows[3], id: 'shop-new', name: 'Velvet Lantern' });
  r.site.world.rows = rows;
  await r.press('Get it again');
  await p.locator('.wt-news').waitFor();
  assert.deepEqual((await p.locator('.wt-new b').allInnerTexts()), ['1', '1', '1']);
  assert.match(await p.locator('.wt-grid tbody tr').first().innerText(), /New[\s\S]*Velvet Lantern/);
  await tidy(r, `webtable-news-${width}-${theme}`);
  await p.getByRole('button', { name: /Gone/ }).click();
  assert.match(await p.locator('.wt-grid tbody').innerText(), new RegExp(gone.name));
  assert.equal(await p.locator('.wt-grid tbody tr').count(), 1);
  if (width < 1000) return;
  await p.getByRole('button', { name: /^Plan / }).click();
  await p.getByRole('menuitem', { name: 'Every Monday morning' }).click();
  await p.getByText(/I’ll do .* again every Monday/i).first().waitFor();
  assert.equal(r.tasks[0].localOnly, true);
  await p.getByRole('button', { name: /^Delete / }).click();
  await p.getByRole('button', { name: 'Undo' }).click();
  await p.getByRole('button', { name: 'Get it again' }).waitFor();
});

for (const theme of ['dark', 'light']) test(`What a site forbids, ${theme}`, { skip }, async (t) => {
  const r = await bob(t, { width: 1180, theme, height: 760 }, { terms: 'You may not use any robot, spider or other automated means to collect data from this site.' }), { p } = r;
  await p.getByLabel('The page with the list').fill(r.at('shop cards'));
  await r.press('Look at the page');
  await p.getByRole('region', { name: 'Not collected' }).waitFor();
  assert.match(await p.locator('.wt-refused').innerText(), /do not allow collecting by a program: “You may not use any robot/);
  await clean(r, `webtable-refused-${theme}`);
});

test('A column pressed while the answer of the page is still on its way counts, and so does the end', { skip }, async (t) => {
  const r = await bob(t, { width: 1180, theme: 'dark', height: 860 }), { p } = r;
  // The page shows what it was told before the answer to the press comes back. Here that answer takes its time.
  await p.evaluate(() => {
    const { bobApi } = window, was = bobApi.invoke;
    window.held = [];
    const slow = { ...bobApi, async invoke(name, req, ...more) { const got = await was(name, req, ...more); if (req?.name === 'begin') await new Promise((go) => window.held.push(go)); return got; } };
    try { bobApi.invoke = slow.invoke; } catch { window.bobApi = slow; }
  });
  await p.getByLabel('The page with the list').fill(r.at('shop cards'));
  await r.press('Look at the page');
  await p.getByRole('button', { name: 'Leave out Availability' }).click();
  await p.waitForFunction(() => window.held.length === 1);
  await p.evaluate(() => window.held.shift()());
  await p.waitForFunction(() => document.querySelectorAll('.wt-columns li').length === 3);
  await p.getByRole('button', { name: 'Never mind' }).click();
  await p.getByLabel('The page with the list').fill(r.at('shop cards'));
  await r.press('Look at the page');
  await p.getByRole('button', { name: 'Collect them' }).waitFor();
  await p.getByRole('button', { name: 'Never mind' }).click();
  await p.locator('.wt-columns').waitFor({ state: 'detached' });
});
