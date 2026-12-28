'use strict';
// Bob's window in Chromium with the real part of photo search behind it: real files, the real processes in threads, and
// pretend dialogs of Windows. For the tests of the page, and to look at it by hand. The photos are drawn here, with
// invented dates and places in them; with BOB_PHOTOS=FOLDER it shows a folder that test/photos-bench.js has gone through.
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const rig = require('./photos-rig');
const { playwright } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

const ROOT = path.join(__dirname, '..'), tool = playwright();
const until = async (fn, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { const x = await fn(); if (x) return x; await new Promise((r) => setTimeout(r, 30)); } throw Error(`Not in time: ${fn}`); };
const SPOTS = [[43.7696, 11.2558], [48.8566, 2.3522], [45.4371, 12.3326], [], [41.3874, 2.1686], [51.5072, -0.1276], []];

/** Twenty-four little scenes, drawn. The last three are the first one again, nearly. */
async function draw(p, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const list = await p.evaluate(async () => {
    const out = [], c = document.createElement('canvas'), g = c.getContext('2d');
    for (let k = 0; k < 24; k++) {
      const i = k > 20 ? 0 : k, more = k > 20 ? k - 20 : 0, tall = i % 5 === 2, wide = i % 7 === 3;
      c.width = tall ? 900 : wide ? 1800 : 1200, c.height = tall ? 1200 : 900;
      const { width: w, height: h } = c, hue = (i * 47 + 12) % 360, lean = (((i * 5) % 7) - 3) * 0.16, sky = g.createLinearGradient(0, 0, 0, h * 0.7);
      sky.addColorStop(0, `hsl(${hue} 62% 46%)`), sky.addColorStop(1, `hsl(${(hue + 38) % 360} 82% 76%)`);
      g.fillStyle = sky, g.fillRect(0, 0, w, h);
      g.fillStyle = `hsl(${(hue + 50) % 360} 95% 90%)`, g.beginPath(), g.arc(w * (0.2 + (i % 4) * 0.2) + more * 3, h * 0.3, h * 0.08, 0, 7), g.fill();
      for (let r = 0; r < 4; r++) {
        g.fillStyle = `hsl(${(hue + 200 + r * 12) % 360} 38% ${46 - r * 10}%)`, g.beginPath(), g.moveTo(0, h);
        for (let x = 0; x <= w; x += 20) g.lineTo(x, h * (0.52 + r * 0.12) + Math.sin(x / (90 + r * 40) + i * 1.7 + r * 2) * h * 0.06 + (x / w - 0.5) * h * lean);
        g.lineTo(w, h), g.fill();
      }
      // Something large in each at another place, so that light and dark lie differently in every one of them.
      for (let n = 0; n < i % 4; n++) {
        const at = w * (((i * 5 + n * 7) % 11) / 11), up = h * (0.35 + ((i * 3 + n) % 5) * 0.1);
        g.fillStyle = `hsl(${(hue + 160 + n * 30) % 360} 45% ${(i + n) % 2 ? 14 : 88}%)`, g.beginPath(), g.moveTo(at - w * 0.09, h), g.lineTo(at, h - up), g.lineTo(at + w * 0.09, h), g.fill();
      }
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88 - more * 0.08));
      out.push([...new Uint8Array(await blob.arrayBuffer())]);
    }
    return out;
  });
  list.forEach((bytes, i) => {
    const [lat, lon] = SPOTS[i > 20 ? 0 : i % 7], day = String((i % 27) + 1).padStart(2, '0');
    fs.writeFileSync(path.join(dir, `IMG_${4021 + i}.jpg`), rig.withFacts(Buffer.from(bytes), { when: i > 20 ? `2024:07:01 12:00:0${i - 20}` : `${2019 + (i % 6)}:0${(i % 8) + 1}:${day} 1${i % 9}:20:00`, lat, lon }));
  });
}

