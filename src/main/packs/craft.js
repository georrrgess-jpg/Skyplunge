'use strict';
// Things that are made inside other programs by a helper of their own, see ../parts/craft.js. The model that works on the
// screen only says what is wanted: how it is done well is known to the tool, so nothing of that is paid for here.
const ANY = /\b(?:3-?d|blender|model|render|animat\w+|beat|song|melody|track|music|midi|drums?|audio|podcast|poster|flyer|logo|banner|photo|picture|image|slides?|deck|presentation|video|clip|subtitles?|circuit|arduino|stl|print|notebook|jupyter|latex|paper|chart|plot|flash ?cards|anki|website|app|game|character|asset)\b/i;
const pack = (module.exports = {
  craft: null, // from ../parts/craft
  order: 73,
  // A tool that is always there says itself which words are its own (`about`), or this would be paid for whenever somebody says “photo”.
  when: { test: (text) => (pack.craft?.here() || []).some((t) => (t.about || ANY).test(text)) },
  get section() {
    return `craft TOOL: REQUEST   a specialist makes it from the inside, without any window, while you or the user go on, and puts the files into Documents\\Bob. Several run side by side. Say all that is known about what they want, also what it is for. Much better than clicking it together yourself. It tells by itself when it is ready; \`gather\` if you need it now.
TOOL: ${pack.tools()}`;
  },
  tools: () => (pack.craft?.here() || []).map((t) => `${t.key} (${t.makes})`).join(', ') || 'none here',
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
