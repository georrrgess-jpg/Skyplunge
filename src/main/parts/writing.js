'use strict';
// Suggesting words while they write. The switch is a setting like any other and stays on; what belongs to it (where,
// their phrases, their style) is kept locked away for each key. writing/controller.js does the work and stops by
// itself wherever a word could be a secret.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { page, voice, record } = require('../daily/common');
const { dayKey } = require('../tasks/when');
const { forget } = require('../safe-file');
const { controller } = require('../writing/controller');
const { holdKey } = require('../writing/hold');
const { PROGRAMS, USUAL } = require('../writing/places');
const { small } = require('../writing/suggest-cloud');
const { fresh, kept, perPage } = require('../writing/pages');
const mannerPage = require('../manner-page');

const lines = (list, limit) => Array.isArray(list) ? [...new Set(list.filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean))].slice(0,limit) : [];
function preferences(raw = {}) {
  const snippets = lines(raw.snippets, 100);
  const blocked = lines(raw.blocked, 80).map((s) => s.toLowerCase().replace(/\.exe$/i, ''));
  if (blocked.some((s) => !/^[\p{L}\p{N}_. +()-]{1,120}$/u.test(s)) || raw.blocked?.length > 80)
    throw Error('Program names, please, such as slack or chrome, with commas between them.');
  if (snippets.some((s) => /[\p{Cc}\p{Cf}]/u.test(s) || s.length > 600) || raw.snippets?.length > 100)
    throw Error('Up to 100 phrases, one on each line, and none longer than 600 letters.');
  return {
    allowed: PROGRAMS.filter((p) => Array.isArray(raw.allowed) && raw.allowed.includes(p)), blocked, snippets,
    style: typeof raw.style === 'string' ? raw.style.trim().slice(0,500) : '',
    cloud: raw.cloud === true, files: raw.cloud === true && raw.files === true,
    hold: raw.hold !== false, learn: raw.learn === true,
  };
}
const today = () => dayKey(new Date());
const totals = () => ({ day: today(), shown: 0, taken: 0, usd: 0, latency: [], local: 0 });
// For whoever turns it on without a look at the page: it works at once where people write, and says what goes to OpenAI.
const newState = () => ({ prefs: { ...preferences(), allowed: [...USUAL], cloud: true }, frequent: [], stats: totals(), pages: fresh() });
const SOON_MS = 5000; // after the start, when all else that is waited for is there
const TOLD = {
  cloud: 'On. When you pause, I send that paragraph to OpenAI and suggest a few words. Tab takes them.',
  here: 'On. I suggest from your own phrases and names, and nothing leaves this PC. Tab takes them.',
  off: 'I suggest nothing any more while you write.',
};

