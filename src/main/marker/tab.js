'use strict';
// Marks in the page itself, in a tab that the browser link may read. The extension gives the text and paints; which
// sentences it paints is decided here.
const { foreground, blocked } = require('../browser-link/channel');
const { which } = require('../browser-link/intent');
const { packed } = require('./engine');

const OLD = 'Your browser still has my old extension. Say “reload the browser link”, and I can mark in the page itself.';
const fits = (t) => t?.ok === true && typeof t.url === 'string' && Array.isArray(t.blocks) && t.blocks.length <= 6000 && t.blocks.every((b) => Array.isArray(b) && ['h', 'p'].includes(b[0]) && typeof b[1] === 'string');

/** @param link { open, linked } of ../parts/browserlink */
function tab(ctx, link) {
  /** Whether the window in front is a browser with a link. */
  const mine = (front) => { const b = which(front?.exe); return !!b && link.linked().includes(b); };

  /** @returns { at: { browser, tabId, origin }, doc, blocks, title, link, lang, partly } */
  async function text(ch, front) {
    const t = await foreground(ctx, ch, front), page = await ch.read(t), at = { browser: t.browser, tabId: t.tabId, origin: t.origin };
    let got;
    try { got = await ch.request(t.browser, { op: 'text', tabId: t.tabId, origin: t.origin, doc: page.doc }); } catch (e) {
      throw ['OLD', 'BLOCKED', 'PERMISSION'].includes(e.code) && page.text ? Object.assign(blocked(OLD), { old: true }) : e;
    }
    if (!fits(got)) throw blocked('I couldn’t check the text of that page.');
    return { at, doc: page.doc, blocks: got.blocks.map(([kind, text]) => ({ kind, text })), title: String(got.title || '').slice(0, 300), link: got.url.split('#')[0], lang: String(got.lang || '').slice(0, 12), partly: got.cut === true };
  }
  const paint = (ch, { at, doc }, result, view) => ch.request(at.browser, { op: 'mark', tabId: at.tabId, origin: at.origin, doc, marks: packed(result), view });
  /** Less, more, next … @returns { view, at, of, n, now }, or null when the marks are gone */
  async function steer({ at }, act) {
    const ch = link.open();
    try { return await ch.request(at.browser, { op: 'marks', tabId: at.tabId, origin: at.origin, act }); } catch (e) {
      if (['STALE', 'BLOCKED'].includes(e.code)) return null;
      throw e;
    } finally { void ch.close(); }
  }
  return { mine, text, paint, steer, open: () => link.open() };
}

module.exports = { tab };
