'use strict';
// Work in windows, files and documents that a helper does while the main job, or the user, goes on. See ../parts/crew.js.

function titled(rest) {
  const m = /^\s*([^:\n]{2,60}?)\s*:\s+([^]{3,})$/.exec(rest), text = (m ? m[2] : rest).trim();
  if (text.length < 3) throw new Error('behind needs a title, a colon and the request');
  return { title: m ? m[1] : '', text: text.slice(0, 2000) };
}

const pack = (module.exports = {
  crew: null, // from ../parts/crew
  order: 72,
  when: { test: (text) => !!pack.crew?.able() && /\b(?:while (?:i|we|you)\b|meanwhile|in the background|at the same time|at once|in parallel|both|as well as|(?:each|every|all) (?:of )?(?:the |my |these |those )?(?:files|documents|folders|sheets|reports|invoices)|several|and also)\b/i.test(text) },
  section: `behind TITLE: REQUEST   a helper does it in files, Office documents or other windows, from the inside, while you or the user go on: several run side by side. It knows only what you write here. Not for the window that you work in yourself. Then \`gather\` if you need the result.`,
  ops: {
    behind: {
      quiet: true,
      lasting: () => true,
      parse: titled,
      describe: () => '',
      run: async (agent, { title, text }, { batch, signal }) => {
        if (!pack.crew?.able()) throw new Error('that is not possible here; do it yourself');
        if (agent.settings.get('approval') === 'always') await agent.permit(`Do this in the background: “${text.slice(0, 160)}”?`, signal);
        // The one behind the windows can have things made too, by what stands in its job.
        const { craft, wanted } = require('./craft'), [tool] = craft?.fits(text) || [];
        if (tool) await wanted(agent, batch, tool, text);
        pack.crew.start({ kind: 'pc', title, text }, { own: !agent.interrupted });
        batch.notes.push(`“${title || text.slice(0, 40)}” is under way behind the other windows.`);
      },
    },
  },
});
