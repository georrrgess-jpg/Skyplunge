'use strict';
// What people say while Bob is at work, and what should become of each: `node test/during-bench.js` prints how many of
// them end up where they belong, how many leave the running step alone, and how many cost a request.
// It goes by what can be seen from outside, so it also runs on an older Bob.
require('node:events').defaultMaxListeners = 0; // many Bobs at once
const { whole, sleep } = require('./whole');

const JOB = 'Write a letter to Ana about the trip in March and save it as Trip';
/**
 * [what they say, what should become of it, the reply to the small request when it takes one]
 *   beside: answered, and the job never notices   job: it reaches the job, which goes on with all that was asked
 *   other: a job of its own, in line or alongside   nothing: no reply, no change   pause, on, stop   new: this instead of the job
 */
const SAID = [
  // How far he is: known here, so at once and for nothing.
  ['What are you doing?', 'beside'], ['How’s it going?', 'beside'], ['How far are you?', 'beside'], ['How long still?', 'beside'], ['How much longer?', 'beside'],
  ['How long will it take?', 'beside'], ['Are you done yet?', 'beside'], ['Is it finished?', 'beside'], ['What’s left?', 'beside'], ['What have you done so far?', 'beside'],
  ['Are you still there?', 'beside'], ['Wait, what are you doing?', 'beside'], ['What did I ask you to do again?', 'beside'], ['Which step are you on?', 'beside'], ['What’s next?', 'beside'],
  // About the job, and only its own notes can tell.
  ['Did you find it?', 'beside', 'ANSWER Not yet, I’m still writing.'], ['Which one did you pick and why?', 'beside', 'ANSWER The blank page, as nothing else was open.'], ['Did you save it?', 'beside', 'ANSWER Not yet, that comes last.'],
  ['Why did you click that?', 'beside', 'ANSWER To get a new page.'], ['Is it addressed to Ana?', 'beside', 'ANSWER Yes, to Ana.'], ['What did you write?', 'beside', 'ANSWER Only the first line so far.'],
  ['Who are you writing to?', 'beside', 'ANSWER To Ana.'], ['Are you sure that’s right?', 'beside', 'ANSWER Yes, that is what you asked for.'], ['Did you use the March dates?', 'beside', 'ANSWER Yes.'],
  // About the world.
  ['What’s the capital of Portugal?', 'beside', 'Lisbon.'], ['Who wrote Hamlet?', 'beside', 'Shakespeare.'], ['How do you spell necessary?', 'beside', 'N, e, c, e, s, s, a, r, y.'], ['How many ounces are in a pound?', 'beside', 'Sixteen.'],
  ['What’s 15 percent of 80?', 'beside'], ['What time is it?', 'beside'], ['What’s the weather like?', 'beside'], ['Quick question, how tall is the Eiffel Tower?', 'beside', 'About 330 metres.'],
  ['Hey Bob, why is the sky blue?', 'beside', 'Air scatters blue light the most.'], ['Wait, when did the Berlin Wall fall?', 'beside', 'In 1989.'], ['Is a tomato a fruit?', 'beside', 'Yes.'], ['By the way, what does ephemeral mean?', 'beside', 'It means short-lived.'],
  // Known only from what stands on the screen.
  ['What’s that?', 'beside', 'ANSWER That is the ribbon.'], ['Wait, what’s that?', 'beside', 'ANSWER That is the ribbon.'], ['What does this error mean?', 'beside', 'ANSWER The disk is full.'], ['What’s that red button?', 'beside', 'ANSWER It closes the window.'],
  ['What does it say there?', 'beside', 'ANSWER It says saved.'], ['Who is that in the picture?', 'beside', 'ANSWER I can’t tell who that is.'], ['Can you see the window on the right?', 'beside', 'ANSWER Yes, it is a calendar.'],
  // More of the same.
  ['And also mention the hotel.', 'job'], ['Also add the date.', 'job'], ['And put it in blue.', 'job'], ['Make sure it’s polite.', 'job'], ['Don’t forget the flight number.', 'job'], ['Add a line about the weather too.', 'job'],
  ['Oh, and sign it with my name.', 'job'], ['Can you also make the title bold?', 'job'], ['And print it when it’s saved.', 'job'], ['Include the price as well.', 'job'], ['Remember to thank her.', 'job'],
  // Something about it is to be different.
  ['No, the April one.', 'job'], ['No, to Anna.', 'job'], ['Make it shorter.', 'job'], ['Make it bigger.', 'job'], ['Make it a bit bigger.', 'job'], ['Actually, call it Holiday.', 'job'], ['Not in Word, in Notepad.', 'job'], ['Use a different font.', 'job'],
  ['I meant the trip to Rome.', 'job'], ['In French, please.', 'job'], ['Two pages instead.', 'job'], ['Don’t save it.', 'job'], ['It should be more formal.', 'job'], ['Wait, not the blue one.', 'job'], ['Change the date to May.', 'job'], ['Scroll down.', 'job'],
  ['What about the March one?', 'job', 'CHANGE'], ['Why don’t you use the template?', 'job', 'CHANGE'], ['Shouldn’t it say Dear Ana?', 'job', 'CHANGE'],
  // Another matter.
  ['Can you also open Spotify?', 'other'], ['Open Spotify.', 'other'], ['After that, open Chrome.', 'other'], ['When you’re done, email Sam the summary.', 'other'], ['In the background, look up flights to Rome.', 'other'],
  ['Book a table for two on Friday.', 'other', 'TASK'], ['Find me a cheap flight to Oslo.', 'other', 'TASK'],
  // This instead of it.
  ['Forget that, open Spotify instead.', 'new'], ['Stop that and write to Sam.', 'new'],
  // For nobody, or nothing that wants an answer.
  ['Okay.', 'nothing'], ['Yes.', 'nothing'], ['Looks good.', 'nothing'], ['Mm-hm.', 'nothing'], ['Nice.', 'nothing'], ['Perfect, thanks.', 'nothing'], ['Yeah, see you at six.', 'nothing', 'NOTHING'], ['Mom, dinner is in the oven.', 'nothing', 'NOTHING'],
  ['Keep going.', 'nothing'],
  // Its pace.
  ['Pause.', 'pause'], ['Wait a second.', 'pause'], ['Wait.', 'pause'], ['One moment.', 'pause'], ['Give me a minute.', 'pause'], ['Hurry up.', 'beside'], ['Take your time.', 'beside'], ['Stop.', 'stop'], ['Never mind.', 'stop'],
];

