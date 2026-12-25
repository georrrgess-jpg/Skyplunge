'use strict';
// Bob's own browser: windows that nobody sees, with cookies of their own, in
// which pages can do nothing but be pages. They get no permissions, no way to
// this PC or the home network, and no downloads without a yes. A window is only
// shown when the user has to do something in it.
const path = require('path');
const { BrowserWindow, Menu, session: sessions } = require('electron');
const { call } = require('./in-page');
const { Gate } = require('./address');

const PARTITION = 'persist:web';
const WORLD = 1021; // where Bob's own script lives, away from the page's
const SIZE = { width: 1280, height: 900 };
const LOAD_MS = 20000; // a page that has shown nothing by then is given up on
const SLOW_MS = 4000; // after that, what is there already is read, although something of the page is still under way
const THERE_MS = 900; // a page that has all its words and rests for so long need not wait for its last picture
const AGAIN_MS = 1200; // before a second try, when a server was busy or the line broke
const BUSY = new Set([429, 500, 502, 503, 504]);
const BROKE = /TIMED_OUT|CONNECTION_(?:RESET|CLOSED|ABORTED|REFUSED|FAILED)|EMPTY_RESPONSE|NETWORK_CHANGED|HTTP2_|QUIC_/;
const CALM_MS = 220; // nothing has changed for so long
const CALM_MOST = 3500; // some pages never come to rest
const REQUEST_MS = 3000; // a request that takes longer is one that stays open
const FRAMES = 4; // boxes of other sites in a page that are looked into

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new Error('stopped'));
  const stop = () => (clearTimeout(timer), reject(new Error('stopped')));
  const timer = setTimeout(() => (signal?.removeEventListener('abort', stop), resolve()), ms);
  signal?.addEventListener('abort', stop, { once: true });
});

class Browser {
  /**
   * @param ask (question) => Promise<boolean>, before a download
   * @param downloads () => the folder for them
   * @param allow hosts with port that may be private; only for tests
   */
  constructor({ ask, downloads, allow = [], workArea, icon, onSaved = () => {} }) {
    Object.assign(this, { ask, downloads, workArea, icon, onSaved });
    this.tabs = new Set();
    this.session = sessions.fromPartition(PARTITION);
    this.gate = new Gate({ allow, resolve: async (host) => (await this.session.resolveHost(host)).endpoints.map((e) => e.address) });
    this.busy = new Map(); // webContents id -> requests under way, with when they began
    this.agreed = new Set(); // addresses of downloads that the user said yes to
    this.guard();
  }

  guard() {
    const { session } = this;
    // Pages behave better when they know the browser; this is the one that it is, without the name of the program around it.
    session.setUserAgent(session.getUserAgent().replace(/ (?!Mozilla|AppleWebKit|Chrome|Safari)[\w.-]+\/[\d.]+(?= Chrome)/g, '').replace(/ Electron\/[\d.]+/, ''));
    session.setPermissionRequestHandler((_wc, _what, done) => done(false));
    session.setPermissionCheckHandler(() => false);
    session.setDevicePermissionHandler(() => false);
    session.webRequest.onBeforeRequest(async (d, done) => {
      const why = await this.gate.check(d.url, { frame: d.resourceType === 'mainFrame' && d.url !== 'about:blank' });
      if (why && d.resourceType === 'mainFrame') this.of(d.webContentsId)?.refuse(why);
      if (!why && d.resourceType === 'xhr') this.under(d.webContentsId).set(d.id, Date.now());
      done({ cancel: !!why });
    });
    const over = (d) => this.busy.get(d.webContentsId)?.delete(d.id);
    session.webRequest.onCompleted(over);
    session.webRequest.onErrorOccurred(over);
    session.on('will-download', (e, item, wc) => {
      const url = item.getURL();
      if (!this.agreed.delete(url)) {
        e.preventDefault(); // nothing is written before the yes
        this.offer(url, item.getFilename(), item.getTotalBytes(), wc);
        return;
      }
      const file = this.fresh(item.getFilename());
      item.setSavePath(file);
      item.once('done', (_e, how) => this.onSaved({ file, ok: how === 'completed' }));
    });
  }

