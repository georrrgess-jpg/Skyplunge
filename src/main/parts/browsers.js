'use strict';
// Which browser is theirs. "Always use Chrome", "I use Chrome", "not in Edge": kept for good, on the
// spot, and told to the model, so that no page ever opens in another one again. The choice itself is
// made in ../browsers.js; it also stands under "How I work" in the settings.
const { namedIn, keyFor } = require('../browsers');
const { titled } = require('../phrases');

const LATELY = 3 * 60e3; // the page they mean by "no, in Chrome"

module.exports = (ctx) => {
  const { agent, talk, settings, home } = ctx, { browsers } = agent;
  if (!browsers?.heard) return {};
  /** What they have told his memory, for as long as nothing was chosen. */
  const remembered = () => {
    const items = settings.get('memory') === false ? [] : ctx.parts?.memory?.memory?.items || [];
    for (const { text } of [...items].reverse()) {
      const { use, lasting, only } = namedIn(String(text).replace(/^(?:the user|they|user) /i, 'i ').replace(/^i (use|prefer|like|want)s\b/i, 'i $1'));
      if (use && lasting && only) return use;
    }
    return '';
  };
  browsers.chosen = () => keyFor(settings.get('browser')) || remembered();
  browsers.running = () => ctx.input?.listWindows?.().map((w) => w.exe) || [];
  const keep = (key) => settings.get('browser') !== key && talk.emit('prefer', { browser: key });

  let news = '';
  browsers.learned = (key) => {
    keep(key);
    news = `I’ll open pages in ${titled(key)} from now on.`;
  };
  browsers.decided = keep;
  // Told with the last words of the job, but not read aloud.
  agent.prependListener?.('caption', (c) => {
    if (!news || c.kind !== 'done' || !c.text) return;
    c.voice ??= c.text;
    c.text = `${c.text} ${news}`;
    news = '';
  });

  // One line for the model, when a conversation begins and when it changes.
  let told = '';
  agent.lore?.push(({ fresh }) => {
    const key = browsers.wanted();
    if (fresh) told = '';
    if (!key || key === told) return '';
    told = key;
    return `Their browser is ${titled(key)}: \`open\` uses it by itself. Work in its windows and no other browser's, unless they name one.`;
  });

  talk.use({
    order: 14, // before the memory: "remember to use Chrome" is a choice, not only a fact
    match(text, { wasAsked = false } = {}) {
      const said = namedIn(text);
      if (wasAsked || !said.only || !said.lasting) return null;
      const running = !!agent.running; // then the job hears of it as well
      return !running && {
        care: 'soon',
        run: async () => {
          const key = said.use || browsers.other(said.not);
          if (!key || !browsers.find(key)) return { answer: key ? `I can’t find ${titled(key)} on this PC. I’ll use it as soon as it is installed.` : 'I can’t find another browser on this PC.' };
          keep(key);
          // "I said use Chrome!": the page that just went to the wrong one comes along.
          const { steps = [], at = 0 } = talk.last || {}, page = steps.at(-1), url = page?.opened || (page?.kind === 'open' && page.target);
          if (/^https?:/.test(url || '') && Date.now() - at < LATELY && page.browser !== key && agent.openedIn !== key) {
            await agent.open(url);
            return { answer: `Here it is in ${titled(key)}, and that’s where I’ll open everything from now on.` };
          }
          return { answer: `Got it. Links and searches open in ${titled(key)} from now on.` };
        },
      };
    },
  });
  return { chosen: () => browsers.chosen(), page: () => home?.open('settings') };
};
