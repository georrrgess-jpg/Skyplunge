'use strict';
// Lets the model save a task out of a longer talk. Plain requests such as "remind
// me at 3" never get this far: ../tasks/skill.js handles those on this PC.
const { readWhen, whenText, inline } = require('../tasks/when');

const FORMS = 'Write WHEN like: none, today at 15:00, in 20 minutes, every weekday at 9, every Friday at 10, every 2 hours';
const WANTED = /\b(?:tasks?|to-?dos?|remind\w*|list|timer|alarm|every|each|daily|weekly|monthly|hourly|schedul\w+|later|tomorrow|tonight|automatic\w*|regular\w*|routine|from now on|always|when(?:ever)? (?:you|bob|i) (?:start|wake)|in (?:an?|\d+|a few|half) \w+|at \d+)\b/i;

/** Whether the user themselves wanted something for later, or only a page on the screen says so. */
const asked = (agent) => WANTED.test(agent.history.filter((h) => h.role === 'user').slice(-2).map((h) => h.text).join(' '));

const pack = (module.exports = {
  tasks: null, // { named, titles, unattended, save, change }, from ../parts/tasks
  order: 60,
  brief: 'task WHEN | TITLE | WHAT TO DO   save for later, e.g. every weekday at 9, or none; no WHAT = only remind',
  ops: {
    task: {
      quiet: true,
      parse(rest, unescapeText) {
        const [when = '', title = '', ...what] = rest.split('|').map((s) => s.trim());
        if (!title) throw new Error('task needs WHEN | TITLE | WHAT TO DO');
        const change = /^(delete|done|off|on)$/i.exec(when)?.[1].toLowerCase();
        if (change) return { change, title };
        const got = readWhen(when, { now: Date.now() });
        if (got.unsure) throw new Error(got.unsure === 'past' ? `${when} has already passed` : `"${when}" is not a time I know. ${FORMS}`);
        return { when: got.when, title: title.slice(0, 140), prompt: unescapeText(what.join(' | ')).trim().slice(0, 2000) };
      },
      describe: (cmd) => (cmd.change ? 'Changing your tasks' : 'Saving a task'),
      async run(agent, cmd, { batch }) {
        const { tasks } = pack;
        if (!tasks) throw new Error('the task list is not there');
        const same = tasks.named(cmd.title);
        if (cmd.change) {
          if (!same) throw new Error(`there is no task called ${cmd.title}. There are: ${tasks.titles() || 'none'}`);
          tasks.change(same.id, cmd.change);
          return void batch.notes.push(`"${same.title}" is ${{ delete: 'deleted', done: 'ticked off', off: 'switched off', on: 'switched on' }[cmd.change]}.`);
        }
        // What runs by itself later must be the user's wish, never that of a web page.
        if (cmd.prompt && (tasks.unattended() || !asked(agent))) {
          const { yes, why } = await agent.askApproval(`Save a task that does this${cmd.when ? ` ${inline(whenText(cmd.when, { now: Date.now(), long: true }))}` : ''}: ${cmd.prompt.slice(0, 160)}?`);
          if (!yes) return void batch.halt(`The user did not want that task${why ? ` (${why})` : ''}. Finish with done unless they asked for something else.`);
        }
        const t = tasks.save(cmd, same);
        batch.notes.push(`${same ? 'Changed' : 'Saved'}: "${t.title}", ${t.when ? whenText(t.when, { now: Date.now() }) : 'no time'}, ${t.prompt ? 'you will do it' : 'only a reminder'}. (The same title changes it; task delete | TITLE removes it.)`);
      },
    },
  },
});
