'use strict';
// Things that are made inside other programs by a helper of their own, see ../parts/craft.js. The model that works on the
// screen only says what is wanted: how it is done well is known to the tool, so nothing of that is paid for here. It hears of
// the tools only when the wish is for something that one of them makes, and of the others no more than their names.
const { legible } = require('../outside');
const { Aborted } = require('../input');
const { named } = require('../craft/study/given');
const voices = require('../craft/voices');
const facts = require('../critic/facts');

const MOST = 3; // things made for one wish without a question
const counted = new WeakMap(); // agent -> { wish, n }

/** A change to what was made, in their own words: nobody else has asked for that. */
const LINKS = new Set('make makes making should change changed please the and that this with for its all put add have has now instead from into also just are was'.split(' '));
const own = (text, wish) => { const words = (s) => String(s).toLowerCase().match(/\p{L}{3,}|\d[\p{L}\d]*/gu) || [], said = new Set(words(wish)), all = words(text).filter((w) => !LINKS.has(w)); return all.length > 0 && all.every((w) => said.has(w)); };

/**
 * Only what the user has wished for is made just like that. A page, mail or file that Bob has read may ask for things as
 * well, and the model may believe it: then, and when more and more is begun for one wish, the user is asked.
 */
async function wanted(agent, batch, tool, text, { again = false } = {}) {
  const mine = [agent.request, agent.wish].filter(Boolean), wish = mine.join('\n'), had = counted.get(agent), n = had?.wish === wish ? had.n : 0;
  const theirs = again ? own(text, agent.wish || agent.request) : mine.some((w) => (pack.craft.fits(w) || []).includes(tool)), read = !!agent.outside?.text;
  // A file that only the page has named goes into nothing that leaves this PC without a yes.
  const foreign = read && named(text, /\./).some((f) => !wish.toLowerCase().includes(f.toLowerCase()));
  if ((read && !theirs) || foreign || n >= MOST) {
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

/** All tools in one breath, for a thing whose name says nothing of who makes it. */
const SHORT = { picture: 'anything designed or printed on a page or two', document: 'papers with text', slides: 'presentations', program: 'web pages, small apps', music: 'music', audio: 'their recordings', film: 'cuts of their clips', motion: 'animations', photo: 'edits of photos', blender: '3D scenes', shape: 'parts to 3D-print', circuit: 'electronics', notebook: 'data analysis', latex: 'papers for Overleaf', cards: 'Anki decks' };

/** What is made without him in between is asked before it is begun, see unsure() in ../parts/craft.js. Here he has to know it himself. */
const amiss = (text) => { const [w] = facts.weekdays(text); return w ? `\nLooked up: ${facts.dateOf(w.date)} is a ${facts.weekday(w.date)}, and they said ${w.said}. Ask which of the two it is before anything is made with it.` : ''; };

const pack = (module.exports = {
  craft: null, // from ../parts/craft
  wanted,
  order: 73,
  when: { test(text) {
    pack.fits = pack.craft?.fits(text) || [];
    const some = pack.fits.length > 0 || (pack.open = !!pack.craft?.unknown?.(text));
    pack.amiss = some ? amiss(text) : '';
    return some;
  } },
  fits: [],
  amiss: '',
  open: false, // a thing is to be made that no table knows by its name
  get section() {
    if (!pack.fits.length) return `craft TOOL: REQUEST   a specialist makes a thing as a finished file in Documents\\Bob, out of sight, and he tells when it is ready: far better than clicking it together. Only if what they want is such a file, never for what is open in a window or on the web. Say all that is known of it.
TOOL: ${(pack.craft?.here() || []).map((t) => `${t.key} (${SHORT[t.key] || t.makes.split(/[,:]/)[0]})`).join(', ')}`;
    const others = (pack.craft?.here() || []).filter((t) => !pack.fits.includes(t)).map((t) => t.key);
    return `craft TOOL: REQUEST   a specialist makes it as a file from the inside, with no window, while you or the user go on; several run side by side. Much better than clicking it together. Not for what is open in a window of theirs. Say all that is known about what they want, and what it is for. It lands in Documents\\Bob, and he tells when it is ready; \`gather\` only if you need the file now, to import it somewhere.
TOOL: ${pack.tools()}${others.length ? `; also ${others.join(', ')}` : ''}${pack.amiss}`;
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
        // What was made last goes on from its own source, see ../craft/follow.js.
        const last = tool === 'again' ? pack.craft?.last?.() : null, all = pack.craft?.here() || [], found = all.find((t) => t.key === (last?.tool || tool));
        if (tool === 'again' && !found) throw new Error('nothing was made lately that could be changed');
        if (!found) throw new Error(`there is no tool “${tool}” here; there is ${pack.tools()}`);
        await wanted(agent, batch, found, text, { again: !!last });
        pack.craft.start(found.key, text, { own: !agent.interrupted, ...(last && { project: last.id, title: last.title }) });
        batch.notes.push(`${found.name} is at work on it in the background.${voices.silent(found.key, text).line.replace(/^(.)/, ' Tell them: $1')}`);
      },
    },
  },
});
