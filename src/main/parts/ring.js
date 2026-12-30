'use strict';
// The ring at the mouse. For whoever uses it, the window that shows it is made a while after the start and stays there, unseen:
// so a press only has to put it at the pointer. For whoever never did, it comes with the first press, since it is a process of its own.
// How a press goes is in ../ring/flow.js, what is under the pointer in ../ring/eye.js, what the places do in ../ring/acts.js,
// which ones there are in ../ring/places.js.
const fs = require('fs');
const path = require('path');
const { ask } = require('../daily/common');
const { letGo, onLeft } = require('../input/own');
const { Ring } = require('../ring/flow');
const { Eye } = require('../ring/eye');
const { Acts } = require('../ring/acts');
const { Counts } = require('../ring/counts');
const { SIZE } = require('../ring/turn');
const { KINDS, NAMES } = require('../ring/kinds');
const { ACTS, CHOICE, WHERE, setOf, sound, put, label } = require('../ring/places');

const KEY = 'Super+Shift+X';
const KEYS = /^(?:(?:Control|Alt|Shift|Super)\+)+[^+\s]{1,12}$/;
const BUTTONS = { '': 'none', back: 'the back button', forward: 'the forward button' };
const WARM_MS = 5000; // after the start, when there is nothing else to do
const GONE_MS = 170; // until it has faded out
const EXPLORER = /^explorer$/i;
const no = (message) => Object.assign(new Error(message), { said: true });
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

