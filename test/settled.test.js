'use strict';
// What goes on by itself while nobody looks: pictures, research and tasks. It is
// waited for, paid for and stopped like everything else, and never speaks into a question.
const test = require('node:test');
const assert = require('node:assert/strict');
const fakeImages = require('./fake-images');
const { whole, sleep } = require('./whole');

const WORD = { id: 2, title: 'Letter - Word', exe: 'winword', front: true };
const every = (minutes) => ({ type: 'every', ms: minutes * 60e3, from: Date.now() });

async function until(fn, what, ms = 6000) {
  for (const end = Date.now() + ms; !fn(); await sleep(5)) assert.ok(Date.now() < end, `waited in vain for ${what}`);
}

/** Bob with a stand-in for OpenAI's picture maker, asleep. */
async function bob(t, { delay = 20, ...options } = {}) {
  const fake = await fakeImages.start({ delay });
  t.after(() => fake.close());
  process.env.BOB_API_BASE = fake.base;
  const b = await whole(t, options);
  b.input.windows = [WORD];
  Object.assign(b.runner, { ANNOUNCE_MS: 60, LOOK_MS: 10, LINGER_MS: 40 });
  const cost = async () => {
    await b.talk.submit('how much did that cost?');
    return b.captions.at(-1);
  };
  return { ...b, fake, cost };
}

const FOX = 'draw a picture of a fox in the snow at sunset';

test('a task that makes a picture waits for it, books it, and keeps to the day’s limit', async (t) => {
  const b = await bob(t, { delay: 90, budget: 0.03 });
  b.runner.presence = () => 'away';
  const task = b.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
  const run = async () => {
    b.runner.run(task.id);
    await until(() => !b.runner.current, 'the run');
    return b.list.get(task.id).last;
  };
  const first = await run();
  assert.equal(first.how, 'done');
  assert.ok(first.usd > 0.01, `$${first.usd}`);
  assert.equal(b.fake.dropped, 0, 'though it took longer than he stays up');
  assert.ok(b.board.current()?.title);
  assert.ok(Math.abs(b.list.spentToday() - first.usd) < 1e-9);
  // There is not enough left for a second one, and nobody there to be asked.
  Object.assign(b.runner, { ANSWER_MS: 60 });
  const second = await run();
  assert.equal(b.fake.asked.length, 1, 'no second picture');
  assert.ok(['unanswered', 'limit', 'stopped'].includes(second.how), second.how);
  assert.ok(b.list.spentToday() < 0.03);
});

test('a task that looks something up in the background is done when that is done', async (t) => {
  const b = await bob(t);
  b.runner.presence = () => 'away';
  b.chats.push('Electric bikes got cheaper.\n\nMore about it.');
  const task = b.list.add({ title: 'News', prompt: 'In the background, look up the latest news about electric bikes', when: every(30) });
  b.runner.run(task.id);
  await until(() => !b.runner.current, 'the run');
  const { how, text } = b.list.get(task.id).last;
  assert.deepEqual([how, text], ['done', 'Electric bikes got cheaper.']);
  await until(() => !b.talk.active, 'him to go back to sleep');
});

test('a picture that came to nothing is no success', async (t) => {
  for (const how of ['failed', 'stopped']) {
    const b = await bob(t, { delay: 60 });
    if (how === 'failed') b.fake.next.push({ status: 400, error: { code: 'moderation_blocked', message: 'safety system' } });
    const task = b.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
    b.runner.run(task.id, { asked: true });
    if (how === 'stopped') {
      await until(() => b.studio.job, 'the picture');
      b.talk.stopEverything();
    }
    await until(() => !b.runner.current, 'the run');
    assert.equal(b.list.get(task.id).last.how, how);
  }
});

