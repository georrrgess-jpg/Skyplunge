// Who may do what, on which page. Only the native port may ask for work. The extension's
// own page may decide about sites, but it cannot ask for work, and no website can do either.
'use strict';

const { safeOrigin, originOf, usable, kindOf, privateAddress, fits } = typeof module !== 'undefined' ? require('./sites') : bobSites;

const EVERY = 'https://*/*';     // what the browser is asked for in "All sites"
const ALL = 'all-sites';         // where that switch is kept, beside the sites
const AGREED = 'asks-less';      // that they know harmless steps are not asked about any more
const ACTS = ['click', 'fill', 'enter'];
const TRY = ['FULL', 'VALUE', 'CHOICE']; // the page left the box as it was, and the person's task goes on

// What Bob may ask of his own marks once they lie on a page. None of it touches the page itself.
const MARKS = ['less', 'normal', 'more', 'main', 'number', 'answer', 'against', 'next', 'back', 'clear', 'state'];

function browserSession(api, page, post, tell = () => {}, inVideo = null, marker = null) {
  const jobs = new Map(), prompts = new Map(), choices = new Map(), busy = new Map();
  const unresolved = new Set();
  const hand = new Set();        // private sites that a person added on purpose
  const paused = new Set();      // sites in Always here that the browser holds back until they say yes again
  const early = new Set();       // sites from before version 7, when each step was asked about
  const marks = new Map();       // which address a tab had when Bob was told of it
  const own = new Map();         // tabs that Bob opened himself
  const recent = [];             // what he did just now, for the popup. Never kept.
  const stayed = new Map();      // why he left the page in a tab alone
  const painted = new Map();     // tabs with his marks on the page
  let connection = 0, all = false, stuck = false, agreed = false, turning = 0, intent = null, settling = Promise.resolve();
  const permission = (origin) => ({ origins: [origin + '/*'] });
  const pageURL = api.runtime.getURL('access.html');
  const failed = (code, error) => ({ ok: false, code, error });
  const stale = failed('STALE', 'That tab or page changed. Ask Bob to read it again.');
  const denied = failed('BLOCKED', 'Bob cannot work on that page.');
  const waiting = failed('PERMISSION', 'Choose access in the browser, then ask Bob again.');
  const retry = failed('STORAGE', 'Bob blocked access. Retry removal from the extension icon.');
  const ok = (result = {}) => ({ ok: true, result });
  const allowed = (origin) => api.permissions.contains(permission(origin));
  const hostOf = (origin) => new URL(origin).hostname;
  const arriving = (tab) => (tab?.pendingUrl ? { ...tab, url: tab.pendingUrl, pendingUrl: undefined } : tab);

  /** The site Bob may think about in this tab. A private one only counts when a person added it by hand. */
  function siteOf(tab) {
    const site = safeOrigin(tab);
    if (site) return site;
    const origin = usable(tab) ? originOf(tab.url) : '';
    return origin && hand.has(origin) && choices.get(origin) === 'always' && !paused.has(origin) ? origin : '';
  }
  const current = async (tabId, origin) => {
    const tab = await api.tabs.get(tabId).catch(() => null);
    return siteOf(tab) === origin ? tab : null;
  };
  const exact = (pattern) => /^https:\/\/[a-z0-9.-]+\/\*$/.test(pattern);

  // Browser optional host grants can survive a crash. Restore only the exact
  // sites the person remembered here and that the browser still permits.
  const ready = (async () => {
    const records = await api.storage.local.get(null);
    const granted = (await api.permissions.getAll()).origins || [];
    agreed = records[AGREED] === true;
    for (const [origin, choice] of Object.entries(records)) {
      if (originOf(origin) !== origin) continue;
      const held = granted.includes(origin + '/*');
      if (choice === 'never') choices.set(origin, 'never');
      else if (held && (choice === 'hand' || (choice === 'always' && !kindOf(hostOf(origin))))) {
        choices.set(origin, 'always');
        if (choice === 'hand') hand.add(origin);
        else if (!agreed) early.add(origin);
      } else await forget(origin);
    }
    all = records[ALL] === true && granted.includes(EVERY);
    if (Object.hasOwn(records, ALL) && !all) await api.storage.local.remove(ALL).catch(() => {});
    for (const pattern of granted) {
      if (exact(pattern)) await release(pattern.slice(0, -2));
      else if (pattern !== EVERY || !all) await api.permissions.remove({ origins: [pattern] }).catch(() => {});
    }
    await hold();
  })();
  ready.then(tell, () => {});

  function access(tab, origin = siteOf(tab)) {
    if (unresolved.has(origin)) return 'never';
    const choice = choices.get(origin), job = jobs.get(tab.id);
    if (choice === 'never') return 'never';
    if (choice === 'always' && !paused.has(origin)) return 'always';
    if (job?.once && job.origin === origin && Date.now() < job.until) return 'once';
    return all ? 'always' : 'ask';
  }
  const chosen = (origin) => choices.get(origin) === 'always' && !paused.has(origin);
  /** Whether harmless steps there need no question. The page still has its say about each control. */
  const free = (tab, origin) => (chosen(origin) ? !early.has(origin) || all : all) &&
    !kindOf(hostOf(origin)) && !privateAddress(tab.url, tab.title);

  async function forget(origin) {
    try {
      await api.storage.local.remove(origin);
      return true;
    } catch {
      unresolved.add(origin);
      // If deletion alone failed, leave a denial instead of an old allow.
      await api.storage.local.set({ [origin]: 'never' }).catch(() => {});
      return false;
    }
  }

  // Under "All sites" the browser says yes to every site, so look for this one's own grant.
  async function release(origin) {
    if (choices.get(origin) === 'always' || intent?.origins?.includes(origin) ||
        [...jobs.values()].some((job) => job.once && job.origin === origin) ||
        [...prompts.values()].some((ticket) => ticket.origin === origin)) return true;
    await api.permissions.remove(permission(origin)).catch(() => {});
    const left = await api.permissions.getAll().then((now) => (now.origins || []).includes(origin + '/*'), () => true);
    if (left) unresolved.add(origin);
    return !left;
  }

  /** Taking back "All sites" can take single sites with it. Those wait for another yes, and are not used until then. */
  async function hold() {
    for (const [origin, choice] of choices) {
      if (choice !== 'always') continue;
      if (await allowed(origin).catch(() => false)) paused.delete(origin);
      else paused.add(origin);
    }
  }

  async function reconcile() {
    await ready;
    await settle();
    if (turning) return;
    for (const pattern of (await api.permissions.getAll()).origins || []) {
      if (exact(pattern)) await release(pattern.slice(0, -2));
      // Only the switch in the popup turns "All sites" on.
      else if (!(pattern === EVERY && (all || intent?.what === 'all'))) await api.permissions.remove({ origins: [pattern] }).catch(() => {});
    }
    for (const origin of [...paused]) if (await allowed(origin).catch(() => false)) paused.delete(origin);
    tell();
  }

  function cancelPrompt(ticket) {
    prompts.delete(ticket.id);
    clearTimeout(ticket.timer);
  }

  async function end(tabId, notify = false) {
    busy.delete(tabId);
    for (const ticket of prompts.values()) if (ticket.tabId === tabId) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    const job = jobs.get(tabId);
    if (!job) return tell();
    jobs.delete(tabId);
    clearTimeout(job.timer);
    if (notify) post({ event: 'stop', tabId });
    tell();
    await Promise.all([job.doc, job.nextDoc].filter(Boolean).map((doc) =>
      api.tabs.sendMessage(tabId, { type: 'end', doc }, { frameId: 0 }).catch(() => {})));
    if (job.once) await release(job.origin);
  }

  function begin(tabId, origin, once = false) {
    const job = jobs.get(tabId) || { origin };
    if (once) job.once = true;
    clearTimeout(job.timer);
    job.until = Date.now() + 300000;
    job.timer = setTimeout(() => end(tabId, true), 300000);
    jobs.set(tabId, job);
    return job;
  }

  async function revoke(origin) {
    for (const [id, token] of busy) if (token.origin === origin) busy.delete(id);
    for (const ticket of prompts.values()) if (ticket.origin === origin) cancelPrompt(ticket);
    if (intent?.origins?.includes(origin)) intent = null;
    for (const set of [choices, hand, paused, early]) set.delete(origin);
    unresolved.add(origin);
    for (const [id, mine] of painted) if (mine.origin === origin) steer({ tabId: id, origin, act: 'clear' }).catch(() => {});
    const closing = [...jobs.entries()].filter(([, job]) => job.origin === origin).map(([id]) => end(id, true));
    const removed = await forget(origin);
    await Promise.all(closing);
    const released = await release(origin);
    if (!removed || !released) return retry;
    unresolved.delete(origin);
    tell();
    return ok();
  }

  function grants() {
    const list = new Map([...choices].filter(([origin]) => !paused.has(origin)));
    for (const job of jobs.values()) if (job.once && !list.has(job.origin)) list.set(job.origin, 'once');
    for (const origin of unresolved) list.set(origin, 'never');
    return [...list].map(([origin, permission]) => ({ origin, permission, ...(permission === 'always' && hand.has(origin) && { hand: true }) }));
  }

  async function ask(tabId, origin) {
    if ([...prompts.values()].some((t) => t.tabId === tabId && t.origin === origin)) return waiting;
    if (prompts.size >= 4) return failed('BUSY', 'Finish the open browser requests first.');
    const id = crypto.randomUUID();
    const ticket = { id, tabId, origin };
    prompts.set(id, ticket);
    ticket.timer = setTimeout(() => {
      cancelPrompt(ticket);
      release(origin);
      tell();
    }, 120000);
    try {
      const panel = await api.tabs.create({ url: pageURL + '#' + id, active: true });
      ticket.panelId = panel.id;
      tell();
      return waiting;
    } catch {
      cancelPrompt(ticket);
      return denied;
    }
  }

  /** Writes a decision down, and takes everything back when that did not work or no longer holds. */
  async function keep(origin, choice, holds = () => true) {
    let saved = false;
    try {
      await api.storage.local.set({ [origin]: choice });
      saved = (choice === 'never' || await allowed(origin)) && await holds();
    } catch { /* roll back both layers below */ }
    if (!saved || unresolved.has(origin)) {
      for (const set of [choices, hand, paused, early]) set.delete(origin);
      await forget(origin);
      await release(origin);
      return false;
    }
    choices.set(origin, choice === 'never' ? 'never' : 'always');
    for (const set of [hand, paused, early]) set.delete(origin);
    if (choice === 'hand') hand.add(origin);
    // They were told of it with this choice. Sites from before still ask about each step until they have been told as well.
    if (choice !== 'never' && !early.size && !agreed) await agree().catch(() => {});
    if (choice === 'never') {
      for (const [id, token] of busy) if (token.origin === origin) busy.delete(id);
      for (const [id, job] of jobs) if (job.origin === origin) await end(id, true);
      await release(origin);
    }
    tell();
    return true;
  }

  async function agree() {
    await api.storage.local.set({ [AGREED]: true });
    agreed = true;
    early.clear();
    tell();
  }

  // ------------------------------------------------------------- all sites ---
  async function allOn() {
    try {
      await api.storage.local.set({ [ALL]: true });
      await agree();
    } catch {
      await api.storage.local.remove(ALL).catch(() => {});
      await api.permissions.remove({ origins: [EVERY] }).catch(() => {});
      await hold();
      return failed('STORAGE', 'That could not be saved, so it stays off.');
    }
    all = true;
    stuck = false;
    tell();
    return ok();
  }

  async function allOff() {
    all = false;
    turning++;
    try {
      if (intent?.what === 'all') intent = null;
      for (const [id, token] of busy) if (!chosen(token.origin) && !jobs.get(id)?.once) busy.delete(id);
      const closing = [...jobs].filter(([, job]) => !job.once && !chosen(job.origin)).map(([id]) => end(id, true));
      const saved = await api.storage.local.remove(ALL).then(() => true, () => false);
      if (!saved) await api.storage.local.set({ [ALL]: false }).catch(() => {});
      await Promise.all(closing);
      await api.permissions.remove({ origins: [EVERY] }).catch(() => {});
      const left = await api.permissions.getAll().then((now) => (now.origins || []).includes(EVERY), () => true);
      await hold();
      stuck = left;
      return left ? failed('STORAGE', 'All sites is off. The browser still lists the permission. Remove it in the browser’s own settings for Bob.') : ok();
    } finally {
      turning--;
      tell();
    }
  }

  /** The browser's own question can close the popup, so the wish is kept here until the browser has said yes. */
  function settle() {
    const run = async () => {
      if (!intent) return ok();
      if (Date.now() > intent.until) {
        intent = null;
        return stale;
      }
      const wish = intent;
      if (wish.what === 'all') {
        if (!await api.permissions.contains({ origins: [EVERY] })) return waiting;
        if (intent !== wish) return stale;
        const done = await allOn();
        if (intent === wish) intent = null;
        return done;
      }
      for (const origin of wish.origins) if (!await allowed(origin)) return waiting;
      for (const origin of wish.origins) {
        if (!await keep(origin, wish.choice, () => intent === wish)) {
          intent = null;
          return failed('STORAGE', 'That could not be saved. Try again.');
        }
      }
      if (intent === wish) intent = null;
      return ok();
    };
    return settling = settling.then(run, run);
  }

  // ------------------------------------------------ the extension's own page ---
  const MODES = ['always', 'hand', 'never'];
  const listed = (origins) => Array.isArray(origins) && origins.length > 0 && origins.length <= 40 && origins.every((o) => typeof o === 'string' && originOf(o) === o);

  async function overview(tabId) {
    const tab = Number.isInteger(tabId) ? await api.tabs.get(tabId).catch(() => null) : null;
    const origin = tab && !tab.incognito ? originOf(tab.url) : '', site = tab && siteOf(tab);
    const host = origin && hostOf(origin), last = tab && stayed.get(tab.id);
    return ok({
      all, stuck, asking: prompts.size,
      early: [...early],
      paused: [...paused],
      working: [...jobs].map(([id, job]) => ({ tabId: id, host: hostOf(job.origin), op: job.op || '' })),
      recent: recent.slice(0, 8),
      site: !tab ? null : {
        origin, host: host || '', title: '',
        permission: !origin ? '' : unresolved.has(origin) ? 'never' : site ? access(tab, site) : choices.get(origin) === 'never' ? 'never' : 'ask',
        chosen: choices.get(origin) || '', hand: hand.has(origin), paused: paused.has(origin), kind: host ? kindOf(host) : '',
        // Whether he stays out of just this page although the site is fine, and why.
        out: site || !origin ? '' : kindOf(host) ? 'kind' : privateAddress(tab.url, tab.title) || 'page',
        left: last && last.url === tab.url ? last.why : '',
      },
      sites: grantsForPerson(),
    });
  }
  function grantsForPerson() {
    const list = grants().map((g) => ({ ...g, retry: unresolved.has(g.origin) }));
    for (const origin of paused) list.push({ origin, permission: 'always', paused: true, ...(hand.has(origin) && { hand: true }) });
    return list;
  }

  async function manage(message) {
    switch (message.type) {
      case 'list': return ok(grants().map((g) => ({ ...g, retry: unresolved.has(g.origin) })));
      case 'state': return overview(message.tabId);
      case 'revoke':
        return grantsForPerson().some((g) => g.origin === message.origin) ? revoke(message.origin) : denied;
      case 'intend': {
        const wish = { what: message.what, until: Date.now() + 120000 };
        if (message.what === 'site') {
          if (!listed(message.origins) || !['always', 'hand'].includes(message.choice)) return denied;
          // A private site needs the words that go with it, never the ordinary ones.
          if (message.choice === 'always' && message.origins.some((o) => kindOf(hostOf(o)))) return denied;
          Object.assign(wish, { origins: message.origins, choice: message.choice });
        } else if (message.what !== 'all') return denied;
        intent = wish;
        return ok();
      }
      case 'settle': {
        const done = await settle();
        await reconcile();
        return done;
      }
      case 'drop':
        intent = null;
        await reconcile();
        return ok();
      case 'never': {
        if (!listed(message.origins)) return denied;
        for (const origin of message.origins) if (!await keep(origin, 'never')) return failed('STORAGE', 'That could not be saved. Try again.');
        return ok();
      }
      case 'all-off': return allOff();
      case 'agree':
        await agree();
        return ok();
      case 'halt':
        await Promise.all([...jobs.keys()].map((id) => end(id, true)));
        return ok();
      default: return denied;
    }
  }

  async function ui(message, sender) {
    if (sender?.id !== api.runtime.id || sender.tab?.incognito) return denied;
    if (message.type === 'stop') {
      const tabId = sender.tab?.id;
      const job = jobs.get(tabId);
      if (sender.frameId !== 0 || !job || !message.doc || ![job.doc, job.nextDoc, job.previous].includes(message.doc)) return denied;
      await end(tabId, true);
      return ok();
    }
    await ready;
    if (sender.url === pageURL || sender.url === pageURL + '#sites') return manage(message);
    const ticket = prompts.get(message.ticket);
    if (!ticket && sender.url === pageURL + '#' + message.ticket && message.type === 'choose') {
      await reconcile();
      return stale;
    }
    if (!ticket || sender.url !== pageURL + '#' + ticket.id || !sender.tab ||
        (ticket.panelId !== undefined && ticket.panelId !== sender.tab.id)) return stale;
    const { origin, tabId } = ticket;
    if (message.type === 'inspect') {
      intent = null; // what they decide here is what counts
      return ok({ origin });
    }
    if (ticket.deciding || message.type !== 'choose' || !['once', 'always', 'never', 'cancel'].includes(message.choice)) return denied;
    ticket.deciding = true;
    const choice = message.choice;
    if (choice === 'cancel') {
      cancelPrompt(ticket);
      await release(origin);
      tell();
      return ok();
    }
    const tab = await current(tabId, origin);
    const permitted = choice === 'never' || await allowed(origin);
    if (!tab || !permitted || !prompts.has(ticket.id)) {
      cancelPrompt(ticket);
      await release(origin);
      tell();
      return stale;
    }
    if (choice === 'once') {
      if (choices.get(origin) === 'always') {
        // It was held back since "All sites" went off, and they want less now.
        for (const set of [choices, hand, paused, early]) set.delete(origin);
        await forget(origin);
      }
      cancelPrompt(ticket);
      begin(tabId, origin, true);
      tell();
    } else {
      for (const other of prompts.values()) if (other !== ticket && other.origin === origin) cancelPrompt(other);
      // Keep the ticket live until persistence succeeds. End or disconnect
      // during the write must never publish an Always grant after cancellation.
      const saved = await keep(origin, choice, async () => !!await current(tabId, origin) && prompts.has(ticket.id));
      cancelPrompt(ticket);
      await release(origin);
      tell();
      if (!saved) return failed('STORAGE', 'Could not save access. Check site choices and ask Bob again.');
    }
    // Back to the page that Bob asked about. The person finds it where they left it.
    const back = await current(tabId, origin);
    if (back && !back.active && api.tabs.update) await api.tabs.update(tabId, { active: true }).catch(() => {});
    return ok();
  }

  // ------------------------------------------------------------ Bob's work ---
  function noted(op, origin, name = '') {
    const last = recent[0], host = hostOf(origin);
    if (last && last.op === op && last.host === host && last.name === name) last.at = Date.now();
    else recent.unshift({ op, host, name: String(name).slice(0, 80), at: Date.now() });
    recent.length = Math.min(recent.length, 12);
  }

  async function work(req, live) {
    const { tabId, origin, doc, ref, value, direction, approved } = req;
    // The same step, for a box that holds something: only ever with a person's yes.
    const over = req.op === 'refill', op = over ? 'fill' : req.op;
    const tab = await api.tabs.get(tabId).catch(() => null);
    if (!live()) return stale;
    if (!tab) return denied;
    const existing = jobs.get(tabId);
    if (existing?.origin === origin && op === 'read' && (tab.pendingUrl || tab.status === 'loading')) {
      return siteOf(arriving(tab)) === origin ? stale : denied;
    }
    if (siteOf(tab) !== origin) return denied;
    if (existing && (existing.origin !== origin || Date.now() >= existing.until)) {
      await end(tabId, true);
      return stale;
    }
    const choice = access(tab);
    if (choice === 'never') return denied;
    if (choice === 'ask') return op === 'read' ? ask(tabId, origin) : denied;
    const granted = await allowed(origin);
    if (!live()) return stale;
    if (!granted) {
      if (choice === 'always' && !chosen(origin)) await allOff();
      else await revoke(origin);
      return denied;
    }
    if (jobs.get(tabId) !== existing || access(tab) !== choice) return stale;
    if (op === 'video') return watch(req, existing, tab, live);
    if (op === 'settle') return settles(req, existing, tab, live);
    if (op !== 'read') {
      if (!existing?.usable || doc !== existing.doc || tab.url !== existing.url) return stale;
      if (op === 'text' || op === 'mark') return reading(req, tab, existing, live);
      if (op === 'scroll') {
        if (!['up', 'down'].includes(direction)) return denied;
      } else {
        // Either a person said yes to this very step, or the site is free and the page agrees that it is harmless.
        const may = approved === true || (approved === 'rule' && choice === 'always' && !existing.careful && free(tab, origin));
        if (!may || !Number.isInteger(ref) || ref < 1 || ref > 250 ||
            (op === 'fill' && (typeof value !== 'string' || !value || value.length > 4000)) || (over && approved !== true)) return denied;
        const out = existing.out?.get(ref);
        if (out && !welcome(out)) return denied;
      }
    }
    const job = begin(tabId, origin);
    const navigation = job.navigation;
    job.usable = false;
    job.op = op;
    if (op === 'click' || op === 'enter') job.pressed = Date.now();
    // Both frames can send Stop until the replacement read has returned.
    if (op === 'read') job.nextDoc = crypto.randomUUID();
    const input = { op, origin, url: tab.url, doc: job.nextDoc || job.doc };
    if (hand.has(origin) && chosen(origin)) input.hand = true;
    if (all) input.wide = true;
    if (op === 'scroll') input.direction = direction;
    if (ACTS.includes(op)) Object.assign(input, { ref, approved });
    if (op === 'fill') Object.assign(input, { value, ...(over && { over: true }) });
    tell();
    // Where the browser names its documents, a press goes to the one that was read or to none.
    const target = op !== 'read' && job.document ? { tabId, documentIds: [job.document] } : { tabId, frameIds: [0] };
    const frames = await api.scripting.executeScript({ target, func: page, args: [input] }).catch(() => null);
    const data = frames?.[0]?.frameId === 0 && frames[0].result;
    if (!live() || jobs.get(tabId) !== job) {
      await api.tabs.sendMessage(tabId, { type: 'end', doc: input.doc }, { frameId: 0 }).catch(() => {});
      return stale;
    }
    if (op !== 'read' && TRY.includes(data?.code)) return failed(data.code, data.error);
    if (!data || data.error) {
      if (data?.why) stayed.set(tabId, { url: tab.url, why: data.why });
      await end(tabId);
      return data?.code === 'STALE' ? stale : denied;
    }
    if (op !== 'read') {
      const { name, ...told } = data;
      noted(op, origin, name);
      tell();
      return ok(told);
    }
    const latest = await api.tabs.get(tabId).catch(() => null);
    const valid = siteOf(arriving(latest)) === origin && await allowed(origin);
    if (!live() || jobs.get(tabId) !== job) return stale;
    if (!valid) {
      await end(tabId);
      return stale;
    }
    job.previous = job.doc;
    job.doc = job.nextDoc;
    job.nextDoc = null;
    job.url = tab.url;
    job.document = frames[0].documentId;
    // A same-site redirect can finish while the page reader is running.
    // Keep this tab's grant for another read, never for another click.
    if (navigation !== job.navigation || latest.pendingUrl || latest.url !== tab.url) return stale;
    job.usable = true;
    job.careful = data.careful === true;
    stayed.delete(tabId);
    noted('read', origin);
    tell();
    const { careful, ...report } = data;
    // Links to other sites only lead where Bob may go anyway.
    job.out = new Map();
    const elements = (report.elements || []).filter((item) => {
      if (!item.to) return true;
      if (!welcome(item.to)) return false;
      job.out.set(item.ref, item.to);
      item.to = hostOf(item.to);
      return true;
    });
    return ok({ origin, tabId, doc: job.doc, ...report, elements,
      ...(choice === 'always' && !job.careful && free(tab, origin) && { free: true }) });
  }
  /** Until the page has done what the last step set off. It may be gone to another address by then, which is an answer too. */
  async function settles({ tabId, origin, doc, wait }, job, tab, live) {
    if (!job || job.doc !== doc || !page.calm) return stale;
    begin(tabId, origin);
    if (tab.url !== job.url || tab.pendingUrl || tab.status === 'loading') return ok({ moved: true });
    const input = wait === 'short' ? { first: 220, quiet: 90, most: 1200, busy: 2500 } : wait === 'long' ? { first: 1500 } : {};
    let timer;
    const frames = await Promise.race([
      api.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: page.calm, args: [input] }).catch(() => null),
      new Promise((resolve) => { timer = setTimeout(resolve, 6500, null); }),
    ]);
    clearTimeout(timer);
    if (!live() || jobs.get(tabId) !== job) return stale;
    const now = await api.tabs.get(tabId).catch(() => null), data = frames?.[0]?.result;
    return ok({ ...(data?.changed && { changed: true }), ...((!data || now?.url !== job.url) && { moved: true }) });
  }
  // What may be asked about a video, and nothing beside it. None of it changes the page, so what was read there still counts.
  const WATCH = ['state', 'captions', 'chapters', 'seek', 'play', 'pause', 'still', 'probe'];
  /** Captions, chapters, a still, and going to a second: in the very page that was read, and only there. */
  async function watch({ tabId, origin, doc, film }, job, tab, live) {
    if (!job?.usable || doc !== job.doc || tab.url !== job.url) return stale;
    if (!inVideo || !WATCH.includes(film?.do)) return denied;
    begin(tabId, origin);
    const input = { do: film.do };
    for (const name of ['at', 'skip', 'width']) if (Number.isFinite(film[name]) && film[name] >= 0) input[name] = film[name];
    if (film.play === true) input.play = true;
    if (Array.isArray(film.times)) input.times = film.times.filter((n) => Number.isFinite(n) && n >= 0).slice(0, 40);
    const target = job.document ? { tabId, documentIds: [job.document] } : { tabId, frameIds: [0] };
    const frames = await api.scripting.executeScript({ target, func: inVideo, args: [input] }).catch(() => null);
    const data = frames?.[0]?.frameId === 0 && frames[0].result;
    if (!live() || jobs.get(tabId) !== job || !job.usable) return stale;
    if (!data) return failed('PAGE', 'The video on that page could not be reached.');
    noted('video', origin);
    tell();
    return ok(data);
  }
  /** The words of a page that was just read, and marks on them. Neither changes the page, so the read stays good. */
  async function reading({ op, tabId, origin, doc, marks: wanted, view }, tab, job, live) {
    if (!marker) return denied;
    const target = job.document ? { tabId, documentIds: [job.document] } : { tabId, frameIds: [0] };
    if (op === 'mark') await api.scripting.insertCSS({ target, css: marker.css }).catch(() => null);
    const input = { op, origin, url: tab.url, doc, ...(op === 'mark' && { marks: wanted, view }) };
    const frames = await api.scripting.executeScript({ target, func: marker.func, args: [input] }).catch(() => null);
    const data = frames?.[0]?.frameId === 0 && frames[0].result;
    if (!live() || jobs.get(tabId) !== job || !job.usable) return stale;
    if (!data || data.error) return data?.code === 'STALE' ? stale : data?.code === 'OLD' ? failed('OLD', data.error) : denied;
    if (op === 'mark') painted.set(tabId, { origin, id: doc, url: tab.url.split('#')[0] });
    noted(op === 'mark' ? 'mark' : 'read', origin);
    tell();
    const { error, ...told } = data;
    return ok(told);
  }
  /** Less, more, the next one, away with them: said to the marks themselves, which are Bob's and hold no words of the page. */
  async function steer({ tabId, origin, act }) {
    const mine = painted.get(tabId), tab = mine && await api.tabs.get(tabId).catch(() => null);
    if (!MARKS.includes(act) || !mine || mine.origin !== origin) return denied;
    if (!tab || tab.url.split('#')[0] !== mine.url) return painted.delete(tabId), stale;
    const told = await api.tabs.sendMessage(tabId, { type: 'marks', id: mine.id, act }, { frameId: 0 }).catch(() => null);
    if (act === 'clear' || !told?.ok) painted.delete(tabId);
    return told?.ok ? ok(told) : act === 'clear' ? ok() : stale;
  }
  /** Whether a link may lead Bob to that site: only under "All sites", and never to a private or refused one. */
  const welcome = (origin) => all && safeOrigin({ id: 0, incognito: false, url: origin }) === origin &&
    choices.get(origin) !== 'never' && !unresolved.has(origin);

  // ----------------------------------------------------------- tabs by number ---
  function told(tab, origin, permission) {
    const mark = marks.get(tab.id);
    const doc = mark?.url === tab.url ? mark.doc : crypto.randomUUID();
    marks.set(tab.id, { doc, url: tab.url });
    return { tabId: tab.id, origin, doc, active: !!tab.active, permission,
      // What a page is called goes to Bob only from sites they have allowed.
      ...(['always', 'once'].includes(permission) && { title: String(tab.title || '').slice(0, 200) }),
      ...(own.get(tab.id) === origin && { own: true }) };
  }
  /** The very tab that Bob was told of, still on the same page. */
  async function meant({ tabId, origin, doc }) {
    const tab = await api.tabs.get(tabId).catch(() => null), mark = marks.get(tabId);
    if (!tab || tab.pendingUrl || !mark || mark.doc !== doc || mark.url !== tab.url) return { no: stale };
    if (siteOf(tab) !== origin || access(tab, origin) === 'never') return { no: denied };
    return { tab };
  }

  async function find({ words }) {
    if (typeof words !== 'string' || words.length > 200) return denied;
    const front = await api.windows.getLastFocused({ windowTypes: ['normal'] });
    const tabs = [];
    let more = false;
    for (const tab of await api.tabs.query({})) {
      if (tab.incognito) continue;
      let host = '';
      try { host = new URL(tab.url).hostname; } catch { /* a tab without an address */ }
      if (!fits(words, tab.title, host)) continue;
      const site = siteOf(tab), permission = site ? access(tab, site) : 'never';
      if (permission === 'never' || tabs.length >= 60) more = true; // there is another, which only the person can choose
      else tabs.push({ ...told(tab, site, permission), active: !!tab.active && tab.windowId === front.id });
    }
    return ok({ tabs, more });
  }
  async function show(req) {
    const { tab, no } = await meant(req);
    if (no) return no;
    await api.tabs.update(tab.id, { active: true });
    const seen = await api.windows.get(tab.windowId).catch(() => null);
    await api.windows.update(tab.windowId, seen?.state === 'minimized' ? { focused: true, state: 'normal' } : { focused: true }).catch(() => {});
    const after = await api.tabs.get(tab.id).catch(() => null);
    if (!after?.active || siteOf(after) !== req.origin) return stale;
    noted('show', req.origin);
    tell();
    return ok(told(after, req.origin, access(after, req.origin)));
  }
  async function open({ url }) {
    const origin = safeOrigin({ id: 0, url, incognito: false });
    if (!origin || choices.get(origin) === 'never' || unresolved.has(origin)) return denied;
    const front = await api.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
    const tab = await api.tabs.create({ url, active: true, ...(front && !front.incognito && { windowId: front.id }) });
    own.set(tab.id, origin);
    if (front) await api.windows.update(front.id, { focused: true }).catch(() => {});
    noted('open', origin);
    tell();
    return ok({ tabId: tab.id, origin });
  }
  // A comparison never gets a list of the other windows, or names from unapproved sites.
  async function peers() {
    const front = await api.windows.getLastFocused({ windowTypes: ['normal'] });
    if (!front || front.incognito) return denied;
    const tabs = [];
    for (const tab of await api.tabs.query({ windowId: front.id })) {
      if (tab.windowId !== front.id || tab.incognito) continue;
      const origin = safeOrigin(tab), permission = origin && access(tab, origin);
      if (!origin || permission === 'never') continue;
      tabs.push({ ...told(tab, origin, permission), pinned: !!tab.pinned, audible: !!tab.audible });
    }
    return ok({ windowId: front.id, tabs: tabs.slice(0, 120), more: tabs.length > 120 });
  }
  async function shut(req) {
    const { tab, no } = await meant(req);
    if (no) return no;
    if (req.approved !== true && !(req.approved === 'rule' && own.get(tab.id) === req.origin)) return denied;
    if (req.op === 'dismiss') {
      // Never substitute a neighbour for a tab, even after the approval window has been up for minutes.
      if (req.approved !== true || req.keep === tab.id || jobs.has(tab.id) || busy.has(tab.id)) return denied;
      const keep = await api.tabs.get(req.keep).catch(() => null), mark = marks.get(req.keep);
      const latest = (await meant(req)).tab;
      if (!latest || !keep || !mark || !safeOrigin(keep) || mark.doc !== req.keepDoc || mark.url !== keep.url ||
          keep.windowId !== req.windowId || latest.windowId !== req.windowId || latest.pinned || latest.audible ||
          !safeOrigin(latest) || jobs.has(tab.id) || busy.has(tab.id)) return stale;
    } else await end(tab.id);
    api.tabs.remove(tab.id).catch(() => {});
    // A page can ask something before it goes. Then the tab is still there, and that is what Bob is told.
    for (let wait = 40; wait < 1500; wait *= 2) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (!await api.tabs.get(tab.id).catch(() => null)) {
        noted('shut', req.origin);
        tell();
        return ok();
      }
    }
    return failed('ASKING', 'The page asks something before it closes.');
  }

  async function request(req) {
    const { op, tabId, origin } = req;
    const generation = connection;
    // End and disconnect must interrupt even a first read waiting on tabs.get.
    if (['read', 'text', 'mark', 'scroll', 'video', 'settle', 'refill', 'end', ...ACTS].includes(op)) {
      if (typeof origin !== 'string' || !origin || !Number.isInteger(tabId) || tabId < 0) return denied;
      if (op === 'end') {
        const work = jobs.get(tabId) || busy.get(tabId);
        if (work && work.origin !== origin) return denied;
        await end(tabId);
        return ok();
      }
      if (busy.has(tabId)) return failed('BUSY', 'Bob is still working in this tab.');
      const token = { origin };
      busy.set(tabId, token);
      const live = () => connection === generation && busy.get(tabId) === token;
      try {
        await ready;
        return live() ? await work(req, live) : stale;
      } finally { if (live()) busy.delete(tabId); }
    }
    await ready;
    if (generation !== connection) return stale;
    if (op === 'tabs') {
      const front = await api.windows.getLastFocused({ windowTypes: ['normal'] });
      const tabs = await api.tabs.query({});
      const list = [];
      for (const tab of tabs) {
        const site = siteOf(tab);
        if (!site) continue;
        const permission = access(tab, site);
        if (permission === 'never') continue;
        list.push({ tabId: tab.id, origin: site, active: !!tab.active && tab.windowId === front.id, permission, ...(hand.has(site) && { hand: true }),
          // The question about it is still open, so Bob can wait for the answer.
          ...([...prompts.values()].some((ticket) => ticket.tabId === tab.id && ticket.origin === site) && { asking: true }) });
      }
      return ok(list);
    }
    if (op === 'marks') return steer(req);
    if (op === 'grants') return ok(grants());
    if (op === 'revoke') return grants().some((g) => g.origin === origin) ? revoke(origin) : denied;
    if (op === 'find') return find(req);
    if (op === 'peers') return peers();
    if (op === 'dismiss') return shut(req);
    if (op === 'show') return show(req);
    if (op === 'open') return open(req);
    if (op === 'shut') return shut(req);
    return denied;
  }

  function removed(tabId) {
    for (const map of [marks, own, stayed, painted]) map.delete(tabId);
    for (const ticket of prompts.values()) if (ticket.panelId === tabId) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    return end(tabId, true);
  }
  function changed(tabId, change, tab) {
    const moving = change.url || change.status === 'loading';
    if (moving) marks.delete(tabId);
    if (!moving && !change.title) return;
    if (moving) for (const ticket of prompts.values()) if (ticket.tabId === tabId) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    const job = jobs.get(tabId);
    if (!job) return;
    const destination = arriving(tab), site = siteOf(destination);
    if (site !== job.origin) {
      // A link that Bob pressed under "All sites" may lead to another one. Anything else that takes the tab away is a stop.
      const led = all && !job.once && site && access(destination, site) === 'always' && Date.now() - job.pressed < 10000;
      return end(tabId, !led);
    }
    if (moving) {
      job.usable = false;
      job.navigation = (job.navigation || 0) + 1;
    }
  }
  async function permissionsRemoved() {
    await ready;
    if (turning) return;
    if (all && !await api.permissions.contains({ origins: [EVERY] }).catch(() => false)) return allOff();
    for (const { origin, permission } of grants()) {
      if (permission !== 'never' && !await allowed(origin)) await revoke(origin);
    }
    tell();
  }
  async function close() {
    connection++;
    busy.clear();
    for (const ticket of prompts.values()) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    await Promise.all([...jobs.keys()].map((id) => end(id)));
    tell();
  }
  /** For the icon: how much is going on, without saying where. */
  const status = () => ({ all, asking: prompts.size, working: jobs.size, op: [...jobs.values()].at(-1)?.op || '' });
  return { request, ui, removed, changed, permissionsRemoved, reconcile, close, status, ready };
}

if (typeof module !== 'undefined') module.exports = { browserSession, safeOrigin };
