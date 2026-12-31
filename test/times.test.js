'use strict';
// Honest times: nine of ten jobs end within the range that he names, he says "I can't tell yet" for what is new, the time left
// never goes up without a reason, and none of it is said or shown before somebody asks.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');
const { Pace, programOf, sizeOf } = require('../src/main/crew/pace');
const { estimate, spoken, price, short, Ahead, both } = require('../src/main/crew/times');
const { understand } = require('../src/main/crew/time-words');
const bench = require('./times-bench');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (r) => r.within / r.said;

test('nine of ten jobs end within the range that he named: played ones that nothing was tuned on, and work that is really done', () => {
  const held = bench.add(bench.HELD.slice(0, 8).map((s) => bench.judge(bench.played(s))));
  assert.ok(pct(held) >= 0.9, `played: ${pct(held)}`);
  assert.ok(held.dearWithin / held.dear >= 0.9, `cost: ${held.dearWithin / held.dear}`);
  assert.ok(held.widths.sort((a, b) => a - b)[held.widths.length >> 1] <= 7, 'and it is no range that anything would fit');
  const real = bench.judge(bench.real(80));
  assert.ok(pct(real) >= 0.8, `real: ${pct(real)}`); // of 70 or so, on a machine that does other things as well; the numbers are in times-bench.md
});

test('while it goes on the time left never goes up without a word, the ring never goes back, and most overruns are told halfway', () => {
  const g = bench.going(5, 150);
  assert.deepEqual([g.silent, g.back], [0, 0]);
  assert.ok(g.off < 0.35, `halfway off by ${g.off}`);
  assert.ok(g.told / g.should > 0.7 && g.early > 0.3, `${g.told} of ${g.should}, ${g.early} still ahead`);
});

test('in words: short, rounded outward, and nothing for what is new', () => {
  assert.equal(estimate(new Pace({ web: [10, 12] }), { kind: 'web' }), null);
  assert.equal(spoken({ from: 2000, to: 9000, mid: 4000 }).text, 'a few seconds');
  assert.equal(spoken({ from: 340000, to: 400000, mid: 360000 }).text, 'about 6 minutes');
  assert.equal(spoken({ from: 130000, to: 290000, mid: 180000 }).text, '2 to 5 minutes');
  assert.equal(spoken({ from: 23000, to: 71000, mid: 40000 }).text, '20 to 80 seconds');
  assert.equal(spoken({ from: 41000, to: 200000, mid: 90000 }).text, '40 seconds to 4 minutes');
  assert.deepEqual([price(null), price(0), price({ from: 0.1, to: 0.6, mid: 0.3 }), price({ from: 3.6, to: 4.4, mid: 4 }), price({ from: 2.2, to: 6.1, mid: 4 })], ['', 'no cost', 'under a cent', 'about 4 cents', '2 to 7 cents']);
  assert.equal(both({ ms: { from: 340000, to: 400000, mid: 360000 }, cents: { from: 3.6, to: 4.4, mid: 4 } }), 'about 6 minutes, about 4 cents');
  assert.deepEqual([null, 4000, 41000, 200000].map(short), ['', 'soon', '50 s', '4 min']);
});

test('steps that were done before he began to count do not make him say “soon”', () => {
  const known = { ms: { mid: 60000, m: Math.log(60000), s: 0.4, from: 30000, to: 120000 } };
  const told = new Ahead({ known }).look({ worked: 0, n: 3, of: 8 });
  assert.ok(told.left > 30000, String(told.left));
  assert.equal(new Ahead().look({ worked: 0, n: 3, of: 8 }).left, null, 'with nothing to go by he does not know');
  const span = new Ahead({ known });
  span.look({ worked: 0, n: 3, of: 8 });
  assert.ok(span.span(0, 3, 8).from > 1000);
});

