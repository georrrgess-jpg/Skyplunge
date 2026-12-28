'use strict';
// For the tests of holograms: the page's own modules without a page, and the part with a pretend window whose page writes 3D files as the real one does.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const EventEmitter = require('node:events');

const RENDERER = path.join(__dirname, '../src/renderer'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { for (const from = Date.now(); !fn(); await sleep(5)) if (Date.now() - from > ms) throw new Error('that took too long'); };
let made = null;
/** @returns the modules of the hologram page that need no window: { T, shapes, solid, body, look, file } */
async function modules() {
  return (made ||= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-holo-')), three = pathToFileURL(require.resolve('three').replace(/three\.(?:cjs|module\.js)$/, 'three.module.min.js')).href;
    process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    for (const f of fs.readdirSync(RENDERER)) if (/^holo-[a-z]+\.js$/.test(f)) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(RENDERER, f), 'utf8').replaceAll('/three/three.module.min.js', three));
    // What draws the glow of a star or the face of a planet needs a canvas; for the shapes any will do.
    const pen = new Proxy({}, { get: (_, k) => (/^createI|^getI/.test(k) ? (w = 1, h = 1, x, y) => ({ data: new Uint8ClampedArray((x || w) * (y || h) * 4) }) : () => ({ addColorStop() {} })), set: () => true });
    globalThis.OffscreenCanvas ||= class { constructor(w, h) { Object.assign(this, { width: w, height: h }); } getContext() { return pen; } };
    globalThis.document ||= { createElement: () => new OffscreenCanvas(8, 8) };
    const load = (f) => import(pathToFileURL(path.join(dir, f)).href);
    return { T: await import(three), shapes: await load('holo-shapes.js'), solid: await load('holo-solid.js'), body: await load('holo-body.js'), file: await load('holo-export.js'), stage: await load('holo-stage.js'), look: await load('holo-look.js') };
  })());
}
/** The 3D file of a model, as the page makes it */
async function write(model, kind, how) {
  const { body: { Body }, file } = await modules(), body = new Body(structuredClone(model));
  body.place(0, 0, Infinity);
  const list = file.pieces(body);
  return Buffer.from(kind === 'stl' ? file.stl(list, how) : file.glb(list, how, model.title));
}

/** The part on its own. @param more what else there is in ctx  @param key whether there is a key  @param reply what the model answers to a small question */
function bench(t, { more = {}, key = true, reply = null, usd = 0.0031, part = require('../src/main/parts/holo'), plans = false, land = 'DE' } = {}) {
  const heard = {}, sent = [], skills = [], asked = [], captions = [], home = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-docs-'));
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isDestroyed: () => false, isVisible: () => true, getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1040 }) });
  for (const k of ['setAlwaysOnTop', 'setContentProtection', 'setIgnoreMouseEvents', 'setBounds', 'showInactive', 'hide', 'destroy']) win[k] = () => {};
  const speaker = Object.assign(new EventEmitter(), { said: [], playing: false, mode: () => 'off', left: () => 0, say: (x) => speaker.said.push(x), stop() {} });
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, paid: 0, use: (s) => skills.push(s), addCost: (v) => (talk.paid += v) });
  talk.on('caption', (c) => captions.push(c.text));
  const agent = Object.assign(new EventEmitter(), { running: false, wish: '', remember() {}, lore: [], spent: 0, limit: 1 }), input = Object.assign(new EventEmitter(), { listWindows: () => [] });
  let shown = null;
  const ctx = {
    app: { getPath: () => home, getLocaleCountryCode: () => land }, screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, settings: { view: () => ({}), key: () => (key ? 'test' : '') }, input, agent, talk, speaker, FLOATING: {}, eyes: { current: () => ({ workArea: win.getBounds() }) }, windows: () => ({}), parts: {},
    makeWindow: () => (setImmediate(() => heard['holo:ready']()), win), listen: (_, channel, fn) => (heard[channel] = fn),
    send(w, channel, data) {
      sent.push({ channel, data: structuredClone(data) });
      if (channel === 'holo:show' || channel === 'holo:swap') shown = structuredClone(data);
      if (channel === 'holo:solid') write(shown, data.kind, data).then((d) => heard['holo:made']({ job: data.job, data: d }), (e) => heard['holo:made']({ job: data.job, error: e.message }));
      if (channel === 'holo:shoot') setImmediate(() => heard['holo:made']({ job: data.job, data: Buffer.from('a picture') }));
    },
    ...more,
  };
  const api = part(ctx);
  ctx.parts.holo = api;
  if (plans) ctx.parts.buildplan = require('../src/main/parts/buildplan')(ctx);
  for (const one of [api, ctx.parts.buildplan]) if (one?.once) one.once.data = async (...a) => { asked.push(a); one.once.spend(usd, 'think'); return typeof reply === 'function' ? reply(...a) : reply; };
  t.after(() => (talk.emit('stopped'), api.close(), fs.rmSync(home, { recursive: true, force: true })));
  /** Says something to it. @returns what Bob answers, or null when it is about something else */
  const say = async (text) => { const hit = [...skills].sort((a, b) => a.order - b.order).map((s) => s.match(text)).find(Boolean); return hit ? (await hit.run())?.answer ?? '' : null; };
  const build = async (title, lines) => { api.start(title); for (const l of lines) api.add(l); const from = sent.length, wrong = api.finish(); await until(() => sent.slice(from).some((x) => x.channel === 'holo:swap' || x.data?.done)); return wrong; };
  return { api, plans: ctx.parts.buildplan, ctx, agent, talk, speaker, sent, asked, captions, home, heard, say, build, on: () => shown };
}

module.exports = { modules, write, bench, sleep, until };