module.exports = (ctx) => {
  const { app, talk, agent, settings, input, uia, screen, makeWindow, send, listen, FLOATING, isWin, speaker, home, clip, onSettings, onQuit } = ctx;
  const own = ctx.ringTest || {}, raw = input?.raw || input, electron = () => ctx.electron || require('electron');
  const counts = new Counts(path.join(app.getPath('userData'), 'ring.json'));
  const right = () => ctx.parts['right-click'];
  const country = () => app.getLocaleCountryCode?.() || 'US';
  const factor = () => Math.min(1.75, Math.max(1, ctx.textFactor?.() || 1));

  // --- the window ----------------------------------------------------------------------------------
  let win = null, ready = false, waiting = [], before = null, hiding = 0, box = null, stays = false, over = false;
  function warm() {
    if (over || (win && !win.isDestroyed())) return win;
    ready = false;
    waiting = []; // what was meant for one that is gone
    const one = (win = makeWindow('ring', { ...FLOATING, x: 0, y: 0, width: SIZE, height: SIZE, title: 'Bob’s ring' }));
    one.setAlwaysOnTop(true, 'screen-saver', 3);
    one.setContentProtection(!settings.get('seen')); // or he would take it for something on the screen
    one.setIgnoreMouseEvents(true);
    onLeft(input, one, () => win === one && stays && ring.on?.phase === 'stays' && ring.close());
    one.once?.('closed', () => win === one && ((win = null), (ready = false), ring.close()));
    return one;
  }
  listen(() => win, 'ring:ready', () => {
    ready = true;
    waiting.splice(0).forEach(([channel, data]) => send(win, channel, data));
  });
  const tell = (channel, data) => (ready ? send(win, channel, data) : waiting.push([channel, data]));
  const look = () => ({ accent: settings.view().accent, look: settings.view().look, k: factor() });
  function clickable(on) {
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!on);
  }
  function keyboard(on) {
    if (!win || win.isDestroyed() || on === stays) return;
    stays = on;
    if (on) {
      before = raw.foreground?.() || null;
      win.setFocusable(true);
      input.focusOwn(win);
      win.setAlwaysOnTop(true, 'screen-saver', 3); // changing focusability can drop this
    } else {
      letGo(input, win, before);
      before = null;
    }
  }
  const view = {
    open(data) {
      warm();
      clearTimeout(hiding);
      box = data.box;
      win.setBounds({ x: box.x, y: box.y, width: box.width, height: box.height });
      tell('ring:open', { ...look(), signs: data.signs, no: data.no });
      win.showInactive();
      win.moveTop?.();
    },
    kind: (data) => tell('ring:kind', data),
    at: (place) => tell('ring:at', place),
    stay(place) {
      tell('ring:stay', place);
      clickable(true);
      keyboard(true);
    },
    working: (text) => (appear(), tell('ring:busy', text)),
    word: (text) => (appear(), tell('ring:word', text)),
    card(data) {
      appear();
      tell('ring:card', data);
      clickable(true); // it takes a click, and leaves the keyboard where it is
    },
    close({ soft = false } = {}) {
      tell('ring:close', { soft });
      clickable(false);
      keyboard(false);
      clearTimeout(hiding);
      // For what looks at the screen it has to be gone at once.
      hiding = setTimeout(() => win && !win.isDestroyed() && win.hide(), soft ? 0 : GONE_MS);
    },
  };
  function appear() {
    if (!win || win.isDestroyed()) return;
    clearTimeout(hiding);
    if (!win.isVisible?.()) win.showInactive();
  }

  // --- where things are ------------------------------------------------------------------------------
  const dip = (p) => (isWin && screen.screenToDipPoint ? screen.screenToDipPoint(p) : p);
  const dots = (p) => (isWin && screen.dipToScreenPoint ? screen.dipToScreenPoint(p) : p);
  function place(p) {
    const at = dip(p), d = screen.getDisplayNearestPoint(at), k = factor();
    return { at, area: { ...d.bounds }, scale: (isWin ? d.scaleFactor : 1) * k, size: Math.round(SIZE * k), dots };
  }
  const { eyes } = ctx;
  /** A piece of the screen, in its own dots. @param area { x, y, w, h } @returns { image, x, y } or null */
  async function cut(area) {
    const middle = { x: area.x + area.w / 2, y: area.y + area.h / 2 }, d = screen.getDisplayNearestPoint(dip(middle)), all = eyes.physicalBounds(d), still = await eyes.still(d);
    const size = still.getSize(), k = size.width / all.width;
    const x = Math.max(0, area.x - all.x), y = Math.max(0, area.y - all.y), w = Math.min(all.width - x, area.x - all.x + area.w - x), h = Math.min(all.height - y, area.y - all.y + area.h - y);
    if (!(w >= 4 && h >= 4)) return null;
    return { image: still.crop({ x: Math.round(x * k), y: Math.round(y * k), width: Math.round(w * k), height: Math.round(h * k) }), x: all.x + x, y: all.y + y, k };
  }
  const picture = own.picture || (async (p, box) => {
    const got = await cut(box);
    if (!got) return null;
    // What it looks like is asked of a small piece right at the pointer.
    const at = { x: (p.x - got.x) * got.k, y: (p.y - got.y) * got.k }, size = got.image.getSize(), side = 72;
    const near = got.image.crop({ x: Math.max(0, Math.min(size.width - side, Math.round(at.x - side / 2))), y: Math.max(0, Math.min(size.height - side, Math.round(at.y - side / 2))), width: Math.min(side, size.width), height: Math.min(side, size.height) });
    return { png: got.image.toPNG(), dots: near.toBitmap(), at };
  });
  const reader = () => ctx.parts.ocr?.skill?.reader;
  const isGame = (w) => !!ctx.parts.sidekick?.isGame?.(w ? { id: w.id, title: w.title, exe: w.exe } : undefined);
  const eye = own.eye || new Eye({ input, uia, picture, read: (png) => reader()?.read({ data: png, plain: true }), game: isGame });

  // --- files -----------------------------------------------------------------------------------------
  const { explorer } = require('../toolkit/explorer');
  let shells = null; // what Explorer says, asked as soon as it is known that a file is meant, since it takes a moment
  const shellsOf = () => (shells ||= Promise.resolve((own.explorer || explorer)()).finally(() => setTimeout(() => (shells = null), 3000).unref?.()));
  async function files(t) {
    if (!EXPLORER.test(t.win?.exe || '') || !t.name) return [];
    const desktop = /^(?:Progman|WorkerW)$/.test(t.win.cls), all = (await shellsOf()).filter((s) => (desktop ? s.id === 'desktop' : s.id === String(t.win.id)));
    const same = (f) => [path.win32.basename(f), path.win32.parse(f).name, path.basename(f), path.parse(f).name].some((n) => n.toLowerCase() === t.name.toLowerCase()); // Explorer may hide the endings
    for (const s of all) if (s.files.some(same)) return s.files; // it is one of those that are selected, so all of them are meant
    for (const s of all) {
      const list = await fs.promises.readdir(s.folder).catch(() => []), hits = list.filter(same);
      if (hits.length === 1) return [path.join(s.folder, hits[0])];
      if (hits.length > 1) throw no(`There are ${hits.length} files called “${t.name}”. Click on the one you mean, and try again`);
    }
    return [];
  }
  /** Keeps what is there on the screen as a picture. */
  async function snap(t) {
    const area = !t.whole && t.box?.w >= 24 && t.box?.h >= 24 ? t.box : t.win;
    await wait(60); // until the ring is out of the picture
    const got = area && (await cut({ x: area.x, y: area.y, w: area.w, h: area.h }));
    if (!got || got.image.isEmpty()) throw no('I couldn’t take a picture of that');
    const dir = path.join(app.getPath('pictures'), 'Bob'), stamp = new Date().toLocaleString('sv').replace(/[: ]/g, '-'), file = path.join(dir, `${t.whole ? 'Window' : 'Picture'} ${stamp}.png`);
    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.writeFile(file, got.image.toPNG());
    return file;
  }
  async function table(t) {
    const area = t.box?.h >= 60 ? t.box : t.win, got = area && (await cut(area)), read = got && reader() && (await reader().read({ data: got.image.toPNG() }));
    if (!read) return null;
    const { layout } = require('../ocr/layout'), find = require('../ocr/find');
    return find.table(layout(read).blocks);
  }

  // --- what the places do ---------------------------------------------------------------------------------
  const awake = () => right().awake();
  const show = (file) => ctx.shell.openPath(file).then((e) => { if (e) throw new Error(e); });
  const acts = new Acts({
    copy: (text, html) => clip.leave(text, html),
    aloud: (text) => speaker.say(text, { as: speaker.mode?.() === 'off' ? 'windows' : '' }),
    async think(say, payload, max) {
      if (!settings.key()) throw no('That one asks OpenAI, and I have no key yet. It goes into Settings');
      if (agent.spent >= agent.limit) throw no('This would go over your limit for this session, so I left it');
      return (own.ask || ask)(ctx, say, payload, AbortSignal.timeout(30000), max);
    },
    open: (url) => ctx.openLink(url),
    async submit(text) { if (await awake()) await talk.submit(text, { direct: 'typed' }); },
    draft: (text) => ctx.write?.(text),
    async about(t, draft = '') {
      if (t.kind === 'picture' && !t.files) t = { ...t, files: (await files(t)).length ? await files(t) : [await snap(t)] };
      else if (t.kind === 'file' && !t.files) t = { ...t, files: await files(t) };
      const text = t.files?.length || t.kind === 'window' || t.kind === 'empty' ? '' : t.kind === 'table' ? ((await table(t)) || []).map((r) => r.join('\t')).join('\n') || t.text : t.kind === 'link' ? t.value : t.text || t.value;
      return right().askAbout({ files: t.files || [], text: text || '', what: `the ${NAMES[t.kind][0].toLowerCase()} they pointed at`, from: t.win?.title || '', draft });
    },
    async deed(id, list) { if (await awake()) await right().deeds.run(id, list); },
    files, snap, table, show,
    async copyPicture(file) { await ctx.clipboard.write([new ctx.ClipboardItem({ 'image/png': new Blob([await fs.promises.readFile(file)], { type: 'image/png' }) })]); },
    async wordsIn(file) { return (await ctx.parts.ocr.skill.document(file)).text || ''; },
    async save(rows) {
      const { toolkit, skill } = ctx.parts.toolkit.inside, { writeXlsx, commasOf } = require('../toolkit/sheets');
      let file = '';
      const got = await skill.work('Table to Excel', 'Making an Excel file', async (job) => {
        ({ file } = await toolkit.save(job, writeXlsx([{ name: 'Table', rows, comma: commasOf(rows) }]), path.join(app.getPath('documents'), 'Table.xlsx')));
        return { answer: `The table is in “${path.basename(file)}” in your Documents, with ${rows.length} rows.` };
      });
      return { answer: got.answer, acts: file ? [{ label: 'Open', run: () => show(file) }, { label: 'Show in folder', run: () => void ctx.shell.showItemInFolder(file) }] : [] };
    },
    async page(url) {
      const { article } = require('../daily/feeds');
      return { title: '', text: await (own.article || article)(url, AbortSignal.timeout(15000)).catch(() => '') };
    },
    async approve(question) { return (await awake()) !== false && (await agent.askApproval(question, { local: true })).yes; },
    async front(w) {
      input.focusWindow(w.id);
      for (let i = 0; i < 20 && String(raw.foreground()) !== String(w.id); i++) await wait(25);
      return String(raw.foreground()) === String(w.id);
    },
    note(text) {
      const { skill } = ctx.parts.widgets?.inside || {};
      if (!skill) throw no('My notes aren’t there right now');
      return skill.do_note({ text });
    },
    accent(hex) {
      const was = settings.view().accent;
      talk.emit('prefer', { accent: hex.toUpperCase() });
      return () => talk.emit('prefer', { accent: was });
    },
    async rate({ n, code }, to) {
      const got = await ctx.parts.live?.money?.answer({ n, from: code, to });
      if (!got) throw no('I can’t get the exchange rates right now');
      return got;
    },
    country: country(), locale: app.getSystemLocale?.() || 'en-US', money: require('../live/money').HERE[country()] || 'USD',
    languages: () => app.getPreferredSystemLanguages?.() || ['en-US'],
    ...own.acts,
  });

  // --- the press -------------------------------------------------------------------------------------------
  let button = false, times = [];
  const names = () => (bound || KEY).split('+').filter((k) => k !== 'Super').map((k) => k.toLowerCase().replace('control', 'ctrl')); // either of the two Windows keys will do, so that one isn't asked for
  const ring = new Ring({
    cursor: own.cursor || (() => raw.cursor()), warp: (x, y) => raw.moveTo?.(x, y), place, eye, acts, counts, view,
    held(how) {
      if (how === 'button') return button;
      if (own.held) return own.held();
      try { return raw.holding?.(names()); } catch { return undefined; }
    },
    prices: () => ({ cost: right().cost, voice: speaker?.mode?.() || 'off', picture: () => ctx.parts.art?.maker?.price({ quality: 'medium', size: [1024, 1024], inputs: 1 }) || 0 }),
    settings: () => ({ sets: settings.get('ringSets'), signs: settings.get('ringSigns') }),
    screens: () => screen.getAllDisplays?.().length,
  });
  function press(how = 'key') {
    if (settings.get('ring') === false || over) return false;
    if (eyes?.locked || eyes?.asleep || (how && isGame())) return false;
    warm(); // the page loads while he finds out what is under the pointer
    const opened = ring.press(how, { front: raw.foreground?.() });
    // Which file it is takes Explorer a moment to say.
    if (opened && EXPLORER.test(ring.on?.win?.exe || '')) shellsOf();
    return opened;
  }
  listen(() => win, 'ring:choose', (i) => Number.isInteger(i) && ring.choose(i));
  listen(() => win, 'ring:act', (i) => Number.isInteger(i) && ring.act(i));
  listen(() => win, 'ring:leave', () => ring.close({ counted: ring.on?.phase === 'card' }));

  // The key and the side button
  let bound = '', refused = '', worker = null, taken = '', pass = null, watch = null, buttonTrouble = '';
  const keysOf = () => electron().globalShortcut;
  function bindKey() {
    const want = settings.get('ring') === false ? '' : settings.get('ringKey');
    if (want === bound) return;
    if (bound) keysOf()?.unregister(bound), (bound = '');
    refused = '';
    if (!want) return;
    let ok = false;
    try { ok = keysOf()?.register(want, () => press('key')); } catch {}
    ok ? (bound = want) : (refused = want);
  }
  const makeWorker = own.worker || (isWin ? (data) => require('../leave').known(new (require('worker_threads').Worker)(path.join(__dirname, '..', 'ring', 'button-worker.js'), { workerData: data })) : null);
  function bindButton() {
    const want = settings.get('ring') === false ? '' : settings.get('ringButton');
    if (want === taken) return;
    worker?.postMessage('stop');
    clearInterval(watch);
    worker = null;
    taken = want;
    button = false;
    buttonTrouble = '';
    if (!want || !makeWorker) return;
    pass = new SharedArrayBuffer(4);
    const one = (worker = makeWorker({ button: want, pass }));
    one.on('message', (m) => {
      if (worker !== one) return;
      if (m === 'down') (button = true), press('button');
      else if (m === 'up') button = false;
    });
    one.on('error', (e) => {
      if (worker !== one) return;
      console.error('The side button:', e.message);
      worker = null;
      button = false;
      buttonTrouble = 'Windows didn’t let me have that button.';
    });
    const flag = new Int32Array(pass), game = () => Atomics.store(flag, 0, isGame() ? 1 : 0);
    game();
    (watch = setInterval(game, 1000)).unref?.();
  }
  const bind = () => (bindKey(), bindButton());
  /** Whether they use it: it was opened before, or they gave it a key, a button or places of their own. */
  const theirs = () => settings.get('ring') !== false && !!(settings.get('ringKey') || settings.get('ringButton')) &&
    !!(counts.total || settings.get('ringButton') || settings.get('ringKey') !== KEY || settings.get('ringSigns') || Object.keys(settings.get('ringSets') || {}).length);
  const keepWarm = () => void (theirs() && warm());
  /** @returns view(), or says why these keys can't be */
  function setKey(keys = '') {
    if (keys && !KEYS.test(keys)) throw new Error('These keys don’t work. Use Ctrl, Alt, Shift or the Windows key with another key.');
    if (keys && [settings.get('shortcut'), require('../writing/hold').KEY, ...Object.values({ ...require('../ease').EASE.keys, ...settings.get('keys') })].includes(keys)) throw new Error('I use these keys for something else already.');
    const was = settings.get('ringKey');
    settings.set({ ringKey: keys });
    bindKey();
    if (refused) {
      settings.set({ ringKey: was });
      bindKey();
      throw new Error('Another program uses these keys already.');
    }
    ctx.broadcast?.();
    keepWarm(); // they are about to try it
    return state();
  }

  // --- Settings -----------------------------------------------------------------------------------------------
  /** Everything the page draws the ring of each kind from. */
  function state() {
    const sets = settings.get('ringSets'), prices = ring.prices(), { price, tag } = require('../ring/places');
    return {
      on: settings.get('ring') !== false, key: settings.get('ringKey'), refused: !!refused, button: settings.get('ringButton'), buttonTrouble, canButton: !!makeWorker, signs: !!settings.get('ringSigns'), where: WHERE,
      total: counts.total, since: counts.kept.since,
      kinds: KINDS.map((k) => {
        const set = setOf(k, sets), one = (id) => ({ id, icon: ACTS[id].icon, t: label(k, id), long: ACTS[id].long, used: counts.times(k, id), price: tag(price(id, { text: '', deps: prices }), id) });
        return { id: k, name: NAMES[k][0], about: NAMES[k][1], opened: counts.kept.open[k] || 0, own: !!sound(sets)[k], places: set.map(one), spare: CHOICE[k].filter((id) => !set.includes(id)).map(one), idle: counts.idle(k, set) };
      }),
      menu: right()?.status(),
    };
  }
  const change = (next) => (settings.set({ ringSets: next }), ctx.broadcast?.(), keepWarm(), state());
  home?.page?.('ring', {
    state,
    put: ({ kind, id, to } = {}) => change(put(settings.get('ringSets'), String(kind), String(id), Number(to))),
    usual: ({ kind } = {}) => change(sound({ ...settings.get('ringSets'), [String(kind)]: null })),
    setKey: ({ keys } = {}) => setKey(String(keys || '')),
    setButton: ({ button: b } = {}) => {
      if (!(b in BUTTONS)) throw new Error('I don’t know that button.');
      settings.set({ ringButton: b });
      bindButton();
      ctx.broadcast?.();
      keepWarm();
      return state();
    },
    forget: async () => (await counts.clear(), state()),
    async menu() { await right().settled(); return state(); },
    try: () => (settings.get('ring') !== false && warm(), setTimeout(() => press(''), 30), true),
  }, { of: 'settings#s-ring' });

  // --- by voice ------------------------------------------------------------------------------------------------
  const { wish } = require('../ring/wishes');
  talk.use({
    order: 6.3,
    brief: true,
    match(text, { wasAsked } = {}) {
      const w = wasAsked ? null : wish(text);
      return w && { care: 'soon', run: async () => told(w) };
    },
  });
  async function told(w) {
    if (w === 'open') {
      if (settings.get('ring') === false) return { answer: 'The ring is off. Say “turn on the ring” first.' };
      let there = false;
      try { there = press(''); } catch (e) { console.error('The ring:', e.message); }
      return there ? { answer: 'Here it is. Click a place, or use the arrow keys and Enter.', voice: '' } : { answer: 'I can’t open the ring right now.' };
    }
    if (w === 'settings') return home.open('settings#s-ring'), { answer: 'Here are the places of your ring. Drag them to where you want them.' };
    if (w === 'forget') {
      if (!counts.total) return { answer: 'There’s nothing counted yet.' };
      await counts.clear();
      return { answer: 'The counts of your ring are gone.' };
    }
    if (!counts.total) return { answer: 'You haven’t used the ring yet.' };
    const all = KINDS.flatMap((k) => CHOICE[k].map((id) => ({ k, id, n: counts.times(k, id) }))).filter((x) => x.n).sort((a, b) => b.n - a.n), n = counts.total;
    return { answer: `You’ve opened the ring ${n === 1 ? 'once' : `${n} times`}.${all.length ? ` Mostly for: ${all.slice(0, 3).map((x) => `${label(x.k, x.id)} with ${/^[aeiou]/i.test(NAMES[x.k][0]) ? 'an' : 'a'} ${NAMES[x.k][0].toLowerCase()} (${x.n})`).join(', ')}.` : ''}` };
  }

  // After the first weeks the words may go, if they want that. It is offered once, and never done by itself.
  ring.did = (d) => {
    times = [...times.slice(-49), d];
    if (!counts.known || settings.get('ringSigns')) return;
    counts.offered();
    setTimeout(() => talk.emit('local-caption', { kind: 'say', text: 'You know your ring by now. Say “show only signs in the ring”, and the words go away. They’re also in Settings.' }), 1500).unref?.();
  };

  onSettings(() => {
    bind();
    if (win && !win.isDestroyed()) tell('ring:look', look()), win.setContentProtection(!settings.get('seen'));
    if (settings.get('ring') === false && win && !win.isDestroyed()) win.close();
  });
  bind();
  const warming = setTimeout(keepWarm, own.warm ?? WARM_MS);
  warming.unref?.();
  onQuit(() => {
    over = true;
    clearTimeout(warming);
    clearTimeout(hiding);
    clearInterval(watch);
    worker?.postMessage('stop');
    if (bound) keysOf()?.unregister(bound);
  });

  return { press, ring, acts, eye, counts, state, setKey, warm, window: () => win, times: () => times, forget: () => counts.clear() };
};