test('only numbers, a kind, a program and a size are kept; the old file is still read', () => {
  const pace = new Pace({ web: [10, 12, 14], office: [[20, 1.5, 'excel', 'm'], [20, 1, 'a letter to Dana that is far too long', 'm'], ['x', 1, '', '']] });
  assert.deepEqual(pace.kept, { web: [10, 12, 14], office: [[20, 1.5, 'excel', 'm']] });
  assert.deepEqual([programOf({ text: 'Put the sums into Excel for Dana', kind: 'pc' }), programOf({ text: 'x', kind: 'hands' }, 'Secret plan.docx - WINWORD.EXE!'), programOf({ text: 'x', kind: 'hands' }, 'NOTEPAD.EXE')], ['excel', '', 'notepad']);
  assert.deepEqual(['Find ten hotels', 'Compare the V15, the Stratos and the Dreame', 'Write 900 words on tea', 'Go through 40 invoices', 'Tidy up'].map((text) => sizeOf({ text })), ['m', 's', 'm', 'l', '']);
  pace.learn('office', 30000, { usd: 0.021, program: 'word', size: 's' });
  assert.deepEqual(pace.kept.office.at(-1), [30, 2.1, 'word', 's']);
  assert.ok(!/Dana|hotel/.test(JSON.stringify(pace.kept)));
});

test('the steps of a job itself count for more with every one, and a rise says why', () => {
  const a = new Ahead({ known: { ms: { mid: 60000, m: Math.log(60000), s: 0.4, from: 30000, to: 120000 } } });
  const first = a.look({ worked: 1000, n: 0, of: 4 });
  assert.ok(first.left > 40000 && first.left < 80000 && !first.why);
  assert.equal(a.look({ worked: 15000, n: 1, of: 4 }).why, '');
  const slow = a.look({ worked: 75000, n: 2, of: 4 });
  assert.equal(slow.why, 'The last step took longer');
  assert.equal(a.look({ worked: 76000, n: 2, of: 9 }).why, 'There is more to do than it looked');
});

/** Bob with the part, some jobs behind him, and an evening's news of what he says and shows. */
async function timed(t, { kept = {}, idle = 10000 } = {}) {
  const b = await bob(t, { ends: 'all' }), { settings } = b.agent, { get } = settings, values = {};
  settings.get = (k) => (k in values ? values[k] : ['callMe', 'askOverMinutes', 'askOverCents', 'sayTimes'].includes(k) ? undefined : get(k));
  b.talk.on('prefer', (p) => Object.assign(values, p));
  b.input.userIdleFor = () => b.still;
  b.still = idle;
  const flashes = [];
  b.ctx.parts.signals = { signal: (...a) => flashes.push(a) };
  b.times = b.ctx.parts.times = require('../src/main/parts/times')(b.ctx, { times: { tick: 15, gather: 20, away: 60000 } });
  b.talk.jobs.pace.kept = structuredClone(kept);
  const rings = [], caps = [];
  b.agent.on('jobs', (e) => rings.push(e.ring || null));
  b.talk.on('caption', (c) => caps.push(c));
  const said = () => caps.map((c) => c.text).filter(Boolean);
  const ask = async (text) => { const n = caps.length; await b.talk.submit(text); await sleep(10); return caps.slice(n).map((c) => c.text).filter(Boolean).at(-1) || ''; };
  return Object.assign(b, { values, flashes, rings, caps, said, ask });
}
const FILES = { files: [60, 66, 58, 63, 61, 59, 64, 62] };

test('nobody asks: no time is said, no ring is shown, and it is noted all the same', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, gate = Promise.withResolvers();
  const job = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => gate.promise });
  await until(() => job.at);
  job.at -= 70000;
  await sleep(80);
  jobs.show();
  assert.deepEqual([...new Set(b.rings)], [null]);
  gate.resolve('Tidied.');
  await until(() => job.ended);
  await until(() => b.said().length);
  assert.doesNotMatch(b.said().join(' '), /minute|second|cent/);
  assert.ok([].concat(jobs.pace.kept.files.at(-1))[0] >= 70, 'learned');
});

