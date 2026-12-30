'use strict';
// Scam guard. What someone pastes on its page, or asks about ("is this real?"), is judged at once, without a switch.
// The switch is for the rest: looking at pages in the browser, Bob's own pages and mail by itself.
// Only that switch is written to disk.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { read, writeSync } = require('../safe-file');
const { protect } = require('../private-view');
const { tidy } = require('../language');
const { check, parse, strange, mailbox } = require('../guard/check');
const { registry, Dates, lookup } = require('../guard/registry');
const { scan, webPage, message, destinations, needed, ordinary, front } = require('../guard/sources');
const { isBrowser } = require('../apps');
const { packet, review } = require('../guard/review');
const { read: understand, message: judge } = require('../guard/read');
const { FAMILIES, belongs } = require('../guard/brands');
const RECENT = 15 * 60000;
const TICKET = 90000;
const ASK = /^(?:is (?:this|it|that)(?: (?:site|page|e-?mail|message|link|download|website))? (?:real|legit(?:imate)?|genuine|a (?:scam|fake|trick)|phishing|safe|fake)|can i trust (?:this|that)(?: (?:site|page|e-?mail|message|link|download|website))?|does this look (?:real|legit(?:imate)?|like a scam)|(?:check|scan) (?:this|that|the) (?:page|site|website|e-?mail|message|link) for (?:a scam|scams|phishing))$/i;
const OPEN = /^(?:(?:show|start|enable|open|turn on|bring up)(?: me)? (?:the |my )?)?scam ?guard$/i;
const OFF = /^(?:turn off|disable|stop) (?:the |my )?scam ?guard$/i;
const GUARD = 'guard';
const badges = ['Nothing stands out', 'Have a second look', 'Stop'];
const value = (s, n = 300) => typeof s === 'string' ? s.slice(0, n).trim() : '';

