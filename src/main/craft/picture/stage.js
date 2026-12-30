'use strict';
// A page that nobody sees and that reaches nothing: no network, no scripts of its own, no files. It is driven by Chromium’s own
// protocol, so that Electron on the user’s PC and a plain Chromium in the tests go exactly the same way.
//
//   const stage = await open();  await stage.show(html, { w, h });  await stage.ask(js);  await stage.shot({ scale });  await stage.close();

/** In Bob himself. */
async function electron() {
  const { BrowserWindow, session } = require('electron'), partition = 'bob-design', ses = session.fromPartition(partition);
  // Even what would slip through the page’s own policy ends here.
  ses.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(?:data:|about:|devtools:)/.test(d.url) }));
  ses.setPermissionRequestHandler((_, __, done) => done(false));
  const win = new BrowserWindow({ show: false, width: 800, height: 800, frame: false, transparent: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition, offscreen: true, backgroundThrottling: false, spellcheck: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await win.loadURL('about:blank');
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  const { debugger: d } = win.webContents;
  d.attach('1.3');
  return {
    send: (method, params = {}) => d.sendCommand(method, params), end: () => { if (!win.isDestroyed()) win.destroy(); },
    pdf: ({ w, h }) => win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, pageSize: { width: w / 96, height: h / 96 }, margins: { marginType: 'none' } }),
  };
}

let start = electron;
/** @param o { signal, ms: how long one step may take }  */
async function open({ signal, ms = 45000 } = {}) {
  const { send: raw, end, pdf } = await start();
  let over = false;
  const close = async () => { if (over) return; over = true; signal?.removeEventListener('abort', close); await end(); };
  if (signal?.aborted) { await close(); throw new Error('stopped'); }
  signal?.addEventListener('abort', close, { once: true });
  const timed = async (job) => {
    let timer;
    try {
      return await Promise.race([job, new Promise((_, no) => { timer = setTimeout(() => no(new Error('Rendering took too long, so I stopped it.')), ms); })]);
    } catch (e) {
      if (signal?.aborted) throw new Error('stopped');
      throw e;
    } finally { clearTimeout(timer); }
  };
  const send = (method, params) => timed(raw(method, params));
  const { frameTree } = await send('Page.getFrameTree');
  let size = { w: 800, h: 800 }, world = 0;
  const stage = {
    close,
    async show(html, { w, h }) {
      // A little larger than the page: at the very edge of the window Chromium paints half pixels from the opposite side.
      size = { w, h, W: Math.ceil(w) + 4, H: Math.ceil(h) + 4 };
      await send('Emulation.setDeviceMetricsOverride', { width: size.W, height: size.H, deviceScaleFactor: 1, mobile: false });
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
      world = (await send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'bob' })).executionContextId;
    },
    async ask(expression) {
      const r = await send('Runtime.evaluate', { expression, contextId: world, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] || r.exceptionDetails.text);
      return r.result.value;
    },
    /** @returns a PNG. @param clear: nothing behind it  @param part [x, y, w, h] of the page */
    async shot({ scale = 1, clear = false, jpeg = 0, part = null } = {}) {
      const [x, y, w, h] = part || [0, 0, Math.round(size.w * scale) / scale, Math.round(size.h * scale) / scale];
      await send('Emulation.setDeviceMetricsOverride', { width: size.W, height: size.H, deviceScaleFactor: scale, mobile: false });
      if (clear) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      try {
        const { data } = await send('Page.captureScreenshot', { format: jpeg ? 'jpeg' : 'png', ...(jpeg ? { quality: jpeg } : {}), captureBeyondViewport: false, clip: { x, y, width: w, height: h, scale: 1 } });
        return Buffer.from(data, 'base64');
      } finally {
        if (clear) await send('Emulation.setDefaultBackgroundColorOverride', {});
      }
    },
    pdf: async () => Buffer.from(await timed(pdf(size, send))),
  };
  return stage;
}

module.exports = { open, set start(f) { start = f || electron; } };
