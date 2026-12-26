'use strict';
// The real Home renderer, bridge methods and local worker, with synthetic files
// and a simulated native dialog. No real screen, API, folder selection or network.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { EventEmitter } = require('node:events');
const { playwright, nameless, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const install = require('../src/main/parts/evidence');
const tool = playwright();
const skip = tool ? false : 'Playwright is not installed';

test('compare two documents, inspect a quote by keyboard, preview a gap, export, reopen and remove', { skip, timeout: 55000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-compare-ui-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const files = ['Paper.txt', 'Ink.txt', 'Excluded.txt'].map((name, i) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, ['Vendor: Paper Mill\nInvoice number: 520\nDue date: March 18, 2027\nTotal: $175.00',
      'Vendor: Studio Ink\nInvoice number: 99\nTotal: $248.50\nPlease settle by April 5.', 'Vendor: Excluded'][i]);
    return file;
  });
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1120, height: 820 } });
  p.setDefaultTimeout(6500);
  const errors = [], calls = [], saved = path.join(dir, 'Quotes.csv');
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bob.invalid' || !/^\/[\w./-]+$/.test(url.pathname)) return route.abort();
    const file = path.join(__dirname, '..', url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    if (fs.existsSync(file)) return route.fulfill({ path: file });
    return route.fulfill({ status: 404 });
  });
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false });
  let page;
  const part = install({
    home: { page: (_, handlers) => { page = handlers; }, window: () => win,
      tell: (page, data) => p.evaluate((d) => window.tell(d), { page, data }).catch((e) => errors.push(e.message)) },
    app: { getPath: () => dir }, talk: Object.assign(new EventEmitter(), { use() {} }), settings: { key: () => true }, agent: { spent: 0, limit: 1 },
    electron: { dialog: { showOpenDialog: async () => ({ filePaths: files }), showSaveDialog: async () => ({ filePath: saved }) } },
    evidence: { answers: {
      ...require('../src/main/evidence/answers'),
      answer: async (_, packet) => {
        calls.push(packet.fields);
        return [{ where: 'Line 4', quote: 'Please settle by April 5.', value: 'April 5' }];
      },
    } },
  });
  const settings = { look: 'dark', motion: 'less', accent: '#FFB020', shortcut: 'Control+Shift+Space', hasKey: true };
  await p.exposeFunction('askBob', async (channel, d) => {
    if (channel === 'settings:get') return settings;
    if (channel !== 'home:call') return null;
    if (d.page === 'home') return d.name === 'start' ? { page: 'evidence', pages: ['start', 'evidence'], state: { state: 'off' } } : {};
    if (d.page !== 'evidence') return { ok: true, value: null };
    try { return { ok: true, value: await page[d.name](d.data) }; }
    catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript((ease) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, invoke: (c, d) => window.askBob(c, d ?? null), on: (c, fn) => (heard[c] ||= []).push(fn), send() {} };
  }, easeOf(settings, {}, { zoomed: true }));
  async function inspect(name) {
    await settle(p);
    assert.deepEqual(errors, []);
    assert.deepEqual((await nameless(p)).bad, []);
    assert.doesNotMatch(await p.locator('.evidence-home').innerText(), /false|undefined|null/);
    const width = await p.locator('.evidence-home').evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.ok(width <= 1, name + ' overflowed by ' + width);
    if (process.env.BOB_EVIDENCE_SHOTS === '1') {
      const output = path.join(__dirname, '..', 'test-output', 'ui');
      fs.mkdirSync(output, { recursive: true });
      await p.screenshot({ path: path.join(output, 'evidence-' + name + '.png') });
    }
  }
  const button = (name) => p.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  await p.goto('https://bob.invalid/home.html');
  await button('New table').waitFor();
  await inspect('home');
  await click('Explore an example');
  await p.locator('.ev-cell').first().click();
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('.ev-proof mark').innerText(), 'Mar 18');
  await click('Create my own');
  await click('Choose documents');
  await p.getByRole('checkbox', { name: /Excluded/ }).uncheck();
  await inspect('columns');
  await click('Build table');
  await button('Refresh changed').waitFor();
  assert.equal(await p.locator('.ev-grid tbody tr').count(), 2);
  await p.getByRole('button', { name: /Total, Paper.txt/ }).click();
  assert.equal(await p.locator('.ev-proof mark').innerText(), '$175.00');
  await click('Mark checked');
  await button('Undo check').waitFor();
  await inspect('table');
  await p.setViewportSize({ width: 475, height: 790 });
  await inspect('narrow');
  await p.setViewportSize({ width: 1120, height: 820 });
  await click('Needs attention');
  assert.equal(await p.locator('.ev-grid tbody tr').count(), 1);
  await p.getByRole('button', { name: /Due date, Ink.txt/ }).click();
  await click('Review excerpts for gaps');
  await button('Send excerpts').waitFor();
  assert.match(await p.locator('.ev-excerpts').innerText(), /April 5/);
  assert.equal(calls.length, 0);
  await inspect('review');
  await click('Cancel');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.equal(calls.length, 0);
  await click('Review excerpts for gaps');
  await click('Send excerpts');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.deepEqual(calls, [['Due date']]);
  await click('Needs attention');
  await click('Export CSV');
  await click('Choose where to save');
  await p.getByText('Saved Quotes.csv').waitFor();
  assert.match(fs.readFileSync(saved, 'utf8'), /April 5/);
  await click('All tables');
  assert.doesNotMatch(await p.locator('#strip').evaluate((el) => el.outerHTML), /Invoices|Paper\.txt|Ink\.txt/);
  await p.locator('.ev-saved').click();
  await click('Remove');
  await click('Remove table');
  await button('New table').waitFor();
  assert.deepEqual(part.list(), []);
  assert.deepEqual(errors, []);
});