test('what a picture cost is what he says it cost: afterwards, meanwhile, and as part of a job', async (t) => {
  const b = await bob(t, { delay: 60 });
  await b.talk.start();
  await b.talk.submit(FOX);
  assert.match(await b.cost(), /^I’m still at that, so I can’t say yet\./);
  await until(() => !b.studio.job, 'the picture');
  await sleep(20);
  assert.match(await b.cost(), /^That picture cost about \d+ cents?\./);
  assert.doesNotMatch(await b.cost(), /for free|Nothing/);
  // One that a job of the model's asks for is part of that job.
  b.script.push({ text: 'picture a logo for a bakery called Crumbs, warm colours, high quality\n' }, { text: 'done There is your logo.\n' });
  b.talk.submit('I need something nice for the front window of my bakery Crumbs, can you make that');
  await until(() => b.requests.length === 2 && !b.agent.running && !b.studio.job, 'the logo');
  await sleep(20);
  assert.match(await b.cost(), /^That took 2 steps and cost about [2-9] cents\./);
});

test('research is not free, not even while it is still going on', async (t) => {
  const b = await bob(t);
  await b.talk.start();
  const { create } = b.agent.socket;
  b.agent.socket.create = async (body, how) => {
    const r = await create(body, how);
    if (how.aside) await sleep(120);
    return how.aside ? { ...r, usage: { input_tokens: 4000, output_tokens: 400 }, output: [...r.output, { type: 'web_search_call' }] } : r;
  };
  b.chats.push('More people ride electric bikes.\n\nMore.');
  await b.talk.submit('in the background, research electric bikes');
  assert.match(await b.cost(), /^I’m still at that/);
  await until(() => b.captions.includes('More people ride electric bikes.'), 'the result');
  assert.match(await b.cost(), /^That answer cost about \d+ cents?, mostly for searching the web\./);
});

test('“stop” calls off what is only announced, also when he was asleep', async (t) => {
  for (const [name, stop] of [['the red button', (b) => b.talk.stopEverything()], ['Escape twice', (b) => b.input.emit('panic')]]) {
    const b = await bob(t);
    Object.assign(b.runner, { ANNOUNCE_MS: 400 });
    let watching = 0;
    Object.assign(b.input, { startWatching: () => watching++, stopWatching: () => watching-- });
    const task = b.list.add({ title: 'Open the weather', prompt: 'open bbc.com/weather', when: every(60) });
    b.runner.run(task.id);
    await until(() => b.runner.soon(), 'the countdown');
    assert.equal(b.last('state').state, 'soon', 'the bar has its red button');
    assert.equal(watching, 1, 'Escape is heard');
    stop(b);
    await until(() => !b.runner.current, 'the end of it');
    assert.equal(b.list.get(task.id).last.how, 'skipped', name);
    assert.deepEqual(b.log, []);
    assert.deepEqual([watching, b.last('state').state, b.talk.active], [0, 'ready', false]);
  }
});

test('the red button is there as long as a picture is being made, and ends it at once', async (t) => {
  const b = await bob(t, { delay: 150 });
  await b.talk.start();
  await b.talk.submit(FOX);
  assert.equal(b.talk.state, 'drawing');
  await until(() => b.fake.asked.length, 'the request');
  b.talk.stopEverything();
  assert.equal(b.talk.state, 'ready');
  await until(() => b.fake.dropped === 1, 'the line to be closed');
  assert.equal(b.board.current(), null);
  await b.talk.submit(FOX);
  await until(() => !b.studio.job, 'the picture');
  assert.equal(b.talk.state, 'ready');
});

