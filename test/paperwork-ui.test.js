'use strict';
// Real Home and its Paperwork handlers in isolated Chromium. All files, browser
// controls, form images, storage, model responses and dialogs are test fixtures.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { playwright, nameless, look, settle, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const install = require('../src/main/parts/paperwork');
const tool = playwright();

// Render the printed portion once. The proposed answers must come from Home.
function pageImage() {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 472;
  const c = canvas.getContext('2d');
  c.fillStyle = 'white';
  c.fillRect(0, 0, 720, 472);
  c.fillStyle = '#19355b';
  c.fillRect(0, 0, 720, 80);
  c.fillStyle = 'white';
  c.font = 'bold 28px Arial';
  c.fillText('Weekend workshop', 40, 50);
  c.font = '20px Arial';
  c.fillText('Registration', 560, 48);
  c.fillStyle = '#1f334f';
  c.strokeStyle = '#72849a';
  c.lineWidth = 1.5;
  const fields = ['Full name', 'Contact details', 'Town', 'Signature'].map((label, i) => {
    const x = 240, y = 116 + i * 78, w = 440, h = 46;
    c.font = '22px Arial';
    c.fillText(label, 40, y + 31);
    c.strokeRect(x - 1, y - 1, w + 2, h + 2);
    return { id: 'f' + i, label, kind: 'text', x, y, w, h, page: 0, guess: i === 2 };
  });
  c.font = '17px Arial';
  c.fillStyle = '#52617b';
  c.fillText('Please check your information before signing.', 40, 443);
  return { image: canvas.toDataURL(), width: 720, height: 472, fields };
}

