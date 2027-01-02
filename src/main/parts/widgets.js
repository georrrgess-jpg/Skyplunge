'use strict';
// The widgets on the screen: checklists, clocks, notes and the rest. One see-through window per
// monitor holds all that is on it, lets every click through that is not on a widget, and never takes
// the keyboard unless the user reaches for it. What they are is in ../widgets/store.js, what people
// say to them in ../widgets/phrases.js, how they look in ../../renderer/widgets.js.
//
// For the other parts:  ctx.parts.widgets.put(kind, data, { key, title, look })  shows or changes one, returns its id
//                       .has(key), .drop(key), .get(key)
const byName = require('../widgets/by-name');
const path = require('path');
const { powerMonitor, ipcMain } = require('electron');
const { Store, KINDS, passing } = require('../widgets/store');
const { WidgetSkill, streak, longest } = require('../widgets/skill');
const { listSkill } = require('../widgets/shopping');
const { makeSetups } = require('../widgets/setups');
const { makeLive } = require('../widgets/live');
const { COLOURS, FONTS, WINDOWS, SIZES, PAPERS } = require('../widgets/look');
const { zoneOf } = require('../facts');
const { plan } = require('../local');
const { pair } = require('../widgets/units');
const { moneySkill } = require('../widgets/money');
const { monitorIn } = require('../desk/places');
const { letGo, onLeft } = require('../input/own');
const { CLOCK24, MONTH_FIRST } = require('../tasks/skill');
const { tools, available } = require('../daily/desktop');

/** Whether a week begins with Monday here. */
const MONDAY = () => {
  try {
    const l = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale), w = l.getWeekInfo?.() || l.weekInfo;
    return !!w && w.firstDay === 1;
  } catch {
    return false;
  }
};
const START_MS = 3200;
const NEAR_MS = 40, FAR_MS = 160, CLOSE_BY = 220; // how often the pointer is looked at, by how near it is
const WRITING = /\b(?:word|winword|excel|powerpnt|onenote|notepad|wordpad|notion|obsidian|figma|photoshop|code|libreoffice|soffice)\b/i;
const PAGES = /google (?:docs|sheets|slides)|- notion|overleaf|canva|figma/i;

