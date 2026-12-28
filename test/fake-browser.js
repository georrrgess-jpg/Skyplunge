// A pretend browser for the real session.js of the extension: tabs, grants that can come, go and take others
// with them, storage that can fail, and a panel. Used by the tests of the extension and of Bob's end of the link.
'use strict';
const { browserSession } = require('../browser-extension/session');

const A = 'https://work.example.org', B = 'https://other.example.org', EVERY = 'https://*/*';
const BASE = 'chrome-extension://fixture/access.html';
const report = () => ({ title: 'Work', text: 'Words', tables: [], elements: [{ ref: 1, role: 'button', name: 'Show more' }, { ref: 2, role: 'link', name: 'Other', to: B }, { ref: 3, role: 'link', name: 'Bank', to: 'https://bank.example.org' }] });

function browser(t, { stored = {}, granted = [], chromium = true } = {}) {
  const w = { store: { ...stored }, granted: new Set(granted), tabs: [], events: [], runs: [], sent: [], panels: [], closing: () => true, page: report };
  const tab = (id, url, extra) => ({ id, windowId: 1, active: id === 1, title: 'Work', incognito: false, url, ...extra });
  w.tabs.push(tab(1, A + '/list'), tab(2, B + '/mail', { title: 'Letters to the editor' }));
  w.tab = (id, url, extra) => w.tabs.push(tab(id, url, extra));
  w.get = (id) => w.tabs.find((v) => v.id === id);
  const covers = (pattern) => w.granted.has(pattern) || (w.granted.has(EVERY) && pattern.startsWith('https://'));
  const api = {
    runtime: { id: 'fixture', getURL: () => BASE },
    windows: { getLastFocused: async () => ({ id: 1 }), get: async (id) => ({ id, state: 'normal' }), update: async (id, how) => w.sent.push(['window', id, how.focused]) },
    tabs: {
      get: async (id) => { const found = w.get(id); if (!found) throw Error('gone'); return { ...found }; },
      query: async () => w.tabs.map((v) => ({ ...v })),
      create: async ({ url }) => { const made = tab(50 + w.panels.length, url, { title: '' }); w.panels.push(made); if (!url.startsWith(BASE)) { w.tabs.push(made); await api.tabs.update(made.id, { active: true }); } return made; },
      update: async (id, { active }) => { for (const v of w.tabs) if (v.windowId === w.get(id).windowId) v.active = v.id === id && active; w.sent.push(['front', id]); },
      remove: async (id) => { if (w.closing(id)) { w.tabs.splice(w.tabs.indexOf(w.get(id)), 1); s.removed(id); } },
      sendMessage: async (id, m) => w.sent.push([m.type, id]),
    },
    permissions: {
      contains: async ({ origins }) => origins.every(covers),
      getAll: async () => ({ origins: [...w.granted] }),
      // Chromium takes the single sites back together with all of them.
      remove: async ({ origins: [pattern] }) => { if (w.sticky) throw Error('kept'); if (pattern === EVERY && chromium) w.granted.clear(); else w.granted.delete(pattern); },
    },
    storage: { local: {
      get: async () => ({ ...w.store }),
      set: async (data) => { if (w.full) throw Error('full'); Object.assign(w.store, data); },
      remove: async (key) => { delete w.store[key]; },
    } },
    scripting: { executeScript: async ({ args: [input], target }) => { w.runs.push({ ...input, target }); return [{ frameId: 0, documentId: 'document-1', result: input.op === 'read' ? w.page(input) : { ok: true, name: 'Show more' } }]; } },
  };
  const s = browserSession(api, () => {}, (event) => w.events.push(event));
  t.after(() => s.close());
  const panel = { id: 'fixture', url: BASE };
  Object.assign(w, { s, api, ask: s.request, ui: (type, extra) => s.ui({ type, ...extra }, panel), state: async (id = 1) => (await s.ui({ type: 'state', tabId: id }, panel)).result,
    read: (tabId = 1, origin = A) => s.request({ op: 'read', tabId, origin }),
    allow: async (what, choice) => {
      await w.ui('intend', what === EVERY ? { what: 'all' } : { what: 'site', origins: [].concat(what), choice });
      for (const origin of [].concat(what)) w.granted.add(origin === EVERY ? EVERY : origin + '/*');
      return w.ui('settle');
    } });
  return w;
}

module.exports = { browser, A, B, EVERY, BASE };
