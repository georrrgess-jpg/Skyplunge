'use strict';
// They go on talking while he works: questions are answered beside the job, wishes go into it, and all of it is done in the end.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { bench, QUIET } = require('./during-bench');
const { Goal } = require('../src/main/goal');
const { amid } = require('../src/main/talk/amid');

const until = async (is, what = 'it should have come to this') => {
  for (let i = 0; i < 600 && !is(); i++) await sleep(5);
  assert.ok(is(), what);
};
const words = (body) => JSON.stringify(body.input.filter((i) => i.role !== 'developer'));

/**
 * A model that works through its steps and only knows what it is told: it goes by what has been clicked, takes up what
 * is said about `more`, and, as the real one did, ends with an answer when a question is all that it hears.
 */
function worker(r, count, { more = {}, ms = 30 } = {}) {
  const todo = Array.from({ length: count }, (_, i) => i + 1);
  r.script.shift = () => {
    const said = words(r.requests.at(-1)), did = new Set(r.log.filter((l) => l.startsWith('click ')).map((l) => +l.slice(6)));
    for (const [word, step] of Object.entries(more)) if (said.includes(word) && !todo.includes(step)) todo.push(step);
    const left = todo.filter((n) => !did.has(n));
    const plan = r.requests.length === 1 ? 'plan First half | Second half\n' : '';
    return left.length ? { text: `${plan}${left.slice(0, 2).map((n) => `click ${n} ${n} s${n}`).join('\n')}\n`, ms }   : { text: 'step 2\ndone All of it is ready.\n', ms };
  };
  return { clicks: () => r.log.filter((l) => l.startsWith('click ')).map((l) => +l.slice(6)) };
}
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('a hundred things that are said during a job end up where they belong', { timeout: 60000 }, async () => {
  const all = await bench();
  assert.ok(all.length >= 80);
  assert.deepEqual(all.filter((d) => d.got !== d.want).map((d) => `“${d.text}” ${d.got}, not ${d.want}`), []);
  assert.deepEqual(all.filter((d) => QUIET.has(d.want) && !d.whole).map((d) => d.text), [], 'none of these cuts the step off');
  assert.deepEqual(all.filter((d) => !['new', 'stop'].includes(d.want) && !d.kept).map((d) => d.text), [], 'and he still knows what he was asked for');
  assert.ok(all.filter((d) => !d.asked).length >= 65, 'most of them cost nothing');
});

test('a job of twelve steps, interrupted six times: all done, nothing twice, every question answered', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const job = worker(r, 12, { more: { hotel: 50 } });
  r.talk.submit('fill in the twelve boxes of this form');
  const at = (n) => until(() => job.clicks().length >= n, `step ${n}`);
  await at(1);
  r.chats.push('Lisbon.');
  r.say('What is the capital of Portugal?');
  await until(() => r.captions.includes('Lisbon.'));
  await at(3);
  r.say('How far are you?');
  await until(() => r.captions.some((c) => /still on/.test(c)));
  await at(4);
  r.chats.push('ANSWER That is the date field.');
  r.say('Wait, what’s that?');
  await until(() => r.captions.includes('That is the date field.'));
  await at(6);
  r.say('And also tick the hotel box.');
  await at(7);
  r.say('Looks good.');
  r.chats.push('ANSWER The first one, as it was the only free one.');
  r.say('Which one did you pick and why?');
  await until(() => r.captions.includes('The first one, as it was the only free one.'));
  await r.idle();
  assert.deepEqual([...job.clicks()].sort((a, b) => a - b), [...range(12), 50]);
  assert.equal(r.captions.filter((c) => c === 'All of it is ready.').length, 1); // before the last answer or after it: the end waits for no question
  assert.ok(r.requests.length <= 9, `${r.requests.length} requests`); // six pairs, the box, the end
  assert.ok(!r.requests.some((q) => /Portugal|Lisbon|date field|only free one/.test(words(q))), 'the job never hears of a question, which would cost it words in every step after');
  assert.ok(r.requests.some((q) => /They add this to the job while you work/.test(words(q))));
});

