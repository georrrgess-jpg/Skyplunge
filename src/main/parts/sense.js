'use strict';
// What sort of thing do they want? Joins ../sense to the widgets, the tasks, the board and the
// painter, and keeps what "no, I meant a timer" has taught him.
const path = require('path');
const { read, writeSync } = require('../safe-file');
const { SenseSkill, learnt } = require('../sense/skill');
const { sense, lineFor, taught } = require('../sense/kind');
const { zoneOf } = require('../facts');
const { CLOCK24, MONTH_FIRST } = require('../tasks/skill');

const ZONES = { eastern: 'America/New_York', pacific: 'America/Los_Angeles', central: 'America/Chicago', mountain: 'America/Denver', utc: 'UTC', gmt: 'UTC' };

module.exports = (ctx) => {
  const { app, agent, talk, settings } = ctx;
  const file = path.join(app.getPath('userData'), 'sense.json');
  const kept = () => {
    try {
      const all = read(file)?.learnt;
      return Object.fromEntries(Object.entries(all || {}).filter(([k, v]) => k.length <= 120 && typeof v === 'string'));
    } catch {
      return {}; // nothing learnt yet
    }
  };
  const canvas = () => ctx.parts.canvas, holo = () => ctx.parts.holo;

  const skill = new SenseSkill({
    cards: () => ctx.parts.widgets?.inside, tasks: () => ctx.parts.tasks?.inside, // both start after this
    zoneOf: (n) => ZONES[String(n).toLowerCase()] || zoneOf(n) || '', h24: CLOCK24(), monthFirst: MONTH_FIRST(),
    newest: () => ctx.parts.hand?.latest?.()?.kind || '',
    own: () => !talk.jobs?.starting || talk.jobs.starting.said,
    async others(text) {
      for (const s of talk.skills) {
        if (s === skill) continue;
        const found = s.match(text, { running: agent.running, wasAsked: false, spoken: true }), told = found && (await found.run());
        if (told) return told;
      }
      return null;
    },
    board: { id: () => canvas()?.current?.()?.id || 0, close: () => canvas()?.close() },
    holo: { id: () => holo()?.current?.()?.key || 0, close: () => holo()?.close() },
    painting: () => !!agent.studio?.job, stopPainting: () => agent.studio?.job?.stop.abort(),
    job: () => (agent.running ? agent.wish || '' : ''), stopJob: () => agent.halt(),
    note: (text) => agent.note(text), wipe: () => talk.inked && talk.wipe?.(),
    learnt: kept(),
    learn(words, thing) {
      if (settings.get('memory') === false) return; // he is not to remember things
      skill.learnt = learnt(skill.learnt, words, thing);
      try {
        writeSync(file, JSON.stringify({ learnt: skill.learnt }));
      } catch (e) {
        console.error('Could not keep what a wording means:', e.message);
      }
    },
  });
  talk.use(skill);
  taught.read = (text) => skill.read(text);
  // What takes the model hears in one line what it is about, so that a timer does not become a drawing.
  agent.lore?.push(({ texts, wish }) => {
    const s = texts[0] && texts.length === 1 && texts[0] === (wish || texts[0]) ? skill.read(texts[0]) : null, line = s ? lineFor(s, texts[0]) : '';
    return line && (s.sure >= 0.8 || s.make) ? line : '';
  });
  // "Stop it" with nothing going on but the timer they have just set, or the window he keeps an eye on.
  talk.letGo = (text) => ctx.parts.notice?.stopped(text) || (agent.running || talk.busy > 0 || agent.studio?.job || talk.voice?.talking?.() ? null : ctx.parts.numbers?.stopped() || ctx.parts.manner?.stopped(text) || skill.letGo(text));
  // The first sentence of the day should not wait for the patterns to be made ready.
  // One after the other: all at once they hold everything up for a quarter of a second.
  const first = ['make a timer for my trip', 'count down to my birthday', 'make a table with names and scores', 'no, I meant a timer'];
  let warm = 0;
  const practise = (ms) => (warm = setTimeout(() => (skill.find(first[0]) || sense(first[0]), first.shift(), first.length && practise(60)), ms)).unref?.();
  practise(process.env.BOB_TEST ? 0 : 4500);
  ctx.onQuit(() => clearTimeout(warm));

  /** Forgets what one wording means, or all of them. */
  const unlearn = (wording) => {
    const n = Object.keys(skill.learnt).length;
    skill.learnt = wording === undefined ? {} : Object.fromEntries(Object.entries(skill.learnt).filter(([k]) => k !== wording));
    if (n) writeSync(file, JSON.stringify({ learnt: skill.learnt }));
    return n;
  };
  /** One wording means this again. */
  const relearn = (wording, thing) => {
    skill.learnt = { ...skill.learnt, [wording]: thing };
    writeSync(file, JSON.stringify({ learnt: skill.learnt }));
  };
  return { unlearn, relearn, length: (id, text) => skill.length(id, text), forget: () => (skill.learnt = {}), reset: () => (skill.reset(), (skill.learnt = {})), inside: { skill } };
};
