'use strict';
// A tab of the background browser for tests: the same few doors that src/main/web/browser.js has, with Chromium behind them.
const { playwright } = require('./access-checks');

async function tabs() {
  const browser = await playwright().chromium.launch(), context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  return { close: () => browser.close(), async open() {
    const page = await context.newPage(), tab = { page, status: 0, gone: [],
      get url() { return page.url(); },
      async go(url) { const r = await page.goto(url, { waitUntil: 'load' }); tab.status = r?.status() || 0; tab.said = r ? await r.allHeaders() : {}; tab.gone.push(url); },
      settle: () => page.waitForLoadState('load'),
      inside: async ([{ code }]) => page.evaluate(code),
      close: () => page.close() };
    return tab;
  } };
}
module.exports = { tabs };
