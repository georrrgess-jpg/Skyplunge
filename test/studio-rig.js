'use strict';
// Bob's window with the page "Studio" in Chromium, and behind it the real jobs, the real maker and the real shelf. Only the
// programs and the model are pretended: a source is one word, and what comes of it are the drawings of studio-things.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { playwright } = require('./access-checks');
const things = require('./studio-things');
const { Craft } = require('../src/main/craft');
const planner = require('../src/main/crew/plan');
const { easeOf } = require('../src/main/ease');

const engine = playwright(), ROOT = path.join(__dirname, '..');
/** The tools of a full Bob, three of them on this pretended PC without a program, and some that are missing. */
const TOOLS = [
  ['blender', 'Blender', '3D models, scenes, renders, animations', true], ['music', 'Beats and songs', 'beats, songs, melodies, MIDI for any music program', null],
  ['picture', 'Posters and pictures', 'posters, logos, cards, photo edits', null], ['slides', 'Slides', 'presentations for PowerPoint and Google Slides', null],
  ['film', 'DaVinci Resolve', 'videos, subtitles, titles', false], ['audio', 'Audacity', 'clean recordings, podcasts', false],
  ['circuit', 'Circuits', 'circuits with Arduino, wiring plans', null], ['shape', 'OpenSCAD', 'parts to print, STL and 3MF', true],
  ['program', 'Small programs', 'programs and small games that really run', null], ['notebook', 'Jupyter', 'notebooks with data and charts', false],
  ['latex', 'LaTeX', 'papers, reports and formula sheets', false], ['cards', 'Anki', 'flash cards from notes', false],
];
const FACTS = { blender: { faces: '4,280', size: '1.2 m tall', materials: 7 }, music: { length: '1:52', tempo: '84 BPM', key: 'A minor' }, slides: { slides: 8, 'words a slide': 24 }, picture: { size: '3508 × 4961 px', print: 'A3, 300 dpi' } };
/** @param how { ms: how long a program takes, count: how many tools } */
function tools(shots, { ms = 0, count = TOOLS.length } = {}) {
  return new Map(TOOLS.slice(0, count).map(([key, name, makes, program]) => [key, {
    key, name, makes, critic: 'pretend', brief: 'Write one word.', wants: (t) => key === 'blender' && /\bfox\b/i.test(t), follows: () => true,
    ...(program !== null && { find: { path: [program ? 'node' : `surely-no-${key}`] }, asks: `May I start ${name} out of sight?`, missing: `${name} isn’t on this PC. It’s free on its own website.` }),
    async make({ source, dir, step }) {
      step(key === 'music' ? 'Playing the melody in' : 'Drawing the picture');
      if (ms) await new Promise((r) => setTimeout(r, ms));
      if (/broken/.test(source)) throw Object.assign(new Error('line 1: broken'), { mend: true });
      const [what, n = '1'] = source.trim().split(' '), files = [];
      // As a real tool does it: what is shown lies in the folder of the job, anything else is refused.
      const pictures = [].concat(shots[`${what}${n}`] || shots[what] || []).map((from, i) => { const to = path.join(dir, `seen-${i}${path.extname(from)}`); fs.copyFileSync(from, to); return to; });
      const put = (file, body, of) => { fs.writeFileSync(path.join(dir, file), body); files.push({ path: path.join(dir, file), what: of }); };
      if (key === 'music') put('Song.wav', things.beat(), 'the finished mix'), put('Song.mid', 'MThd', 'the notes, for any music program');
      else if (key === 'slides') put('Slides.pptx', 'PK', 'the presentation');
      else if (key === 'latex') put('Report.pdf', '%PDF', 'the paper');
      else if (key === 'circuit') put('Lights.ino', 'void loop() {}', 'the program for the board');
      else if (key === 'notebook') put('Pendulum.ipynb', '{}', 'the notebook');
      else if (key === 'picture') put('Poster.png', fs.readFileSync(pictures[0]), 'the poster');
      else put('Model.glb', 'glTF'.repeat(30000), 'the model, for every program'), put('Model.blend', 'BLENDER'.repeat(90000), 'to go on in Blender');
      return { files, pictures, facts: FACTS[key] || {}, notes: [] };
    },
  }]));
}
/** Jobs, parts and handlers as in the app. */
async function studio(t, { ms = 0, count, shots = {}, settings: set = {}, key = true } = {}) {
  const b = await bob(t), { settings } = b.ctx, more = { craftOk: ['blender', 'shape'], ...set }, { get } = settings, handlers = {}, opened = [], shown = [];
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get.call(settings, k)), set: (p) => Object.assign(more, p), key: () => (key ? 'synthetic' : '') });
  const page = b.ctx.home.page;
  b.ctx.home.page = (name, h) => { handlers[name] = h; page(name, h); };
  b.ctx.home.ask = async (name, what, data) => (handlers[name] || (name === 'crew' ? b.page : {}))[what]?.(data);
  b.ctx.shell = { ...b.ctx.shell, openPath: async (f) => (opened.push(f), ''), showItemInFolder: (f) => shown.push(f) };
  b.ctx.files = { open: async (f) => (opened.push(f), '') };
  b.ctx.craft = new Craft({ tools: tools(shots, { ms, count }) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  await b.ctx.craft.look();
  handlers.crew = b.page;
  t.after(() => (planner.maker = null));
  /** Makes a thing from start to end, as the model would answer. */
  const make = async (tool, text, replies, options) => {
    const n = b.ctx.parts.craft.list().length, id = options?.project;
    b.answers.unshift({ re: new RegExp(text.replace(/[^\w ]/g, '.')), replies: [...replies] });
    const job = b.ctx.parts.craft.start(tool, text, options);
    await job.over;
    assert.ok(id || b.ctx.parts.craft.list().length === n + 1, job.problem || 'it was not made');
    return b.ctx.parts.craft.list()[0];
  };
  return Object.assign(b, { handlers, opened, shown, make, set: more, studio: handlers.studio, craft: b.ctx.parts.craft });
}
/** The drawings, once for all tests of a file. */
async function drawings(browser, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const all = { fox1: things.fox(1), fox2: things.fox(2), fox3: things.fox(3), light: things.lighthouse(), poster1: things.poster(1), poster2: things.poster(2), circuit: things.circuit(), chart: things.chart(), paper: things.paperPage(), logo: things.logo(), s0: things.slide(0), s1: things.slide(1), s2: things.slide(2) }, out = {};
  await Promise.all(Object.entries(all).map(async ([name, svg]) => (out[name] = await things.png(browser, svg, path.join(dir, `${name}.png`)))));
  out.deck = [out.s0, out.s1, out.s2];
  return out;
}
/** Opens the window. @param b from studio() */
async function open(t, browser, b, { page = 'studio', width = 1180, height = 860, theme = 'dark', text = 1, calm = true, contrast } = {}) {
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: calm ? 'reduce' : 'no-preference' }), errors = [], calls = [];
  t.after(() => p.close());
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  b.ctx.home.tell = (name, data) => p.evaluate((d) => window.tell?.(d), { page: name, data }).catch(() => {});
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bob.invalid') { errors.push('Asked for ' + url.origin); return route.abort(); }
    const f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await p.exposeFunction('askBob', async (req) => {
    if (req.page === 'home') return { ok: true, value: req.name === 'start' ? { page, pages: ['start', 'settings', 'crew', 'studio', 'web'], state: { state: 'ready' } } : {} };
    calls.push(req);
    try {
      if (!b.handlers[req.page]?.[req.name]) return { ok: true, value: null };
      const value = await b.handlers[req.page][req.name](req.data);
      return { ok: true, value: value instanceof Uint8Array ? { bytes: Buffer.from(value).toString('base64') } : JSON.parse(JSON.stringify(value ?? null)) };
    } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript(({ settings, ease }) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send() {}, async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') return {};
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      const r = await window.askBob(req);
      if (r.value?.bytes) r.value = Uint8Array.from(atob(r.value.bytes), (c) => c.charCodeAt(0));
      return req.page === 'home' && r.ok ? r.value : r;
    } };
  }, { settings: { ...require('../src/main/settings').DEFAULTS, look: theme, shortcutsWork: true }, ease: { ...easeOf({}), ...(text > 1 && { text }), ...(contrast && { contrast }), ...(calm && { motion: 'less' }) } });
  await p.goto('https://bob.invalid/home.html');
  await p.waitForFunction(() => window.ready).catch(() => { throw Error('The window did not open. ' + errors.join(' | ')); });
  const press = (name, options) => p.getByRole('button', { name, ...options }).first().click();
  return { p, errors, calls, press, fine: () => assert.deepEqual(errors, []), shot: async (file) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400); await p.screenshot({ path: file }); } };
}
module.exports = { studio, open, drawings, tools, engine, until, skip: engine ? false : 'Playwright is not installed' };
