'use strict';
// Google files are a separate, explicit destination. Neither local searches nor
// changes of account can start network work on the user's behalf.
const { randomUUID } = require('node:crypto');
const { page, voice, ask } = require('../daily/common');
const { sensitive } = require('../writing/suggest-local');
const { choose } = require('../connect/picker');
const drive = require('../library/drive');

module.exports = (ctx) => {
  const { parts, home, talk, agent, shell } = ctx;
  const accounts = () => parts.connections?.accounts?.('drive') || [];
  const account = (id) => {
    const a = accounts().find((it) => it.id === id);
    if (!a) throw Error('Choose a connected Google account.');
    return a;
  };
  let active, selection, queue, timer, busy = false;
  const files = new Map();
  const reset = () => {
    active?.abort();
    active = selection = null;
    files.clear();
  };
  const expose = (a, f) => {
    const key = randomUUID();
    files.set(key, { a, f });
    return { key, name: f.name, kind: f.kind, at: f.at, shared: f.shared, picked: f.picked };
  };
  const get = (key) => {
    const entry = files.get(key);
    if (!entry || account(entry.a.id).pass !== entry.a.pass) throw Error('Find the file again to continue.');
    return entry;
  };
  const view = () => {
    const pending = queue;
    queue = null;
    return { accounts: accounts().map(({ id, name, address }) => ({ id, label: address || name })),
      picker: !!parts.connections?.picker?.(), pending };
  };
  const exclusive = (fn) => async (data, check) => {
    if (busy) throw Error('Wait for the previous step to finish.');
    busy = true;
    const ctl = active = new AbortController();
    const guard = () => { check(); ctl.signal.throwIfAborted(); };
    try {
      const result = await fn(data, guard, ctl.signal);
      guard();
      return result;
    } finally {
      if (active === ctl) active = null;
      busy = false;
    }
  };
  const current = (key, version) => {
    const entry = get(key);
    if (selection?.key !== key || version !== selection.version) throw Error('Reopen the file before editing.');
    return { ...entry, doc: selection.doc };
  };
  const visit = page(ctx, 'drive', {
    view,
    clear() { reset(); },
    search: exclusive(async ({ id, text, all }, guard, signal) => {
      files.clear();
      selection = null;
      const a = account(id);
      const found = await drive.search(a.pass, text, all === true, signal);
      guard();
      return { files: found.files.map((f) => expose(a, f)), more: found.more };
    }),
    pick: exclusive(async ({ id }, guard, signal) => {
      const a = account(id);
      const file = await choose({ pass: a.pass, config: parts.connections.picker(), signal, open: (url) => shell.openExternal(url) });
      guard();
      if (!file) return null;
      const meta = await drive.metadata(a.pass, file, signal);
      guard();
      selection = null;
      files.clear();
      return expose(a, meta);
    }),
    async open({ key }) {
      const { f } = get(key);
      await shell.openExternal('https://drive.google.com/open?id=' + encodeURIComponent(f.id));
    },
    read: exclusive(async ({ key, tab, cell }, guard, signal) => {
      selection = null;
      const { a, f } = get(key);
      const doc = await drive.read(a.pass, f.id, { tab, cell, signal });
      guard();
      get(key);
      selection = { key, version: randomUUID(), doc };
      return { version: selection.version, name: doc.file.name, shared: doc.file.shared, tab: doc.tab, cell: doc.cell, names: doc.names,
        rows: doc.rows.map(({ text, title, range, number }) => ({ text, title, ...(number && { number }), writable: !!range && (doc.file.kind !== 'Doc' || !!doc.revision) && (doc.file.edit || (doc.file.shared && doc.file.comment)) })) };
    }),
    write: exclusive(async ({ key, version, index, draft }, guard, signal) => {
      const { a, doc } = current(key, version);
      const owner = a.address || a.name;
      const verify = () => { guard(); current(key, version); };
      const answer = await drive.write(a.pass, doc, index, draft, async (question) => {
        if (agent.approval || talk.jobs?.starting) throw Error('Finish the current question first.');
        const ok = await agent.consent(owner + ' · ' + question);
        verify();
        return ok?.yes === true;
      }, verify, signal);
      if (answer) selection = null;
      return answer;
    }),
    help: exclusive(async ({ key, version, index, draft }, guard, signal) => {
      const { doc } = current(key, version);
      const text = String(draft ?? '').trim();
      if (!Number.isInteger(index) || !doc.rows[index]?.range || !text || text.length > 4000 || sensitive(text) || text.startsWith('=')) {
        throw Error('Select a short paragraph without formulas or private details.');
      }
      const style = String(parts.writing?.options?.().style || '').slice(0, 250);
      if (agent.approval || !(await agent.consent('Send this paragraph' + (style ? ' and your writing style' : '') + ' to OpenAI once for writing help?'))?.yes) return null;
      guard();
      current(key, version);
      const result = await ask(ctx, 'Return {"text":"…"} with a clearer version in the original language. Keep all facts, names and numbers. No extra claims. Style is for tone only.', { text, style }, signal, 2200);
      if (typeof result?.text !== 'string' || !result.text.trim() || result.text.length > 8000) throw Error('I couldn’t produce a usable revision.');
      return result.text;
    }),
  }, reset);

  function show(text = '', action = '') {
    clearTimeout(timer);
    queue = { text: String(text).slice(0, 260), action };
    timer = setTimeout(() => { queue = null; }, 15000);
    timer.unref?.();
    home.open('drive');
    if (visit.active()) home.tell('drive', { refresh: true });
  }
  voice(talk, 'drive', { order: 7.07, brief: 'find or open a Google Drive file', match(text, info = {}) {
    if (info.wasAsked || info.practice || !['typed', 'spoken'].includes(info.direct)) return null;
    const said = text.trim().replace(/[?.!]$/, '');
    const m = /^(?:search|look in|find in) (?:my )?google drive(?: for)? (.+)$/i.exec(said)
      || /^(?:find|open|read|edit|show me) (.+?) (?:in|on|from) (?:my )?google drive$/i.exec(said);
    if (!m && !/^(?:(?:show me|search) (?:my )?|(?:open|show me) your )google drive(?: page)?$/i.test(said)) return null; // “open Google Drive” is the site
    return { care: 'certain', run() {
      const action = /^(?:open|read|edit) /i.test(said) ? said.split(' ')[0].toLowerCase() : 'search';
      show(m?.[1] || '', action);
      return { answer: m ? 'Here’s Google Drive. Check the account and the file.' : 'Here’s Google Drive.' };
    } };
  } });
  const close = () => { visit.close(); reset(); clearTimeout(timer); queue = null; home.tell('drive', { expired: true }); };
  talk.on('account-changed', close);
  talk.on('stopped', () => active?.abort());
  ctx.onQuit?.(() => { clearTimeout(timer); reset(); });
  return { show };
};