test('three questions in a row, typed as well as spoken, are each answered', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const job = worker(r, 10);
  r.talk.submit('fill in the ten boxes of this form');
  await until(() => job.clicks().length >= 2);
  r.chats.push('Lisbon.', 'In 1989.', 'ANSWER Yes, that one is free.');
  r.say('What is the capital of Portugal?');
  await until(() => r.captions.includes('Lisbon.'));
  await r.talk.submit('when did the Berlin Wall fall?');
  await until(() => r.captions.includes('In 1989.'));
  r.say('Is that one free?');
  await until(() => r.captions.includes('Yes, that one is free.'));
  await r.idle();
  assert.deepEqual(job.clicks(), range(10));
});

test('what is added in the last second is still done', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'done The letter is ready.\n', ms: 40 }, { text: 'click 2 2 b\ndone With the hotel too.\n' });
  // It falls into the time in which `done` is being checked.
  const { open } = r.agent.goal, { Goal: G } = require('../src/main/goal');
  assert.equal(typeof open, 'function');
  let once = true;
  t.mock.method(G.prototype, 'open', () => {
    if (once) (once = false), r.agent.send('and mention the hotel', { how: 'add' });
    return { parts: [], values: [] };
  });
  r.talk.submit('write the letter');
  await r.idle();
  assert.ok(!once);
  assert.ok(r.log.includes('click 2'));
  assert.ok(!r.captions.includes('The letter is ready.'));
});

test('while it is being found out what they said, nothing is called done', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'done The letter is ready.\n', ms: 60 }, { text: 'click 2 2 b\ndone With the March dates.\n' });
  r.talk.submit('write the letter');
  await until(() => r.log.includes('click 1'));
  let tell;
  const { request } = r.talk.during;
  r.talk.during.request = () => new Promise((f) => (tell = f));
  r.say('What about the March dates?');
  await sleep(200);
  assert.ok(!r.captions.includes('The letter is ready.'), 'he waits to hear what it was');
  tell({ word: 'CHANGE', rest: '' });
  r.talk.during.request = request;
  await r.idle();
  assert.ok(r.log.includes('click 2'));
  assert.equal(r.captions.at(-1), 'With the March dates.');
});

test('an answer that comes too late holds nothing up for long', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.agent.heedMs = 80;
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'done The letter is ready.\n', ms: 40 });
  r.talk.submit('write the letter');
  await until(() => r.log.includes('click 1'));
  r.talk.during.request = () => new Promise(() => {});
  r.say('What about the March dates?');
  await r.idle();
  assert.equal(r.captions.at(-1), 'The letter is ready.');
});

test('a question while he waits for their yes: answered, and the question stays open', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.talk.during.times.once = 10;
  r.script.push({ text: 'confirm Send it to Ana?\nclick 5 5 Send\ndone Sent.\n' });
  r.talk.submit('send the letter to Ana');
  await until(() => r.agent.approval);
  r.chats.push('ANSWER It has two paragraphs.');
  r.say('How long is it, the letter?');
  await until(() => r.captions.includes('It has two paragraphs.'));
  assert.ok(r.agent.approval, 'still open');
  assert.ok(!r.log.includes('click 5'));
  await until(() => r.captions.some((c) => /^And my question: Send it to Ana\?/.test(c)));
  await sleep(300);
  assert.equal(r.captions.filter((c) => /^And my question/.test(c)).length, 1, 'once');
  r.agent.answer(true);
  await r.idle();
  assert.ok(r.log.includes('click 5'));
});

