'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bench, sleep } = require('./call-rig');
const { utter } = require('./speech');
const { listens, ordering } = require('../src/main/talk/call');
const { fitting, PER_MINUTE } = require('../src/main/talk/line');

test('a word of listening is told from a word to him', () => {
  for (const t of ['Uh-huh.', 'uh huh', 'Mm-hmm', 'mhm', 'Yeah.', 'yeah, yeah', 'Okay.', 'Right.', 'I see.', 'Hm', 'Oh wow', 'haha', 'Got it.']) assert.ok(listens(t), t);
  for (const t of ['No', 'Stop', 'Wait', 'yeah but', 'what', 'okay open Word', 'right click it', 'who', 'make it Tuesday']) assert.ok(!listens(t), t);
});

test('an order is told from talk', () => {
  for (const t of ['Write a letter to my landlord', 'Can you book a table for two', 'please fix the title', 'Tell Anna that I’ll be late', 'give the picture a frame']) assert.ok(ordering(t), t);
  for (const t of ['Tell me a joke', 'I was thinking about the weekend', 'What do you think of that', 'give me a fun fact', 'let me think']) assert.ok(!ordering(t), t);
});

test('context is cut to what fits, letters outside English counting for more', () => {
  assert.equal(fitting('short'), 'short');
  assert.ok(fitting('a'.repeat(5000)).length <= 1502);
  assert.ok(fitting('漢'.repeat(5000)).length <= 452);
});

/** Something to talk about, so that the line is open. */
async function chat(r) {
  r.line.replies.unshift('It sure is.');
  await r.speak('What a lovely day it is today');
  await r.until(() => r.seen.some((c) => c.kind === 'done' && /sure is/.test(c.text)), 'a word about the day');
}

test('the quick way opens no line at all', async (t) => {
  const r = await bench(t, { set: { conversation: 'quick' } });
  await r.speak('Open Chrome.');
  await r.until(() => r.launched().length === 1);
  assert.equal(r.line.calls.length, 0);
});

test('an order opens no line: it is done, and told in the usual voice', async (t) => {
  const r = await bench(t);
  r.script.push({ text: 'done The letter is on your screen.\n' });
  await r.speak('Open Chrome.');
  await r.until(() => r.fake.said.some((s) => /Opening Chrome/i.test(s)));
  await r.speak('Write a letter to Tom', 450, 'no wait to Anna about the heating');
  await r.until(() => r.fake.said.includes('The letter is on your screen.'));
  assert.equal(r.requests.length, 1);
  assert.match(r.lastText(), /Write a letter to Tom, no wait to Anna about the heating/);
  assert.equal(r.line.calls.length, 0);
  assert.equal(r.allowance.day().usd, 0);
});

test('while he works and nobody speaks the line is closed soon', async (t) => {
  const r = await bench(t);
  await chat(r);
  r.script.push({ text: 'say Booking them now.\n', ms: 9000 }, { text: 'done It is all set.\n' });
  await r.speak('Write to the theatre and book the three seats');
  await r.until(() => r.now().closed === 'close_requested', 'goodbye', 8000);
  assert.ok(r.agent.running);
  await r.until(() => r.fake.said.includes('It is all set.'), 'what came of it', 5000);
  assert.equal(r.line.calls.length, 1);
});

test('an instant command is done here, once, and the voice only tells of it', async (t) => {
  const r = await bench(t);
  await chat(r);
  r.line.replies.push({ delegate: true });
  await r.speak('Open Chrome.');
  await r.until(() => r.phoneSaid().some((s) => /Opening Chrome/i.test(s)));
  await sleep(1500);
  assert.equal(r.launched().length, 1);
  assert.equal(r.requests.length, 0, `no model was asked to act: ${r.requests.length && r.lastText().slice(-300)}`);
  assert.deepEqual(r.fake.said, [], 'the other voice says nothing');
  assert.ok(r.now().heardMs > 1500, 'it gets silence between the sentences');
  assert.ok(!r.now().events.includes('error'));
});

test('their first words are kept until the line is open', async (t) => {
  const r = await bench(t, { phone: { slow: 700, replies: ['Lisbon is lovely in May.'] } });
  await r.speak('What would you say about Lisbon in spring');
  await r.until(() => r.phoneSaid().length === 1);
  assert.ok(r.now().loudMs > 1400, `heard ${r.now().loudMs} ms of it`);
});

