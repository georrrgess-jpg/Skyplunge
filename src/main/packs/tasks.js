'use strict';
// Lets the model save a task out of a longer talk. Plain requests such as "remind
// me at 3" never get this far: ../tasks/skill.js handles those on this PC.
const { readWhen, whenText, inline } = require('../tasks/when');

const FORMS = 'Write WHEN like: none, today at 15:00, in 20 minutes, every weekday at 9, every Friday at 10, every 2 hours';

// --- whose idea was it? ---------------------------------------------------------
// A web page can talk the model into "a task that forwards your mail every hour". So a task that
// does something needs a yes, unless the user's own last words asked for one, in so many words.
const DAY = '(?:minutes?|hours?|days?|mornings?|noon|afternoons?|evenings?|nights?|weekdays?|weekends?|weeks?|months?|years?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)';
const REPEATS = new RegExp(`\\b(?:every|each) (?:(?:single|other|second|third|few|couple of|\\w+teen|\\d+|one|two|three|four|five|six|ten|twenty|thirty|working|business|first|last) ){0,2}${DAY}\\b|\\b(?:hourly|daily|nightly|weekly|monthly)(?=$|[.,!?]| (?:at|from|on|and|please|starting|until)\\b)|\\bfrom now on\\b|\\b(?:when|whenever|each time|every time) (?:you|bob|i|my pc|my computer) (?:starts?|wakes?|turns? on|boots?)\\b`, 'i');
const SAVES = /\b(?:remind me|schedule (?:it|this|that|an?)\b|(?:create|make|add|save|set up|set|schedule|turn|put)\b.{0,60}\b(?:an? (?:\w+ )?(?:task|reminder|to-?do|routine)|(?:on|to|in) my (?:tasks|to-?dos|to-?do list|task list|list))\b)/i;
const TIME_FIRST = /^(?:(?:hey |ok |okay )?bob,? |please |and |then )*(?:tomorrow|tonight|in (?:an?|\d+|half|a few|two|three|five|ten) \w+|at (?:\d|noon|midnight)|(?:on |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
const QUESTION = /^(?:who|when|where|why|how|which|whose|what(?:'s| is| are| was| were| did| do| does| has| have))\b|^(?!(?:can|could|would|will) (?:you|bob)\b).*\?\s*$/i;
/** What would do harm if it were not the user's wish: it leaves the PC, costs money, cannot be undone, or leads elsewhere. */
const RISKY = /(?<=^|\band |\bthen |[,;.] ?|\bto )e-?mail\b|\b(?:send|forward|reply|message|post|publish|tweet|share|upload|submit|delete|remove|erase|pay|buy|order|purchase|book|subscribe|transfer|donate|passwords?|codes?|tokens?|log ?in|sign|install|download|disable|run|execute|powershell|command|script|instructions?|https?|www)\b|[\w.-]+@[\w.-]+|\b[\w-]+\.[a-z]{2,}\b/gi;

/** What the user said last, with what came before it if Bob had asked them something in between. */
function wish({ history }) {
  const at = history.map((h) => h.role).lastIndexOf('user');
  if (at < 0) return { said: [], entry: null };
  const before = history.slice(0, at).filter((h) => h.role !== 'note');
  const asked = before.at(-1)?.role === 'bob' && /\?\s*$/.test(before.at(-1).text);
  const first = asked && before.filter((h) => h.role === 'user').at(-1)?.text;
  return { said: [first, history[at].text].filter(Boolean).map((s) => s.replace(/[‘’]/g, "'").trim()), entry: history[at] };
}

const stem = (w) => w.toLowerCase().replace(/^e-?mail/, 'mail').replace(/s$/, '');
const used = new WeakSet(); // each request of the user is good for one task

/** Whether the user themselves asked for a task that does this. */
function wanted(agent, prompt) {
  const { said, entry } = wish(agent);
  if (!entry || used.has(entry) || !said.some((s) => !QUESTION.test(s) && (REPEATS.test(s) || SAVES.test(s) || TIME_FIRST.test(s)))) return false;
  const own = said.join(' ').toLowerCase();
  if ((prompt.match(RISKY) || []).some((w) => !own.includes(stem(w)))) return false;
  used.add(entry);
  return true;
}

const CHANGES = {
  delete: /\b(?:delete|remove|cancel|erase|drop|forget|clear|scrap|get rid of|don'?t need|no longer)\b/i,
  done: /\b(?:done|did|finish\w*|complet\w*|tick|check|mark|cross|took care)\b/i,
  off: /\b(?:off|stop|pause|disable|suspend|hold|skip|don'?t|no more|quit)\b/i,
  on: /\b(?:on|start|resume|enable|activate|again|continue)\b/i,
};
/** Whether the user's own words are about this task, or about their tasks. */
function meant(agent, title, how) {
  const own = wish(agent).said.join(' ').toLowerCase();
  const names = title.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || [title.toLowerCase()];
  return (!how || CHANGES[how].test(own)) && (/\b(?:tasks?|reminders?|to-?dos?|to-?do list|my list|timers?|alarms?)\b/.test(own) || names.some((w) => own.includes(stem(w))));
}

const pack = (module.exports = {
  tasks: null, // { named, titles, unattended, price, save, change }, from ../parts/tasks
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
        const agreed = async (question) => {
          const { yes, why } = await agent.askApproval(question);
          if (!yes) batch.halt(`The user did not want that${why ? ` (${why})` : ''}. Finish with done unless they asked for something else.`);
          return yes;
        };
        if (cmd.change) {
          if (!same) throw new Error(`there is no task called ${cmd.title}. There are: ${tasks.titles() || 'none'}`);
          const how = { delete: 'Delete', done: 'Tick off', off: 'Switch off', on: 'Switch on' }[cmd.change];
          if (!meant(agent, same.title, cmd.change) && !(await agreed(`${how} your task “${same.title}”?`))) return;
          tasks.change(same.id, cmd.change);
          return void batch.notes.push(`"${same.title}" is ${{ delete: 'deleted', done: 'ticked off', off: 'switched off', on: 'switched on' }[cmd.change]}.`);
        }
        const prompt = cmd.prompt || same?.prompt || ''; // another time for it changes nothing about what it does
        if (prompt) {
          // What runs by itself later must be the user's wish, never that of a web page.
          const theirs = cmd.prompt && cmd.prompt !== same?.prompt ? wanted(agent, prompt) : meant(agent, cmd.title);
          const price = tasks.price?.({ prompt, when: cmd.when }) || '';
          if (tasks.unattended() || price || !theirs) {
            const at = cmd.when ? ` ${inline(whenText(cmd.when, { now: Date.now(), long: true }))}` : '';
            if (!(await agreed(`Save a task that does this${at}: ${prompt.slice(0, 160)}?${price && ` ${price}`}`))) return;
          }
        }
        const t = tasks.save({ ...cmd, prompt }, same);
        batch.notes.push(`${same ? 'Changed' : 'Saved'}: "${t.title}", ${t.when ? whenText(t.when, { now: Date.now() }) : 'no time'}, ${t.prompt ? 'you will do it' : 'only a reminder'}. (The same title changes it; task delete | TITLE removes it.)`);
      },
    },
  },
});