test('card, yellow suggestions, corrections, keyboard review, copy, reconstructed web form and deletion',
  { timeout: 75000, skip: tool ? false : 'Requires the optional Playwright test tools' }, async (t) => {
    const dir = fs.mkdtempSync(path.join(home, 'paperwork-home-'));
    const browser = await tool.chromium.launch();
    t.after(() => browser.close());
    const wide = { width: 1150, height: 840 }, narrow = { width: 465, height: 745 };
    const p = await browser.newPage({ viewport: wide });
    const reader = await browser.newPage();
    p.setDefaultTimeout(7000);
    const errors = [], sent = [], saved = [], filled = [], protection = [], secrets = [];
    const { fields, ...page } = await p.evaluate(pageImage);
    const file = path.join(dir, 'Workshop.pdf'), copy = path.join(dir, 'Workshop-filled.pdf');
    fs.writeFileSync(file, 'original');
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== 'https://bob.invalid' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(url.pathname)) return route.abort();
      const f = path.join(__dirname, '..', url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
      return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
    });
    let api, cancelSave = true, delayFill = false, stopped = false;
    const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false,
      setContentProtection: (v) => protection.push(v) });
    install({
      home: { page: (_, handlers) => { api = handlers; }, window: () => win, tell() {} },
      app: { getPath: () => dir }, talk: Object.assign(new EventEmitter(), { use() {}, addCost() {} }),
      electron: {
        dialog: { showOpenDialog: async () => ({ filePaths: [file] }),
          showSaveDialog: async () => cancelSave ? { canceled: true } : { filePath: copy } },
        safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(String(secrets.push(s))),
          decryptString: (b) => secrets[Number(String(b)) - 1] },
      },
      settings: { key: () => true }, agent: {
        spent: 0, limit: 1, thrift: { pick: () => ({ model: 'test' }), cost: () => 0 },
        socket: { once: async (body) => {
          sent.push(body);
          return { output: [{ type: 'message', content: [{ text: '["email"]' }] }] };
        } },
      },
      paperwork: {
        documents: { extensions: ['pdf'], openDocument: async () => ({
          pages: [page, page], fields: [...fields, { ...fields[0], label: 'Preferred name', page: 1, id: 'f4' }],
          render: async (values) => { saved.push(values); return Buffer.from('filled'); },
        }) },
        web: { openWeb: async () => ({
          site: 'workshops.example.org', pages: [{ width: 800, height: 500 }], fields,
          fill: async (values, { signal }) => {
            filled.push(values);
            if (delayFill) {
              await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
              stopped = true;
            }
            return { filled: 0, skipped: 0, uncertain: true };
          },
        }) },
      },
    });
    const settings = { look: 'dark', motion: 'less', accent: '#FFB020', shortcut: 'Control+Shift+Space', hasKey: true };
    await p.exposeFunction('askBob', async (channel, d) => {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') return null;
      if (d.page === 'home') return d.name === 'start' ? { page: 'paperwork', pages: ['start', 'paperwork'], state: { state: 'off' } } : {};
      if (d.page !== 'paperwork') return { ok: true, value: null };
      try { return { ok: true, value: await api[d.name](d.data) }; }
      catch (e) { return { ok: false, message: e.message }; }
    });
    await p.addInitScript((ease) => {
      const heard = {};
      window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
      window.bobApi = { ease, invoke: (c, d) => window.askBob(c, d ?? null), on: (c, fn) => (heard[c] ||= []).push(fn), send() {} };
    }, easeOf(settings, {}, { zoomed: true }));
    const button = (name) => p.getByRole('button', { name, exact: true });
    const click = (name) => button(name).click();
    const check = (name) => p.getByRole('checkbox', { name, exact: true });
    const status = p.locator('.pw-status');
    async function inspect(name) {
      await settle(p);
      assert.deepEqual(errors, []);
      assert.deepEqual((await nameless(p)).bad, []);
      assert.doesNotMatch(await p.locator('.paperwork-home').innerText(), /\b(?:false|undefined|null)\b/);
      const seen = await p.evaluate(look);
      assert.ok(seen.wide <= 1, name + ' page overflowed by ' + seen.wide);
      assert.deepEqual(seen.cut, [], name + ' clipped text');
      assert.deepEqual(seen.small, [], name + ' had small controls');
      assert.ok(await p.locator('.paperwork-home').evaluate((el) => el.scrollWidth - el.clientWidth <= 1), name + ' overflowed');
      if (process.env.BOB_PAPERWORK_SHOTS === '1') {
        const output = path.join(__dirname, '..', 'test-output', 'ui');
        fs.mkdirSync(output, { recursive: true });
        await p.screenshot({ path: path.join(output, 'paperwork-' + name + '.png') });
      }
    }
    await p.goto('https://bob.invalid/home.html');
    await button('Set up my details').waitFor();
    assert.deepEqual(protection, [true]);
    await inspect('home');
    for (const lookName of ['dark', 'light', 'high']) {
      await p.evaluate((lookName) => {
        document.documentElement.dataset.look = lookName === 'light' ? 'light' : 'dark';
        document.documentElement.dataset.contrast = lookName === 'high' ? 'high' : 'auto';
      }, lookName);
      await settle(p);
      const seen = await p.evaluate(look);
      assert.deepEqual(await faint(p, reader, seen.words, lookName === 'high' ? 7 : 4.5), [], lookName);
    }
    await p.evaluate(() => { document.documentElement.dataset.contrast = 'auto'; });
    await click('Set up my details');
    await click('Add detail');
    const dialog = p.locator('dialog[open]');
    await dialog.locator('input').fill('123-45-6789');
    await click('Save detail');
    await dialog.getByRole('alert').getByText(/numbers|format/).waitFor();
    assert.equal(secrets.length, 0);
    await p.keyboard.press('Escape');
    for (const [key, value] of [['fullName', 'Aster Vale'], ['email', 'aster@example.org'], ['city', 'Albany']]) {
      await click('Add detail');
      await dialog.locator('select').selectOption(key);
      await dialog.locator('input').fill(value);
      await click('Save detail');
      await dialog.waitFor({ state: 'detached' });
    }
    await inspect('details');
    await click('Done');
    assert.doesNotMatch(await p.locator('body').innerText(), /Aster|Albany/);
    await click('Choose a file');
    await button('Review answers').waitFor();
    assert.equal(await button('Review answers').isDisabled(), true);
    assert.equal(await p.locator('.pw-row.pw-locked').count(), 1);
    assert.equal(await p.locator('.pw-row.pw-locked input').count(), 0);
    assert.equal(await p.locator('.pw-pane').count(), 2);
    assert.equal(await p.locator('.pw-pane').first().innerText(), '');
    assert.match(await p.locator('.pw-pane').last().innerText(), /Aster Vale/);
    await click('Review unclear labels');
    assert.equal(await dialog.getByRole('checkbox').count(), 1);
    assert.doesNotMatch(await dialog.innerText(), /Aster|Albany|example\.org|workshop\.pdf/i);
    await click('Cancel');
    assert.equal(sent.length, 0);
    await click('Review unclear labels');
    await click('Send selected labels');
    await status.getByText(/suggestion/).waitFor();
    assert.equal(sent.length, 1);
    assert.deepEqual(JSON.parse(sent[0].input[0].content[0].text), ['contact details']);
    assert.equal(await p.locator('.pw-box.pw-guessed').count(), 2);
    const full = check('Confirm 1 · Full name');
    await full.focus();
    await p.keyboard.press('Space');
    assert.equal(await full.isChecked(), true);
    await p.getByLabel('Answer for 1 · Full name').fill('Aster V');
    assert.equal(await full.isChecked(), false);
    await full.check();
    await check('Confirm 2 · Contact details').check();
    await inspect('draft');
    await click('Zoom in');
    await click('Fit width');
    await p.setViewportSize(narrow);
    await inspect('narrow');
    await p.setViewportSize({ width: 460, height: 360 });
    await inspect('compact');
    await p.setViewportSize(narrow);
    await click('Next page');
    await p.getByLabel('Detail for 5 · Preferred name').selectOption('firstName');
    assert.equal(await p.getByLabel('Answer for 5 · Preferred name').inputValue(), 'Aster');
    await check('Confirm 5 · Preferred name').check();
    await click('Review answers');
    await button('Save a copy').waitFor();
    assert.equal(await p.locator('.pw-summary').count(), 3);
    assert.doesNotMatch(await p.locator('.pw-spread').innerText(), /Albany/);
    assert.equal(saved.length, 0);
    await inspect('review-narrow');
    await p.setViewportSize(wide);
    await inspect('review');
    await click('Back to choices');
    await click('Review answers');
    await click('Save a copy');
    await button('Review answers').waitFor();
    assert.equal(saved.length, 0);
    cancelSave = false;
    await click('Review answers');
    await click('Save a copy');
    await status.getByText(/Saved a PDF copy/).waitFor();
    assert.deepEqual(saved, [{ f0: 'Aster V', f1: 'aster@example.org', f4: 'Aster' }]);
    assert.equal(fs.readFileSync(file, 'utf8'), 'original');
    assert.equal(fs.readFileSync(copy, 'utf8'), 'filled');
    await click('Read web form');
    await p.locator('.pw-web').waitFor();
    assert.match(await p.locator('.pw-compare').innerText(), /workshops\.example\.org/);
    await full.check();
    await inspect('web');
    await click('Review answers');
    await button('Fill page').waitFor();
    assert.equal(filled.length, 0);
    assert.match(await p.locator('.paperwork-home').innerText(), /before you submit/);
    await click('Fill page');
    await status.getByText(/may have changed.*Check the page before trying again/).waitFor();
    assert.deepEqual(filled, [{ f0: 'Aster Vale' }]);
    delayFill = true;
    await click('Read web form');
    await full.check();
    await click('Review answers');
    await click('Fill page');
    await click('Cancel');
    await status.getByText(/Stopped.*may have changed/).waitFor();
    assert.equal(stopped, true);
    await click('Manage details');
    await click('Remove: Email');
    await click('Remove detail');
    await dialog.waitFor({ state: 'detached' });
    assert.doesNotMatch(await p.locator('body').innerText(), /aster@example/);
    await click('Clear card');
    await click('Delete all details');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(fs.existsSync(path.join(dir, 'paperwork.json')), false);
    await click('Add detail');
    await dialog.locator('input').fill('Temporary');
    await p.evaluate(() => window.tell({ page: 'paperwork', data: { stopped: true } }));
    await dialog.waitFor({ state: 'detached' });
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    await p.waitForFunction(() => !document.querySelector('.paperwork-home').childNodes.length);
    assert.deepEqual(protection, [true, false]);
    assert.deepEqual(errors, []);
  });
