'use strict';
// The page "Cost": what he costs today and this month, what was dearest in their own words, and one choice of three for
// how he works (cost-level.js), for good or for today only. It reads the books that are kept anyway (Purse in start.js,
// the history) and keeps nothing of its own on the disk. Only a press in the window in front changes a sum.
const { flat } = require('../easier/numbers');
const { costPeriods } = require('../cost-periods');
const { question, answer, NAME } = require('../cost-answers');
const { LEVELS, PACE, dayKey, levelOf, kept, estimate } = require('../cost-level');
const { voice } = require('../daily/common');

const OPEN = /^(?:(?:open|show|bring up|go to|pull up)(?: me)? (?:the |my |your )?)?(?:cost coach|session saver|costs? page|bob'?s (?:cost coach|costs|spending)|(?:bob'?s |your )?spending dashboard|api spending breakdown)$|^(?:how (?:can|do) i (?:reduce|cut|lower) (?:your|bob'?s|my openai|my api) (?:costs?|spending|bill)|help me (?:reduce|cut|lower) (?:your|bob'?s|my api) costs?)$/i;
// "Only for today": the word for the day has to be there, else it is about how he works from now on (see self/).
const TODAY = [
  [/^(?:(?:be|go|work|do it|use|take|stay)(?: on| with)? )?(?:the |your )?(?:cheapest|cheap|cheaper)(?: (?:way|step|pace|mode))?,? (?:just |only )?(?:for )?today(?: only)?$|^(?:save|don'?t waste) (?:(?:me|my|some) )?money (?:just |only )?(?:for )?today$|^spend (?:as )?(?:less|little)(?: money)?(?: as (?:you can|possible))? (?:for )?today$|^(?:(?:(?:turn|switch) on|use|try|start|enable) (?:the )?session saver|(?:turn|switch) (?:the )?session saver on)(?: for (?:this session|today))?$/i, 'cheapest'],
  [/^(?:(?:be|go|work|use|take)(?: at| on| with)? )?(?:the |your )?best(?: (?:way|step|pace|mode))?,? (?:just |only )?(?:for )?today(?: only)?$/i, 'best'],
  [/^(?:(?:(?:turn|switch) off|end|stop|disable) (?:the )?session saver|(?:turn|switch) (?:the )?session saver off)(?: for (?:this session|today))?$|^(?:go )?back to (?:your |the )?(?:usual|normal)(?: (?:way|pace|step))?(?: (?:for )?today)?$|^(?:stop|no more) (?:saving|being cheap)(?: money)?(?: (?:for )?today)?$/i, ''],
];
const SPOKEN = { cheapest: 'I go the cheapest way until midnight, with the Windows voice. After that it’s as before.', best: 'I work at my best until midnight. Thinking costs nearly twice as much.', '': 'It’s as before again.' };
const SUMS = { easyAfter: [0, 50], budget: [0.1, 100], talkLimit: [0.25, 50] };
const DAY = 864e5, MOST = 40;
const short = (s, n = 90) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

module.exports = (ctx) => {
  const { home, settings, talk } = ctx;
  let changed, pending, midnight, asides = []; // questions and jobs beside: { text, usd, at }, only as long as he runs
  const foreground = () => {
    const win = home.window();
    if (!win || win.isDestroyed?.() || !win.isFocused() || !win.isVisible()) throw Error('Bring my window to the front first.');
  };
  const today = () => settings.today?.() || '';

  // --- what was dearest -----------------------------------------------------------------------------------
  // Jobs are in the history with what they cost. Questions and what he does beside are not, so those are kept in mind.
  function note(text, spent) {
    // Without a history nothing they said is kept, not here either. What a private window is about never is.
    if (!text || !spent || settings.get('keepUndo') === 0 || ctx.agent?.assistPrivate?.()) return;
    asides = [{ text: short(text), spent, at: Date.now() }, ...asides.filter((a) => a.spent !== spent)].slice(0, MOST);
  }
  if (talk.chat?.ask) {
    const ask = talk.chat.ask.bind(talk.chat);
    talk.chat.ask = (text, options) => {
      const going = ask(text, options);
      note(text, talk.chat.last); // its bill is there from the first moment, and grows
      return going;
    };
  }
  talk.on('caption', (c) => c.kind === 'done' && c.title && c.spent && note(c.title, c.spent));
  const forget = () => { asides = []; pending = null; };
  for (const event of ['account-changed', 'history-cleared']) talk.on(event, () => { forget(); update(); });
  function dearest(now = Date.now()) {
    const { journal } = ctx.parts.undo?.inside || {};
    let jobs = [];
    if (journal && settings.get('keepUndo') !== 0) {
      journal.load();
      jobs = journal.jobs.filter((j) => j.usd > 0 && j.text && !j.assistAccess);
    }
    const beside = settings.get('keepUndo') === 0 ? [] : asides;
    const all = [...jobs.map(({ text, usd, at }) => ({ text: short(text), usd, at })), ...beside.map(({ text, spent, at }) => ({ text, usd: spent.usd || 0, at }))];
    return all.filter((x) => x.usd > 0.0005 && now - x.at < 7 * DAY).sort((a, b) => b.usd - a.usd).slice(0, 3);
  }

  // --- the page --------------------------------------------------------------------------------------------
  function status() {
    // A yes to "may I spend more" raises only the running limit, so the sum shown is the one he really goes by.
    const live = talk.active && Number.isFinite(ctx.agent?.limit) && Number.isFinite(ctx.agent?.spent);
    const limit = live ? ctx.agent.limit : settings.get('budget');
    return { awake: !!talk.active, level: today() || levelOf(settings.get('pace')), usual: levelOf(settings.values?.pace ?? settings.get('pace')), today: today(), easy: !!settings.sparing, limit, left: live ? Math.max(0, limit - ctx.agent.spent) : undefined };
  }
  function read() {
    const purse = ctx.parts.start?.purse;
    if (!purse) throw Error('I couldn’t open my books. Close me and start me again.');
    return { purse, periods: costPeriods(purse.saved) };
  }
  /** The month at the rate of the days so far, counted from the first one with a cost in it. */
  function month(saved, usd, now = new Date()) {
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const first = Object.keys(saved.days || {}).filter((d) => d.startsWith(key)).sort()[0], from = first ? Number(first.slice(-2)) : now.getDate();
    return (usd / Math.max(1, now.getDate() - from + 1)) * (days - from + 1);
  }
  function view() {
    const { purse, periods } = read(), get = (k) => settings.get(k), state = status();
    const report = pending && pending.until > Date.now() ? pending.report : undefined;
    pending = null;
    return {
      ...state, report, days: periods.days.map(({ day, usd }) => ({ day, usd })), spent: periods.today, soFar: periods.month, rate: month(purse.saved, periods.month),
      week: periods.categories.week, dearest: dearest(), price: periods.categories.week.length ? estimate(periods.days.map((d) => ({ rows: d.rows, at: purse.saved.kinds?.[d.day]?.at })), (k) => settings.values?.[k] ?? get(k)) : null,
      kept: kept(get), careful: get('pace') === 'careful', fullToday: purse.saved.full === periods.days.at(-1).day,
      sums: Object.fromEntries(Object.keys(SUMS).map((k) => [k, get(k)])), natural: get('conversation') === 'natural', session: purse.last,
    };
  }
  /** Everything that hears what changed: the voice in use, the live line, the pages. */
  function spread(before) {
    if (settings.get('voice') !== before) {
      ctx.speaker?.rest?.({ settle: true });
      if (talk.active) ctx.speaker?.warm?.();
    }
    ctx.broadcast?.();
    wait();
  }
  function choose(level, only) {
    const before = settings.get('voice');
    // Days that don't say yet at which pace they were spent were spent at the one that is about to go.
    for (const day of Object.values(ctx.parts.start?.purse?.saved.kinds || {})) day.at ??= settings.get('pace');
    if (only) settings.forToday(level);
    else {
      // Pressed again, Cheapest takes along what they had kept.
      const more = level === 'cheapest' && kept((k) => settings.get(k)).length ? { voice: settings.get('voice') === 'off' ? 'off' : 'windows', conversation: 'quick', listening: 'thrifty' } : {};
      settings.set({ pace: PACE[level], ...more, costToday: {} }, { strict: true });
    }
    spread(before);
  }
  home.page('coach', {
    view,
    /** @param level 'best', 'balanced' or 'cheapest', and '' with `only` for as usual @param only for today */
    level({ level, only } = {}) {
      foreground();
      if (typeof only !== 'boolean' || !(LEVELS.includes(level) || (only && level === ''))) throw Error('Choose one of the three.');
      choose(level, only);
      return view();
    },
    sum({ key, usd } = {}) {
      foreground();
      const [least, most] = Object.hasOwn(SUMS, key) ? SUMS[key] : [];
      if (least === undefined) throw Error('I don’t know that limit.');
      if (typeof usd !== 'number' || !Number.isFinite(usd) || usd > most || (usd < least && !(key === 'easyAfter' && usd === 0))) throw Error(`Between $${least} and $${most}, please.`);
      settings.set({ [key]: Math.round(usd * 100) / 100 }, { strict: true });
      if (key === 'budget') ctx.agent?.newBudget?.();
      ctx.broadcast?.();
      return view();
    },
  });

  // --- asked aloud ------------------------------------------------------------------------------------------
  // His window can be asleep, so an answer waits a moment for the page to open. It is never written down.
  function report(text) {
    home.open('coach');
    pending = { until: Date.now() + 10000, report: text };
  }
  const skill = {
    order: 8, brief: true,
    match(text, { wasAsked, practice } = {}) {
      if (wasAsked || practice || text.length > 110) return null;
      const words = flat(text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?/i, '');
      const asked = question(words);
      if (asked) return { care: 'soon', run: () => {
        if (ctx.agent?.approval || talk.asked) return true;
        const said = answer(asked, { ...status(), ...(asked.span && { periods: read().periods }) });
        if (!talk.active || home.window()?.isFocused?.()) report(said);
        else talk.emit('local-caption', { kind: 'done', text: said, read: false });
        return true;
      } };
      const screen = /,? (?:in )?full[- ]?screen$/i, command = words.replace(screen, '').replace(/,? please$/i, '');
      const [, level] = TODAY.find(([re]) => re.test(command)) || [];
      if (level !== undefined) return { care: 'soon', run: () => {
        if (ctx.agent?.approval || talk.asked) return true;
        const same = level === today();
        if (!same) choose(level, true);
        return { answer: same ? answer({ status: true }, status()) : SPOKEN[level] };
      } };
      if (!OPEN.test(command)) return null;
      return { care: 'soon', run: () => {
        home.open('coach');
        if (screen.test(words)) home.fullScreen?.(true);
        return { answer: 'Here’s what I cost.', voice: '' };
      } };
    },
  };
  voice(talk, 'costCoach', skill);

  // --- keeping up -------------------------------------------------------------------------------------------
  const update = () => {
    if (!home.window() || changed) return;
    changed = setTimeout(() => { changed = null; home.tell('coach', {}); }, 800);
    changed.unref?.();
  };
  /** A step for today is over at midnight. Nothing asks for that all day long: one clock is set for it. */
  function wait() {
    clearTimeout(midnight);
    if (!today()) return;
    const voice = settings.get('voice');
    midnight = setTimeout(() => { spread(voice); talk.live?.changed?.(); }, new Date().setHours(24, 0, 1, 0) - Date.now());
    midnight.unref?.();
  }
  wait();
  // The books say at which pace a day was spent, so that another step can be worked out from it honestly.
  talk.on('cost', (usd) => {
    const day = usd > 0 && ctx.parts.start?.purse?.saved.kinds?.[dayKey()];
    if (day) day.at = settings.sparing ? 'saver' : settings.get('pace');
  });
  for (const event of ['cost', 'approval', 'state']) talk.on(event, update);
  ctx.onSettings(() => { if (settings.get('keepUndo') === 0) asides = []; wait(); update(); });
  ctx.onQuit(() => { clearTimeout(changed); clearTimeout(midnight); forget(); });
  return { view, command: skill.match, NAME };
};
