// Explicit saves only. Price alerts reread public text without cookies and require the same surrounding words.
'use strict';
const path = require('node:path');
const { Vault } = require('../connect/vault');
const { ownerOf } = require('../browser-link/activity');
const { fetchText, publicLink } = require('./sources');
const { sentences } = require('./table');
const { amounts, money, approximate } = require('./numbers');

const interval = 6 * 3600000;
function priceLine(line) {
  const found = amounts(line);
  if (found.length !== 1 || approximate.test(line)) return null;
  const [q] = found;
  const context = line.slice(0, q.index) + '#' + line.slice(q.index + q.value.length);
  return { context: context.toLowerCase().trim(), q };
}
function track(col) {
  const price = col.cells.Price, q = price?.q, line = price && priceLine(price.quote);
  if (!col.url || !publicLink(col.url) || !q?.cash || !line || q.n !== line.q.n || q.unit !== line.q.unit || q.rate !== line.q.rate || col.uncertain) return null;
  return { ...line, id: col.id, url: col.url };
}
function current(text, was) {
  const lines = sentences(text);
  const matches = lines.map(priceLine).filter((x) => x && x.context === was.context && x.q.unit === was.q.unit && x.q.rate === was.q.rate);
  return matches.length === 1 ? matches[0].q : null;
}
function saved(ctx, { get = fetchText, now = Date.now } = {}) {
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = new Vault({ file: path.join(ctx.app.getPath('userData'), 'compare-tabs-private.json'), safe: electron.safeStorage });
  const entries = () => db.list('comparison').filter((e) => e.owner === ownerOf(ctx));
  const list = () => entries().map(({ id, added, name, watching }) => ({ id, at: added, name, watching })).reverse();
  const entry = (id) => {
    const e = entries().find((x) => x.id === id);
    if (!e) throw Error('That comparison is no longer available.');
    return e;
  };
  const read = (id) => db.secret(entry(id).id);
  function write(fn) {
    const before = db.all.map((e) => ({ ...e }));
    try { return fn(); } catch (e) { db.all = before; throw e; }
  }
  function put(table, id, startAlerts = false) {
    const old = id ? read(id) : { watches: [], drops: [] };
    // A single approval for saving and starting alerts must be a single write.
    if (startAlerts) old.watches = watches(table);
    const about = { kind: 'comparison', owner: ownerOf(ctx), name: 'Comparison · ' + table.columns.length + ' options', watching: !!old.watches.length };
    return write(() => {
      if (id) { db.update(id, about, { ...old, table }); return id; }
      return db.add(about, { ...old, table }).id;
    });
  }
  let checking;
  const stop = () => checking?.abort();
  function watches(table) {
    const all = table.columns.map(track).filter(Boolean);
    if (!all.length) throw Error('No public page has a single, verifiable price to watch.');
    return all;
  }
  function watch(id, on) {
    const data = read(id);
    data.watches = on ? watches(data.table) : [];
    stop();
    write(() => db.update(id, { watching: on, checked: 0 }, data));
  }
  function drop(id) {
    entry(id);
    stop();
    write(() => db.remove(id));
  }
  async function poll() {
    if (checking || ctx.agent.assistPrivate?.() || ctx.talk.fromPreviousAccount?.()) return;
    const controller = checking = new AbortController(), { signal } = controller;
    try {
      for (const e of entries()) {
        if (!e.watching || (e.checked && now() - e.checked < interval)) continue;
        const data = read(e.id), alerts = [];
        let seen = 0;
        for (const w of data.watches) {
          if (signal.aborted || e.owner !== ownerOf(ctx) || ctx.agent.assistPrivate?.()) return;
          const text = await get(w.url, signal).catch(() => '');
          const q = current(text, w);
          if (!q) continue;
          seen++;
          if (q.n < w.q.n) alerts.push({ id: w.id, was: money(w.q), price: money(q), at: now() });
          w.q = q;
        }
        if (signal.aborted || e.owner !== ownerOf(ctx) || ctx.agent.assistPrivate?.()) return;
        // A priority or time horizon saved while the site loaded wins.
        const latest = read(e.id);
        latest.watches = data.watches;
        latest.seen = seen;
        latest.drops = [...alerts, ...latest.drops].slice(0, 24);
        write(() => db.update(e.id, { checked: now() }, latest));
        if (alerts.length) {
          const body = 'A price dropped from ' + alerts[0].was + ' to ' + alerts[0].price + '. Open your saved comparison to check.';
          if (electron.Notification?.isSupported()) new electron.Notification({ title: 'Bob · Price drop', body }).show();
          else ctx.talk.emit('local-caption', { kind: 'say', text: body });
          ctx.home.tell('compare-tabs', { refresh: true });
        }
      }
    } finally { checking = null; }
  }
  const tick = setInterval(() => poll().catch(() => {}), 15 * 60000);
  tick.unref?.();
  ctx.onQuit?.(() => { clearInterval(tick); stop(); });
  ctx.talk.on('account-changed', stop);
  return { list, read, put, drop, watch, poll, stop, status(id) {
    const e = entry(id), data = read(id);
    return { watching: e.watching, checked: e.checked, seen: data.seen, count: data.watches.length, drops: data.drops };
  } };
}
module.exports = { saved, track, current };
