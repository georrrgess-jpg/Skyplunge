'use strict';
// Cost coach reads the existing local ledger. Only the choices displayed
// in the review can be changed, and undo preserves later manual changes.
const { flat } = require('../easier/numbers');
const { costPeriods } = require('../cost-periods');
const { question, answer } = require('../cost-answers');
const { voice } = require('../daily/common');
const { randomUUID } = require('node:crypto');

const OPEN = /^(?:(?:open|show|bring up|go to|pull up)(?: me)? (?:the |my |your )?)?(?:cost coach|session saver|bob'?s cost coach|bob'?s spending dashboard|api spending breakdown)$|^(?:how (?:can|do) i (?:reduce|cut|lower) (?:your|bob'?s|my openai|my api) (?:costs?|spending|bill)|help me (?:reduce|cut|lower) (?:your|bob'?s|my api) costs?)$/i;
const ENABLE = /^(?:(?:(?:turn|switch) on|use|try|start|enable) (?:the )?session saver|(?:turn|switch) (?:the )?session saver on)(?: for this session)?$/i;
const DISABLE = /^(?:(?:(?:turn|switch) off|end|stop|disable) (?:the )?session saver|(?:turn|switch) (?:the )?session saver off)(?: for this session)?$/i;
const OPTIONS = [
  ['pace', 'think', ['smart', 'fast', 'careful'], 'saver'],
  ['voice', 'speak', ['natural'], 'windows'],
  ['conversation', 'call', ['natural'], 'quick'],
  ['listening', 'listen', ['live'], 'thrifty'],
];
function recommendations(settings, categories) {
  const costs = new Map(categories.map((c) => [c.kind, c.usd]));
  return OPTIONS.flatMap(([key, kind, from, to]) => {
    const was = settings.get(key);
    return from.includes(was) ? [{ key, kind, was, to, usd: costs.get(kind) || 0 }] : [];
  }).sort((a, b) => b.usd - a.usd);
}

