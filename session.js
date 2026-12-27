// Only the native port may request work. The extension's own approval page may
// decide a pending request, but it cannot create a request or operate a tab.
'use strict';

const blockedHosts = [
  // Keep the exclusions in Bob's spaces/safe.js even in a standalone build.
  /(?:^|[.-])(?:sparkasse|raiffeisen|bnp|banque|passbolt|authy|myaccount|account\.(?:live|microsoft))/i,
  /(?:^|\.)(?:discover|etrade|truist|ally|sofi|cash|monzo|n26|barclaycard|nationwide|halifax|tsb|bunq|ing|abnamro|ubs|td|rbc|bmo|cibc|desjardins|tangerine|wealthsimple|questrade|anz|westpac|nab|kraken|plaid|interactivebrokers)\./i,
  /bank|banc|creditunion|chase\.|wellsfargo|capitalone|citigroup|citi\.|barclays|hsbc|santander|lloyds|natwest|td\.com|usaa|schwab|fidelity|vanguard|robinhood|coinbase|binance|crypto/i,
  /wallet|payment|checkout|billing|paypal|venmo|cash\.app|stripe|klarna|squareup|adyen|braintree|wise\.|revolut|zelle|affirm\.|afterpay|mastercard|visa\.|amex|americanexpress|discover\.com/i,
  /health|hospital|clinic|patient|mychart|medical|medicare|medicaid|pharma|doctor|therapy|mycare|teladoc|kaiserpermanente|epic\.com|nhs\.|cvs\.|walgreens|aetna|cigna|bluecross|anthem\.|uhc\./i,
  /password|bitwarden|lastpass|dashlane|nordpass|keepersecurity|keepass|roboform|enpass|protonpass|pass\.proton|vault|authenticator/i,
  /(?:^|[.-])(?:pay|payments?|secure|sso|login|auth|accounts|signin|identity|idp|auth0|okta|stripe|pnc|hsa|boa|bofa|credit|financial|finance|pharmacy|care|insurance)[.-]/i,
];
const blockedPage = /(?:^|[^a-z])(?:bank(?:ing)?|credit[-_ ]?card|payments?|checkout|billing|pay|wallet|health(?:care)?|hospital|clinic|patient|mychart|medical|medications?|prescriptions?|lab[-_ ]?results|pharmacy|passwords?|passkeys?|password[-_ ]?manager|credentials?|secret|vault|otp|totp|2fa|mfa|sign[-_ ]?in|log[-_ ]?in|oauth\d*|authentication|authorize|auth|token|api[-_ ]?key)(?:[^a-z]|$)/i;
const localized = /(?:^|[^\p{L}])(?:gesundheit|krankenakte|salud|paciente|sant[eé]|sa[uú]de|zahlung|kreditkarte|pago|pagar|paiement|pagamento|betaling|passwort|contrase[nñ]a|mot.de.passe|senha|wachtwoord)(?!\p{L})|病历|健康|支付|密码|密碼|パスワード/iu;

function safeOrigin(tab) {
  if (!tab || tab.incognito !== false || tab.discarded || tab.pendingUrl || !Number.isInteger(tab.id) || tab.id < 0) return '';
  try {
    const u = new URL(tab.url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(u.hostname) || u.hostname.length > 253 ||
        /(^|\.)xn--|\.(local|internal|home|lan|localhost)$/.test(u.hostname) || blockedHosts.some((pattern) => pattern.test(u.hostname))) return '';
    const path = decodeURIComponent(u.pathname + u.search + u.hash).normalize('NFKC');
    if (blockedPage.test(path) || blockedPage.test(tab.title || '') ||
        localized.test(u.hostname + ' ' + path + ' ' + (tab.title || ''))) return '';
    return u.origin;
  } catch { return ''; }
}