test('“tell me when it’s done”, said to his question, costs nothing, and the question stays open', async (t) => {
  for (const said of ['Tell me when it’s done.', 'let me know when you’re finished']) {
    const r = rig(t);
    await r.talk.start();
    r.talk.during.times.once = 10;
    r.script.push({ text: 'confirm Send it to Ana?\nclick 5 5 Send\ndone Sent.\n' });
    r.talk.submit('send the letter to Ana');
    await until(() => r.agent.approval);
    const asked = r.asides.length;
    r.say(said);
    await until(() => r.captions.some((c) => /^I will\./.test(c)), `${said}: ${r.captions.join(' / ')}`);
    assert.equal(r.asides.length, asked, 'nothing was asked of the model');
    assert.ok(r.agent.approval, 'that was no yes');
    assert.ok(!r.log.includes('click 5'));
    await until(() => r.captions.some((c) => /^And my question: Send it to Ana\?/.test(c)));
    r.agent.answer(true);
    await r.idle();
    assert.ok(r.log.includes('click 5'));
  }
});

test('“no, to Anna” is a no, and says what to do instead', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it to Ana?\nclick 5 5 Send\ndone Sent.\n' }, { text: 'click 6 6 Anna\nclick 5 5 Send\ndone It is addressed to Anna now.\n' });
  r.talk.submit('send the letter to Ana');
  await until(() => r.agent.approval);
  r.say('No, to Anna.');
  await until(() => r.log.includes('click 6') && r.agent.approval, 'sending it is asked about again');
  r.agent.answer(true);
  await r.idle();
  assert.ok(r.log.indexOf('click 6') < r.log.indexOf('click 5'), 'nothing was sent to Ana');
  assert.match(words(r.requests[1]), /No, to Anna/);
  assert.match(words(r.requests[1]), /They correct this job/);
  assert.ok(r.log.includes('click 6'));
});

test('a break: the next step waits for “go on”, and is looked at afresh', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const job = worker(r, 8, { ms: 60 });
  r.talk.submit('fill in the eight boxes of this form');
  await until(() => job.clicks().length >= 2);
  r.say('Wait a second.');
  await until(() => r.agent.resting);
  await sleep(150);
  const { length } = job.clicks();
  await sleep(200);
  assert.equal(job.clicks().length, length, 'nothing moves');
  assert.ok(r.agent.running);
  r.say('Okay, go on.');
  await r.idle();
  assert.deepEqual(job.clicks(), range(8));
});

test('“stop” ends a job that is having a break', async (t) => {
  const r = rig(t);
  await r.talk.start();
  worker(r, 8);
  r.talk.submit('fill in the eight boxes of this form');
  await until(() => r.log.includes('click 1'));
  r.say('Pause.');
  await until(() => r.agent.resting);
  r.say('Stop.');
  await r.idle();
  assert.equal(r.agent.resting, null);
});

test('when nobody can tell what it was, the job hears it; an answer from there does not end the job', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.chats.push(new Error('no network'));
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'click 2 2 b\n', ms: 80 }, { text: 'done It’s the blue one.\n' }, { text: 'click 3 3 c\ndone All three are filled in.\n' });
  r.talk.submit('fill in the three boxes');
  await until(() => r.log.includes('click 2'));
  r.say('We talked about the blue one.');
  await r.idle();
  assert.ok(r.captions.includes('It’s the blue one.'));
  assert.ok(r.log.includes('click 3'));
  assert.equal(r.captions.at(-1), 'All three are filled in.');
  assert.match(r.lastText(), /Your job, in their words: “fill in the three boxes”/);
});

test('what sounded like a question does not go into the job when nobody can tell: he asks, and a yes brings it there', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const job = worker(r, 8, { more: { blue: 50 } });
  r.talk.submit('fill in the eight boxes of this form');
  await until(() => job.clicks().length >= 1);
  r.chats.push(new Error('no network'));
  r.say('What about the blue one?');
  await until(() => r.captions.includes('I couldn’t tell: is that something to change in the job?'));
  assert.ok(!r.requests.some((q) => /blue one/.test(words(q))));
  r.say('Yes.');
  await r.idle();
  assert.deepEqual([...job.clicks()].sort((a, b) => a - b), [...range(8), 50]);
});