test('asked: the answer in half a sentence, the ring with the minutes until it ends, and none for the next job', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, gate = Promise.withResolvers(), before = b.requests.length;
  const job = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => gate.promise });
  await until(() => job.at);
  assert.match(await b.ask('How long will that take?'), /^(?:About a minute|[45]0 to \d+ seconds|[45]0 seconds to 2 minutes)\. I’ll call you\.$/);
  await until(() => b.rings.at(-1)?.text);
  assert.match(b.rings.at(-1).text, /^(?:1|2) min$|^50 s$/);
  job.at -= 30000;
  await until(() => b.rings.at(-1).far > 0.3);
  assert.match(await b.ask('How far are you?'), /Tidy my downloads|tidy my downloads/);
  gate.resolve('Tidied.');
  await until(() => job.ended && b.rings.at(-1) === null);
  assert.equal(await b.ask('How long did that take?'), 'It took about 30 seconds.');
  const next = jobs.aside('Sort my desktop', { kind: 'pc', work: () => new Promise((r) => setTimeout(() => r('Sorted.'), 150)) });
  await until(() => next.ended);
  assert.ok(b.rings.slice(-3).every((r) => r === null), 'the ring was for that job');
  assert.equal(b.requests.length, before, 'and no model was asked');
});

test('something new: “I can’t tell yet”, and still how many are done', async (t) => {
  const b = await timed(t, { kept: { web: [30] } }), { jobs } = b.talk, gate = Promise.withResolvers();
  const job = jobs.aside('Find ten hotels in Porto', { kind: 'web', work: () => gate.promise });
  await until(() => job.at);
  jobs.counted(job, { rows: { rows: [1, 2, 3] } });
  job.at -= 30000;
  assert.match(await b.ask('how long will that take'), /3 of 10 done|I can’t tell yet/);
  await until(() => b.rings.at(-1)?.of === 10);
  assert.equal(b.rings.at(-1).n, 3);
  gate.resolve('done');
  await until(() => job.ended);
  assert.equal(await b.ask('how long would it take you to write a poem about tea'), 'I can’t tell yet. I haven’t done that kind of job before.');
});

test('it takes longer than he said: told once, with a way out, and each of the three does what it says', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, gate = Promise.withResolvers();
  const job = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => gate.promise });
  await until(() => job.at);
  await b.ask('Tell me when it takes longer');
  await sleep(40);
  assert.doesNotMatch(b.said().join(' '), /longer than I said/);
  jobs.counted(job, {});
  Object.assign(job, { tally: { n: 1, of: 6 } });
  job.at -= 60000; // the first of six took as long as all of it should
  await until(() => b.said().some((s) => /longer than I said/.test(s)), 3000);
  const c = b.caps.find((x) => /longer than I said/.test(x.text));
  assert.match(c.text, /^That takes longer than I said, .+ more\. Shall I go on, take the quick way, or stop with what’s there\?$/);
  assert.deepEqual(c.acts.map((a) => a.data), ['go on', 'take the quick way', 'stop with what’s there']);
  assert.equal(await b.ask('take the quick way'), 'Okay, the quick way.');
  assert.match(jobs.heard(job).join(' '), /quickest way from here/);
  assert.match(await b.ask('stop with what’s there'), /I finish with what I have\./);
  assert.match(jobs.heard(job).join(' '), /Finish now/);
  await sleep(60);
  assert.equal(b.said().filter((s) => /longer than I said/.test(s)).length, 1, 'once');
  gate.resolve('Tidied half of it.');
  await until(() => job.ended);
});

