'use strict';
// A review describes one view of one tab. The renderer never gets a native
// handle, URL, automation ID or authority to substitute another control.
const { randomUUID } = require('node:crypto');
const { isProtected, version } = require('../private-view');
const { browser, sameBrowser, allowed } = require('./web-checks');

const unavailable = () => Object.assign(new Error('Bring the HTTPS form to the front in a regular browser window, then open it here again.'), { shown: true });

async function openWeb({ input, uia }, { signal } = {}) {
  signal?.throwIfAborted();
  const since = version(), life = new AbortController();
  const active = signal ? AbortSignal.any([signal, life.signal]) : life.signal;
  let target, page;
  const current = () => !active.aborted && !isProtected(target.hwnd, since) && sameBrowser(target, browser(input));
  try {
    target = browser(input);
    if (!target || isProtected(target.hwnd, since)) throw unavailable();
    page = await uia.webForm(target, null, { signal: active });
    if (!page?.token || !page.site || !Array.isArray(page.fields) || !current()) throw unavailable();
  } catch {
    active.throwIfAborted();
    throw unavailable();
  }
  if (!page.fields.length) throw Object.assign(new Error('I couldn’t find any visible boxes. Scroll to the form and open it here again.'), { shown: true });

  const { site, width, height, token } = page;
  const pages = Object.freeze([Object.freeze({ width, height })]), bindings = new Map();
  const fields = Object.freeze(page.fields.map(({ key, label, kind, x, y, w, h, blocked, guess }) => {
    const id = randomUUID();
    if (key && !blocked && kind === 'text') bindings.set(id, { key, label });
    return Object.freeze({ id, label, kind, x, y, w, h, page: 0, ...(blocked && { blocked }), ...(guess && { guess: true }) });
  }));
  const close = () => { life.abort(); bindings.clear(); };
  let used = false;
  async function fill(values, { signal: filling } = {}) {
    const stop = filling ? AbortSignal.any([active, filling]) : active;
    stop.throwIfAborted();
    if (used || !values || ![Object.prototype, null].includes(Object.getPrototypeOf(values))) throw unavailable();
    used = true;
    // Capture only own, explicit data entries before the first await. Keep
    // answers out of discovery, retries, and any work queued after Stop.
    const ids = Object.keys(values);
    let filled = 0, uncertain = false;
    try {
      const entries = ids.map((id) => [bindings.get(id), Object.getOwnPropertyDescriptor(values, id)?.value]);
      for (const [box, text] of entries) {
        if (stop.aborted || !current()) break;
        if (!box || !allowed(box.label, text)) continue;
        const result = await uia.webForm(target, { token, key: box.key, text }, { signal: stop });
        if (result === 'filled') filled++;
        else if (result !== 'skip') {
          uncertain = result === 'uncertain';
          break;
        }
      }
    } catch {
      // No fallback to the foreground, mouse, clipboard or keyboard. Even an
      // exception from a provider may contain an address or an answer.
    } finally {
      close();
    }
    return { filled, skipped: ids.length - filled - Number(uncertain), ...(uncertain && { uncertain }) };
  }
  return { pages, fields, site, fill, close };
}

module.exports = { openWeb };