test('“forget that and …” is another job, and the old one is not finished on the side', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'click 2 2 b\n', ms: 5000 }, { text: 'click 7 7 d\ndone Written to Sam.\n' });
  r.talk.submit('fill in the boxes');
  await until(() => r.log.includes('click 2'));
  r.say('Forget that and write to Sam.');
  await r.idle();
  assert.equal(r.agent.goal.text, 'Write to Sam');
  assert.equal(r.captions.at(-1), 'Written to Sam.');
  assert.doesNotMatch(r.agent.wish, /boxes/);
});

test('half a sentence during a job is asked about, not acted on', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const job = worker(r, 6);
  r.talk.submit('fill in the six boxes of this form');
  await until(() => job.clicks().length >= 1);
  assert.equal(amid('Can you also').kind, 'half');
  r.talk.during.half('Can you also');
  assert.match(r.captions.at(-1), /I only caught “Can you also”/);
  await r.idle();
  assert.deepEqual(job.clicks(), range(6));
});

test('the goal: what was added is held against “done”, once', () => {
  const g = new Goal('write a letter to Ana');
  g.hear('and mention the hotel', 'add', 4);
  assert.match(g.line({ left: ['Save it'] }), /“write a letter to Ana”.* They added: “and mention the hotel”\. Still to come: Save it\./);
  const trail = { short: () => '', text: () => 'type Dear Ana', entries: [{ op: 'type', line: 'type Dear Ana' }], acts: 1 };
  assert.deepEqual(g.open(trail, 'The letter is written.', 4).parts, ['and mention the hotel']);
  assert.deepEqual(g.open(trail, 'The letter is written.', 4).parts, [], 'he has been told');
  const h = new Goal('write a letter to Ana');
  h.hear('and mention the hotel', 'add', 4);
  assert.deepEqual(h.open(trail, 'The letter is written and has the hotel in it.', 4).parts, []);
});

test('the goal comes back now and then on a long stretch, and at once on a fresh page', () => {
  const g = new Goal('sort the photos');
  assert.ok(!g.wanted({ turn: 0, fresh: true }), 'the request itself is there');
  assert.ok(!g.wanted({ turn: 3, fresh: false }));
  assert.ok(g.wanted({ turn: 3, fresh: true }));
  assert.ok(g.wanted({ turn: 10, fresh: false }));
  g.told(10);
  assert.ok(!g.wanted({ turn: 12, fresh: false }));
  assert.ok(g.line().length < 200);
});

test('an addition while he types does not cut the typing off; a “no” does', async (t) => {
  for (const [said, whole] of [['And also mention the hotel.', true], ['No, in French.', false]]) {
    const r = rig(t);
    await r.talk.start();
    let cut = false, begun = false;
    r.input.type = async (s) => {
      begun = true;
      const { signal } = r.agent.ctl;
      await sleep(120);
      cut ||= signal.aborted;
      r.log.push(`type ${s}`);
    };
    r.script.push({ text: 'click 1 1 a\n' }, { text: 'type Dear Ana, we leave in March.\n' }, { text: 'click 3 3 c\ndone It has the hotel, and is in French.\n' });
    r.talk.submit('write the letter');
    await until(() => begun);
    assert.equal(r.agent.busyWith(), 'type');
    r.say(said);
    await r.idle();
    await sleep(130);
    assert.equal(!cut, whole, said);
    assert.ok(r.log.includes('click 3'));
  }
});

test('another job waits its turn, and is done after this one', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'click 2 2 b\n', ms: 120 }, { text: 'done The form is filled in.\n' });
  r.talk.submit('fill in the boxes');
  await until(() => r.log.includes('click 1'));
  r.say('After that, open Spotify.');
  await until(() => r.log.includes('launch spotify') || r.log.includes('launch Spotify'));
  assert.ok(r.captions.includes('The form is filled in.'));
  assert.ok(r.log.indexOf('click 2') < r.log.findIndex((l) => /^launch/.test(l)));
});

