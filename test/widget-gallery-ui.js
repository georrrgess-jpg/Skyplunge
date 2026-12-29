'use strict';
// Every picture in the gallery of Bob's window is held beside the widget that one gets: both are photographed in a real
// browser and compared point by point. They live in different windows with different stylesheets, which is how they drifted apart.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { COLOURS, FONTS } = require('../src/main/widgets/look');

let browser;
// ClearType uses subpixel antialiasing on the opaque preview and grayscale
// on the transparent widget. Rasterize both the same way for the pixel test.
test.before(() => { browser = launch({ grayscaleText: true }); });
test.after(() => browser.close());

const themes = { colours: COLOURS, fonts: FONTS, windows: [] }, BASE = { size: 'm', colour: '', paper: '', font: '' };
/** What both windows are told. The clock stands still, or the two would show different minutes. */
function preload({ settings, ease, themes, base }) {
  const events = {}, noon = +new Date(2026, 10, 12, 12, 0, 20), Real = Date;
  window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(noon); } static now() { return noon; } };
  window.emit = (key, data) => (events[key] || []).forEach((fn) => fn(data));
  window.calls = [];
  window.items = [];
  window.bobApi = {
    ease, on(name, fn) { (events[name] ||= []).push(fn); },
    send(name) { if (name === 'widgets:ready') { emit('widgets:env', { themes, h12: true }); window.ready = true; } },
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') return null;
      if (req.page === 'home' && req.name === 'start') return { page: 'widgets', pages: ['start', 'widgets', 'settings', 'news'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'widgets') return { ok: true };
      if (req.name === 'list') return { ok: true, value: { hidden: false, base, h12: true, env: themes, items: [...items] } };
      calls.push([req.name, req.data]);
      return { ok: true, value: req.name === 'add' ? 'new1' : null };
    },
  };
}
const settle = (p) => p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
const photo = async (p, clip) => (await p.context().newCDPSession().send('Page.captureScreenshot', { clip: { ...clip, scale: 1 }, captureBeyondViewport: false })).data;
async function gallery(t, look, width = 1100, height = 900) {
  const p = await browser.page(t), settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await p.open('home', width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), themes, base: BASE });
  await p.waitFor(() => document.querySelectorAll('.gallery .show').length > 15);
  await settle(p);
  return p;
}

for (const look of ['light', 'dark']) test(`each picture in the gallery is the widget itself (${look})`, async (t) => {
  const p = await gallery(t, look), real = await browser.page(t);
  await real.open('widgets', 1100, 900, preload, { ease: easeOf({ ...DEFAULTS, look, motion: 'less' }, {}, {}), themes, base: BASE });
  await real.evaluate((how) => emit('widgets:settings', { look: how, accent: '#FFB020' }), look);
  const kinds = await p.evaluate(async () => (await import('/home/widgets.js')).GALLERY.map(([, kind, title, , w]) => ({ kind, name: title, ...w })));
  // Both at full size on the same ground, so that a point is a point.
  const ground = `html, body { background: #888 !important } *, *::before, *::after { animation: none !important; transition: none !important }`;
  await real.addStyleTag({ content: ground });
  await p.addStyleTag({ content: `${ground} #page, #page * { scroll-behavior: auto !important } .gallery { display: block !important } .show { width: 700px !important; height: 640px !important }
    .likeness { place-items: start !important; height: 560px !important; background: #888 !important; overflow: visible !important } .show .likeness .w { zoom: 1 !important }` });
  const wrong = [];
  for (const [i, w] of kinds.entries()) {
    await real.evaluate(({ w, base, i }) => { window.want = `#room > .w[aria-label="${w.title}"]:not(.coming, .going)`; emit('widgets:list', { items: [{ id: 'w' + i, folded: false, fit: null, place: { x: 24, y: 24, h: 'l', v: 't' }, ...w, look: { ...base, ...w.look, size: 'm' } }] }); }, { w, base: BASE, i });
    await real.waitFor(() => document.querySelector(want) && document.querySelectorAll('#room > .w').length === 1);
    // The buttons on its head show only under the mouse; they are left away here as they are in the picture.
    await real.evaluate(() => document.querySelectorAll('.w-tools, .w-pull').forEach((x) => x.remove()));
    const box = (one) => { const r = one.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
    const there = await real.evaluate(`() => (${box})(document.querySelector('#room > .w'))`);
    const here = await p.evaluate(`(i) => { const one = document.querySelectorAll('.gallery .likeness .w')[i]; one.scrollIntoView({ block: 'start' }); const r = one.getBoundingClientRect(); one.parentElement.style.padding = (1 - r.y % 1) % 1 + 'px 0 0 ' + (1 - r.x % 1) % 1 + 'px'; return (${box})(one); }`, i);
    await Promise.all([settle(p), settle(real)]);
    if (here.width !== there.width || here.height !== there.height) { wrong.push(`${w.name}: ${here.width} x ${here.height}, and the real one is ${there.width} x ${there.height}`); continue; }
    const shots = [await photo(p, here), await photo(real, there)];
    const off = await p.evaluate(async (two) => {
      const [a, b] = await Promise.all(two.map(async (data) => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
        c.drawImage(img, 0, 0);
        return c.getImageData(0, 0, img.width, img.height).data;
      }));
      let n = 0;
      for (let k = 0; k < a.length; k += 4) if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k + 1] - b[k + 1]), Math.abs(a[k + 2] - b[k + 2])) > 48) n++;
      return (100 * n) / (a.length / 4);
    }, shots);
    if (process.env.BOB_GALLERY_CAPTURE) shots.forEach((data, k) => fs.writeFileSync(path.join(process.env.BOB_GALLERY_CAPTURE, `${look}-${w.name.replace(/\W+/g, '-')}-${k ? 'real' : 'picture'}.png`), Buffer.from(data, 'base64')));
    if (off > 0.4) wrong.push(`${w.name}: ${off.toFixed(2)} percent of it looks different`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual([p.errors, real.errors], [[], []]);
});

