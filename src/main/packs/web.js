'use strict';
// Web work in Bob's own browser, out of sight, while the user keeps the mouse. The work is in ../web.

function titled(rest) {
  const m = /^\s*([^:\n]{2,60}?)\s*:\s+([^]{3,})$/.exec(rest);
  const text = (m ? m[2] : rest).trim();
  if (text.length < 3) throw new Error('browse needs a title, a colon and the request');
  return { title: m ? m[1] : '', text: text.slice(0, 2000) };
}

module.exports = {
  order: 70,
  when: /\b(?:background|while (?:i|we)\b|meanwhile|compare|cheapest|best (?:price|deal)|prices?|in stock|availab\w+|reviews?|shop(?:s|ping)?|flights?|hotels?|trains?|rent(?:al)?s?|listings?|websites?|web ?pages?|online|fill (?:in|out)|sign up|book|reserve|order (?:me |us )?(?:an?|some|more|new|two|three|\d+)|research|plan (?:me |us )?an? (?:\w+ )?(?:trip|holiday|vacation|weekend|route)|find (?:me )?(?:an?|some)|find out (?:which|what|who|when|where|how)|opening hours|collect|every page|all (?:the )?pages)\b|\b[\w-]+\.(?:com|org|net|io|co|ca|uk|de|fr|eu|gov)\b/i,
  section: `browse TITLE: REQUEST   a helper does it on websites, in a hidden browser, while the user keeps the mouse: search, compare, collect lists, fill in forms up to the last press, which stays theirs. It knows only what you write here and has its own sign-ins. Prefer it when their open windows are not needed. Then \`gather\` if you need the result, else \`done\`.`,
  ops: {
    browse: {
      quiet: true,
      lasting: () => true,
      parse: titled,
      describe: () => '',
      run: async (agent, { title, text }, { batch, signal }) => {
        if (!agent.web) throw new Error('that is not possible here');
        if (agent.settings.get('approval') === 'always') await agent.permit(`Do this in the background browser: “${text.slice(0, 160)}”?`, signal);
        agent.web.start(text, { title, own: !agent.interrupted });
        batch.notes.push(`“${title || text.slice(0, 40)}” is under way in the background. The user is told when it is done.`);
      },
    },
  },
};
