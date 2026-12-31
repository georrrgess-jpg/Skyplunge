'use strict';
// The start page of Bob's window and his introduction: what matters now, what was spent
// today, and things to try that run when clicked. It also gives the answers on his bar
// their buttons, such as "Open" and "Undo".
//
// Any caption may bring buttons of its own:
//   talk.emit('caption', { kind: 'done', text, acts: [{ label: 'Open', send: 'island:open', data: path, said: 'Opened' }] })
// `send` and `data` go to the main process when it is pressed: 'island:open' (a file or an https page),
// 'island:show' (its folder), 'island:copy' (text), 'island:home' (a page of the window), 'island:undo' (the id of a job),
// or a channel that the part itself listens to with ctx.listen. With `said` the button stays and says that for a moment.
// { kind: 'acts', acts } adds buttons to the answer that is there already.
const path = require('path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { read, writeSync } = require('../safe-file');
const { CREDIT, checkKey } = require('../openai');
const { needs, agenda, headline, ideas } = require('../day');
const { Lately } = require('../daily/lately');
const { panelAction } = require('../placing/panel');
const { seek } = require('../seek');
const { isQuestion, smallTalk, weatherQuestion, sums } = require('../quick');
const { facts } = require('../facts');

const KEEP_DAYS = 62;
const SLOW_MS = 250; // as long as the start page waits for another page
const FRESH_CALENDAR_MS = 5 * 60e3;
const FRESH_MS = 6000; // a file and the sentence about it belong together for this long
const dayKey = (at = Date.now()) => new Date(at).toLocaleDateString('sv'); // 2026-12-22, by the user's own clock
const dollars = (usd) => (usd < 0.995 ? `${Math.round(usd * 100)} cents` : `$${usd.toFixed(2)}`);

/** What was spent on each day, and what it went on. The session only counts up from when Bob was woken. */
class Purse {
  constructor(file) {
    this.file = file;
    this.last = 0;
    this.saved = { days: {}, kinds: {}, full: '', hidden: [] };
    try {
      const { days, kinds, full, hidden } = read(file) || {};
      this.saved = { kinds: kinds && typeof kinds === 'object' ? kinds : {}, full: String(full || ''), days: Object.fromEntries(Object.entries(days || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v > 0)), hidden: Array.isArray(hidden) ? hidden : [] };
    } catch {}
  }

  /** @param usd what the session has cost so far; 0 when a new one begins */
  count(usd, at = Date.now()) {
    const more = usd - this.last;
    this.last = usd;
    this.add(more, at);
  }

  add(more, at = Date.now()) {
    if (!(more > 0)) return;
    const { days } = this.saved, key = dayKey(at);
    days[key] = (days[key] || 0) + more;
    for (const old of Object.keys(days).sort().slice(0, -KEEP_DAYS)) delete days[old];
    this.soon();
  }

  /** @param kind what it went on, see Session.addCost */
  note(kind, usd, at = Date.now()) {
    if (!(usd > 0)) return;
    const today = dayKey(at), day = this.saved.kinds[today] || {};
    const all = { ...this.saved.kinds, [today]: { ...day, [kind]: (day[kind] || 0) + usd } };
    this.saved.kinds = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-KEEP_DAYS));
    this.soon();
  }

  soon() {
    this.timer ||= setTimeout(() => this.save(), 4000);
    this.timer.unref?.();
  }

  /** What it went on, the most first. @param n in how many days up to today, or 'month' */
  where(n = 7, at = Date.now()) {
    const today = dayKey(at), noon = new Date(at).setHours(12, 0, 0, 0), sum = {};
    const first = n === 'month' ? `${today.slice(0, 7)}-01` : dayKey(new Date(noon).setDate(new Date(noon).getDate() + 1 - n));
    for (const [day, kinds] of Object.entries(this.saved.kinds)) {
      if (day < first || day > today) continue;
      for (const [k, usd] of Object.entries(kinds || {})) if (usd > 0) sum[k] = (sum[k] || 0) + usd;
    }
    return Object.entries(sum).map(([kind, usd]) => ({ kind, usd })).sort((a, b) => b.usd - a.usd);
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, JSON.stringify(this.saved));
    } catch (e) {
      console.error('Could not note what was spent:', e.message);
    }
  }

  view(at = Date.now()) {
    const { days } = this.saved, month = dayKey(at).slice(0, 7);
    return { today: days[dayKey(at)] || 0, month: Object.entries(days).reduce((sum, [k, v]) => sum + (k.startsWith(month) ? v : 0), 0) };
  }
}

