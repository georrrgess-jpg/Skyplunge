'use strict';
// Answers from the internet that need no model: the scores of games, for one. See ../live.
const { Feed } = require('../live/feed');
const { Fans } = require('../live/fans');
const { Scores } = require('../live/scores');
const { ScoreSkill } = require('../live/skill');
const { Watch } = require('../live/watch');
const { Money } = require('../live/money');
const { News } = require('../live/news');
const { Sun } = require('../live/sun');

const LINGER_MS = 6000; // awake after a word that nobody was there to hear, if only for that

module.exports = (ctx, more = {}) => {
  const { talk, wake, rest, windows, listen, onQuit } = ctx;
  const fetch = more.fetch || ((url, options) => require('electron').net.fetch(url, options)); // Electron's own goes through the proxy of the PC
  const feed = new Feed({ fetch, ...more.feed });
  const fans = new Fans({ memory: () => ctx.parts.memory });
  const scores = new Scores({ feed, fans });
  const widgets = () => ctx.parts.widgets;

  /** Says something by himself. Asleep, he gets up for it and lies down again. */
  async function tell({ text, card }) {
    const slept = !talk.active;
    if (slept && (await wake?.({ quiet: true })) === false) return;
    talk.emit('caption', { kind: 'say', text, card });
    if (!slept) return;
    const { request } = talk, still = () => talk.active && talk.request === request;
    const lie = () => {
      if (!still() || talk.stt?.wanted || talk.agent?.running) return; // somebody has begun to talk to him
      if (talk.voice?.talking?.()) return void (nap = setTimeout(lie, 1000));
      rest?.();
    };
    nap = setTimeout(lie, more.linger ?? LINGER_MS);
  }
  let nap = null;

  const watch = new Watch({ feed, widgets, tell: (news) => void tell(news).catch((e) => console.error('The score was not told:', e.message)) });
  let chatted = 0;
  talk.on('caption', (c) => c.kind === 'stream' && (chatted = Date.now()));
  const skill = new ScoreSkill({
    scores, fans, feed, watch, request: () => talk.request || 0,
    own: () => !talk.jobs?.starting || talk.jobs.starting.said,
    busy: () => !talk.agent?.running && talk.setState('thinking', 'Checking the score'),
    chatted: () => chatted, changed: () => ctx.parts.memory?.skill?.changed?.(), pinnable: () => !!widgets()?.put,
  });
  talk.use(skill);
  talk.on('stopped', () => (skill.asked = null)); // whatever he wanted to know

  const country = () => ctx.app?.getLocaleCountryCode?.() || 'US';
  const money = new Money({ fetch, country, ...more.money }), news = new News({ fetch, ...more.news }), sun = new Sun({ weather: () => talk.weather });
  for (const [i, one] of [money, news, sun].entries()) talk.use({ order: 48.001 + i / 1000, brief: true, match: (text, about) => one.match(text, about) });

  let active = false;
  talk.on('state', ({ state }) => {
    if (state !== 'off' && !active) skill.warm(); // just woken
    active = state !== 'off';
  });
  listen?.(() => windows().island, 'island:pinscore', (id) => skill.pin(String(id)));
  onQuit?.(() => (watch.stop({ keep: true }), clearTimeout(nap)));
  return { tell, feed, fans, scores, watch, skill, money, news, sun };
};
