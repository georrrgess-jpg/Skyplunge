'use strict';
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { page, voice, record } = require('../daily/common');
const { dayKey } = require('../tasks/when');
const { forget } = require('../safe-file');
const { controller } = require('../writing/controller');
const { holdKey } = require('../writing/hold');

const PROGRAMS = ['word', 'gmail', 'notepad'];
const lines = (list, limit) => Array.isArray(list) ? [...new Set(list.filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean))].slice(0,limit) : [];
function preferences(raw = {}) {
  const snippets = lines(raw.snippets, 100);
  const blocked = lines(raw.blocked, 80).map((s) => s.toLowerCase().replace(/\.exe$/i, ''));
  if (blocked.some((s) => !/^[\p{L}\p{N}_. +()-]{1,120}$/u.test(s)) || raw.blocked?.length > 80)
    throw Error('Use up to 80 program names, one per line, such as chrome.exe.');
  if (snippets.some((s) => /[\p{Cc}\p{Cf}]/u.test(s) || s.length > 600) || raw.snippets?.length > 100)
    throw Error('Use up to 100 single-line phrases, each 600 characters or fewer.');
  return {
    allowed: PROGRAMS.filter((p) => Array.isArray(raw.allowed) && raw.allowed.includes(p)), blocked, snippets,
    style: typeof raw.style === 'string' ? raw.style.trim().slice(0,500) : '',
    cloud: raw.cloud === true, files: raw.cloud === true && raw.files === true,
    hold: raw.hold !== false, learn: raw.learn === true,
  };
}
const today = () => dayKey(new Date());
const totals = () => ({ day: today(), shown: 0, taken: 0, usd: 0, latency: [], local: 0 });
const newState = () => ({ prefs: preferences(), frequent: [], stats: totals() });

