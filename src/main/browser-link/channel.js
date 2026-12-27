'use strict';
const { tame, legible } = require('../outside');
const { isSecret, isDelicate } = require('../memory/secrets');
const { privateNumber, blockedReason } = require('../paperwork/security');
const { command } = require('./host-wire');
const { choices, which } = require('./intent');
const { forbiddenHost } = require('../spaces/safe');
const { parse } = require('../guard/check');
const privateView = require('../private-view');

const blocked = (message) => Object.assign(Error(message), { pushedBack: true });
function errorText(e) {
  return ({
    PERMISSION: 'Choose access in the browser, then read that tab again.',
    BLOCKED: 'That page is private, sensitive or unavailable. I left it alone.',
    STALE: 'The page changed. Read it again before continuing.',
    stopped: 'Browser work stopped.', timeout: 'The browser did not reply. Check the tab before trying again.',
    offline: 'Open your browser and connect the extension in Browser link.',
    busy: 'Finish the current tab step first.', BUSY: 'Finish the current tab step first.',
  })[e.code] || (e.code ? 'Couldn’t verify the browser response. Read that tab again.' : e.message);
}
const same = (a, b) => a?.browser === b?.browser && a?.origin === b?.origin && a?.tabId === b?.tabId;
const scope = ({ tabId, origin }) => ({ tabId, origin });
const known = (origin) => {
  try { command({ op: 'revoke', origin }); return !forbiddenHost(new URL(origin).hostname); } catch { return false; }
};
const plain = (s, limit = 200) => tame(legible(s || '')).trim().slice(0, limit);
function validPage(p, tab) {
  if (!p || p.origin !== tab.origin || p.tabId !== tab.tabId ||
      typeof p.text !== 'string' || typeof p.title !== 'string' ||
      !Array.isArray(p.elements) || p.elements.length > 250 || !Array.isArray(p.tables)) return false;
  try { command({ op: 'scroll', ...scope(tab), doc: p.doc, direction: 'down' }); } catch { return false; }
  const refs = new Set();
  for (const e of p.elements) {
    if (!e || typeof e.name !== 'string' || !Number.isInteger(e.ref) || e.ref < 1 || e.ref > 250 ||
        refs.has(e.ref) || !['button','link','textbox','combobox','checkbox','radio'].includes(e.role) ||
        e.password || e.sensitive || e.hidden || e.disabled || e.readOnly) return false;
    refs.add(e.ref);
  }
  return p.tables.every((t) => Array.isArray(t?.rows) && t.rows.every((r) => Array.isArray(r) && r.every((x) => typeof x === 'string')));
}

