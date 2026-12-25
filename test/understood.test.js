'use strict';
// People as they really talk: a change of mind in the middle of a sentence, thinking aloud, "wrong one",
// "a bit more". What is meant is done at once, and nothing is taken for something else. The sentences
// of a whole day are in corpus/natural.json.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const { mended } = require('../src/main/mended');
const { INSTALLED } = require('./corpus/world');
const { Apps } = require('../src/main/apps');

/** A Bob on a PC with everyday programs, and the last thing he said to each of these. */
async function said(t, texts, options) {
  const b = await everyone(t, options), out = [];
  const apps = Object.assign(new Apps(), { list: INSTALLED.map((name) => ({ name, cmd: ['x'] })) });
  Object.assign(b.apps, { list: apps.list, find: (n, least) => apps.find(n, least) });
  for (const text of texts) {
    const from = b.captions.length, got = await b.route(text, { wait: 25 });
    if (got.all.includes('question')) b.talk.chatted = true;
    out.push({ ...got, text, line: b.captions.slice(from).filter(Boolean).at(-1) || got.said || '' });
    if (texts.length > 1) await sleep(420); // a card of the widgets takes a moment
  }
  return { b, out, lines: out.map((o) => o.line) };
}
const byModel = (got) => got.all.some((w) => /^(?:agent|question)$/.test(w));

test('a change of mind in the middle: what they end up with is meant', () => {
  const first = (s) => mended(s)[0];
  for (const [say, means] of [
    ['set an alarm for 7, wait, no, 7:30', 'set an alarm for 7:30'], ['go to bbc dot com, sorry, bbc dot co dot uk', 'go to bbc dot co dot uk'], ['start a timer, no, a stopwatch', 'start a stopwatch'],
    ['search for red shoes, um, no, blue shoes', 'search for blue shoes'], ['put it on the left, no, right', 'put it on the right'], ['play the beatles, actually no, play queen', 'play queen'],
    ['set a 25 minute timer, actually make it 30', 'set a 30 minute timer'], ['set a timer for 10 minutes, no, an hour', 'set a timer for an hour'], ['set an alarm for seven in the morning, no, eight', 'set an alarm for eight in the morning'],
    ['remind me about the dentist tomorrow, actually make it the day after', 'remind me about the dentist the day after tomorrow'], ['remind me to call mum, actually tomorrow', 'remind me to call mum tomorrow'],
    ['remind me to call mum at 5 pm, no, 6', 'remind me to call mum at 6 pm'], ['set a timer for five minutes, no, wait, ten, actually make it 15', 'set a timer for 15 minutes'], ['what is the weather in Paris, sorry, London', 'what is the weather in London'],
    // thinking aloud
    ['remind me in like twenty minutes to call the bank', 'remind me in twenty minutes to call the bank'], ['remind me tomorrow at, let me think, 9 to water the plants', 'remind me tomorrow at 9 to water the plants'],
    ['add milk, eggs, and, what was it, oh yeah butter to the shopping list', 'add milk, eggs, and butter to the shopping list'],
  ]) assert.equal(first(say), means);
  // A "no" or a "sorry" that belongs to what they say, or to what is to be written.
  for (const say of ['open Word', 'there is no way that works', 'is it cold, no?', "tell Dana no, I can't come", "type I can't come, sorry, I'm ill", 'I have no idea, sorry', 'write no, thank you', 'I like jazz']) assert.deepEqual(mended(say), [], say);
});

test('and it is done that way, not with "wait, no" in it', { timeout: 60000 }, async (t) => {
  for (const [say, line] of [['set an alarm for 7, wait, no, 7:30', /at 7:30 AM\.$/], ['go to bbc dot com, sorry, bbc dot co dot uk', /^Opened bbc\.co\.uk$/], ['remind me tomorrow at, let me think, 9 to water the plants', /tomorrow at 9 AM to water the plants/], ['open edge, I mean firefox', /^Opened Firefox$/]]) {
    const { out: [got] } = await said(t, [say]);
    assert.match(got.line, line);
    assert.ok(!byModel(got), say);
  }
});

