'use strict';
// The stage of src/main/craft/picture in a plain Chromium, for tests without Electron.
let playwright = null;
try { playwright = require('playwright'); } catch { try { playwright = require('/opt/node22/lib/node_modules/playwright'); } catch {} }

let browser = null;
async function start() {
  browser ||= await playwright.chromium.launch();
  const context = await browser.newContext(), page = await context.newPage(), cdp = await context.newCDPSession(page), asked = [];
  await context.route('**/*', (r) => { asked.push(r.request().url()); return r.abort(); });
  start.asked = asked;
  return {
    send: (m, p = {}) => cdp.send(m, p), end: () => context.close(),
    pdf: async ({ w, h }, send) => Buffer.from((await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, paperWidth: w / 96, paperHeight: h / 96, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 })).data, 'base64'),
  };
}
const close = async () => { await browser?.close(); browser = null; };

module.exports = { start, close, there: !!playwright };