  under(id) {
    if (!this.busy.has(id)) this.busy.set(id, new Map());
    return this.busy.get(id);
  }

  of(id) {
    return [...this.tabs].find((t) => t.id === id);
  }

  async offer(url, name, bytes, wc) {
    const tab = wc && this.of(wc.id);
    const size = bytes > 0 ? `, ${bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1e6).toFixed(1)} MB`}` : '';
    const host = URL.canParse(url) ? new URL(url).host || 'the page' : 'the page';
    const said = `Save “${name.slice(0, 80)}”${size}, from ${host}, to your Downloads?`;
    const pending = this.ask(said).then((yes) => {
      if (yes && tab?.alive) {
        this.agreed.add(url);
        tab.wc.downloadURL(url);
      }
      return yes;
    }, () => false);
    tab?.offered({ name, answer: pending });
  }

  /** A name in Downloads that is not taken. */
  fresh(name) {
    const fs = require('fs'), dir = this.downloads();
    const safe = path.basename(name).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim().slice(-120) || 'download', ext = path.extname(safe), stem = safe.slice(0, safe.length - ext.length);
    for (let n = 1; ; n++) {
      const file = path.join(dir, n > 1 ? `${stem} (${n})${ext}` : safe);
      if (!fs.existsSync(file)) return file;
    }
  }

  open() {
    const tab = new Tab(this);
    this.tabs.add(tab);
    return tab;
  }

  /** The sites with cookies in this browser. */
  async sites() {
    return [...new Set((await this.session.cookies.get({})).map((c) => c.domain.replace(/^\./, '')))];
  }

  /** Forgets one site altogether, which also signs out of it. */
  async forget(site) {
    const mine = (host) => host === site || host.endsWith(`.${site}`);
    const cookies = (await this.session.cookies.get({})).filter((c) => mine(c.domain.replace(/^\./, '')));
    const hosts = new Set([site, `www.${site}`, ...cookies.map((c) => c.domain.replace(/^\./, ''))]);
    for (const c of cookies) await this.session.cookies.remove(`http${c.secure ? 's' : ''}://${c.domain.replace(/^\./, '')}${c.path}`, c.name).catch(() => {});
    for (const h of hosts) for (const scheme of ['https', 'http']) await this.session.clearStorageData({ origin: `${scheme}://${h}` }).catch(() => {});
    await this.session.cookies.flushStore();
  }

  async clear() {
    await Promise.all([this.session.clearStorageData(), this.session.clearCache(), this.session.clearAuthCache()]);
  }

  close() {
    [...this.tabs].forEach((t) => t.close());
  }
}

class Tab {
  constructor(browser) {
    this.browser = browser;
    const web = { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, backgroundThrottling: false, disableDialogs: true, spellcheck: false, autoplayPolicy: 'document-user-activation-required' };
    this.win = new BrowserWindow({ ...SIZE, show: false, title: 'Bob’s browser', icon: browser.icon, backgroundColor: '#ffffff', webPreferences: web });
    this.wc = this.win.webContents;
    this.id = this.wc.id;
    this.shown = false;
    this.problem = '';
    this.begun = 0; // counts the pages, to notice that another one has come
    this.children = new Set();
    this.wire(web);
  }

  get alive() {
    return !this.win.isDestroyed();
  }