test('talk is answered by the voice alone, and the brain knows of it', async (t) => {
  const r = await bench(t);
  r.line.replies.push('I would go for the green one, it is warmer.');
  await r.speak('I can’t decide between the green and the blue sofa');
  await r.until(() => r.seen.some((c) => c.kind === 'done'));
  assert.equal(r.requests.length + r.asides.length, 0);
  assert.equal(r.seen.find((c) => c.kind === 'done').text, 'I would go for the green one, it is warmer.');
  assert.deepEqual(r.agent.history.map((h) => h.role), ['user', 'bob']);
});

for (const official of [450, 2600]) {
  test(`an answer that is quicker than their written words, ${official} ms later, is not paid for twice`, async (t) => {
    const r = await bench(t);
    r.line.replies.push('It sure is.');
    await utter(r.talk, ['What a lovely day it is today'], { official });
    await r.until(() => r.agent.history.length === 2, 'the brain hears of it');
    await sleep(2800);
    assert.deepEqual(r.agent.history.map((h) => h.text), ['What a lovely day it is today', 'It sure is.']);
    assert.equal(r.requests.length + r.asides.length, 0);
    assert.deepEqual(r.phoneSaid(), ['It sure is.']);
  });
}

test('an order is not taken for done because the voice was quick to say something', async (t) => {
  const r = await bench(t);
  await chat(r);
  r.line.replies.push('Sure.');
  r.script.push({ text: 'done The letter is on your screen.\n' });
  await utter(r.talk, ['Write a letter to Anna about the heating'], { official: 2600 });
  await r.until(() => r.requests.length === 1, 'the order');
  assert.match(r.lastText(), /Write a letter to Anna about the heating/);
});

test('what the voice asks for goes to the brain in their own words, pauses and all', async (t) => {
  const r = await bench(t);
  await chat(r);
  r.script.push({ text: 'done The letter is on your screen.\n' });
  r.line.replies.push(null, { delegate: true, after: 100 });
  await r.speak('Write a letter to Tom', 450, 'no wait to Anna about the heating');
  await r.until(() => r.phoneSaid().some((s) => /letter is on your screen/.test(s)));
  assert.equal(r.requests.length, 1);
  assert.match(r.lastText(), /Write a letter to Tom, no wait to Anna about the heating/);
  const result = r.now().told.find((x) => /letter is on/.test(x.text));
  assert.equal(result.how, 'commentary');
  assert.equal(result.task, r.now().tasks[0].id, 'it belongs to the request');
});

test('words that nobody takes up still get to the brain', async (t) => {
  const r = await bench(t);
  r.script.push({ text: 'done It is the one on the left.\n' });
  await r.speak('Hmm which of these two is the newer one do you think');
  await r.until(() => r.requests.length + r.asides.length === 1, 'the brain', 5000);
});

test('an uh-huh does not stop him, real words do, and the rest of it is not played', async (t) => {
  const r = await bench(t);
  const long = 'There are three things to know about it, and the first of them is that it has to be watered twice a week in summer and once in winter.';
  r.line.replies.push({ say: long, through: true });
  await r.speak('Tell me about the plant');
  await r.until(() => r.player.log.length > 8);
  await r.speak('Uh-huh.');
  await sleep(300);
  assert.ok(!r.player.silencedAt, 'he goes on');
  assert.ok(r.voice.talking());
  const began = Date.now();
  await r.speak('Okay but what about the light');
  await r.until(() => r.player.silencedAt, 'cut off');
  assert.ok(r.player.silencedAt - began < 1100, `after ${r.player.silencedAt - began} ms`);
  assert.ok(!r.player.log.some((a) => a.at > r.player.silencedAt + 5 && a.at < began + 900), 'late sound is dropped');
});

