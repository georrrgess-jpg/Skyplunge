'use strict';
// A working day with Bob in half a minute: hundreds of sentences, jobs, reminders and naps, with every part of him.
// Every hour it is counted what he holds on to: memory, timers, listeners, open files, and what lies on the disk.
//   node --expose-gc test/day.js [hours] [sentences an hour]      prints a line of JSON for each hour
const clock = require('./jump-clock');
clock.install();
const EventEmitter = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const v8 = require('node:v8');

const emitters = new Set();
const { on } = EventEmitter.prototype;
EventEmitter.prototype.on = EventEmitter.prototype.addListener = function (...args) {
  if (![...emitters].some((r) => r.deref() === this)) emitters.add(new WeakRef(this));
  return on.apply(this, args);
};
const listeners = () => {
  const all = {};
  for (const r of emitters) {
    const e = r.deref();
    if (!e) emitters.delete(r);
    else for (const name of e.eventNames()) all[`${e.constructor.name} ${String(name)}`] = (all[`${e.constructor.name} ${String(name)}`] || 0) + e.listenerCount(name);
  }
  return all;
};

const { everyone } = require('./all-parts');
const HOURS = +process.argv[2] || 8, SENTENCES = +process.argv[3] || 70;
const DAY = [
  'What time is it?', 'What’s 18% of 240?', 'Remind me in 20 minutes to call Dana', 'Add milk to my shopping list', 'Set a timer for 5 minutes', 'What’s the weather tomorrow?',
  ['Rename the sheet to March', 'say On it.\npress Sheet1\ndone Renamed.\n'], 'Thanks', 'How far is the moon?', 'Remember that my parking spot is 14B', 'What do you know about me?', 'Open Chrome',
  ['Make the title bold', 'key ctrl+b\ndone The title is bold.\n'], 'What’s on my list?', 'Done with milk', 'Turn it up a bit', 'What did I ask you before?', 'Start a stopwatch', 'Stop the stopwatch',
  ['Reply to Dana that Friday works', 'type Friday works for me.\ndone I wrote the reply.\n'], 'Undo that', 'Tell me a joke', 'What’s wrong?', 'Why are you so slow?', 'Write down that the meeting moved to 3', 'What have you spent today?',
  ['Find the invoice from Baker and open it', 'say Looking.\nkey ctrl+f\n', 'done It is open.\n'], 'Never mind', 'What can you do?', 'Forget about my parking spot', 'Clear my shopping list', 'Good, thanks', 'Who wrote Dune?', 'Draw me a cat',
];

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).reduce((sum, f) => {
  if (!f.isFile()) return sum;
  try { sum.bytes += fs.statSync(path.join(f.parentPath || f.path, f.name)).size; sum.files++; } catch {}
  return sum;
}, { files: 0, bytes: 0 });

/** What he holds on to, and apart from it what the engine has compiled: an expression becomes machine code when it is used again, so that grows for some hours and then stays. */
const memory = () => {
  const code = v8.getHeapSpaceStatistics().filter((x) => /^code_/.test(x.space_name)).reduce((a, x) => a + x.space_used_size, 0), mb = (n) => +(n / 1e6).toFixed(1);
  return { heapMB: mb(process.memoryUsage().heapUsed - code), codeMB: mb(code) };
};

(async () => {
  const ends = [], quiet = console.error;
  console.error = console.warn = () => {};
  const b = await everyone({ after: (fn) => ends.push(fn), mock: {}, name: 'day' });
  const { talk, agent } = b, dir = b.ctx.app.getPath('userData');
  const wait = async (fn, times = 3000) => { for (let i = 0; i < times && fn(); i++) (await clock.skip(20, 20), await new Promise((r) => clock.real.setTimeout(r, 0))); };
  let said = 0;
  const report = (hour) => {
    for (const all of [b.requests, b.asides, b.log, b.captions, b.spoken, b.sent, b.plans, b.questions, b.pasted, b.opened, b.made]) if (all) all.length = 0; // what the test itself keeps
    global.gc?.();
    global.gc?.();
    const heard = listeners(), handles = process.getActiveResourcesInfo().filter((x) => !/Timeout|Immediate|TTY|Pipe/.test(x));
    console.log(JSON.stringify({ hour, said, ...memory(), timers: clock.timers.size, listeners: Object.values(heard).reduce((a, x) => a + x, 0), files: fs.existsSync('/proc/self/fd') ? fs.readdirSync('/proc/self/fd').length : 0, handles: handles.length, disk: size(dir), ...(process.env.WHO ? { heard, waits: [...clock.timers.values()].map((t) => `${t.ms} ${String(t.fn).replace(/\s+/g, ' ').slice(0, 90)}`).sort() } : {}) }));
  };
  report(0);
  for (let hour = 1; hour <= HOURS; hour++) {
    for (let i = 0; i < SENTENCES; i++, said++) {
      const one = DAY[said % DAY.length], [text, ...replies] = [].concat(one);
      if (!talk.active) await talk.start();
      b.script.push(...replies.map((r) => ({ text: r })));
      if (said % 3) talk.submit(text);
      else b.say(text);
      await wait(() => agent.running || talk.busy > 0);
      if (agent.approval) agent.answer(agent.approval.id, true);
      if (i % 7 === 6) talk.end();
      await clock.skip(3600e3 / SENTENCES);
    }
    b.script.length = 0;
    report(hour);
  }
  for (const fn of ends) await fn();
  console.error = quiet;
  process.exit(0);
})().catch((e) => (process.stdout.write(`${e.stack}\n`), process.exit(1)));
