'use strict';
// Things that are made inside other programs by a helper of their own, see ../parts/craft.js. The model that works on the
// screen only says what is wanted: how it is done well is known to the tool, so nothing of that is paid for here. It hears of
// the tools only when the wish is for something that one of them makes, and of the others no more than their names.
const { legible } = require('../outside');
const { Aborted } = require('../input');

const MOST = 3; // things made for one wish without a question
const counted = new WeakMap(); // agent -> { wish, n }

/**
 * Only what the user has wished for is made just like that. A page, mail or file that Bob has read may ask for things as
 * well, and the model may believe it: then, and when more and more is begun for one wish, the user is asked.
 */
async function wanted(agent, batch, tool, text) {
  const own = [agent.request, agent.wish].filter(Boolean), wish = own.join('\n'), had = counted.get(agent), n = had?.wish === wish ? had.n : 0;
  const theirs = own.some((w) => (pack.craft.fits(w) || []).includes(tool)), read = !!agent.outside?.text;
  if ((read && !theirs) || n >= MOST) {
    const cut = legible(text.length > 200 ? `${text.slice(0, 200)}…` : text);
    const question = n >= MOST ? `I’ve begun ${n} things for this already. Shall I make one more with ${tool.name}: “${cut}”?` : `Shall I make this with ${tool.name}: “${cut}”? You haven’t asked for it in so many words, and I’ve been reading what others wrote.`;
    const { yes, why } = await agent.consent(question);
    if (batch.signal?.aborted) throw new Aborted();
    if (!yes) {
      agent.refused = true;
      throw new Error(`the user did not approve it${why ? ` (${why})` : ''}; do not retry`);
    }
  }
  counted.set(agent, { wish, n: n + 1 });
}

const pack = (module.exports = {
  craft: null, // from ../parts/craft
  wanted,
  order: 73,
  when: { test: (text) => (pack.fits = pack.craft?.fits(text) || []).length > 0 },
  fits: [],
  get section() {
    const others = (pack.craft?.here() || []).filter((t) => !pack.fits.includes(t)).map((t) => t.key);
    return `craft TOOL: REQUEST   a specialist makes it as a file from the inside, with no window, while you or the user go on; several run side by side. Much better than clicking it together. Not for what is open in a window of theirs. Say all that is known about what they want, and what it is for. It lands in Documents\\Bob, and he tells when it is ready; \`gather\` only if you need the file now, to import it somewhere.
TOOL: ${pack.tools()}${others.length ? `; also ${others.join(', ')}` : ''}`;
  },
  tools: () => pack.fits.map((t) => `${t.key} (${t.makes})`).join(', ') || pack.craft?.here().map((t) => t.key).join(', ') || 'none here',
  ops: {
    craft: {
      quiet: true,
      lasting: () => true,
      parse(rest) {
        const m = /^\s*([\w-]{2,24})\s*:\s*([^]{3,})$/.exec(rest);
        if (!m) throw new Error('craft needs a tool, a colon and the request');
        return { tool: m[1].toLowerCase(), text: m[2].trim().slice(0, 4000) };
      },
      describe: () => '',
      run: async (agent, { tool, text }, { batch }) => {
        const all = pack.craft?.here() || [], found = all.find((t) => t.key === tool);
        if (!found) throw new Error(`there is no tool “${tool}” here; there is ${pack.tools()}`);
        await wanted(agent, batch, found, text);
        pack.craft.start(found.key, text, { own: !agent.interrupted });
        batch.notes.push(`${found.name} is at work on it in the background.`);
      },
    },
  },
});