module.exports = (ctx) => {
  const { talk, home, settings } = ctx;
  const nameOf = (key) => createHash('sha256').update(key || '').digest('hex'), NOBODY = nameOf('');
  const account = () => nameOf(settings.key?.());
  const db = record({ ...ctx, electron: ctx.electron?.safeStorage ? ctx.electron : require('electron') }, 'writing');
  const file = path.join(ctx.app.getPath('userData'), 'writing-private.json');
  const shortcut = holdKey(ctx);
  let owner = account(), data, broken, session, revision = 0, saveTimer, closing = false;
  let refused = ''; // why it can't work although it is on: 'keys', 'window', 'store'
  const away = new Set(); // 'locked', 'asleep'
  const wanted = () => settings.get?.('suggest') === true;
  let heard = wanted();
  const stats = () => data.stats?.day === today() ? data.stats : (data.stats = totals());
  const tell = (text, kind = 'say') => talk.emit('local-caption', { kind, text });
  function load() {
    broken = false;
    try {
      const state = db.read()[owner];
      data = state?.prefs ? { ...state, prefs: preferences(state.prefs), frequent: lines(state.frequent,40), pages: kept(state.pages) } : newState();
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
    catch {} // numbers only; they are counted on in memory
  }
  const smallOne = () => small({ settings, thrift: ctx.agent?.thrift });
  function view() {
    const s = stats();
    return { on: wanted(), active: !!session, refused, broken, windows: !!ctx.isWin, key: !!settings.key?.(),
      cheap: !!(settings.sparing || settings.sessionSaver), prefs: data.prefs, frequent: data.frequent,
      stats: { shown: s.shown, taken: s.taken, usd: s.usd }, page: perPage(data.pages, smallOne()), revision, shortcut: shortcut.bound, manner: reads.view() };
  }
  const refresh = (expired = false) => {
    if (visit.active()) home.tell('writing', expired ? { expired } : { refresh: true });
  };
  function stop() {
    const old = session;
    session = null;
    old?.close();
    if (saveTimer || old) storeStats();
    if (old && !closing) refresh();
  }
  /** Goes by the switch: called after everything that could change whether it may work now. */
  function sync() {
    heard = wanted();
    if (!heard) refused = '';
    if (!heard || closing || away.size || refused || broken) return void stop();
    if (!session) begin();
  }
  function begin() {
    if (!ctx.isWin || !ctx.electron?.globalShortcut || !ctx.input.raw?.inputStamp) return;
    // A first time there is nothing to choose. The record says that this key has it on.
    try { if (!data.id) persist({ ...data, id: randomUUID(), at: Date.now() }); }
    catch { refused = 'store'; return; }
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
      const s = stats(), page = data.pages[smallOne() ? 'small' : 'large'];
      if (kind === 'typed') {
        if (data.prefs.cloud) page.letters += amount;
        return; // on the disk with the next thing that is worth it, not at every key
      }
      if (kind === 'charge') { s.usd += amount; page.usd += amount; }
      else if (kind === 'taken') s.taken++;
      else {
        s.shown++;
        if (source !== 'cloud') s.local++;
        s.latency = [...s.latency.slice(-99), Math.round(amount)];
      }
      saveTimer ||= setTimeout(() => { storeStats(); refresh(); }, 1600);
    };
    try {
      session = controller(ctx, options, {
        active: valid, count,
        remember(s) {
          if (!valid() || !data.prefs.learn) return false;
          data.frequent = [s, ...data.frequent].slice(0,40);
          saveTimer ||= setTimeout(() => { storeStats(); refresh(); }, 1600);
          return true;
        },
        refuse() {
          refused = 'keys';
          stop();
          tell('Another program holds Tab, Ctrl + Right or Esc, so I can’t offer you words now.', 'error');
        },
      });
      refresh();
    } catch {
      refused = 'window';
      stop();
    }
  }
  function turn(on) {
    refused = '';
    settings.set?.({ suggest: on });
    ctx.broadcast?.();
    sync();
    refresh();
  }
  function check(rev) {
    if (broken || owner !== account() || rev !== revision) throw Error('Reopen Writing to load the current settings.');
  }
  const reads = mannerPage(ctx); // level, dialect and tone are a setting, and not locked away with the phrases
  const visit = page(ctx, 'writing', {
    'manner-set': reads.set, 'manner-drop': reads.drop, 'manner-offer': reads.offer, 'manner-sample': reads.sample, 'manner-taste': reads.taste,
    view,
    turn({ on } = {}) { turn(on === true); return view(); },
    again() { refused = ''; sync(); return view(); },
    /** What was kept can't be opened any more, and they want to begin anew. */
    afresh() {
      if (!broken) return view();
      db.list().forEach((r) => db.drop(r.id));
      forget(file);
      load();
      revision++;
      sync();
      return view();
    },
    save({ prefs, revision: rev } = {}) {
      check(rev);
      const next = preferences(prefs);
      persist({ ...data, id: data.id || randomUUID(), at: Date.now(), prefs: next, frequent: next.learn ? data.frequent : [] }, true);
      revision++;
      shortcut.configure(next.hold);
      session?.change({ ...next, frequent: next.learn ? data.frequent : [] });
      sync();
      return view();
    },
    clear({ revision: rev } = {}) {
      check(rev);
      persist({ ...data, frequent: [] }, true);
      revision++;
      session?.change({ frequent: [] });
      return view();
    },
  });
  voice(talk, 'writing', { order: 7.121, match(text, info = {}) {
    const phrase = text.trim().toLowerCase().replace(/^(?:(?:hey )?bob[,! ]+)?(?:please )?/, '').replace(/(?:,? please)?[.?!]*$/, '');
    const start = phrase === 'help me while i write';
    // “Turn off writing suggestions” is a sentence about a setting, see self/words.js: there it can be taken back.
    const end = /^stop (?:helping me (?:while i )?write|writing (?:help|suggestions)|suggesting(?: while i write)?)$/.test(phrase);
    const show = /^(?:(?:bring up|open|show(?: me)?) (?:my |the |bob’s |bob's )?)?(?:writing settings|writing preferences|dictation settings|writing style)$/.test(phrase);
    if (info.practice || !(start || end || show)) return;
    const who = owner;
    return { care: 'certain', run() {
      if (!['typed','spoken'].includes(info.direct) || owner !== who || owner !== account() ||
          info.wasAsked || ctx.agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready for writing help.');
        return true;
      }
      try {
        if (end) { turn(false); tell(TOLD.off); }
        else if (show) home.open('writing');
        else if (broken || !data.prefs.allowed.length) {
          home.open('writing');
          tell(broken ? 'I can’t open what I kept for your writing on this PC.' : 'Every place is off. Turn on one of them here, then ask me again.');
        } else if (!ctx.isWin) tell('I can only do that on Windows.');
        else {
          turn(true);
          tell(session ? TOLD[data.prefs.cloud ? 'cloud' : 'here'] : 'It’s on, but I can’t offer you words just now. The Writing page says why.');
        }
      } catch (e) { tell(e.message, 'error'); }
      return true;
    } };
  } });
  function reset() {
    stop();
    refresh(true);
    visit.close();
    revision++;
    const other = owner !== NOBODY;
    owner = account();
    load();
    // Their phrases and choices belong to the key they were kept with. Another key begins with a no.
    if (other && wanted() && !data.id && !broken) {
      settings.set?.({ suggest: false });
      ctx.broadcast?.();
      tell('With the new key I suggest no words while you write. You can turn that on again on the Writing page.');
    }
    sync();
  }
  load();
  const first = setTimeout(sync, ctx.writing?.soon ?? SOON_MS);
  first.unref?.();
  // “Stop” is for what he is doing now: the words on the screen go. The switch is theirs.
  talk.on('stopped', () => session?.clear());
  talk.on('compose-start', () => session?.clear());
  talk.on('account-changed', reset);
  ctx.onSettings?.(() => {
    if (owner !== account()) return reset();
    if (heard === wanted()) return; // by voice, in Settings or on the page: it is the same switch
    sync();
    refresh();
  });
  const power = ctx.electron?.powerMonitor;
  const pause = (why) => () => { away.add(why); stop(); };
  const back = (why) => () => { away.delete(why); sync(); };
  const events = { 'lock-screen': pause('locked'), 'unlock-screen': back('locked'), suspend: pause('asleep'), resume: back('asleep') };
  for (const [name, fn] of Object.entries(events)) power?.on?.(name, fn);
  ctx.onQuit?.(() => {
    closing = true;
    clearTimeout(first);
    stop();
    for (const [name, fn] of Object.entries(events)) power?.removeListener?.(name, fn);
  });
  return {
    options: () => ({ style: owner === account() ? data.prefs.style : '', cloud: data.prefs.cloud }),
    list: () => data.id ? [{ id: data.id, at: data.at, name: 'Writing preferences' }] : [],
    drop(id) {
      if (!id || id !== data.id) return;
      stop();
      persist(null, true);
      if (wanted()) settings.set?.({ suggest: false }), ctx.broadcast?.();
      reset();
    },
  };
};
