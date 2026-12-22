'use strict';
// Commands for more than one job: put one in line, or have one done alongside.
// The work itself is in jobs.js.

/** "Flight prices: find ..." to its title and request. A request without a title is its own. */
function titled(rest, op) {
  const m = /^\s*([^:\n]{2,60}?)\s*:\s+([^]{3,})$/.exec(rest);
  const text = (m ? m[2] : rest).trim();
  if (text.length < 3) throw new Error(`${op} needs a title, a colon and the request`);
  return { title: m ? m[1] : '', text: text.slice(0, 2000) };
}

const needJobs = (agent) => {
  if (!agent.jobs) throw new Error('that is not possible here');
  return agent.jobs;
};

module.exports = {
  order: 30,
  brief: `later TITLE: REQUEST   another job for when this one is over
aside TITLE: REQUEST   research or writing that needs no screen, done by a helper while you go on; the result comes to you as a note. Related look-ups go into one
gather                 wait for your asides and get their results. insert TITLE puts one at the cursor`,
  section: `# More than one job
New speech while you work corrects the job, or is another one. Another one that needs the screen: \`later\`, and carry on in the same call where you were. One that only needs looking up or writing: \`aside\`. Use \`aside\` yourself for parts that can be done while you click.`,
  ops: {
    later: {
      quiet: true,
      parse: (rest) => titled(rest, 'later'),
      describe: () => '',
      run: async (agent, { title, text }, { batch }) => {
        needJobs(agent).enqueue(text, { title });
        batch.notes.push(`“${title || text.slice(0, 40)}” is in line for when this job is over; do not do it now.`);
        if (agent.interrupted) needJobs(agent).tell('Got it, that’s next.');
      },
    },
    aside: {
      quiet: true,
      parse: (rest) => titled(rest, 'aside'),
      describe: () => '',
      run: async (agent, { title, text }) => {
        needJobs(agent).aside(text, { title, own: !agent.interrupted }); // asked for in passing by the user, or by the job itself
      },
    },
    gather: {
      quiet: true,
      parse: () => ({}),
      describe: () => 'Waiting for the research',
      run: async (agent, _cmd, { batch, signal }) => void batch.notes.push(...((await needJobs(agent).gather(signal)) || [])),
    },
    insert: {
      parse: (rest) => ({ title: rest.trim() }),
      describe: () => '',
      // As `write`, so that the same checks apply.
      run: async (agent, { title }, { batch }) => {
        const text = needJobs(agent).resultOf(title);
        if (!text) throw new Error(`there is no result called "${title}"`);
        await agent.execute({ op: 'write', text }, batch);
      },
    },
  },
};
