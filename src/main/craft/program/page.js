'use strict';
// Looks at a page as a person would, in a window that nobody sees: opens it from its folder, reads what goes wrong, presses
// what can be pressed, plays what can be played, and takes pictures at the size of a desk and of a phone. The window has no way
// to the internet and sees no file but those of the program itself; it is in the sandbox of the browser, as any website.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { fileURLToPath, pathToFileURL } = require('url');
const inside = require('./inside');
const { clock, KEYS, told } = require('./clock');

const LOAD_MS = 12000, ASK_MS = 8000, ALL_MS = 75000;
const DESK = { width: 1280, height: 800, phone: false }, PHONE = { width: 390, height: 844, phone: true };
const MOST_PRESSED = 28, MOST_PAGES = 6, TALL = 2000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const late = (p, ms, why) => { let t; return Promise.race([p, new Promise((_, no) => (t = setTimeout(() => no(Object.assign(new Error(why), { hangs: true })), ms)))]).finally(() => clearTimeout(t)); };
const HANGS = 'The page stopped answering: there is a loop in it that never ends, or that takes far too long. Find it, and let long work be done in pieces.';

let turn = Promise.resolve(); // one page at a time; several would make each other slow, and a slow page looks broken
const inTurn = (work) => { const mine = turn.then(work); turn = mine.catch(() => {}); return mine; };

class Room {
  /** @param dir all that the page may see  @param electron for tests  @param hosts what it is allowed to want from the internet; it doesn't get that here either */
  constructor({ dir, electron = require('electron'), hosts = [] }) {
    this.dir = fs.realpathSync(dir);
    Object.assign(this, { electron, hosts, wrong: [], asked: [], outside: [], own: [], gone: false });
  }

