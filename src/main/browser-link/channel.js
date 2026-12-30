'use strict';
const { tame, legible } = require('../outside');
const { isSecret, isDelicate } = require('../memory/secrets');
const { privateNumber, blockedReason } = require('../paperwork/security');
const { command } = require('./host-wire');
const { choices, which } = require('./intent');
const { forbiddenHost } = require('../spaces/safe');
const { parse } = require('../guard/check');
const privateView = require('../private-view');
const { doubt } = require('./harmless');
const { setTimeout: sleep } = require('node:timers/promises');

const blocked = (message) => Object.assign(Error(message), { pushedBack: true });
function errorText(e) {
  return ({
    PERMISSION: 'Choose access in the browser, then read that tab again.',
    BLOCKED: 'That page is private, sensitive or unavailable. I left it alone.',
    STALE: 'The page changed. Read it again before continuing.',
    stopped: 'Browser work stopped.', timeout: 'The browser did not reply. Check the tab before trying again.',
    offline: 'Open your browser and connect the extension in Browser link.',
    busy: 'Finish the current tab step first.', BUSY: 'Finish the current tab step first.',
    OLD: 'This browser can’t color words in a page yet. Update it, or let me mark over its window.',
    FULL: 'Something is written in that box already.', VALUE: 'The page did not take that value in that box. Look at what it wants there.',
    CHOICE: 'That list has no such entry, or several like it. Say the whole entry as it stands there.',
    ASKING: 'The page asks something before it closes. Look at that tab.',
  })[e.code] || (e.code ? 'Couldn’t verify the browser response. Read that tab again.' : e.message);
}
const same = (a, b) => a?.browser === b?.browser && a?.origin === b?.origin && a?.tabId === b?.tabId;
const scope = ({ tabId, origin }) => ({ tabId, origin });
/** A private site only counts when the person added that very one by hand in the browser. */
const known = (origin, hand = false) => {
  try { command({ op: 'revoke', origin }); return hand === true || !forbiddenHost(new URL(origin).hostname); } catch { return false; }
};
const permitted = (t) => !!t && known(t.origin, t.hand === true && t.permission === 'always') && Number.isSafeInteger(t.tabId) && t.tabId >= 0 && ['once', 'always', 'ask'].includes(t.permission);
const KINDS = ['number', 'date', 'time', 'month', 'week', 'datetime-local', 'range'];
const ACTS = ['submit', 'switch', 'address', 'search'];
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
        (e.act !== undefined && !ACTS.includes(e.act)) || (e.to !== undefined && typeof e.to !== 'string') ||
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
      if (!permitted(t) || list.some((v) => v.tabId === t.tabId)) continue;
      list.push({ browser, ...scope(t), permission: t.permission, active: t.active === true, ...(t.hand === true && { hand: true }), ...(t.asking === true && { asking: true }) });
    }
    return list;
  }
  async function grants(browser) {
    const all = await request(browser, { op: 'grants' });
    return all.filter((v) => v && known(v.origin, v.hand === true) && ['always','never','once'].includes(v.permission))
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
    // A page that was read before comes without what the browser said of its site.
    if (tab && tab.permission === undefined) tab = leases.find((v) => same(v, tab)) || tab;
    if (!tab || !known(tab.origin, tab.hand === true && tab.permission === 'always') || tab.permission === 'never') throw blocked('This site is blocked in Browser link.');
    // The tab has gone on to another site: what was open there is over.
    for (const old of leases.filter((v) => v.browser === tab.browser && v.tabId === tab.tabId && v.origin !== tab.origin)) await end(old).catch(() => {});
    guard();
    if (!leases.some((v) => same(v, tab))) leases.push(tab);
    const p = await request(tab.browser, { op: 'read', ...scope(tab) });
    if (!validPage(p,tab)) throw blocked('I couldn’t verify the page or its controls.');
    ledger.add(tab.browser, p);
    return { browser: tab.browser, ...scope(p), doc: p.doc, title: plain(p.title), text: tame(p.text),
      ...(p.able === true && { able: true }), ...(Array.isArray(p.off) && { off: p.off.filter((n) => typeof n === 'string').slice(0, 20).map((n) => plain(n)) }),
      elements: p.elements.map(({ ref, role, name, act, to, opens, near, area, kind, form, full, ...e }) => ({ ref, role, name: plain(name), ...(act && { act }), ...(opens === true && { opens: true }), ...(to && { to: plain(to, 253) }),
        // What an extension of 9.0 or later says beside the name, see facts() in page.js.
        ...(typeof near === 'string' && near && { near: plain(near, 60) }), ...(typeof area === 'string' && area && { area: plain(area, 60) }), ...(KINDS.includes(kind) && { kind }), ...(/^[dmyjat./ -]{5,16}$/.test(form) && { form }),
        ...([true, 'own'].includes(full) && { full }), ...Object.fromEntries(['on', 'open', 'pick', 'picks', 'lines', 'suggests'].filter((k) => typeof e[k] === 'boolean').map((k) => [k, e[k]])) })),
      tables: p.tables, ...(p.free === true && tab.permission === 'always' && { free: true }) };
  }
  /** @param always ask, however harmless it looks  @param said what the person said  @param heard what Bob has read anywhere */
  async function action(p, op, { ref, value, direction, approve, always = false, said = '', heard = '', over = false }) {
    guard();
    const body = { op, ...scope(p), doc: p.doc };
    if (op === 'scroll') body.direction = direction;
    else {
      const el = p.elements.find((e) => e.ref === ref);
      if (!el || !el.name || !['click','fill','enter'].includes(op)) throw blocked('Choose a named page control.');
      if (op === 'fill') {
        if (!['textbox', ...(p.able ? ['combobox'] : [])].includes(el.role) || blockedReason(el.name) || typeof value !== 'string' || !value.trim() ||
            value.length > 4000 || (el.lines ? /[^\P{Cc}\n]|\p{Cf}/u : /[\p{Cc}\p{Cf}]/u).test(value) || isSecret(value) || isDelicate(value) || privateNumber(value)) {
          throw blocked('Use a short, non-sensitive value in an ordinary text field.');
        }
        body.value = value;
      }
      const free = !always && !over && ctx.settings?.get?.('approval') !== 'always' && !doubt(p, op, el, { value, said, heard });
      if (!free && await approve({ op, origin: p.origin, name: el.name, ref, value: body.value, ...(el.near && { near: el.near }), ...(over && { over: true }) }) !== true) throw blocked('I left the page unchanged.');
      guard();
      if (over) body.op = 'refill';
      body.ref = ref;
      body.approved = free ? 'rule' : true;
    }
    const r = await request(p.browser, body);
    if (r?.ok !== true) throw blocked('I couldn’t verify the result. Check the tab before trying again.');
    return { ...r, asked: body.approved === true };
  }
  /** Until the page has done what the last step set off. Extensions from before 9.0 cannot tell, so a moment has to do. */
  async function settle(p, wait = 'normal') {
    guard();
    if (!p.able) return void await sleep(300, undefined, { signal }).catch(() => {});
    const r = await request(p.browser, { op: 'settle', ...scope(p), doc: p.doc, wait }).catch((e) => {
      if (!['STALE', 'BLOCKED'].includes(e.code)) throw e; // on another site already, it is out of bounds for this one
      return { moved: true };
    });
    // Another address: what is new there begins with the next read, so it gets a moment to begin.
    if (r?.moved) await sleep(120, undefined, { signal }).catch(() => {});
    guard();
    return r;
  }
  /** One thing about the video on a page that was read, see ../video/in-page.js. It changes nothing there, so it asks nothing. */
  async function video(p, film) {
    guard();
    return request(p.browser, { op: 'video', ...scope(p), doc: p.doc, film });
  }
  return { tabs, grants, read, action, settle, video, guard, signal, end, close, request,
    has: (browser, id) => leases.some((t) => t.browser === browser && (id == null || t.tabId === id)) };
}

