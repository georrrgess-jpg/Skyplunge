'use strict';
// Bob's task list: puts the list, the clock, the runner, the phrases and the
// little panel together. The pieces are in ../tasks.
const path = require('path');
const { Notification, powerMonitor, net } = require('electron');
const { TaskList, kindOf } = require('../tasks/list');
const { Clock } = require('../tasks/clock');
const { Runner } = require('../tasks/runner');
const { Panel } = require('../tasks/panel');
const { News } = require('../tasks/news');
const { safeUrl } = require('../connect/net');
const mailPack = require('../packs/connections');
const { TaskSkill, CLOCK24, MONTH_FIRST } = require('../tasks/skill');
const { plan } = require('../local');
const { nextAfter, whenText, readWhen, readSpan, spanIn, spanText, repeats, clockText } = require('../tasks/when');

const AWAY_MS = 60000; // nobody has touched anything for this long
const START_MS = 3500; // Bob's own start comes first
const UNDO_TALK_MS = 12000; // "never mind" right after a new task means the task
const isWin = process.platform === 'win32';

module.exports = (ctx) => {
  const { app, screen, settings, input, agent, talk, speaker, windows, send, listen } = ctx;
  // The price shown at setup and the restriction at run time use the same test.
  const costs = (prompt) => !plan(prompt, talk.env).complete;
  const list = new TaskList(path.join(app.getPath('userData'), 'tasks.json'), { costs });
  const clock = new Clock(list);
  const h24 = CLOCK24();
  const toIsland = (channel, data) => send(windows().island, channel, data);

  // --- is anybody there? --------------------------------------------------------
  let locked = false, seenAt = Date.now();
  function presence() {
    // While Bob works, his own clicks count as life for Windows, so only the watcher knows.
    if (!agent.running) seenAt = Math.max(seenAt, Date.now() - powerMonitor.getSystemIdleTime() * 1000);
    if (locked) return 'locked';
    return Date.now() - Math.max(seenAt, input.lastUserAt || 0) < AWAY_MS ? 'here' : 'away';
  }

  // --- making itself heard ------------------------------------------------------------
  /** "Okay, thanks" to what was read out a moment ago, though a question is open. @returns whether there was something to put away */
  talk.meant = (text) => {
    const rang = /^(?:(?:ok(?:ay)?|yeah|alright|all right|got it|thanks|thank you|bob|great|fine|perfect|good)\b\W*)+$/i.test(text.trim()) ? runner.heard().filter((id) => Date.now() - runner.live.get(id).heard < 15000) : [];
    rang.forEach((id) => runner.dismiss(id));
    return !!rang.length;
  };

  let counting = false; // a task is about to begin
  const now = () => (counting ? { state: 'soon', detail: 'About to start' } : { state: (talk.active && talk.state) || 'ready', detail: '' });
  const shown = new Set(); // Electron forgets notifications that nobody holds
  function notify(title, body, id) {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, icon: path.join(ctx.ROOT, 'assets', 'icon.png'), silent: true });
    shown.add(n);
    n.on('click', () => panel.show(id ? [id] : [], { stay: 30000 }));
    n.on('close', () => shown.delete(n));
    n.show();
  }

  let nodding = null;
  /** Shows a line in his bar and speaks it. When he rests he only looks up for it: no microphone, no picture, no session. */
  function tell(text, voice, localOnly = false) {
    if (!talk.active) {
      clearTimeout(nodding);
      toIsland('mode', { typing: false, voice: false, muted: false });
      toIsland('state', now());
      nodding = setTimeout(sleepOn, 6000 + text.length * 90);
    }
    // The countdown is before submit(), outside the shortcut's request context.
    if (localOnly) talk.emit('local-caption', { kind: 'say', text, read: !talk.speaking && voice !== '' });
    else talk.emit('caption', { kind: 'say', text, voice: talk.speaking ? '' : voice });
  }
  function sleepOn() {
    clearTimeout(nodding);
    nodding = null;
    if (talk.active) return;
    toIsland('state', { state: 'off', detail: '' });
    speaker?.rest();
  }

  const news = new News({
    fetch: (url, options) => net.fetch(url, options), // Electron's own goes through the proxy of the PC
    safe: (url) => safeUrl(url),
    mail: () => (mailPack.link?.has('mail') ? mailPack.link.mail : null),
  });
  const runner = new Runner({
    list, agent, talk, settings, presence, notify, tell, costs, news,
    ends: () => settings.get('ends'),
    company: { now: () => ctx.parts?.company?.now() || {}, after: (run) => ctx.parts.company.after(run) },
    holdNotice: (show) => ctx.parts?.movies?.hold?.(show),
    h12: () => !h24,
    chime: (kind) => {
      panel.create();
      panel.ready ? panel.send('chime', kind) : panel.onReady.push(() => panel.send('chime', kind));
      if (kind !== 'job') ctx.parts.signals?.timer(ctx.parts.company?.now().seen ? [kind === 'timer' ? 'A timer' : 'A reminder'] : runner.ringing().map((id) => list.get(id)?.title).filter(Boolean)); // for whoever does not hear it
    },
    wake: () => {
      clearTimeout(nodding);
      return ctx.wake ? ctx.wake({ quiet: true }) : talk.start({ voice: false });
    },
    rest: () => (ctx.rest ? ctx.rest() : talk.end()),
  });
  const panel = new Panel({
    ctx, list,
    ringing: () => runner.ringing().length > 0,
    busy: () => [...runner.live.values()].some((v) => ['soon', 'asking'].includes(v.state)),
    here: () => presence() === 'here',
  });

  /** Points tasks out in the list. A timer that has its own widget on the screen need not be there as well. */
  function showCards(ids, options) {
    const rest = ids.filter((id) => !ctx.parts?.widgets?.takes?.(id));
    if (rest.length || !ids.length) panel.show(rest, options);
  }

  // --- what people say ------------------------------------------------------------------
  const skill = new TaskSkill({
    list, runner, h24, monthFirst: MONTH_FIRST(),
    request: () => talk.request || 0,
    note: (text) => agent.note(text),
    costs, budget: () => settings.get('budget'),
    event: (words) => ctx.parts?.connections?.event?.(words),
    choose: (q) => (ctx.parts?.hand?.ask ? ctx.parts.hand.ask(q) : { answer: q.question }),
    // What was said while Bob was busy comes with its utterance; what he put in line himself does not.
    own: () => !talk.jobs?.starting || talk.jobs.starting.said,
    panel: {
      show: (ids) => showCards(ids),
      gone: (tasks) => gone(tasks),
      open: () => panel.open({ keyboard: !talk.stt?.wanted && !talk.speaking }), // typed, so the keyboard comes along
      close: () => panel.close(),
      isOpen: () => panel.isOpen(),
      pin: (on) => panel.pin(on),
    },
  });
  // “What do I have to do today” is also what stands in the calendar.
  const lists = skill.do_list.bind(skill);
  /** Steps of a goal that stand on the list and in the calendar: they are told once. */
  const twice = () => {
    const { goals } = ctx.parts || {}, open = (id) => { const t = id && list.get(id); return t && !t.done; };
    return new Set((goals?.list?.() || []).flatMap(({ id }) => goals.get(id)?.steps || []).filter((s) => s.event && open(s.task)).map((s) => s.event));
  };
  skill.do_list = (r) => {
    const told = lists(r), also = r.day && !r.kind && told?.answer ? ctx.parts?.calendar?.along?.(r.day, twice()) : '';
    const both = (words) => (!words ? told : { ...told, answer: /^Nothing /.test(told.answer) ? words : `${told.answer} ${words}` });
    return also?.then ? also.then(both) : both(also);
  };
  skill.cleared = () => !!talk.jobs?.cleared?.();
  talk.use(skill);
  // "Never mind" right after a new task takes it back. The session has already dealt with the stop itself.
  talk.on('transcript', ({ text, final }) => {
    if (/\b(?:remind|tasks?|timer|alarm|to-?dos?|(?:my|the) list)\b/i.test(text)) panel.create(); // so that it is there by the end of the sentence
    const { touched } = skill;
    if (!final || !touched?.made?.length || Date.now() - touched.at > UNDO_TALK_MS || talk.request !== touched.request) return;
    if (!/^(?:no,? |oh,? |sorry,? )?(?:cancel(?: that| it)?|never ?mind|forget (?:it|that)|scratch that)[.!]*$/i.test(text.trim())) return;
    list.remove(...touched.made);
    skill.touch([], { undo: true });
    talk.emit('caption', { kind: 'done', text: 'Okay, I took it off your list.' });
  });

  talk.on('hushed', () => runner.hush());
  talk.on('stopped', (busy) => {
    skill.asked = null; // whatever he wanted to know about a task
    if (!busy) runner.hush();
    runner.callOff();
  });

  /** Several cards have gone at once, or one that was not deleted by hand. The panel says so, with an undo. */
  function gone(tasks) {
    const finished = tasks.every((t) => t.done);
    const line = { ids: tasks.map((t) => t.id), text: tasks.length === 1 ? `Deleted “${tasks[0].title}”` : `${finished ? 'Cleared' : 'Deleted'} ${tasks.length} ${finished ? 'finished ' : ''}tasks` };
    panel.ready ? panel.send('gone', line) : panel.onReady.push(() => panel.send('gone', line));
  }

  // --- the panel's own words ----------------------------------------------------------------
  const spoken = (when) => whenText(when, { now: Date.now(), h12: !h24 });
  function view(t) {
    const live = runner.live.get(t.id);
    return {
      id: t.id, title: t.title, prompt: t.prompt, kind: kindOf(t), on: t.on, done: t.done, again: t.again,
      when: spoken(t.when), repeats: repeats(t.when), next: list.next(t), offer: skill.offered === t.id && !t.prompt,
      timer: t.when?.type === 'timer' ? { ms: t.when.ms, ends: t.when.ends, left: t.when.left } : null,
      last: t.last, live: live || null,
      ...(t.by && { by: t.by }), ...(t.goal && { goal: t.goal, goalTitle: ctx.parts?.goals?.get?.(t.goal)?.title || '' }), // a step of a goal, and the day by which it is good
    };
  }
  let told = 0, soonTold = null;
  function refresh() {
    clearImmediate(soonTold); // drawing the same list twice would cost the slide a few frames
    soonTold = null;
    const n = list.count();
    if (n !== told) toIsland('tasks:count', (told = n));
    if (!panel.ready) return;
    const timed = list.items.some((t) => t.on && !t.done && t.when && t.when.type !== 'timer');
    panel.send('list', { items: list.items.map(view), pinned: !!list.panel.pinned, h12: !h24, autostart: isWin && timed && !settings.get('launchAtLogin') });
  }
  const changed = () => (soonTold ||= setImmediate(refresh)); // several changes at once are one
  list.on('change', changed);
  const board = () => ctx.parts?.canvas?.makeRoom?.();
  panel.on('closed', board);
  for (const [what, on] of [['opening', true], ['closed', false]]) panel.on(what, () => ctx.home?.tell?.('start', { panel: on })); // its entry in his window shows it
  panel.on('opening', refresh); // "tomorrow" may have become "today" since
  runner.on('change', changed);
  // While it says "in ten seconds" the bar has its red button, and Escape twice is heard, also when Bob is asleep.
  runner.on('change', () => {
    if (counting === !!runner.soon()) return;
    counting = !counting;
    if (counting || talk.active || nodding) toIsland('state', now()); // else he has gone back to sleep
    if (!talk.active) counting ? input.startWatching() : input.stopWatching();
  });

  // --- the clock --------------------------------------------------------------------------------
  const came = (task, at, line) => {
    const seen = kindOf(task) !== 'job' && ctx.parts?.company?.now().seen;
    runner.due(task, at, line);
    if (!seen) showCards([task.id], { stay: 12000 });
  };
  runner.on('told', (id) => showCards([id], { stay: 12000 }));
  // One that hangs on a mail is looked up first, see awaiting.js; most of the time there is nothing to say.
  const awaited = async (task, at) => {
    const news = await Promise.resolve(ctx.parts.awaiting?.look(task)).catch((e) => console.error('Awaiting:', e.message));
    if (news !== false && !quitting) came(task, at, news?.line);
  };
  let quitting = false;
  ctx.onQuit(() => (quitting = true));
  clock.on('due', (task, at) => void (task.awaits ? awaited(task, at) : came(task, at)));
  clock.on('missed', (items) => {
    for (const { task } of items) if (task.awaits) awaited(task, Date.now());
    const others = items.filter(({ task }) => !task.awaits);
    if (others.length) runner.missed(others);
  });
  runner.on('missed', (ids, jobs) => {
    panel.show(ids, { stay: 45000 });
    if (jobs.length) skill.ask('', { ask: 'missed', ids: jobs });
  });
  runner.on('back', (ids) => panel.show(ids, { stay: 30000 }));
  list.on('change', () => runner.heed()); // "remind me when I'm back"
  clock.on('day', changed); // "tomorrow" has become "today"
  const look = () => {
    clock.look();
    if (panel.isOpen()) panel.place();
  };
  let wakeTimer;
  const onResume = () => {
    clearTimeout(wakeTimer);
    wakeTimer = setTimeout(look, 1500); // the network needs a moment too
  };
  const onLock = () => (locked = true);
  const onUnlock = () => {
    locked = false;
    seenAt = Date.now();
    look();
  };
  powerMonitor.on('resume', onResume);
  powerMonitor.on('lock-screen', onLock);
  powerMonitor.on('unlock-screen', onUnlock);

  // --- from the panel ------------------------------------------------------------------------------
  const on = (channel, fn) => listen(() => panel.win, `tasks:${channel}`, (data) => fn(data ?? {}));
  const known = (fn) => (d) => list.get(d.id) && fn(d.id, d);
  on('ready', () => {
    panel.began();
    refresh();
    panel.send('settings', settings.view());
  });
  on('rect', (r) => {
    panel.rect = ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(r[k])) ? r : null;
    board();
  });
  on('type', ({ on: wanted }) => panel.type(!!wanted));
  ctx.reach?.add({ name: 'your tasks', win: () => panel.win, shown: () => panel.isOpen(), take: (on, how) => (on ? panel.open({ keyboard: true }) : panel.type(false, how)), before: (id) => (id ? (panel.before = id) : panel.before) });
  on('close', () => panel.close());
  on('pin', ({ on: wanted }) => panel.pin(!!wanted));
  on('grab', () => panel.grab());
  on('drop', () => (panel.drop(), board()));
  on('nudge', (d) => panel.nudge(d));
  on('zone', ({ zone }) => {
    // The PC has travelled. The page hears of it from Windows; this process has to be told.
    if (typeof zone !== 'string' || zone === Intl.DateTimeFormat().resolvedOptions().timeZone || !/^[\w+/-]{3,40}$/.test(zone)) return;
    process.env.TZ = zone;
    clock.look();
    changed();
  });
  on('turn', known((id, d) => {
    list.turn(id, !!d.on);
    if (!d.on) runner.quiet([id]);
  }));
  on('tick', known((id, d) => {
    list.tick(id, d.done !== false);
    runner.quiet([id]);
  }));
  on('run', known((id) => runner.run(id, { asked: true })));
  on('stop', known((id) => runner.quiet([id])));
  on('now', known((id) => runner.begin(id)));
  on('skip', known((id) => (runner.live.has(id) ? runner.skip(id) : runner.dismiss(id))));
  on('done', known((id) => runner.dismiss(id)));
  on('snooze', known((id, d) => runner.snooze(id, { type: 'at', at: Date.now() + Math.max(60e3, Math.min(86400e3, Number(d.ms) || 600e3)) })));
  on('remove', known((id) => {
    runner.quiet([id]);
    list.remove(id);
  }));
  on('undo', ({ id, all }) => typeof id === 'string' && list.undo(id, !!all));
  on('clear', () => {
    const cleared = list.clearDone();
    if (cleared.length) gone(cleared);
  });
  on('move', known((id, d) => list.move(id, list.get(d.before)?.id || null)));
  on('add', ({ text }) => {
    const before = new Set(list.items.map((t) => t.id));
    const answer = skill.enter(String(text ?? ''));
    panel.send('told', { text: answer, ids: list.items.filter((t) => !before.has(t.id)).map((t) => t.id) });
  });
  on('edit', known((id, d) => {
    const patch = {};
    const t = list.get(id);
    if (typeof d.title === 'string' && d.title.trim() && d.title.trim() !== t.title) patch.title = d.title;
    if (typeof d.prompt === 'string' && d.prompt.trim() !== t.prompt) patch.prompt = d.prompt;
    if (typeof d.when === 'string' && d.when.trim() !== spoken(t.when)) {
      const got = t.when?.type === 'timer' ? newTimer(d.when) : d.when.trim() ? readWhen(d.when.slice(0, 200), { now: Date.now(), h24, monthFirst: MONTH_FIRST() }) : { when: null };
      if (got.unsure) return panel.send('told', { text: got.unsure === 'past' ? 'That time has already passed.' : 'I don’t know that time. Try “every weekday at 9”.', bad: true });
      patch.when = got.when;
    }
    if (!Object.keys(patch).length) return;
    list.edit(id, patch);
    if ((!patch.when && !patch.prompt) || !skill.dear(t)) return;
    list.turn(id, false);
    panel.send('told', { text: `${skill.price(t)} Switch it on if that’s okay.` });
  }));
  on('preview', ({ n, text, field }) => {
    const said = String(text ?? '').slice(0, 400);
    panel.send('preview', { n, field, ...(field === 'when' ? aboutTime(said) : field === 'span' ? aboutSpan(said) : aboutNew(said)) });
  });
  on('autostart', () => {
    talk.emit('prefer', { launchAtLogin: true });
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true });
    changed();
  });

  function newTimer(text) {
    const ms = readSpan(text)?.ms || spanIn(text)?.ms;
    return ms ? { when: { type: 'timer', ms, ends: Date.now() + ms, left: null } } : { unsure: 'words' };
  }
  const aboutSpan = (text) => (newTimer(text).when ? { ok: true, text: `Starts again: ${spanText(newTimer(text).when.ms)}` } : { ok: false, text: 'Try “10 minutes”' });
  function aboutTime(text) {
    if (!text.trim()) return { ok: true, text: 'No time' };
    const got = readWhen(text, { now: Date.now(), h24, monthFirst: MONTH_FIRST() });
    if (got.unsure) return { ok: false, text: got.unsure === 'past' ? 'That has already passed' : 'Try “tomorrow at 3” or “every weekday at 9”' };
    return { ok: true, text: spoken(got.when) || 'No time' };
  }
  /** What the add field is going to make of it. */
  function aboutNew(text) {
    const r = text.trim() ? skill.read(text) : null;
    if (!r?.tasks) return { kind: r ? 'other' : '', text: r && !/^ask/.test(r.act) ? 'Changes your list' : '' };
    const [t] = r.tasks;
    return { kind: kindOf(t), count: r.tasks.length, text: spoken(t.when) };
  }

  // --- the start -----------------------------------------------------------------------------------------
  // The island may load after this and then has to hear the number again.
  listen(() => windows().island, 'island:ready', () => toIsland('tasks:count', (told = list.count())));
  listen(() => windows().island, 'island:end', () => {
    // Closing the bar that says "I'll begin in 10 seconds" means no, also when Bob was only looking up for it.
    if (runner.soon()) runner.skip(runner.soon());
    if (nodding) sleepOn();
  });
  ctx.onSettings((s) => {
    panel.send('settings', s);
    if (panel.isOpen()) panel.place(); // larger words, a larger window
    changed();
  });
  screen.on('display-metrics-changed', () => panel.isOpen() && panel.place());
  screen.on('display-removed', () => panel.isOpen() && panel.place());
  input.on('glide', () => panel.isOpen() && panel.reach(false)); // Bob may need to click what lies beneath

  // Bob waits while the user types here, as he does for the box in his own bar.
  const box = agent.composer;
  agent.composer = {
    focused: () => (panel.typing && panel.win.isFocused()) || !!box?.focused(),
    close: () => {
      panel.type(false);
      box?.close();
    },
  };
  function showTask(id) {
    skill.touch([id]);
    panel.show([id]);
  }
  require('../packs/tasks').tasks = {
    own: () => talk.jobs?.current?.said !== false,
    named(title) {
      const called = (name) => list.open().filter((t) => t.title.toLowerCase() === name.trim().toLowerCase());
      let found = called(String(title));
      // Two alarms have one name: then the time says which, as in "Alarm at 7:00" or “Alarm (tomorrow at 7 AM)”.
      if (found.length !== 1) {
        const m = /^(.+?)[\s,(]+(?:(?:on |at )?(\D*?)\s*(?:at )?)?(\d{1,2})(?:[:.](\d\d))?\s*([ap])?\.?(?:m\b\.?)?(.*?)\)?$/i.exec(String(title).trim()), all = m ? called(m[1]) : [];
        if (all.length) {
          const hour = (Number(m[3]) % 12) + (/p/i.test(m[5] || '') || (!m[5] && Number(m[3]) > 12) ? 12 : 0), at = (t) => { const d = new Date(nextAfter(t.when, Date.now()) || t.next || 0); return { h: d.getHours(), m: d.getMinutes(), day: d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase() }; };
          const fits = all.filter((t) => t.when && at(t).m === Number(m[4] || 0) && (m[5] ? at(t).h === hour : at(t).h % 12 === hour % 12)), day = /(?:sun|mon|tues|wednes|thurs|fri|satur)day/i.exec(`${m[2] || ''} ${m[6] || ''}`)?.[0].toLowerCase();
          found = fits.length > 1 && day ? fits.filter((t) => at(t).day === day) : fits;
        }
      }
      if (found.length > 1) {
        panel.show(found.map((t) => t.id));
        throw new Error(`Several tasks are called "${title}": ${found.slice(0, 6).map((t) => (t.when ? whenText(t.when, { now: Date.now() }) : 'no time')).join('; ')}. If they have said which, write its time with the title, such as ${found[0].title} at 7:00. Otherwise ask the user which one.`);
      }
      return found[0] || null;
    },
    titles: () => list.open().map((t) => `"${t.title}"`).slice(0, 25).join(', '),
    price: (task) => (skill.dear(task) ? skill.price(task) : ''),
    show: showTask,
    save({ title, prompt, when }, same) {
      const t = skill.track(() => same ? list.edit(same.id, { prompt, ...(when || !same.when ? { when } : {}) }) : list.add({ title, prompt, when, foreign: !prompt }));
      showTask(t.id);
      return t;
    },
    change(id, how) {
      if (how === 'delete') return void skill.track(() => skill.do_remove({ ids: [id], sure: true }));
      skill.track(() => {
        if (how === 'done') list.tick(id);
        else if (how === 'remind') list.edit(id, { prompt: '' });
        else list.turn(id, how === 'on');
        if (how === 'done' || how === 'off') runner.quiet([id]);
      });
      showTask(id);
    },
  };

  const starting = setTimeout(() => {
    if (list.open().length) panel.create(); // a hidden page takes a hundred megabytes, so there is none without a task
    if (list.panel.pinned && list.open().length) panel.open();
    // What rang before Bob was closed still waits for its answer.
    for (const t of list.items) if (t.on && t.rang && !t.done) runner.set(t.id, { state: 'ringing', text: `Since ${clockText(new Date(t.rang).getHours() * 60 + new Date(t.rang).getMinutes(), !h24)}`, at: t.rang });
    clock.start({ boot: true });
    runner.heed(true);
    skill.warm();
  }, process.env.BOB_TEST ? 300 : START_MS);
  ctx.onQuit(() => {
    powerMonitor.off('resume', onResume);
    powerMonitor.off('lock-screen', onLock);
    powerMonitor.off('unlock-screen', onUnlock);
    clearTimeout(wakeTimer);
    clearTimeout(starting);
    clearTimeout(nodding);
    clock.stop();
    runner.end();
    panel.quitting = true;
    list.flush();
  });

  return {
    /** The panel: toggle() opens or closes it, toggle(id, on) switches a task. */
    toggle(id, wanted) {
      if (id) return list.turn(id, wanted ?? !list.get(id)?.on);
      skill.look();
      panel.toggle();
    },
    beside: () => panel.place(), // the bar has moved
    add: (task) => {
      const t = list.add(typeof task === 'string' ? { title: task } : { ...task, when: typeof task.when === 'string' ? readWhen(task.when, { now: Date.now() }).when : task.when });
      panel.show([t.id]);
      return t;
    },
    list: () => list.items.map(view),
    remove: (...ids) => list.remove(...ids),
    run: (id) => runner.run(id, { asked: true }),
    count: () => list.count(),
    say: tell, // also when he rests
    open: (options) => panel.open(options),
    isOpen: () => panel.isOpen(),
    close: () => panel.close(),
    /** Where the list is on the screen, or null when it is put away. */
    seen: () => panel.seen(),
    inside: { list, clock, runner, panel, skill, presence, tell, refresh }, // for tests
  };
};