test('a program is opened at once, between two steps, and nothing of the job goes into its window', async (t) => {
  const r = rig(t), { input } = r, gets = [];
  let front = 7;
  input.foreground = () => front;
  input.focusWindow = (id) => ((front = Number(id)), true);
  const { click } = input, { launch } = r.agent.apps;
  input.click = (...a) => (gets.push(front), click.apply(input, a));
  r.agent.apps.launch = async (a) => (await launch(a), setTimeout(() => (front = 9), 40));
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'click 2 2 b\nclick 3 3 c\nclick 4 4 d\n', ms: 60 }, { text: 'done The form is filled in.\n' });
  r.talk.submit('fill in the boxes');
  await until(() => r.log.includes('click 1'));
  r.say('Can you also open Spotify?');
  await r.idle();
  await until(() => r.captions.some((c) => /^spotify is open/i.test(c)));
  assert.equal(r.log.filter((l) => /^launch/.test(l)).length, 1);
  assert.deepEqual(gets, [7, 7, 7, 7], 'the form was in front for each click');
  assert.ok(r.log.findIndex((l) => /^launch/.test(l)) < r.log.indexOf('click 4'), 'it did not wait for the end');
  assert.equal(r.requests.length, 3, 'and the job was not asked again for it');
  assert.ok(!r.requests.some((q) => /Spotify/i.test(words(q))));
});

test('in a live conversation the voice leaves alone what is about the job, and keeps the rest', async (t) => {
  const r = rig(t);
  await r.talk.start();
  const { during } = r.talk;
  assert.ok(!during.minds('What are you doing?'), 'without a job there is nothing to know');
  r.script.push({ text: 'click 1 1 a\n', ms: 3000 });
  r.talk.submit('fill in the boxes');
  await until(() => r.agent.running);
  for (const text of ['How far are you?', 'Did you save it?', 'What does this error mean?', 'Make it shorter.', 'Pause.']) assert.ok(during.minds(text), text);
  for (const text of ['Who wrote Hamlet?', 'Mm-hm.']) assert.ok(!during.minds(text), text);
});

test('what he says about how far he is, is so', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'plan Find the file | Fix the dates | Save it\nclick 1 1 a\n' }, { text: 'step 2\nclick 2 2 b\n', ms: 3000 });
  r.talk.submit('fix the dates in the plan and save it');
  await until(() => r.log.includes('click 2'));
  const { during } = r.talk;
  assert.match(during.standing('left'), /^I’m on “Fix the dates”\. After that: save it\.$/);
  assert.match(during.standing('sofar'), /^Done so far: find the file\. Now I’m on “Fix the dates”\.$/);
  assert.match(during.standing('ended'), /^Not yet\. .*one step left\.$/);
  assert.match(during.standing('aim'), /“fix the dates in the plan and save it”.*step 2 of 3/);
  assert.match(during.standing('long'), /^I can’t say yet\. I’m 5 seconds in, at step 2 of 3\.$/);
});

test('what is wrapped around it does not hide what it is', () => {
  const { amid } = require('../src/main/talk/amid'), job = 'Find three laptops under 800 dollars and put them in a Word document';
  const kind = (s) => amid(s, { job, spoken: true })?.kind || null;
  for (const s of ['oh yeah and add a little table at the end', 'one more thing, I want at least 16 gigs of ram', 'when you’re done save it to my desktop', 'last thing, make sure they are in stock']) assert.equal(kind(s), 'add', s);
  assert.equal(kind('are you still working on that laptop thing'), 'status');
  for (const s of ['thanks buddy you’re doing great', 'yeah', 'nice, you’re the best', 'no worries take your time', 'sweet']) assert.equal(kind(s), 'nothing', s);
  assert.notEqual(kind('when you’re done email Sam the summary'), 'add');
});

