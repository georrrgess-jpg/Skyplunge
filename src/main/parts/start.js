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
const { read, writeSync } = require('../safe-file');
const { CREDIT, checkKey } = require('../openai');
const { needs, agenda, headline, ideas } = require('../day');
const { panelAction } = require('../placing/panel');
const { seek } = require('../seek');
const { isQuestion, smallTalk, weatherQuestion } = require('../quick');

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

/** Today's tasks in the order they come up: what is going on, what has a time, then what is only to be done. */
function today(tasks, at = Date.now()) {
  const end = new Date(at).setHours(24, 0, 0, 0);
  return tasks
    .filter((t) => t.on && !t.done && (t.live || !t.next || t.next < end) && (t.live || t.next || t.kind === 'todo' || t.kind === 'timer'))
    .sort((a, b) => !!b.live - !!a.live || (a.next || Infinity) - (b.next || Infinity))
    .map(({ id, title, kind, when, next, repeats }) => ({ id, title, kind, when, next, repeats }));
}

/** Is anything there yet? Pages answer in their own shapes: a list, or an object with lists in it. */
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v && typeof v === 'object' && Object.values(v).some((x) => Array.isArray(x) && x.length > 0));

module.exports = (ctx, { check = checkKey } = {}) => {
  const { app, agent, talk, settings, home, shell, clipboard, windows, send, listen } = ctx;
  const purse = new Purse(path.join(app.getPath('userData'), 'spent.json'));
  const toBar = (channel, data) => send(windows().island, channel, data);
  const ask = (page, name, data) => home.ask(page, name, data).catch(() => undefined);

  // --- what is going on, for the window ----------------------------------------------------
  let state = { state: 'off', detail: '' }, soon = null;
  /** Something on the start page may have changed. Several things at once are one. */
  const changed = () => {
    if (!home.window() || soon) return;
    soon = setTimeout(() => ((soon = null), home.tell('start', {})), 250);
  };
  // The page itself does not wait for any one of the others: what takes too long is there from the last time, and comes in when it is ready.
  const known = new Map();
  function quick(page, name) {
    const key = `${page}.${name}`;
    let late = false;
    const got = ask(page, name).then((v) => {
      const said = JSON.stringify(v), news = said !== known.get(key)?.said;
      known.set(key, { said, v });
      if (late && news) changed();
      return v;
    });
    return Promise.race([got, new Promise((r) => setTimeout(() => ((late = true), r(known.get(key)?.v)), SLOW_MS))]);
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
  let told = false;
  function goEasy() {
    const after = Number(settings.get('easyAfter')) || 0, was = !!settings.sparing, { today: usd } = purse.view();
    settings.sparing = after > 0 && purse.saved.full !== dayKey() && usd >= after;
    if (!settings.sparing) return void (told = false);
    if (!was) talk.live?.changed?.();
    if (told || !talk.active || talk.state !== 'ready' || agent.running || agent.approval || talk.asked || talk.speaking || talk.busy > 0) return;
    told = true;
    talk.emit('caption', { kind: 'say', voice: '', text: `That’s ${dollars(usd)} today, so I go the cheapest way until midnight.`, acts: [{ label: 'Full strength today', send: 'island:full', data: true }] });
  }
  goEasy();
  agent.on('finished', () => setTimeout(goEasy, 4000).unref?.());
  listen(() => windows().island, 'island:full', () => {
    purse.saved.full = dayKey();
    purse.save();
    goEasy();
    talk.emit('caption', { kind: 'done', voice: '', text: 'Full strength for the rest of the day.' });
  });
  ctx.onSettings(() => (goEasy(), changed()));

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
  talk.on('plan', (plan) => now && ((now.plan = plan && { steps: plan.steps, at: plan.at }), working()));
  talk.on('jobs', (list) => {
    others = (Array.isArray(list) ? list : list?.items || []).filter((j) => ['waiting', 'background'].includes(j.state))
      .map(({ id, title, state, detail, kind }) => ({ id, title, state, ...(detail && { detail }), ...(kind && { kind }) }));
    working();
  });

  // Without the history page there is at least what was asked since he was started.
  const lately = [];
  agent.on('begin', ({ text }) => text && lately.unshift({ text, at: Date.now(), said: '' }) && lately.splice(6));
  talk.on('caption', (c) => c.kind === 'done' && c.text && !c.aside && lately[0] && !lately[0].said && (lately[0].said = c.text));

  async function jobs(kept) {
    kept ??= await ask('history', 'list');
    if (!Array.isArray(kept?.jobs)) return lately;
    return kept.jobs.slice(0, 5).map((j) => ({ id: j.id, text: j.text, at: j.at, said: j.did?.length ? j.did.join('. ') : j.said, undo: !!j.undo && !j.running, running: !!j.running }));
  }

  /** What would make him more useful, only as long as it is not done or waved away. */
  async function hints() {
    const there = home.pages(), out = [];
    if (ctx.parts.wake && !settings.get('wakeWord')) out.push('wake');
    if (there.includes('widgets') && !filled((await ask('widgets', 'list'))?.items)) out.push('widgets');
    if (there.includes('connections')) {
      const { mail, calendar, apps } = (await ask('connections', 'state')) || {};
      if (!filled({ mail, calendar, apps })) out.push('connections');
    }
    if (there.includes('skills')) {
      const taught = await ask('skills', 'list');
      if (!filled(taught?.skills ?? taught)) out.push('skills');
    }
    return out.filter((k) => !purse.saved.hidden.includes(k));
  }

  // The calendar is read in the background: the page is there at once with what was read before, and hears when there is more.
  const planned = { at: 0, events: [], asking: null };
  function lookAhead(now = Date.now()) {
    const { calendars } = ctx.parts.connections || {}, from = new Date(now).setHours(0, 0, 0, 0);
    if (!calendars?.accounts?.().length) return (planned.events = []);
    if (!planned.asking && (now - planned.at > FRESH_CALENDAR_MS || planned.at < from)) {
      planned.at = now;
      planned.asking = Promise.resolve(calendars.list(from, new Date(from).setHours(24, 0, 0, 0))).then(({ events }) => {
        const said = JSON.stringify(agenda(planned.events));
        planned.events = events;
        if (JSON.stringify(agenda(events)) !== said) changed();
      }, () => {}).finally(() => (planned.asking = null)); // why it did not work stands on its page, and above as something that needs them
    }
    return agenda(planned.events, now);
  }

  /** What waits for them, from all the pages that are there. */
  async function waiting() {
    const [rules, study, connections, skills] = await Promise.all([quick('rules', 'view'), quick('study', 'view'), quick('connections', 'state'), quick('skills', 'list')]);
    const known = ctx.parts.tasks?.inside?.list, tasks = (ctx.parts.tasks?.list?.() || []).map((x) => ({ ...x, rang: known?.get?.(x.id)?.rang || 0 }));
    return { hasKey: !!settings.key(), stopped: stopped?.key === settings.key() ? stopped.code : '', crew: ctx.parts.crew?.view?.(), rules, study, connections, skills: skills?.skills, tasks };
  }

  // What can be answered without a look at the screen is answered in the window as well, right below the box.
  let telling = null, typed = ''; // the question that is being answered there, and what was written before there was a key
  const plainly = (words) => !!(isQuestion(words) || weatherQuestion(words) || smallTalk(words));
  let trying = ''; // a first try in the introduction, which waits until he has done it
  const aside = () => ((telling = null), home.window()?.minimize());
  talk.on('caption', (c) => {
    if (trying && ['done', 'error'].includes(c.kind) && (c.text || c.kind === 'error')) {
      home.tell('welcome', { tried: trying, text: c.text || '', failed: c.kind === 'error' });
      trying = '';
      if (home.window()?.isMinimized?.()) home.window().restore();
    }
    if (!telling || !c.text || !['done', 'error'].includes(c.kind)) return;
    home.tell('start', { answer: { asked: telling, text: c.text, failed: c.kind === 'error' } });
    if (c.kind === 'done') telling = null;
  });
  talk.on('state', (s) => telling && ['acting', 'drawing', 'watching'].includes(s.state) && aside()); // it took his hands after all

  /** Does what the user clicked on or wrote. Where he needs the screen, the window steps aside, so that they see him do it.
   *  @returns { taken: he has it, stays: the answer comes into the window } */
  async function run(text, direct = false) {
    const words = String(text || '').trim().slice(0, 4000);
    if (!words) return { taken: false };
    telling = null;
    const paper = talk.paperwork?.match(words) || (talk.daily && require('../daily/common').direct(talk,words,direct ? 'typed' : null))
      || ctx.parts.coach?.command?.(words, { wasAsked: talk.asked });
    if (paper) {
      // A detail entered here must not become a draft, the last question
      // or an onboarding example. Only the private page accepts answers.
      typed = '';
      await paper.run();
      return { taken: true, stays: false };
    }
    const game = direct && ctx.parts.sidekick && require('../sidekick/phrases').parse(words);
    const question = game && !['open', 'pause', 'resume'].includes(game.kind);
    const personal = talk.personal?.(words) || ctx.parts.guard?.asks?.(words);
    if (!settings.key()) return (typed = personal || question ? '' : words), home.open('welcome'), { taken: false };
    typed = '';
    // Home has focus, so a game that was just in front cannot be recognized
    // by foreground alone. Remember only the first visible window behind it.
    const raw = ctx.input?.raw;
    const target = question && raw?.listWindows?.().find((w) => !w.minimized);
    const gameBehind = target && ctx.parts.sidekick.isGame(target);
    const pid = gameBehind && raw.pidOf(target.id);
    const stays = !personal && !gameBehind && plainly(words);
    if (stays) telling = words;
    else if (!panelAction(words, home.window?.())) aside();
    const restored = () => {
      const w = raw.frontWindow?.();
      return !!w && !w.bubble && pid && pid === raw.pidOf(w.id) && String(w.id) === String(target.id) && w.title === target.title;
    };
    const moved = () => {
      talk.emit('caption', { kind: 'say', voice: '', text: 'Bring your game to the front and ask again. I didn’t take a picture.' });
      return { taken: true, stays: false };
    };
    if (gameBehind) {
      // Minimize hands focus back without synthesizing a key. Never choose
      // a different game or send a generic command if Windows refuses.
      for (let i = 0; i < 15 && !restored(); i++) await new Promise((resolve) => setTimeout(resolve, 20));
      if (!restored()) return moved();
    }
    if (!talk.active) await ctx.wake({ quiet: true });
    if (gameBehind && !restored()) return moved();
    talk.submit(words, direct ? { direct: 'typed' } : {});
    return { taken: true, stays };
  }

  const wake = async (on) => {
    if (on && !talk.active) await ctx.wake();
    else if (!on) ctx.rest();
  };
  home.page('start', {
    state: () => state,
    now: present,
    async view() {
      const [list, waits, spaces, hinted] = await Promise.all([ask('history', 'list'), waiting(), quick('spaces', 'list'), hints()]), kept = list || {};
      const events = lookAhead(), tasks = today(ctx.parts.tasks?.list?.() || []);
      return {
        ...state, typed, shortcut: settings.get('shortcut'), wakeWord: settings.get('wakeWord'), pages: home.pages(),
        spent: { ...purse.view(), session: purse.last, ...savings }, where: purse.where(), easy: !!settings.sparing, limit: settings.get('budget'), jobs: await jobs(kept), hints: hinted, now: present(),
        week: week(purse.saved.days, kept.days >= 7 ? kept.jobs : null), // a history that is kept for less knows no week
        tasks, events, headline: headline(events, tasks), needs: needs(waits), news: ctx.parts.updates?.news?.() || null,
        ideas: ideas({ pages: home.pages(), jobs: kept.jobs, events, skills: waits.skills, setups: spaces?.setups, mail: waits.connections?.mail?.length > 0 }),
      };
    },
    run: (v) => v?.direct === 'typed' && typeof v.text === 'string' ? run(v.text, true) : run(typeof v === 'string' ? v : ''),
    wake,
    hide(key) {
      purse.saved.hidden.push(String(key).slice(0, 20));
      purse.save();
    },
    tick: (id) => void ctx.parts.tasks?.inside.list.tick(String(id)),
    /** The panel beside the window. From the list of pages a second press shuts it; from anywhere else it is only opened. */
    tasks: (how) => void (how === 'toggle' && ctx.parts.tasks?.isOpen?.() ? ctx.parts.tasks.toggle() : ctx.parts.tasks?.open?.({ keyboard: true })),
    /** How many of them are for today, for the list of pages. */
    due: () => today(ctx.parts.tasks?.list?.() || []).filter((t) => t.next || t.kind === 'todo').length,
    undo: (id) => ask('history', 'turn', { id }),
    credit: () => void shell.openExternal(CREDIT),
    /** They have seen to the credit or the key: does it work again? */
    async check() {
      const got = await check(settings.key());
      if (!got.ok) throw new Error(got.message);
      held('');
    },
    /** Ctrl K, over everything that is theirs. */
    find: (words) => seek(words, { ask: (...a) => home.ask(...a), pages: home.pages(), tasks: ctx.parts.tasks?.list?.() }),
  });
  home.page('settings', {});
  home.page('welcome', {
    canWake: () => !!ctx.parts.wake,
    /** The introduction is over. */
    done() {
      settings.set({ onboarded: true }, { strict: true });
      home.open('start');
    },
    async run(text) {
      settings.set({ onboarded: true }, { strict: true });
      trying = String(text || '');
      const got = await run(text);
      if (!got.taken) trying = '';
      return got;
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
    if (typeof data !== 'string' || !['island:open', 'island:show', 'island:again'].includes(send)) return;
    const key = `${send}|${data}`;
    offered.delete(key); // only offering this exact button again refreshes it
    offered.add(key);
    if (offered.size > MAX_ACTIONS) offered.delete(offered.values().next().value);
  };
  const allowed = (name, data) => typeof data === 'string' && offered.has(`island:${name}|${data}`);
  // An action appended on the next tick belongs only to the answer it
  // came with. Historical buttons that were actually shown still work.
  let made = null, revision = 0;
  const later = (acts) => {
    const at = revision;
    setImmediate(() => at === revision && offer(acts));
  };
  // Something went wrong: what helps stands right under it, instead of only being told. A task of its own tries again by itself.
  let last = '';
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
  agent.on('finished', () => setTimeout(async () => {
    changed();
    const [last] = (await jobs()) || [];
    if (last?.undo && Date.now() - last.at < 30 * 60e3 && !agent.running) toBar('caption', { kind: 'acts', acts: [{ label: 'Undo', send: 'island:undo', data: last.id }] });
  }, 1200).unref?.());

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
    const text = await home.ask('history', 'turn', { id }).catch((e) => e.message);
    if (text) talk.emit('caption', { kind: 'done', text: String(text) });
  });

  ctx.onQuit(() => purse.timer && purse.save());
  return { run, jobs, purse };
};
Object.assign(module.exports, { Purse, today, week, filled });