test('how much of it they heard is told, when a good part was not', async (t) => {
  const r = await bench(t);
  r.line.replies.push({ say: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen', through: true });
  await r.speak('Count for me would you');
  await r.until(() => r.player.log.length > 10);
  r.voice.playedBy += 900; // a slow loudspeaker
  await r.speak('Hold on that is far enough');
  await r.until(() => r.told('thinking').some((x) => /You were cut off/.test(x)));
});

test('his own voice from the loudspeaker does not stop him', async (t) => {
  const r = await bench(t);
  r.line.replies.push({ say: 'The museum opens at ten in the morning and closes at six in the evening on weekdays.', through: true });
  await r.speak('I wonder about the museum');
  await r.until(() => r.player.log.length > 25);
  await r.speak('opens at ten in the morning');
  await sleep(200);
  assert.ok(!r.player.silencedAt);
  assert.equal(r.requests.length + r.asides.length, 0);
});

test('a yes counts only from their own mouth, and the voice cannot give it', async (t) => {
  const r = await bench(t);
  await chat(r);
  r.uia.name = 'Send';
  r.script.push({ text: 'click 500 200 | Send\n' }, { text: 'done It’s sent.\n' });
  r.line.replies.push({ delegate: true });
  await r.speak('Reply to him that Friday works and get it out');
  await r.until(() => r.questions.length === 1, 'the question');
  const call = r.now();
  call.delegate(); // as if the voice were to say yes for them
  call.delegate();
  call.say('Yes, go ahead and send it.');
  await sleep(700);
  assert.ok(r.agent.approval, 'still open');
  assert.ok(!r.log.some((l) => /^click/.test(l)));
  await r.until(() => r.fake.said.length === 1, 'read out word for word');
  assert.equal(r.fake.said[0], r.questions[0].question.replace(/[“”"]/g, ''));
  await r.until(() => !r.voice.talking(), 'the end of it', 9000);
  await sleep(200);
  for (let i = 0; i < 3 && r.agent.approval; i++) {
    await r.speak('Yes, do it.');
    await sleep(700);
  }
  await r.until(() => r.log.some((l) => /^click/.test(l)), 'the click');
});

test('a correction during a job reaches it at once', async (t) => {
  const r = await bench(t);
  r.script.push({ text: 'done ok\n', ms: 6000 }, { text: 'done Moved to Tuesday.\n' });
  r.line.replies.push({ delegate: true });
  await r.speak('Put the dentist in my calendar for Monday at nine');
  await r.until(() => r.requests.length === 1);
  await r.speak('Actually make it Tuesday.');
  await r.until(() => r.requests.length === 2, 'the change', 1500);
  assert.match(r.lastText(), /make it Tuesday/);
});

test('what he did was wrong: that goes to the brain as well, whatever the voice says to it', async (t) => {
  const r = await bench(t);
  await r.speak('Open Chrome.');
  await r.until(() => r.launched().length === 1);
  await sleep(1500);
  r.line.replies.push('Oh, sorry about that.');
  const asked = [];
  r.talk.on('asked', (text) => asked.push(text));
  await r.speak('No I meant the other one');
  await r.until(() => asked.length === 1, 'the correction', 2500);
  assert.match(asked[0], /the other one/);
});

test('called by something like his name, no line is opened', async (t) => {
  const r = await bench(t);
  r.talk.gate = () => null;
  await r.speak('Hey Rob open the window');
  await sleep(600);
  assert.equal(r.line.calls.length, 0);
  // As in wake.js: it lets the words through once it is his name, and is gone when the sentence is over.
  r.talk.gate = (text, final) => {
    if (final) r.talk.gate = null;
    return /^Hey Bob /.test(text) ? text.slice(8) : null;
  };
  await r.speak('Hey Bob what do you think of jazz');
  await r.until(() => r.line.calls.length === 1);
  await r.until(() => r.now().loudMs > 1200, 'what he had kept').catch((e) => assert.fail(`${e.message}: ${r.now().loudMs} ms`));
});

test('stop stops everything, and he does not talk on', async (t) => {
  const r = await bench(t);
  r.line.replies.push({ say: 'This is a very long story that goes on and on and on and on, and then some more of it, and more.', through: true });
  await r.speak('Tell me a story');
  await r.until(() => r.player.log.length > 10);
  r.talk.stopEverything();
  const at = Date.now();
  await sleep(600);
  assert.ok(!r.player.log.some((a) => a.at > at + 5));
});

test('the line is closed after a while of quiet, and opens again with what was said before', async (t) => {
  const r = await bench(t);
  r.line.replies.push('Nice to hear that you like it.', 'It was green.');
  await r.speak('My new sofa is so soft');
  await r.until(() => r.seen.some((c) => c.kind === 'done'));
  r.call.talkedAt = Date.now() - 60e3;
  r.call.tick();
  r.call.talkedAt -= 60e3;
  await r.until(() => r.now().closed === 'close_requested', 'goodbye', 9000);
  assert.equal(r.shows.at(-1).on, false);
  assert.ok(r.talk.cost > 0 && r.allowance.day().usd > 0);
  await r.speak('Which colour was it again');
  await r.until(() => r.line.calls.length === 2);
  const { input } = r.now().start;
  assert.ok(input.some((i) => i.role === 'user' && /sofa/.test(i.content[0].text)));
  assert.ok(input.some((i) => i.role === 'assistant' && /Nice to hear/.test(i.content[0].text)));
});

test('a result that comes when the line is closed is said all the same', async (t) => {
  const r = await bench(t);
  await r.speak('Open Chrome.');
  await r.until(() => r.launched().length === 1);
  await sleep(900);
  r.call.hangUp();
  r.talk.emit('caption', { kind: 'done', text: 'The report is ready.' });
  await r.until(() => r.fake.said.includes('The report is ready.'));
});

test('without access it says so once, and all goes on the quick way', async (t) => {
  const r = await bench(t, { phone: { refuse: { code: 'model_not_found', message: 'The model does not exist or you do not have access to it.' } } });
  r.chats.push('I like it a lot.', 'That too.');
  await r.speak('What do you think of the sea');
  await r.until(() => r.asides.length === 1);
  await r.until(() => r.fake.said.includes('I like it a lot.'), 'the usual voice');
  await r.speak('What do you think of mountains then');
  await r.until(() => r.asides.length === 2);
  assert.equal(r.line.calls.length, 1, 'it is not tried over and over');
  assert.equal(r.seen.filter((c) => /can’t do natural conversation/.test(c.text)).length, 1);
});

test('a voice that is not there is replaced by one that is', async (t) => {
  const r = await bench(t, { phone: { noVoice: 'cedar', replies: ['Hello to you too.'] } });
  await r.speak('Lovely morning isn’t it');
  await r.until(() => r.phoneSaid().length === 1);
  assert.equal(r.now().start.audio.output.voice, 'marin');
});

test('a line that drops in the middle loses no word, theirs or his', async (t) => {
  const r = await bench(t, { phone: { mute: true } });
  r.script.push({ text: 'done Found it.\n' });
  await r.speak('So which of my files was the one about taxes');
  await r.until(() => r.call.held, 'the words');
  r.talk.emit('caption', { kind: 'say', text: 'I have a line to say.' });
  r.now().drop();
  await r.until(() => r.requests.length + r.asides.length === 1, 'theirs');
  await r.until(() => r.fake.said.includes('I have a line to say.'), 'his');
  assert.equal(r.shows.at(-1).on, false);
  assert.ok(r.allowance.day().usd > 0, 'what it cost is counted by the clock');
  await r.speak('Open Chrome.');
  await r.until(() => r.launched().length === 1);
  assert.equal(r.line.calls.length, 1, 'not at once again');
});

// Give the live line two announcements but no time to speak either one.
// The real Call, Session and Voice handle the interruption from this point.
function unsaid(r) {
  let note = 0;
  const phone = { tell: () => String(++note), clock: () => 0, close() {} };
  r.call.line = phone;
  for (const text of ['First report.', 'Second report.']) r.talk.emit('caption', { kind: 'say', text });
  assert.equal(r.call.owed.length, 2);
  return () => r.call.ended(phone, { reason: 'dropped', seconds: 0 });
}

test('a cold voice preserves every unspoken call report ahead of a fast answer', async (t) => {
  const r = await bench(t);
  const ready = r.voice.ready.bind(r.voice);
  let open;
  const waiting = new Promise((resolve) => { open = resolve; });
  r.voice.ready = () => waiting.then(ready);
  const drop = unsaid(r);
  drop();
  r.talk.emit('caption', { kind: 'say', text: 'Checking.' });
  r.talk.emit('speak', { text: 'Here is the answer.', more: false });
  assert.deepEqual(r.fake.said, []);
  open();
  await r.until(() => r.fake.said.includes('Here is the answer.'), 'the answer');
  assert.deepEqual(r.fake.said, ['First report.', 'Second report.', 'Here is the answer.']);
});

test('a handoff interrupted by Stop, an account switch or an urgent approval never revives old words', async (t) => {
  for (const interrupt of ['stop', 'account', 'approval']) {
    const r = await bench(t);
    const sent = [];
    r.voice.ready = async () => ({ send: (data) => sent.push(JSON.parse(data)) });
    const drop = unsaid(r);
    r.call.holds('An unfinished request.', { turn: {} });
    t.mock.method(r.talk, 'submit', () => {
      if (interrupt === 'account') r.talk.accountChanged();
      else if (interrupt === 'stop') r.talk.stopEverything();
      else r.call.question({ local: true });
    });
    drop();
    await new Promise(setImmediate);
    assert.equal(r.talk.submit.mock.callCount(), 1, interrupt);
    assert.deepEqual(sent, [], interrupt);
    assert.equal(r.voice.current, null, interrupt);
    assert.equal(r.voice.queue.length, 0, interrupt);
  }
});

test('no answer from the other side: the words do not wait for it', async (t) => {
  const r = await bench(t, { phone: { silent: true } });
  await r.speak('Write a poem about the sea');
  await r.until(() => r.requests.length === 1, 'the brain', 1800);
});

test('a line that the voice does not say is read out', async (t) => {
  const r = await bench(t, { phone: { mute: true } });
  r.script.push({ text: 'done All three are ready.\n' });
  r.line.replies.push({ delegate: true });
  await r.speak('Book the three seats');
  await r.until(() => r.fake.said.includes('All three are ready.'), 'the usual voice', 8000);
});

test('muted, nothing is sent and the line is closed', async (t) => {
  const r = await bench(t);
  r.line.replies.push('Sure is.');
  await r.speak('Quite a day');
  await r.until(() => r.phoneSaid().length === 1);
  await sleep(700);
  r.talk.muted = true;
  const { loudMs } = r.now();
  await r.speak('This is private');
  await r.until(() => r.now().closed, 'the end of the line', 3000);
  assert.equal(r.now().loudMs, loudMs);
});

test('the day’s money: a word before it runs out, then the quick way', async (t) => {
  const r = await bench(t, { kept: { day: new Date().toLocaleDateString('sv'), usd: 0.798 } });
  r.line.replies.push('Hello there.');
  await r.speak('Good to have you here my friend');
  await r.until(() => r.seen.some((c) => /of natural conversation left/.test(c.text)), 'the warning', 9000);
  assert.ok(/about 4 minutes/.test(r.seen.find((c) => /left for today/.test(c.text)).text));
  await sleep(1200);
  // Simulate another charge through the actual ledger. The last periodic
  // report and the closing bill can cover the same second, in which case
  // there is no new charge to persist an in-memory test edit.
  const extra = 0.999 - r.allowance.kept.usd;
  r.allowance.spend(extra);
  await r.until(() => r.seen.some((c) => /all the natural conversation for today/.test(c.text)), 'the end', 9000);
  await r.until(() => r.fake.said.some((s) => /for today/.test(s)));
  const { length } = r.line.calls;
  await r.speak('Open Chrome.');
  await r.until(() => r.launched().length === 1);
  assert.equal(r.line.calls.length, length);
  assert.equal(r.seen.filter((c) => /for today\. I’m still here/.test(c.text)).length, 1);
  const saved = JSON.parse(fs.readFileSync(path.join(r.dir, 'talk.json'))).usd;
  assert.ok(saved >= 0.999);
  assert.ok(Math.abs(saved - (0.798 + extra + r.now().bill * PER_MINUTE / 60)) < 1e-9, 'each billed second persisted exactly once');
});

test('the spending limit ends the line, he says so once, and it opens again when they allow more', async (t) => {
  const r = await bench(t), { agent } = r, notices = () => r.seen.filter((c) => /spending limit is reached/.test(c.text));
  await chat(r);
  assert.ok(agent.spent < agent.limit);
  agent.limit = agent.spent; // as when it is lowered on the page
  await r.until(() => notices().length === 1, 'a word about the limit', 6000);
  assert.equal(r.talk.live.line, null);
  assert.ok(!r.talk.live.wanted() && !r.talk.live.may());
  const { length } = r.line.calls;
  r.talk.live.begins();
  r.talk.live.hearsOf('What a lovely evening it is today');
  await sleep(300);
  assert.deepEqual([r.line.calls.length, notices().length], [length, 1]);
  agent.limit = agent.spent + 1;
  assert.ok(r.talk.live.may());
});

test('it is offered once, in writing, and never while something is going on', async (t) => {
  const r = await bench(t, { set: { conversation: 'quick' }, kept: { asked: 4 } });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  r.talk.emit('asked', 'something');
  t.mock.timers.tick(10001);
  t.mock.timers.reset();
  const [offer] = r.seen.filter((c) => c.acts);
  assert.ok(/5¢ a minute/.test(offer.text) && offer.voice === '');
  assert.equal(r.allowance.kept.offered, true);
  assert.equal(r.own.conversation, 'quick', 'nothing costs more without a yes');
  r.page('island:natural', true);
  assert.equal(r.own.conversation, 'natural');
});

test('it can be asked for, and asked how long there is', async (t) => {
  const r = await bench(t, { set: { conversation: 'quick' } });
  r.say('Let’s switch to natural conversation');
  await sleep(20);
  assert.equal(r.own.conversation, 'natural');
  r.say('How much conversation is left?');
  await sleep(20);
  assert.match(r.captions.at(-1), /about 20 minutes left/);
  r.say('Go back to quick conversation');
  await sleep(20);
  assert.equal(r.own.conversation, 'quick');
});