module.exports = (ctx) => {
  const { app, screen, input, agent, talk, settings, clipboard, home, makeWindow, FLOATING, send } = ctx;
  const store = new Store(path.join(app.getPath('userData'), 'widgets.json'));
  const h12 = !CLOCK24();
  const wins = new Map(); // id of a display -> { win, ready, rects, over, typing, wait }
  let quitting = false, watch = null, writing = '';

  // --- the windows --------------------------------------------------------------------
  const displays = () => screen.getAllDisplays();
  const main = () => ctx.eyes.current?.() || screen.getPrimaryDisplay();
  const seenOf = (s, all) => s && (all.find((d) => d.id === s.id) || all.find((d) => s.bounds && d.bounds.x === s.bounds.x && d.bounds.y === s.bounds.y && (!s.bounds.width || d.bounds.width === s.bounds.width)));
  /** The monitor a widget is on. While its own is unplugged, the main one stands in for it. */
  const homeOf = (w) => seenOf(w.place?.screen, displays()) || (w.place?.screen ? screen.getPrimaryDisplay() : null);
  const guest = (w) => !!w.place?.screen && !seenOf(w.place.screen, displays());
  const print = (d) => `${d.bounds.width}x${d.bounds.height}@${d.bounds.x},${d.bounds.y}`;
  const spot = (d) => ({ id: d.id, bounds: d.bounds });
  /** Where it stands: on its own monitor, or where it was put on the one that stands in. */
  const placeOf = (w) => (guest(w) ? w.away[print(homeOf(w))] || { auto: true } : w.place);
  function settle(w) {
    let d = homeOf(w);
    if (!d) {
      d = main();
      w.place = { ...(w.place || { auto: true }), screen: spot(d) };
    }
    return d;
  }
  /** Keeps where it was put, and on which monitor. Its place on every other one is remembered too. */
  function stand(w, d, place) {
    const p = { ...place, screen: spot(d) }, away = { ...w.away };
    if (guest(w)) return store.edit(w.id, { away: { ...away, [print(d)]: p } });
    const from = seenOf(w.place?.screen, displays());
    if (from && from.id !== d.id) away[print(from)] = w.place;
    store.edit(w.id, { place: p, away });
  }
  /** To another monitor: where it stood there before, or a free spot. */
  function carry(ids, d) {
    for (const w of ids.map((id) => store.get(id))) if (homeOf(w)?.id !== d.id || guest(w)) {
      const p = w.away[print(d)] || { auto: true };
      if (guest(w)) w.place = null; // it lives here from now on
      stand(w, d, p);
    }
  }

  function windowOn(d) {
    const old = wins.get(d.id);
    if (old && !old.win.isDestroyed()) return old;
    const o = { id: d.id, ready: false, rects: [], over: false, typing: false, wait: [] };
    o.win = makeWindow('widgets', { ...FLOATING, ...d.workArea, title: 'Bob’s widgets' });
    o.win.setAlwaysOnTop(true, 'screen-saver', 0);
    o.win.setContentProtection(true); // Bob must not see them on his pictures of the screen
    o.win.setIgnoreMouseEvents(true);
    o.win.on('close', (e) => !quitting && e.preventDefault()); // Alt+F4
    onLeft(input, o.win, () => type(o, false, { back: false }));
    wins.set(d.id, o);
    const forget = ctx.reach?.add({ name: 'the widgets', win: () => o.win, shown: () => !!o.up, take: (on, how) => (type(o, on, how), on && tell(o, 'keys', true)), before: (id) => (id ? (o.before = id) : o.before) });
    if (forget) o.win.once('closed', forget); // with a monitor that was unplugged its window goes too
    return o;
  }
  const each = (fn) => [...wins.values()].filter((o) => !o.win.isDestroyed()).forEach(fn);
  const tell = (o, channel, data) => (o.ready ? send(o.win, `widgets:${channel}`, data) : o.wait.push([channel, data]));

  /** What a page needs to draw them. */
  function view(w) {
    const { id, kind, title, look, folded, key, fit } = w, place = placeOf(w);
    if (kind === 'quick') {
      // Only local names and voice examples go to the surface. Keep the dock side clear on first placement.
      const startCorner = ctx.parts.quick?.options().side === 'left' ? 'top right' : 'top left';
      const shortcuts = w.data.pins.map((tool) => [tool, ...tools[tool]]);
      return { id, kind, title, look, folded, key, fit, place, startCorner, data: { shortcuts } };
    }
    return { id, kind, title, look, folded, key, fit, place: Number.isFinite(place?.x) || place?.corner ? place : null, data: kind === 'timer' ? timerData(w) : kind === 'habits' ? { ...w.data, rows: w.data.rows.map((r) => ({ ...r, streak: streak(r.days), best: longest(r.days), days: r.days.slice(-14) })) } : live.data[kind] ? live.data[kind](w.data) : w.data };
  }
  const env = () => ({ h12, themes: { colours: COLOURS, fonts: FONTS, windows: WINDOWS, sizes: SIZES, papers: PAPERS } });

  let soon = null, last = '', pinned = false;
  function draw() {
    soon = null;
    const shown = store.shown().filter((w) => w.kind !== 'timer' || timerData(w));
    const on = new Map();
    for (const w of shown) {
      const d = settle(w);
      on.set(d.id, [...(on.get(d.id) || []), view(w)]);
      windowOn(d);
    }
    live.follow(shown);
    each((o) => {
      const items = on.get(o.id) || [];
      tell(o, 'list', { items });
      if (items.length && !o.up) {
        o.up = true;
        clearTimeout(o.leaving);
        const show = () => {
          if (!o.up || o.win.isDestroyed()) return;
          o.win.showInactive();
          o.win.setAlwaysOnTop(true, 'screen-saver', 0);
          ctx.windows?.().island?.moveTop?.();
        };
        o.ready ? show() : o.wait.push(show);
      } else if (!items.length && o.up) {
        o.up = false;
        o.rects = [];
        reach(o, false);
        type(o, false);
        o.leaving = setTimeout(() => !o.up && !o.win.isDestroyed() && o.win.hide(), 260);
      }
    });
    if (shown.length && !watch) look();
    const now = JSON.stringify(store.items.map((w) => [w.id, w.title, w.open, w.kind === 'quick' && w.data.pins.length]));
    if (now !== last) (last = now), home.tell('widgets', {});
    const quickShown = shown.some((w) => w.kind === 'quick');
    if (pinned && !quickShown) home.tell('quick', { update: true });
    pinned = quickShown;
  }
  const changed = () => (soon ||= setImmediate(draw)); // several changes at once are one
  store.on('change', changed);

  // --- the pointer and the keyboard ---------------------------------------------------------
  /** Runs while a widget can be seen: is the user's own pointer on one? Bob's own clicks go through to what lies beneath. */
  function look() {
    clearTimeout(watch);
    watch = null;
    if (quitting) return;
    let near = false, up = false;
    const p = screen.getCursorScreenPoint();
    each((o) => {
      if (!o.up) return;
      up = true;
      const at = o.win.getBounds(), x = p.x - at.x, y = p.y - at.y;
      const hit = o.rects.some((r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height);
      near ||= o.typing || o.held || o.rects.some((r) => x > r.x - CLOSE_BY && x < r.x + r.width + CLOSE_BY && y > r.y - CLOSE_BY && y < r.y + r.height + CLOSE_BY);
      if (!o.held) reach(o, hit && !input.bobMovedLast);
    });
    if (up) (watch = setTimeout(look, near ? NEAR_MS : FAR_MS)).unref?.();
  }
  function reach(o, on) {
    if (on === o.over || o.win.isDestroyed()) return;
    o.over = on;
    o.win.setIgnoreMouseEvents(!on);
    tell(o, 'hover', on);
  }
  /** The window takes the keyboard only while there is something to type into. */
  function type(o, on, { back = true } = {}) {
    if (o.win.isDestroyed() || o.typing === on) return;
    o.typing = on;
    if (on) {
      o.before = input.foreground();
      o.win.setFocusable(true);
      input.focusOwn(o.win);
    } else {
      letGo(input, o.win, back ? o.before : null);
      o.before = null;
      tell(o, 'typed');
    }
    o.win.setAlwaysOnTop(true, 'screen-saver', 0); // changing focusability can drop this
    ctx.windows?.().island?.moveTop?.(); // his bar stays in front
  }
  input.on('glide', () => each((o) => !o.held && reach(o, false)));

  // --- timers, which are tasks and only shown here ---------------------------------------------
  const tasks = () => ctx.parts.tasks?.inside;
  /** @returns { ms, ends, left, ringing, quiet } or null when there is no such timer any more */
  function timerData(w) {
    if (!w.data.task) return w.data;
    const t = tasks()?.list.get(w.data.task);
    if (!t || t.done || t.when?.type !== 'timer') return null;
    const live = tasks().runner.live.get(t.id);
    return { task: t.id, ms: t.when.ms, ends: t.when.ends, left: t.when.left, ringing: live?.state === 'ringing' };
  }
  /** Every timer of theirs has its widget, and none stays without a timer. */
  function follow() {
    const list = tasks()?.list;
    if (!list) return;
    const running = list.items.filter((t) => !t.done && t.when?.type === 'timer');
    for (const t of running) {
      const w = store.items.find((x) => x.data.task === t.id);
      if (!w) store.add({ kind: 'timer', title: t.title, data: { task: t.id } });
      else {
        if (w.title !== t.title) w.title = t.title;
        if (!w.open && tasks().runner.live.get(t.id)?.state === 'ringing') store.edit(w.id, { open: true });
      }
    }
    const over = store.items.filter((w) => w.kind === 'timer' && w.data.task && !running.some((t) => t.id === w.data.task));
    if (over.length) store.remove(...over.map((w) => w.id));
    changed();
  }
  /** Whether a timer is on the screen here, so that the task list need not come up for it. */
  const takes = (id) => settings.get('widgetTimers') !== false && tasks()?.list.get(id)?.when?.type === 'timer';

  // --- the day ----------------------------------------------------------------------------------
  // Every calendar there is, the one on this PC included.
  const calendar = () => ctx.parts.calendar?.whole?.() || ctx.parts.connections?.calendars || null;
  const hasCalendar = () => !!(ctx.parts.connections?.has?.('calendar') || ctx.parts.calendar?.any?.());
  async function day(offset = 0) {
    const from = new Date(), midnight = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset).getTime(), to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset + 1).getTime();
    const [events, weather] = await Promise.all([
      hasCalendar() ? calendar().list(midnight, to).then((r) => r.events, () => []) : [],
      talk.weather ? talk.weather.answer({ when: offset ? 'tomorrow' : 'today', about: 'all' }).catch(() => null) : null,
    ]);
    const list = tasks()?.list;
    const todo = (list?.open() || []).filter((t) => t.when?.type !== 'timer' && (!t.when ? !offset : (list.next(t) || Infinity) < to && (list.next(t) || 0) >= (offset ? midnight : 0)));
    return { events: events.map(({ title, start, end, allDay, place }) => ({ title: title || 'Busy', start, end, allDay: !!allDay, place: place && !/^https?:/.test(place) ? place.split(/[\n,]/)[0].slice(0, 40) : '' })), weather, tasks: todo.slice(0, 12).map((t) => ({ id: t.id, title: t.title, at: list.next(t) || 0 })) };
  }
  let filling = null, filled = 0;
  /** What the day widget shows, fetched when it comes up and every ten minutes after. */
  function fill(force = false) {
    const w = store.shown().find((x) => x.kind === 'day');
    if (!w || filling || (!force && Date.now() - filled < 10 * 60e3)) return filling;
    return (filling = day(0).then((d) => {
      filled = Date.now();
      Object.assign(w.data, { ...d, weather: d.weather?.card || null, calendar: hasCalendar() });
      changed();
      return d;
    }, () => {}).finally(() => (filling = null)));
  }

  let sky = null;
  /** The forecast for a weather card, when it comes up and every half hour after. */
  function forecast() {
    const w = store.shown().find((x) => x.kind === 'weather' && Date.now() - (x.data.at || 0) > (x.data.failed ? 60e3 : 30 * 60e3));
    if (!w || sky || !talk.weather) return;
    sky = talk.weather.answer({ when: 'now', about: 'all', ...(w.data.place ? { place: w.data.place } : {}) }).catch(() => null).then((got) => {
      sky = null;
      Object.assign(w.data, { at: Date.now(), failed: !got?.card, ...(got?.card ? { card: got.card } : {}) });
      changed();
    });
  }

  // --- what people say -----------------------------------------------------------------------------
  const chime = (kind) => {
    const o = [...wins.values()].find((x) => x.ready);
    if (o) tell(o, 'chime', kind);
  };
  const front = () => {
    const w = input.front?.();
    return w && (WRITING.test(w.exe || '') || PAGES.test(w.title || '')) ? 'writing' : '';
  };
  const toTasks = (titles) => titles.forEach((title) => tasks()?.list.add({ title }));
  const live = makeLive({
    store, clip: ctx.clip, clipboard, changed, hardware: ctx.hardware || require('../pc/hardware'), battery: ctx.battery || require('../system').battery, file: path.join(app.getPath('userData'), 'rates.json'),
    fetch: ctx.ratesFetch || ((url, options) => require('electron').net.fetch(url, options)),
    thumb: (png) => {
      const pic = require('electron').nativeImage.createFromBuffer(png), { height } = pic.getSize();
      return (height > 120 ? pic.resize({ height: 120 }) : pic).toDataURL();
    },
    open: (name, cmd) => name && agent.open(name, cmd ? { name, cmd } : null).catch((e) => console.error('Widgets:', e.message)),
    busy: async (from, to) => (hasCalendar() ? (await calendar().list(from, to)).events : []), monday: MONDAY(),
  });
  const skill = new WidgetSkill({
    pair, monitorIn: (said) => monitorIn(said, displays().length > 1 ? ctx.parts.desk?.monitors?.list().map((m) => m.name).filter(Boolean) : []),
    /** @returns the monitor's name for a sentence, or { problem } */
    toMonitor(ids, ref) {
      const all = ctx.parts.desk?.monitors;
      if (!all || displays().length < 2) return { problem: 'I see only one monitor here.' };
      const at = homeOf(store.get(ids[0])) || main(), m = all.resolve(ref, { from: all.list().find((x) => x.id === String(at.id)) }), d = !m.problem && displays().find((x) => String(x.id) === m.id);
      if (!d) return { problem: m.problem || 'I can’t find that monitor.' };
      carry(ids, d);
      return { name: all.call(m) };
    },
    arrange: (side) => each((o) => o.up && tell(o, 'arrange', { side })),
    store, h24: !h12, monthFirst: MONTH_FIRST(), zoneOf, front,
    note: (text) => agent.note(text), gallery: () => home.open('widgets'),
    offer: (question, request) => (agent.offered = { question, request, at: Date.now() }), dinner: () => ctx.parts.dinner?.groceries?.() || [],
    plans: (text) => plan(text, talk.env).complete,
    own: () => !talk.jobs?.starting || talk.jobs.starting.said, turn: () => talk.request || 0,
    write: (id) => (writing = talk.stt?.wanted ? '' : id), // by keyboard, so the keyboard goes there
  });
  // A question about a note, or a wish that names a list, is answered by one who knows what stands there, whatever the words.
  const theirs = (text) => (text && !agent.by ? byName.told(text, store.items, skill.recent && Date.now() - skill.recent.at < 3 * 60e3 ? skill.recent.id : '') : '');
  agent.lore?.push(({ texts, wish }) => theirs(texts?.length ? texts.join(' ') : wish || ''));
  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => [before?.(text), theirs(text)].filter(Boolean).join(' ');
  }
  const setups = (skill.setups = makeSetups({
    store, h12, touch: (id) => skill.touch(id), ask: (id) => skill.ask(id),
    day: async (n) => (n ? day(n) : ((await fill(true)) || day(0))), calendar: hasCalendar,
    score: async () => ctx.parts.live?.skill.day(),
    brief: (more) => ctx.parts.connections?.brief?.(more), goals: () => ctx.parts.goals?.dayLine?.() || '',
    copy: (text) => clipboard.writeText(text), toTasks, note: (text) => agent.note(text), chime,
    doneToday: () => (tasks()?.list.items || []).filter((t) => t.done >= new Date().setHours(0, 0, 0, 0)).length,
    tell: (text, voice) => (tasks()?.tell ? tasks().tell(text, voice) : talk.emit('caption', { kind: 'done', text, voice })),
  }));
  talk.use(skill);
  // "Create a shopping list … and print it": his list or note is meant then, and the keys would print whatever is in front.
  const PRINTS = /^(?:(?:and|then|now|please|ok(?:ay)?|can you|could you)[, ]+)*print (?:it|that|this|the (?:list|note))(?: out| off| for me| please)*[.!? ]*$/i;
  talk.notInFront = (text) => PRINTS.test(text) && !!skill.recent && Date.now() - skill.recent.at < 60e3 && ['list', 'note'].includes(store.get(skill.recent.id)?.kind);
  const lists = listSkill({ skill });
  talk.use(lists);
  talk.use(moneySkill({ rates: live.rates }));
  talk.on('transcript', ({ text }) => {
    // The window is there by the end of the sentence.
    if (/\b(?:lists?|checklist|timer|stop ?watch|sticky|note|counter|tracker|focus|pomodoro|meeting|countdown|my day|coin|dice|clock|widgets?|score|progress|timetable|flash ?cards?|interval|table|converter|clipboard|copied|calendar)\b/i.test(text)) warm();
  });
  const warm = () => windowOn(main());

  // --- from the pages ---------------------------------------------------------------------------------
  const handlers = new Map();
  const on = (channel, fn) => {
    // One channel for all the windows, so whoever sends has to be one of them.
    const receive = (e, data) => {
      const o = [...wins.values()].find((x) => !x.win.isDestroyed() && x.win.webContents === e.sender);
      if (o) fn(data ?? {}, o);
    };
    handlers.set(`widgets:${channel}`, receive);
    ipcMain.on(`widgets:${channel}`, receive);
  };
  const known = (fn) => (d, o) => {
    const w = typeof d.id === 'string' && store.get(d.id);
    if (w) fn(w, d, o);
  };
  on('ready', (_, o) => {
    o.ready = true;
    tell(o, 'env', env());
    tell(o, 'settings', settings.view());
    for (const x of o.wait.splice(0)) typeof x === 'function' ? x() : tell(o, ...x);
  });
  on('rects', ({ rects }, o) => {
    if (!Array.isArray(rects)) return;
    o.rects = rects.slice(0, 80).filter((r) => ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(r?.[k])));
  });
  on('type', ({ on: wanted }, o) => type(o, !!wanted));
  on('grab', (_, o) => (o.held = true));
  on('drop', known((w, d, o) => {
    o.held = false;
    const at = o.win.getBounds(), there = d.here || d.keys ? displays().find((x) => x.id === o.id) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (!there) return;
    let { x, y } = d;
    if (![x, y, d.width, d.height].every(Number.isFinite)) return;
    if (there.id !== o.id && !d.here) [x, y] = [x + at.x - there.workArea.x, y + at.y - there.workArea.y];
    const { width: W, height: H } = there.workArea;
    x = Math.max(4, Math.min(W - Math.min(d.width, W) - 4, x));
    y = Math.max(4, Math.min(H - Math.min(d.height, H) - 4, y));
    const h = x + d.width / 2 > W / 2 ? 'r' : 'l', v = y + d.height / 2 > H / 2 ? 'b' : 't';
    stand(w, there, { h, v, x: h === 'r' ? W - x - d.width : x, y: v === 'b' ? H - y - d.height : y, loose: d.loose === true });
  }));
  on('let', (_, o) => (o.held = false));
  /** The page has found a free spot for one without a place of its own. */
  on('settled', known((w, d, o) => {
    const was = placeOf(w), here = displays().find((x) => x.id === o.id);
    if (here && homeOf(w)?.id === here.id && (!was || was.auto || was.corner)) stand(w, here, { h: d.h === 'r' ? 'r' : 'l', v: d.v === 'b' ? 'b' : 't', x: Number(d.x) || 0, y: Number(d.y) || 0, auto: true });
  }));
  const text = (s, n) => String(s ?? '').slice(0, n);
  const ACTS = {
    close: (w) => (w.kind === 'timer' && w.data.task ? tasks()?.list.remove(w.data.task) : passing(w) ? store.remove(w.id) : store.edit(w.id, { open: false })),
    remove: (w) => store.remove(w.id),
    fold: (w, d) => store.edit(w.id, { folded: !!d.on }),
    title: (w, d) => text(d.title, 80).trim() && (w.data.task ? tasks()?.list.edit(w.data.task, { title: text(d.title, 80).trim() }) : store.edit(w.id, { title: d.title })),
    look: (w, d) => {
      store.edit(w.id, { look: d.look || {} });
      if (d.all) store.setBase(w.look), store.items.forEach((x) => store.edit(x.id, { look: w.look }));
    },
    add: (w, d) => store.put(w.id, String(d.text ?? '').split('\n').slice(0, 100).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ x]?\])\s*/i, ''))),
    tick: (w, d) => store.tick(w.id, [d.item], d.done !== false),
    drop: (w, d) => store.drop(w.id, [d.item]),
    word: (w, d) => store.edit(w.id, { data: { items: w.data.items.map((i) => (i.id === d.item ? { ...i, text: text(d.text, 200) } : i)) } }),
    move: (w, d) => store.move(w.id, d.item, d.before),
    sweep: (w) => store.drop(w.id, w.data.items.filter((i) => i.done).map((i) => i.id)),
    afresh: (w) => store.tick(w.id, w.data.items.map((i) => i.id), false),
    daily: (w, d) => store.edit(w.id, { data: { daily: !!d.on } }),
    write: (w, d) => store.edit(w.id, { data: { text: text(d.text, 4000) } }),
    watch: (w, d) => store.watch(w.id, ['start', 'stop', 'lap', 'zero'].includes(d.how) ? d.how : ''),
    count: (w, d) => store.count(w.id, Number(d.row) || 0, Number(d.by) || 0),
    zero: (w) => w.data.rows.forEach((_, i) => store.count(w.id, i, 0, { to: 0 })),
    row: (w, d) => store.edit(w.id, { data: { rows: w.kind === 'habits' ? [...w.data.rows, { name: text(d.name, 40) }] : w.data.rows.map((r, i) => (i === d.row ? { ...r, name: text(d.name, 40) } : r)) } }),
    unrow: (w, d) => store.edit(w.id, { data: { rows: w.data.rows.filter((r) => r.id !== d.row) } }),
    goal: (w, d) => store.edit(w.id, { data: { goal: Number(d.goal) || 0 } }),
    habit: (w, d) => store.habit(w.id, d.row, d.day),
    again: (w) => (w.data.stay ? skill.reroll(w.id) : skill.do_pick({ ...w.data, n: w.data.result.length })),
    options: (w, d) => w.kind === 'pick' && store.edit(w.id, { data: { options: [...w.data.options, ...text(d.text, 600).split(/\s*[,;\n]\s*|\s+and\s+/i).filter(Boolean)] } }),
    progress: (w, d) => w.kind === 'progress' && store.edit(w.id, { data: { value: Number(d.value) || 0 } }),
    cell: (w, d) => w.kind === 'table' && store.cell(w.id, d.row, d.col, text(d.text, 80)),
    tablerow: (w, d) => w.kind === 'table' && store.edit(w.id, { data: { rows: d.add ? [...w.data.rows, []] : w.data.rows.filter((_, i) => i !== d.drop) } }),
    tablecol: (w) => w.kind === 'table' && store.edit(w.id, { data: { cols: [...w.data.cols, ''] } }),
    card: (w, d) => store.card(w.id, String(d.how)),
    newcard: (w, d) => w.kind === 'cards' && store.edit(w.id, { data: { cards: [...w.data.cards, { front: text(d.front, 240), back: text(d.back, 240) }] } }),
    focus: (w, d) => setups.focused(d.how, w.id),
    timer(w, d) {
      const list = tasks()?.list, id = w.data.task, now = Date.now();
      if (d.how === 'length') return ctx.parts.sense?.length(w.id, text(d.text, 60));
      if (!id) {
        const { ends, left, ms } = w.data;
        if (d.how === 'pause') return store.edit(w.id, { data: ends ? { left: ends - now, ends: null } : { ends: now + left, left: null } });
        if (d.how === 'more') return store.edit(w.id, { data: ends ? { ends: Math.max(now, ends) + 60e3, ms: ms + 60e3 } : { left: left + 60e3, ms: ms + 60e3 } });
        if (d.how === 'restart') return store.edit(w.id, { data: { ends: now + ms, left: null } });
        return d.how === 'done' && store.remove(w.id);
      }
      const t = list?.get(id);
      if (!t) return;
      if (d.how === 'pause') list.turn(id, !t.on);
      else if (d.how === 'restart') list.edit(id, { when: { type: 'timer', ms: t.when.ms, ends: now + t.when.ms, left: null } });
      else if (d.how === 'done') tasks().runner.dismiss(id);
      else if (d.how === 'more') {
        const ringing = tasks().runner.live.get(id)?.state === 'ringing';
        if (ringing) tasks().runner.snooze(id, { type: 'at', at: now + 60e3 });
        else list.edit(id, { when: t.when.ends ? { ...t.when, ms: t.when.ms + 60e3, ends: t.when.ends + 60e3 } : { ...t.when, ms: t.when.ms + 60e3, left: t.when.left + 60e3 } });
      } else if (d.how === 'again') {
        tasks().runner.dismiss(id);
        list.add({ title: t.title, when: { type: 'timer', ms: t.when.ms, ends: now + t.when.ms, left: null } });
      }
    },
    task: (w, d) => (tasks()?.list.tick(d.task, true), fill(true)),
    music: (w, d) => ctx.parts.music?.act?.(String(d.how)),
    event: () => fill(true),
    fit: (w, d) => store.edit(w.id, { fit: d.scale || d.width ? { scale: d.scale, width: d.width, height: d.height } : null }),
    ...live.acts,
    gallery: () => home.open('widgets'),
    connect: () => home.open('connections'),
  };
  const quickActions = new Set(['close', 'remove', 'fold', 'title', 'look', 'fit', 'gallery']);
  on('act', known((w, d, o) => {
    if (w.kind === 'quick' && d.act === 'launch') {
      if (!w.open || w.folded || homeOf(w)?.id !== o.id || !available(d.tool)) return;
      if (d.tool !== 'quick' && !w.data.pins.includes(d.tool)) return;
      type(o, false, { back: false });
      ctx.parts.quick?.show(d.tool);
      return;
    }
    if (w.kind === 'quick' && !quickActions.has(d.act)) return;
    if (Object.hasOwn(ACTS, d.act)) ACTS[d.act](w, d);
    if (store.get(w.id)) skill.touch(w.id); // the card that asked how long has made way for the timer
  }));
  on('undo', ({ id }) => store.get(String(id)) ? store.edit(String(id), { open: true }) : store.restore(String(id)));

  // --- the page in his window -------------------------------------------------------------------------
  const PRESETS = {
    list: { title: 'Checklist' }, shopping: { kind: 'list', title: 'Shopping list' }, note: { title: 'Note' }, stopwatch: {}, counter: { title: 'Counter' },
    water: { kind: 'counter', title: 'Water', key: 'water', look: { colour: '#3fd3f2' }, data: { rows: [{ name: '' }], goal: 8, unit: 'glasses', daily: true } },
    score: { kind: 'counter', title: 'Score', data: { rows: [{ name: 'Us' }, { name: 'Them' }] } }, habits: { title: 'Habits' }, progress: { title: 'Progress' }, cards: { title: 'Flashcards' }, weather: { title: 'Weather' }, clips: { title: 'Copied' }, convert: { title: 'Converter' }, pc: { title: 'This PC' }, month: { title: 'Calendar' }, focus: { title: 'Focus', data: { left: 25 * 60e3 } },
    week: { kind: 'table', title: 'My week', key: 'week', data: { week: true, cols: ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'], rows: ['9:00', '10:00', '11:00', '13:00', '14:00'].map((t) => [t]) } }, clock: { data: { zones: [{ name: '', zone: '' }] } }, day: { title: 'Today' },
  };
  const SETUPS = { morning: {}, meeting: {}, focus: {}, evening: {}, cook: {} };
  home.page('widgets', {
    list: () => ({ hidden: store.hidden, base: store.base, h12, env: env().themes, items: store.items.filter((w) => !passing(w)).sort((a, b) => b.used - a.used).map((w) => ({ id: w.id, kind: w.kind, title: w.title, open: w.open, look: w.look, sub: about(w) })) }),
    add({ what, minutes, title, day, time = '', mode, n, options } = {}) {
      if (what === 'countdown') {
        const [, y, m, d] = (/^(\d{4})-(\d\d)-(\d\d)$/.exec(day) || []).map(Number), at = /^(\d\d):(\d\d)$/.exec(time), whole = !at;
        const to = new Date(y, m - 1, d, Number(at?.[1] || 0), Number(at?.[2] || 0));
        if (!(to > 0)) throw new Error('Pick the day first.');
        if (whole ? to < new Date().setHours(0, 0, 0, 0) : to <= Date.now()) throw new Error('That is over already. Pick a day that is still to come.');
        const w = store.add({ kind: 'countdown', title: text(title, 60) || 'Countdown', data: { at: to.getTime(), whole, from: Date.now() } });
        skill.touch(w.id);
        return w.id;
      }
      if (what === 'pick') {
        const all = [].concat(options || []).slice(0, 24).map((o) => text(o, 60)).filter(Boolean);
        if (!['coin', 'dice', 'choice'].includes(mode)) throw new Error('Choose a coin, dice or your own choices.');
        if (mode === 'choice' && all.length < 2) throw new Error('Give me at least two to choose from.');
        const dice = Math.max(1, Math.min(6, Math.round(Number(n)) || 1));
        const w = store.add({ kind: 'pick', title: { coin: 'Coin', dice: dice > 1 ? 'Dice' : 'Die', choice: 'What will it be' }[mode], data: { mode, options: mode === 'choice' ? all : [], result: [], sides: 6, n: dice, stay: true, at: Date.now() } });
        if (mode === 'choice') skill.touch(w.id);
        else skill.reroll(w.id); // a coin or dice without a side up are nothing to look at
        return w.id;
      }
      if (what === 'quick') {
        ctx.parts.quick.pin(true);
        return store.of('quick')[0].id;
      }
      if (what === 'timer') {
        const ms = Math.max(1, Math.min(1440, Number(minutes) || 5)) * 60e3;
        return void tasks()?.list.add({ title: 'Timer', when: { type: 'timer', ms, ends: Date.now() + ms, left: null } });
      }
      const p = Object.hasOwn(PRESETS, what) && PRESETS[what];
      if (!p) throw new Error('That is not a widget I know.');
      const kind = p.kind || what, there = ['stopwatch', 'day', 'habits', 'weather', 'focus', 'clips', 'convert', 'pc', 'month'].includes(kind) || p.key ? store.items.find((w) => w.kind === kind && (!p.key || w.key === p.key)) : null;
      const w = there ? store.edit(there.id, { open: true, folded: false }) : store.add({ kind, title: p.title, key: p.key, look: p.look, data: p.data || {} });
      skill.touch(w.id);
      return w.id;
    },
    /** One of the five. It answers in his own words, as if it had been said. */
    async start({ which } = {}) {
      if (!Object.hasOwn(SETUPS, which)) throw new Error('That is not something I know.');
      home.window()?.minimize();
      const said = await setups[which](SETUPS[which]), told = typeof said === 'string' ? { answer: said } : said;
      tasks()?.tell ? tasks().tell(told.answer, told.voice ?? told.answer) : talk.emit('caption', { kind: 'done', text: told.answer });
    },
    show: ({ id } = {}) => void store.edit(String(id), { open: true, folded: false }),
    close: ({ id } = {}) => void store.edit(String(id), { open: false }),
    remove: ({ id } = {}) => void store.remove(String(id)),
    restore: ({ id } = {}) => void store.restore(String(id)),
    hide: ({ on: wanted } = {}) => store.hide(!!wanted),
    base({ look, all } = {}) {
      store.setBase(look || {});
      if (all) store.items.forEach((w) => store.edit(w.id, { look: store.base }));
      return store.base;
    },
  });
  function about(w) {
    const d = w.data;
    if (w.kind === 'quick') return d.pins.length === 1 ? '1 shortcut' : d.pins.length + ' shortcuts';
    if (w.kind === 'list') return d.items.length ? `${d.items.filter((i) => i.done).length} of ${d.items.length} done${d.daily ? ', new every day' : ''}` : 'Empty';
    if (w.kind === 'note') return d.text.split('\n')[0].slice(0, 80) || 'Empty';
    if (w.kind === 'counter') return d.rows.map((r) => `${r.name ? `${r.name} ` : ''}${r.n}`).join(', ') + (d.goal ? ` of ${d.goal}` : '');
    if (w.kind === 'habits') return d.rows.map((r) => r.name).join(', ') || 'Empty';
    if (w.kind === 'countdown') return new Date(d.at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    if (w.kind === 'progress') return d.unit && d.unit !== '%' ? `${d.value} of ${d.goal} ${d.unit}` : `${Math.round((d.value / d.goal) * 100)}%`;
    if (w.kind === 'table') return `${d.rows.filter((r) => r.some(Boolean)).length} rows filled`;
    if (w.kind === 'cards') return `${d.cards.length} cards, ${d.cards.filter((c) => c.box > 1).length} known`;
    if (w.kind === 'clips') return d.pins.length ? `${d.pins.length} kept` : 'What you copy, to be had again';
    if (w.kind === 'convert') return `${d.from} to ${d.to}`;
    if (w.kind === 'clock') return d.zones.map((z) => z.name || 'Here').join(', ');
    return '';
  }

  // --- the model's hands: ../packs/widgets.js ------------------------------------------------------------
  require('../packs/widgets').widgets = { store, skill, setups, tasks, sense: () => ctx.parts.sense.inside.skill, placing: () => ctx.parts.placing };

  // --- the clock ----------------------------------------------------------------------------------------
  let minute = new Date().getMinutes();
  const tick = setInterval(() => {
    setups.look();
    const now = new Date().getMinutes();
    if (now === minute) return;
    minute = now; // not at second 0: a timer that comes late may never see that one
    store.fresh(), fill(), forecast();
  }, 1000);
  tick.unref?.();
  let wakeTimer;
  const onResume = () => {
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(() => (store.fresh(), setups.look(), fill(true)), 1500);
  };
  const onUnlock = () => store.fresh();
  powerMonitor.on('resume', onResume);
  powerMonitor.on('unlock-screen', onUnlock);
  /** Monitors come and go, one after the other when the PC wakes up. */
  const rearrange = () => {
    each((o) => {
      const d = displays().find((x) => x.id === o.id);
      if (d) return o.win.setBounds(d.workArea), tell(o, 'room', d.workArea);
      wins.delete(o.id);
      o.win.destroy();
    });
    changed();
  };
  screen.on('display-metrics-changed', rearrange);
  screen.on('display-removed', rearrange);
  screen.on('display-added', rearrange); // whatever lives there goes home
  ctx.onSettings((s) => each((o) => tell(o, 'settings', s)));

  store.on('change', () => {
    fill();
    forecast();
    if (!writing) return;
    const w = store.get(writing), id = writing;
    writing = '';
    if (w) setTimeout(() => each((o) => tell(o, 'write', { id })), 60);
  });
  const starting = setTimeout(() => {
    tasks()?.list.on('change', follow);
    tasks()?.runner.on('change', follow);
    follow();
    if (store.shown().length) draw();
  }, process.env.BOB_TEST ? 300 : START_MS);
  ctx.onQuit(() => {
    quitting = true;
    for (const [channel, receive] of handlers) ipcMain.off(channel, receive);
    handlers.clear();
    powerMonitor.off('resume', onResume);
    powerMonitor.off('unlock-screen', onUnlock);
    screen.off('display-metrics-changed', rearrange);
    screen.off('display-removed', rearrange);
    screen.off('display-added', rearrange);
    tasks()?.list.off('change', follow);
    tasks()?.runner.off('change', follow);
    clearTimeout(wakeTimer);
    clearTimeout(starting);
    clearTimeout(watch);
    clearInterval(tick);
    live.stop();
    store.flush();
  });

  /** The middle of a card on its monitor, 0 to 1 each way, and which one that is. */
  function where(id) {
    const w = store.get(id);
    if (!w) return null;
    const d = homeOf(w) || main(), r = wins.get(d.id)?.rects.find((x) => x.id === id), a = d.workArea, p = placeOf(w);
    if (r) return { x: (r.x + r.width / 2) / a.width, y: (r.y + r.height / 2) / a.height, on: d.id };
    if (p?.corner) return { x: { left: 0.15, middle: 0.5, right: 0.85 }[p.corner.split(' ')[1]], y: { top: 0.15, middle: 0.5, bottom: 0.85 }[p.corner.split(' ')[0]], on: d.id };
    return { x: p?.h === 'l' ? 0.15 : 0.85, y: p?.v === 'b' ? 0.85 : 0.15, on: d.id };
  }
  /** To a place on its monitor or on another one. What is not said stays as it is. */
  function to(id, { v = '', h = '', d = null }) {
    const w = store.get(id), here = d || (w && settle(w));
    if (!w) return;
    if (!v && !h) return carry([id], here);
    const now = where(id), was = (n, a, b) => (n < 0.36 ? a : n > 0.64 ? b : 'middle');
    const corner = v === 'middle' && !h ? 'middle middle' : `${v || was(now.y, 'top', 'bottom')} ${h || was(now.x, 'left', 'right')}`;
    if (w.folded) store.edit(id, { folded: false });
    stand(w, here, { corner });
  }

  /** A little to one side. @param by [x, y], each -1, 0 or 1 */
  function nudge(id, [dx, dy]) {
    const w = store.get(id), d = w && settle(w), r = d && wins.get(d.id)?.rects.find((x) => x.id === id), a = d?.workArea;
    if (!r) return;
    if (w.folded) return;
    stand(w, d, { h: 'l', v: 't', x: Math.round(Math.max(4, Math.min(a.width - r.width - 4, r.x + dx * a.width * 0.08))), y: Math.round(Math.max(4, Math.min(a.height - r.height - 4, r.y + dy * a.height * 0.1))) });
  }

  /** With its corner at a place of the desktop */
  function at(id, { x, y }) {
    const w = store.get(id), d = w && screen.getDisplayNearestPoint({ x: Math.round(x + 20), y: Math.round(y + 20) });
    if (!w) return;
    if (w.folded) store.edit(id, { folded: false });
    stand(w, d, { h: 'l', v: 't', x: Math.max(4, Math.round(x - d.workArea.x)), y: Math.max(4, Math.round(y - d.workArea.y)) });
  }

  const byKey = (key) => store.items.find((w) => w.key === key) || null;
  return {
    put(kind, data, { key = kind, title = '', look: own } = {}) {
      if (!KINDS.includes(kind) || kind === 'quick' || key === 'desktop-tools') return '';
      const w = byKey(key);
      if (w) return Object.assign(w, { data: { ...w.data, ...data }, ...(title ? { title } : {}), open: true }), changed(), w.id;
      return store.add({ kind, title, key, data, look: own })?.id || '';
    },
    has: (key) => !!byKey(key)?.open,
    get: byKey,
    drop: (key) => byKey(key) && store.remove(byKey(key).id),
    where, to, at, nudge, grow: (id, by) => store.grow(id, by),
    takes, seen: () => [...wins.values()].filter((o) => o.up && !o.win.isDestroyed()).flatMap((o) => o.rects.map((r) => ({ ...r, x: r.x + o.win.getBounds().x, y: r.y + o.win.getBounds().y }))),
    inside: { store, skill, lists, setups, live, wins, draw, fill, day, warm }, // for tests, and lists for ./quick.js
  };
};
