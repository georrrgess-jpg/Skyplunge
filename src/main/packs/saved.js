'use strict';
// Lets the model delete what Bob keeps for the user: facts, setups, routines, rules, guides and the rest.
// "Delete that" by itself mostly never gets here: ../parts/saved.js does it on this PC.

const pack = (module.exports = {
  saved: null, // { list(), find(words), drop(words) } from ../parts/saved
  order: 61,
  when: { test: (text) => !!pack.saved && /\b(?:delet\w*|remov\w+|eras\w+|un-?sav\w*|discard\w*|get rid|forget|didn'?t want|by (?:accident|mistake)|accidentally)\b/i.test(text) },
  section: `# What you keep for them
\`unsave\` lists the facts, setups, routines, rules, guides, worksheets and corrections that you have saved, newest first; \`unsave NAME\` deletes one, only when they ask; they are shown its name and say yes, so no \`confirm\` before it. Never look for these in windows or folders. A file goes with \`disk bin FULL PATH\`. What a line says is gone is gone. When something cannot be deleted, say why in one sentence and do not try the same again.`,
  ops: {
    unsave: {
      quiet: true,
      parse: (rest) => ({ text: rest.trim().replace(/^["“']|["”']$/g, '') }),
      describe: ({ text }) => (text ? 'Deleting what I saved' : ''),
      run: async (agent, { text }, { batch, signal }) => {
        if (!pack.saved) throw new Error('that is not possible here');
        if (!text) return void batch.notes.push(pack.saved.list());
        // Without a wish of theirs there is not even a question: a page that he reads can write “unsave” as well.
        const said = [agent.wish, ...agent.history.slice(-6).filter((h) => h.role === 'user').map((h) => h.text)].join(' ');
        if (!/\b(?:delet|remov|eras|un-?sav|discard|get rid|forget|undo|scrap|trash|throw|(?:didn'?t|don'?t|did not|do not) (?:want|save|keep)|gone|clear)/i.test(said)) throw new Error('the user has not asked you to delete anything');
        // Such a word may have been about something else (“clear the table”), so they see what it is that goes.
        if (agent.settings?.get('approval') !== 'never') await agent.permit(`Delete ${pack.saved.find(text)}?`, signal);
        agent.granted = false; // the yes was for this one
        batch.notes.push(await pack.saved.drop(text));
      },
    },
  },
});