module.exports = (ctx, more = {}) => {
  const { app, settings, talk, home, agent } = ctx, file = path.join(app.getPath('userData'), 'scam-guard.json');
  const mail = ctx.parts?.connections?.mail, dates = new Dates();
  let enabled = read(file)?.enabled === true;
  let page, ticket, running, requested, recentMail, lastNotice = 0, lastStop = 0, monitor, locked = false, epoch = 0;
  let records = [], expiry, lastAwake = !!talk.active;
  const changed = () => home.tell(GUARD, { changed: true });
  function prune() {
    const expiry = Date.now() - RECENT;
    records = records.filter((r) => r.at > expiry);
    if (ticket && (ticket.expires <= Date.now() || !records.some((r) => r.id === ticket.id))) ticket = null;
  }
  function expire() {
    clearTimeout(expiry);
    prune();
    if (!records.length) return;
    expiry = setTimeout(() => {
      expire();
      if (page) changed();
    }, Math.max(1, records.at(-1).at + RECENT - Date.now()));
    expiry.unref?.();
  }
  const find = (id) => {
    prune();
    const item = records.find((r) => r.id === id);
    if (!item) throw new Error('That check is gone. Paste it again.');
    return item;
  };
  function cancel() {
    ticket = null;
    running?.abort();
    running = null;
  }
  function clear() {
    epoch++;
    clearTimeout(monitor);
    clearTimeout(expiry);
    monitor = null;
    cancel();
    if (mail) mail.guard = null;
    dates.clear();
    records = [];
    requested = recentMail = null;
    lastNotice = lastStop = 0;
  }
  const awake = () => !locked && !!talk.active;
  const active = () => enabled && awake();
  function view() {
    prune();
    return {
      enabled, awake: awake(), canAsk: !!settings.key?.(),
      items: records.map(({ id, at, origin, address, level, reason, sender, replies, domains, requests, ageDays, domain, model, kind, words, known }) =>
        ({ id, at, kind, words, known, origin, address, level, reason, sender, replies, domains, requests, ageDays, domain, model, canDate: !!registry(domain) })),
    };
  }
  function reveal(item) {
    requested = item && { id: item.id };
    home.open(GUARD);
    home.tell(GUARD, { changed: true, select: requested });
  }
  function haltIfWorking(item, windowId) {
    if (windowId && item.level === 2 && agent.running && String(ctx.input?.foreground?.()) === String(windowId)) agent.halt?.();
  }
  function warn(item, windowId) {
    if (!active() || !item.level) return;
    haltIfWorking(item, windowId);
    if (Date.now() - lastNotice < 10000 && item.level < 2) return;
    if (item.level === 2 && Date.now() - lastStop > 3500 && !ticket && !running) {
      lastStop = lastNotice = Date.now();
      reveal(item);
      return;
    }
    lastNotice = Date.now();
    // Direct to Bob's bar. Keep the destination out of speech, task history and logs.
    ctx.send?.(ctx.windows?.()?.island, 'caption', {
      kind: item.level === 2 ? 'error' : 'say',
      text: `${badges[item.level]}: ${item.address}\n${item.reason}`,
      acts: [{ label: 'Check a link', send: 'island:home', data: GUARD }],
    });
  }
  /** A message is judged as a whole; its age and lookups are about the address in it that matters. */
  function weigh(data) {
    const result = judge(data), target = parse(result.address);
    return { ...result, ageDays: target ? dates.age(target.host) : null, domain: target?.site || '', sender: '', known: '' };
  }
  function evaluate(data) {
    if (data.kind === 'message') return weigh(data);
    const sender = mailbox(data.from), base = sender || parse(data.url);
    const result = check({ ...data, ageDays: base ? dates.age(base.host) : null });
    if (!base && strange(data.url)) return { ...result, ageDays: null, domain: '', sender: '', known: '' };
    // In mail the highlighted destination can be a link or a reply address.
    // Its registry, displayed age and preview must all refer to that same site.
    const target = data.from && (mailbox(result.address) || parse(result.address)) || base;
    if (!target) return null;
    return { ...result, ageDays: dates.age(target.host), domain: target.site, sender: sender?.address || '',
      known: !result.level && FAMILIES.find((g) => belongs(target.host, g))?.brand || '' };
  }
  function inspect(data, origin, { manual = false, keep = false, mailKey, quiet = false } = {}) {
    if (!data || (!manual && !active())) return null;
    const result = evaluate(data);
    if (!result || (!result.level && !keep && !manual)) return result;
    prune();
    const before = !manual && records.find((r) => r.origin === origin && r.address === result.address &&
      r.localReason === result.reason && r.localLevel === result.level && r.mailKey === mailKey);
    if (before) {
      if (mailKey) recentMail = before.id;
      haltIfWorking(before, data.windowId);
      return before;
    }
    const replies = (Array.isArray(data.replyTo) ? data.replyTo : [data.replyTo]).slice(0, 8).map((r) => mailbox(r)?.address).filter(Boolean);
    const domains = [...new Set((data.links || []).slice(0, 30).map((l) => parse(l?.href || l)?.host).filter(Boolean))];
    const requests = [data.password && 'Password', data.card && 'Card details', data.download && 'Download'].filter(Boolean);
    const item = { ...result, kind: data.kind || (data.from ? 'mail' : 'page'), words: data.kind === 'message' ? data.text.replace(/\s+/g, ' ').slice(0, 90) : '', id: randomUUID(), origin, at: Date.now(), replies, domains, requests, mailKey,
      localReason: result.reason, localLevel: result.level,
      payload: packet(data, result.ageDays, result.domain) };
    // What was looked at, for a second look once the age is known. In memory only, gone with the record, and not
    // among the fields that the page gets.
    Object.defineProperty(item, 'seen', { value: data });
    if (mailKey) records = records.filter((r) => r.mailKey !== mailKey);
    records = [item, ...records].slice(0, 8);
    expire();
    if (mailKey) recentMail = item.id;
    if (!quiet && page) changed();
    if (!quiet && !manual) warn(item, data.windowId);
    return item;
  }

  const observer = {
    headers(mails) {
      if (!active()) return;
      prune();
      const found = mails.slice(0, 50).map((m) => ({ m, data: message(m) }))
        .filter(({ m }) => !records.some((r) => r.mailKey === m.n))
        .map((row) => ({ ...row, result: evaluate(row.data) })).filter((it) => it.result?.level)
        .sort((a, b) => b.result.level - a.result.level);
      // Show one notification, with the other findings in Recent checks.
      for (const row of found.slice(0, 8).reverse()) inspect(row.data, 'Mail headers', { mailKey: row.m.n, quiet: row !== found[0] });
    },
    cached(n) {
      prune();
      const seen = records.find((r) => r.mailKey === n && r.origin === 'Connected mail');
      if (!seen) return null;
      recentMail = seen.id;
      return { level: seen.level };
    },
    begin() {
      const began = epoch, links = [];
      return {
        html(text) {
          if (active() && began === epoch && links.length < 30) links.push(...destinations(text).slice(0, 30 - links.length));
        },
        opened(item) {
          if (!active() || began !== epoch) return null;
          const seen = inspect(message(item, links), 'Connected mail', { keep: true, mailKey: item.n });
          links.length = 0;
          return seen && { level: seen.level };
        },
      };
    },
  };
  function browser({ page: content, url, source, download }) {
    if (!active()) return null;
    if (download) {
      const direct = inspect({ url, download: true }, 'Download');
      const page = source && source !== url && inspect({ url: source, download: true }, 'Download page');
      return { level: Math.max(page?.level || 0, direct?.level || 0) };
    }
    const data = webPage({ page: content, url });
    const result = data && needed(data) ? inspect(data, 'Bob’s browser') : null;
    return result && { level: result.level };
  }
  function start() {
    if (mail) mail.guard = active() ? observer : null;
    if (!active() || !ctx.isWin || monitor) return;
    const began = epoch;
    const wanted = () => active() && began === epoch;
    let last = {};
    const later = (ms) => {
      if (!wanted()) return;
      monitor = setTimeout(tick, ms);
      monitor.unref?.();
    };
    const tick = async () => {
      if (!wanted()) return;
      try {
        const w = front(ctx);
        if (!ordinary(w)) { last = {}; return; }
        const same = last.id === w.id && last.title === w.title;
        const idle = ctx.input.userIdleFor?.() || 0;
        if (same && Date.now() - last.at < (idle > 7000 ? 18000 : 3500)) return;
        last = { id: w.id, title: w.title, at: Date.now() };
        const data = await scan(ctx, wanted);
        if (wanted() && data && needed(data)) inspect(data, 'Current browser');
      } catch { /* No accessible page. Do not mistake this for a completed check. */ }
      finally { later(1200); }
    };
    later(600);
  }
  function turn(on) {
    if (on === enabled) return;
    if (on) writeSync(file, '{"enabled":true}');
    clear();
    enabled = on;
    start();
    if (!on) writeSync(file, '{"enabled":false}');
    changed();
  }
  function current(session, focus = false) {
    if (!page || page.session !== session || page.win !== home.window?.() ||
      (focus && (locked || !(page.win?.isFocused?.() && page.win?.isVisible?.())))) throw new Error('Bring “Check a link” to the front and try again.');
    return page;
  }
  function leave(session) {
    if (!page || page.session !== session) return;
    const { win, release, closed } = page;
    page = null;
    cancel();
    release();
    win?.removeListener?.('closed', closed);
    if (!win?.isDestroyed?.()) win?.webContents?.removeListener?.('render-process-gone', closed);
  }
  function prepare({ session, id, kind }) {
    current(session, true);
    const item = find(id);
    if (running || !['model', 'registry'].includes(kind)) throw new Error('One moment, I’m still checking.');
    const target = kind === 'registry' && registry(item.domain);
    if (kind === 'registry' && !target) throw new Error('Nobody tells the age of addresses with this ending.');
    const payload = kind === 'model' ? item.payload : target.domain;
    ticket = { id, kind, payload, session, expires: Date.now() + TICKET, token: randomUUID() };
    return { token: ticket.token, kind, payload, recipient: target ? target.recipient : 'OpenAI' };
  }
  async function send({ session, token }) {
    current(session, true);
    const grant = ticket;
    if (running || !grant || grant.session !== session || token !== grant.token || grant.expires <= Date.now()) throw new Error('Look at what I would send once more, then send it.');
    ticket = null;
    const item = find(grant.id), controller = running = new AbortController();
    const timer = setTimeout(() => controller.abort(), grant.kind === 'model' ? 35000 : 12000);
    try {
      const result = grant.kind === 'model' ? await review(ctx, grant.payload, controller.signal) : await lookup(item.domain, controller.signal, more.fetch);
      controller.signal.throwIfAborted();
      current(session);
      if (find(grant.id) !== item) throw new Error('Check again.');
      if (grant.kind === 'model') {
        item.model = result;
        if (result.level > item.level) Object.assign(item, result);
      } else {
        dates.add(item.domain, result);
        for (const r of records.filter((r) => r.domain === item.domain)) {
          r.ageDays = dates.age(r.domain);
          r.payload = JSON.stringify({ ...JSON.parse(r.payload), domainAgeDays: r.ageDays }, null, 2);
          // The same page, mail or link again, with its path and its words: the bare name would lose the reason.
          const { links = [], ...seen } = r.seen, mine = !r.sender && r.kind !== 'message' || mailbox(r.sender)?.site === r.domain;
          const link = !mine && links.map((l) => l?.href || l).find((l) => parse(l)?.site === r.domain);
          const verdict = check({ ...(mine ? { ...seen, links } : { url: link || r.address, pasted: true, password: seen.password, card: seen.card }), ageDays: r.ageDays });
          if (verdict.level > r.level) Object.assign(r, { level: verdict.level, reason: verdict.reason });
        }
      }
      return view();
    } catch {
      if (controller.signal.aborted) throw new Error('I stopped. Nothing more is sent.');
      throw new Error(grant.kind === 'model' ? 'OpenAI gave no clear answer. Check your key, your limit or the connection.' : 'I could not find out how old this address is.');
    } finally {
      clearTimeout(timer);
      if (running === controller) running = null;
    }
  }
  home.page(GUARD, {
    enter() {
      if (page) leave(page.session);
      const session = randomUUID(), win = home.window?.(), closed = () => leave(session);
      page = { session, win, closed, release: protect(win) };
      win?.once?.('closed', closed);
      win?.webContents?.once?.('render-process-gone', closed);
      const select = requested;
      requested = null;
      return { session, ...view(), select };
    },
    leave, prepare, send,
    state({ session }) { current(session); return view(); },
    select({ session, id }) {
      const target = current(session);
      target.selected = find(id).id;
    },
    toggle({ session, on }) {
      current(session, true);
      if (typeof on !== 'boolean') throw new Error('Choose on or off.');
      turn(on);
      return view();
    },
    clear({ session }) { current(session, true); clear(); start(); return view(); },
    cancel({ session }) { current(session); cancel(); },
    /** The box: a link, an address or a whole message. Works with the switch off, and leaves the PC for nothing. */
    check({ session, text }) {
      current(session, true);
      const got = understand(value(text, 14000));
      if (!got) throw new Error('I can’t find a link, an address or a message in that.');
      if (got.kind === 'link' && parse(got.data.url)?.u.password) throw new Error('There is a password in this link. Take it out first.');
      const item = inspect({ ...got.data, kind: got.kind }, got.kind === 'message' ? 'Pasted message' : 'Pasted address', { manual: true });
      if (!item) throw new Error('I can’t find a link, an address or a message in that.');
      return { ...view(), select: { id: item.id } };
    },
  });

  async function closer(words) {
    prune();
    const seq = epoch, selected = records.find((r) => r.id === recentMail);
    const mailOnly = /\b(?:e-?mail|message)\b/i.test(words);
    // A full stop brings the panel itself to the front. "This" then refers
    // to the warning in view, even if Bob was reading another message earlier.
    const showing = page?.win?.isFocused?.() && !isBrowser(front(ctx) || {}) && records.find((r) => r.id === page.selected);
    let item = mailOnly ? (showing?.sender && showing || selected) : showing;
    if (!item && !mailOnly) {
      const data = await scan(ctx, () => awake() && seq === epoch).catch(() => null);
      if (seq !== epoch || !awake()) return true;
      if (data) {
        item = inspect(data, 'Current browser', { manual: true });
        if (item) haltIfWorking(item, data.windowId);
      }
      else if (!isBrowser(front(ctx) || {}) && !/\b(?:site|page|website|link)\b/i.test(words)) item = selected;
    }
    if (item) {
      reveal(item);
      return { answer: item.level ? `${badges[item.level]}. ${item.reason.replace(/: [\w.-]+\.$/, '.')}` : 'Nothing stands out here. That doesn’t mean it is safe.' };
    }
    reveal();
    return { answer: mailOnly ? 'I can’t see a message right now. Paste it here and I’ll look at it.' : 'I can’t read a page right now. Paste the link or the message here and I’ll look at it.' };
  }
  talk.use({
    order: 8.05,
    match(text, info = {}) {
      if (info.practice || info.wasAsked) return null;
      const words = tidy(text);
      if (OFF.test(words)) return { care: 'certain', run: async () => { turn(false); return { answer: 'I no longer check pages by myself. You can still paste something and ask me.' }; } };
      if (OPEN.test(words)) return { care: 'soon', run: async () => { reveal(); return { answer: 'Paste a link, an address or a message here.' }; } };
      return ASK.test(words) ? { care: 'certain', run: () => closer(words) } : null;
    },
  });
  talk.on('stopped', cancel);
  talk.on('state', ({ state }) => {
    if (state === 'off') { clear(); changed(); }
    else if (enabled && !monitor) start();
    if (page && state !== 'off' && lastAwake !== !!talk.active) changed();
    lastAwake = !!talk.active;
  });
  const power = ctx.electron?.powerMonitor;
  const lock = () => { locked = true; clear(); changed(); };
  const unlock = () => { locked = false; start(); if (page) changed(); };
  power?.on?.('lock-screen', lock);
  power?.on?.('unlock-screen', unlock);
  ctx.onQuit?.(() => {
    if (page) leave(page.session);
    clear();
    if (mail) mail.guard = null;
    power?.removeListener?.('lock-screen', lock);
    power?.removeListener?.('unlock-screen', unlock);
  });
  start();
  return { browser, enabled: () => enabled, turn, asks: (text) => ASK.test(tidy(text)) };
};