/** The first job is over while it is still being found out what they said to it. @returns the bench, and `tell` for the late reply */
async function lateWord(t, { then = async () => {}, said = 'What about the March dates?' } = {}) {
  const r = rig(t);
  await r.talk.start();
  r.agent.heedMs = 40;
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'done The letter is ready.\n', ms: 60 });
  r.talk.submit('write the letter');
  await until(() => r.log.includes('click 1'));
  let tell;
  r.talk.during.request = () => new Promise((f) => (tell = f));
  r.say(said);
  await until(() => tell, 'it is asked about');
  await then(r);
  return { ...r, tell: async (word) => { tell({ word, rest: '' }); await sleep(120); } };
}
const second = async (r) => {
  await r.idle();
  r.script.push({ text: 'click 5 5 e\n' }, { text: 'click 6 6 f\n', ms: 400 }, { text: 'done The form is filled in.\n' });
  r.talk.submit('fill in the form');
  await until(() => r.log.includes('click 5'));
};

for (const word of ['CHANGE', 'ADD', '']) {
  test(`what was said to the last job never gets into the next one, ${word || 'also when nobody can tell what it was'}`, async (t) => {
    const r = await lateWord(t, { then: second }), from = r.requests.length;
    await r.tell(word);
    await r.idle();
    assert.ok(!r.requests.slice(from - 1).some((b) => /March/.test(words(b))), 'the second job hears nothing of it');
    assert.ok(r.captions.some((c) => /March.*job before.*left it out/.test(c)), 'and they know that it was not done');
    assert.equal(r.captions.at(-1), 'The form is filled in.');
  });
}

test('a wish that is understood after the job is done is still done', async (t) => {
  const r = await lateWord(t, { then: (x) => x.idle() });
  r.script.push({ text: 'click 2 2 b\ndone With the March dates.\n' });
  await r.tell('CHANGE');
  await r.idle();
  assert.equal(r.captions.at(-1), 'With the March dates.');
});

test('a job that they have called off is not begun again by what they said to it before', async (t) => {
  const r = await lateWord(t, { then: async (x) => { x.agent.halt(); await until(() => !x.agent.running); } }), from = r.requests.length;
  await r.tell('CHANGE');
  assert.equal(r.requests.length, from);
  assert.ok(!r.agent.running);
});

test('“forget that and …”: what they said to the old job stays with it', async (t) => {
  const r = await lateWord(t, { then: async (x) => {
    x.script.length = 0;
    x.script.push({ text: 'click 5 5 e\n' }, { text: 'click 6 6 f\n', ms: 300 }, { text: 'done The form is filled in.\n' });
    x.agent.send('fill in the form', { how: 'swap' });
    await until(() => x.log.includes('click 5'));
  } }), from = r.requests.length;
  await r.tell('CHANGE');
  await r.idle();
  assert.ok(!r.requests.slice(from).some((b) => /March/.test(words(b))));
});

test('what they ask for right after a stop is done, also while the stopped job is still ending', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'click 1 1 a\n' }, { text: 'done The letter is ready.\n', ms: 60 });
  // Windows does not come back for longer than he waits for it, see LET_GO_MS. When it does in time, nothing is asked: day-as-before.test.js
  const back = Promise.withResolvers(), { click } = r.input;
  r.input.click = async (...a) => { await click(...a); await back.promise; };
  r.talk.submit('write the letter');
  await until(() => r.log.includes('click 1'));
  let tell;
  r.talk.during.request = () => new Promise((f) => (tell = f));
  r.agent.halted = true; // as halt() leaves it while a call to Windows has yet to come back
  r.say('Play my gym playlist');
  await until(() => tell, 'it is asked about');
  back.resolve();
  r.agent.halt();
  await until(() => !r.agent.running);
  r.agent.halted = true;
  const from = r.requests.length;
  r.script.length = 0;
  r.script.push({ text: 'done It plays.\n' });
  tell({ word: '', rest: '' });
  await until(() => r.requests.length > from, 'he begins with it');
  assert.match(words(r.requests.at(-1)), /gym playlist/);
  assert.ok(!r.captions.some((c) => /job before/.test(c)), r.captions.join(' | '));
});
