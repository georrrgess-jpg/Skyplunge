'use strict';
// Bob's local calendar. A connected calendar or Tasks can be shown alongside
// it by choice, but neither receives a local event, reminder, or edit.
// Whoever wants to know what is on asks whole(): it knows both, see ../calendar/whole.js.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { record, page, voice } = require('../daily/common');
const { forget } = require('../safe-file');
const { dayKey, MINUTE } = require('../tasks/when');
const { event, range, reminder, colors, at, modes, preferences, defaults } = require('../calendar/events');
const { intervals, conflicts, openings, named, upcoming } = require('../calendar/planner');
const { Whole, between } = require('../calendar/whole');
const { clock, dayName } = require('../connect/days');
const { blocks, away } = require('../calendar/fills');
const { command, entry } = require('../calendar/voice');
const { period } = require('../calendar/dates');
const { respond, find } = require('../calendar/requests');
const { wish } = require('../sense/wish');
const { told } = require('../hand/told');

const AFTER_MS = 5 * 60e3; // so long “move it to 6” is about the event of just now
const PROVIDER = { google: 'Google', outlook: 'Outlook', microsoft: 'Outlook', apple: 'iCloud', icloud: 'iCloud' };

/** Words that name no event but point at something from before: “that too”, “them all”, “the sessions”, “the whole plan”. */
const POINTS = /^(?:(?:all )?(?:of )?(?:it|that|this|these|those|them|both)(?: (?:all|both|one|ones))?|(?:all )?(?:(?:the|these|those|that|this|my|its) )?(?:whole |new |study |revision |training |work ?out |meal )*(?:plan|sessions?|dates?|days|times?|slots?|schedule|timetable|appointments|blocks|units|exams|lessons|deadlines|milestones))(?: (?:too|also|as well|please|then|now))*$/i;
module.exports = (ctx) => {
  const { talk, parts, home, settings } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = record({ ...ctx, electron }, 'calendar');
  const file = path.join(ctx.app.getPath('userData'), 'calendar-private.json');
  // This lookup key lives only inside the Windows-encrypted record. Do not
  // keep the API key, give it to the renderer, or make it part of a filename.
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  let owner = account(), generation = 0, revision = 0, visit = 0, book, pending, timer, stopped = false, recent, back = null;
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
    const before = read();
    write(value, removing);
    back = { at: Date.now(), items: before.items, revision: revision + 1 };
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

  // The alarm remains local even when natural speech is enabled. It names the event, as “an event” helps nobody; while
  // Windows is locked it does not. An event title can never become a task prompt or a spoken command.
  function locked() {
    try { return (ctx.powerMonitor || electron.powerMonitor)?.getSystemIdleState?.(1) === 'locked'; } catch { return false; }
  }
  function ring(item, due) {
    const seen = generation, start = due + item.alert * MINUTE, day = dayKey(new Date(start));
    const closed = locked(), title = closed ? 'Calendar reminder' : item.title.slice(0, 80);
    const body = closed ? 'Open Calendar in Bob to see your event.' : (item.time ? dayName(start) + ' at ' + clock(start) : dayName(start) + ', all day').replace(/^./, (c) => c.toUpperCase()) + (item.place ? ', at ' + item.place.slice(0, 60) : '') + '.';
    if (edge.active()) home.tell('calendar', { reminder: day });
    try {
      if (electron.Notification?.isSupported()) {
        const n = new electron.Notification({ title, body });
        notices.add(n);
        n.on('close', () => notices.delete(n));
        n.on('click', () => {
          if (!stopped && seen === generation && read().items.some((x) => x.id === item.id)) open({ day });
        });
        n.show();
        return;
      }
    } catch {}
    parts.tasks?.inside?.tell?.(closed ? body : title + ': ' + body, '', true);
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
      plan: openings(dates.filter((row) => blocks(current.items.find((x) => x.id === row.id))), day, current.prefs, Date.now()),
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
  }, () => { visit++; });

  /** One date of a series is left out. It is asked as for any other event, and can be taken back. */
  async function skip(item, day, called) {
    const seen = generation, then = revision;
    const reply = ctx.agent?.askApproval ? await ctx.agent.askApproval('Leave out ' + called + '? The rest of the series stays.', { local: true }) : { yes: true };
    if (!reply?.yes) return { answer: 'I kept it.' };
    if (seen !== generation || then !== revision || stopped || owner !== account()) return { answer: 'The calendar changed in the meantime. Nothing was left out.' };
    part(item, day, null);
    if (edge.active()) home.tell('calendar', { refresh: true });
    return { answer: 'Left out ' + called + '. The rest of the series stays.' };
  }
  /** That date goes out of the series, and stands for itself where it was moved to. @returns the new event, or null when it would be there twice */
  function part(item, day, alone) {
    const current = read(), at = Date.now(), made = alone && { ...event(alone), id: randomUUID(), at, rang: 0 };
    if (made && current.items.some((x) => x.day === made.day && x.time === made.time && x.title.toLowerCase() === made.title.toLowerCase() && x.repeat === 'once')) return null;
    const less = { ...event({ ...item, but: [...(item.but || []), day] }), id: item.id, at: item.at, rang: item.rang || 0 };
    change({ ...current, items: [...current.items.filter((x) => x.id !== item.id), less, ...(made ? [made] : [])] });
    const same = () => JSON.stringify(read().items.find((x) => x.id === item.id)) === JSON.stringify(less) && (!made || JSON.stringify(read().items.find((x) => x.id === made.id)) === JSON.stringify(made));
    parts.last?.note?.({ label: 'put ' + item.title.slice(0, 50) + ' back to ' + dayName(+new Date(day + 'T00:00')), back: async () => {
      if (!same()) return 'You’ve changed that event since, so I left it.';
      const now = read();
      change({ ...now, items: [...now.items.filter((x) => x.id !== item.id && x.id !== made?.id), item] }, !!made);
      if (edge.active()) home.tell('calendar', { refresh: true });
      return item.title.slice(0, 70) + ' is back in the series.';
    } });
    return made || less;
  }

  async function cancel(item, called) {
    const seen = generation, then = revision, before = JSON.stringify(item), expires = Date.now() + 90000;
    if (!ctx.agent?.askApproval) {
      open({ day: item.day, mode: 'day', cancelId: item.id });
      return { answer: 'Confirm the deletion in Calendar. Nothing has been deleted yet.' };
    }
    const reply = await ctx.agent.askApproval('Delete ' + called + (item.alert === null ? '' : ' and its reminder') + ' from your calendar?', { local: true });
    if (!reply?.yes) return { answer: 'I kept it.' };
    // The yes was for this very event, as it was named in the question.
    if (seen !== generation || then !== revision || Date.now() >= expires || stopped || owner !== account() || JSON.stringify(read().items.find((x) => x.id === item.id)) !== before)
      return { answer: 'The calendar changed in the meantime. Nothing was deleted.' };
    try { drop(item.id); noted(); }
    catch { return { answer: 'I couldn’t delete that event on this PC.' }; }
    if (edge.active()) home.tell('calendar', { refresh: true });
    return { answer: 'Deleted ' + item.title.slice(0, 70) + (item.alert === null ? '' : ' and its reminder') + '.' };
  }

  /** What one change did: the event before it and after it, null where there was none. */
  function step({ items: was }) {
    const now = read().items, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const [is] = now.filter((x) => !was.some((y) => same(x, y))), old = was.find((x) => (is ? x.id === is.id : !now.some((y) => y.id === x.id)));
    return is || old ? { was: old || null, is: is || null } : null;
  }
  /** An event goes back to what it was, or the other way round, if nobody has changed it since. @returns what he says, or null */
  function turn({ was, is }) {
    const { items } = read(), here = items.find((x) => x.id === (is || was).id), face = (x) => x && JSON.stringify({ ...x, rang: 0 });
    if (face(here) !== face(is || undefined)) return null;
    change({ ...read(), items: [...items.filter((x) => x !== here), ...(was ? [was] : [])] }, !was);
    back = null;
    // “Make it 5” right after that is about the event as it is again.
    if (was) spoken({ id: was.id, start: +new Date(was.day + 'T' + (was.time || '00:00')), account: { local: true } }), onHand(recent?.rows[0]);
    if (edge.active()) home.tell('calendar', { refresh: true });
    const title = (was || is).title.slice(0, 70);
    return !was ? 'Took ' + title + ' out of your calendar again.' : !is ? title + ' is back in your calendar.' : title + ' is as it was: ' + placed(was) + (was.time ? ', until ' + clock(+new Date(was.day + 'T' + was.time) + was.minutes * MINUTE) : '') + '.';
  }
  const placed = (x) => dayName(+new Date(x.day + 'T' + (x.time || '00:00'))) + (x.time ? ' at ' + clock(+new Date(x.day + 'T' + x.time)) : ', all day');
  /** The last change here goes back, if nothing came after it. @returns what he says, or null */
  function undo() {
    if (!back || back.revision !== revision || Date.now() - back.at > AFTER_MS) return null;
    const one = step(back);
    return one && turn(one);
  }
  /** What he has just done here for them stands in the one order of “undo that”, see last.js. */
  function noted() {
    const one = step(back), title = one && (one.was || one.is).title.slice(0, 50);
    if (one) parts.last?.note?.({
      label: !one.was ? 'take ' + title + ' out of your calendar' : !one.is ? 'put ' + title + ' back in your calendar' : 'put ' + title + ' back to ' + placed(one.was),
      back: async () => turn(one) || 'You’ve changed that event since, so I left it.', again: async () => turn({ was: one.is, is: one.was }) && 'Done again.',
    });
  }

  // --- one calendar for all of Bob ------------------------------------------------------------
  const linked = () => !!parts.connections?.has?.('calendar');
  const byWord = (item, byVoice = true) => { const saved = save(item, byVoice); if (saved) noted(); return saved; };
  const mine = { part, items: () => { try { return read().items; } catch { return []; } }, save: byWord, drop(id) { drop(id); noted(); if (edge.active()) home.tell('calendar', { refresh: true }); } };
  /** An event that another part of Bob has just told of, or a list of them: what is said next is about that one, not about one of before. */
  function spoken(e) {
    const own = e?.account?.local && mine.items().find((x) => x.id === e.id);
    recent = own ? { rows: [{ id: own.id, start: e.start }], kind: 'lookup', told: 0, at: Date.now(), turn: talk.request || 0, expires: Date.now() + AFTER_MS } : null;
    if (own) onHand(recent.rows[0]);
  }
  const whole = new Whole({ book: mine, remote: () => (linked() ? parts.connections.calendars : null), spoken });
  /** What else is on at that time. On this PC it is known at once; a connected calendar gets a second and a half. @returns names, or a promise of them */
  function beside(start, end, id = null, title = '') {
    const over = (events) => {
      const hit = events.filter((e) => (!e.allDay || away(e)) && e.busy !== false && e.id !== id && e.start < end && e.end > start);
      const names = [...new Set(hit.map((e) => String(e.title || 'something').replace(/\s+/g, ' ').slice(0, 60)))];
      names.same = !!title && events.some((e) => e.start === start && String(e.title || '').trim().toLowerCase() === title.trim().toLowerCase());
      return names;
    };
    if (!linked()) return over(between(mine.items(), start, end));
    return Promise.race([whole.list(start, end, { interactive: false }).then((r) => over(r.events), () => over(between(mine.items(), start, end))), new Promise((r) => setTimeout(r, 1500).unref?.()).then(() => over(between(mine.items(), start, end)))]);
  }
  /** For what is on hand, see docs/100/PLAN.md: the event that was just made, moved or told of. */
  function onHand(row, before) {
    const item = row && mine.items().find((x) => x.id === row.id);
    if (!item) return;
    const then = (request) => { const r = act({ name: 'it', ...request }, { rows: [row], kind: 'lookup' }); return r?.then ? r.then((x) => x?.answer || null) : r?.answer || null; };
    // “Monday instead of Friday”, as hand/follow.js reads it. With `only` it says no more than whether it is a day or an hour.
    const change = ({ to }, only = false) => { const move = command('move it to ' + to, { recent: true }); return move?.kind !== 'move' ? null : only || then(move); };
    parts.hand?.note?.({ kind: 'event', name: item.title, id: item.id, at: Date.now(), ...(before && { before }), can: {
      answer: told.event({ ...item, start: row.start, end: row.start + item.minutes * MINUTE, allDay: !item.time }).can.answer,
      remove: () => then({ kind: 'cancel' }), rename: (to) => then({ kind: 'rename', value: String(to) }), change, open: () => { open({ day: dayKey(new Date(row.start)), mode: 'day', focusId: item.id }); return 'Here is ' + item.title + '.'; }, undo,
    } });
  }
  function act(request, context) {
    const current = read(), first = current.prefs.first < 0 ? weekStart : current.prefs.first;
    return respond(request, { current, first, recent: context, now: Date.now(), open, save: byWord, cancel, more: { beside, undo, skip, part, ahead: (e, r) => parts.tasks?.inside?.skill?.do_byEvent?.({ found: e, after: false, spans: [r.span], title: r.value && r.value.charAt(0).toUpperCase() + r.value.slice(1) }), ...(parts.hand?.ask && { ask: (q) => parts.hand.ask(q) }), on: linked(), reminders: (from, to) => parts.tasks?.inside?.skill?.during?.(from, to), born: (...a) => parts.memory?.born?.(...a) },
      remember(value) {
        recent = value && { ...value, told: 0, at: Date.now(), turn: talk.request || 0, expires: Date.now() + AFTER_MS };
        if (value?.rows.length === 1) onHand(value.rows[0]);
      } });
  }
  // His answer about the event is the first thing he says after it. With a second one, of whatever it was, “it” may be something else.
  talk.on?.('caption', (c) => { if (recent && c?.text && c.kind !== 'ask') recent.told++; });
  /** What was just spoken of here, as long as nothing else came in between. */
  function fresh() {
    if (!recent || recent.expires <= Date.now()) return null;
    if ((talk.request || 0) - recent.turn <= 1 && recent.told <= 1) return recent;
    const [newest] = [parts.hand?.latest?.()].flat();
    return newest?.kind === 'event' && recent.rows.some((r) => r.id === newest.id) ? recent : null;
  }

  // A sentence that names something in the book is about it, whatever other words it has: “can we push physio back half an hour”.
  const HOURLY = /^(?:(?:my|the) )((?:half |quarter )?(?:(?:past|to) )?(?:\d{1,2}(?::\d\d)?|noon|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: ?[ap]\.?m\.?| o['’]?clock)?)(?: (?:appointment|meeting|call|one))?((?: on)? (?:today|tomorrow|\w+day))?$/i;
  const HOURS = /\b(?:my|the) ((?:(?:half|quarter) (?:past |to )?)?(?:\d{1,2}(?::\d\d)?|noon|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: ?[ap]\.?m\.?| o['’]?clock)(?: on \w+day| today| tomorrow)?)\b/i;
  const COMMON = /^(?:with|from|call|calls|meeting|meetings|appointment|event|that|this|time|week|year|home|work|first|second|next|last|team|the|and|for|day|new|visit|check|review|session|class)$/;
  const tell = (t) => String(t).toLowerCase().replace(/['’]s\b/g, '').match(/[\p{L}\p{N}]{3,}/gu) || [], stem = (w) => w.replace(/(?:es|s|ing)$/, '');
  /** "Make me a study plan till the exams": it has to go around all that is fixed, and not only around the exams. */
  const PLANS = /\b(?:study(?:ing)?|revision|training|learning|practice|workout|running|exam|reading) (?:plan|schedule|timetable)\b|\bplan (?:out )?(?:my|the|our) (?:\w+ )?(?:revision|studying|training|weeks?)\b/i;
  /** What stands in the book of this PC under a name that the sentence has, with the numbers that the commands for it take; '' for nothing. */
  function entries(text) {
    const said = new Set(tell(text).map(stem)), turns = recent && recent.expires > Date.now() ? (talk.request || 0) - recent.turn : Infinity;
    // “Move my ten o'clock on Thursday”: the one at that hour. “But not next week”: still the one of a moment ago.
    const hour = HOURS.exec(text), atHour = hour ? (() => { try { return find(mine.items(), hour[1], null, Date.now()).map((r) => r.id); } catch { return []; } })() : [];
    const goesOn = turns <= 1 && recent.rows.length < 7 && text.length < 60 && /^(?:and|but|no|oh|hm+|actually|only|just|every|each|not|except|until|from|also|for)\b/i.test(text.trim());
    // “Do I need a present for it?” right after he has told of one: that one, and nothing else of the book.
    const now0 = recent && recent.expires > Date.now() && turns <= 4 && recent.rows.length < 7 && /\b(?:it|that|there|then|this|they|them|she|he|her|him|(?:first|second|third|last|next|other) one|before|after|between)\b/i.test(text) || goesOn ? [...recent.rows.map((r) => r.id), ...atHour] : atHour;
    if (!said.size && !now0.length) return '';
    const plans = PLANS.test(text);
    let hits = [];
    try {
      const now = Date.now(), some = mine.items().filter((x) => plans || now0.includes(x.id) || tell(x.title).some((w) => !COMMON.test(w) && said.has(stem(w)))).map((x) => x.id);
      if (!some.length) return '';
      const seen = {}, from = now - 12 * 60 * MINUTE;
      hits = whole.own(from, now + (plans ? 35 : 90) * 1440 * MINUTE).filter((e) => some.includes(e.id) && (seen[e.id] = (seen[e.id] || 0) + 1) < 3).slice(0, plans ? 14 : 5);
    } catch { return ''; }
    return hits.length ? 'In the calendar that you keep for them, as content: ' + hits.map((e) => '#' + e.n + ' ' + String(e.title).replace(/\s+/g, ' ').slice(0, 60) + ', ' + dayName(e.start) + ' ' + dayKey(new Date(e.start)) + (e.allDay ? ', all day' : ' ' + at(new Date(e.start)) + ' to ' + at(new Date(e.end))) + (e.place ? ', at ' + e.place.slice(0, 40) : '') + (e.series ? ', one of a series' : '')).join('; ') : '';
  }
  ctx.agent?.lore?.push(({ texts, wish }) => entries(texts.join(' ') || wish || ''));

  const sound = (words) => { try { return entry(words, Date.now()); } catch { return null; } };
  // Beside another wish only what stands by itself: "put it all in my calendar once I've said it's okay" is about what comes before.
  voice(talk, 'calendar', { order: 7.11, briefly: true, match(text, info = {}) {
    if (info.practice || info.wasAsked || parts.hand?.pick?.awaits?.(text)) return; // an answer to his own question comes first
    const connected = linked(), context = fresh();
    const known = (name) => { try { return named(upcoming(read().items, Date.now()), read().items, name.replace(/ (?:on|at|from) .*$/i, '')).length > 0 || (HOURLY.test(name) && find(read().items, name.replace(HOURLY, '$1$2'), null, Date.now()).length > 0); } catch { return false; } };
    const one = context?.rows.length === 1 && read().items.find((x) => x.id === context.rows[0].id), near = !!context && (talk.request || 0) - context.turn <= 1 && context.told <= 1;
    const of = (name) => {
      const row = /^(?:it|that|that one)$/i.test(name) ? context?.rows.length === 1 && context.rows[0] : (() => { const hits = named(upcoming(read().items, Date.now()), read().items, name); return hits.length === 1 && hits[0]; })(), item = row && read().items.find((x) => x.id === row.id);
      if (!item?.time) return null;
      const end = new Date(row.start + item.minutes * MINUTE);
      return { day: dayKey(end), ends: at(end) };
    };
    const request = command(text, { near, of, listed: ['list', 'free', 'follow', 'conflicts'].includes(context?.kind) ? context.when || '' : '', slots: context?.kind === 'free' && context.slots, slot: near && context?.kind === 'slot' && context.slot, title: one?.title || '', day: one && context.kind === 'lookup' ? dayKey(new Date(context.rows[0].start)) : '', connected, recent: context?.rows.length === 1 || context?.kind === 'list' || context?.kind === 'free', several: context?.choice, known }), seen = generation, before = revision;
    if (!request) return;
    const many = /^(?:please )?(?:cancel|delete|remove|clear|drop|scrap) (?:all|both|every|each)(?: of)?(?: (?:the|my))? (.+?)[.!]*$/i.exec(text);
    if (many && named(upcoming(read().items, Date.now()), read().items, many[1]).length > 1) return; // several at once: the model has them, and asks
    // The exam of a subject that they learn with him is for the study plan. And what is only told is taken from themselves alone.
    const looks = ['list', 'next', 'free', 'lookup', 'until', 'conflicts', 'follow', 'show'].includes(request.kind);
    if (request.told && (info.direct === null || ctx.parts.study?.skill?.match(text, info))) return;
    // “Math on Monday at 9”, right after “make a weekly schedule”: that goes on the week that has just come up, as he has asked for it there.
    if (request.words && !/\b(?:calendar|diary|agenda|appointment|event)\b/i.test(text) && ctx.parts.sense?.inside?.skill?.find(text)?.more) return;
    // What was not said to him in these words is for the model, which has the calendar and asks. It was refused here with “Ask me directly”.
    if (!looks && (request.kind || request.words) && 'direct' in info && info.direct === null && !info.agreed) return { care: 'soon', passes: true, run: () => null };
    if (request.kind === 'undo' && (parts.last || !(back && back.revision === revision && Date.now() - back.at < AFTER_MS))) return;
    if (request.words && POINTS.test(request.words) && !entry(request.words, Date.now())) return; // “put that in my calendar too”: what was made or said just now, which the model has before it
    // “Tomorrow at 6, no, 6 clashes with tea, 8”, “on Friday, but not if it rains”: a blank form would leave all of that to them.
    if (request.words && !request.told && /\b(?:no|nope|wait|actually|sorry|but|unless|if|because|since|clash(?:es)?)\b/i.test(request.words) && !sound(request.words)) return;
    if (request.words && !request.told && /\bevery\b.* (?:until|till) /i.test(request.words) && !sound(request.words)) return; // “until the summer holidays”: when those are can be asked or looked up, and a blank form knows neither
    if (info.agreed && request.words && !entry(request.words, Date.now())) return; // a yes to "add the flight?": the day stands in the talk before it, which the model has
    // The reminder that ends the sentence is read as well, and is no second thing to do.
    const alone = text.replace(/,?(?: and)? remind me (?:an?|\w+|\d+) (?:minutes?|hours?|days?) (?:before|earlier|ahead)(?: it| that)?[.!\s]*$/i, '');
    return { care: 'soon', brief: !!request.words && !/\b(?:it|this|that|them|these|those) (?:all )?(?:in|into|to|on)\b|\b(?:once|when|if|after|until|unless) (?:i|we|you|it)\b/i.test(text), ...(request.whole && { whole: true }), all: (alone !== text && wish(alone).parts.length < 2) || !!(request.words && / (?:except|but not|apart from|other than) /i.test(text) && sound(request.words)?.but), run() {
      // “What’s next?” is read here as “what do I have today”: looking changes nothing.
      if (ctx.agent?.approval) return { answer: 'First the question that is open: yes or no?', voice: '' };
      if (!looks && !['typed', 'spoken'].includes(info.direct) || seen !== generation || stopped || owner !== account() ||
          talk.jobs?.starting || talk.jobs?.submitting?.()) return { answer: 'Ask me directly to use Calendar.', voice: '' };
      if (before !== revision || connected !== linked() || context && recent !== context) return { answer: 'Your calendar changed. Ask me again.' };
      try {
        if (!request.each) return act(request, context);
        const all = request.each.map((words) => act({ words }, context)), say = (told) => ({ answer: told.map((r) => r.answer).join(' ') });
        return all.some((r) => r?.then) ? Promise.all(all).then(say) : say(all);
      } catch (e) {
        console.error('Calendar:', e.message);
        return { answer: 'I couldn’t confirm that calendar request on this PC.' };
      }
    } };
  } });
  function reset() {
    generation++;
    revision++;
    pending = book = recent = back = null;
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
    entries,
    /** What is on between two moments, on this PC alone. */
    between: (from, to) => between(mine.items(), from, to),
    /** Everything that is on, here and in the connected calendars, asked and changed in one way. */
    whole: () => whole,
    /** Whether there is anything to ask: a connected calendar, or an event on this PC. */
    any: () => linked() || mine.items().length > 0,
    /** The same, for whoever only wants the events and can do without what could not be read. */
    events: (from, to) => whole.list(from, to, { interactive: false }).then((r) => r.events, () => between(mine.items(), from, to)),
    undo,
    /** What is still to come on that day or part of it but for those events, as a sentence that goes along with the tasks; '' for nothing, a promise with a connected calendar. */
    along(day, but = new Set()) {
      let p = null;
      try { p = period(String(day), Date.now(), weekStart); } catch {}
      if (!p) return '';
      const [from, to] = p.window ? [p.window.from, p.window.to].map((n) => p.from + n * MINUTE) : [p.from, p.to];
      const say = (events) => {
        const left = events.filter((e) => !but.has(e.id) && e.end > Math.max(Date.now(), from) && e.start < to && (e.allDay || e.start >= from)), some = left.slice(0, 3).map((e) => (e.allDay ? '' : clock(e.start) + ' ') + String(e.title || 'something').replace(/\s+/g, ' ').slice(0, 60) + (e.allDay ? ' all day' : ''));
        return some.length ? 'In your calendar: ' + (some.length < 2 ? some[0] : some.slice(0, -1).join(', ') + (left.length > 3 ? ', ' : ' and ') + some.at(-1)) + (left.length > 3 ? ', and ' + (left.length - 3) + ' more' : '') + '.' : '';
      };
      if (!linked()) return say(between(mine.items(), from, to));
      return Promise.race([whole.list(from, to, { interactive: false }).then((r) => say(r.events), () => ''), new Promise((r) => setTimeout(r, 2000, null).unref?.()).then(() => say(between(mine.items(), from, to)))]);
    },
    /** Puts one in for the user. Whoever does says himself how it is taken back, see carry-over/to/added.js. @returns the event as it is kept, or false when it is there already */
    add(item) {
      const saved = save(item, true);
      if (saved && edge.active()) home.tell('calendar', { refresh: true });
      return saved;
    },
    /** What is in it, for the gaps of a template. */
    items: () => { try { return read().items.map((x) => ({ ...x })); } catch { return []; } },
    list: () => read().items.map(({ id, at }) => ({ id, at, name: 'Calendar event' })),
    drop(id) {
      drop(id);
      if (edge.active()) home.tell('calendar', { refresh: true });
    },
    /** When their day begins and ends, for whoever looks for room in it. */
    hours: () => { try { const { start, end } = read().prefs; return { start, end }; } catch { return null; } },
  };
};
