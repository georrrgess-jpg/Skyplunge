'use strict';
// What a site says beside its pages: its small files, such as the robots file and the terms, and the headers of an answer,
// in which it may ask to be left alone. All through the browser that Bob uses in the background, behind the same gate.

const TEXT_BYTES = 2e6;
/** @returns { status, text } of a small file. No more of it is fetched than is used. */
async function small(browser, url) {
  const why = await browser.gate.check(url, { frame: true });
  if (why) throw Error(why);
  const r = await browser.session.fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit' }), parts = [];
  let size = 0;
  if (r.body) for await (const part of r.body) if (parts.push(part), (size += part.length) >= TEXT_BYTES) break;
  return { status: r.status, text: Buffer.concat(parts).subarray(0, TEXT_BYTES).toString('utf8') };
}

const sessions = new WeakMap(); // session -> Map of the id of a page to its tab
/** From now on `tab.said` holds these two headers of the page that is open in it. @returns what ends it */
function hear(browser, tab) {
  const { session } = browser, id = tab.wc?.id;
  if (!session?.webRequest?.onHeadersReceived || id === undefined) return () => {};
  let tabs = sessions.get(session);
  if (!tabs) {
    sessions.set(session, (tabs = new Map()));
    session.webRequest.onHeadersReceived({ urls: ['http://*/*', 'https://*/*'], types: ['mainFrame'] }, (d, done) => {
      const of = tabs.get(d.webContentsId);
      if (of) of.said = Object.fromEntries(Object.entries(d.responseHeaders || {}).map(([k, v]) => [k.toLowerCase(), v]).filter(([k]) => k === 'x-robots-tag' || k === 'tdm-reservation'));
      done({});
    });
  }
  tabs.set(id, tab);
  return () => tabs.delete(id);
}
module.exports = { small, hear };