  wire(web) {
    const { win, wc, browser } = this;
    wc.setAudioMuted(true);
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    // A new window of the page opens in this one. Only while the user is in it may it be one of its own, as some sign-ins need that.
    wc.setWindowOpenHandler(({ url, referrer, postBody }) => {
      if (this.shown && /^https?:|^about:blank/.test(url)) return { action: 'allow', overrideBrowserWindowOptions: { width: 560, height: 720, icon: browser.icon, autoHideMenuBar: true, webPreferences: web } };
      if (!postBody && /^https?:/.test(url)) setImmediate(() => this.alive && wc.loadURL(url, { httpReferrer: referrer }).catch(() => {}));
      return { action: 'deny' };
    });
    wc.on('did-create-window', (child) => {
      this.children.add(child);
      child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      child.webContents.on('will-frame-navigate', refuse);
      child.on('page-title-updated', (e) => (e.preventDefault(), child.setTitle(titled(child.webContents))));
      child.on('closed', () => this.children.delete(child));
    });
    const refuse = (e) => /^(?:https?|about|blob|data):/.test(e.url) || e.preventDefault(); // no other programs are started from here
    wc.on('will-frame-navigate', refuse);
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.on('will-prevent-unload', (e) => e.preventDefault()); // "Leave this page?" would hold everything up
    wc.on('select-client-certificate', (e, _url, _list, done) => (e.preventDefault(), done()));
    wc.on('did-start-navigation', (d) => {
      if (!d.isMainFrame || d.isSameDocument) return;
      this.loading = true;
      this.arrived = false;
      this.begun++;
      browser.busy.delete(this.id);
    });
    wc.on('did-navigate', (_e, _url, code) => {
      this.arrived = true;
      this.status = code > 0 ? code : 0;
    });
    wc.on('dom-ready', () => (this.loading = false));
    wc.on('did-stop-loading', () => (this.loading = false));
    wc.on('did-fail-load', (_e, code, text, _url, main) => {
      if (!main || code === -3) return; // -3: it went somewhere else instead
      this.loading = false;
      this.broke = BROKE.test(text);
      this.problem ||= /NAME_NOT_RESOLVED/.test(text) ? 'there is no such site' : /INTERNET_DISCONNECTED|PROXY/.test(text) ? 'there is no connection to the internet' : `the page did not load (${text.replace(/^ERR_/, '').toLowerCase().replace(/_/g, ' ')})`;
    });
    wc.on('render-process-gone', () => (this.problem = 'the page crashed'));
    const name = () => this.alive && win.setTitle(titled(wc));
    win.on('page-title-updated', (e) => (e.preventDefault(), name()));
    wc.on('did-navigate', name);
    // The X puts it away. What becomes of the page is for whoever showed it.
    win.on('close', (e) => {
      if (this.closing) return;
      e.preventDefault();
      this.hide();
      this.onClosed?.();
    });
    win.on('closed', () => browser.tabs.delete(this));
  }

  refuse(why) {
    this.problem = why;
    this.loading = false;
  }

  /** Something was offered for download; the answer is told with the next look. */
  offered(download) {
    this.download = download;
    this.loading = false;
  }

  get url() {
    return this.alive ? this.wc.getURL() : '';
  }

  // --- going places ----------------------------------------------------------------------
  async go(url, signal) {
    const why = await this.browser.gate.check(url, { frame: true });
    if (why) throw new Error(why);
    // A server that is busy, or a line that breaks, is often there again a moment later.
    for (let tries = 0; ; tries++) {
      Object.assign(this, { problem: '', status: 0, broke: false, loading: true, arrived: false });
      this.wc.loadURL(url).catch(() => {}); // told by did-fail-load
      let failed = null;
      try {
        await this.settle(signal);
      } catch (e) {
        failed = e;
      }
      if (tries || signal?.aborted || !(failed ? this.broke : BUSY.has(this.status))) {
        if (failed) throw failed;
        return;
      }
      await sleep(AGAIN_MS, signal);
    }
  }

  async back(signal) {
    const { navigationHistory } = this.wc;
    if (!navigationHistory.canGoBack()) throw new Error('there is no page before this one');
    this.problem = '';
    navigationHistory.goBack();
    await sleep(40, signal);
    await this.settle(signal);
  }

