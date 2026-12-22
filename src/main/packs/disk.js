'use strict';
// Files by name instead of by mouse: twenty renames cost one line. The work is in ../undo/disk.js,
// where nothing is ever written over, and ../parts/undo.js keeps what it takes to undo it.
const { parse, DOING } = require('../undo/disk');

const pack = (module.exports = {
  disk: null, // { plan(cmd), done(), always() }, from ../parts/undo
  order: 64,
  when: /\b(?:files?|folders?|directory|downloads|desktop|recycle bin|rename|renaming|zip|(?:my|the|these|those|all|in) (?:documents|photos|pictures|pics|images|videos|music|screenshots|pdfs)|invoices|receipts|scans|tidy|duplicates|installers?)\b/i,
  section: `# Files
\`disk\` does any number of files in one line, without File Explorer. It asks the user itself.
disk list FOLDER
disk rename FILES => NAME   {n} {nn} {date} taken, {name}, {name/old/new}; endings stay
disk move FILES => FOLDER   also copy; {year}\\{month} works
disk bin FILES. disk folder PATH. disk text FILE: TEXT. disk zip FILES => FILE.zip
FILES: Downloads\\*.pdf | a.png, \`here\\*\` for the folder in front, +older:30d, +bigger:100mb. \`disk check …\` only tells.`,
  ops: {
    disk: {
      quiet: true,
      parse,
      describe: ({ act, check }) => (check ? 'Checking the files' : DOING[act]),
      run: async (agent, cmd, { batch, signal }) => {
        const { disk } = pack;
        if (!disk) throw new Error('that is not possible here');
        const plan = await disk.plan(cmd);
        if (cmd.check || !plan.count) return void batch.notes.push(plan.say);
        const mode = agent.settings.get('approval');
        const question = mode === 'never' ? '' : plan.question || (mode === 'always' ? plan.short : '');
        if (question) {
          const { yes, why } = await disk.ask(question, batch.going);
          if (signal.aborted) return;
          if (!yes) {
            agent.refused = true;
            return void batch.halt(`The user did not approve${why ? ` (${why})` : ''}. Do not do it. Finish with done unless they asked for something else.`);
          }
        }
        agent.tried++;
        batch.notes.push(await plan.run(signal));
      },
    },
  },
});
