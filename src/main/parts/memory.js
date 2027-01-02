'use strict';
// What Bob knows about the user: the file it is kept in, what is said about it,
// what of it goes along with a request, and its page in Bob's window.
const path = require('path');
const { Memory } = require('../memory/store');
const { memorySkill } = require('../memory/skill');
const { sureOf } = require('../self/sure');
const { toYou } = require('../memory/facts');
const pack = require('../packs/memory');
const { within, line: birthdays } = require('../memory/birthdays');
const { dayName } = require('../connect/days');

module.exports = (ctx) => {
  const { app, agent, talk, settings, home } = ctx;
  const on = () => settings.get('memory') !== false;
  const memory = new Memory({ file: path.join(app.getPath('userData'), 'memory.json'), wanted: on });
  // What he put in line himself, perhaps after reading a page, does not count as the user's words.
  const own = () => !talk.jobs?.starting || talk.jobs.starting.said;

  const skill = memorySkill({ memory, on, own, routines: agent.routines, open: () => home?.open('memory'), request: () => talk.request || 0, sure: sureOf(agent) });
  talk.use(skill);

  // --- what he keeps by himself is told with the last words of the job ------------------
  let news = null; // facts kept in this job that they have not been told of
  const told = () => {
    const text = `I’ll remember that ${news.map((k) => toYou(k.fact.text)).join(', and that ')}. Say “forget that” if I shouldn’t.`;
    news = null;
    skill.changed();
    return text;
  };
  pack.memory = {
    memory, on,
    own: () => !agent.by && talk.jobs?.current?.said !== false,
    kept: (k) => (news ||= []).push(k),
    forgot: () => skill.changed(),
  };
  // Before the session hears of it, so that both stand in one line. Only his answer is read aloud.
  agent.prependListener('caption', (c) => {
    if (!news || !['done', 'ask'].includes(c.kind) || !c.text) return;
    c.voice ??= c.text;
    c.text = `${c.text} ${told()}`;
  });
  agent.on('finished', () => news && talk.emit('caption', { kind: 'done', text: told(), voice: '' }));

  // --- what goes along with a request -------------------------------------------------------
  agent.knows = () => memory.items.map((f) => f.text).join('\n'); // for a question that says which words of a form are not theirs, see steps/goes-out.js
  let sent = new Set(), going = null; // in this conversation; and with the request on its way
  agent.lore.push(({ texts, app: program, fresh }) => {
    // A request that was cut off never reached the conversation, so what went with it goes again.
    if (going && going.after !== agent.previousId) going.ids.forEach((id) => sent.add(id));
    going = null;
    if (fresh) sent = new Set();
    const { facts, whole } = memory.along(texts.join(' '), { app: program, fresh, told: sent });
    if (facts.length) going = { after: agent.previousId, ids: facts.map((f) => f.id) };
    return memory.words(facts, { whole });
  });
  const line = (text, options) => {
    const { facts, whole } = memory.along(text, options);
    return memory.words(facts, { whole });
  };
  // The quick lane has no conversation, so each question brings its own.
  const also = talk.chat?.lore; // what they have corrected, see learned.js
  if (talk.chat) talk.chat.lore = (text) => [line(text), also?.(text)].filter(Boolean).join(' ');
  // Those who work beside him have no conversation either. One that is on websites gets only what the job itself is about.
  if (talk.jobs) {
    const more = talk.jobs.knows; // what helps with this kind of job, see forward.js
    talk.jobs.knows = (job) => {
      const known = line(job.text || '', { narrow: job.kind === 'web' });
      return [known && `[${known}]`, more?.(job)].filter(Boolean).join('\n');
    };
  }

  // --- the page ------------------------------------------------------------------------------
  const view = () => ({ on: on(), items: memory.items.map(({ id, text, at, by }) => ({ id, text, at, by })).reverse() });
  const tell = () => home?.tell('memory', view());
  let was = on();
  ctx.onSettings?.(() => was !== (was = on()) && tell()); // switched by a word: the page that is open says so as well
  memory.on('change', tell);
  home?.page('memory', {
    list: view,
    add: (text) => {
      if (!on()) throw new Error('My memory is switched off.');
      const { instead, known } = memory.add(String(text || ''));
      return { instead, known };
    },
    edit: ({ id, text } = {}) => void memory.edit(Number(id), String(text || '')),
    remove: (id) => memory.remove([Number(id)]).length,
    clear: () => memory.clear().length,
    undo: () => !!memory.undo(),
    told: tell,
    playlists: () => ctx.parts?.music?.list?.() || [], // see parts/music.js
    dropPlaylist: (id) => !!ctx.parts?.music?.forget?.(id),
    switch: (next) => {
      talk.emit('prefer', { memory: next === true });
      tell();
    },
  });
  /** The birthdays he was told of, for the answer about these days; `events` are said already. */
  const born = (from, to, about = {}) => (on() ? birthdays(within(memory.items, from, to), { dayName: (ms) => dayName(ms, Date.now()), now: Date.now(), ...about }) : '');
  return { memory, skill, born };
};
