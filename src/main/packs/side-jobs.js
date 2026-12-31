'use strict';
// Commands for more than one job: put one in line, or have one done alongside.
// The work itself is in jobs.js.

const { meant } = require('../crew/phrases');

/** "Flight prices: find ..." to its title and request. A request without a title is its own. */
function titled(rest, op) {
  const m = /^\s*([^:\n]{2,60}?)\s*:\s+([^]{3,})$/.exec(rest);
  const text = (m ? m[2] : rest).trim();
  if (text.length < 3) throw new Error(`${op} needs a title, a colon and the request`);
  return { title: m ? m[1] : '', text: text.slice(0, 2000) };
}

/** Words that say nothing by themselves, with which a sentence is put right. */
const LINKS = new Set('the and that this with for should make have has not but its into from about instead only also more less than too are will must'.split(' '));

const needJobs = (agent) => {
  if (!agent.jobs) throw new Error('that is not possible here');
  return agent.jobs;
};

module.exports = {
  order: 30,
  brief: `aside TITLE: REQUEST   research or writing that needs no screen, done by a helper while you go on; the result comes to you as a note. Related look-ups go into one
gather                 wait for your asides and get their results. insert TITLE puts one at the cursor`,
  when: 'interrupted',
  section: `What they say while you work corrects the job, or is another one. Another one that needs the screen: \`later TITLE: REQUEST\` puts it in line for when this one is over; carry on in the same call where you were. One that only needs looking up or writing: \`aside\`.`,
  ops: {
    later: {
      quiet: true,
      parse: (rest) => titled(rest, 'later'),
      describe: () => '',
      run: async (agent, { title, text }, { batch }) => {
        // A job in line starts with the user's own authority, so only what they have just said may
        // become one, never something that the model came up with or read on a page.
        if (!agent.interrupted) throw new Error('later is only for something that the user just said during this job; whatever belongs to this request is done now');
        needJobs(agent).enqueue(text, { title });
        batch.notes.push(`“${title || text.slice(0, 40)}” is in line for when this job is over; do not do it now.`);
        needJobs(agent).tell('Got it, that’s next.');
      },
    },
    // It is only told of while there are such jobs, see parts/crew.js.
    tell: {
      quiet: true,
      parse: (rest) => titled(rest, 'tell'),
      describe: () => '',
      run: async (agent, { title, text }, { batch }) => {
        const jobs = needJobs(agent), job = title && meant(title, [...jobs.asides, ...jobs.queue].filter((j) => !j.own && !j.ended));
        if (!job) throw new Error(`there is no job called "${title}" under way`);
        // Another job works with the user's authority, so only their own words go there, never what a page says.
        const words = (s) => String(s).toLowerCase().match(/\p{L}{3,}|[\d][\p{L}\d]*/gu) || [], said = new Set(words(`${agent.goal?.words?.() || ''} ${agent.wish || ''}`)), change = words(text);
        if (!change.length || !change.every((w) => said.has(w) || LINKS.has(w))) throw new Error('tell only passes on what the user has said, in their words');
        if (!jobs.steer(job.id, text)) throw new Error('that one cannot be changed any more');
        batch.notes.push(`“${job.title}” knows of it now. That needs nothing more from you.`);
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
