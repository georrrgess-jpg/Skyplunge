'use strict';
// For the tests of photo search: runs the hidden page that opens pictures in Chromium, and the real processes of photo
// search in threads. Nothing of the person who runs it is touched.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { playwright } = require('./access-checks');
const { facts, withFacts } = require('./photos-facts');

const ROOT = path.join(__dirname, '..');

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
