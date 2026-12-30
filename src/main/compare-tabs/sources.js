// Preview only names. Read just the chosen sources, never interact with the site or run its scripts.
'use strict';
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { address, gate, visit, load } = require('../daily/feeds');
const { fromHtml } = require('../connect/mime');
const { cleanUrl } = require('../spaces/safe');
const { isSecret, isDelicate } = require('../memory/secrets');
const { readDocument, extensions } = require('../evidence/reader');
const { foreground, permitted, plain, errorText } = require('../browser-link/channel');
const { which } = require('../browser-link/intent');

const LIMIT = 8;
const topics = {
  Homes: /apartments?|flats?|bedrooms?|[1-9]br|rentals?|wohnungen?|piso|alquiler|appartement|loyer/,
  Courses: /courses?|classes|bootcamp|training|curso|formation|kurs|tutorial/,
  Jobs: /jobs?|careers?|hiring|vacanc(?:y|ies)|employment|empleo|stelle|emploi/,
  Laptops: /laptops?|notebooks?|macbook|thinkpad|chromebook|portátil/,
  Phones: /phones?|iphone|android|smartphones?|handy|móvil/,
  Headphones: /headphones?|earbuds?|headsets?|kopfhörer|auriculares/,
  Hotels: /hotels?|hostels?|resorts?|suites?/,
  Flights: /flights?|airlines?|vuelos?|flüge/,
  Plans: /broadband|tariffs?|subscriptions?|plans?|internet|mobile/,
};
const topicOf = (name) => Object.keys(topics).find((key) => new RegExp('(?:^|[^\\p{L}])(?:' + topics[key].source + ')(?!\\p{L})', 'iu').test(name));
const omit = new Set('the new and for your our sale shop best buy online free with from price review reviews deals compare amazon www com org net html pdf docx'.split(' '));
function group(items) {
  const tokens = items.map(({ title }) => new Set((title.toLowerCase().match(/[\p{L}]{3,}/gu) || []).filter((w) => !omit.has(w))));
  const count = (word) => tokens.filter((t) => t.has(word)).length;
  const groups = new Map();
  for (const [i, item] of items.entries()) {
    const word = [...tokens[i]].filter((w) => count(w) > 1).sort((a, b) => count(b) - count(a))[0];
    const name = topicOf(item.title) || (word ? word[0].toUpperCase() + word.slice(1) : 'Other options');
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(item.id);
  }
  return [...groups].map(([name, ids]) => ({ name, ids })).sort((a, b) => Number(a.name === 'Other options') - Number(b.name === 'Other options') || b.ids.length - a.ids.length);
}

const decoded = (s) => { try { return decodeURIComponent(s); } catch { return s; } }; // "100%-wool" is an address too
function publicLink(value) {
  try {
    const url = address(value);
    if (cleanUrl(url) !== url || /(?:^|[/?&=._-])(?:checkout|cart|purchase|buy|order|pay|logout|login|unsubscribe|delete|confirm|activate|reset|auth|account|billing|password|session|token|submit)(?:$|[/?&=._-])/i.test(decoded(url))) return '';
    return url;
  } catch { return ''; }
}