test('a reminder never speaks into an open question, where an “okay” would be a yes', async (t) => {
  const b = await bob(t);
  await b.talk.start();
  b.script.push({ text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
  b.talk.submit('tidy up my drafts');
  await until(() => b.agent.approval, 'the question');
  const said = b.captions.length;
  b.runner.due(b.list.add({ title: 'Take the pizza out', when: { type: 'at', at: Date.now() } }), Date.now());
  const news = b.list.add({ title: 'News', prompt: 'open bbc.com', when: every(60) });
  b.runner.run(news.id);
  await sleep(80);
  assert.deepEqual(b.captions.slice(said), [], 'not a word while he waits for the answer');
  assert.ok(b.sent.some((s) => s.channel === 'tasks:chime'), 'but a sound');
  assert.deepEqual(b.runner.heard(), [], 'nobody has heard of it yet');
  // The card is there, though: an "okay" may be for that, so it takes a second one.
  await b.talk.submit('Okay.', { spoken: true, during: b.agent.approval });
  assert.ok(b.agent.approval, 'still open');
  assert.equal(b.captions.at(-1), 'Just to be sure: was that for my question?');
  await b.talk.submit('Yes.', { spoken: true, during: b.agent.approval });
  assert.equal(b.agent.approval, null);
  await until(() => b.captions.some((c) => /pizza/.test(c)), 'the reminder');
  assert.equal(b.runner.heard().length, 1, 'now an “okay” is for the pizza');
  b.talk.stopEverything();
});

test('a small wish is done while a question is open, and the question stays', async (t) => {
  const b = await bob(t);
  await b.talk.start();
  b.script.push({ text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
  b.talk.submit('tidy up my drafts');
  await until(() => b.agent.approval, 'the question');
  const open = b.agent.approval, asked = b.requests.length;
  for (const s of ['What time is it?', 'turn the volume down']) {
    await b.talk.submit(s, { spoken: true, during: open });
    assert.equal(b.agent.approval, open, `${s}: still open`);
    assert.equal(b.talk.state, 'asking', s);
  }
  assert.equal(b.requests.length, asked, 'none of it went to the model');
  assert.ok(b.captions.some((c) => /\d/.test(c)), 'the time was told');
  assert.ok(!b.log.includes('key f5'), 'and nothing was taken for a yes');
  // Something else was said in between, so a yes takes a second one.
  await b.talk.submit('Yes.', { spoken: true, during: open });
  assert.equal(b.agent.approval, open);
  assert.equal(b.captions.at(-1), 'Just to be sure: was that for my question?');
  await b.talk.submit('Yes.', { spoken: true, during: open });
  assert.equal(b.agent.approval, null);
  await until(() => b.log.includes('key f5'), 'what he had asked about');
  b.talk.stopEverything();

  const { beside } = require('../src/main/talk/beside');
  for (const s of ['Set a timer for 5 minutes.', 'Bob, what’s the date today?', 'mute', 'start a ten minute timer', 'set the volume to 30 percent', 'set a timer for an hour and a half please', 'set a timer for forty-five seconds', 'how long is left on the timer?']) assert.ok(beside(s, 'Send it to Ana?'), s);
  assert.ok(beside('Will it rain tomorrow?', 'Send it to Ana?', true));
  // What may be a correction, or an answer, is for the job.
  for (const [s, q, sky] of [['set a timer for 10 minutes', 'Set a timer for 5 minutes?'], ['turn the volume down', 'Play the video at full volume?'], ['what’s the weather in Rome', 'Send “The weather is nice”?', true], ['yes, and mute it', 'Send it?'], ['mute him', 'Send it?'], ['set a timer and send it', 'Send it?'], ['set a timer for 5 minutes and send it', 'Send it?'], ['set a timer for the meeting', 'Send it?'], ['set a timer for fine send it', 'Send it?'], ['what about tomorrow', 'Send it?', true], ['send it at 5', 'Send it?'], ['set a timer', 'Send it?'], ['okay', 'Send it?'], ['no, what time is it there', 'Send it?']]) assert.ok(!beside(s, q, sky), s);
});

test('after two new wallpapers, the user’s own comes back', async (t) => {
  const b = await bob(t);
  const { studio } = b;
  let now = 'C:\\beach.jpg', n = 0, kept = { before: '', mine: '' };
  const { settings } = b.agent, { get } = settings;
  Object.assign(settings, { get: (k) => (k === 'wallpaper' ? kept : get(k)), set: (v) => (kept = v.wallpaper) });
  studio.desktop = { get: () => now, set: (f) => (now = f) };
  studio.agent.vet = async () => {};
  studio.board = new Proxy(studio.board, { get: (o, k) => (k === 'save' ? async () => `C:\\Bob\\${++n}.png` : o[k]) });
  studio.now = { id: 'p1' };
  await studio.wallpaper(false);
  await studio.wallpaper(false);
  assert.deepEqual(kept, { before: 'C:\\beach.jpg', mine: 'C:\\Bob\\2.png' }, 'written down, for after a restart');
  assert.equal((await studio.wallpaper(true)).text, 'Your old wallpaper is back.');
  assert.equal(now, 'C:\\beach.jpg');
  assert.equal((await studio.wallpaper(true)).ok, false);
});

test('whatever yes comes right after a reminder, it is no yes to the question that came with it', async (t) => {
  for (const words of ['Thanks.', 'Okay Bob', 'Okay.', 'Okay, thanks.', 'Okay thank you', 'Yeah okay', 'OK, great', 'Sure', 'Yes']) {
    const b = await bob(t);
    await b.talk.start();
    b.runner.due(b.list.add({ title: 'Take the pizza out', when: { type: 'at', at: Date.now() } }), Date.now());
    b.script.push({ text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
    b.agent.send('tidy up my drafts');
    await until(() => b.agent.approval, 'the question');
    const say = (text) => b.talk.submit(text, { spoken: true, during: b.agent.approval });
    await say(words);
    assert.ok(b.agent.approval, `${words}: the question is still open`);
    assert.equal(b.runner.ringing().length, /^(?:sure|yes)/i.test(words) ? 1 : 0, `${words}: the reminder`);
    await say('Okay.');
    assert.equal(b.agent.approval, null, 'the second one is for the question');
    await until(() => !b.agent.running, 'the end of the job');
    assert.ok(b.log.some((l) => /f5/i.test(l)));
    b.talk.stopEverything();
  }
  // Without anything in between, one is enough, and so it is a while later.
  const b = await bob(t);
  await b.talk.start();
  b.script.push({ text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
  b.talk.up = Date.now() - 11000;
  b.agent.send('tidy up my drafts');
  await until(() => b.agent.approval, 'the question');
  await b.talk.submit('Okay.', { spoken: true, during: b.agent.approval });
  assert.equal(b.agent.approval, null);
});

test('what was missed is not taken for heard before it has been said', async (t) => {
  const b = await bob(t);
  await b.talk.start();
  b.script.push({ text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
  b.talk.submit('tidy up my drafts');
  await until(() => b.agent.approval, 'the question');
  const task = b.list.add({ title: 'Call mum', when: { type: 'at', at: Date.now() - 60e3 } });
  b.runner.missed([{ task, at: Date.now() - 60e3 }]);
  await sleep(40);
  assert.deepEqual(b.runner.heard(), []);
  assert.deepEqual(b.runner.ringing(), [task.id]);
  b.runner.dismiss(task.id); // by hand, on its card
  b.agent.answer(false);
  await sleep(150);
  assert.ok(!b.captions.some((c) => /call mum/i.test(c)), 'then there is nothing left to say about it');
});

test('a task waits for the picture that the user has asked for, instead of cutting it off', async (t) => {
  const b = await bob(t, { delay: 60 });
  await b.talk.start();
  await b.talk.submit('draw a picture of an owl at night');
  const task = b.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
  b.runner.run(task.id);
  await until(() => b.list.get(task.id).last, 'the run', 20000);
  assert.deepEqual([b.fake.asked.length, b.fake.dropped], [2, 0]);
  const { how, usd } = b.list.get(task.id).last;
  assert.equal(how, 'done');
  assert.ok(usd > 0.01 && usd < 0.02, `$${usd}: its own picture, not the owl`);
});

test('what the user asks for while a task runs is not part of it', async (t) => {
  // Their research fails, and costs something. The picture of the task is fine.
  const b = await bob(t, { delay: 90 });
  await b.talk.start();
  const task = b.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
  b.runner.run(task.id, { asked: true });
  await until(() => b.studio.job, 'the picture');
  b.chats.push('');
  await b.talk.submit('in the background, research electric bikes');
  await until(() => !b.runner.current, 'the run');
  const { how, usd, text } = b.list.get(task.id).last;
  assert.equal(how, 'done', text);
  assert.ok(usd > 0.01 && usd < 0.0165, `$${usd}`);
  // Their picture takes the place of the task's: that one was not made.
  const c = await bob(t, { delay: 90 });
  await c.talk.start();
  const other = c.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
  c.runner.run(other.id, { asked: true });
  await until(() => c.fake.asked.length, 'the request');
  await c.talk.submit('draw a picture of an owl at night');
  await until(() => !c.runner.current, 'the run');
  assert.equal(c.list.get(other.id).last.how, 'stopped');
  await until(() => !c.studio.job, 'the owl');
  assert.equal(c.fake.dropped, 1);
});

test('an unrelated question cannot turn a failed scheduled picture into a success or trigger a second attempt', async (t) => {
  const b = await bob(t, { delay: 70 });
  await b.talk.start();
  b.fake.next.push({ error: { code: 'moderation_blocked', message: 'The picture was declined.' } });
  const task = b.list.add({ title: 'Sky picture', prompt: FOX, when: every(30) });
  b.runner.run(task.id, { asked: true });
  await until(() => b.fake.asked.length, 'the picture request');
  await b.talk.submit('what time is it?');
  await until(() => !b.runner.current, 'the result');
  const { how, text } = b.list.get(task.id).last;
  assert.equal(how, 'failed');
  assert.doesNotMatch(text, /This request was interrupted/);
  assert.equal(b.fake.asked.length, 1);
  assert.equal(b.requests.length, 0);
});

test('a task never waits for research that there is no money for', async (t) => {
  const b = await bob(t, { budget: 0.02 });
  b.runner.presence = () => 'away';
  const { get } = b.agent.settings;
  b.agent.settings.get = (k) => (k === 'lanes' ? 2 : get(k));
  const { create } = b.agent.socket;
  b.agent.socket.create = async (body, how) => {
    const r = await create(body, how);
    if (how.aside) await sleep(60);
    return how.aside ? { ...r, usage: { input_tokens: 4000, output_tokens: 400 }, output: [...r.output, { type: 'web_search_call' }, { type: 'web_search_call' }] } : r;
  };
  b.chats.push('One.', 'Two.', 'Three.');
  b.script.push({ text: 'aside Trains: Look up the trains\naside Hotels: Look up the hotels\naside Shops: Look up the shops\ndone I have looked it all up.\n' });
  const task = b.list.add({ title: 'Trip', prompt: 'sort out my trip to Porto with everything that belongs to it', when: every(30) });
  b.runner.run(task.id);
  await until(() => !b.runner.current, 'the run');
  const { how, text } = b.list.get(task.id).last;
  assert.deepEqual([how, text], ['failed', 'There was not enough left of the limit for “Shops”.']);
  assert.deepEqual(b.talk.jobs.asides, []);
});

test('nor is an okay to an answer that came in while the question was open', async (t) => {
  for (const [ask, answer] of [['why do cats purr?', 'To calm themselves.'], ['in the background, research electric bikes', 'More people ride them.']]) {
    const b = await bob(t);
    await b.talk.start();
    const { chat } = b.talk, { create } = b.agent.socket;
    chat.ask = async () => (await sleep(120), { outcome: 'answered', text: answer });
    b.agent.socket.create = async (body, how) => (how.aside && (await sleep(120)), create(body, how));
    b.chats.push(answer);
    b.script.push({ text: 'key f4\n', ms: 80 }, { text: 'confirm Delete the old drafts folder?\nkey f5\n' }, { text: 'done Deleted.\n' });
    b.agent.send('tidy up my drafts');
    await sleep(20);
    await b.talk.submit(ask);
    await until(() => b.agent.approval, 'the question');
    if (/cats/.test(ask)) await until(() => b.captions.includes(answer), 'the answer');
    else {
      await sleep(250);
      assert.ok(!b.captions.includes(answer), 'research waits until the question is settled');
      b.agent.answer(true);
      continue;
    }
    const say = (text) => b.talk.submit(text, { spoken: true, during: b.agent.approval });
    await say('Okay, thanks.');
    assert.ok(b.agent.approval, 'the question is still open');
    await say('Yes.');
    assert.equal(b.agent.approval, null);
    b.talk.stopEverything();
  }
});

test('what Bob says to get a second yes does not drown out that yes', async (t) => {
  const b = await bob(t);
  for (const up of [true, false]) {
    b.talk.up = Date.now();
    b.talk.doubted = 0;
    b.agent.approval = { at: Date.now(), question: 'Delete it?' };
    b.talk.meant = () => up;
    assert.ok(b.talk.doubt('okay'));
    assert.doesNotMatch(b.captions.at(-1), /\b(?:yes|no|ok|okay|sure\.)\b/i);
    assert.ok(!b.talk.doubt('okay'), 'once is enough');
  }
  b.agent.approval = null;
});

test('neither questions in between, nor listening, nor a button that the user presses is on the task’s bill', async (t) => {
  const b = await bob(t, { delay: 90 });
  await b.talk.start();
  await b.talk.submit('draw a picture of an owl at night');
  await until(() => !b.studio.job, 'the owl');
  const task = b.list.add({ title: 'Sky picture', prompt: 'open the weather page and tell me how it will be', when: every(30) });
  b.talk.chat.ask = async (_, { onCost }) => (onCost(0.022), { outcome: 'answered', text: 'It scatters the light.' });
  b.script.push({ text: 'wait 0.3\n' }, { text: 'done It will be sunny.\n' });
  b.runner.run(task.id, { asked: true });
  await until(() => b.agent.running, 'the job');
  await b.talk.submit('why is the sky blue?');
  b.talk.stt.emit('seconds', 60);
  const pressed = b.studio.press('another one');
  await until(() => !b.runner.current, 'the run');
  const { how, text, usd } = b.list.get(task.id).last;
  assert.deepEqual([how, text], ['done', 'It will be sunny.']);
  assert.ok(usd < 0.001, `$${usd}`);
  assert.equal(b.talk.by, null);
  await pressed;
  await until(() => !b.studio.job, 'the picture');
});

test('waiting for research ends when there is no money for the rest of it', async (t) => {
  const b = await bob(t, { budget: 0.02 });
  b.runner.presence = () => 'away';
  Object.assign(b.runner, { ANSWER_MS: 60 });
  const { create } = b.agent.socket;
  b.agent.socket.create = async (body, how) => {
    const r = await create(body, how);
    return how.aside ? { ...r, usage: { input_tokens: 4000, output_tokens: 400 }, output: [...r.output, { type: 'web_search_call' }, { type: 'web_search_call' }] } : r;
  };
  b.chats.push('One.', 'Two.', 'Three.');
  b.script.push({ text: 'aside Trains: Look up the trains\naside Hotels: Look up the hotels\naside Shops: Look up the shops\ngather\n' }, { text: 'done I have looked it all up.\n' });
  const task = b.list.add({ title: 'Trip', prompt: 'sort out my trip to Porto with everything that belongs to it', when: every(30) });
  b.runner.run(task.id);
  await until(() => !b.runner.current, 'the run');
  assert.notEqual(b.list.get(task.id).last.how, 'done');
  assert.deepEqual(b.talk.jobs.asides, []);
});

test('a task that fails has failed, whatever else the user asked for meanwhile', async (t) => {
  for (const ask of ['', 'how much is 12 times 7?']) {
    const b = await bob(t);
    await b.talk.start();
    const task = b.list.add({ title: 'Mail', prompt: 'open the mail page and tell me what is new there', when: every(30) });
    b.script.push({ text: 'wait 0.3\n' });
    b.runner.run(task.id, { asked: true });
    await until(() => b.agent.running, 'the job');
    const { create } = b.agent.socket;
    b.agent.socket.create = async (body, how) => {
      if (how?.aside) return create(body, how);
      throw Object.assign(new Error('The OpenAI account has run out of credit.'), { code: 'quota', spoken: true });
    };
    if (ask) await b.talk.submit(ask);
    await until(() => !b.runner.current, 'the run');
    const { how, text } = b.list.get(task.id).last;
    assert.deepEqual([how, text], ['failed', 'The OpenAI account has run out of credit.'], ask);
  }
});

test('nor does an okay count that is for something shown while a question is open, whoever shows it', async (t) => {
  const b = await bob(t);
  await b.talk.start();
  Object.assign(b.studio, { now: {}, told: async () => ({ answer: 'Changing it…' }) });
  for (const show of [() => b.studio.press('another one'), () => b.talk.say('capital of Peru', { answer: 'Lima.' }), () => b.agent.emit('caption', { kind: 'done', text: 'Changing it…' })]) {
    b.agent.approval = { at: Date.now(), question: 'Press “Send”?' };
    await sleep(5);
    assert.ok(!b.talk.doubt('okay'), 'nothing has come up yet');
    await sleep(5);
    await show();
    assert.ok(b.talk.doubt('okay'));
    assert.ok(!b.talk.doubt('yes'), 'the second one is for the question');
    b.agent.approval = null;
    await sleep(5);
  }
});