// For a foreground request require independent confirmation of the address and
// privacy state. A background job instead uses the tab chosen in Bob's window.
// A page that is just opening changes its title and address: look again a few times, never for long.
async function foreground(ctx, ch, front) {
  const browser = which(front?.exe), hwnd = front?.id;
  if (!browser) throw blocked('Select the tab in Browser link first.');
  for (const wait of [150, 300, 600, 0]) {
    const info = hwnd && ctx.input.windowInfo?.(hwnd);
    if (!info || !ctx.uia?.address || privateView.isProtected(hwnd)) throw blocked('Select the tab in Browser link first.');
    const bar = await ctx.uia.address(hwnd, info, { privacy: true });
    ch.guard();
    const origin = bar?.hidden === false && parse(bar.address)?.u?.origin;
    const list = origin ? await ch.tabs(browser) : [];
    const active = list.filter((t) => t.active), matches = active.filter((t) => t.origin === origin);
    const now = ctx.agent.front();
    if (now?.id !== hwnd || privateView.isProtected(hwnd)) break;
    if (matches.length === 1 && active.length === 1 && now.title === front.title) return matches[0];
    if (!origin || active.length > 1 || !wait) break;
    front = now;
    await sleep(wait, undefined, { signal: ch.signal }).catch(() => {});
    ch.guard();
  }
  throw blocked('I couldn’t verify the active tab. Choose an eligible tab in Browser link.');
}
module.exports = { channel, permitted, foreground, blocked, plain, same, errorText };
