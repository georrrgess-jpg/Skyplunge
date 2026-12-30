'use strict';
// A phrase and a private page at startup. Windows readers load after a request.
// The quiet notice listens for an event signal, never the contents of a dump.
const { voice, page, record } = require('../daily/common');
const name = 'pc-doctor';
function command(text) {
  const s = text.trim().replace(/^(?:(?:hey )?bob[, ]+)?(?:please )?/i, '').replace(/[.!?]+$/, '');
  if (/^(?:(?:show(?: me)?|open|start) )?(?:the )?pc doctor$/i.test(s)) return 'open';
  if (/^(?:why (?:did|does) (?:it|(?:my |the |this )?(?:pc|laptop|computer|app|program|windows)) (?:crash|restart|reboot|shut down|freeze|keep crashing)|(?:what caused|explain|check) (?:my |this |the )?(?:last |recent )?(?:crash|unexpected restart|blue screen))$/i.test(s)) return 'scan';
}
module.exports = (ctx, deps = ctx.pcDoctorTest || {}) => {
  const { home, talk, agent } = ctx;
  const electron = () => ctx.electron || require('electron');
  const eligible = () => !agent.assistPrivate?.() && !talk.fromPreviousAccount?.();
  const now = deps.now || Date.now;
  let timer, watchTimer, subscription, db, operation, report, raw, checking, request, closed = false;
  let lastNotice = 0, notification, listening = false, recent = 0;
  const pc = () => deps.windows || require('../pc-doctor/windows');
  const library = () => require('../pc-doctor/diagnose');
  const trial = () => require('../pc-doctor/watch');
  const owner = () => require('../browser-link/activity').ownerOf(ctx);
  const store = () => db ||= deps.store || record(ctx, name);
  const state = (key = owner()) => store().read()?.users?.[key] || {};
  function save(value, key = owner()) {
    const data = store().read(), users = data.users || {};
    if (!users[key] && Object.keys(users).length >= 20) throw Error('Remove older PC Doctor records first.');
    store().put({ ...data, users: { ...users, [key]: value } });
  }
  const notices = () => store().read()?.notices !== false;
  const testing = !deps.monitor && (!ctx.isWin || process.env.BOB_TEST_HOME || process.env.BOB_TEST);
  function offer(line) {
    if (!eligible() || !notices() || now() - lastNotice < 5 * 60000 || closed) return;
    const { Notification } = electron();
    if (!Notification?.isSupported?.()) return;
    lastNotice = now();
    notification?.close();
    const item = notification = new Notification({ title: 'PC Doctor', body: line, silent: true });
    item.on('click', () => { if (eligible() && !closed) open(true); });
    item.on('close', () => { if (notification === item) notification = null; });
    item.show();
  }
  function schedule() {
    clearTimeout(watchTimer);
    if (closed || testing || !eligible()) return;
    const t = state().trial;
    if (t?.mode !== 'watching' || !t.due) return;
    watchTimer = setTimeout(background, Math.max(60000, Math.min(2147483000, t.due - now())));
    watchTimer.unref?.();
  }
  // Only explicit trial approval enables this scan. No data is sent or stored from a scan.
  async function background() {
    if (closed || checking || operation || !eligible()) return;
    try {
      const key = owner();
      let previous = state(key);
      if (!['watching', 'likely', 'pending'].includes(previous.trial?.mode)) return;
      checking = new AbortController();
      const { signal } = checking;
      const guard = () => {
        if (signal.aborted || key !== owner() || closed || !eligible()) throw Error('This PC Doctor check has ended.');
      };
      previous = await trial().recover(previous, value => save(value, key), pc(), now, guard);
      if (previous.trial?.mode !== 'watching' && previous.trial?.mode !== 'likely') {
        if (visit.active()) home.tell(name, { refresh: true });
        return;
      }
      const data = await pc().scan(signal);
      guard();
      await trial().inspect(data, previous, value => {
        save(value, key);
        if (key === owner() && !closed) {
          offer('There’s an update on the step you tried.');
          if (visit.active()) home.tell(name, { refresh: true });
        }
      }, pc(), now, guard);
    } catch {} finally { checking = null; try { schedule(); } catch {} }
  }
  function stopNotices() {
    subscription?.();
    subscription = null;
    notification?.close();
    notification = null;
    listening = false;
  }
  async function begin() {
    if (testing || closed) return;
    stopNotices();
    try {
      const active = eligible() && state().trial;
      if (notices() || active && !active.system) {
        subscription = (deps.monitor || require('../pc-doctor/notices').subscribe)(() => {
          try {
            if (!eligible() || closed) return;
            offer('A program stopped unexpectedly. See what Windows recorded.');
            if (!state().trial?.system && now() - recent > 120000) { recent = now(); void background(); }
          } catch {}
        });
        listening = !!subscription;
      }
      if (active) void background();
      if (notices() && await pc().restarted()) offer('Windows restarted unexpectedly. See what it recorded.');
    } catch {}
  }
  function reset() {
    operation?.abort();
    raw = report = null;
  }
  function open(scan, only) {
    if (!eligible()) return;
    request = scan ? { until: now() + 30000, only } : null;
    if (visit.active()) { home.open(); home.tell(name, { refresh: true }); }
    else home.open(name);
  }
  function view(more = {}) {
    const auto = request?.until > now(), only = auto ? request.only : '';
    request = 0;
    if (!eligible()) throw Error('Leave private mode and open PC Doctor again.');
    return { ...trial().summary(state()), auto, only, notices: notices(), listening, checked: !!raw, report,
      cloud: !!ctx.settings.key?.(), supported: !!ctx.isWin || !!deps.windows, ...more };
  }
  async function consent(question, guard) {
    guard();
    if (agent.approval || talk.jobs?.starting) throw Error('Finish the current question first.');
    const result = await agent.consent(question);
    guard();
    return result?.yes === true;
  }
  function action(fn) {
    return async (data, check) => {
      if (operation || checking) throw Error('Finish the current check first.');
      const key = owner(), run = operation = new AbortController(), { signal } = run;
      const guard = () => {
        check(true);
        if (signal.aborted || closed || key !== owner() || !eligible()) throw Error('Open PC Doctor again.');
      };
      try {
        guard();
        const next = await fn({ data, guard, key, signal, yes: question => consent(question, guard), put: value => save(value, key) });
        guard();
        return view(next);
      } finally {
        operation = null;
        try { schedule(); } catch {}
      }
    };
  }
  function selected(data) {
    if (!report?.choices.length || data?.at !== report.at) throw Error('Choose a failure first.');
    return report;
  }
  async function choose(index, guard) {
    if (!raw || !Number.isInteger(index) || index < 0 || index >= 30) throw Error('Choose a failure first.');
    const item = library().explain(raw, now(), index);
    if (item.cause === 'power-state' && item.guide === 'driver' && !index) item.offer = await pc().eligible().catch(() => false);
    guard();
    report = item;
  }
  const visit = page(ctx, name, {
    view: () => view(),
    scan: action(async ({ data: choice, guard, signal, put }) => {
      const data = await pc().scan(signal);
      guard();
      await trial().recover(state(), put, pc(), now, guard);
      await trial().inspect(data, state(), put, pc(), now, guard);
      guard();
      raw = data;
      await choose(0, guard);
      if (['pc', 'app'].includes(choice?.only)) {
        const index = report.choices.findIndex(r => r.kind === choice.only);
        if (index > 0) await choose(index, guard);
        else if (index < 0) report = { choices: [], missing: report.missing };
      }
    }),
    select: action(({ data, guard }) => choose(data.index, guard)),
    notices: action(async ({ data }) => {
      if (typeof data.on !== 'boolean') throw Error('Choose whether to receive notices.');
      store().put({ ...store().read(), notices: data.on });
      void begin();
    }),
    guide: action(({ data }) => ({ guide: require('../showme/crash').guide(data.id) })),
    source: action(async ({ data }) => {
      const item = selected(data);
      await electron().shell.openExternal(library().sources[item.source][0]);
    }),
    explain: action(async ({ data, yes, signal, guard }) => {
      const item = selected(data);
      if (!item.rare) throw Error('This code already has a local explanation.');
      const payload = { code: item.code, module: /^[a-z0-9_.+-]{1,76}\.(dll|exe|sys|ocx)$/i.test(item.module) ? item.module : '', version: item.version };
      if (!await yes('Send only the displayed code, valid module name and version to OpenAI once for an explanation?')) return;
      guard();
      const answer = await (deps.ask || require('../daily/common').ask)(ctx,
        'Explain this Windows code in plain English. Return {"meaning":"one short tentative sentence"} only. No advice, actions, links or commands. Say if uncertain.',
        payload, signal, 500);
      guard();
      if (typeof answer?.meaning !== 'string' || !answer.meaning.trim() || answer.meaning.length > 360 ||
          /https?:|www\.|[\r\n<>\\]|(?:powershell|cmd\.exe|regedit|download|install|disable|delete|execute|registry)\b/i.test(answer.meaning))
        throw Error('I couldn’t verify a plain explanation. Use the Microsoft reference instead.');
      item.meaning = answer.meaning.trim();
    }),
    try: action(async ({ data, yes, signal, guard, put }) => {
      const item = selected(data);
      if (!item.offer) throw Error('Refresh the latest report first.');
      await trial().apply(item, state(), put, guard, yes, signal, pc(), now);
    }),
    observe: action(async ({ data, yes, put }) => {
      const item = selected(data);
      if (!await yes('Keep an encrypted note that you tried this step and check Windows for this failure while Bob runs?')) return;
      trial().observe(item, state(), put, now);
      if (!listening && !testing) void begin();
    }),
    undo: action(async ({ yes, put, guard }) => {
      if (!state().trial?.plan || !await yes('Restore the High Performance plan if Balanced is still selected?')) return;
      await trial().undo(state(), put, pc(), now, false, guard);
    }),
    finish: action(async ({ yes, put }) => {
      const previous = state();
      if (!previous.trial || !await yes('End this check, leave current settings in place and stop automatic undo?')) return;
      put(trial().change(previous, null, 'Ended the check and left current settings in place.', now()));
      if (!notices()) stopNotices();
    }),
    forget: action(async ({ key, yes }) => {
      if (state().trial) throw Error('End the check or undo the change first.');
      if (!await yes('Remove your saved PC Doctor notes? Windows keeps its original logs.')) return;
      const data = store().read();
      delete data.users?.[key];
      store().put(data);
      require('../safe-file').forget(require('node:path').join(ctx.app.getPath('userData'), name + '-private.json'));
      raw = report = null;
    }),
  }, reset);
  voice(talk, name, { order: 7.06, brief: 'explain a Windows or program crash', match(text, info = {}) {
    const intent = command(text);
    if (!intent || info.wasAsked || info.practice) return;
    return { care: 'certain', run() {
      if (!['typed', 'spoken'].includes(info.direct) || agent.approval || talk.jobs?.starting) return true;
      if (!eligible()) return { answer: 'Leave private mode to check Windows.' };
      open(intent === 'scan', /\b(?:pc|windows|restart|blue screen|computer|laptop|reboot)\b/i.test(text) ? 'pc' : /\b(?:app|program)\b/i.test(text) ? 'app' : '');
      return { answer: intent === 'scan' ? 'I’ll check the Windows records on this PC.' : 'Here’s PC Doctor.' };
    } };
  } });
  const changed = () => {
    request = 0;
    checking?.abort();
    clearTimeout(watchTimer);
    if (visit.active()) home.tell(name, { expired: true });
    visit.close();
    reset();
  };
  talk.on('account-changed', () => { changed(); void begin(); });
  talk.on('stopped', () => operation?.abort());
  if (!testing) {
    timer = setTimeout(begin, 45000);
    timer.unref?.();
  }
  ctx.onQuit(() => {
    closed = true;
    clearTimeout(timer);
    changed();
    stopNotices();
  });
  return { command };
};
