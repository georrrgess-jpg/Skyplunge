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

/** Words that say nothing by themselves, with which a sentence is put right. What turns a sentence round is none of them. */
const LINKS = new Set('the and that this with for should make have has but its into from about also than too are will must'.split(' '));
const TURNS = /\b(?:not|no|never|only|just|without|except|unless|instead|neither|nor|none|don't|doesn't|isn't|aren't|won't|can't|shouldn't)\b/g;
const plain = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'"), turns = (s) => (plain(s).match(TURNS) || []).sort().join();
const words = (s) => plain(s).match(/\p{L}{3,}|[\d][\p{L}\d]*/gu) || [];
/** What they have said themselves, sentence by sentence: this wish, and what they threw in. */
const theirs = (agent) => `${agent.goal?.words?.() || ''}\n${agent.wish || ''}`;

/**
 * Whether a change is what they said, and not the opposite of it: every word is theirs, and the piece of their sentence that it was
 * taken from turns as often ("not", "only", "without") as the change does.
 */
function asSaid(text, said) {
  // "No, Porto. And make it the second week" is two sentences of theirs, and each has its own "no".
  const each = String(text).split(/[.!?;\n]+/).filter((s) => words(s).length || turns(s));
  return each.length > 1 ? each.every((s) => pieceSaid(s, said)) : pieceSaid(text, said);
}
function pieceSaid(text, said) {
  const change = words(text), have = new Set(words(said));
  if (!change.length || !change.every((w) => have.has(w) || LINKS.has(w))) return false;
  const own = change.filter((w) => !LINKS.has(w)), pieces = plain(said).split(/[.!?;\n]+/).flatMap((s) => [s, ...s.split(/,| and | but /)]), holds = pieces.filter((s) => { const w = words(s); return own.every((x) => w.includes(x)); });
  const turned = turns(text);
  return holds.length ? holds.some((s) => turns(s) === turned) : !turned && !turns(said);
}

/** What ends, holds or hurries a job. It has to be in their own words. */
const DEEDS = {
  drop: { says: /\b(?:stop|cancel|drop|skip|forget|scrap|abort|kill|end|quit|leave (?:it|that|them|.{2,40}) (?:out|be)|(?:don't|no longer) (?:need|want)|no need|enough|never ?mind|lose)\b/, done: 'has ended' },
  pause: { says: /\b(?:pause|hold|wait|stop|later|break|suspend|freeze|slow|for now|until|till)\b/, done: 'stands still now and nothing of it is lost; they get it back with “go on”' },
  resume: { says: /\b(?:resume|unpause|continue|go(?:ing)? on|carry on|keep (?:going|on|at)|back to|again|after all|finish|start)\b/, done: 'goes on' },
  first: { says: /\b(?:first|next|urgent|urgently|hurry|quick(?:ly)?|before|soon(?:est|er)?|right away|now|priority|need)\b/, done: 'goes first' },
};

/** One of the jobs under way by its name. */
function beside(agent, title) {
  const jobs = needJobs(agent), list = [...jobs.asides, ...jobs.queue].filter((j) => !j.own && !j.ended && j !== jobs.current), job = title && meant(title, list);
  if (!job) throw new Error(`there is no job called "${title}" under way${list.length ? `. There are: ${list.slice(0, 5).map((j) => j.title).join('; ')}` : ''}`);
  return job;
}
/** "drop TITLE" and its like: only what they have said, and the note tells what became of it. */
const deed = (act) => ({
  quiet: true,
  parse: (rest) => {
    const title = rest.trim().replace(/^["“]|["”]$/g, '');
    if (!title) throw new Error(`${act === 'resume' ? 'unpause' : act} needs the title of the job`);
    return { title };
  },
  describe: () => '',
  run: async (agent, { title }, { batch }) => {
    const jobs = needJobs(agent), job = beside(agent, title);
    if (!DEEDS[act].says.test(plain(theirs(agent)))) throw new Error(`${act} is only for what the user has asked for, and they have said nothing of the kind`);
    if (act === 'drop') jobs.drop(job.id);
    else if (act === 'first') jobs.first(job.id), jobs.side();
    else if (job.paused !== (act === 'pause')) jobs.pause(job.id, act === 'pause');
    const on = [...jobs.asides, ...jobs.queue].includes(job) && !job.ended;
    if (act === 'drop' && on) throw new Error(`“${job.title}” is still running: tell the user so`);
    (batch.jobs ||= []).push(act);
    batch.notes.push(`“${job.title}” ${DEEDS[act].done}. If that was all, end with a \`done\` that says so.`);
  },
});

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
        const jobs = needJobs(agent), job = beside(agent, title);
        // Another job works with the user's authority, so only their own words go there, never what a page says.
        if (!asSaid(text, theirs(agent))) throw new Error('tell only passes on what the user has said, in their words, with every “not”, “only” and “without” of theirs: copy that piece of their sentence');
        if (!jobs.steer(job.id, text)) throw new Error('that one cannot be changed any more');
        batch.notes.push(`“${job.title}” knows of it now. That needs nothing more from you.`);
      },
    },
    drop: deed('drop'),
    pause: deed('pause'),
    unpause: deed('resume'),
    first: deed('first'),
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