module.exports = (ctx) => {
  const { talk, home, settings } = ctx;
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  const db = record({ ...ctx, electron: ctx.electron?.safeStorage ? ctx.electron : require('electron') }, 'writing');
  const file = path.join(ctx.app.getPath('userData'), 'writing-private.json');
  const shortcut = holdKey(ctx);
  let owner = account(), data, broken, session, pending = 0, revision = 0, saveTimer, closing = false;
  const stats = () => data.stats?.day === today() ? data.stats : (data.stats = totals());
  const tell = (text, kind = 'say') => talk.emit('local-caption', { kind, text });
  function load() {
    broken = false;
    try {
      const state = db.read()[owner];
      data = state?.prefs ? { ...state, prefs: preferences(state.prefs), frequent: lines(state.frequent,40) } : newState();
    } catch { broken = true; data = newState(); }
    shortcut.configure(!closing && !broken && data.prefs.hold);
  }
  function persist(value, clear = false) {
    const records = db.read();
    if (value) records[owner] = value;
    else delete records[owner];
    if (Object.keys(records).length) db.put(records);
    else db.list().forEach((r) => db.drop(r.id));
    data = value || newState();
    if (clear) forget(file);
  }
  function storeStats() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!data.id || broken) return;
    try { persist(data); }
    catch { tell('Writing activity could not be saved on this PC.', 'error'); }
  }
  function view() {
    const s = stats();
    return { prefs: data.prefs, frequent: data.frequent, stats: s, active: !!session, revision,
      pending: pending > Date.now(), shortcut: shortcut.bound, broken, windows: !!ctx.isWin };
  }
  const refresh = (expired = false) => {
    if (visit.active()) home.tell('writing', expired ? { expired } : { refresh: true });
  };
  function stop() {
    const old = session;
    session = null;
    pending = 0;
    old?.close();
    if (saveTimer) storeStats();
    if (!closing) refresh();
  }
  function begin() {
    if (!ctx.isWin || broken || !ctx.electron?.globalShortcut || !ctx.input.raw?.inputStamp) {
      tell('Writing suggestions need Windows and readable local settings.', 'error');
      return false;
    }
    if (session) return true;
    pending = 0;
    const { prefs, id } = data, who = owner;
    const options = { ...prefs, frequent: prefs.learn ? data.frequent : [] };
    // The controller checks on every input poll. A successful key save or
    // removal invalidates the session without decrypting a key 18 times/sec.
    const generation = settings.keyGeneration;
    const valid = () => !closing && owner === who && id === data.id &&
      (generation == null ? owner === account() : generation === settings.keyGeneration);
    const count = (kind, amount, source) => {
      // A stale answer may still be billed. Never assign another account's cost.
      if (!valid() || !Number.isFinite(amount) || amount < 0) return;
      const s = stats();
      if (kind === 'charge') s.usd += amount;
      else if (kind === 'taken') s.taken++;
      else {
        s.shown++;
        if (source !== 'cloud') s.local++;
        s.latency = [...s.latency.slice(-99), Math.round(amount)];
      }
      saveTimer ||= setTimeout(storeStats, 1600);
      refresh();
    };
    try {
      const writer = controller(ctx, options, {
        active: valid, count,
        remember(s) {
          if (!valid() || !data.prefs.learn) return false;
          data.frequent = [s, ...data.frequent].slice(0,40);
          saveTimer ||= setTimeout(storeStats, 1600);
          return true;
        },
        refuse() {
          stop();
          tell('Writing suggestions stopped. Another shortcut needs Tab, Ctrl+Right or Escape.', 'error');
        },
      });
      session = writer;
      refresh();
      tell(prefs.cloud ? 'Writing help is on. If local matches miss, your paragraph is sent to OpenAI.' : 'Writing help is on for your allowed apps. Suggestions stay on this PC.');
      return true;
    } catch {
      stop();
      tell('I couldn’t open the suggestion window. Writing help is off.', 'error');
      return false;
    }
  }
  function check(rev) {
    if (broken || owner !== account() || rev !== revision) throw Error('Reopen Writing to load the current settings.');
  }
  const visit = page(ctx, 'writing', {
    view,
    stop() { stop(); return view(); },
    save({ prefs, revision: rev, start } = {}) {
      check(rev);
      const next = preferences(prefs);
      const requested = start === true && pending > Date.now() && !ctx.agent.approval && !talk.asked;
      if (requested && !next.allowed.length) throw Error('Choose an app for this session first.');
      stop();
      const state = { ...data, id: data.id || randomUUID(), at: Date.now(), prefs: next, frequent: next.learn ? data.frequent : [] };
      persist(state, true);
      revision++;
      shortcut.configure(next.hold);
      if (requested) begin();
      return view();
    },
    clear({ revision: rev } = {}) {
      check(rev);
      stop();
      persist({ ...data, frequent: [] }, true);
      revision++;
      return view();
    },
  });
  voice(talk, 'writing', { order: 7.12, match(text, info = {}) {
    const phrase = text.trim().toLowerCase().replace(/^(?:(?:hey )?bob[,! ]+)?(?:please )?/, '').replace(/(?:,? please)?[.?!]*$/, '');
    const start = phrase === 'help me while i write';
    const end = /^(?:stop (?:helping me (?:while i )?write|writing (?:help|suggestions)|suggesting(?: while i write)?)|(?:turn|switch) off writing (?:help|suggestions))$/.test(phrase);
    const show = /^(?:(?:bring up|open|show(?: me)?) (?:my |the |bob’s |bob's )?)?(?:writing settings|writing preferences|dictation settings|writing style)$/.test(phrase);
    if (info.practice || !(start || end || show)) return;
    const who = owner;
    return { care: 'certain', run() {
      if (!['typed','spoken'].includes(info.direct) || owner !== who || owner !== account() ||
          info.wasAsked || ctx.agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready for writing help.');
        return true;
      }
      if (end) { stop(); tell('Writing suggestions are off.'); }
      else if (show || !data.prefs.allowed.length || broken) {
        pending = start ? Date.now() + 90000 : 0;
        home.open('writing');
        refresh();
        if (start) tell('Choose where I can suggest words, then save and start.');
      } else begin();
      return true;
    } };
  } });
  function reset() {
    stop();
    refresh(true);
    visit.close();
    revision++;
    owner = account();
    load();
  }
  load();
  talk.on('stopped', stop);
  talk.on('state', ({ state }) => { if (state === 'off') stop(); });
  talk.on('compose-start', () => session?.clear());
  talk.on('account-changed', reset);
  ctx.onSettings?.(() => { if (owner !== account()) reset(); });
  const power = ctx.electron?.powerMonitor;
  power?.on?.('lock-screen', stop);
  power?.on?.('suspend', stop);
  ctx.onQuit?.(() => {
    closing = true;
    stop();
    power?.removeListener?.('lock-screen', stop);
    power?.removeListener?.('suspend', stop);
  });
  return {
    options: () => ({ style: owner === account() ? data.prefs.style : '' }),
    list: () => data.id ? [{ id: data.id, at: data.at, name: 'Writing preferences' }] : [],
    drop(id) {
      if (!id || id !== data.id) return;
      stop();
      persist(null, true);
      reset();
    },
  };
};
