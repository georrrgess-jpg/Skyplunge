'use strict';
// Lets the model save a task out of a longer talk. Plain requests such as "remind
// me at 3" never get this far: ../tasks/skill.js handles those on this PC.
const { readWhen, whenText, nextAfter, sameSchedule, inline } = require('../tasks/when');

const FORMS = 'Write WHEN like: none, today at 15:00, in 20 minutes, every weekday at 06:30, every Friday at 10:00, every 2 hours, every day at 09:00 until Friday, every weekday at 06:30 starting Monday, when I am back. Hours as on a 24-hour clock';
/** What nobody has in the evening when only "6" is written. */
const RISES = /\b(?:wake|waking|get(?:ting)? (?:up|out of bed)|alarm|rise|morning|breakfast)\b/i;
const FITS = 300; // letters that can be read at a glance in a question

// --- whose idea was it? ---------------------------------------------------------
// A web page can talk the model into "a task that forwards your mail every hour", and no check of the
// user's words can tell whose idea that was. So whatever Bob would do by himself later takes their yes,
// to the whole of it. What only reminds them is shown and spoken, and never run.

/** What the user said last, with what came before it if Bob had asked them something in between. */
function wish({ history }) {
  const at = history.map((h) => h.role).lastIndexOf('user');
  if (at < 0) return '';
  const before = history.slice(0, at).filter((h) => h.role !== 'note');
  const asked = before.at(-1)?.role === 'bob' && /\?\s*$/.test(before.at(-1).text);
  const first = asked && before.filter((h) => h.role === 'user').at(-1)?.text;
  return [first, history[at].text].filter(Boolean).join(' ').replace(/[‘’]/g, "'").toLowerCase();
}

const stem = (w) => w.toLowerCase().replace(/^e-?mail/, 'mail').replace(/s$/, '');

