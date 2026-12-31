'use strict';
// Bob's local calendar. A connected calendar or Tasks can be shown alongside
// it by choice, but neither receives a local event, reminder, or edit.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { record, page, voice } = require('../daily/common');
const { forget } = require('../safe-file');
const { dayKey, MINUTE } = require('../tasks/when');
const { event, range, reminder, colors, at, modes, preferences, defaults } = require('../calendar/events');
const { intervals, conflicts, openings } = require('../calendar/planner');
const { command } = require('../calendar/voice');
const { respond } = require('../calendar/requests');
const { wish } = require('../sense/wish');

const PROVIDER = { google: 'Google', outlook: 'Outlook', microsoft: 'Outlook', apple: 'iCloud', icloud: 'iCloud' };

module.exports = (ctx) => {
  const { talk, parts, home, settings } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = record({ ...ctx, electron }, 'calendar');
  const file = path.join(ctx.app.getPath('userData'), 'calendar-private.json');
  // This lookup key lives only inside the Windows-encrypted record. Do not
  // keep the API key, give it to the renderer, or make it part of a filename.
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  let owner = account(), generation = 0, revision = 0, visit = 0, book, pending, timer, stopped = false, recent;
  const locale = new Intl.Locale(Intl.DateTimeFormat().resolvedOptions().locale);
  const weekStart = (locale.getWeekInfo?.() || locale.weekInfo)?.firstDay === 1 ? 1 : 0;
  const notices = new Set();
  function read() {
    if (!book) {
      const saved = db.read()[owner];
      book = saved ? { color: saved.color, prefs: preferences(saved.prefs),
        items: saved.items.map((x) => ({ ...event(x), id: x.id, at: x.at, rang: x.rang || 0 })) } :
        { color: 'blue', items: [], prefs: defaults };
    }
    return book;
  }
  function write(value, removing = false) {
    const books = db.read();
    if (value.items.length || value.color !== 'blue' || Object.keys(defaults).some((k) => value.prefs[k] !== defaults[k])) books[owner] = value;
    else delete books[owner];
    if (Object.keys(books).length) db.put(books);
    else db.list().forEach(({ id }) => db.drop(id));
    book = value;
    if (removing) forget(file);
  }
  function change(value, removing = false) {
    write(value, removing);
    recent = null;
    pending = null;
    revision++;
    arm();
  }
  function save(data, byVoice = false) {
    const current = read(), item = event(data);
    const was = current.items.find((x) => x.id === data.id);
    if (data.id && !was) throw Error('This event changed. Open it again.');
    if (byVoice && current.items.some((x) => x !== was && x.day === item.day && x.time === item.time &&
      x.title.toLowerCase() === item.title.toLowerCase() && x.repeat === item.repeat)) return false;
    const saved = { ...item, id: was?.id || randomUUID(), at: Date.now(), rang: was?.rang || 0 };
    if (was && (was.day !== item.day || was.time !== item.time || was.alert !== item.alert)) saved.rang = 0;
    change({ ...current, items: [...current.items.filter((x) => x !== was), saved] });
    return saved;
  }
  function drop(id) {
    const current = read(), items = current.items.filter((x) => x.id !== id);
    if (items.length === current.items.length) throw Error('This event is no longer here.');
    change({ ...current, items }, true);
  }
  function open(request = {}) {
    pending = { ...request, expires: Date.now() + 15000 };
    if (edge.active()) { home.open(); home.tell('calendar', { refresh: true }); }
    else home.open('calendar');
    if (request.full) home.fullScreen?.(true);
  }

  // The alarm remains local even when natural speech is enabled. Nothing in
  // an event title can become a task prompt, spoken command or lock-screen text.
  function ring(item, due) {
    const seen = generation, day = dayKey(new Date(due + item.alert * MINUTE));
    const body = 'Open Calendar in Bob to see your event.';
    if (edge.active()) home.tell('calendar', { reminder: day });
    try {
      if (electron.Notification?.isSupported()) {
        const n = new electron.Notification({ title: 'Calendar reminder', body });
        notices.add(n);
        n.on('close', () => notices.delete(n));
        n.on('click', () => {
          if (!stopped && seen === generation && read().items.some((x) => x.id === item.id)) open({ day });
        });
        n.show();
        return;
      }
    } catch {}
    parts.tasks?.inside?.tell?.(body, '', true);
  }
  function arm() {
    clearTimeout(timer);
    if (stopped) return;
    try {
      const now = Date.now(), current = read(), due = [];
      let next = Infinity;
      const items = current.items.map((item) => {
        const alarm = reminder(item, Math.max(item.rang, item.at - 1, now - 15 * MINUTE));
        if (alarm === null) return item;
        if (alarm > now) { next = Math.min(next, alarm); return item; }
        due.push([item, alarm]);
        next = Math.min(next, reminder(item, now) ?? Infinity);
        return { ...item, rang: alarm };
      });
      if (due.length) {
        write({ ...current, items });
        for (const [item, alarm] of due) ring(item, alarm);
      }
      if (next < Infinity) timer = setTimeout(arm, Math.min(60 * MINUTE, Math.max(1, next - now)));
    } catch { timer = setTimeout(arm, 5 * MINUTE); }
    timer?.unref?.();
  }

  const check = (seen) => {
    if (seen !== revision) throw Error('Your calendar changed. Reopen the event before editing it.');
  };
  function view(options = {}) {
    const request = pending && pending.expires > Date.now() ? pending : null;
    pending = null;
    const current = read(), day = request?.day || options.day || dayKey(new Date());
    if (!request && recent?.rows.length && !recent.rows.some((row) => dayKey(new Date(row.start)) === day)) recent = null;
    const mode = request?.mode || (modes.includes(options.mode) ? options.mode : current.prefs.mode);
    const first = current.prefs.first < 0 ? options.first === 1 ? 1 : 0 : current.prefs.first;
    const period = range(day, mode, first);
    const dates = intervals(current.items, period);
    for (const row of conflicts(dates)) row.conflict = true;
    return {
      day, mode, revision, color: current.color, prefs: current.prefs, first, ...period,
      items: current.items.map(({ rang, at, ...item }) => item), dates,
      plan: openings(dates, day, current.prefs, Date.now()),
      ...(request?.focusId && { focusId: request.focusId }),
      ...(request?.editId && { editId: request.editId }),
      ...(request?.cancelId && { cancelId: request.cancelId }),
      tasks: !!parts.tasks?.list, linked: !!parts.connections?.has?.('calendar'),
      ...(request?.draft !== undefined && { draft: request.draft }),
    };
  }
  // Every connected calendar keeps its color from week to week: the one it has at its provider, else one that comes from its
  // name and that no other has. The page is told what a calendar is called, and nothing about whose account it is.
  const given = new Map(), keyOf = (item) => JSON.stringify([item.account?.id ?? '', item.calendar || '']);
  function kinds(events, mine) {
    const all = new Map(), names = new Set(), free = colors.filter((c) => c !== mine);
    for (const item of [...events].sort((a, b) => keyOf(a) < keyOf(b) ? -1 : 1)) {
      const key = keyOf(item);
      if (all.has(key)) continue;
      if (!free.includes(given.get(key))) {
        const from = [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % free.length, taken = new Set(given.values());
        given.set(key, [...free.slice(from), ...free.slice(0, from)].find((c) => !taken.has(c)) || free[from]);
      }
      const base = String(item.calendar || PROVIDER[item.account?.provider] || 'Connected calendar').slice(0, 60);
      let name = base;
      for (let n = 2; names.has(name); n++) name = base + ' ' + n;
      names.add(name);
      all.set(key, { name, color: given.get(key), ...(/^#[\da-f]{6}$/i.test(item.color || '') && { tint: item.color }) });
    }
    return all;
  }
  function sources({ day, mode, first, linked, tasks }, active) {
    const { from, to } = range(day, mode, first === 1 ? 1 : 0), result = [], current = read();
    if (tasks) {
      for (const item of parts.tasks?.list?.() || []) {
        if (item.on && !item.done && !item.timer && item.next >= from && item.next < to)
          result.push({ source: 'Task', title: item.title, start: item.next, time: at(new Date(item.next)), color: 'gold' });
      }
    }
    const remote = parts.connections?.calendars;
    if (!linked || !remote || !parts.connections?.has?.('calendar')) return { dates: result };
    const identities = () => JSON.stringify(remote.accounts().map((a) => a.id).sort());
    const ids = identities();
    return remote.list(from, to).then((data) => {
      active(true);
      if (remote !== parts.connections?.calendars || ids !== identities()) throw Error('Recheck your connected calendars.');
      const calendars = kinds(data.events, current.color);
      for (const item of data.events) {
        if (!Number.isFinite(item.start) || item.start >= to || item.end <= from) continue;
        const { name, color, tint } = calendars.get(keyOf(item));
        result.push({ source: name, connected: true, title: String(item.title || 'Busy').slice(0, 180), start: item.start,
          end: Number.isFinite(item.end) ? item.end : item.start + MINUTE,
          time: item.allDay ? '' : at(new Date(item.start)), color, ...(tint && { tint }) });
      }
      return { dates: result, calendars: [...calendars.values()], partial: !!data.failed?.length || Number.isFinite(data.old) };
    }, () => { active(true); return { dates: result, partial: true }; });
  }
  const edge = page(ctx, 'calendar', {
    view, sources,
    save({ revision, item }) { check(revision); save(item); },
    remove({ revision, id }) { check(revision); drop(id); },
    color({ revision, color }) {
      check(revision);
      if (!colors.includes(color)) throw Error('Choose a calendar color.');
      change({ ...read(), color });
    },
    preferences({ revision, prefs }) { check(revision); change({ ...read(), prefs: preferences(prefs) }); },
    clear({ revision }) { check(revision); change({ color: 'blue', items: [], prefs: defaults }, true); },
  }, () => { visit++; recent = null; });

  async function cancel(item, when) {
    const seen = generation, before = revision, opened = visit, expires = Date.now() + 90000;
    if (!ctx.agent?.askApproval) {
      open({ day: item.day, mode: 'day', cancelId: item.id });
      return { answer: 'Confirm the deletion in Calendar. Nothing has been deleted yet.' };
    }
    const reply = await ctx.agent.askApproval('Delete the local calendar event for ' + when + ' and its reminder?', { local: true });
    if (!reply?.yes) return { answer: 'I kept the event.' };
    if (seen !== generation || before !== revision || opened !== visit || Date.now() >= expires ||
        stopped || owner !== account() || !edge.active() ||
        !ctx.home.window()?.isVisible() || !ctx.home.window()?.isFocused())
      return { answer: 'The calendar or window changed. Nothing was deleted.' };
    try { drop(item.id); }
    catch { return { answer: 'I couldn’t delete that event on this PC.' }; }
    open({ day: item.day, mode: 'day' });
    return { answer: 'Deleted the local calendar event and its reminder.' };
  }

  voice(talk, 'calendar', { order: 7.11, match(text, info = {}) {
    if (info.practice) return;
    const connected = !!parts.connections?.has?.('calendar');
    const context = recent && recent.expires > Date.now() && edge.active() && home.window()?.isFocused() ? recent : null;
    const request = command(text, { connected, recent: !!context }), seen = generation, before = revision;
    if (!request) return;
    // The reminder that ends the sentence is read as well, and is no second thing to do.
    const alone = text.replace(/,?(?: and)? remind me (?:an?|\w+|\d+) (?:minutes?|hours?|days?) (?:before|earlier|ahead)(?: it| that)?[.!\s]*$/i, '');
    return { care: 'soon', all: alone !== text && wish(alone).parts.length < 2, run() {
      if (!['typed', 'spoken'].includes(info.direct) || seen !== generation || stopped || owner !== account() || info.wasAsked || ctx.agent?.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.()) return { answer: 'Ask me directly to use Calendar.', voice: '' };
      if (before !== revision || connected !== !!parts.connections?.has?.('calendar') ||
          context && (recent !== context || context.expires <= Date.now() || !edge.active() || !home.window()?.isFocused()))
        return { answer: 'Your calendar changed. Ask me again.' };
      try {
        const current = read(), first = current.prefs.first < 0 ? weekStart : current.prefs.first;
        return respond(request, { current, first, recent: context, now: Date.now(), open, save, cancel,
          remember(value) { recent = value && { ...value, expires: Date.now() + 90000 }; } });
      } catch { return { answer: 'I couldn’t confirm that calendar request on this PC.' }; }
    } };
  } });
  function reset() {
    generation++;
    revision++;
    pending = book = recent = null;
    given.clear();
    clearTimeout(timer);
    for (const notice of notices) notice.close?.();
    notices.clear();
    if (edge.active()) home.tell('calendar', { expired: true });
    edge.close();
    owner = account();
    if (!stopped) arm();
  }
  talk.on?.('account-changed', reset);
  ctx.onSettings?.(() => { if (!stopped && owner !== account()) reset(); });
  ctx.onQuit?.(() => { stopped = true; reset(); });
  timer = setTimeout(arm, 1500);
  timer.unref?.();
  return {
    /** What is in it, for the gaps of a template. */
    items: () => { try { return read().items.map((x) => ({ ...x })); } catch { return []; } },
    list: () => read().items.map(({ id, at }) => ({ id, at, name: 'Calendar event' })),
    drop(id) {
      drop(id);
      if (edge.active()) home.tell('calendar', { refresh: true });
    },
    /** When their day begins and ends, for whoever looks for room in it. */
    hours: () => { try { const { start, end } = read().prefs; return { start, end }; } catch { return null; } },
    /** An event that another part puts in because they asked for it there. Without an alert, whatever it says. @returns its id */
    add(data) {
      const { id } = save({ ...data, id: undefined, alert: null });
      if (edge.active()) home.tell('calendar', { refresh: true });
      return id;
    },
  };
};
