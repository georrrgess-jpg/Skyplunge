'use strict';
// The real Connections page and its IPC calls with simulated providers.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clean, open, skip } = require('./documents-home');
const { fake, ids } = require('./connect/oauth');

for (const [width, theme] of [[1180, 'dark'], [480, 'light']]) test(`register, sign in, see access and revoke from Connections at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const ctx = fake();
  const r = await open(t, { page: 'connections', width, theme, also: ['connections'], ctx }), { p } = r;
  const group = p.locator('.group').filter({ has: p.getByRole('heading', { name: 'Google and Microsoft' }) });
  const press = (text) => group.locator('button').filter({ hasText: new RegExp('^' + text + '$') }).first().click();
  const fill = (label, value) => group.getByLabel(label, { exact: true }).fill(value);
  await group.getByText('Set up Google Drive', { exact: true }).waitFor();
  await clean(r, 'initial ' + width);
  for (const [who, title] of [['google', 'Google'], ['microsoft', 'Microsoft'], ['drive', 'Google Drive']]) {
    await press('Set up ' + title);
    await fill('Client ID', ids[who]);
    if (who !== 'microsoft') await fill('Client secret (if supplied)', 'local-secret');
    if (who === 'drive') {
      await fill('Picker API key', 'local-picker');
      await fill('Project number', '1234');
      await clean(r, 'picker setup ' + width);
    }
    await press('Save');
    await group.getByText('Sign in with ' + title, { exact: true }).waitFor();
    assert.equal(await group.locator('input').count(), 0);
    await press('Sign in with ' + title);
    await group.getByText('Connected', { exact: true }).waitFor();
    await press('Access');
    await group.getByText('What I can do', { exact: true }).waitFor();
    assert.match(await group.innerText(), who === 'drive' ? /files you choose/ : /Read calendar events/);
    assert.doesNotMatch(await group.innerText(), /local-secret|local-picker|test-access|test-refresh/);
    await clean(r, who + ' connected ' + width);
    await press('Revoke access');
    assert.equal(ctx.revoked.length, who === 'google' ? 0 : 1);
    await p.keyboard.press('Escape');
    await press('Revoke access');
    await press(who === 'microsoft' ? 'Disconnect and open' : 'Revoke');
    await group.getByText('Connected', { exact: true }).waitFor({ state: 'hidden' });
    if (who === 'microsoft') {
      await group.getByText('Open permissions').waitFor();
      assert.deepEqual(ctx.permissions, ['https://account.live.com/consent/Manage']);
      await press('Dismiss');
    }
    r.fine();
  }
  assert.deepEqual(ctx.revoked, ['test-refresh-1', 'test-refresh-3']);
  assert.equal(ctx.asks.length, 0);
});

test('reconnect a withdrawn account, revoke offline, and follow the work account path', { skip, timeout: 60000 }, async (t) => {
  const ctx = fake();
  const r = await open(t, { page: 'connections', width: 560, theme: 'dark', also: ['connections'], ctx }), { p } = r;
  const group = p.locator('.group').filter({ has: p.getByRole('heading', { name: 'Google and Microsoft' }) });
  const press = (text) => group.locator('button').filter({ hasText: new RegExp('^' + text + '$') }).first().click();
  const api = r.ctx.parts.connections, page = r.pages.connections;
  for (const who of ['google', 'microsoft']) {
    page.setClient({ who, id: ids[who] });
    await page.connectAccount({ who });
  }
  await r.ctx.home.tell('connections', page.state());
  const [a] = api.accounts('google');
  ctx.options.withdrawn = true;
  await assert.rejects(a.pass.request('https://www.googleapis.com/task', { right: 'calendarRead' }), { code: 'auth' });
  await group.getByText('Needs attention', { exact: true }).waitFor();
  ctx.options.withdrawn = false;
  await press('Sign in again');
  await group.getByText('Needs attention', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(api.accounts('google')[0].id, a.id);
  ctx.options.offline = true;
  await press('Access');
  await press('Revoke access');
  await press('Revoke');
  await group.getByText('Open permissions').waitFor();
  assert.equal(api.accounts('google').length, 0);
  assert.equal(api.accounts('microsoft').length, 1);
  assert.deepEqual(ctx.permissions, ['https://myaccount.google.com/connections']);
  await press('Open permissions');
  await press('Dismiss');
  ctx.options.offline = false;
  await press('Access');
  await press('Work or school');
  await press('Disconnect and open');
  await group.getByText('Open permissions').waitFor();
  assert.equal(api.accounts().length, 0);
  assert.deepEqual(ctx.permissions.slice(1), ['https://myaccount.google.com/connections', 'https://myapplications.microsoft.com/']);
  await clean(r, 'finish revoking at provider');
  await press('Dismiss');
  await press('Registration');
  await press('Remove registration');
  await press('Remove');
  await group.getByText('Set up Google', { exact: true }).waitFor();
  r.fine();
});