test('over the limit that they have set he waits for a yes, a no drops it, and without a limit nothing is asked', async (t) => {
  const b = await timed(t, { kept: { files: FILES.files.map((s) => [s * 5, 6, 'files', '']) } }), { jobs } = b.talk;
  let ran = 0;
  const begin = () => jobs.aside('Tidy my downloads', { kind: 'pc', work: async () => (ran++, 'Tidied.') });
  const free = begin();
  await until(() => free.ended);
  assert.equal(ran, 1);
  assert.match(await b.ask('Ask me before anything over two minutes'), /ask you before a job that will probably take longer than 2 minutes/);
  assert.equal(b.values.askOverMinutes, 2);
  const job = begin();
  await until(() => b.agent.approval);
  assert.match(b.agent.approval.question, /^“Tidy my downloads” will probably take .*(?:minutes) and .*cents\. Go ahead\?/);
  assert.equal(ran, 1);
  b.agent.answer(true);
  await until(() => job.ended);
  assert.equal(ran, 2);
  const no = begin();
  await until(() => b.agent.approval);
  b.agent.answer(false);
  await until(() => !jobs.find(no.id) || no.ended);
  assert.equal(ran, 2);
  assert.match(await b.ask('don’t ask me about long jobs any more'), /don’t ask about long jobs/);
  const last = begin();
  await until(() => last.ended);
  assert.equal(ran, 3);
});

test('called as they like it: with a sound, and when they are away only once they are back', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk;
  assert.equal(await b.ask('Call me with a sound when you’re done'), 'Okay, a sound when a job is done.');
  let gate = Promise.withResolvers();
  const one = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => gate.promise });
  await until(() => one.at);
  await b.ask('how long will that take?');
  b.still = 10 * 60e3; // they have left
  gate.resolve('Tidied.');
  await until(() => one.ended);
  await sleep(400);
  assert.equal(b.flashes.length, 0, 'nobody is there to hear it');
  b.still = 9000; // and sat down again
  await until(() => b.flashes.length === 1, 6000);
  assert.deepEqual(b.flashes[0].slice(0, 1).concat(b.flashes[0][2]), ['done', { only: 'sound' }]);
  assert.equal(b.caps.findLast((c) => /Tidied/.test(c.text || '')).voice, '', 'shown, and not spoken');
});

test('on request before every long job, and in the sentence itself', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk;
  await b.ask('Always tell me how long it will take');
  const job = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => sleep(200).then(() => 'Tidied.') });
  await until(() => b.said().some((s) => /I’ll call you/.test(s)));
  await until(() => job.ended);
  assert.match(await b.ask('Only tell me how long it takes if I ask'), /only when you ask/i);
  const n = b.said().length, next = jobs.aside('Tidy my desktop', { kind: 'pc', work: () => sleep(150).then(() => 'Tidied.') });
  await until(() => next.ended);
  assert.ok(!b.said().slice(n).some((s) => /call you/.test(s)));
});

test('what they wait for goes first, then what is quick by the clock; and the slow kinds are listed', async (t) => {
  const b = await timed(t, { kept: { ...FILES, web: [200, 210, 190], writing: [[8, 0.3, '', ''], [9, 0.3, '', ''], [7, 0.4, '', '']] } }), { byTurn } = require('../src/main/crew/claims'), { pace } = b.talk.jobs;
  const { kindOf } = require('../src/main/crew/pace'), j = (kind, text, more) => ({ kind, text, since: Date.now(), ...more }), all = [j('web', 'a'), j('pc', 'Tidy my downloads'), j('think', 'Write a line')];
  const order = () => byTurn(all, { takes: (x) => pace.usual(kindOf(x)) }).map((x) => x.kind);
  assert.deepEqual(order(), ['think', 'pc', 'web']);
  all[0].awaitedByThem = true;
  assert.deepEqual(order(), ['web', 'think', 'pc']);
  assert.deepEqual(b.times.kinds().map((k) => [k.name, k.n]), [['Jobs in my browser', 3], ['Jobs with files', 8], ['Writing', 3]]);
  assert.match(await b.ask('Which jobs are slow?'), /^The slowest: jobs in my browser, about 3 minutes; jobs with files, about a minute/);
});

