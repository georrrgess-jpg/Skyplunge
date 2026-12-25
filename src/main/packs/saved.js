'use strict';
// Lets the model delete what Bob keeps for the user: facts, setups, routines, rules, guides and the rest.
// "Delete that" by itself mostly never gets here: ../parts/saved.js does it on this PC.

const pack = (module.exports = {
  saved: null, // { list(), drop(words) } from ../parts/saved
  order: 61,
  when: { test: (text) => !!pack.saved && /\b(?:delet\w*|remov\w+|eras\w+|un-?sav\w*|discard\w*|get rid|forget|didn'?t want|by (?:accident|mistake)|accidentally)\b/i.test(text) },
  section: `# What you keep for them
\`unsave\` lists the facts, setups, routines, rules, guides, worksheets and corrections that you have saved, newest first; \`unsave NAME\` deletes one, only when they ask. Never look for these in windows or folders. A file goes with \`disk bin FULL PATH\`. What a line says is gone is gone. When something cannot be deleted, say why in one sentence and do not try the same again.`,
  ops: {
    unsave: {
      quiet: true,
      parse: (rest) => ({ text: rest.trim().replace(/^["“']|["”']$/g, '') }),
      describe: ({ text }) => (text ? 'Deleting what I saved' : ''),
      run: async (agent, { text }, { batch }) => {
        if (!pack.saved) throw new Error('that is not possible here');
        if (!text) return void batch.notes.push(pack.saved.list());
        const said = [agent.wish, ...agent.history.slice(-6).filter((h) => h.role === 'user').map((h) => h.text)].join(' ');
        if (!/\b(?:delet|remov|eras|un-?sav|discard|get rid|forget|undo|scrap|trash|throw|(?:didn'?t|don'?t|did not|do not) (?:want|save|keep)|gone|clear)/i.test(said)) throw new Error('the user has not asked you to delete anything');
        batch.notes.push(await pack.saved.drop(text));
      },
    },
  },
});