test('nothing of a picture is cut off, and every kind can be added; two of them ask first', async (t) => {
  for (const width of [1100, 520]) {
    const p = await gallery(t, 'light', width);
    const cut = await p.evaluate(() => [...document.querySelectorAll('.gallery .show')].filter((s) => {
      const a = s.querySelector('.likeness').getBoundingClientRect(), b = s.querySelector('.w').getBoundingClientRect();
      return b.top < a.top + 4 || b.bottom > a.bottom - 4 || b.left < a.left + 4 || b.right > a.right - 4 || b.width < 120;
    }).map((s) => s.querySelector('.title').textContent));
    assert.deepEqual(cut, [], `at ${width} px`);
  }
  const p = await gallery(t, 'light'), add = (name) => p.evaluate((n) => { const b = [...document.querySelectorAll('.gallery .show button')].find((x) => x.getAttribute('aria-label') === `Add ${n}`); b.focus(); b.click(); }, name);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.gallery .show')].filter((s) => !s.querySelector('button.btn')).length), 0);
  const press = (text) => p.evaluate((x) => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent === x).click(), text);
  await add('Water');
  await p.waitFor(() => /Water is on your screen/.test(document.getElementById('toast').textContent));
  await p.evaluate(() => document.querySelector('#toast button').click());
  await p.waitFor(() => calls.length === 2);
  assert.deepEqual(await p.evaluate(() => calls.splice(0)), [['add', { what: 'water' }], ['remove', { id: 'new1' }]], 'and Undo takes it away again');

  await add('Countdown');
  await press('Add it');
  await p.waitFor(() => /Pick the day first/.test(document.querySelector('dialog[open]').textContent));
  await p.evaluate(() => { const [name, day] = document.querySelectorAll('dialog[open] input'); name.value = 'Lisbon'; day.value = '2026-12-24'; });
  await press('Add it');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.deepEqual(await p.evaluate(() => calls.splice(0)), [['add', { what: 'countdown', title: 'Lisbon', day: '2026-12-24', time: '' }]]);

  await add('Coin, dice, choices');
  await press('Your own choices');
  await p.evaluate(() => { document.querySelector('dialog[open] textarea').value = 'Pizza'; });
  await press('Add it');
  await p.waitFor(() => /Give me at least two/.test(document.querySelector('dialog[open]').textContent));
  await p.evaluate(() => { document.querySelector('dialog[open] textarea').value = 'Pizza\nSushi, Tacos'; });
  await press('Add it');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.deepEqual(await p.evaluate(() => calls.splice(0)), [['add', { what: 'pick', mode: 'choice', n: 2, options: ['Pizza', 'Sushi', 'Tacos'] }]]);
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Add Coin, dice, choices', 'and the keyboard is where it was');
  assert.deepEqual(p.errors, []);
});