/** The seven days up to today, by the user's own clock: what was spent on each, and how many jobs were done when that is known. */
function week(days, jobs = null, at = Date.now()) {
  const done = {};
  for (const j of jobs || []) if (!j.running) done[dayKey(j.at)] = (done[dayKey(j.at)] || 0) + 1;
  return Array.from({ length: 7 }, (_, i) => {
    const noon = new Date(at).setHours(12, 0, 0, 0), day = dayKey(new Date(noon).setDate(new Date(noon).getDate() - 6 + i));
    return { day, usd: days[day] || 0, jobs: jobs && (done[day] || 0) };
  });
}

const own = ({ id, title, kind, when, next, repeats, by }) => ({ id, title, kind, when, next, repeats, ...(by && { by }) });
/** Today's tasks in the order they come up: what is going on, then what has a time today. One without a date is not for
 *  today: the list of tasks says so too, and Start must not count it otherwise. */
function today(tasks, at = Date.now()) {
  const end = new Date(at).setHours(24, 0, 0, 0), here = dayKey(new Date(at)); // a step of a goal has only the day by which it is good
  return tasks
    .filter((t) => t.on && !t.done && (t.live || (t.next && t.next < end) || t.kind === 'timer' || (t.by && t.by <= here)))
    .sort((a, b) => !!b.live - !!a.live || (a.next || Infinity) - (b.next || Infinity))
    .map(own);
}
/** What is only to be done some time, as it stands in the list. */
const undated = (tasks) => tasks.filter((t) => t.on && !t.done && !t.live && !t.next && !t.when && t.kind === 'todo' && !t.by).map(own);
/** Timers are gone once they have rung, so nobody counts them. */
const counted = (tasks) => tasks.filter((t) => t.kind !== 'timer');

/** Is anything there yet? Pages answer in their own shapes: a list, or an object with lists in it. */
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.values(v).some((x) => Array.isArray(x) && x.length > 0));

