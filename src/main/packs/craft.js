'use strict';
// Things that are made inside other programs by a helper of their own, see ../parts/craft.js. The model that works on the
// screen only says what is wanted: how it is done well is known to the tool, so nothing of that is paid for here. It hears of
// the tools only when the wish is for something that one of them makes, and of the others no more than their names.
const pack = (module.exports = {
  craft: null, // from ../parts/craft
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
        pack.craft.start(found.key, text, { own: !agent.interrupted });
        batch.notes.push(`${found.name} is at work on it in the background.`);
      },
    },
  },
});
