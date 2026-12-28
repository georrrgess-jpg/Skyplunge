'use strict';
// Two of Bob's own tools that the model may start when the user asked for them in words of their own: marks in what they
// read, and a table out of the list on a website. Both do their own checking and asking; nothing is collected from here.

module.exports = {
  order: 71,
  when: /\b(?:mark|highlight|underline)\w*\b[^.]{0,60}\b(?:important|matters?|key|main|risks?|sentences?|points?|parts?)\b|\b(?:scrap(?:e|ing)|(?:web ?site|web ?page|page|listing|directory|results?|catalog(?:ue)?)\b[^.]{0,60}\b(?:as|into|in|to) (?:a |an |one )?(?:table|spreadsheet|excel|csv|sheet))\b/i,
  section: `marks PURPOSE   marks the few sentences that matter in what they are reading, on the page itself; PURPOSE is their question, or empty. Not for formatting a document of theirs.
sitetable ADDRESS   turns the list on a website into a table: shows them the columns first and waits for their "start". Without ADDRESS it takes the page in front. Only for a list on a website that they asked to have as a table.
End the call after either; they are told the rest by the tool itself.`,
  ops: {
    marks: {
      quiet: true,
      parse: (rest) => ({ purpose: rest.trim().slice(0, 300) }),
      describe: () => 'Marking what matters',
      async run(agent, { purpose }, { batch, signal }) {
        if (!agent.marks) throw new Error('that is not possible here');
        const got = await agent.marks.mark({ act: 'mark', purpose }, signal);
        if (got.failed) throw new Error(got.answer);
        batch.notes.push(got.answer || 'It was stopped.');
      },
    },
    sitetable: {
      quiet: true,
      parse(rest) {
        const url = rest.trim();
        if (/\s/.test(url)) throw new Error('sitetable needs one address, or nothing for the page in front');
        return { url };
      },
      describe: () => 'Looking for the list on that page',
      async run(agent, { url }, { batch }) {
        if (!agent.webtable) throw new Error('that is not possible here');
        const got = await agent.webtable.begin(url);
        if (got.failed) throw new Error(got.answer);
        batch.notes.push('The page “Table from a website” shows them the entries and the columns. They say “start” there.');
        agent.webtable.show();
      },
    },
  },
};
