'use strict';
// Tabs by their number in the browser, not by where they seem to be on the screen. The extension says which
// tab a name means, and does nothing when that tab has gone on to another page in the meantime.
// What it cannot answer for sure is left to the ordinary way: false means "not here".
const { which } = require('./intent');
const { channel, blocked, errorText, plain, permitted } = require('./channel');
const { parse } = require('../guard/check');
const { ownEngine } = require('../browsers');

const LITTLE = new Set('the a an my this that tab tabs page site website open in on of for with and'.split(' '));
const words = (s) => String(s || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const telling = (s) => words(s).filter((w) => w.length > 1 && !LITTLE.has(w));
const host = (origin) => new URL(origin).hostname.replace(/^www\./, '');
/** "docs.google.com" for "google docs", "youtube.com" for "you tube" */
const isSite = (origin, name) => {
  const labels = host(origin).split('.'), said = telling(name);
  return said.length > 0 && (said.every((w) => labels.includes(w)) || labels.includes(said.join('')));
};
const CLOSES = /\b(?:clos(?:e|ing)|shut|get rid of)\b/i;

function bindTabs(ctx, link, ledger, check) {
  const { agent } = ctx;
  const told = new Map(); // the browser of a tab that Bob has named by its number
  const call = (t) => `#${t.tabId} ${host(t.origin)}${t.title ? ` “${plain(t.title, 70)}”` : ''}${t.active ? ' (in front)' : ''}`;
  const said = () => [agent.wish, agent.request].filter(Boolean).join('\n');

  async function find(browser, name, signal) {
    const r = await link.request(browser, { op: 'find', words: name }, { signal });
    if (!r || !Array.isArray(r.tabs)) throw blocked('I couldn’t check the tab list.');
    return { more: r.more === true, tabs: r.tabs.filter((t) => permitted(t) && typeof t.doc === 'string').slice(0, 60).map((t) => ({ ...t, browser, title: typeof t.title === 'string' ? t.title : '' })) };
  }

  /** Whether the person asked for just this tab to be closed. Anything else is asked about. */
  function wished(t, name) {
    if (!agent.running) return true; // said by the person, just now, and understood without the model
    const text = said();
    if (!CLOSES.test(text)) return false;
    const own = new Set(words(text));
    if (/^#/.test(name)) return /\b(?:all|both|every|each)\b/i.test(text) && host(t.origin).split('.').some((w) => w.length > 3 && own.has(w));
    const named = telling(name);
    return named.length > 0 && named.every((w) => own.has(w));
  }

  async function close(t, sure, signal) {
    const mine = t.own === true;
    if (!mine && !sure) {
      const what = t.title ? `“${plain(t.title, 90)}” on ${host(t.origin)}` : `the tab on ${host(t.origin)}`;
      const { yes } = await agent.askApproval(`Close ${what}?`, { local: true });
      if (yes !== true) {
        agent.refused = true;
        throw blocked('The user wants that tab to stay open. Do not try another way.');
      }
      signal?.throwIfAborted();
      check();
    }
    await link.request(t.browser, { op: 'shut', tabId: t.tabId, origin: t.origin, doc: t.doc, approved: mine && !sure ? 'rule' : true }, { signal });
    told.delete(t.tabId);
  }

  /** The tab is the one in front in its window. Now that window has to be in front on the screen as well. */
  async function front(t, title, signal) {
    const { input, uia } = ctx, c = channel(ctx, link, ledger, check);
    const mine = (w) => which(w?.exe) === t.browser;
    const there = async () => {
      const w = agent.front();
      if (!mine(w)) return false;
      if (!(await c.tabs(t.browser)).some((v) => v.active && v.tabId === t.tabId && v.origin === t.origin)) return false;
      const info = input.windowInfo?.(w.id), bar = info && await uia?.address?.(w.id, info, { privacy: true });
      return !bar?.address || parse(bar.address)?.u?.origin === t.origin;
    };
    const stop = () => c.close();
    signal?.addEventListener('abort', stop, { once: true });
    try {
      if (await there()) return;
      const cut = title.slice(0, 60).trim();
      const windows = (input.listWindows?.() || []).filter(mine).sort((a, b) => (cut && b.title.startsWith(cut) ? 1 : 0) - (cut && a.title.startsWith(cut) ? 1 : 0));
      for (const w of windows.slice(0, 5)) {
        signal?.throwIfAborted();
        await agent.bring(w.id, signal);
        if (await there()) return;
      }
    } finally {
      signal?.removeEventListener('abort', stop);
      c.close();
    }
    throw blocked(`Switched to ${call(t)}, but its window is not in front. Look before you go on.`);
  }

  /**
   * Goes to a tab, or closes it.
   * @param name words of its title or address, or its number as "#12"  @param site the name is that of a website
   * @returns false when this is for the ordinary way
   */
  async function tab(name, { closing = false, site = false, signal } = {}) {
    let { connected } = link.status();
    if (!connected.length) return false;
    const wanted = which(agent.browsers?.wantedExe?.());
    // Their own browser comes first, and this link may not reach it.
    if (wanted && !connected.includes(wanted) && ctx.input.listWindows?.().some((w) => which(w.exe) === wanted)) return false;
    if (wanted && connected.includes(wanted)) connected = site ? [wanted] : [wanted, ...connected.filter((b) => b !== wanted)];
    const id = /^#(\d{1,10})(?!\S)/.exec(name.trim());
    let fit = [], more = false;
    try {
      check();
      if (id && told.has(+id[1])) connected = [told.get(+id[1])];
      for (const browser of connected) {
        const r = await find(browser, id ? '' : plain(name), signal);
        fit.push(...r.tabs);
        more ||= r.more;
        if (fit.length && wanted === browser) break;
      }
    } catch (e) {
      signal?.throwIfAborted();
      if (id) throw blocked(errorText(e));
      return false;
    }
    if (id) {
      fit = fit.filter((t) => t.tabId === +id[1]);
      if (fit.length !== 1) throw blocked(`Tab #${id[1]} is not there any more. Name the tab instead.`);
    } else if (site) {
      fit = fit.filter((t) => isSite(t.origin, name));
      fit = fit.filter((t) => t.active).concat(fit.filter((t) => !t.active)).slice(0, closing ? 2 : 1);
    } else if (more) return false; // another one fits that the link may not touch
    if (!fit.length) return false;
    if (fit.length > 1) {
      for (const t of fit) told.set(t.tabId, t.browser);
      throw Object.assign(blocked(`${fit.length} tabs fit “${plain(name, 60)}”: ${fit.slice(0, 8).map(call).join(' · ')}. Go on with its number, such as tab ${closing ? 'close ' : ''}#${fit[0].tabId}. Ask which one unless it is obvious.`), { many: true });
    }
    const [t] = fit;
    try {
      if (closing) await close(t, wished(t, name), signal);
      else {
        const r = await link.request(t.browser, { op: 'show', tabId: t.tabId, origin: t.origin, doc: t.doc }, { signal });
        await front(t, typeof r?.title === 'string' ? r.title : t.title, signal);
      }
    } catch (e) {
      signal?.throwIfAborted();
      throw e.pushedBack ? e : blocked(e.code === 'STALE' ? 'That tab went on to another page just now. Name it again.' : errorText(e));
    }
    return true;
  }

  /** ctrl+w: closes the tab in front by its number, so that nothing else can be hit. @returns false when it cannot be told which that is */
  async function closeFront(t, signal) {
    let tabs;
    try { ({ tabs } = await find(t.browser, '', signal)); } catch (e) {
      if (e.code === 'PERMISSION') return false; // an extension from before version 7 does not know this
      throw e.pushedBack ? e : blocked(errorText(e));
    }
    const it = tabs.find((v) => v.tabId === t.tabId && v.origin === t.origin && v.active);
    if (!it) return false;
    const text = said(), own = new Set(words(text));
    const sure = CLOSES.test(text) && (/\b(?:this|that|the|current|open|front) (?:\w+ )?(?:tab|page|site)\b|\bclose (?:it|this|that)\b/i.test(text) || telling(it.title).concat(host(it.origin).split('.')).some((w) => w.length > 3 && own.has(w)));
    try { await close(it, sure, signal); } catch (e) { throw e.pushedBack ? e : blocked(errorText(e)); }
    return true;
  }

  /** Opens an address in a new tab of the browser that is meant. @returns that browser, or null when it has to be started in the ordinary way */
  async function open(url, name) {
    const b = agent.browsers?.find?.(name), key = which(b?.exe);
    if (!key || !link.status().connected.includes(key) || !ctx.input.listWindows?.().some((w) => which(w.exe) === key)) return null;
    try {
      check();
      const r = await link.request(key, { op: 'open', url: ownEngine(url, agent.browsers.said) });
      if (Number.isSafeInteger(r?.tabId)) told.set(r.tabId, key);
      return b;
    } catch (e) {
      return e.code === 'timeout' ? b : null; // it may have opened, and twice would be worse
    }
  }
  return { tab, open, closeFront, forget: () => told.clear() };
}
module.exports = { bindTabs };
