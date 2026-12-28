'use strict';
// The board as it is seen: its own page in Chromium, with the part that plays explanations behind it and a pretend voice.
// For depth.test.js, and to look at an explanation by hand: open(), write(title, lines), then api.act(...) and shot(file).
const EventEmitter = require('node:events');
const { playwright, serve } = require('./access-checks');

/**
 * @param o { w, h: of the screen, dark, text: how large the words are, calm: no motion wanted, fine: dots of the screen for each pixel, parts: other parts, once: the short request beside the talk }
 * @returns { page, api, board, talk, agent, sent, captions, errors, say(text), write(title, lines), settled(), shot(file), close() }
 */
async function open({ w = 1440, h = 900, dark = false, text = 1, calm = false, fine = 1, parts = {}, once = null } = {}) {
  // The browser first: where there is none this fails, and a server that nobody closes would keep the test alive for ever.
  const browser = await playwright().chromium.launch(), place = await serve(), page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: fine, reducedMotion: calm ? 'reduce' : 'no-preference' });
  const heard = {}, sent = [], captions = [], skills = [], errors = [], values = new Set(), changes = new Set();
  let item = null, count = 0;
  await page.exposeFunction('toBob', (channel, data) => {
    const name = channel.replace(/^canvas:/, '');
    if (name === 'value') return values.forEach((fn) => fn(data));
    if (name === 'ready') return void ready();
    (heard[name] || []).forEach((fn) => fn(data));
  });
  let ready;
  const there = new Promise((r) => (ready = r));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript(() => {
    const on = {};
    globalThis.fromBob = (channel, data) => (on[channel] || []).forEach((fn) => fn(data));
    globalThis.bobApi = { on: (c, fn) => (on[c] ||= []).push(fn), send: (c, d) => globalThis.toBob(c, d === undefined ? null : JSON.parse(JSON.stringify(d))) };
  });
  await page.goto(`${place.base}/canvas.html`);
  await there;
  let line = Promise.resolve();
  const tell = (channel, data) => (line = line.then(() => page.evaluate(([c, d]) => globalThis.fromBob(c, d), [channel, JSON.parse(JSON.stringify(data ?? null))])).catch((e) => /closed/.test(e.message) || errors.push(e.message)));
  tell('settings', { accent: '#FFB020', look: dark ? 'dark' : 'light' });
  tell('canvas:look', { dark });
  await page.evaluate(([k, d]) => { document.documentElement.style.setProperty('--text', k); document.body.style.background = d ? '#23252f' : '#cfd6df'; }, [text, dark]);
  const board = {
    warm() {}, isDark: () => dark, accent: () => '#ffb020', current: () => item, box: () => null,
    listen: (n, fn) => (heard[n] ||= []).push(fn), onChange: (fn) => changes.add(fn), onValue: (fn) => values.add(fn), onLook() {}, tell,
    show(s) {
      const id = String(s.id ?? `board${++count}`), fresh = item?.id !== id;
      item = { kind: 'diagram', actions: [], ...(fresh ? {} : item), live: false, growing: false, cues: null, ...s, id, shown: true };
      if (fresh) changes.forEach((fn) => fn(item));
      const { pages, source, ...rest } = item;
      tell('canvas:show', { room: {}, ...rest, svg: null, hasSvg: true });
      return id;
    },
    handles: () => (item?.scene?.items || []).filter((it) => it.knob).map((it) => it.knob),
    spread: (on) => (tell('canvas:spread', on ? { i: 0, scenes: item.pages({ dark, still: true }).map(({ svg, title }) => ({ svg, title })) } : null), 2),
  };
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s), submit: (x) => (talk.emit('asked', x), sent.push(x)), work: (x) => sent.push(x), answer: (x) => sent.push(`? ${x}`) });
  const agent = Object.assign(new EventEmitter(), { running: false, lore: [], guided: new Set(), history: [], onBoard: () => '' });
  talk.on('caption', (c) => captions.push(c));
  const own = { canvas: board, ...(once ? { learn: { once } } : {}), ...parts };
  const api = require('../src/main/parts/explain')({ agent, talk, input: new EventEmitter(), windows: () => ({}), send() {}, home: { open: (n) => captions.push({ page: n }) }, parts: own });
  return {
    page, api, board, talk, agent, sent, captions, errors, tell, settled: () => line,
    write(title, lines, { end = true } = {}) {
      api.begin(title);
      (Array.isArray(lines) ? lines : lines.trim().split('\n')).forEach((l) => api.add(l.trim()));
      if (end) api.finish();
    },
    say: async (said) => (await skills.filter((s) => s.order > 1).sort((a, b) => a.order - b.order).map((s) => s.match(said, {})).find(Boolean)?.run()) ?? null,
    async shot(file, { wait = 700 } = {}) {
      await line;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: file });
    },
    async close() {
      talk.emit('stopped');
      await browser.close();
      place.close();
    },
  };
}

/** For the tests that need it: why it can't be seen here, or false. */
const blind = () => !playwright() && 'no browser here';

module.exports = { open, blind };