module.exports = (ctx) => {
  const { home, settings, talk } = ctx;
  let offer, recent, changed, pending;
  const foreground = () => {
    const win = home.window();
    if (!win || win.isDestroyed?.() || !win.isFocused() || !win.isVisible()) throw Error('Bring Cost coach to the front first.');
    return win;
  };
  const review = () => JSON.stringify([!!talk.active, !!settings.sessionSaver, ...OPTIONS.map(([key]) => settings.get(key))]);
  function status() {
    // An approved extension only changes the running allowance. Keep the
    // displayed amount tied to the same counter used by withinBudget().
    const live = talk.active && Number.isFinite(ctx.agent?.limit) && Number.isFinite(ctx.agent?.spent);
    const limit = live ? ctx.agent.limit : settings.get('budget');
    const left = live ? Math.max(0, limit - ctx.agent.spent) : undefined;
    return { awake: !!talk.active, sessionSaver: !!settings.sessionSaver, easy: !!settings.sparing,
      awaitingApproval: !!ctx.agent?.approval, limit, left };
  }
  function read() {
    const purse = ctx.parts.start?.purse;
    if (!purse) throw Error('I couldn’t open my spending history.');
    const periods = costPeriods(purse.saved);
    return { ...status(), periods, session: purse.last, fullToday: purse.saved.full === periods.days.at(-1).day };
  }
  function view(data) {
    const { periods, ...stateNow } = read(), options = recommendations(settings, periods.categories.week);
    const win = home.window(), state = review();
    // A new receipt can rerank options. It must not invalidate an otherwise
    // unchanged click in flight. A new window, setting or session must.
    if (data?.opening === true || offer?.win !== win || offer?.state !== state) offer = { id: randomUUID(), win, state, options };
    const report = pending?.win === win && pending?.until > Date.now() ? pending.report : undefined;
    pending = null;
    return { ...periods, ...stateNow, id: offer.id, options, undo: recent?.id, report,
      after: settings.get('easyAfter') };
  }
  const save = (patch) => {
    settings.set(patch, { strict: true });
    if (patch.voice) {
      ctx.speaker?.rest?.();
      if (talk.active) ctx.speaker?.warm?.();
    }
    ctx.broadcast?.();
  };
  function apply({ id, keys } = {}) {
    const win = foreground();
    if (!offer || offer.id !== id || win !== offer.win || !Array.isArray(keys) || !keys.length || keys.length > OPTIONS.length) throw Error('Review these choices again.');
    const chosen = offer.options.filter((o) => keys.includes(o.key));
    if (chosen.length !== keys.length || offer.state !== review()) throw Error('Settings changed. Refresh before applying your choices.');
    if (keys.includes('voice') && settings.get('conversation') === 'natural' && !keys.includes('conversation')) throw Error('Select Quick conversation too. Natural conversation needs the natural voice.');
    save(Object.fromEntries(chosen.map((o) => [o.key, o.to])));
    offer = null;
    recent = { id: randomUUID(), chosen };
    return view();
  }
  function undo(id) {
    foreground();
    if (!recent || id !== recent.id) throw Error('That change is no longer available.');
    const restore = recent.chosen.filter((o) => settings.get(o.key) === o.to);
    const patch = Object.fromEntries(restore.map((o) => [o.key, o.was]));
    if (patch.conversation === 'natural' && (patch.voice || settings.get('voice')) !== 'natural') delete patch.conversation;
    const skipped = recent.chosen.length - Object.keys(patch).length;
    if (Object.keys(patch).length) save(patch);
    recent = null;
    return { ...view(), skipped };
  }
  function session({ id, on } = {}) {
    const win = foreground();
    if (!offer || offer.id !== id || win !== offer.win || offer.state !== review() || typeof on !== 'boolean' || on === !!settings.sessionSaver) throw Error('Check Session Saver again before changing it.');
    if (ctx.agent?.approval || talk.asked) throw Error('Answer the open question first.');
    offer = null;
    // Do not connect, wake Bob, change saved settings or touch the daily rule.
    // Stop a paid voice already in use. The live line observes the broadcast.
    settings.sessionSaver = on;
    if (on && talk.active && settings.get('voice') === 'natural') ctx.speaker?.rest?.({ settle: true });
    ctx.broadcast?.();
    return view();
  }
  home.page('coach', { view, apply, undo, session });
  // Home can be asleep, so keep one generated answer just long enough to
  // open its page. Never store a user's question or an answer in history.
  function report(text, span) {
    home.open('coach');
    pending = { win: home.window(), until: Date.now() + 10000, report: { text, span } };
  }
  const skill = {
    order: 8, brief: true,
    match(text, { wasAsked, practice } = {}) {
      if (wasAsked || practice || text.length > 110) return null;
      const words = flat(text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?/i, '');
      const asked = question(words);
      if (asked) return { care: 'soon', run: () => {
        if (ctx.agent?.approval || talk.asked) return true;
        const text = answer(asked, asked.span ? read() : status());
        if (!talk.active || home.window()?.isFocused?.()) report(text, asked.span);
        else talk.emit('local-caption', { kind:'done', text, read:false });
        return true;
      } };
      const screen = / (?:in )?full[- ]?screen$/i;
      const command = words.replace(screen, '');
      const requested = ENABLE.test(command) ? true : DISABLE.test(command) ? false : null;
      if (requested === null && !OPEN.test(command)) return null;
      return { care: 'soon', run: () => {
        // A transcript can open the review. Only the foreground button can
        // switch modes, and a repeated request never toggles by accident.
        if (requested === null) home.open('coach');
        else if (requested === !!settings.sessionSaver) report(answer({ status:true }, status()));
        else {
          const button = requested ? talk.active ? 'Use Session Saver' : 'Use next session' : 'End Session Saver';
          report('Choose “' + button + '” to confirm. Your saved settings won’t change.');
        }
        if (screen.test(words)) home.fullScreen?.(true);
        return { answer: 'Here’s Cost coach.', voice: '' };
      } };
    },
  };
  voice(talk, 'costCoach', skill);
  const update = () => {
    if (!home.window() || changed) return;
    changed = setTimeout(() => { changed = null; home.tell('coach', {}); }, 800);
    changed.unref?.();
  };
  talk.on('cost', update);
  talk.on('approval', update);
  let awake = !!talk.active;
  talk.on('state', ({ state }) => {
    const active = state !== 'off' && !!talk.active;
    if (active === awake) return;
    awake = active;
    offer = null;
    if (!active && settings.sessionSaver) {
      settings.sessionSaver = false;
      ctx.broadcast?.();
    }
    update();
  });
  ctx.onSettings(update);
  ctx.onQuit(() => { clearTimeout(changed); recent = offer = pending = null; settings.sessionSaver = false; });
  return { view, command: skill.match };
};
module.exports.recommendations = recommendations;
