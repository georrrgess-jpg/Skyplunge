'use strict';
// A real browser with the real extension in it, and Bob's real end of the link: the extension as build.js makes it, put
// into its folder and registered by host-setup.js, a native messaging host that the browser starts itself, the
// controller of host.js, and the page in between. On Windows the host is the compiled relay and the registration stands
// in the registry of the test machine. Elsewhere relay-stand-in.js takes its place, and nothing else is different.
//
// Pages are given to the browser by the debugger under an address that exists nowhere; nothing goes out to the network.
const { home } = require('./own-home');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');

const ID = 'jijickbbihkinhfaedbphfjhelpidnhi', ORIGIN = 'https://bob.invalid';
const WIN = process.platform === 'win32';
const PLACES = { chrome: 'Google\\Chrome\\Application\\chrome.exe', edge: 'Microsoft\\Edge\\Application\\msedge.exe' };
function program(browser = 'chrome') {
  if (!WIN) return [process.env.BOB_TEST_CHROME, '/usr/bin/chromium', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f)) || '';
  return [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map((base) => path.join(base, PLACES[browser])).find((f) => fs.existsSync(f)) || '';
}
async function until(what, name, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) { const v = await what(); if (v) return v; }
  throw new Error(`it stopped here: ${name}`);
}

/** The browser and its debugger, over a private pipe: no port is opened. */
function debug(exe, profile, headless = true) {
  const child = spawn(exe, [...(headless ? ['--headless=new'] : []), '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-breakpad', '--disable-domain-reliability',
    '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', '--mute-audio', '--window-size=1100,860', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const waiting = new Map(), heard = [];
  let id = 0, rest = '';
  child.stdio[3].on('error', () => {});
  child.stdio[4].setEncoding('utf8').on('data', (d) => {
    const all = (rest + d).split('\0');
    rest = all.pop();
    for (const raw of all) {
      const m = JSON.parse(raw), w = waiting.get(m.id);
      if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.yes(m.result); }
      else for (const f of heard) f(m);
    }
  }).on('error', () => {});
  const over = new Promise((resolve) => child.once('exit', resolve));
  over.then(() => { for (const w of waiting.values()) w.no(new Error('the browser is gone')); });
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => {
    const n = ++id, late = setTimeout(() => { waiting.delete(n); no(new Error(`${method} took too long`)); }, 30000);
    waiting.set(n, { yes: (v) => (clearTimeout(late), yes(v)), no: (e) => (clearTimeout(late), no(e)) });
    child.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
  });
  /** @param pages (url) => the text of a page, for a tab whose addresses exist only here */
  async function tab(url, pages = null) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const say = (method, params) => send(method, params, sessionId);
    const evaluate = async (fn, arg) => {
      const expression = typeof fn === 'string' ? fn : `(${fn})(${JSON.stringify(arg) ?? ''})`;
      const r = await say('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    if (pages) {
      heard.push((m) => {
        if (m.sessionId !== sessionId || m.method !== 'Fetch.requestPaused') return;
        const html = pages(m.params.request.url), type = m.params.resourceType === 'Document';
        say('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: type ? 200 : 404, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
          body: Buffer.from(type ? html : '').toString('base64') }).catch(() => {});
      });
      await say('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    }
    await say('Page.enable');
    await say('Page.navigate', { url });
    await until(() => evaluate(`location.href !== 'about:blank' && document.readyState === 'complete'`).catch(() => false), `the page ${url}`);
    return { evaluate, say, targetId, close: () => send('Target.closeTarget', { targetId }).catch(() => {}),
      /** A press as a person makes it, in the middle of the thing that `find` gives. */
      async press(find) {
        const at = await until(() => evaluate(`(() => { const e = (${find})(); if (!e || !e.checkVisibility()) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`), `something to press: ${find}`);
        for (const type of ['mousePressed', 'mouseReleased']) await say('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
      } };
  }
  return { child, send, tab, over, async close() { await Promise.race([send('Browser.close').catch(() => {}), sleep(3000)]); await Promise.race([over, sleep(4000)]); child.kill('SIGKILL'); } };
}

/**
 * @param bob the folder of the Bob whose end is used  @param extension the folder of the Bob whose extension is loaded
 * @param folder one from before, with its browser as it was  @param web a browser from before that is still open
 */
async function start({ bob = path.join(__dirname, '..'), extension = bob, browser = 'chrome', headless = true, folder = '', load = true, web = null, callbacks = {} } = {}) {
  const exe = program(browser);
  if (!exe) throw new Error('no browser to test with');
  const from = (file) => require(path.join(bob, file));
  const at = folder || fs.mkdtempSync(path.join(WIN ? home : os.tmpdir(), 'bob-real-')), profile = path.join(at, 'profile');
  const { createSetup } = from('src/main/browser-link/host-setup.js');
  const resources = WIN ? path.join(bob, 'dist') : path.join(at, 'resources'), registered = path.join(at, 'registry.json');
  const built = path.join(resources, 'browser-host-63', 'BobBrowserHost.exe');
  if (!WIN || !fs.existsSync(built)) require(path.join(extension, 'browser-extension/build.js')).build(path.join(resources, 'browser-63'));
  let registry;
  if (WIN) {
    // Only a machine that is thrown away afterwards: this writes a registration for the browser of whoever is signed in.
    if (!process.env.CI) throw new Error('only on a test machine');
    if (!fs.existsSync(built)) require(path.join(bob, 'browser-host/build.js')).build(path.dirname(built));
  } else {
    const relay = built;
    fs.mkdirSync(path.dirname(relay), { recursive: true });
    fs.writeFileSync(relay, `#!${process.execPath}\nrequire(${JSON.stringify(path.join(__dirname, 'relay-stand-in.js'))})(${JSON.stringify(at)}, process.argv.slice(2));\n`, { mode: 0o755 });
    const all = fs.existsSync(registered) ? JSON.parse(fs.readFileSync(registered, 'utf8')) : {}, save = () => fs.writeFileSync(registered, JSON.stringify(all));
    // Here the browser looks into its profile and not into a registry.
    const entry = path.join(profile, 'NativeMessagingHosts', 'com.skyplunge.bob.json');
    registry = { read: (key) => all[key] ?? null, remove: (key) => { delete all[key]; save(); fs.rmSync(entry, { force: true }); },
      write: (key, file) => { all[key] = file; save(); if (/Chrome/.test(key)) { fs.mkdirSync(path.dirname(entry), { recursive: true }); fs.copyFileSync(file, entry); } } };
  }
  const setup = createSetup({ app: { getPath: () => at } }, resources, ...(registry ? [registry] : []));
  const { controller } = from('src/main/browser-link/host.js');
  const host = controller(setup, callbacks);
  if (!host.status().configured.includes(browser)) {
    const made = await host.setup(browser);
    if (!made.ok) throw new Error(made.message);
  }
  const again = !!web, place = host.place(browser).path;
  web ||= debug(exe, profile, headless);
  if (load && !again) {
    // As with anybody who has loaded it by hand. Without this switch the browser takes no Reload.
    const own = await web.tab(browser === 'edge' ? 'edge://extensions/' : 'chrome://extensions/');
    await own.evaluate(() => new Promise((yes) => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, () => yes(void chrome.runtime.lastError))));
    await own.close();
    const { id } = await web.send('Extensions.loadUnpacked', { path: place });
    if (id !== ID) throw new Error('the extension has another name than the relay expects');
  }
  const linked = () => until(() => host.status().connected.includes(browser), 'the extension connects');
  if (again) {
    // Bob came back while the browser stayed open. The extension looks for him when its button is pressed.
    const p = await web.tab(`chrome-extension://${ID}/access.html#sites`);
    await p.evaluate(() => chrome.runtime.sendMessage({ type: 'connect' }));
    await linked();
    await p.close();
  } else await linked();

  /** What Reload on the card of the extension does. */
  async function reload() {
    const own = await web.tab(browser === 'edge' ? 'edge://extensions/' : 'chrome://extensions/');
    await own.evaluate((ID) => new Promise((yes) => chrome.developerPrivate.reload(ID, { failQuietly: true }, () => yes(void chrome.runtime.lastError))), ID);
    await own.close();
  }
  /** The extension's own page, as a tab of its own. */
  const panel = () => web.tab(`chrome-extension://${ID}/access.html#sites`);
  /** Says yes to a site the way a person does: its address, "Always", and the button under the words. */
  async function allow(site = ORIGIN) {
    // The browser's own question has no window here, so its yes comes from the page where it keeps such things.
    const own = await web.tab(browser === 'edge' ? 'edge://extensions/' : 'chrome://extensions/');
    await own.evaluate(({ ID, site }) => new Promise((yes) => chrome.developerPrivate.addHostPermission(ID, `${site}/*`, () => yes(void chrome.runtime.lastError))), { ID, site });
    const p = await panel();
    await p.evaluate(async ({ site }) => {
      await chrome.runtime.sendMessage({ type: 'intend', what: 'site', origins: [site], choice: 'always' });
      const yes = await chrome.permissions.request({ origins: [`${site}/*`] });
      await chrome.runtime.sendMessage({ type: 'settle' });
      return yes;
    }, { site });
    const state = await p.evaluate(() => chrome.runtime.sendMessage({ type: 'list' }));
    await own.close();
    await p.close();
    if (!state.result.some((g) => g.origin === site && g.permission === 'always')) throw new Error(`the site was not taken: ${JSON.stringify(state)}`);
  }
  return { host, web, browser, setup, folder: at, place, panel, allow, reload, linked, bob,
    async stop({ keep = false, open = false } = {}) {
      if (!keep) await host.remove(browser).catch(() => {});
      host.close();
      if (open) return; // the browser stays
      await web.close();
      if (!keep) fs.rmSync(at, { recursive: true, force: true, maxRetries: 5 });
    } };
}

/** Bob in front of one page of link-world.js in that browser, in the shape that solve() of link-bench.js wants. */
async function rig(real, task, over = {}) {
  const { host, web, bob, browser } = real, from = (file) => require(path.join(bob, file));
  const { bindAgent } = from('src/main/browser-link/agent.js'), { Outside } = from('src/main/outside.js');
  const html = `<!doctype html><meta charset="utf-8"><title>${/<h1[^>]*>([^<]*)/.exec(task.html)?.[1] || 'Page'}</title><body>${task.html}<script>{${task.js}}</script>`;
  const page = await web.tab(`${ORIGIN}/play.html`, () => html);
  await web.send('Target.activateTarget', { targetId: page.targetId });
  const stats = { asked: 0, calls: 0, reads: 0 }, NAME = browser === 'edge' ? 'Microsoft​ Edge' : 'Google Chrome', exe = browser === 'edge' ? 'msedge.exe' : 'chrome.exe';
  let title = await page.evaluate(() => document.title);
  const front = () => ({ id: 41, exe, title: `${title} - ${NAME}`, x: 0, y: 0, width: 1100, height: 860 });
  const agent = { running: true, wish: task.wish, request: task.wish, outside: new Outside(), front, refused: false,
    askApproval: async (q) => { stats.asked++; return over.answer ? over.answer(q) : { yes: true }; }, browsers: { said: '', wantedExe: () => null, find: () => null } };
  const ctx = { agent, settings: { get: () => 'risky', key: () => '' }, talk: { emit() {} }, input: { windowInfo: front, listWindows: () => [front()] },
    uia: { address: async () => { title = await page.evaluate(() => document.title); return { address: await page.evaluate(() => location.href), hidden: false }; } } };
  const counted = { ...host, request: (b, body, o) => { stats.calls++; if (body.op === 'read') stats.reads++; over.sent?.push(body); return host.request(b, body, o); } };
  const link = bindAgent(ctx, counted, { add() {}, sites: () => [] }, () => {}, () => false);
  return { page, link, agent, stats, end: async () => { await link.finish(); await page.close(); } };
}

module.exports = { start, rig, program, until, debug, ORIGIN, ID };