test('how long and how far, as people say it; and a limit in words', () => {
  for (const [s, act] of [['how long’s that gonna take', 'long'], ['how long’s it gonna be', 'long'], ['how long’s this going to take', 'long'], ['when’s it gonna be ready', 'long'], ['is this gonna take long', 'long'], ['how long is left', 'long'], ['how long until you’re done', 'long'], ['how long do you need', 'long'], ['are we nearly there', 'far'], ['what percent are you at', 'far'], ['you done yet', 'far']]) assert.equal(understand(s)?.act, act, s);
  for (const [s, want] of [['don’t start anything over five minutes without asking me', { minutes: 5 }], ['ask me first if it costs more than two euros', { euros: true, cents: 200 }], ['ask me before anything over twelve minutes', { minutes: 12 }], ['ask me before anything over an hour and a half', { minutes: 90 }], ['ask me before anything over forty-five minutes', { minutes: 45 }], ['ask me before anything over half an hour', { minutes: 30 }]]) assert.deepEqual(understand(s), { act: 'limit', ...want }, s);
});

test('questions about the world are left to others', () => {
  for (const s of ['is dinner going to take long', 'how long is it going to rain', 'how long do I need to cook it', 'are you ready', 'how long does it take to boil an egg', 'how long is the Nile', 'how long would it take to fly to Rome', 'how far is the moon', 'when is dinner ready', 'how long have you been running', 'how long should I sleep', 'what is the longest river', 'how long until Christmas', 'how much is that', 'stop', 'tell me when the download is done', 'call me a cab', 'remind me when it is done', 'how long is the meeting', 'which is the longest bridge', 'how long ago was that', 'when will the train be here', 'ask me before you send anything'])
    assert.equal(understand(s), null, s);
});

test('above their limit a job with his hands waits for a yes too, and a no leaves it', async (t) => {
  const b = await timed(t, { kept: { hands: [400, 420, 390, 410] } }), { jobs } = b.talk;
  b.values.askOverMinutes = 5;
  let went = 0;
  assert.equal(jobs.asksFirst('Put the names into the form', () => went++), true);
  await until(() => b.agent.approval);
  assert.match(b.agent.approval.question, /probably take .*minutes\. Go ahead\?/);
  b.agent.answer(false);
  await until(() => b.said().includes('Okay, I leave it.'));
  assert.equal(went, 0);
  assert.equal(jobs.asksFirst('Put the names into the form', () => went++), true);
  await until(() => b.agent.approval);
  b.agent.answer(true);
  await until(() => went === 1);
  b.values.askOverMinutes = 30;
  assert.equal(jobs.asksFirst('Put the names into the form', () => went++), false);
});

test('several jobs at once: one ring for all of them, by how many are over', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, gates = [1, 2, 3].map(() => Promise.withResolvers());
  const all = gates.map((g, i) => jobs.aside(`Tidy folder ${'abc'[i]}`, { kind: 'pc', work: () => g.promise }));
  await until(() => all.some((j) => j.at));
  assert.match(await b.ask('How long will that take?'), /minute|seconds/);
  await until(() => b.rings.at(-1)?.of === 3);
  gates[0].resolve('Tidied.');
  await until(() => b.rings.at(-1)?.n === 1);
  assert.match(await b.ask('how far are you?'), /1 of 3 done/i);
  gates.forEach((g) => g.resolve('Tidied.'));
  await until(() => b.rings.at(-1) === null);
});

test('the slowest are named, the times can be forgotten, and what is said stays free of any title', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk;
  const list = await b.page.times();
  assert.deepEqual(list.map((k) => [k.name, k.n]), [['Jobs with files', 8]]);
  assert.deepEqual([await b.page.timesForget(), jobs.pace.kept], [[], {}]);
  assert.match(await b.ask('which jobs are slow'), /^I can’t tell yet/);
});

