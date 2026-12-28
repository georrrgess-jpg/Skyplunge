'use strict';
// "Quicker ways" as they see it: the page empty, off and with counts, dark and light, wide and narrow; and the card with its nod.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');
const { Counts } = require('../src/main/quicker/counts');
const shots = process.env.BOB_DOCUMENTS_SHOTS;

const day = 24 * 3600e3;
/** The real counts, filled as somebody's month would fill them. */
function filled() {
  const c = new Counts({ now: () => at });
  let at = Date.now() - 30 * day;
  const done = (id, long, keys, shown) => { for (let i = 0; i < long; i++) c.pressed(id); for (let i = 0; i < shown; i++) c.shown(id); for (let i = 0; i < keys; i++) c.used(id); };
  done('word Ctrl+B', 6, 148, 1);
  done('outlook Ctrl+R', 5, 61, 1);
  done('excel Ctrl+Shift+L', 9, 0, 1);
  done('chrome Ctrl+T', 4, 0, 0);
  done('powerpoint Ctrl+Shift+>', 12, 0, 2);
  done('chrome Ctrl++', 3, 0, 0);
  at = Date.now();
  return c;
}
async function page(t, options, counts, on = true) {
  const r = await open(t, { page: 'quicker', ...options });
  const names = Object.fromEntries(Object.values(require('../src/main/know/shortcuts').PROGRAMS).map((p) => [p.key, p.name]));
  const view = () => ({ on, ...counts.view(), names }), tell = () => r.p.evaluate((d) => window.tell(d), { page: 'quicker', data: view() });
  let gone;
  Object.assign(r.pages, { quicker: {
    list: view, switch: async (next) => ((on = next), tell()), drop: async (id) => ((gone = [id, counts.drop(id)]), tell()),
    undo: async () => (counts.back(...gone), tell()), never: async ({ id }) => (counts.never(id), tell()), clear: async () => (counts.forget(), tell()),
  } });
  r.errors.length = 0; // the first time the page had nothing behind it
  await r.p.reload();
  await r.p.waitForFunction(() => window.ready);
  await r.p.getByRole('heading', { name: 'Quicker ways', level: 1 }).waitFor();
  await r.p.getByText('How I work out the time').waitFor();
  return r;
}
for (const [width, theme] of [[1180, 'dark'], [900, 'light'], [460, 'dark'], [460, 'light']]) test(`the page with a month of counts, ${theme} at ${width}`, { skip, timeout: 60000 }, async (t) => {
  const counts = filled(), r = await page(t, { width, theme }, counts), { p } = r;
  await clean(r, `quicker ${theme} ${width}`);
  assert.match(await p.locator('.k-stats').innerText(), /Saved, about\s*\d+ min\s*Keys learned\s*2/i);
  await p.getByRole('button', { name: /^Forget: Close|^Forget: Filter|^Forget: .*filter/i }).first().click();
  await p.getByText(/^Forgotten: /).first().waitFor();
  assert.equal(counts.uses['excel Ctrl+Shift+L'], undefined);
  await p.getByRole('button', { name: /Undo|Bring it back|Take it back/i }).first().click();
  await p.waitForFunction(() => !document.querySelector('.undone'));
  assert.ok(counts.uses['excel Ctrl+Shift+L']);
  await p.getByRole('switch', { name: 'Show me quicker ways' }).click();
  await p.getByText(/^Works in Word, Excel/).waitFor();
  r.fine();
});
test('the page before anything was counted, off', { skip, timeout: 60000 }, async (t) => {
  const r = await page(t, { width: 900 }, new Counts(), false);
  await clean(r, 'quicker off');
  await r.p.getByText('Quicker ways is off').waitFor();
});

for (const theme of ['dark', 'light']) test(`the card and the nod, ${theme}`, { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'changes', theme }), { p } = r;
  await p.addInitScript(() => { const heard = {}; window.show = (n, d) => heard[n].forEach((fn) => fn(d)); window.bobApi = { ...window.bobApi, on: (n, fn) => (heard[n] ||= []).push(fn), send: () => {} }; });
  for (const [name, kind, keys, does, size] of [['card', 'card', 'Ctrl+B', 'make text bold', [340, 128]], ['long card', 'card', 'Ctrl+Alt+Shift+W', 'save it as a picture', [340, 128]], ['nod', 'nod', 'Ctrl+Shift+L', '', [230, 76]]]) {
    await p.setViewportSize({ width: size[0], height: size[1] });
    await p.goto('https://bob.invalid/quicker.html');
    await p.evaluate(([kind, keys, does, look]) => {
      document.documentElement.style.background = look === 'light' ? '#e9ebf0' : '#33384a'; // somebody's desktop
      window.show('settings', { accent: '#ffb020', look });
      window.show('signs:card', { kind, keys, does, saves: 1.5 });
    }, [kind, keys, does, theme]);
    await p.waitForTimeout(350);
    const fits = await p.evaluate(() => { const b = document.getElementById('card').getBoundingClientRect(); return b.right <= innerWidth && b.bottom <= innerHeight && b.width > 60; });
    if (shots) await p.screenshot({ path: path.join(shots, `quicker-${name.replace(' ', '-')}-${theme}.png`) });
    assert.ok(fits, `${name} fits its window`);
    if (kind === 'card') assert.match(await p.locator('#card').innerText(), /Saves about 1\.5 seconds each time/);
  }
  r.fine();
});