module.exports = (ctx, { check = checkKey } = {}) => {
  const { app, agent, talk, settings, home, shell, clipboard, windows, send, listen } = ctx;
  const purse = new Purse(path.join(app.getPath('userData'), 'spent.json'));
  const used = new Lately(path.join(app.getPath('userData'), 'pages.json'), () => settings.get('keepUndo') !== 0);
  const toBar = (channel, data) => send(windows().island, channel, data);
  async function ask(page, name, data) {
    try { return await home.ask(page, name, data); } catch { return undefined; }
  }

  // --- what is going on, for the window ----------------------------------------------------
  let state = { state: 'off', detail: '' }, soon = null;
  /** Something on the start page may have changed. Several things at once are one. */
  const changed = () => {
    if (!home.window() || soon) return;
    soon = setTimeout(() => ((soon = null), home.tell('start', {})), 250);
  };
  // Refreshes from the calendar, progress and page entry often overlap. Share
  // the work, including its deadline. A hung page must not hold up the rest.
  const reads = new Map();
  const windowId = () => {
    const win = home.window();
    return win && !win.isDestroyed?.() ? win.id : null;
  };
  function resetReads() {
    for (const read of reads.values()) read.cancel();
    reads.clear();
  }
  function quick(page, name, data) {
    const key = `${page}.${name}`;
    const win = windowId(), last = reads.get(key);
    if (last && last.win === win && Date.now() < last.until) {
      if (last.ready) reads.delete(key);
      return last.promise;
    }
    last?.cancel();
    const read = { win, until: Date.now() + 8000 };
    reads.set(key, read);
    read.promise = new Promise((resolve) => {
      let late = false;
      const timer = setTimeout(() => { late = true; resolve(); }, SLOW_MS);
      read.cancel = () => { clearTimeout(timer); clearTimeout(read.expire); resolve(); };
      ask(page, name, data).then((value) => {
        clearTimeout(timer);
        if (reads.get(key) !== read) return;
        if (windowId() !== win) value = undefined;
        // Deliver a slow result once, only to this window. Never keep a
        // previous history or account listing around for the next visit.
        if (late && value != null && !['history', 'connections'].includes(page)) {
          read.ready = true;
          read.promise = Promise.resolve(value);
          read.until = Date.now() + 1500;
          read.expire = setTimeout(() => { if (reads.get(key) === read) reads.delete(key); }, 1500);
          read.expire.unref?.();
          changed();
        } else reads.delete(key);
        resolve(value);
      });
    });
    return read.promise;
  }
  talk.on('state', (s) => {
    state = s;
    if (s.state === 'off') now = null;
    home.tell('home', s);
  });
  // Keep savings in memory alongside the session total, even when Home is closed.
  let savings = {};
  const count = (n) => Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  agent.on('spent', ({ saved } = {}) => {
    for (const kind of ['pictures', 'parts']) savings[kind] = (savings[kind] || 0) + count(saved?.[kind]);
    changed();
  });
  talk.on('cost', (usd) => {
    if (usd === 0) savings = {};
    purse.count(usd);
    goEasy();
    changed();
  });
  talk.on('paid', ({ kind, usd }) => {
    purse.note(kind, usd);
    if (kind !== 'listen' && usd > 0) held('');
  });
  // A receipt may arrive after Bob has gone to rest and woken again. Keep
  // the day's spending and its breakdown without debiting the next session.
  talk.on('late-paid', ({ kind, usd }) => {
    purse.add(usd);
    purse.note(kind, usd);
    goEasy();
    changed();
  });
  // No credit, or a key that OpenAI does not take any more: he can do nothing until they see to it, so it stands on the
  // start page until something was answered again.
  let stopped = null; // { code, key }
  function held(code) {
    if ((stopped?.code || '') === code) return;
    stopped = code ? { code, key: settings.key() } : null;
    changed();
  }

  // Past the sum they have set for a day he goes on, the cheapest way that still does the job.
  // He says so once, when nothing else is going on, and one press gives him back his full strength.
  let told = false, midnight = null;
  function goEasy() {
    const after = Number(settings.get('easyAfter')) || 0, was = !!settings.sparing, { today: usd } = purse.view();
    settings.sparing = after > 0 && purse.saved.full !== dayKey() && usd >= after;
    clearTimeout(midnight);
    if (!settings.sparing) return void (told = false);
    // The new day begins at his full strength, and not only after something in it has cost money.
    midnight = setTimeout(() => (goEasy(), changed()), new Date().setHours(24, 0, 1, 0) - Date.now());
    midnight.unref?.();
    if (!was) talk.live?.changed?.();
    if (told || !talk.active || talk.state !== 'ready' || agent.running || agent.approval || talk.asked || talk.speaking || talk.busy > 0) return;
    told = true;
    talk.emit('caption', { kind: 'say', voice: '', text: `That’s ${dollars(usd)} today, so I go the cheapest way until midnight.`, acts: [{ label: 'Full strength today', send: 'island:full', data: true }] });
  }
  goEasy();
  talk.on('asked', () => settings.sparing && goEasy()); // a PC that was asleep at midnight has missed the clock
  agent.on('finished', () => setTimeout(goEasy, 4000).unref?.());
  listen(() => windows().island, 'island:full', () => {
    purse.saved.full = dayKey();
    purse.save();
    goEasy();
    if (settings.sessionSaver) { settings.forToday?.(''); ctx.broadcast?.(); }
    talk.emit('caption', { kind: 'done', voice: '', text: 'Full strength for the rest of the day.' });
  });
  ctx.onSettings(() => {
    if (settings.get('keepUndo') === 0 && Object.keys(used.pages).length) used.forget();
    resetReads();
    goEasy();
    changed();
  });

  // The job he is on, for the line below the list of pages and the card on the start page.
  let now = null, others = [];
  const present = () => (now || others.length ? { ...now, usd: now ? Math.max(0, purse.last - now.paid) : 0, others } : null);
  const working = () => {
    home.tell('home', { now: present() });
    changed();
  };
  agent.on('begin', ({ text } = {}) => {
    now = { title: talk.jobs?.current?.title || String(text || '').slice(0, 120), since: Date.now(), paid: purse.last, plan: null };
    working();
  });
  agent.on('finished', () => ((now = null), working()));
  talk.on('plan', (plan) => now && ((now.plan = plan && { steps: plan.steps, at: plan.at, ...(plan.left && { left: plan.left }) }), working()));
  talk.on('jobs', (list) => {
    others = (Array.isArray(list) ? list : list?.items || []).filter((j) => ['waiting', 'background'].includes(j.state))
      .map(({ id, title, state, detail, kind }) => ({ id, title, state, ...(detail && { detail }), ...(kind && { kind }) }));
    working();
  });

  // Without the history page there is at least what was asked since he was started.
  const lately = [];
  agent.on('begin', ({ text }) => text && !home.has?.('history') && settings.get('keepUndo') !== 0 && lately.unshift({ text, at: Date.now(), said: '' }) && lately.splice(6));
  talk.on('caption', (c) => c.kind === 'done' && c.text && !c.aside && lately[0] && !lately[0].said && (lately[0].said = c.text));

  async function jobs(kept) {
    kept ??= await quick('history', 'list', { overview: true });
    if (settings.get('keepUndo') === 0) return [];
    if (!Array.isArray(kept?.jobs)) return home.has?.('history') ? [] : lately;
    return kept.jobs.slice(0, 5).map((j) => ({ id: j.id, text: j.text, at: j.at, said: j.did?.length ? j.did.join('. ') : j.said, undo: !!j.undo && !j.running, running: !!j.running }));
  }

  /** What would make him more useful, only as long as it is not done or waved away. */
  function hints({ connections, skills }, widgets) {
    const there = home.pages(), out = [];
    if (ctx.parts.wake && !settings.get('wakeWord')) out.push('wake');
    if (there.includes('studio') && !ctx.parts.craft?.list?.().length) out.push('studio');
    if (there.includes('widgets') && widgets && !filled(widgets.items)) out.push('widgets');
    if (there.includes('connections') && connections) {
      const { mail, calendar, apps } = connections;
      if (!filled({ mail, calendar, apps })) out.push('connections');
    }
    if (there.includes('skills') && skills && !filled(skills)) out.push('skills');
    return out.filter((k) => !purse.saved.hidden.includes(k));
  }

  // The calendar is read in the background: the page is there at once with what was read before, and hears when there is more.
  let planned;
  function calendarKey(calendars, from) {
    try {
      const accounts = calendars?.accounts?.();
      if (accounts?.length) return JSON.stringify([from, accounts.map(({ id, address, provider }) => [id, address, provider])]);
    } catch {}
    return '';
  }
  function lookAhead(now = Date.now()) {
    const { calendars } = ctx.parts.connections || {}, from = new Date(now).setHours(0, 0, 0, 0);
    const key = calendarKey(calendars, from);
    if (!key) { planned = null; return []; }
    if (planned?.key !== key || planned.calendars !== calendars) planned = null;
    if (!planned || now - planned.at > FRESH_CALENDAR_MS || now < planned.at) {
      const read = planned = { at: now, key, calendars, events: planned?.events || [] };
      Promise.resolve().then(() => {
        if (read === planned && key === calendarKey(calendars, from)) return calendars.list(from, new Date(from).setHours(24, 0, 0, 0));
      }).then((result) => {
        if (planned !== read || key !== calendarKey(calendars, from) || !Array.isArray(result?.events)) return;
        const before = JSON.stringify(agenda(read.events));
        read.events = result.events;
        if (JSON.stringify(agenda(read.events)) !== before) changed();
      }).catch(() => {}); // Connection errors are reported by the Connections page.
    }
    return agenda(planned.events, now);
  }

  /** What waits for them, from all the pages that are there. */
  async function waiting() {
    const [rules, study, connections, skills] = await Promise.all([quick('rules', 'view'), quick('study', 'view'), quick('connections', 'state'), quick('skills', 'list')]);
    const known = ctx.parts.tasks?.inside?.list, tasks = (ctx.parts.tasks?.list?.() || []).map((x) => ({ ...x, rang: known?.get?.(x.id)?.rang || 0 }));
    const key = settings.key();
    return { hasKey: !!key, stopped: stopped && stopped.key === key ? stopped.code : '', crew: ctx.parts.crew?.view?.(), rules, study, connections, skills: skills?.skills ?? skills, tasks, goals: ctx.parts.goals?.waiting?.() || [] };
  }

  // What can be answered without a look at the screen is answered in the window as well, right below the box.
  let pending = null, draft = null, serial = 0;
  const clearDraft = () => {
    if (draft) draft.win?.removeListener?.('closed', clearDraft);
    draft = null;
  };
  function recall() {
    if (draft && (draft.id !== windowId() || Date.now() > draft.until)) clearDraft();
    return draft?.text || '';
  }
  const owner = new AsyncLocalStorage();
  const plainly = (words) => !!(isQuestion(words) || weatherQuestion(words) || smallTalk(words));
  // A reply belongs to the request that started it, even if an older
  // question, a background job or another window happens to finish first.
  function ours() {
    if (!pending || pending.win !== windowId()) return false;
    const id = owner.getStore();
    return id === undefined ? !pending.claimed : id === pending.id;
  }
  function answer(text, failed = false) {
    const current = pending;
    pending = null;
    if (!current || current.win !== windowId()) return;
    if (current.welcome) {
      home.tell('welcome', { tried: current.words, text, failed });
      if (home.window()?.isMinimized?.()) home.window().restore();
    } else if (current.stays) home.tell('start', { answer: { asked: current.words, text, failed } });
  }
  const aside = () => {
    if (pending) pending.stays = false;
    home.window()?.minimize();
  };
  talk.on('asked', () => {
    if (!pending) return;
    if (owner.getStore() === pending.id) pending.claimed = true;
    else if (owner.getStore() === undefined) answer('A new request took over.', true);
  });
  talk.on('stopped', () => {
    serial++;
    if (pending) answer('Stopped.', true);
  });
  talk.on('caption', (c) => {
    if (c.by || c.aside || c.spent?.by || !['done', 'error'].includes(c.kind) || !ours()) return;
    if (c.text || c.kind === 'error') answer(c.text || 'I couldn’t finish that request.', c.kind === 'error');
  });
  talk.on('state', (s) => {
    if (pending?.stays && ['acting', 'drawing', 'watching'].includes(s.state) && ours()) aside();
  });

  /** Does what the user clicked on or wrote. Where he needs the screen, the window steps aside, so that they see him do it.
   *  @returns { taken: he has it, stays: the answer comes into the window } */
  async function run(text, direct = false, welcome = false) {
    const words = String(text || '').trim().slice(0, 4000);
    if (!words) return { taken: false };
    const id = ++serial, win = windowId(), epoch = talk.epoch;
    const stale = () => serial !== id || windowId() !== win || talk.epoch !== epoch;
    const cancelled = { taken: false };
    pending = null;
    clearDraft();
    const paper = talk.compose?.match(words, { direct: direct ? 'typed' : null }) || talk.paperwork?.match(words) || (talk.daily && require('../daily/common').direct(talk,words,direct ? 'typed' : null))
      || ctx.parts.coach?.command?.(words, { wasAsked: talk.asked });
    if (paper) {
      // A detail entered here must not become a draft, the last question
      // or an onboarding example. Only the private page accepts answers.
      const help = talk.daily?.featureHelp && !talk.asked && require('../features').helpFor(words);
      await paper.run();
      if (help && !stale()) {
        pending = { id, win, welcome, words, stays: true };
        answer(help);
      }
      return { taken: true, stays: !!help };
    }
    const game = direct && ctx.parts.sidekick && require('../sidekick/phrases').parse(words);
    const question = game && !['open', 'pause', 'resume'].includes(game.kind);
    const personal = talk.personal?.(words) || ctx.parts.guard?.asks?.(words);
    const inBob = direct && ctx.parts.lab?.offline?.(words, { direct: 'typed', wasAsked: talk.asked, running: agent.running });
    if (inBob && !settings.key()) {
      await inBob.run();
      return { taken: true, stays: false };
    }
    const lens = direct && !inBob && ctx.parts.lens?.targeted?.(words);
    if (!settings.key()) {
      if (!personal && !question && !lens && !talk.asked && !agent.approval) {
        const local = sums(words) || facts(words);
        if (local?.answer) {
          pending = { id, win, welcome, words, stays: true };
          answer(local.answer);
          return { taken: true, stays: true };
        }
        const { canRecall } = await import('../../renderer/bar.js');
        if (stale()) return cancelled;
        if (canRecall(words)) {
          draft = { id: win, win: home.window(), text: words, until: Date.now() + 30 * 60e3 };
          draft.win?.once?.('closed', clearDraft);
        }
      }
      home.open('welcome');
      return cancelled;
    }
    // Home owns focus. Remember only the first visible window behind it.
    const raw = ctx.input?.raw;
    let target, pid;
    if (question || lens) {
      try {
        target = raw?.listWindows?.().find((w) => !w.minimized);
        if (target) pid = raw.pidOf?.(target.id);
      } catch {}
    }
    const gameBehind = question && target && ctx.parts.sidekick.isGame(target);
    const scoped = gameBehind || lens;
    const stays = !!inBob || (!personal && !scoped && !ctx.parts.lens?.recognizes?.(words) && (plainly(words) || !!sums(words)));
    if (stays || welcome) pending = { id, win, welcome, words, stays };
    if (!stays && !panelAction(words, home.window?.())) aside();
    const restored = () => {
      try {
        const w = raw.frontWindow?.();
        return !!w && !w.bubble && !w.minimized && pid && pid === raw.pidOf(w.id) && String(w.id) === String(target.id) && w.title === target.title;
      } catch { return false; }
    };
    const moved = () => {
      const text = gameBehind ? 'Bring your game to the front and ask again. I didn’t take a picture.'
        : 'Bring the window you want to the front and ask again from my bar. I didn’t act on another window.';
      if (pending?.id === id) answer(text, true);
      talk.emit('caption', { kind: 'say', voice: '', text });
      return { taken: true, stays: false };
    };
    if (scoped) {
      // Minimize hands focus back without synthesizing a key. Never choose
      // a different game or send a generic command if Windows refuses.
      if (!target || !pid) return moved();
      for (let i = 0; i < 15 && !stale() && !restored(); i++) await new Promise((resolve) => setTimeout(resolve, 20));
      if (stale()) return cancelled;
      if (!restored()) return moved();
    }
    if (!talk.active && await ctx.wake({ quiet: true }) === false) {
      if (pending?.id === id) pending = null;
      return cancelled;
    }
    if (stale()) return cancelled;
    if (scoped && !restored()) return moved();
    const failed = () => {
      if (stale()) return;
      const text = 'I couldn’t finish that request. Check what changed before trying again.';
      if (pending?.id === id) answer(text, true);
      else if (!stays) talk.emit('caption', { kind: 'error', voice: '', text });
    };
    owner.run(id, async () => {
      try {
        const result = await talk.submit(words, direct ? { direct: 'typed', ...(scoped && { anchor: target.id }) } : {});
        if (result?.ok === false && pending?.id === id) failed();
      } catch { failed(); }
    });
    return { taken: true, stays };
  }

  /** With the tick at the box they see the steps before anything happens, as if they had said so. A question has none. */
  const first = ({ text, first }) => (first === true && !plainly(text) && !sums(text) && ctx.parts.review && !require('../review').request(text) ? `Show me first, ${text}` : text);
  /** Today in the calendar that is kept on this PC, as far as it tells. */
  const local = async (now = Date.now()) => {
    try {
      const from = new Date(now).setHours(0, 0, 0, 0);
      return (await ctx.parts.calendar?.between?.(from, new Date(from).setHours(24, 0, 0, 0))) || [];
    } catch { return []; }
  };
  const wake = async (on) => {
    if (on && !talk.active) await ctx.wake();
    else if (!on) ctx.rest();
  };
  home.page('start', {
    state: () => state,
    now: present,
    async view() {
      const [list, waits, spaces, widgets] = await Promise.all([
        settings.get('keepUndo') === 0 ? null : quick('history', 'list', { overview: true }),
        waiting(), quick('spaces', 'list'), home.pages().includes('widgets') && quick('widgets', 'list'),
      ]);
      const kept = settings.get('keepUndo') === 0 ? {} : list || {};
      const events = [...agenda(await local()), ...lookAhead()].sort((a, b) => !!b.allDay - !!a.allDay || a.start - b.start);
      const tasks = today(waits.tasks), loose = undated(waits.tasks), hinted = hints(waits, widgets);
      return {
        ...state, typed: recall(), shortcut: settings.get('shortcut'), wakeWord: settings.get('wakeWord'), pages: home.pages(),
        spent: { ...purse.view(), session: purse.last, ...savings }, where: purse.where(), easy: !!settings.sparing, limit: settings.get('budget'), jobs: await jobs(kept), hints: hinted, now: present(),
        week: week(purse.saved.days, kept.days >= 7 ? kept.jobs : null), // a history that is kept for less knows no week
        tasks, loose, events, headline: headline(events, counted(tasks), undefined, undefined, loose.length), needs: needs(waits), news: ctx.parts.updates?.news?.() || null,
        ideas: ideas({ pages: home.pages(), jobs: kept.jobs, events, skills: waits.skills, setups: spaces?.setups, mail: waits.connections?.mail?.length > 0 }),
      };
    },
    run: (v) => (typeof v?.text === 'string' ? run(first(v), v.direct === 'typed') : run(typeof v === 'string' ? v : '')),
    /** A page was opened. Only those that are there, and only their names. */
    opened: (page) => void (typeof page === 'string' && home.pages().includes(page) && used.touch(page)),
    lately: () => used.view(),
    forgetLately: () => used.forget(),
    wake,
    hide(key) {
      purse.saved.hidden.push(String(key).slice(0, 20));
      purse.save();
    },
    tick: (id) => void ctx.parts.tasks?.inside.list.tick(String(id)),
    /** The panel beside the window. From the list of pages a second press shuts it; from anywhere else it is only opened. */
    tasks: (how) => void (how === 'toggle' && ctx.parts.tasks?.isOpen?.() ? ctx.parts.tasks.toggle() : ctx.parts.tasks?.open?.({ keyboard: true })),
    /** How many of them are for today, for the list of pages. */
    due: () => counted(today(ctx.parts.tasks?.list?.() || [])).length,
    undo: (id) => ask('history', 'turn', { id }),
    credit: () => void shell.openExternal(CREDIT),
    /** They have seen to the credit or the key: does it work again? */
    async check() {
      const got = await check(settings.key());
      if (!got.ok) throw new Error(got.message);
      held('');
    },
    /** A template that was found with Ctrl K. */
    template: (id) => ctx.parts.templates?.pick(id),
    /** Ctrl K, over everything that is theirs. */
    find: (query) => seek(query, {
      ask: (...a) => home.ask(...a), tasks: () => ctx.parts.tasks?.list?.(), templates: () => ctx.parts.templates?.list?.(),
      pages: home.pages().filter((p) => p !== 'history' || settings.get('keepUndo') !== 0),
    }),
  });
  home.page('settings', {});
  // The overviews. What stands on them is in renderer/home/overview.js; from here come a few words on how things are.
  const many = (n, one, more = `${one}s`) => (n ? `${n} ${n === 1 ? one : more}` : '');
  const overviews = {
    learn: async () => {
      const study = await quick('study', 'view'), n = (study?.decks || []).reduce((sum, d) => sum + (d.all || 0), 0);
      return { study: n ? `${many(n, 'card')} for today` : '' };
    },
    everyday: async () => {
      const widgets = await quick('widgets', 'list'), open = (widgets?.items || []).filter((w) => w.open !== false && w.shown !== false).length;
      const next = [...agenda(await local()), ...lookAhead()].filter((e) => !e.allDay).sort((a, b) => a.start - b.start)[0];
      const goals = (ctx.parts.goals?.inside?.store?.list?.() || []).filter((g) => g.state === 'on').length;
      return { goals: goals ? `${goals} under way` : '', widgets: open ? `${open} on your screen` : '', calendar: next ? `${next.now ? 'Now' : new Date(next.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${next.title.slice(0, 40)}` : '' };
    },
    automate: async () => {
      const [rules, skills, setups, links] = await Promise.all([quick('rules', 'view'), quick('skills', 'list'), quick('spaces', 'list'), quick('connections', 'state')]);
      const taught = (skills?.skills || (Array.isArray(skills) ? skills : [])).filter((x) => x.from !== 'ready').length;
      const count = ['mail', 'calendar', 'apps'].reduce((n, k) => n + (links?.[k]?.length || 0), 0);
      return { rules: many((rules?.rules || []).filter((r) => r.on).length, 'rule on', 'rules on'), skills: taught ? `${taught} from you` : '', spaces: many(setups?.setups?.length || 0, 'setup'), connections: many(count, 'account') };
    },
  };
  for (const [name, view] of Object.entries(overviews)) home.page(name, { view });
  home.page('welcome', {
    canWake: () => !!ctx.parts.wake,
    /** The introduction is over. */
    done() {
      settings.set({ onboarded: true }, { strict: true });
      home.open('start');
    },
    async run(text) {
      settings.set({ onboarded: true }, { strict: true });
      return run(text, false, true);
    },
  });

  // --- the buttons under his answers ----------------------------------------------------------
  const offered = new Set(); // only what an answer has offered can be opened from there
  const offer = (acts) => {
    acts.forEach(rememberAction);
    toBar('caption', { kind: 'acts', acts });
  };
  // A file offered for showing is not permission to run it. A retry
  // containing a path or link is not permission to open it either.
  const absolute = (file) => typeof file === 'string' && !file.includes('\0') && path.isAbsolute(file);
  const MAX_ACTIONS = 64; // twelve answers × four buttons, plus current notices and retries
  const rememberAction = ({ send, data }) => {
    const undo = send === 'island:undo' && (Number.isSafeInteger(data) || (typeof data === 'string' && data.length > 0));
    if (!undo && (typeof data !== 'string' || !['island:open', 'island:show', 'island:again'].includes(send))) return;
    const key = `${send}|${data}`;
    offered.delete(key); // only offering this exact button again refreshes it
    offered.add(key);
    if (offered.size > MAX_ACTIONS) offered.delete(offered.values().next().value);
  };
  const allowed = (name, data) => typeof data === 'string' && offered.has(`island:${name}|${data}`);
  // An action appended on the next tick belongs only to the answer it
  // came with. Historical buttons that were actually shown still work.
  let made = null, revision = 0, account = 0;
  const later = (acts) => {
    const at = revision;
    setImmediate(() => at === revision && offer(acts));
  };
  // Something went wrong: what helps stands right under it, instead of only being told. A task of its own tries again by itself.
  let last = '';
  talk.on('account-changed', () => {
    ++account;
    ++serial;
    ++revision;
    clearDraft();
    resetReads();
    last = '';
    made = pending = planned = stopped = now = null;
    others = [];
    lately.length = 0;
    offered.clear();
    changed();
  });
  talk.on('asked', (text) => { last = text; made = null; revision++; });
  const helps = ({ code, by }) => {
    if (code === 'auth') return [{ label: 'Open Settings', send: 'island:settings' }];
    if (code === 'quota') return [{ label: 'Add credit', send: 'island:open', data: CREDIT }];
    return !by && last && (['network', 'rate', 'busy', 'timeout', 'incomplete'].includes(code) || /^(?:5\d\d|server_error)$/.test(code)) ? [{ label: 'Try again', send: 'island:again', data: last }] : [];
  };
  const aboutFile = (file) => [{ label: 'Open', send: 'island:open', data: file }, { label: 'Show in folder', send: 'island:show', data: file }];
  talk.on('made', ({ file, inline, stopped, ok } = {}) => {
    revision++;
    made = !inline && !stopped && ok !== false && absolute(file) ? { file, at: Date.now() } : null;
  });
  talk.on('caption', (c) => {
    c.acts?.forEach(rememberAction);
    if (c.kind === 'acts' || c.kind === 'keep') return;
    revision++;
    const saved = made;
    made = null;
    if (c.kind === 'error') {
      if (['quota', 'auth'].includes(c.code)) held(c.code);
      const acts = helps(c);
      if (acts.length) later(acts);
    }
    if (c.kind === 'done' && saved && Date.now() - saved.at < FRESH_MS) later(aboutFile(saved.file));
  });
  // A job that can be taken back says so on the spot. The history needs a moment to look at what has changed.
  agent.on('finished', () => {
    if (talk.fromPreviousAccount?.() || agent.retiring) return;
    const at = revision;
    setTimeout(async () => {
      if (at !== revision) return;
      changed();
      const [last] = (await jobs()) || [];
      if (at === revision && last?.undo && Date.now() - last.at < 30 * 60e3 && !agent.running) {
        offer([{ label: 'Undo', send: 'island:undo', data: last.id }]);
      }
    }, 1200).unref?.();
  });

  const bar = (name, fn) => listen(() => windows().island, `island:${name}`, fn);
  bar('ready', () => toBar('pages', home.pages()));
  bar('copy', (text) => void clipboard.writeText(String(text ?? '').slice(0, 1e5)));
  const missing = () => toBar('caption', { kind: 'error', text: 'That file could not be opened. It may have been moved.' });
  bar('open', async (what) => {
    if (!allowed('open', what)) return;
    if (/^https:\/\//i.test(what)) return void shell.openExternal(what);
    if (!absolute(what)) return;
    try {
      if (await shell.openPath(what)) missing();
    } catch { missing(); }
  });
  bar('again', (text) => text && text === last && allowed('again', text) && talk.submit(text));
  bar('show', (file) => {
    if (!allowed('show', file) || !absolute(file)) return;
    try { shell.showItemInFolder(file); } catch { missing(); }
  });
  bar('undo', async (id) => {
    if (typeof id !== 'string' && !Number.isSafeInteger(id)) return;
    if (!offered.delete('island:undo|' + id)) return;
    const current = account;
    const text = await Promise.resolve().then(() => current === account && home.ask('history', 'turn', { id })).catch((e) => e.message);
    if (current === account && text) talk.emit('caption', { kind: 'done', text: String(text) });
  });

  talk.use?.({
    order: 14,
    brief: true,
    match: (text) => /^(?:please |bob,? )*(?:forget|delete|clear) (?:(?:which|what|the) (?:pages |tools )?(?:i|i've|i have) (?:last |recently |just )*(?:opened|used)|(?:my |the )?(?:last|recently) (?:used|opened) (?:pages|tools))(?: (?:last|lately|recently))?(?: please)?[.!]*$/i.test(text.trim()) ? { care: 'certain', run: async () => {
      used.forget();
      home.tell('start', { forgot: true });
      return { answer: 'Forgotten. Only what you pinned stays there.' };
    } } : null,
  });

  ctx.onQuit(() => {
    clearTimeout(midnight);
    clearDraft();
    resetReads();
    clearTimeout(soon);
    planned = null;
    if (purse.timer) purse.save();
    if (used.timer) used.save();
  });
  return { run, jobs, purse, used };
};
Object.assign(module.exports, { Purse, today, undated, counted, week, filled });
