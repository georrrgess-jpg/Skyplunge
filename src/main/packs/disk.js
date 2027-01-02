'use strict';
// Files by name instead of by mouse: twenty renames cost one line. The work is in ../undo/disk.js,
// where nothing is ever written over, and ../parts/undo.js keeps what it takes to undo it.
const { parse, DOING } = require('../undo/disk');

const pack = (module.exports = {
  disk: null, // { plan(cmd), done(), always() }, from ../parts/undo
  order: 64,
  when: /\b(?:files?|folders?|directory|downloads|desktop|recycle bin|rename|renaming|zip|(?:my|the|these|those|all|in) (?:documents|photos|pictures|pics|images|videos|music|screenshots|pdfs)|(?:sort|rename|move|organi[sz]e|tidy|zip|collect|put|back up) (?:\S+ ){0,3}(?:invoices|receipts|scans)|(?:my|the|these|those) scans|back up|tidy|(?:duplicate|double) (?:photos|pictures|documents|downloads|songs)|installers?|(?:throw|chuck|toss) (?:\S+ ){0,5}?(?:away|out)|get rid of (?:the|my|those|these|that|all|every|any)(?! (?:stain|smell|spam|pop-?ups?|ads?|toolbar|border|line|watermark|headache|cold|cough|mould|mold)s?\b)|bin (?:the|my|those|these|that)|(?:the|my) (?:old|older|first|second|wrong) (?:\w+ )?(?:version|copy|copies|cv|resume|draft|letter|report))\b/i,
  noScreen: { test: (text) => !!pack.disk && /^(?:tidy|clean|sort|organi[sz]e|rename|move|copy|zip|back up|delete|throw)\b.*\b(?:folders?|downloads|desktop|documents|pictures|photos)\b/i.test(text) },
  section: `# Files
\`disk\` does many files in one line, better than File Explorer, and asks the user itself.
disk list FOLDER
disk rename FILES => NAME   {n} {nn} {date} {name} {name/old/new}; endings stay
disk move FILES => FOLDER   or copy; {year}\\{month}
disk bin FILES. disk folder PATH. disk text FILE: TEXT. disk zip FILES => FILE.zip
FILES: Downloads\\*.pdf | a.png, \`here\\*\` in front, +older:30d, +bigger:100mb. \`disk check …\` only tells.`,
  ops: {
    disk: {
      quiet: true,
      words: true,
      lasting: ({ act, check }) => act !== 'list' && !check,
      parse,
      describe: ({ act, check }) => (check ? 'Checking the files' : DOING[act]),
      run: async (agent, cmd, { batch, signal }) => {
        const { disk } = pack;
        if (!disk) throw new Error('that is not possible here');
        const plan = await disk.plan(cmd);
        if (cmd.check || !plan.count) return void batch.notes.push(plan.say);
        try {
          await disk.review?.(plan, signal);
        } catch (e) {
          if (e.cancelled) return batch.deny('making these file changes');
          throw e;
        }
        if (signal.aborted) return;
        const mode = agent.settings.get('approval');
        const question = mode === 'never' ? '' : plan.question || (mode === 'always' ? plan.short : '');
        if (question && !(mode === 'risky' && agent.namedYes?.files(agent, plan.bins))) {
          const { yes, why, but } = await disk.ask(question, batch.going);
          if (signal.aborted) return;
          if (but) return void batch.halt(`${agent.allBut(question, but)}.`);
          if (!yes) return void batch.deny(question, why);
        }
        agent.tried++;
        batch.notes.push(await plan.run(signal));
      },
    },
  },
});
