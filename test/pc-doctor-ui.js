'use strict';
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open, clean, skip } = require('./documents-home');
const cases = require('./pc-doctor-cases.json');

for (const width of [1180, 520]) test('PC Doctor · protected Windows timeline and guided steps at ' + width, { skip, timeout: 50000 }, async t => {
  const at = 1700000000000;
  const data = { events: [...cases[19].events, { ...cases[38].events[0], at: at - 300000 }],
    missing: ['Reliability history'], dumps: [{ name: 'sample.dmp', at }] };
  const r = await open(t, { page: 'pc-doctor', also: ['pc-doctor'], width, theme: width > 800 ? 'dark' : 'light',
    ctx: { pcDoctorTest: { now: () => at + 5000, windows: { scan: async () => data, eligible: async () => true } } } });
  const { p } = r;
  await p.locator('.pc-toolbar').waitFor();
  await clean(r, 'PC Doctor ready ' + width);
  await r.press('Check Windows');
  await p.locator('.pc-finding').waitFor();
  await clean(r, 'PC Doctor findings ' + width);
  await p.getByText('Changes in the preceding week').click();
  await p.getByText(/oem31.inf/).first().waitFor();
  await p.getByText('Related reports and dump names').click();
  await p.getByText(/sample.dmp/).first().waitFor();
  await r.press('Show me how');
  await p.locator('.pc-guide').waitFor();
  await r.press('Next', { exact: true });
  await p.getByText('Show me · 2 of 4').waitFor();
  await clean(r, 'PC Doctor guide ' + width);
  await r.press('Close guide');
  await p.locator('.pc-guide').waitFor({ state: 'hidden' });
  await p.getByRole('combobox', { name: 'Choose a failure' }).selectOption('1');
  await p.getByText('Unfamiliar code', { exact: true }).waitFor();
  assert.equal(r.state.sent.length, 0);
  await r.press('Turn notices off');
  await p.getByRole('button', { name: 'Turn notices on' }).waitFor();
  r.fine();
});
