'use strict';
// Cost coach reads the existing local ledger. Only the choices displayed
// in the review can be changed, and undo preserves later manual changes.
const { flat } = require('../easier/numbers');
const { week } = require('./start');
const { randomUUID } = require('node:crypto');

const OPEN = /^(?:(?:open|show|bring up|go to|pull up)(?: me)? (?:the |my |your )?)?(?:cost coach|bob'?s cost coach|bob'?s spending dashboard|api spending breakdown)$|^(?:how (?:can|do) i (?:reduce|cut|lower) (?:your|bob'?s|my openai|my api) (?:costs?|spending|bill)|help me (?:reduce|cut|lower) (?:your|bob'?s|my api) costs?)$/i;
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
  let offer, recent, changed;
  const foreground = () => {
    const win = home.window();
    if (!win || win.isDestroyed?.() || !win.isFocused() || !win.isVisible()) throw Error('Bring Cost coach to the front first.');
    return win;
  };
  function view() {
    const purse = ctx.parts.start?.purse;
    if (!purse) throw Error('I couldn’t open my spending history.');
    const at = Date.now(), days = week(purse.saved.days, null, at), weekCost = purse.where(7, at);
    const options = recommendations(settings, weekCost);
    offer = { id: randomUUID(), win: home.window(), options };
    return {
      id: offer.id, options, undo: recent?.id, days, session: purse.last,
      ...purse.view(at), categories: { today: purse.where(1, at), week: weekCost, month: purse.where('month', at) },
      limit: settings.get('budget'), easy: !!settings.sparing, after: settings.get('easyAfter'),
    };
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
    if (chosen.length !== keys.length || chosen.some((o) => settings.get(o.key) !== o.was)) throw Error('Settings changed. Refresh before applying your choices.');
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
  home.page('coach', { view, apply, undo });
  const skill = {
    order: 8, brief: true,
    match(text, { wasAsked } = {}) {
      if (wasAsked || text.length > 110) return null;
      const words = flat(text).replace(/^(?:(?:can|could|would|will) you )?(?:please )?/i, '');
      const screen = / (?:in )?full[- ]?screen$/i;
      if (!OPEN.test(words.replace(screen, ''))) return null;
      return { care: 'soon', run: () => {
        home.open('coach');
        if (screen.test(words)) home.fullScreen?.(true);
        return { answer: 'Here’s Cost coach.', voice: '' };
      } };
    },
  };
  talk.use(skill);
  const update = () => {
    if (!home.window() || changed) return;
    changed = setTimeout(() => { changed = null; home.tell('coach', {}); }, 800);
    changed.unref?.();
  };
  talk.on('cost', update);
  ctx.onSettings(update);
  ctx.onQuit(() => { clearTimeout(changed); recent = offer = null; });
  return { view, command: skill.match };
};
module.exports.recommendations = recommendations;
