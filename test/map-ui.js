'use strict';
// Exercise the actual Home module and its private page with only synthetic notes.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open, clean, skip } = require('./documents-home');
const path = require('node:path');
const fs = require('node:fs');
const { Library } = require('../src/main/library/library');
const { Index } = require('../src/main/library/index');

for (const width of [1180, 520]) test('Maps board, local controls and grouped list at ' + width, { skip, timeout: 50000 }, async (t) => {
  const items = Array.from({ length: width > 800 ? 2000 : 20 }, (_, i) => ({
    id: i, kind: 'note', title: 'Note ' + i, at: Date.now() - (i % 5) * 365 * 86400000,
    data: { text: ['Lease rent house', 'Planets gravity stars', 'Recipes pasta sauces', 'Sailing boats harbor'][i % 4] + ' example ' + i },
  }));
  const r = await open(t, { page: 'map', also: ['map'], width, theme: width > 800 ? 'dark' : 'light', parts: { widgets: { inside: { store: { items } } } } });
  const { p } = r;
  await p.locator('.map-source').first().waitFor();
  await clean(r, 'map landing ' + width);
  await r.press(/All notes/);
  await p.locator('.map-stage canvas').waitFor();
  await clean(r, 'map board ' + width);
  assert.equal(await p.locator('.map-finding').count(), 3);
  if (width > 800) {
    // Measure draws inside Chromium, including the hover edges and fly-to view.
    const frame = await p.evaluate(async () => {
      const canvas = document.querySelector('.map-stage canvas');
      const times = [];
      for (let i = 0; i < 18; i++) {
        const box = canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: box.x + box.width / 2 - 95 + i * 3, clientY: box.y + box.height / 4 }));
        times.push(await new Promise(requestAnimationFrame));
      }
      return times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b)[8];
    });
    t.diagnostic('Median hover frame interval for 2,000 dots in headless Chromium: ' + frame.toFixed(1) + ' ms');
    assert.ok(frame < 120);
  }
  await r.press('Biggest groups', { exact: false });
  await r.press('Color by age');
  await r.press('Only this year');
  await r.press('Only this year');
  await p.locator('.map-main input[type=search]').fill('lease');
  await p.locator('.map-main input[type=search]').press('Enter');
  await p.locator('.map-detail strong').waitFor();
  await r.press('Grouped list');
  assert.equal(await p.locator('.map-list h3').count(), 1);
  assert.equal(await p.locator('.map-list [data-dot]').count(), items.length / 4);
  await p.locator('.map-list [data-dot]').first().focus();
  await p.keyboard.press('Enter');
  await r.press('Board', { exact: true });
  await r.press('Suggest group names');
  await p.locator('.map-disclose ol').waitFor();
  await r.press('Cancel', { exact: true });
  assert.equal(r.state.sent.length, 0);
  r.fine();
});

test('moving a dot or its group only stages files, with equivalent keyboard controls', { skip, timeout: 40000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(process.env.BOB_TEST_HOME, 'map-ui-'));
  const library = new Library({ dir: path.join(dir, 'index'), roots: () => [dir] });
  const index = new Index(library.file);
  t.after(() => { index.close(); library.close(); });
  const r = await open(t, { page: 'map', dir, also: ['map'], parts: { library: { library } } });
  const { p } = r;
  for (let i = 0; i < 4; i++) {
    const text = 'Cedar pine trees ' + i, file = r.file('Grove ' + i + '.txt', text);
    index.put({ root: dir, file, size: text.length, mtime: fs.statSync(file).mtimeMs }, { passages: [{ text }] });
  }
  r.state.picked = [dir];
  await p.locator('.map-source').first().click();
  const canvas = p.locator('.map-stage canvas');
  await canvas.waitFor();
  await canvas.scrollIntoViewIfNeeded();
  await p.locator('.map-row button[aria-pressed=true]').first().waitFor();
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const drag = async (x, y) => {
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 32, y - 12, { steps: 6 });
    await p.mouse.up();
  };
  await drag(cx + 22, cy + 12);
  await p.getByText(/1 placed on the map/).waitFor();
  await drag(cx, cy - 104);
  await p.getByText(/4 placed on the map/).waitFor();
  await r.press('Review moves');
  assert.equal(r.calls.some((c) => c.name === 'review'), false);
  await r.press('Grouped list');
  await r.press('Stage this group');
  assert.equal(fs.readdirSync(dir).length, 5);
  assert.equal(r.state.sent.length, 0);
  r.fine();
});

test('a code project is looked at and not moved, and high contrast keeps the board readable', { skip, timeout: 50000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(process.env.BOB_TEST_HOME, 'map-code-'));
  const library = new Library({ dir: path.join(dir, 'index'), roots: () => [dir] });
  t.after(() => library.close());
  const r = await open(t, { page: 'map', dir, also: ['map'], parts: { library: { library } } }), { p } = r;
  for (let i = 0; i < 6; i++) r.file('shop' + i + '.js', "import './shop" + (i + 1) % 5 + ".js'; const orchard = 'cedar pine';");
  r.state.picked = [dir];
  await p.locator('.map-source').first().waitFor();
  // Its sign is not the one of Maps itself.
  const signs = await p.locator('.map-source svg').evaluateAll((l) => l.map((x) => x.innerHTML));
  assert.equal(new Set(signs).size, signs.length);
  await r.press(/Code project/);
  await p.locator('.map-stage canvas').waitFor();
  await p.locator('.map-finding', { hasText: 'No import found' }).getByText('1', { exact: true }).waitFor();
  // The middle of the picture, as the most frequent colors in it.
  const shades = () => p.locator('.map-stage canvas').evaluate(async (c) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = {};
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) { const k = [d[i], d[i + 1], d[i + 2]].join(); seen[k] = (seen[k] || 0) + 1; }
    return seen;
  });
  const usual = await shades();
  await p.emulateMedia({ forcedColors: 'active' });
  await p.waitForFunction(() => matchMedia('(forced-colors: active)').matches);
  const [ground, ink] = await p.evaluate(() => {
    const e = document.body.appendChild(document.createElement('i'));
    const got = ['Canvas', 'CanvasText'].map((c) => { e.style.color = c; return getComputedStyle(e).color.match(/\d+/g).slice(0, 3).join(); });
    e.remove();
    return got;
  });
  const strong = await shades();
  assert.ok((strong[ink] || 0) > 50 && (strong[ground] || 0) > 50, JSON.stringify({ ground, ink, strong: Object.entries(strong).sort((a, b) => b[1] - a[1]).slice(0, 4) }));
  assert.notDeepEqual(strong, usual);
  if (process.env.SHOT) await r.shot(process.env.SHOT);
  await p.emulateMedia({ forcedColors: null });
  await r.press('Grouped list');
  assert.equal(await p.getByText('Stage this group').count(), 0);
  await p.locator('.map-list [data-dot]').first().click();
  await r.press('Put in group');
  await p.locator('.map-draft').getByText('Source files stay where they are').waitFor();
  assert.equal(await p.getByText('Review moves').count(), 0);
  r.fine();
});