function browserSession(api, page, post) {
  const jobs = new Map(), prompts = new Map(), choices = new Map(), busy = new Map();
  const unresolved = new Set();
  let connection = 0;
  const permission = (origin) => ({ origins: [origin + '/*'] });
  const pageURL = api.runtime.getURL('access.html');
  const failed = (code, error) => ({ ok: false, code, error });
  const stale = failed('STALE', 'That tab or page changed. Ask Bob to read it again.');
  const denied = failed('BLOCKED', 'Bob cannot work on that page.');
  const waiting = failed('PERMISSION', 'Choose access in the browser, then ask Bob again.');
  const retry = failed('STORAGE', 'Bob blocked access. Retry removal from the extension icon.');
  const ok = (result = {}) => ({ ok: true, result });
  const allowed = (origin) => api.permissions.contains(permission(origin));
  const current = async (tabId, origin) => {
    const tab = await api.tabs.get(tabId).catch(() => null);
    return safeOrigin(tab) === origin ? tab : null;
  };

  // Browser optional host grants can survive a crash. Restore only the exact
  // sites the person remembered here and that the browser still permits.
  const ready = (async () => {
    const records = await api.storage.local.get(null);
    const granted = (await api.permissions.getAll()).origins || [];
    for (const [origin, choice] of Object.entries(records)) {
      if (safeOrigin({ id: 0, url: origin, incognito: false }) !== origin) continue;
      if (choice === 'never' || (choice === 'always' && granted.includes(origin + '/*'))) choices.set(origin, choice);
      else await forget(origin);
    }
    for (const pattern of granted) {
      if (/^https:\/\/[a-z0-9.-]+\/\*$/.test(pattern)) await release(pattern.slice(0, -2));
      else await api.permissions.remove({ origins: [pattern] });
    }
  })();

  function access(tab, origin = safeOrigin(tab)) {
    if (unresolved.has(origin)) return 'never';
    const job = jobs.get(tab.id);
    return choices.get(origin) || (job?.origin === origin && Date.now() < job.until ? 'once' : 'ask');
  }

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

  async function release(origin) {
    if (choices.get(origin) === 'always' || [...jobs.values(), ...prompts.values()].some((job) => job.origin === origin)) return true;
    await api.permissions.remove(permission(origin)).catch(() => {});
    const clear = !await allowed(origin).catch(() => true);
    if (!clear) unresolved.add(origin);
    return clear;
  }

  async function reconcile() {
    await ready;
    for (const pattern of (await api.permissions.getAll()).origins || []) {
      if (/^https:\/\/[a-z0-9.-]+\/\*$/.test(pattern)) await release(pattern.slice(0, -2));
    }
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
    if (!job) return;
    jobs.delete(tabId);
    clearTimeout(job.timer);
    if (notify) post({ event: 'stop', tabId });
    await Promise.all([job.doc, job.nextDoc].filter(Boolean).map((doc) =>
      api.tabs.sendMessage(tabId, { type: 'end', doc }, { frameId: 0 }).catch(() => {})));
    await release(job.origin);
  }

  function begin(tabId, origin) {
    const job = jobs.get(tabId) || { origin };
    clearTimeout(job.timer);
    job.until = Date.now() + 300000;
    job.timer = setTimeout(() => end(tabId, true), 300000);
    jobs.set(tabId, job);
    return job;
  }

  async function revoke(origin) {
    for (const [id, token] of busy) if (token.origin === origin) busy.delete(id);
    for (const ticket of prompts.values()) if (ticket.origin === origin) cancelPrompt(ticket);
    choices.delete(origin);
    unresolved.add(origin);
    const closing = [...jobs.entries()].filter(([, job]) => job.origin === origin).map(([id]) => end(id, true));
    const removed = await forget(origin);
    await Promise.all(closing);
    const released = await release(origin);
    if (!removed || !released) return retry;
    unresolved.delete(origin);
    return ok();
  }

  function grants() {
    const all = new Map(choices);
    for (const job of jobs.values()) if (!all.has(job.origin)) all.set(job.origin, 'once');
    for (const origin of unresolved) all.set(origin, 'never');
    return [...all].map(([origin, permission]) => ({ origin, permission }));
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
    }, 120000);
    try {
      const panel = await api.tabs.create({ url: pageURL + '#' + id, active: true });
      ticket.panelId = panel.id;
      return waiting;
    } catch {
      cancelPrompt(ticket);
      return denied;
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
    if (sender.url === pageURL) {
      if (message.type === 'list') return ok(grants().map((g) => ({ ...g, retry: unresolved.has(g.origin) })));
      if (message.type === 'revoke' && grants().some((g) => g.origin === message.origin)) return revoke(message.origin);
      return denied;
    }
    const ticket = prompts.get(message.ticket);
    if (!ticket && sender.url === pageURL + '#' + message.ticket && message.type === 'choose') {
      await reconcile();
      return stale;
    }
    if (!ticket || sender.url !== pageURL + '#' + ticket.id || !sender.tab ||
        (ticket.panelId !== undefined && ticket.panelId !== sender.tab.id)) return stale;
    const { origin, tabId } = ticket;
    if (message.type === 'inspect') return ok({ origin });
    if (ticket.deciding || message.type !== 'choose' || !['once', 'always', 'never', 'cancel'].includes(message.choice)) return denied;
    ticket.deciding = true;
    const choice = message.choice;
    if (choice === 'cancel') {
      cancelPrompt(ticket);
      await release(origin);
      return ok();
    }
    const tab = await current(tabId, origin);
    const permitted = choice === 'never' || await allowed(origin);
    if (!tab || !permitted || !prompts.has(ticket.id)) {
      cancelPrompt(ticket);
      await release(origin);
      return stale;
    }
    if (choice === 'once') {
      cancelPrompt(ticket);
      begin(tabId, origin);
    } else {
      for (const other of prompts.values()) if (other !== ticket && other.origin === origin) cancelPrompt(other);
      // Keep the ticket live until persistence succeeds. End or disconnect
      // during the write must never publish an Always grant after cancellation.
      let saved = false;
      try {
        await api.storage.local.set({ [origin]: choice });
        saved = !!await current(tabId, origin) && (choice === 'never' || await allowed(origin));
      } catch { /* roll back both layers below */ }
      const valid = saved && prompts.has(ticket.id) && !unresolved.has(origin);
      cancelPrompt(ticket);
      if (!valid) {
        await forget(origin);
        await release(origin);
        return failed('STORAGE', 'Could not save access. Check site choices and ask Bob again.');
      }
      choices.set(origin, choice);
      if (choice === 'never') {
        for (const [id, job] of jobs) if (job.origin === origin) await end(id, true);
        await release(origin);
      }
    }
    return ok();
  }

  async function work(req, live) {
    const { op, tabId, origin, doc, ref, value, direction, approved } = req;
    const tab = await api.tabs.get(tabId).catch(() => null);
    if (!live()) return stale;
    if (!tab) return denied;
    const existing = jobs.get(tabId);
    if (existing?.origin === origin && op === 'read' && (tab.pendingUrl || tab.status === 'loading')) {
      const arriving = { ...tab, url: tab.pendingUrl || tab.url, pendingUrl: undefined };
      return safeOrigin(arriving) === origin ? stale : denied;
    }
    if (safeOrigin(tab) !== origin) return denied;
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
      await revoke(origin);
      return denied;
    }
    if (jobs.get(tabId) !== existing || access(tab) !== choice) return stale;
    if (op !== 'read') {
      if (!existing?.usable || doc !== existing.doc || tab.url !== existing.url) return stale;
      if (op === 'scroll') {
        if (!['up', 'down'].includes(direction)) return denied;
      } else if (approved !== true || !Number.isInteger(ref) || ref < 1 || ref > 250 ||
                 (op === 'fill' && (typeof value !== 'string' || !value || value.length > 4000))) return denied;
    }
    const job = begin(tabId, origin);
    const navigation = job.navigation;
    job.usable = false;
    // Both frames can send Stop until the replacement read has returned.
    if (op === 'read') job.nextDoc = crypto.randomUUID();
    const input = { op, origin, url: tab.url, doc: job.nextDoc || job.doc };
    if (op === 'scroll') input.direction = direction;
    if (op === 'click' || op === 'fill') Object.assign(input, { ref, approved });
    if (op === 'fill') input.value = value;
    const frames = await api.scripting.executeScript({
      target: { tabId, frameIds: [0] }, func: page, args: [input],
    }).catch(() => null);
    const data = frames?.[0]?.frameId === 0 && frames[0].result;
    if (!live() || jobs.get(tabId) !== job) {
      await api.tabs.sendMessage(tabId, { type: 'end', doc: input.doc }, { frameId: 0 }).catch(() => {});
      return stale;
    }
    if (!data || data.error) {
      await end(tabId);
      return data?.code === 'STALE' ? stale : denied;
    }
    if (op !== 'read') return ok(data);
    const latest = await api.tabs.get(tabId).catch(() => null);
    const destination = latest?.pendingUrl ? { ...latest, url: latest.pendingUrl, pendingUrl: undefined } : latest;
    const valid = safeOrigin(destination) === origin && await allowed(origin);
    if (!live() || jobs.get(tabId) !== job) return stale;
    if (!valid) {
      await end(tabId);
      return stale;
    }
    job.previous = job.doc;
    job.doc = job.nextDoc;
    job.nextDoc = null;
    job.url = tab.url;
    // A same-site redirect can finish while the page reader is running.
    // Keep this tab's grant for another read, never for another click.
    if (navigation !== job.navigation || latest.pendingUrl || latest.url !== tab.url) return stale;
    job.usable = true;
    return ok({ origin, tabId, doc: job.doc, ...data });
  }

  async function request(req) {
    const { op, tabId, origin } = req;
    const generation = connection;
    // End and disconnect must interrupt even a first read waiting on tabs.get.
    if (['read', 'fill', 'click', 'scroll', 'end'].includes(op)) {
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
        const site = safeOrigin(tab);
        if (!site) continue;
        const permission = access(tab, site);
        if (permission === 'never') continue;
        list.push({ tabId: tab.id, origin: site, active: !!tab.active && tab.windowId === front.id, permission });
      }
      return ok(list);
    }
    if (op === 'grants') return ok(grants());
    if (op === 'revoke') return grants().some((g) => g.origin === origin) ? revoke(origin) : denied;
    return denied;
  }

  function removed(tabId) {
    for (const ticket of prompts.values()) if (ticket.panelId === tabId) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    return end(tabId, true);
  }
  function changed(tabId, change, tab) {
    const moving = change.url || change.status === 'loading';
    if (!moving && !change.title) return;
    if (moving) for (const ticket of prompts.values()) if (ticket.tabId === tabId) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    const job = jobs.get(tabId);
    if (!job) return;
    const destination = tab.pendingUrl ? { ...tab, url: tab.pendingUrl, pendingUrl: undefined } : tab;
    if (safeOrigin(destination) !== job.origin) return end(tabId, true);
    if (moving) {
      job.usable = false;
      job.navigation = (job.navigation || 0) + 1;
    }
  }
  async function permissionsRemoved() {
    await ready;
    for (const { origin, permission } of grants()) {
      if (permission !== 'never' && !await allowed(origin)) await revoke(origin);
    }
  }
  async function close() {
    connection++;
    busy.clear();
    for (const ticket of prompts.values()) {
      cancelPrompt(ticket);
      release(ticket.origin);
    }
    await Promise.all([...jobs.keys()].map((id) => end(id)));
  }
  return { request, ui, removed, changed, permissionsRemoved, reconcile, close };
}

if (typeof module !== 'undefined') module.exports = { browserSession, safeOrigin };
