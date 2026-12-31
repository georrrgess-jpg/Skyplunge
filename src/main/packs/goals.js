'use strict';
// Lets the model change a goal that they speak of in passing, and offer to make one of something large that was not heard as one.
// It can begin, book, delete and spend nothing: a new goal is only offered, and a change goes through the same rules as any other.

/** Goals spoken of as such, and not those of a match. */
const FITS = /\b(?:(?:my|our|the|this|that|a|new|big) goals?\b(?! (?:difference|keeper|kick|line|post|scorer|in the \d))|(?:big|large|long) (?:project|plan)\b.*\b(?:days|weeks|months)\b)/i;

const pack = (module.exports = {
  goals: null, // what parts/goals.js is for others
  order: 76,
  when: { test: (text) => !!pack.goals && (FITS.test(text) || !!pack.goals.about(text)) },
  section: `# Their goals
Something large that takes days, planned and carried on beside everything else.
goal NAME: CHANGE   change one that is there, in their words: goal Lisbon: the budget is 700
goal new: WISH      only when they plainly want something large done over days, never for one task. It is offered, not begun; say nothing about it yourself`,
  ops: {
    goal: {
      quiet: true, words: true,
      parse: (rest) => {
        const m = /^\s*["“]?([^:"”]{2,80})["”]?\s*:\s*(\S[^]*)$/.exec(rest);
        if (!m) throw new Error('goal needs NAME: CHANGE, or new: WISH');
        return { name: m[1].trim(), text: m[2].trim().slice(0, 600), fresh: /^new$/i.test(m[1].trim()) };
      },
      describe: (cmd) => (cmd.fresh ? '' : `Changing ${cmd.name}`),
      run: async (agent, { name, text, fresh }, { batch }) => {
        if (!pack.goals) throw new Error('goals are not possible here');
        if (agent.by) return void batch.notes.push('Nobody is there to say yes, so the goals stay as they are.'); // a task of its own
        if (!fresh) return void batch.notes.push(await pack.goals.change(name, text));
        agent.offered = pack.goals.offerOf(text);
      },
    },
  },
});