test('nobody takes what is meant for somebody else', { timeout: 60000 }, async (t) => {
  // A file, and not an arrangement of windows called "pdf on my desktop".
  const { out: [pdf] } = await said(t, ['save this as a pdf on my desktop']);
  assert.equal(pdf.who, 'agent');
  assert.match((await said(t, ['save this as my work setup'])).lines[0], /^Saved your work setup/);
  // Alarms are alarms, and not everything on the list.
  assert.deepEqual((await said(t, ['what are my alarms', 'set an alarm for 7', 'what are my alarms'])).lines.filter((_, i) => i !== 1), ['No alarms set.', 'Your alarm is set for today at 7 AM.']);
});

test('a day is what is on the calendar and what he will remind them of, and "the first one" is the one he named first', { timeout: 60000 }, async (t) => {
  const { lines } = await said(t, ['remind me to call mum tomorrow at 5', 'remind me about the dentist tomorrow at 3', 'what have I got tomorrow', 'what are my reminders', 'delete the first one']);
  assert.match(lines[2], /Standup\. I’ll also remind you: the dentist at 3 PM and call mum at 5 PM\.$/);
  assert.match(lines[3], /^Two things: the dentist/);
  assert.equal(lines[4], 'Deleted “The dentist”.');
});

test('“wrong one”: he says what he had heard and asks once, and the answer is done at once', { timeout: 60000 }, async (t) => {
  const word = await said(t, ['open notepad', 'wrong one', 'word']);
  assert.equal(word.lines[1], 'I heard “open notepad” and opened Notepad. What did you mean?');
  assert.equal(word.lines[2], 'Opened Word');
  assert.ok(!word.out.some(byModel));
  // What it should have been comes in the same breath: no question.
  for (const [first, then, line] of [['open notepad', 'I meant word', /^Opened Word$/], ['volume 30', 'no, 40', /^Volume at 40%$/], ['put word on the left', 'no, on the right', /moved it to the right$/], ['remind me to call mum at 5', 'no, at 6', /at 6 PM/], ['remember that I drink oat milk', "no that's wrong, it's almond milk", /You drink almond milk/]]) {
    const { lines, out } = await said(t, [first, then]);
    assert.match(lines[1], line, then);
    assert.ok(!byModel(out[1]), then);
  }
  const later = await said(t, ['remind me to call mum at 5', "that's wrong", 'at 6']);
  assert.match(later.lines[1], /What should be different\?$/);
  assert.match(later.lines[2], /at 6 PM/);
});

test('what they did not ask for he offers to take back', { timeout: 60000 }, async (t) => {
  const { lines } = await said(t, ['mute', "I didn't ask for that", 'yes please']);
  assert.equal(lines[1], 'I heard “mute” and muted. Should I turn the sound back on?');
  assert.equal(lines[2], 'Turned the sound back on');
  const { b, lines: list } = await said(t, ['remind me to call mum at 5', "I didn't want that", 'yes']);
  assert.match(list[1], /Should I take it back\?$/);
  assert.ok(!b.list.items.some((x) => /mum/i.test(x.title) && !x.gone));
});

test('nobody is asked what they meant when nothing was done, or when a whole job was wrong', { timeout: 60000 }, async (t) => {
  assert.equal((await said(t, ["that's wrong"])).out[0].who, 'agent');
  assert.equal((await said(t, ['open notepad', 'no thanks'])).lines[1], 'Okay.');
  // It did not work: the model looks at it, and hears what had been done.
  const { b, out } = await said(t, ['open notepad', "it didn't work"]);
  assert.equal(out[1].who, 'agent');
  assert.match(JSON.stringify(b.agent.sideNotes), /did this on the spot: Opened Notepad/);
});