  async open() {
    const { BrowserWindow, session } = this.electron, partition = `bob-program-${randomUUID()}`; // without "persist:" nothing of it is kept
    const s = (this.session = session.fromPartition(partition));
    s.setPermissionRequestHandler((_w, _p, done) => done(false));
    s.setPermissionCheckHandler(() => false);
    s.on('will-download', (e) => e.preventDefault());
    await s.setProxy({ mode: 'fixed_servers', proxyRules: '127.0.0.1:9', proxyBypassRules: '<-loopback>' }); // even what slips by the next lines ends here
    s.webRequest.onBeforeRequest((d, done) => done({ cancel: !this.may(d) }));
    const w = (this.win = new BrowserWindow({ show: false, width: DESK.width, height: DESK.height, webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false, offscreen: true, backgroundThrottling: false, disableDialogs: true, spellcheck: false, webgl: true, autoplayPolicy: 'user-gesture-required' } }));
    const wc = (this.wc = w.webContents);
    wc.setAudioMuted(true);
    wc.setWebRTCIPHandlingPolicy?.('disable_non_proxied_udp');
    wc.setWindowOpenHandler(({ url }) => (this.outside.push(url), { action: 'deny' }));
    wc.on('will-frame-navigate', (e) => { if (!this.mine(e.url)) { e.preventDefault(); if (e.isMainFrame !== false) this.outside.push(e.url); } });
    wc.on('render-process-gone', () => (this.gone = true));
    await w.loadURL('about:blank');
    wc.debugger.attach('1.3');
    wc.debugger.on('message', (_e, method, p) => this.hear(method, p));
    for (const m of ['Page.enable', 'Runtime.enable', 'Log.enable']) await this.cdp(m);
    await this.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${inside.before})()` });
  }

  mine(url) {
    if (!/^file:/i.test(url)) return /^(?:about:|data:|blob:)/i.test(url);
    try { const at = path.relative(this.dir, fileURLToPath(url)); return !!at && !at.startsWith('..') && !path.isAbsolute(at); } catch { return false; }
  }
  may({ url, resourceType }) {
    if (/^devtools:/i.test(url)) return true;
    if (/^file:/i.test(url) && ['xhr', 'webSocket', 'ping', 'other'].includes(resourceType) && this.mine(url)) { // the user's browser refuses this for a page that is opened from a folder
      this.add(this.own, path.relative(this.dir, fileURLToPath(url)));
      return false;
    }
    if (this.mine(url)) return true;
    this.add(this.asked, url.slice(0, 200));
    return false;
  }
  add(list, what) { if (list.length < 12 && !list.includes(what)) list.push(what); }

  hear(method, p) {
    const at = (url, line) => (url && line >= 0 ? ` (${this.short(url)}:${line + 1})` : '');
    if (method === 'Runtime.exceptionThrown') {
      const x = p.exceptionDetails, text = (x.exception?.description || x.exception?.value || x.text || '').toString().split('\n')[0], f = x.stackTrace?.callFrames?.[0];
      this.add(this.wrong, `${/^uncaught/i.test(text) ? '' : x.text?.startsWith('Uncaught (in promise)') ? 'In a promise: ' : ''}${text}${at(f?.url || x.url, f?.lineNumber ?? x.lineNumber)}`);
    } else if (method === 'Runtime.consoleAPICalled' && p.type === 'error') {
      this.add(this.wrong, `console.error: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 200)}${at(p.stackTrace?.callFrames?.[0]?.url, p.stackTrace?.callFrames?.[0]?.lineNumber)}`);
    } else if (method === 'Log.entryAdded' && p.entry.level === 'error') {
      const e = p.entry;
      if (e.source === 'network' && !this.mine(e.url || '')) return; // told apart in `asked`
      if (/ERR_BLOCKED_BY_CLIENT/.test(e.text)) return;
      this.add(this.wrong, `${e.text}${e.url ? ` (${this.short(e.url)}${e.lineNumber ? `:${e.lineNumber + 1}` : ''})` : ''}`);
    }
  }
  short(url) { try { return /^file:/.test(url) ? path.relative(this.dir, fileURLToPath(url)).split(path.sep).join('/') : url.slice(0, 80); } catch { return url.slice(0, 80); } }

  cdp(method, params, ms = ASK_MS) {
    if (this.gone) return Promise.reject(Object.assign(new Error(HANGS), { hangs: true }));
    return late(this.wc.debugger.sendCommand(method, params), ms, HANGS);
  }
  async ask(fn, arg, ms) {
    const r = await this.cdp('Runtime.evaluate', { expression: `(${fn})(${arg === undefined ? '' : JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true, includeCommandLineAPI: true }, ms);
    if (r.exceptionDetails) throw new Error(`Looking at the page failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
  async size({ width, height, phone }) {
    await this.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone });
    await this.cdp('Emulation.setTouchEmulationEnabled', { enabled: phone });
  }
  /** @param kept whether it finds what it has saved, as on the next day; otherwise it is there for the first time */
  async load(name, kept = false) {
    if (!kept) await this.ask(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} });
    const url = pathToFileURL(path.join(this.dir, ...name.split('/'))).href;
    await late(this.win.loadURL(url).catch((e) => { if (!/ERR_ABORTED/.test(e.message)) throw e; }), LOAD_MS, HANGS);
    await sleep(250); // for what the page begins with
  }
  async shot(tall = 0) {
    const size = tall ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: tall.width, height: tall.height, scale: 1 } } : {};
    return (await this.cdp('Page.captureScreenshot', { format: 'png', ...size }, 15000)).data;
  }
  /** What only comes when somebody scrolls is there afterwards. */
  scroll() {
    return this.ask(async () => {
      const step = innerHeight * 0.8, end = Math.min(document.documentElement.scrollHeight, 12000);
      for (let y = 0; y < end; y += step) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 40)); }
      scrollTo({ top: 0, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 350));
    });
  }

  async press({ x, y }, phone) {
    if (phone) {
      await this.cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await this.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
    await sleep(90);
  }
  async key(k, type) { await this.cdp('Input.dispatchKeyEvent', { type, key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, ...(type === 'keyDown' && k.key.length === 1 ? { text: k.key } : {}) }); }

  close() {
    try { this.wc?.debugger.detach(); } catch {}
    if (this.gone || this.stuck) try { this.wc?.forcefullyCrashRenderer(); } catch {}
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.session?.clearStorageData?.().catch(() => {});
  }
}

// What takes away, or changes only the light, comes last: the picture of the page in use is taken before, with something in it.
const TAKES = /^(?:delete|remove|clear|reset|undo|start over|less|minus|take|subtract|decrease|[-−–]$)|\b(?:dark|light|theme|night)\b|[🌙☀🌓]/iu, GIVES = /^(?:\+|add\b|one more|another|log\b|plus\b|increase|more$)|^(?:a|an|one) \p{L}+$/iu;

/**
 * Presses everything once, and what seemed dead a second time after the rest, as “Pause” does nothing before “Start”.
 * @param full called when the page has the most in it
 */
async function pressAll(room, main, full = async () => {}) {
  const out = { pressed: 0, dead: [], still: [], covered: [], theme: null };
  const seen = new Set();
  let list = await room.ask(inside.pressable), next = list.length;
  const later = [];
  const one = async (b, again) => {
    const at = await room.ask(inside.spot, { n: b.n });
    if (!at) return;
    if (!at.free) { if (again) out.covered.push(`“${b.words || b.tag}” is covered by ${at.by}`); else later.push(b); return; }
    await sleep(15);
    const was = await room.ask(inside.state);
    await room.press(at);
    out.pressed++;
    if (room.gone) throw Object.assign(new Error(HANGS), { hangs: true });
    if (!room.wc.getURL().startsWith(pathToFileURL(path.join(room.dir, ...main.split('/'))).href)) { await room.load(main, true); list = []; later.length = 0; return; } // a link to another page of it
    let same = (await room.ask(inside.state)) === was;
    if (same) { await sleep(350); same = (await room.ask(inside.state)) === was; }
    // One entry says little about how a list or a chart looks.
    if (!same && !again && GIVES.test(b.words)) for (let i = 0; i < 3; i++) { await room.ask(inside.fill); const spot = await room.ask(inside.spot, { n: b.n }); if (!spot?.free) break; await room.press(spot); }
    if (same && !again) later.push(b);
    else if (same && b.href.length > 1) return; // a link to a place that is in sight already
    else if (same) (b.listens ? out.still : out.dead).push(b.words || `<${b.tag.toLowerCase()}>`);
    if (/\b(?:dark|light|theme|night)\b|🌙|☀|🌓/iu.test(b.words) && !out.theme) out.theme = (await sleep(450), await room.ask(inside.audit, { phone: false }));
  };
  for (let i = 0; i < list.length && out.pressed < MOST_PRESSED; i++) {
    const b = list[i], key = `${b.tag}${b.words}`;
    if ([...seen].filter((s) => s === key).length || seen.has(key)) continue; // ten rows with the same button are tried once
    seen.add(key);
    if (!b.listens) { out.dead.push(b.words || `<${b.tag.toLowerCase()}>`); continue; }
    if (TAKES.test(b.words)) { later.push(b); continue; } // the rest wants something to work with
    await one(b, false);
    const more = await room.ask(inside.pressable, { first: next }); // what has only come up now
    next += more.length;
    list.push(...more);
    if (more.length) await room.ask(inside.fill);
  }
  await full();
  for (const b of later.splice(0, 10)) await one(b, true);
  return out;
}

/** The game with the same luck and time, without a key and with each of those it names. */
async function play(room, main, keys) {
  const script = await room.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${clock})()` });
  const begin = ({ enter, space }) => {
    const b = [...document.querySelectorAll('button,[role="button"]')].find((x) => !x.disabled && x.getClientRects().length && /\b(?:start|play|begin|new game|go)\b|▶/i.test(x.innerText || x.getAttribute('aria-label') || ''));
    window.__bobClock.run(300);
    if (b) b.click();
    else { document.querySelector('canvas')?.click(); for (const k of [enter, space]) { window.__bobClock.key('keydown', k); window.__bobClock.key('keyup', k); } }
    document.activeElement?.blur?.();
    return window.__bobClock.run(400);
  };
  const go = (k) => window.__bobClock.run(700, k);
  const marks = async (k) => {
    await room.load(main);
    await room.ask(begin, { enter: KEYS.enter, space: KEYS.space }, 15000);
    const r = await room.ask(go, k || undefined, 15000);
    return { r, mark: await room.ask(inside.state) };
  };
  const out = { keys: [], silent: [], each: 0, wrong: '' };
  try {
    const none = await marks(null);
    out.each = none.r.each;
    out.wrong = none.r.wrong;
    for (const k of keys) {
      const with_ = await marks(KEYS[k]);
      out.wrong ||= with_.r.wrong;
      (with_.mark === none.mark ? out.silent : out.keys).push(k);
      if (out.keys.length > 1) break; // they work
    }
  } finally {
    await room.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier }).catch(() => {});
  }
  return out;
}