  /** Waits until the page is there and has come to rest. */
  async settle(signal, { fresh = 60 } = {}) {
    await sleep(fresh, signal); // a press takes a moment to start something
    const { browser, id } = this, from = Date.now();
    for (let end = from + LOAD_MS, calm = 0; Date.now() < end && this.alive; await sleep(70, signal)) {
      if (this.problem || this.download) break;
      if (this.loading) {
        calm = 0;
        // Something in the page never comes, but what people read is there.
        if (this.arrived && Date.now() - from > SLOW_MS && (await this.run('words').catch(() => 0)) > 200) this.loading = false;
        continue;
      }
      calm ||= Date.now();
      const waiting = [...(browser.busy.get(id)?.values() || [])].filter((t) => Date.now() - t < REQUEST_MS).length;
      const { quiet = 0, ready, leaving } = (await this.run('still').catch(() => null)) || {};
      if (leaving) {
        calm = 0; // it is on its way to another page, which a busy computer has not begun to load yet
        continue;
      }
      if (Date.now() - calm > CALM_MOST || (!waiting && (ready === 'complete' ? quiet >= CALM_MS : quiet >= THERE_MS && Date.now() - calm >= THERE_MS))) break;
    }
    if (this.loading && !this.problem) this.problem = 'the page is taking too long';
    const { problem: trouble, download } = this;
    this.problem = '';
    if (download) {
      this.download = null;
      const yes = await download.answer;
      throw new Error(yes ? `“${download.name}” is being saved to Downloads; the page is still the one before` : `that is a file, “${download.name}”, and the user did not want it saved`);
    }
    if (trouble) throw new Error(trouble);
  }