/** Says it in the middle of a step, after a few are done. */
async function one([text, want, reply], t) {
  const b = await whole(t);
  await b.talk.start();
  b.input.windows = [{ id: 2, title: 'Letter - Word', exe: 'winword', front: true }];
  b.apps.find = (n) => (/^(chrome|spotify|word|notepad)$/i.test(n) ? { name: n } : null);
  b.script.push({ text: 'plan Open a new page | Write the letter | Save it\nclick 1 1 a\n' }, { text: 'step 2\nclick 2 2 b\n', ms: 60000 });
  b.talk.submit(JOB);
  for (let i = 0; i < 400 && !b.log.includes('click 2'); i++) await sleep(5);
  const { agent, talk } = b, { ctl } = agent, before = b.captions.length, asides = b.asides.length, sent = [], send = agent.send.bind(agent);
  agent.send = (s, ...more) => (sent.push(s), send(s, ...more));
  let other = 0;
  for (const way of ['enqueue', 'aside']) {
    const was = talk.jobs[way].bind(talk.jobs);
    talk.jobs[way] = (...a) => (other++, was(...a));
  }
  const opens = talk.during?.opens?.bind(talk.during);
  if (opens) talk.during.opens = (...a) => (other++, opens(...a)); // a program, between two steps
  if (reply) b.chats.push(reply);
  b.say(text);
  await sleep(150);
  const heard = () => want !== 'beside' || b.captions.length > before; // an answer may take its time on a PC that is busy
  for (let i = 0; i < 400 && (talk.busy > 0 || talk.during?.going.size || !heard()); i++) await sleep(5);
  const kept = String(agent.goal ? agent.goal.text : agent.request).startsWith('Write a letter'), lines = b.captions.slice(before);
  const got = agent.halted ? 'stop' : agent.resting && !agent.resting.brief ? 'pause' : sent.length ? (kept ? 'job' : 'new') : other ? 'other' : lines.length ? 'beside' : 'nothing';
  const did = { text, want, got, kept, whole: !ctl.signal.aborted, asked: b.asides.length - asides, lines };
  talk.stopEverything();
  return did;
}

async function bench() {
  const all = [], ends = [], t = { after: (f) => ends.push(f), mock: {} };
  for (let i = 0; i < SAID.length; i += 12) all.push(...(await Promise.all(SAID.slice(i, i + 12).map((s) => one(s, t)))));
  for (const f of ends.reverse()) await f();
  return all;
}

/** Those for which the running step had no reason to be cut off. */
const QUIET = new Set(['beside', 'other', 'nothing', 'pause']);

if (require.main === module) {
  bench().then((all) => {
    const quiet = all.filter((d) => QUIET.has(d.want)), stay = all.filter((d) => !['new', 'stop'].includes(d.want));
    for (const d of all.filter((x) => x.got !== x.want)) console.log(`  “${d.text}” ${d.got}, not ${d.want}${d.lines.length ? ` (${d.lines.join(' / ')})` : ''}`);
    console.log(`${all.length} said during a job; where they belong: ${all.filter((d) => d.got === d.want).length}`);
    console.log(`no reason to cut the step off: ${quiet.length}; left alone: ${quiet.filter((d) => d.whole).length}`);
    console.log(`the first request still known, of ${stay.length}: ${stay.filter((d) => d.kept).length}`);
    console.log(`settled without any request: ${all.filter((d) => !d.asked).length}`);
    process.exit(0);
  });
}

module.exports = { SAID, QUIET, bench };
