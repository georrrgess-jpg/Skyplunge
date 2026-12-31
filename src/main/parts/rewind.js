'use strict';
// Rewind: remembers in words which pages, documents and programs were in front, so that they can be found again.
// Off until they switch it on. Everything stays on this PC, encrypted; the pieces are in ../rewind.
const path = require('path');
const { Store, dayOf, startOf, nextDay, lasted, hostOf } = require('../rewind/store');
const { Watcher } = require('../rewind/watcher');
const { rewindSkill } = require('../rewind/skill');
const { seek, asking } = require('../rewind/find');
const { past } = require('../rewind/times');
const { lookUp, filesOf } = require('../spaces/history');
const { DOCUMENT } = require('../files');
const { NAMES } = require('../spaces/look');
const pack = require('../packs/rewind');

const KEEP = [7, 30, 90];

module.exports = (ctx) => {
  const { app, agent, talk, settings, home, files, input, uia, shell, openLink, onSettings, onQuit } = ctx;
  const { powerMonitor, safeStorage } = require('electron');
  const on = () => settings.get('rewind') === true;
  const store = new Store({ dir: path.join(app.getPath('userData'), 'rewind'), safe: ctx.rewind?.safe || safeStorage, days: () => (KEEP.includes(settings.get('rewindDays')) ? settings.get('rewindDays') : 30) });
  let locked = false;
  const watcher = new Watcher({
    store, input, uia, lookUp, filesOf,
    fileOf: async (w) => ctx.parts.spaces?.look.shown(w) || '',
    skip: () => settings.get('rewindSkip'),
    may: () => !locked && !agent.running, // what Bob opens for a job is not what they were looking at
    idle: () => powerMonitor?.getSystemIdleTime?.() || 0,
    ...ctx.rewind?.watcher,
  });
  const open = async (e) => {
    if (e.url) return openLink(e.url);
    if (DOCUMENT.test(e.file)) return files.open(e.file);
    shell.showItemInFolder(e.file); // it may be something that runs
  };
  const page = () => home.open('rewind');
  const prefer = (patch) => talk.emit('prefer', patch);
  const skill = rewindSkill({ store, watcher, on, able: () => store.able, prefer, page, open, own: () => !talk.jobs?.starting || talk.jobs.starting.said, files: async (w) => ctx.parts.library?.past?.(w) || null });
  talk.use(skill);
  pack.rewind = { store, on, open, prove: () => watcher.prove({ now: true }).catch(() => {}) };

  // --- on and off -----------------------------------------------------------------------------------
  const run = () => (on() && store.able ? watcher.start() : watcher.stop());
  let was = '';
  const heard = () => {
    const now = JSON.stringify([on(), settings.get('rewindDays'), settings.get('rewindSkip')]);
    if (now === was) return;
    was = now;
    run();
    store.prune();
    home.tell('rewind', state());
  };
  onSettings?.(heard);
  const first = setTimeout(heard, ctx.rewind?.soon ?? 8000);
  first.unref?.();
  const daily = setInterval(() => store.prune(), 6 * 3600e3);
  daily.unref?.();
  powerMonitor?.on?.('lock-screen', () => ((locked = true), (watcher.current = null)));
  powerMonitor?.on?.('unlock-screen', () => (locked = false));
  powerMonitor?.on?.('suspend', () => store.save());
  onQuit?.(() => {
    clearTimeout(first);
    clearInterval(daily);
    watcher.stop();
    store.close();
  });

  // --- the page -----------------------------------------------------------------------------------------
  const state = () => ({ on: on(), able: store.able, days: store.list(), keep: settings.get('rewindDays'), skip: settings.get('rewindSkip'), paused: watcher.paused ? watcher.pausedUntil : 0, unproven: [...watcher.unproven], waiting: watcher.pending.length, trouble: store.trouble || '' });
  const shown = (e, from = 0, to = Infinity) => {
    const spans = e.spans.filter(([a, b]) => a <= to && b >= from);
    return { id: e.id, kind: e.kind, app: e.app, title: e.title, host: hostOf(e.url), url: e.url || '', file: e.file ? path.basename(e.file) : '', text: (e.text || '').slice(0, 180), at: spans.at(-1)?.[0] || 0, times: spans.length, ms: lasted({ spans }) };
  };
  // Where a program is can only be asked while it runs, so it is noted whenever one is seen, and never written down.
  const places = new Map(), signs = new Map(); // by the name of the program: its file, and its sign as a picture
  const lookRound = () => {
    for (const w of input?.listWindows?.() || []) {
      const name = NAMES[w.exe] || w.exe || '';
      if (!name || places.has(name)) continue;
      const file = input.programOf?.(w.id)?.path || '';
      if (path.win32.basename(file).toLowerCase() === `${w.exe}.exe`.toLowerCase()) places.set(name, file); // not that of the frame round an app from the Store
    }
  };
  async function signOf(name) {
    if (!places.has(name)) lookRound();
    const file = places.get(name);
    if (!file || !app.getFileIcon) return '';
    if (!signs.has(name)) signs.set(name, app.getFileIcon(file, { size: 'normal' }).then((i) => (i.isEmpty() ? '' : i.toDataURL()), () => ''));
    return signs.get(name);
  }
  let telling = null;
  watcher.on('kept', () => {
    lookRound();
    telling ||= setTimeout(() => ((telling = null), home.window?.() && home.tell('rewind', { fresh: true })), 4000);
    telling.unref?.();
  });
  const one = async (id) => {
    const e = await store.get(String(id || ''));
    if (!e) throw new Error('That is no longer there.');
    return e;
  };
  home.page('rewind', {
    view: state,
    save: () => store.save(),
    room: () => void ctx.shell.openExternal('ms-settings:storagesense'),
    async day(day) {
      await watcher.prove({ now: true }).catch(() => {});
      const d = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : dayOf(Date.now()), from = startOf(d), to = nextDay(from) - 1;
      return { day: d, items: store.day(d).map((e) => shown(e, from, to)).filter((e) => e.ms > 0 || e.times).sort((a, b) => b.at - a.at) };
    },
    async search(text) {
      await watcher.prove({ now: true }).catch(() => {});
      const said = String(text || '').slice(0, 200), t = past(said);
      return (await seek(store, asking(said, t), 30)).map((x) => shown(x.e, t?.from, t?.to));
    },
    sign: (name) => signOf(String(name || '').slice(0, 100)),
    open: async (id) => open(await one(id)),
    forget: async ({ id, host, day, minutes } = {}) => {
      if (id) return store.forget({ id: (await one(id)).id });
      if (typeof host === 'string' && host) return (watcher.forget({ host }), store.forget({ host }));
      const from = /^\d{4}-\d\d-\d\d$/.test(day || '') ? startOf(day) : Number(minutes) > 0 ? Date.now() - Math.min(1440, Number(minutes)) * 60e3 : null;
      if (from === null) throw new Error('I don’t know what to forget.');
      watcher.forget({ from });
      const n = await store.forget({ from, to: day ? nextDay(from) - 1 : Date.now() });
      home.tell('rewind', state());
      return n;
    },
    clear() {
      store.clear();
      watcher.forget();
      home.tell('rewind', state());
    },
    pause(minutes) {
      watcher.pause(Math.max(0, Math.min(1440, Number(minutes) || 0)) * 60e3);
      home.tell('rewind', state());
    },
    switch: (next) => {
      if (next === true && !store.able) throw new Error('This PC can’t encrypt what I would keep, so Rewind stays off.');
      prefer({ rewind: next === true });
    },
    keep: (days) => void (KEEP.includes(days) && prefer({ rewindDays: days })),
    skip: (text) => void prefer({ rewindSkip: String(text || '').slice(0, 1000) }),
  });
  /** Goes on when it was only paused. */
  const resume = () => {
    watcher.pause(0);
    home.tell('rewind', state());
  };
  return { store, watcher, skill, state, signOf, resume };
};
