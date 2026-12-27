'use strict';
// Bob's local calendar. A connected calendar or Tasks can be shown alongside
// it by choice, but neither receives a local event, reminder, or edit.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { record, page, voice } = require('../daily/common');
const { forget } = require('../safe-file');
const { dayKey, MINUTE } = require('../tasks/when');
const { event, range, occurrences, reminder, colors, at } = require('../calendar/events');
const { command, entry } = require('../calendar/voice');

module.exports = (ctx) => {
  const { talk, parts, home, settings } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = record({ ...ctx, electron }, 'calendar');
  const file = path.join(ctx.app.getPath('userData'), 'calendar-private.json');
  // This lookup key lives only inside the Windows-encrypted record. Do not
  // keep the API key, give it to the renderer, or make it part of a filename.
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  let owner = account(), generation = 0, revision = 0, book, pending, timer, stopped = false;
  const notices = new Set();
  function read() {
    if (!book) {
      const saved = db.read()[owner];
      book = saved ? { color: saved.color, items: saved.items.map((x) => ({ ...event(x), id: x.id, at: x.at, rang: x.rang || 0 })) } :
        { color: 'blue', items: [] };
    }
    return book;
  }
  function write(value, removing = false) {
    const books = db.read();
    if (value.items.length || value.color !== 'blue') books[owner] = value;
    else delete books[owner];
    if (Object.keys(books).length) db.put(books);
    else db.list().forEach(({ id }) => db.drop(id));
    book = value;
    if (removing) forget(file);
  }
  function change(value, removing = false) {
    write(value, removing);
    revision++;
    arm();
  }
  function save(data, byVoice = false) {
    const current = read(), item = event(data);
    const was = current.items.find((x) => x.id === data.id);
    if (data.id && !was) throw Error('This event changed. Open it again.');
    if (byVoice && current.items.some((x) => x.day === item.day && x.time === item.time &&
      x.title.toLowerCase() === item.title.toLowerCase() && x.repeat === item.repeat)) return false;
    const saved = { ...item, id: was?.id || randomUUID(), at: Date.now(), rang: was?.rang || 0 };
    if (was && (was.day !== item.day || was.time !== item.time || was.alert !== item.alert)) saved.rang = 0;
    change({ ...current, items: [...current.items.filter((x) => x !== was), saved] });
    return true;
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
    const mode = request?.mode || (['month', 'week', 'agenda'].includes(options.mode) ? options.mode : 'month');
    const period = range(day, mode, options.first === 1 ? 1 : 0);
    return {
      day, mode, revision, color: current.color, ...period,
      items: current.items.map(({ rang, at, ...item }) => item), dates: occurrences(current.items, period),
      tasks: !!parts.tasks?.list, linked: !!parts.connections?.has?.('calendar'),
      ...(request?.draft !== undefined && { draft: request.draft }),
    };
  }
  function sources({ day, mode, first, linked, tasks }, active) {
    const { from, to } = range(day, mode, first === 1 ? 1 : 0), result = [];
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
      for (const item of data.events) {
        if (!Number.isFinite(item.start) || item.start >= to || item.end <= from) continue;
        result.push({ source: 'Connected', title: String(item.title || 'Busy').slice(0, 180), start: Math.max(from, item.start),
          time: item.allDay ? '' : at(new Date(item.start)), color: 'rose' });
      }
      return { dates: result, partial: !!data.failed?.length || Number.isFinite(data.old) };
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
    clear({ revision }) { check(revision); change({ color: 'blue', items: [] }, true); },
  });

  voice(talk, 'calendar', { order: 7.11, match(text, info = {}) {
    if (info.practice) return;
    const request = command(text), seen = generation;
    if (!request) return;
    return { care: 'soon', run() {
      if (!['typed', 'spoken'].includes(info.direct) || seen !== generation || info.wasAsked || ctx.agent?.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.()) return { answer: 'Ask me directly to use Calendar.', voice: '' };
      if (!Object.hasOwn(request, 'words')) { open(request); return { answer: 'Here’s your calendar.' }; }
      let item;
      try { item = entry(request.words, Date.now(), read().color); } catch {}
      if (!item) {
        open({ draft: request.words.slice(0, 180) });
        return { answer: 'Check the event and date in Calendar. Nothing was saved.' };
      }
      let added;
      try { added = save(item, true); }
      catch { return { answer: 'I couldn’t save that event on this PC.' }; }
      open({ day: item.day });
      return { answer: added ? 'Added to your calendar on this PC.' : 'That event is already on your local calendar.' };
    } };
  } });
  function reset() {
    generation++;
    revision++;
    pending = book = null;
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
    list: () => read().items.map(({ id, at }) => ({ id, at, name: 'Calendar event' })),
    drop(id) {
      drop(id);
      if (edge.active()) home.tell('calendar', { refresh: true });
    },
  };
};