async function fetchText(value, signal, get = load) {
  const url = publicLink(value);
  if (!url) throw Error('Use a public HTTPS link without sign-in details.');
  const within = AbortSignal.any([signal, AbortSignal.timeout(15000)]), rules = gate(within, get);
  // Shops move their pages. Every address on the way has to be one that could have been chosen in the first place.
  const may = async (at) => {
    if (!publicLink(at.href)) throw Error('Use a public HTTPS link without sign-in details.');
    if (!await rules(at).catch(() => false)) throw Error('Site rules unavailable or reading declined.');
    return true;
  };
  const r = await visit(url, within, get, { accept: 'text/html,text/plain' }, may);
  if (!/^text\/(?:html|plain)\b/i.test(r.headers?.['content-type']) ||
      /\b(?:none|noai|nosnippet|noindex)\b/i.test(r.headers['x-robots-tag'] || '') ||
      /<meta\b[^>]{0,600}(?:noai|nosnippet|noindex|robots[^>]{0,100}none)|"isAccessibleForFree"\s*:\s*"?false/i.test(r.text)) throw Error('Cannot read this page directly.');
  return /^text\/plain/i.test(r.headers['content-type']) ? r.text :
    fromHtml(r.text.replace(/<(form|template|noscript|svg|iframe|del|s|textarea|select)\b[^>]*>[^]*?<\/\1\s*>/gi, ' '));
}

function options(text, linksOnly = false) {
  const raw = String(text || '').slice(0, 30000).trim();
  const links = raw.match(/https:\/\/[^\s<>"“”]+/gi);
  const lines = linksOnly ? links || [] : raw.split(/\r?\n|;\s*|\s+(?:versus|vs\.?)\s+/i);
  const items = [];
  for (const line of new Set(lines.map((s) => s.trim()).filter(Boolean))) {
    if (/^https?:/i.test(line)) {
      const url = publicLink(line);
      if (url) items.push({ kind: 'link', url, title: new URL(url).host + new URL(url).pathname, source: new URL(url).host });
    } else if (!linksOnly && !isSecret(line) && !isDelicate(line)) items.push({ kind: 'list', title: plain(line, 160), text: line, source: 'Your list' });
  }
  if (!items.length) throw Error('Paste public HTTPS links or put each option on a new line.');
  return items.slice(0, 120);
}
async function files(ctx) {
  const dialog = ctx.electron?.dialog || require('electron').dialog, win = ctx.home.window();
  if (!dialog?.showOpenDialog) throw Error('Open Compare tabs and choose the files there.');
  const { canceled, filePaths } = await dialog.showOpenDialog(...(win ? [win] : []), {
    title: 'Choose options to compare', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Documents with text', extensions }],
  });
  return canceled ? [] : [...new Set(filePaths)].slice(0, 120).map((file) => ({ kind: 'file', file, title: path.basename(file), source: 'Local file' }));
}
async function linked(ctx, signal, work) {
  const link = ctx.parts.browserlink?.reach();
  if (!link) throw Error('Connect the extension in Browser link first.');
  const { ch } = link, stop = () => void ch.close();
  signal.throwIfAborted();
  signal.addEventListener('abort', stop, { once: true });
  try { return await work(ch, link.browsers); }
  catch (e) { throw Error(e.code ? errorText(e) : e.message); }
  finally { signal.removeEventListener('abort', stop); await ch.close(); }
}
async function peers(ch, browser) {
  const r = await ch.request(browser, { op: 'peers' });
  if (!Number.isSafeInteger(r?.windowId) || !Array.isArray(r.tabs)) throw Error('Reload Browser link and try again.');
  return r.tabs.filter((t) => permitted(t) && typeof t.doc === 'string').map((t) => ({
    kind: 'tab', title: plain(t.title || 'Tab #' + t.tabId), source: new URL(t.origin).hostname,
    tab: { ...t, browser, windowId: r.windowId },
  }));
}
async function tabs(ctx, signal, fromPage = false) {
  return linked(ctx, signal, async (ch, browsers) => {
    // A press in Home means Home itself is in front. Wait for the person to put the intended window there.
    let front = ctx.agent.front?.();
    if (fromPage) for (let n = 0; n < 60 && !browsers.includes(which(front?.exe)); n++) {
      await pause(250, undefined, { signal });
      front = ctx.agent.front?.();
    }
    const browser = which(front?.exe);
    if (!browsers.includes(browser)) throw Error('Bring a linked browser to the front and say “compare my open tabs”.');
    const active = await foreground(ctx, ch, front), items = await peers(ch, browser);
    if (!items.some(({ tab }) => tab.active && tab.tabId === active.tabId && tab.origin === active.origin)) throw Error('The front tab changed or is private. Try again on a public page.');
    return items;
  });
}
async function tabText(ctx, t, signal) {
  return linked(ctx, signal, async (ch) => {
    const matches = async () => (await peers(ch, t.browser)).some(({ tab }) => tab.windowId === t.windowId && tab.tabId === t.tabId && tab.origin === t.origin && tab.doc === t.doc);
    if (!await matches()) throw Error('A tab moved or changed. Choose the tabs again.');
    let p;
    try { p = await ch.read(t); }
    catch (e) {
      if (e.code !== 'PERMISSION') throw e;
      // End would cancel the extension's own chooser. Keep this lease alive until the person decides.
      for (let n = 0; n < 120; n++) {
        await pause(1000, undefined, { signal });
        const now = (await ch.tabs(t.browser)).find((x) => x.tabId === t.tabId && x.origin === t.origin);
        if (now?.permission === 'once' || now?.permission === 'always') {
          if (!await matches()) throw Error('A tab changed. Choose again.');
          p = await ch.read(now);
          break;
        }
        if (!now?.asking) break;
      }
      if (!p) throw e;
    }
    // The text reader can also supply the canonical address for an optional price check. Never give it to the model.
    const extra = await ch.request(t.browser, { op: 'text', tabId: t.tabId, origin: t.origin, doc: p.doc }).catch(() => null);
    if (!await matches()) throw Error('A tab changed while I was reading it. Choose again.');
    const url = extra?.ok && publicLink(extra.url);
    return { text: p.title + '\n' + p.text, title: p.title || t.title || new URL(t.origin).hostname, url: url && new URL(url).origin === t.origin ? url : '' };
  });
}

async function read(ctx, item, signal) {
  signal.throwIfAborted();
  if (item.kind === 'tab') return tabText(ctx, item.tab, signal);
  if (item.kind === 'file') {
    const { passages } = await readDocument(item.file, [], { signal });
    return { text: passages.map((p) => p.text).join('\n') };
  }
  return item.url ? { text: await fetchText(item.url, signal), url: item.url } : { text: item.text };
}

/** @param told gets `left`, the tabs that stayed open although closing was agreed to, and `why` when it was stopped */
async function closeOthers(ctx, items, id, signal, check, column = '', told = {}) {
  const keep = items.find((i) => i.id === id)?.tab;
  const others = items.filter((i) => i.tab && i.id !== id && !i.tab.pinned && !i.tab.audible);
  if (!keep || !others.length || others.some(({ tab }) => tab.browser !== keep.browser || tab.windowId !== keep.windowId)) throw Error('No other eligible tabs in this comparison.');
  const names = others.map((i) => '#' + i.tab.tabId + ' ' + i.source).join(', ');
  const chosen = 'tab #' + keep.tabId + ' on ' + new URL(keep.origin).hostname;
  const { yes } = await ctx.agent.askApproval('Keep ' + (column ? column + ' (' + chosen + ')' : chosen) + ' and close these compared tabs? ' + names + '. Unsaved edits may be lost.', { local: true });
  if (yes !== true) return [];
  check();
  const closed = [];
  await linked(ctx, signal, async (ch) => {
    for (const { tab, id } of others) {
      // Tabs that are closed already have to be reported, whatever ends the rest.
      try { check(); signal.throwIfAborted(); } catch (e) { if (!closed.length) throw e; told.why = e.message; break; }
      try {
        await ch.request(keep.browser, { op: 'dismiss', tabId: tab.tabId, origin: tab.origin, doc: tab.doc, windowId: keep.windowId, keep: keep.tabId, keepDoc: keep.doc, approved: true });
        closed.push(id);
      } catch { break; } // A changed page or a browser prompt needs a fresh decision.
    }
  }).catch((e) => { if (!closed.length) throw e; told.why = e.message; });
  told.left = others.length - closed.length;
  return closed;
}
module.exports = { LIMIT, group, topicOf, publicLink, fetchText, files, options, tabs, read, closeOthers, identify: (item) => ({ ...item, id: randomUUID() }) };