/** Several pictures as one, since every picture that the model looks at is paid for. */
const together = (room, parts) => room.ask(async (list) => {
  const images = await Promise.all(list.map(async ({ data, w }) => { const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode(); return { i, w }; }));
  const c = document.createElement('canvas'), gap = 24, high = 844;
  const slices = images.flatMap(({ i, w }) => (w ? [{ i, y: 0, h: Math.min(i.height, 844), k: Math.min(1, high / i.height) }] : Array.from({ length: Math.min(3, Math.ceil(i.height / high)) }, (_, n) => ({ i, y: n * high, h: Math.min(high, i.height - n * high), k: 1 }))));
  c.width = slices.reduce((n, s) => n + s.i.width * s.k + gap, gap);
  c.height = high + 2 * gap;
  const g = c.getContext('2d');
  g.fillStyle = '#7a7f87';
  g.fillRect(0, 0, c.width, c.height);
  let x = gap;
  for (const s of slices) { g.drawImage(s.i, 0, s.y, s.i.width, s.h, x, gap, s.i.width * s.k, s.h * s.k); x += s.i.width * s.k + gap; }
  return c.toDataURL('image/png').split(',')[1];
}, parts, 15000);

/**
 * @param o { dir: where the files are, main: 'index.html', pages: other pages of it, text: what its README says, dark: whether it has colours for a dark Windows, out: folder for the pictures, hosts, signal, step, electron }
 * @returns { report, pictures: [desktop, phone and in use] }. Throws { mend: true } when the page never comes to rest
 */