// A lease spans discovery, the site's own permission UI and any actual work.
// Cancel pending native reads too. An aborted promise alone leaves the frame up.
function channel(ctx, host, ledger, check) {
  const abort = new AbortController(), { signal } = abort, leases = [];
  function guard() {
    if (signal.aborted) throw blocked('Browser work stopped.');
    check();
  }
  async function request(browser, body) {
    guard();
    if (!Object.hasOwn(choices, browser)) throw blocked('Choose a connected browser.');
    const result = await host.request(browser, body, { signal });
    guard();
    return result;
  }
  async function tabs(browser) {
    const items = await request(browser, { op: 'tabs' });
    if (!Array.isArray(items)) throw blocked('I couldn’t check the tab list.');
    const list = [];
    for (const t of items) {
      if (!t || !known(t.origin) || !['once','always','ask'].includes(t.permission) ||
          !Number.isSafeInteger(t.tabId) || t.tabId < 0 || list.some((v) => v.tabId === t.tabId)) continue;
      list.push({ browser, ...scope(t), permission: t.permission, active: t.active === true });
    }
    return list;
  }
  async function grants(browser) {
    const all = await request(browser, { op: 'grants' });
    return all.filter((v) => v && known(v.origin) && ['always','never','once'].includes(v.permission))
      .map(({ origin, permission }) => ({ browser, origin, permission }));
  }
  // Keep the lease until its end is acknowledged. Sharing the queue between
  // Stop and normal completion prevents races with the native in-flight cap.
  let draining = Promise.resolve();
  function end(tab) {
    const release = async () => {
      const i = leases.findIndex((v) => same(tab,v));
      if (i < 0) return;
      try {
        await host.request(tab.browser, { op: 'end', ...scope(tab) });
      } catch (e) {
        if (e.code !== 'offline') {
          await host.request(tab.browser, { op: 'end', ...scope(tab) });
        }
      }
      leases.splice(i, 1);
    };
    const done = draining.then(release);
    draining = done.catch(() => {});
    return done;
  }
  function close() {
    abort.abort();
    return Promise.allSettled([...leases].map(end)).then((outcomes) => {
      if (outcomes.some((r) => r.status === 'rejected')) ctx.talk?.emit('local-caption', {
        kind: 'error', text: 'Check the browser frame. I couldn’t confirm that all tab permissions ended.',
      });
    });
  }
  async function read(tab) {
    guard();
    if (!tab || !known(tab.origin) || tab.permission === 'never') throw blocked('This site is blocked in Browser link.');
    if (!leases.some((v) => same(v, tab))) leases.push(tab);
    const p = await request(tab.browser, { op: 'read', ...scope(tab) });
    if (!validPage(p,tab)) throw blocked('I couldn’t verify the page or its controls.');
    ledger.add(tab.browser, p);
    return { browser: tab.browser, ...scope(p), doc: p.doc, title: plain(p.title), text: tame(p.text),
      elements: p.elements.map(({ ref, role, name }) => ({ ref, role, name: plain(name) })), tables: p.tables };
  }
  async function action(p, op, { ref, value, direction, approve }) {
    guard();
    const body = { op, ...scope(p), doc: p.doc };
    if (op === 'scroll') body.direction = direction;
    else {
      const el = p.elements.find((e) => e.ref === ref);
      if (!el || !el.name || !['click','fill'].includes(op)) throw blocked('Choose a named page control.');
      if (op === 'fill') {
        if (el.role !== 'textbox' || blockedReason(el.name) || typeof value !== 'string' || !value.trim() ||
            value.length > 4000 || /[\p{Cc}\p{Cf}]/u.test(value) || isSecret(value) || isDelicate(value) || privateNumber(value)) {
          throw blocked('Use a short, non-sensitive value in an ordinary text field.');
        }
        body.value = value;
      }
      if (await approve({ op, origin: p.origin, name: el.name, ref, value: body.value }) !== true) throw blocked('I left the page unchanged.');
      guard();
      body.ref = ref;
      body.approved = true;
    }
    const r = await request(p.browser, body);
    if (r?.ok !== true) throw blocked('I couldn’t verify the result. Check the tab before trying again.');
    return r;
  }
  return { tabs, grants, read, action, guard, signal, end, close, request,
    has: (browser, id) => leases.some((t) => t.browser === browser && (id == null || t.tabId === id)) };
}

// For a foreground request require independent confirmation of the address and
// privacy state. A background job instead uses the tab chosen in Bob's window.
async function foreground(ctx, ch, front) {
  const browser = which(front?.exe), hwnd = front?.id;
  const info = hwnd && ctx.input.windowInfo?.(hwnd);
  if (!browser || !info || !ctx.uia?.address || privateView.isProtected(hwnd)) throw blocked('Select the tab in Browser link first.');
  const bar = await ctx.uia.address(hwnd, info, { privacy: true });
  ch.guard();
  const origin = bar?.hidden === false && parse(bar.address)?.u?.origin;
  const list = origin ? await ch.tabs(browser) : [];
  const matches = list.filter((t) => t.active && t.origin === origin);
  const now = ctx.agent.front();
  if (matches.length !== 1 || now?.id !== hwnd || now.title !== front.title || privateView.isProtected(hwnd)) {
    throw blocked('I couldn’t verify the active tab. Choose an eligible tab in Browser link.');
  }
  return matches[0];
}
module.exports = { channel, foreground, blocked, plain, same, errorText };