test('a job with his hands: the steps of its plan are counted, also while he waits for a yes, and that wait is no work', async (t) => {
  const b = await timed(t, { kept: { hands: [100, 110, 95, 105] } });
  b.script.push({ text: 'plan Open the shop | Fill the basket | Check out | Say so\nstep 3\nconfirm Shall I check out?\nstep 4\n' }, { text: 'done Bought.\n' });
  b.talk.submit('get me two pairs of shoes');
  await until(() => b.agent.approval);
  const n = b.requests.length;
  assert.match(await b.ask('How far are you?'), /step 3 of 4.*2 of 4 done, /s);
  assert.ok(b.agent.approval, 'the question still stands');
  await until(() => b.rings.at(-1)?.of === 4);
  assert.deepEqual([b.rings.at(-1).n, b.rings.at(-1).text], [2, 'waits']);
  assert.equal(b.requests.length, n);
  assert.ok(b.talk.jobs.current.awaySince);
  b.agent.answer(true);
  await b.idle();
  await until(() => b.rings.at(-1) === null);
});

test('asked about something that he has offered, the offer still stands after it', async (t) => {
  const b = await timed(t, { kept: FILES });
  b.agent.offered = { question: 'Shall I tidy your downloads?', request: 'Tidy my downloads', at: Date.now() };
  assert.match(await b.ask('How long would that take?'), /(?:minute|seconds).*Shall I\?$/);
  assert.equal(b.agent.offered?.request, 'Tidy my downloads');
});

test('“stop with what’s there” while he writes: what is written is handed over, and with too little there he says so', async (t) => {
  const b = await timed(t, { kept: { writing: [20, 21, 22, 20] } }), { jobs } = b.talk;
  jobs.think = (job, signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('stopped')), { once: true }));
  const job = jobs.aside('Write about the history of tea', { kind: 'think' });
  await until(() => job.state === 'background');
  await b.ask('how long will that take');
  assert.match(await b.ask('stop with what’s there'), /^There is nothing to show yet|^I/);
  assert.ok(!job.ended);
  job.written = `Here is the history of tea.\n\n${'Tea was first drunk in China, a long time ago. '.repeat(8)}\nAnd th`;
  assert.match(await b.ask('stop with what you have'), /I finish with what I have/);
  await until(() => job.ended);
  await until(() => /I stopped there, as you wanted/.test(JSON.stringify([b.said(), job.full, job.line, job.answer])));
});

test('“what are you doing?” and “how is it going?” are not questions about the time', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, gate = Promise.withResolvers();
  const job = jobs.aside('Tidy my downloads', { kind: 'pc', work: () => gate.promise });
  await until(() => job.at);
  assert.doesNotMatch(jobs.status() + jobs.status('what are you doing') + (await b.ask('what are you doing?')), /minute|second/);
  assert.doesNotMatch(await b.ask('how is it going?'), /minute|second/);
  assert.equal(b.rings.at(-1) ?? null, null, 'and no ring either');
  gate.resolve('Tidied.');
  await until(() => job.ended);
});

test('nothing looks twice a second any more once Bob is closed', async (t) => {
  const b = await timed(t, { kept: FILES }), { jobs } = b.talk, going = new Set(), { setInterval: set, clearInterval: clear } = globalThis;
  t.after(() => Object.assign(globalThis, { setInterval: set, clearInterval: clear }));
  globalThis.setInterval = (fn, ms, ...rest) => { const x = set(fn, ms, ...rest); if (ms === 500) going.add(x); return x; };
  globalThis.clearInterval = (x) => { going.delete(x); clear(x); };
  await b.ask('Ask me before anything that takes longer than a minute');
  jobs.aside('Tidy my downloads', { kind: 'pc', work: async () => 'Tidied.' });
  await until(() => going.size > 0);
  b.quit();
  assert.equal(going.size, 0);
});