  // --- in the page ---------------------------------------------------------------------------
  /** Calls a function of in-page.js. @param frame a box of another site in the page, or none for the page itself */
  async run(name, args = [], frame = null) {
    if (!this.alive) throw new Error('the window is gone');
    const code = call(name, ...args);
    const work = frame ? frame.executeJavaScript(code, true) : this.inside([{ code }]);
    // A page that is just being left never answers.
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error('the page does not answer')), 8000)));
    const out = await Promise.race([work, late]).finally(() => clearTimeout(timer));
    if (out?.error) throw new Error(out.error);
    return out?.ok;
  }

  /** The usual way waits until the last picture of the page has come, or for ever. This is the same without the wait. */
  inside(scripts) {
    const { wc } = this;
    return typeof wc._executeJavaScript === 'function' ? wc._executeJavaScript(WORLD, scripts, true) : wc.executeJavaScriptInIsolatedWorld(WORLD, scripts, true);
  }

  /** The boxes of other sites that hold something to read, such as a cookie wall. Those of the same site too. */
  frames() {
    if (!this.alive) return [];
    this.order ||= new Map(); // so that each keeps its place
    return this.wc.mainFrame.framesInSubtree.slice(1).filter((f) => !f.detached && /^https?:/.test(f.url) && !/recaptcha|hcaptcha|turnstile|challenges\.cloudflare|doubleclick|googlesyndication|adservice/i.test(f.url)).slice(0, FRAMES);
  }

  /** @returns what each frame shows, the page first */
  async look() {
    const page = { frame: null, ...(await this.run('look')) };
    const others = await Promise.all(this.frames().map(async (frame) => ({ frame, ...(await this.run('look', [], frame).catch(() => ({ lines: [] }))) })));
    return [page, ...others.filter((o) => o.lines.length)];
  }

  /**
   * Turns cookies down, in the page or in the box of whoever asks for them, and closes offers that lie over the page.
   * @param wanted the words of the job: what it is about is not closed
   */
  async refuseCookies(wanted = '') {
    for (const f of [null, ...this.frames()]) {
      const said = await this.run('refuse', [wanted.slice(0, 2000)], f).catch(() => '');
      if (said) return said;
    }
    return '';
  }

  /** Presses with a real mouse event where that hits the thing, or through the page when something lies over it. */
  async press({ i, frame }, { again = false } = {}) {
    if (!frame) {
      const p = await this.run('point', [i]);
      if (p.clear && !again) {
        const at = { x: Math.round(p.x), y: Math.round(p.y) };
        this.wc.sendInputEvent({ type: 'mouseMove', ...at });
        this.wc.sendInputEvent({ type: 'mouseDown', ...at, button: 'left', clickCount: 1 });
        this.wc.sendInputEvent({ type: 'mouseUp', ...at, button: 'left', clickCount: 1 });
        return;
      }
    }
    await this.run('press', [i], frame);
  }

  /** Types into a field. @returns what it holds then */
  async type({ i, frame }, text) {
    const same = (v) => String(v || '').replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim();
    if (!frame && text && (await this.run('enter', [i]))) {
      await this.wc.insertText(text);
      const now = await this.run('holds', [i]);
      if (same(now)) {
        // Boxes that suggest things listen for keys.
        this.wc.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' });
        this.wc.sendInputEvent({ type: 'keyUp', keyCode: 'Shift' });
        return now;
      }
    }
    return this.run('set', [i, text], frame);
  }

  enter() {
    for (const type of ['keyDown', 'char', 'keyUp']) this.wc.sendInputEvent({ type, keyCode: type === 'char' ? '\r' : 'Return' });
  }

  /** @returns a picture of the window as a data address, `width` wide */
  async picture(width = 768, quality = 70) {
    if (!this.alive) return '';
    const image = await Promise.race([this.wc.capturePage(), sleep(3000).then(() => null)]).catch(() => null);
    if (!image || image.isEmpty()) return '';
    return `data:image/jpeg;base64,${image.resize({ width, quality: 'good' }).toJPEG(quality).toString('base64')}`;
  }

  // --- for the user ------------------------------------------------------------------------------
  /**
   * Shows the window without taking the keyboard, so that what somebody is just typing elsewhere does not land in it.
   * @param acts [{ label, click }] for its menu
   */
  show(acts = []) {
    if (!this.alive) return;
    const { win, wc } = this, room = this.browser.workArea?.();
    this.shown = true;
    wc.setAudioMuted(false);
    win.setMenu(Menu.buildFromTemplate([
      ...acts.map((a) => ({ label: a.label, click: () => a.click() })),
      { label: 'Back', click: () => wc.navigationHistory.canGoBack() && wc.navigationHistory.goBack() },
      { label: 'Reload', click: () => wc.reload() },
    ]));
    win.setMenuBarVisibility(true);
    if (room && !win.isVisible()) {
      const width = Math.min(SIZE.width, room.width - 40), height = Math.min(SIZE.height, room.height - 60);
      win.setBounds({ width, height, x: Math.round(room.x + (room.width - width) / 2), y: Math.round(room.y + (room.height - height) / 2) });
    }
    win.setTitle(titled(wc));
    win.showInactive();
    win.moveTop();
    win.flashFrame?.(true);
  }

  hide() {
    if (!this.alive) return;
    this.shown = false;
    this.children.forEach((c) => c.isDestroyed() || c.destroy());
    this.wc.setAudioMuted(true);
    this.win.flashFrame?.(false);
    this.win.hide();
  }

  close() {
    if (!this.alive) return;
    this.closing = true;
    this.children.forEach((c) => c.isDestroyed() || c.destroy());
    this.browser.tabs.delete(this);
    this.browser.busy.delete(this.id);
    this.win.destroy();
  }
}

/** The site comes first, so that nobody types a password into the wrong one. */
function titled(wc) {
  const url = wc.getURL(), u = URL.canParse(url) ? new URL(url) : null;
  return `${u?.host ? `${u.protocol === 'https:' ? '' : 'Not secure: '}${u.host}  ·  ` : ''}Bob’s browser`;
}

module.exports = { Browser, Tab, PARTITION };
