'use strict';
// Real Home renderer and guard bridge, synthetic addresses. All network and
// the two explicit consent destinations are intercepted in this test.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { EventEmitter } = require('node:events');
const { playwright, nameless, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const install = require('../src/main/parts/guard');
const tool = playwright();

test('the Scam guard page: one box without a switch, the reason in a sentence, and nothing sent that was not shown first', {
  skip: tool ? false : 'Playwright is not installed', timeout: 65000,
}, async (t) => {
  const root = fs.mkdtempSync(path.join(process.env.BOB_TEST_HOME, 'guard-ui-'));
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1120, height: 820 } });
  p.setDefaultTimeout(10000);
  const errors = [], calls = [], destinations = [], captures = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bob.invalid' || !/^\/[\w./-]+$/.test(url.pathname)) {
      destinations.push(url.origin);
      return route.abort();
    }
    const file = path.join(__dirname, '..', url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  const win = Object.assign(new EventEmitter(), {
    isVisible: () => true, isFocused: () => true, isDestroyed: () => false,
    setContentProtection: (on) => captures.push(on),
  });
  let page, quit, route;
  install({
    home: { page: (_, fn) => { page = fn; }, window: () => win, open: () => {},
      tell: (page, data) => p.evaluate((d) => window.tell(d), { page, data }).catch((e) => errors.push(e.message)) },
    app: { getPath: () => root }, talk: Object.assign(new EventEmitter(), { use(fn) { route = fn; }, active: true, addCost() {} }),
    input: { raw: { frontWindow: () => ({ id: 90, title: 'A sign in', exe: 'msedge' }) }, windowInfo: () => ({}) },
    uia: { address: async () => ({ hidden: false, address: 'https://service.example.org' }), surroundings: async () => ({ items: [{ password: true }] }) },
    settings: { key: () => true }, onQuit: (fn) => { quit = fn; },
    agent: {
      spent: 0, limit: 1, thrift: { pick: () => ({}), cost: () => 0 },
      socket: { once: async (body, options) => {
        calls.push(body.input[0].content[0].text);
        options.onDelta('text', '{"level":1,"reason":"impersonation"}');
        return {};
      } },
    },
  }, { fetch: async (url) => {
    calls.push(url);
    return new Response(JSON.stringify({ ldhName: 'example.com', events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 4 * 86400000).toISOString() }] }));
  } });
  t.after(quit);
  const settings = { look: 'dark', motion: 'less', accent: '#FFB020', shortcut: 'Control+Shift+Space', hasKey: true };
  await p.exposeFunction('askBob', async (channel, d) => {
    if (channel === 'settings:get') return settings;
    if (channel !== 'home:call') return null;
    if (d.page === 'home') return d.name === 'start' ? { page: 'guard', pages: ['start', 'guard'], state: { state: 'ready' } } : {};
    if (d.page !== 'guard') return { ok: true, value: null };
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
    assert.doesNotMatch(await p.locator('.guard-home').innerText(), /false|undefined|null|PRIVATE/);
    const width = await p.locator('.guard-home').evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.ok(width <= 14, name + ' overflowed by ' + width); // the rim of a quiet button hangs out by 14, its word does not
    if (process.env.BOB_GUARD_SHOTS === '1') {
      const output = path.join(__dirname, '..', 'test-output', 'ui');
      fs.mkdirSync(output, { recursive: true });
      await p.screenshot({ path: path.join(output, 'guard-' + name + '.png') });
    }
  }
  const button = (name) => p.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  await p.goto('https://bob.invalid/home.html');
  const input = p.getByRole('textbox', { name: 'A link, an address or a message' }), result = p.locator('.sg-result');
  const verdict = () => result.locator('h2').innerText();
  await input.waitFor();
  await inspect('empty');
  assert.deepEqual(captures, [true]);
  // The example is judged without a key, without the switch and without the network.
  await p.locator('.sg-sample').click();
  await result.waitFor();
  assert.equal(await result.locator('.sg-word').innerText(), 'Stop');
  assert.match(await verdict(), /USPS/);
  assert.match(await result.innerText(), /Don’t open the link/);
  await click('Forget them now').catch(() => {});
  await input.fill('https://login.microsoft.com.example.com/PRIVATE?PRIVATE=PRIVATE');
  await input.press('Enter');
  await p.waitForFunction(() => /Microsoft/.test(document.querySelector('.sg-result h2')?.textContent));
  await inspect('stop');
  assert.equal(await input.inputValue(), '');
  assert.equal(await verdict(), 'This starts like a Microsoft address, but the site belongs to someone else.');
  assert.equal(await result.locator('.sg-where').innerText(), 'login.microsoft.com.example.com');
  assert.equal(await result.locator('.sg-where b').innerText(), 'example.com', 'whose address it really is stands out');
  assert.equal(await result.locator('a').count(), 0);
  assert.equal(await p.getByRole('switch').getAttribute('aria-checked') ?? String(await p.getByRole('switch').isChecked()), 'false');
  const openai = p.getByRole('button', { name: /^(?:Also ask|Ask) OpenAI/ }), old = p.getByRole('button', { name: /^How old is the address/ });
  await openai.click();
  await button('Send to OpenAI').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Cancel');
  await p.keyboard.press('Escape');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.deepEqual(calls, []);
  await old.click();
  assert.equal(await p.locator('.sg-packet dd').textContent(), 'example.com');
  assert.match(await p.locator('.sg-recipient').textContent(), /rdap.verisign.com/);
  await inspect('registry');
  await click('Ask');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.deepEqual(calls, ['https://rdap.verisign.com/com/v1/domain/example.com']);
  assert.match(await result.locator('dl').textContent(), /4 days/);
  await openai.click();
  const shown = await p.locator('.sg-packet').textContent();
  assert.doesNotMatch(shown, /PRIVATE/);
  await inspect('preview');
  await click('Send to OpenAI');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.equal(calls.length, 2);
  for (const v of Object.values(JSON.parse(calls[1]))) assert.ok(shown.includes(String(v)), 'all that was sent had been shown');
  assert.equal(await result.locator('.sg-word').innerText(), 'Stop');
  // A whole message, in a narrow light window.
  await p.setViewportSize({ width: 470, height: 805 });
  await p.evaluate(() => { document.documentElement.dataset.look = 'light'; });
  await input.fill('Hi mom, my phone broke, this is my new number. Can you send 900 dollars today? I will explain later.');
  await click('Check');
  await p.waitForFunction(() => !/Microsoft/.test(document.querySelector('.sg-result h2')?.textContent));
  assert.notEqual(await result.getAttribute('data-level'), '0');
  await inspect('narrow');
  await click('Forget them now');
  await result.waitFor({ state: 'detached' });
  // Asked aloud, he shows what he thinks and opens no preview.
  await route.match('Is this real?').run();
  await result.waitFor();
  assert.equal(await result.locator('.sg-where').innerText(), 'service.example.org');
  assert.equal(await p.locator('dialog[open]').count(), 0);
  assert.equal(calls.length, 2);
  const sw = p.getByRole('switch');
  await sw.click();
  await p.waitForFunction(() => document.querySelector('.guard-home [role=switch]')?.matches(':checked, [aria-checked=true]'));
  await inspect('on');
  assert.deepEqual(destinations, []);
  assert.deepEqual(errors, []);
});
