'use strict';
// For the tests of photo search: writes invented facts into photos, and runs the hidden page that opens pictures in
// Chromium, with the real processes of photo search in threads. Nothing of the person who runs it is touched.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { playwright } = require('./access-checks');

const ROOT = path.join(__dirname, '..');

/** The piece of a JPEG in which a camera says when and where. @param when 'YYYY:MM:DD hh:mm:ss' */
function facts({ when = '', lat, lon, model = '' } = {}) {
  const chunks = [];
  let at = 0;
  const data = (b) => { const from = at; chunks.push(b); at += b.length; if (b.length % 2) chunks.push(Buffer.alloc(1)), at++; return from; };
  const text = (s) => Buffer.from(`${s}\0`, 'latin1'), three = (x) => { const b = Buffer.alloc(24), a = Math.abs(x), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 6e5); [[d, 1], [m, 1], [s, 1e4]].forEach(([n, k], i) => (b.writeUInt32LE(n, i * 8), b.writeUInt32LE(k, i * 8 + 4))); return b; };
  const own = [], more = [], gps = [];
  if (model) own.push([0x110, 2, text(model)]);
  if (when) more.push([0x9003, 2, text(when)]);
  if (lat !== undefined) gps.push([1, 2, text(lat < 0 ? 'S' : 'N')], [2, 5, three(lat), 3], [3, 2, text(lon < 0 ? 'W' : 'E')], [4, 5, three(lon), 3]);
  const size = (l) => 2 + l.length * 12 + 4, n = own.length + (more.length ? 1 : 0) + (gps.length ? 1 : 0);
  const first = 8, second = first + 2 + n * 12 + 4, third = second + (more.length ? size(more) : 0), base = third + (gps.length ? size(gps) : 0);
  const dir = (l) => {
    const b = Buffer.alloc(size(l));
    b.writeUInt16LE(l.length, 0);
    l.forEach(([tag, kind, v, many], i) => {
      const o = 2 + i * 12;
      b.writeUInt16LE(tag, o), b.writeUInt16LE(kind, o + 2), b.writeUInt32LE(many || (kind === 4 ? 1 : v.length), o + 4);
      if (kind === 4) b.writeUInt32LE(v, o + 8);
      else if (v.length <= 4) v.copy(b, o + 8);
      else b.writeUInt32LE(base + data(v), o + 8);
    });
    return b;
  };
  if (more.length) own.push([0x8769, 4, second]);
  if (gps.length) own.push([0x8825, 4, third]);
  const table = Buffer.concat([Buffer.from('II*\0\x08\0\0\0', 'latin1'), dir(own), ...(more.length ? [dir(more)] : []), ...(gps.length ? [dir(gps)] : []), ...chunks]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0), head.writeUInt16BE(table.length + 8, 2);
  return Buffer.concat([head, Buffer.from('Exif\0\0', 'latin1'), table]);
}
/** The same JPEG with those facts in it. */
const withFacts = (jpg, about) => Buffer.concat([jpg.subarray(0, 2), facts(about), jpg.subarray(2)]);

/** The hidden page, as src/main/toolkit/darkroom.js has it, but in Chromium. */
async function darkroom() {
  const waiting = new Map(), done = new Map();
  let count = 0;
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (name.startsWith('/in/')) return void res.end(Buffer.from(waiting.get(name.slice(4)) || []));
    if (name.startsWith('/out/')) {
      const parts = [];
      req.on('data', (b) => parts.push(b));
      return void req.on('end', () => (done.set(name.slice(5), Buffer.concat(parts)), res.end()));
    }
    if (name === '/') return void res.setHeader('content-type', 'text/html').end('<!doctype html><script type="module" src="/darkroom.js"></script>');
    const file = path.join(ROOT, 'src/renderer', path.basename(name));
    fs.existsSync(file) ? res.setHeader('content-type', 'text/javascript').end(fs.readFileSync(file)) : res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await playwright().chromium.launch(), page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction('!!globalThis.darkroom');
  const ask = (op) => async ({ bytes, ...args }) => {
    const id = `${++count}/${op}`.replace('/', '-');
    waiting.set(id, bytes);
    try {
      const shape = await page.evaluate(async ([op, id, args]) => {
        const bytes = new Uint8Array(await (await fetch(`/in/${id}`)).arrayBuffer());
        const parts = [], pack = (v) => (v instanceof Uint8Array ? { $: parts.push(v) - 1, n: v.length } : Array.isArray(v) ? v.map(pack) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v);
        const out = pack(await globalThis.darkroom[op]({ bytes, ...args }));
        await fetch(`/out/${id}`, { method: 'POST', body: new Blob(parts) });
        return { out, sizes: parts.map((p) => p.length) };
      }, [op, id, args]).catch((e) => { throw new Error(/unreadable|large/.exec(e.message)?.[0] || e.message); });
      const all = done.get(id), from = shape.sizes.map(((n) => (x) => (n += x) - x)(0));
      const open = (v) => (v && typeof v === 'object' ? (v.$ !== undefined ? new Uint8Array(all.subarray(from[v.$], from[v.$] + v.n)) : Array.isArray(v) ? v.map(open) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, open(x)]))) : v);
      return open(shape.out);
    } finally {
      waiting.delete(id);
      done.delete(id);
    }
  };
  /** Another version of a photo, as people have them: smaller, cut a little, brighter, turned a little. */
  const again = async (bytes, how) => {
    const id = `again-${++count}`;
    waiting.set(id, bytes);
    await page.evaluate(async ([id, { most = 4000, cut = 0, light = 1, turn = 0, quality = 0.9 }]) => {
      const img = await createImageBitmap(await (await fetch(`/in/${id}`)).blob()), w = img.width * (1 - 2 * cut), h = img.height * (1 - 2 * cut), k = Math.min(1, most / Math.max(w, h));
      const c = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)), g = c.getContext('2d');
      g.filter = `brightness(${light})`, g.translate(c.width / 2, c.height / 2), g.rotate((turn * Math.PI) / 180), g.scale(k, k), g.drawImage(img, -img.width / 2, -img.height / 2);
      await fetch(`/out/${id}`, { method: 'POST', body: await c.convertToBlob({ type: 'image/jpeg', quality }) });
    }, [id, how]);
    const out = done.get(id);
    return waiting.delete(id), done.delete(id), new Uint8Array(out);
  };
  return { again, photo: ask('photo'), picture: ask('picture'), piece: ask('piece'), end() {}, close: async () => (await browser.close(), server.close()) };
}

/** Hides what it is given, for the tests of what is kept encrypted. */
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(`#${Buffer.from(s).toString('base64')}`), decryptString: (b) => Buffer.from(b.toString().slice(1), 'base64').toString() };
const spawn = (name) => new Worker(path.join(ROOT, 'src/main/photos', `${name}.js`), { execArgv: ['--disable-warning=ExperimentalWarning'] });
/** The same, but what a sentence means to the network is drawn by lot, always the same for the same words. */
const pretend = (name) => (name === 'worker' ? new Worker(path.join(__dirname, 'photos-worker.js'), { execArgv: ['--disable-warning=ExperimentalWarning'] }) : spawn(name));

module.exports = { facts, withFacts, darkroom, safe, spawn, pretend };