/** @param o.seen whether the photos have been looked at  @param o.has the download is there  @param o.on switched on */
async function open(t, { width = 1180, height = 860, theme = 'dark', on = true, has = true, seen = true, faces = false, ease = {}, photos: more = {}, pages: extra = {}, scale = 1, files = true } = {}) {
  const browser = await tool.chromium.launch(), dark = await rig.darkroom(), real = process.env.BOB_PHOTOS && has && seen;
  const page = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale }).then((c) => c.newPage()), errors = [], pages = { ...extra }, quits = [], ears = [];
  const dir = fs.mkdtempSync(path.join(home, 'photos-ui-')), pictures = real ? path.join(process.env.BOB_PHOTOS, 'Pictures') : path.join(dir, 'Pictures');
  if (real) fs.cpSync(path.join(process.env.BOB_PHOTOS, 'library'), path.join(dir, 'library'), { recursive: true });
  else if (files) await draw(page, pictures);
  else fs.mkdirSync(pictures, { recursive: true });
  const set = { ...DEFAULTS, photoSearch: on, photoFaces: faces, look: theme }, state = { opened: [], said: [], asked: [], yes: true, picked: [] };
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection: (x) => (state.hidden = x), show() {}, focus() {} });
  const talk = Object.assign(new EventEmitter(), { use: (s) => (state.skill = s) });
  const changed = () => ears.forEach((f) => f());
  talk.on('prefer', (patch) => (Object.assign(set, patch), changed()));
  const agent = Object.assign(new EventEmitter(), { running: false, askApproval: async (q) => (state.asked.push(q), { yes: state.yes }) });
  const bins = path.join(dir, 'Bin');
  // Windows' own Recycle Bin and copying are tested elsewhere; here files really move, into a folder of the test.
  const disk = { plan: async ({ act, files: said, to }) => {
    const list = said.split(' | ');
    return { count: list.length, run: async () => { fs.mkdirSync(act === 'bin' ? bins : to, { recursive: true }); for (const f of list) act === 'bin' ? fs.renameSync(f, path.join(bins, path.basename(f))) : fs.copyFileSync(f, path.join(to, path.basename(f))); } };
  } };
  const ctx = { talk, agent, app: { getPath: (n) => (n === 'pictures' ? pictures : dir) }, settings: { get: (k) => set[k] }, onSettings: (f) => ears.push(f), onQuit: (f) => quits.push(f), rewind: { safe: rig.safe },
    files: { open: (f) => (state.opened.push(f), Promise.resolve()) }, shell: { showItemInFolder: (f) => state.opened.push(`in ${f}`), openPath: (f) => (state.opened.push(f), Promise.resolve('')), openExternal() {} },
    home: { window: () => win, open: (name) => state.opened.push(name), page: (name, api) => (pages[name] = api), tell: (name, data) => page.evaluate((d) => window.tell?.(d), { page: name, data }).catch(() => {}), pages: () => ['photos'] },
    parts: { undo: { inside: { diskOf: () => disk, beside: () => ({ run: (f) => f(), over() {} }) } } },
    photos: { usual: () => [pictures], darkroom: dark, spawn: real ? rig.spawn : rig.pretend, idle: () => 0, plugged: () => true, fetch: async () => { throw Error('not in a test'); }, soon: 1e9, ...more } };
  const part = require('../src/main/parts/photos')(ctx), { photos } = part;
  const have = { photos: has, faces };
  if (!real) fs.mkdirSync(photos.models.dir, { recursive: true }), fs.writeFileSync(path.join(photos.models.dir, 'usual.bin'), Buffer.alloc(2048));
  if (!real) photos.models.has = (what) => have[what] === true;
  if (!real && has && on && seen) {
    // What a network would say is drawn by lot, the same every time: how it is found is tested elsewhere.
    let luck = 7;
    const next = () => ((luck = (luck * 16807) % 2147483647) / 2147483647) - 0.5;
    const views = new Map();
    photos.eyes.ask = async (act, { views: v }) => {
      if (act !== 'see') return [];
      // Colors in a coarse grid, turned into 512 numbers: photos that look alike come out alike, as with a network.
      const grid = Array.from({ length: 192 }, (_, k) => { let sum = 0; for (let n = 0; n < 28; n++) sum += v[0][Math.floor(k / 64) * 224 * 224 + (Math.floor((k % 64) / 8) * 28 + n) * 224 + ((k % 64) % 8) * 28 + n]; return sum / 28; });
      const x = Float32Array.from({ length: 512 }, (_, k) => grid.reduce((n, g, j) => n + g * (views.get(k * 192 + j) ?? (views.set(k * 192 + j, next()), views.get(k * 192 + j))), 0)), long = Math.hypot(...x);
      return x.map((y) => y / long);
    };
    photos.hurry(true);
    await photos.going;
    delete photos.eyes.ask;
  }
  t.after(async () => { quits.forEach((f) => f()); await browser.close(); await dark.close(); });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:') return route.continue();
    if (url.origin !== 'https://bob.invalid') return errors.push(`Asked for ${url.origin}`), route.abort();
    const f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await page.exposeFunction('askBob', async (req) => {
    if (req.page === 'home') return req.name === 'start' ? { page: 'photos', pages: ['start', 'everyday', 'photos', 'settings'], state: { state: 'ready' } } : {};
    try {
      return { ok: true, value: structuredClone(await pages[req.page]?.[req.name]?.(req.data)) };
    } catch (e) { return { ok: false, message: e.message }; }
  });
  await page.addInitScript(({ settings, ease }) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send() {}, paths: () => [], async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(`Unexpected ${name}`);
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      return window.askBob(req);
    } };
  }, { settings: { ...set, shortcutsWork: true }, ease: easeOf(ease) });
  await page.goto('https://bob.invalid/home.html');
  await page.waitForFunction(() => window.ready).catch(() => { throw Error(`The window did not open. ${errors.join(' | ')}`); });
  await page.waitForSelector('.ph').catch(() => { throw Error(`The page did not open. ${errors.join(' | ')}`); });
  const say = async (text) => { const got = state.skill.match(text, {}); return got ? (await got.run())?.answer : null; };
  /** Everything has come in: the photos, and what moves. */
  const still = async () => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.querySelectorAll('.ph-tile .ph-pic, .ph-one .ph-pic')].every((x) => x.querySelector('img')?.complete), null, { timeout: 15000 });
    await page.waitForTimeout(900);
  };
  return { p: page, part, photos, state, set, have, errors, pages, pictures, bins, dir, say, still, changed, until, talk, agent, win, shot: async (name) => page.screenshot({ path: name }) };
}
module.exports = { open, until, tool };