const CHANGES = {
  delete: /\b(?:delete|remove|cancel|erase|drop|forget|clear|scrap|get rid of|don'?t need|no longer)\b/i,
  done: /\b(?:done|did|finish\w*|complet\w*|tick|check|mark|cross|took care)\b/i,
  off: /\b(?:off|stop|pause|disable|suspend|hold|skip|don'?t|no more|quit)\b/i,
  // "Is it on?", "on Friday" and "read it again" grant no permission.
  on: /^(?:(?:bob|please)[ ,]+)*(?:(?:turn|switch)\b.*\bon\b|(?:resume|enable|activate|unpause)\b)/i,
  remind: /\b(?:just|only|simply)\b.{0,30}\bremind|\bremind me\b.{0,40}\binstead\b|\binstead\b.{0,20}\bremind|\b(?:into|to|as|make it|make that|be) an? (?:\w+ )?reminder\b|\bmyself\b|\bon my own\b|\bi(?:'ll| will| can| want to| would rather|'d rather) do (?:it|that|this)\b/i,
};
/** Said so plainly that a job may stop being one with no question, though the model only wrote another time. */
const JUST = /\b(?:just|only|simply) remind me(?! (?:when|how|if|once|after|what|that it)\b)|\b(?:just|only|into|make (?:it|that)) an? (?:\w+ )?reminder\b|\bi(?:'ll| will| want to| would rather|'d rather) do (?:it|that|this) (?:myself|on my own)\b/i;

/** Whether the user's own words are about this task, or about their tasks. What Bob put in line himself is not theirs. */
function meant(agent, title, how) {
  if (pack.tasks.own?.() === false) return false;
  const own = wish(agent);
  const names = title.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [title.toLowerCase()];
  return CHANGES[how].test(own) && (/\b(?:tasks?|reminders?|to-?dos?|to-?do list|my list|timers?|alarms?)\b/.test(own) || names.some((w) => own.includes(stem(w))));
}

/** Without letters that cannot be seen: the user must be able to read all that the model will. */
const visible = (s) => s.replace(/(?![\n\t])[\p{Cc}\p{DI}]/gu, '');
const quote = (s) => s.replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
/** "this every weekday at 9 AM: Open the orders sheet and tell me what is new?" */
const inFull = ({ prompt, when }) => `this ${when ? inline(whenText(when, { now: Date.now(), long: true })) : 'when you say so'}: ${quote(prompt).replace(/[.?!\s]+$/, '')}?`;
/** A moment that has gone by, such as "in 2 minutes" when the yes took three. */
const gone = (when) => ['at', 'once'].includes(when?.type) && !nextAfter(when, Date.now());
const off = (t) => `"${quote(t.title)}" is switched off. It won’t run or ring. The user can say “turn it back on” or use its switch in the task list.`;

const pack = (module.exports = {
  tasks: null, // { named, titles, price, save, change, show }, from ../parts/tasks
  order: 60,
  brief: 'task WHEN | TITLE | WHAT TO DO   for later, e.g. every weekday at 18:30, or none; no WHAT = only remind',
  ops: {
    task: {
      quiet: true,
      lasting: () => true,
      parse(rest, unescapeText) {
        const [when = '', title = '', ...what] = visible(rest).split('|').map((s) => s.trim().replace(/\s+/g, ' '));
        if (!title) throw new Error('task needs WHEN | TITLE | WHAT TO DO');
        const change = /^(delete|done|off|on|remind)$/i.exec(when)?.[1].toLowerCase();
        if (change) return { change, title };
        const got = readWhen(when, { now: Date.now(), h24: true, wake: RISES.test(title) }); // the model writes a clock, and nobody has said half a day
        if (got.unsure) throw new Error(got.unsure === 'past' ? `${when} has already passed` : `"${when}" is not a time I know. ${FORMS}`);
        const prompt = visible(unescapeText(what.join(' | '))).trim();
        if (prompt.length > FITS) throw new Error(`WHAT TO DO must fit in ${FITS} letters, because the user has to say yes to all of it`);
        return { when: got.when, said: when, title: title.slice(0, 140), prompt };
      },
      describe: (cmd) => (cmd.change ? 'Changing your tasks' : 'Saving a task'),
      async run(agent, cmd, { batch }) {
        const { tasks } = pack;
        if (!tasks) throw new Error('the task list is not there');
        const same = tasks.named(cmd.title);
        const agreed = async (question) => {
          const before = same && { ...same };
          const { yes, why } = await agent.askApproval(question);
          if (!yes) batch.deny(question, why);
          else {
            const current = tasks.named(cmd.title);
            if (before?.id !== current?.id || (before && ['title', 'prompt', 'on', 'done', 'when'].some((k) => before[k] !== current?.[k]))) {
              throw new Error('The task changed while I was asking. Check it and ask again.');
            }
          }
          return yes;
        };
        if (cmd.change) {
          if (!same) throw new Error(`there is no task called ${cmd.title}. There are: ${tasks.titles() || 'none'}`);
          const how = { delete: 'Delete', done: 'Tick off', off: 'Switch off', on: 'Switch on', remind: 'Only remind you of' }[cmd.change];
          if (cmd.change === 'on' && same.prompt) {
            if (gone(same.when)) throw new Error(`the time of "${same.title}" has passed, so give it a new one: task WHEN | ${same.title}`);
            const price = tasks.price?.(same) || '';
            if (!(await agreed(`Switch on the task “${quote(same.title)}”, which does ${inFull(same)}${price && ` ${price}`}`))) return;
            if (gone(same.when)) throw new Error('they said yes, but that time has passed meanwhile; ask them for another one');
          } else if (!meant(agent, same.title, cmd.change) && !(await agreed(`${how} your task “${quote(same.title)}”?`))) return;
          tasks.change(same.id, cmd.change);
          if (cmd.change === 'remind' && !same.on) return void batch.notes.push(`It is only a reminder now. ${off(same)}`);
          return void batch.notes.push(`"${same.title}" is ${{ delete: 'deleted', done: 'ticked off', off: 'switched off', on: 'switched on', remind: 'only a reminder now' }[cmd.change]}.`);
        }
        // "6:30" for what stood at seven in the morning is half past six in the morning.
        const near = cmd.said && same?.when?.times && !/[ap]\.?m\b/i.test(cmd.said) ? readWhen(cmd.said, { now: Date.now(), old: same.when }).when : null;
        const when = near || cmd.when || same?.when || null;
        const like = !!same && sameSchedule(same.when, when);
        const name = quote(same?.title || cmd.title);
        // Without WHAT another time changes nothing about what Bob does, unless they want to do it themselves from now on.
        const theirs = !!same?.prompt && !cmd.prompt && JUST.test(wish(agent)) && meant(agent, same.title, 'remind');
        const drops = theirs || (!!same?.prompt && !cmd.prompt && !!cmd.when && like);
        if (drops && !theirs && !(await agreed(`Only remind you of your task “${name}”?`))) return;
        const prompt = drops ? '' : cmd.prompt || same?.prompt || '';
        if (like && same.prompt === prompt) {
          tasks.show?.(same.id);
          return void batch.notes.push(same.on ? `"${same.title}" is like that already.` : off(same));
        }
        if (prompt) {
          const start = same ? `Change the task “${name}” to do` : name.toLowerCase() === quote(prompt).toLowerCase() ? 'Save a task that does' : `Save the task “${name}”, which does`;
          const price = tasks.price?.({ prompt, when }) || '';
          if (!(await agreed(`${start} ${inFull({ prompt, when })}${price && ` ${price}`}`))) return;
          if (gone(when)) throw new Error('they said yes, but that time has passed meanwhile; ask them for another one');
        }
        const t = tasks.save({ ...cmd, prompt }, same);
        if (!t.on) return void batch.notes.push(`Saved the change. ${off(t)}`);
        batch.notes.push(`${same ? 'Changed' : 'Saved'}: "${t.title}", ${t.when ? whenText(t.when, { now: Date.now() }) : 'no time'}, ${t.prompt ? 'you will do it' : 'only a reminder'}. (The same title changes it; task delete | TITLE removes it, task remind | TITLE leaves only the reminder.)`);
      },
    },
  },
});