const look = (o) => inTurn(() => looking(o));
async function looking({ dir, main, pages = [], text = '', dark = false, out, hosts = [], signal, step = () => {}, electron }) {
  const room = new Room({ dir, electron, hosts }), report = { wrong: room.wrong, asked: room.asked, own: room.own, pages: {}, press: null, play: null, again: [], did: null };
  const stop = () => room.close();
  if (signal?.aborted) throw new Error('stopped');
  signal?.addEventListener('abort', stop, { once: true });
  const work = async () => {
    await room.open();
    const pictures = [];
    step('Looking at it on a desktop and on a phone');
    for (const name of [main, ...pages.filter((p) => p !== main)].slice(0, MOST_PAGES)) {
      const about = (report.pages[name] = {});
      for (const size of [DESK, PHONE]) {
        await room.size(size);
        await room.load(name);
        await room.scroll();
        const a = (about[size.phone ? 'phone' : 'desk'] = await room.ask(inside.audit, { phone: size.phone }));
        if (name !== main) continue;
        const height = Math.min(Math.max(size.height, a.high), size.phone ? 2 * size.height : TALL);
        pictures.push({ data: await room.shot(height > size.height ? { width: size.width, height } : 0), w: 0 });
      }
    }
    // As people whose Windows is dark see it, when the page has something to say about that.
    await room.size(DESK);
    if (dark) {
      await room.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
      await room.load(main);
      report.dark = await room.ask(inside.audit, { phone: false });
      await room.cdp('Emulation.setEmulatedMedia', { features: [] });
    }
    step('Using it');
    const beside = [];
    for (const name of pages.filter((p) => p !== main).slice(0, MOST_PAGES - 1)) {
      await room.load(name);
      await room.ask(inside.fill);
      beside.push([name, await pressAll(room, name)]);
    }
    await room.load(main);
    const heard = await room.ask(inside.keysHeard), says = `${await room.ask(() => document.body.innerText)}\n${text.slice(0, 4000)}`, keys = told(says), game = report.pages[main].desk.canvases.length > 0 || /\b(?:game|score|lives|level)\b/i.test(says);
    await room.ask(inside.fill);
    let used = null; // a game is played for its picture, see below
    report.press = await pressAll(room, main, async () => {
      if (game) return;
      await room.ask(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); scrollTo({ top: 0, behavior: 'instant' }); });
      await sleep(700); // for what comes in slowly
      used = await room.shot();
      report.hollow = await room.ask(inside.hollow);
    });
    for (const [name, p] of beside) {
      report.press.pressed += p.pressed;
      report.press.theme ||= p.theme;
      for (const k of ['dead', 'still', 'covered']) report.press[k].push(...p[k].filter((w) => !report.press[k].includes(w)).map((w) => `${w} (${name})`));
    }
    if (game && keys.length) {
      report.play = { ...(heard.length || (await room.ask(inside.keysHeard)).length ? await play(room, main, keys) : { keys: [], silent: keys, deaf: true, each: 0, wrong: '' }), told: keys };
      await room.load(main);
      const start = (await room.ask(inside.pressable)).find((b) => /\b(?:start|play|begin|new game|go)\b|▶/i.test(b.words)), at = start && (await room.ask(inside.spot, { n: start.n }));
      if (at) await room.press(at); else for (const k of ['enter', 'space']) { await room.key(KEYS[k], 'keyDown'); await room.key(KEYS[k], 'keyUp'); }
      for (const k of keys.slice(0, 4)) { await room.key(KEYS[k], 'keyDown'); await sleep(180); await room.key(KEYS[k], 'keyUp'); }
    }
    report.did = await room.ask(inside.kept);
    pictures.push({ data: used || (await room.shot()), w: 1 });
    // What it has kept has to be readable for it the next time.
    const until = room.wrong.length;
    await room.load(main, true);
    await sleep(150);
    report.again = room.wrong.slice(until);
    report.outside = room.outside.slice(0, 8);
    await room.size(DESK);
    await room.win.loadURL('about:blank');
    const files = [path.join(out, 'desktop.png'), path.join(out, 'phone-and-use.png')];
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(files[0], Buffer.from(pictures[0].data, 'base64'));
    fs.writeFileSync(files[1], Buffer.from(await together(room, pictures.slice(1)), 'base64'));
    return { report, pictures: files };
  };
  try {
    return await late(work(), ALL_MS, HANGS);
  } catch (e) {
    if (signal?.aborted) throw new Error('stopped');
    if (e.hangs) { room.stuck = true; throw Object.assign(new Error(HANGS), { mend: true }); }
    throw e;
  } finally {
    signal?.removeEventListener('abort', stop);
    room.close();
  }
}

/** Runs a script in the same closed room, for the tests of small tools. @returns what `fn` gives */
const within = (fn, arg, { dir, ms = 20000, signal, electron }) => inTurn(async () => {
  const room = new Room({ dir, electron }), stop = () => room.close();
  if (signal?.aborted) throw new Error('stopped');
  signal?.addEventListener('abort', stop, { once: true });
  try {
    await room.open();
    return await room.ask(fn, arg, ms);
  } catch (e) {
    if (signal?.aborted) throw new Error('stopped');
    if (e.hangs) { room.stuck = true; throw Object.assign(new Error('The tests never came to an end: there is a loop in them or in the program that does not stop.'), { mend: true }); }
    throw e;
  } finally {
    signal?.removeEventListener('abort', stop);
    room.close();
  }
});

module.exports = { look, within, HANGS };
