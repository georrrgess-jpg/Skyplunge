'use strict';
// People as they really talk: a change of mind in the middle of a sentence, thinking aloud, "wrong one",
// "a bit more". What is meant is done at once, and nothing is taken for something else. The sentences
// of a whole day are in corpus/natural.json.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const { mended } = require('../src/main/talk/changed');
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
    ['remember that Sam is my brother, no, my cousin', 'remember that Sam is my cousin'], ['remember that my boss is Karen no wait her name is Carol', 'remember that my boss is Carol'],
    ['remember my locker is 14, sorry, 41', 'remember my locker is 41'], ['remember that my sister lives in Rome, actually in Milan', 'remember that my sister lives in Milan'],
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
  const [none, , one] = (await said(t, ['what are my alarms', 'set an alarm for 7', 'what are my alarms'])).lines;
  assert.equal(none, 'No alarms set.');
  assert.match(one, /^Your alarm is set for (?:today|tomorrow) at 7 (?:AM|PM)\.$/); // whichever 7 comes next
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
  const no = await said(t, ['open notepad', 'no thanks']);
  assert.ok(!byModel(no.out[1]) && !/\?$/.test(no.lines[1]), 'no thanks');
  // It did not work: the model looks at it, and hears what had been done.
  const { b, out } = await said(t, ['open notepad', "it didn't work"]);
  assert.equal(out[1].who, 'agent');
  assert.match(JSON.stringify(b.agent.sideNotes), /did this on the spot: Opened Notepad/);
});

test('what is no request yet has one exact answer, and costs nothing', { timeout: 90000 }, async (t) => {
  const can = await said(t, ['what can you do', 'what else can you do']);
  assert.match(can.lines[0], /^With this document, try “proofread this”/); // Word is in front in this rig
  assert.match(can.lines[1], /^Anything you do on this PC, in your own words\. Try “/);
  // General words end in places to look around in, as far as there are any.
  for (const [has, labels] of [[['learn', 'everyday', 'automate'], ['Learn', 'Everyday', 'Automate']], [[], ['Everything I can do']]]) {
    const skills = [], talk = { use: (s) => skills.push(s), on() {}, input: { listWindows: () => [] }, jobs: { asides: [], queue: [] } };
    require('../src/main/parts/around')({ agent: { on() {} }, talk, settings: { get() {} }, parts: {}, home: { has: (p) => has.includes(p) } });
    const told = await skills.map((s) => s.match('what can you do', { direct: 'typed' })).find(Boolean).run();
    assert.deepEqual(told.acts.map((a) => a.label), labels);
  }
  assert.match((await said(t, ['I need some help here'])).lines[0], /^Of course\. What should I do with this document\?/);
  assert.equal((await said(t, ['are you done yet'])).lines[0], 'Nothing is running right now.');
  assert.equal((await said(t, ['open notepad', 'is it done'])).lines[1], 'Nothing is running right now. The last thing I did: opened Notepad.');
  assert.equal((await said(t, ['open notepad', 'what did you just do'])).lines[1], 'I heard “open notepad” and opened Notepad.');
  assert.equal((await said(t, ['what just happened'])).out[0].who, 'agent'); // nothing of his: that takes a look
  assert.equal((await said(t, ['delete my alarm'])).lines[0], 'No alarm is set.');
  for (const s of ['hurry up', 'are you listening to me all the time', 'are you even listening', 'yes', 'ok']) {
    const { b, out } = await said(t, [s]);
    assert.ok(!byModel(out[0]), s);
    b.quit();
  }
});

test('“I can’t hear anything”: he looks why, puts it right, and says what it was', { timeout: 60000 }, async (t) => {
  const with_ = async (is, say) => {
    const set = [];
    const b = await everyone(t, { pc: { getVolume: () => is, setVolume: (n) => set.push(n), setMuted: (m) => set.push(m ? 'muted' : 'on') } });
    const got = await b.route(say, { wait: 20 });
    return { got, set, said: b.captions.at(-1) || '' };
  };
  const off = await with_({ level: 60, muted: true }, "I can't hear anything");
  assert.deepEqual([off.set, off.said], [['on'], 'The sound was off. It’s on again.']);
  const low = await with_({ level: 4, muted: false }, "there's no sound");
  assert.deepEqual([low.set, low.said], [[40], 'The volume was down at 4%. I’ve turned it up to 40%.']);
  const none = await with_(false, "I can't hear anything");
  assert.equal(none.said, 'Windows finds no speakers or headphones on this PC.');
  const fine = await with_({ level: 60, muted: false }, "the sound isn't working");
  assert.deepEqual(fine.set, []);
  assert.match(fine.said, /Should I open the sound settings\?$/);
});

test('a real request with such words in it is not taken for small talk', () => {
  const { around } = require('../src/main/talk/around');
  for (const s of ['what can you do about this page', 'help me write a letter', 'help Sam with his homework', 'are the files done copying', 'is the download finished', 'I need help with my taxes', 'ok open chrome', 'yes and add milk', 'no sound for notifications', 'are you recording the screen', 'how long will it take to drive to Leeds', 'delete my alarm for 7', 'I deleted the wrong file, get it back', 'what is running on port 3000']) assert.equal(around(s), '', s);
});

test('a word or two is enough where it can only mean one thing', { timeout: 90000 }, async (t) => {
  for (const [text, line] of [['chrome', 'Opened Chrome'], ['youtube', 'Opened YouTube'], ['spotify now', 'Opened Spotify'], ['the downloads folder', 'Opened your downloads'], ['get out of full screen', 'Left full screen'], ['open chrome open chrome', 'Opened Chrome'], ['scratch that, open notepad', 'Opened Notepad'], ['never mind that, volume 20', 'Volume at 20%']]) assert.equal((await said(t, [text])).lines[0], line, text);
  for (const text of ['word', 'paint', 'apple', 'target', 'orange', 'signal']) {
    const { b, lines } = await said(t, [text]);
    assert.ok(!lines[0].startsWith('Opened'), text); // words like any other
    b.quit();
  }
});

test('“a bit more”, “too much”, “add 10 to that”: what goes on from the last thing goes on from it', { timeout: 90000 }, async (t) => {
  for (const [texts, line] of [[['volume 50', 'a bit more'], 'Volume up'], [['volume 50', 'too much'], 'Volume down'], [['volume 50', 'a bit lower'], 'Volume down'], [['mute', 'unmute', 'mute it again'], 'Muted']]) assert.equal((await said(t, texts)).lines.at(-1), line, texts.join(' / '));
  assert.deepEqual((await said(t, ["what's 80 plus 20", 'take 30 off that', 'plus 20% vat', '10% off that', 'split it between 4 people', 'round it'])).lines, ['100.', '70.', '84.', '75.6.', '18.9.', '19.']);
  // The picture he has just taken, and one more thing for the list.
  const b = await everyone(t), files = [];
  b.agent.files.open = async (f) => files.push(f);
  for (const s of ['screenshot', 'where is it', 'open it']) await b.route(s, { wait: 25 });
  assert.match(b.captions.join('|'), /in your Pictures, in the folder “Bob”.*\|Opened the screenshot$/);
  assert.deepEqual(files, ['x']);
  assert.equal((await said(t, ['add milk to the shopping list', 'and the other thing, bread'])).lines[1], 'Added bread.');
});

test('the weather by the part of the day that was asked about, and which Tuesday is meant', async () => {
  const { weatherQuestion } = require('../src/main/quick'), { Weather } = require('../src/main/weather'), { facts } = require('../src/main/facts');
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-${21 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  const reply = {
    current: { time: '2026-12-21T10:15', temperature_2m: 8, apparent_temperature: 8, weather_code: 2, is_day: 1 },
    hourly: { time, temperature_2m: time.map((_, i) => (i < 20 ? 8 : -1)), precipitation_probability: time.map((_, i) => (i >= 15 && i < 18 ? 70 : 10)), weather_code: time.map((_, i) => (i >= 15 && i < 18 ? 61 : 2)) },
    daily: { time: ['2026-12-21', '2026-12-22'], weather_code: [61, 2], temperature_2m_max: [9, 5], temperature_2m_min: [-1, 2], precipitation_probability_max: [70, 10] },
  };
  const w = new Weather({ fetch: async (u) => ({ ok: true, json: async () => (/geocod/.test(u) ? { results: [{ name: 'Leeds', latitude: 1, longitude: 1 }] } : reply) }), home: () => ({ town: 'Leeds' }), fahrenheit: () => false });
  const say = async (s) => (await w.answer(weatherQuestion(s))).answer;
  assert.equal(await say('will it rain this afternoon'), 'Yes, probably from about 3 PM. This afternoon in Leeds looks rainy, around 8 degrees.');
  assert.match(await say('do I need an umbrella this morning'), /^Doesn’t look like it\. This morning in Leeds/);
  assert.match(await say('is it going to be icy tonight'), /^It may well be: it goes down to -1\. Tonight/);
  assert.match(await say('will it stay dry this evening'), /^Yes, it should\./);
  assert.match(await say('will it stay dry today'), /^Probably not\./);
  assert.match(await say("what's the weather going to do tomorrow"), /^Tomorrow in Leeds looks partly cloudy/);
  for (const s of ['is it dry', 'will it be dry by then', 'is it icy']) assert.equal(weatherQuestion(s), null, s);
  assert.equal(facts("what's the date next Tuesday", { now: new Date(2026, 11, 25) }).answer, 'This Tuesday is December 29, and the one after is January 5, 2027.');
});

test('when a request breaks off he says which one, what he tried and what they can do', () => {
  const { trouble } = require('../src/main/talk/troubles');
  const err = (code, more = {}) => Object.assign(new Error('Invalid schema for response_format'), { code, ...more }), job = { title: 'Write to Dana' };
  assert.equal(trouble(err('network'), job), 'I can’t reach OpenAI, so “Write to Dana” is not done yet. I tried several times. Check your internet connection, then say “try again”.');
  assert.equal(trouble(err('quota'), { ...job, begun: true }), 'Your OpenAI account is out of credit, so “Write to Dana” is only partly done. Add some, then say “try again”.');
  assert.match(trouble(err('busy'), { title: 'How far is the moon', question: true }), /so I couldn’t answer “How far is the moon”\./);
  assert.match(trouble(err('server_error'), job), /^OpenAI has trouble of its own/);
  assert.doesNotMatch(trouble(err('rate', { after: 90e3 }), job), /tried/); // it was told to wait longer than anybody would
  // What a server writes for programmers is not for them; what was written for them stays.
  for (const j of [job, null]) assert.doesNotMatch(trouble(err('invalid_request'), j), /schema/);
  assert.equal(trouble(Object.assign(new Error('That took OpenAI too long. Please say it again.'), { code: 'late' })), 'That took OpenAI too long. Please say it again.');
});

test('no opening twice in a row, and no line twice in a row', async (t) => {
  const { lines } = await said(t, ['remember that I drink oat milk', 'remember that my car is blue', 'remind me to call mum at 5']);
  assert.deepEqual(lines.slice(0, 2), ['Got it. You drink oat milk.', 'Your car is blue.']);
  const { smallTalk } = require('../src/main/quick');
  for (let i = 0, was = ''; i < 12; i++) {
    const { answer } = smallTalk('thank you');
    assert.notEqual(answer, was);
    assert.doesNotMatch(answer, /!/);
    was = answer;
  }
});

test('two wishes in one sentence are two, also when somebody here only hears one of them', { timeout: 90000 }, async (t) => {
  for (const [text, line, log] of [
    ['open word and set a timer for 20 minutes', /Opened Word\. 20 minutes, starting now\./, 'launch Word'],
    ['set a timer for 20 minutes and open word', /20 minutes, starting now\. Opened Word\./, 'launch Word'],
    ["what's on my list today and open word", /Opened Word/, 'launch Word'],
  ]) {
    const { b, lines } = await said(t, [text]);
    assert.match(lines[0], line, text);
    assert.ok(b.log.includes(log), text);
  }
  // A timer does not wait for the half that takes the model, and that half is not lost.
  const mail = await said(t, ['order more paper and also start a 25 minute timer']);
  assert.ok(mail.b.captions.includes('25 minutes, starting now.') && mail.out[0].all.includes('agent'));
  // The second half needs the first: one mind does both.
  assert.deepEqual((await said(t, ["what's on my calendar tomorrow and email it to Dana"])).out[0].all, ['agent']);
  // Nobody is to be reminded of a question.
  const both = (await said(t, ["remind me at 5 to call Mum and what's 15 percent of 80"])).b.captions.join(' ');
  assert.match(both, /call Mum/i);
  assert.match(both, /\b12\b/);
  assert.doesNotMatch(both, /call Mum and what/i);
  assert.match((await said(t, ['remind me at 5 to ask Mum how she is and what is for dinner'])).lines[0], /ask Mum how she is and what is for dinner/i);
  // What belongs together stays together.
  for (const [text, line] of [['set a timer for 5 minutes and 30 seconds', /^5 minutes and 30 seconds/], ['remind me at 5 to open the window and close the door', /to open the window and close the door/]]) assert.match((await said(t, [text])).lines[0], line, text);
});

test('“undo that” right after a drawing takes the drawing away, and leaves the program behind it alone', async (t) => {
  const { b, lines } = await said(t, []);
  let wiped = 0;
  b.talk.on('clear', () => wiped++);
  b.talk.agent.emit('draw', { op: 'circle', x: 1, y: 1, r: 1, shot: { w: 1, h: 1 } });
  await b.talk.submit('Undo that.');
  assert.equal(wiped, 1);
  assert.ok(!b.log.some((l) => /ctrl.?\+?z/i.test(l)), b.log.join());
  // Later it is about the program in front again.
  await b.talk.submit('Undo that.');
  assert.equal(wiped, 1);
  assert.ok(b.log.some((l) => /ctrl.?\+?z/i.test(l)), b.log.join());
  assert.ok(lines);
});

test('what he is asked about himself is answered from how he is set, not made up', async (t) => {
  const { himself } = require('../src/main/talk/himself');
  const set = { rewind: false, voice: 'natural', shortcut: 'Control+Shift+Space', wakeWord: false, approval: 'risky' };
  const says = (s, more) => himself(s, (k) => ({ ...set, ...more })[k])?.answer || '';
  assert.match(says('Can you see my screen?'), /^Only while I work on something for you\..* In between I don’t look\.$/);
  assert.match(says('are you watching my screen all the time', { rewind: true }), /Rewind is on as well/);
  assert.match(says('hey Bob, how do I wake you up?'), /^Press Ctrl\+Shift\+Space or click me\. You can also switch on “Hey Bob”/);
  assert.match(says('how do I wake you up', { wakeWord: true }), /or say “Hey Bob”\.$/);
  assert.match(says('How do I change your voice?', { voice: 'off' }), /Now it is off\.$/);
  assert.match(says('can I trust you'), /^Before I send, post, buy or delete anything, I ask you\./);
  assert.match(says('can I trust you', { approval: 'never' }), /^You have told me not to ask/);
  assert.match(says('do you save my conversations'), /stay on this PC/);
  assert.match(says('how do I turn you off'), /“Quit Bob”/);
  assert.match(says('how do I stop you'), /Esc twice/);
  for (const s of ['is this safe to open', 'what model is this laptop', 'how do I close this', 'do you remember my birthday', 'can you see my screen and tell me what is wrong', 'how do I turn off the wifi']) assert.equal(says(s), '', s);
  const { lines, out, b } = await said(t, ['what can you do in excel', 'what can’t you do']);
  assert.equal(lines[0], 'There you can say “summarize this sheet”, “add a total row” or “make a chart of this”, among many other things.');
  assert.match(lines[1], /^I can’t work in programs that run as administrator/);
  assert.ok(!out.some(byModel));
});

test('how loud it is, whether the alarm is set, and his own window', async (t) => {
  const pc = { getVolume: () => ({ level: 35, muted: false }) };
  const { lines, out, b } = await said(t, ['what’s the volume', 'set an alarm for 7', 'is my alarm set', 'when is my alarm', 'what time is it', 'and the date', 'open your settings', 'show me your window'], { pc });
  assert.equal(lines[0], 'The volume is at 35%.');
  assert.match(lines[2], /^Yes, your alarm is set for (?:today|tomorrow) at 7 AM\.$/);
  assert.equal(lines[3], lines[2].replace('Yes, your', 'Your'));
  assert.match(lines[5], /^It’s \w+, \w+ \d+\.$/);
  assert.deepEqual(b.opened.slice(-2), ['settings', 'start']);
  assert.ok(!out.some(byModel));
});

test('every plain way of saying stop stops him there and then', () => {
  const { isStop } = require('../src/main/local');
  for (const s of ['I said stop', 'Can you stop?', 'Will you stop, please', 'Oh my God, stop!', 'stop what you’re doing right now', 'you can stop now', 'stop clicking', 'Stop moving my mouse!', 'could you stop doing that']) assert.ok(isStop(s), s);
  for (const s of ['can you stop the music', 'will you stop the timer', 'I said no', 'I said open Chrome', 'can you cancel my subscription', 'you should cancel the meeting', 'stop the hotel job', 'you can']) assert.ok(!isStop(s), s);
});

test('a yes or a no before a risky step is heard however it is said, and nothing else is one', () => {
  const { classifyAnswer } = require('../src/main/risk'), all = (a, list) => assert.deepEqual(list.filter((s) => classifyAnswer(s) !== a), []);
  all('yes', ['Go on then.', 'Yeah, go on then', 'That’s fine', 'Looks good to me', 'all good', 'Just do it', 'Alright', 'sure thing', 'Yes, delete it', 'yes you can', 'By all means', 'I’m sure']);
  all('no', ['Leave it', 'Later', 'maybe later', 'negative', 'That’s not right', 'not yet']);
  all('other', ['delete it', 'right', 'what will you send', 'read it to me first', 'That looks good but change the date', 'yes send it to Dana', 'go on Amazon', 'maybe', 'that is good news', 'you can', 'all of it is wrong']);
});

test('a wish with nothing in it gets one question at once, and the answer goes where it belongs', async (t) => {
  for (const [first, question, then, line] of [
    ['take a note', 'What should I write down?', 'call the plumber', 'It’s on your screen.'], ['Search the web.', 'What should I search for?', 'red shoes', 'Searched for “red shoes”'], ['can you open something', 'What should I open?', 'youtube', 'Opened YouTube'],
    ['make a list', 'Here you go. What should go on it?', 'milk, eggs and bread', 'Added milk, eggs and bread.'], ['let’s make a list', 'Here you go. What should go on it?', 'for packing', 'Your packing list. What should go on it?'], ['search', 'What should I search for?', 'what time is it', /^It’s \d+:\d\d.[AP]M\.$/], ['open', 'What should I open?', 'no', 'Okay, I’ll leave it.'],
  ]) {
    const { lines, out, b } = await said(t, [first, then]);
    assert.equal(lines[0], question);
    line instanceof RegExp ? assert.match(lines[1], line) : assert.equal(lines[1], line, first);
    assert.ok(!out.some(byModel), first);
    if (then !== 'for packing') assert.equal(b.talk.asked, false, first);
  }
  // What takes the model takes it once, with all of it.
  const { lines, out, b } = await said(t, ['write an email']), sent = [];
  b.agent.send = (text) => void sent.push(text);
  await b.route('to Dana, that I am late');
  assert.equal(lines[0], 'Who is it for, and what should it say?');
  assert.ok(!byModel(out[0]));
  assert.deepEqual(sent, ['write an email: to Dana, that I am late']);
  // Nothing of this is without its content.
  const { Missing } = require('../src/main/talk/missing');
  const idle = { agent: {}, jobs: {}, wrong: { say: () => ({ over: true }) }, lastTalk: Date.now() };
  for (const s of ['open this file', 'open the file', 'search this page', 'write an email to Dana', 'make a list of planets', 'take a note of this', 'open it', 'start', 'write this down', 'reply']) assert.equal(new Missing(idle).hear(s), null, s);
  assert.equal(new Missing({ ...idle, lastTalk: 0 }).hear('open', { spoken: true }), null, 'a word said in the room is no wish');
});

test('what was looked for gives way and the rest stays, and "not this, that" is done at once', async (t) => {
  for (const [first, then, line] of [
    ['search for blue shoes on amazon', 'I meant red shoes', 'Searched Amazon for “red shoes”'], ['google red shoes', 'no, blue ones', 'Searched for “blue shoes”'], ['open youtube', 'not youtube, spotify', 'Opened Spotify'],
    ['put word on the left', 'no, not the left, the right', 'Switched to Word and moved it to the right'], ['volume 30', 'too quiet', 'Volume up'], ['open notepad', 'great, and word too', 'Opened Word'],
  ]) {
    const { lines, out } = await said(t, [first, then]);
    assert.equal(lines[1], line, `${first} > ${then}`);
    assert.ok(!out.some(byModel));
  }
  const { out } = await said(t, ['open notepad', 'not now, later']);
  assert.ok(byModel(out[1]));
});

test('what he did on a day is told from his own history, not guessed', async (t) => {
  const { lately, tale } = require('../src/main/talk/lately'), now = new Date(2026, 4, 13, 15, 30).getTime(), hours = (h) => now - h * 36e5; // a Wednesday
  const jobs = [{ at: hours(1), text: 'Tidy my downloads.', outcome: 'done' }, { at: hours(2), text: 'write to Dana', outcome: 'stopped' }, { at: hours(22), text: 'make a table of the prices', outcome: 'done', undone: 1 }, { at: hours(50), text: 'rename the photos', outcome: 'failed' }, { at: hours(200), text: 'long ago' }];
  for (const [ask, line] of [
    ['What did you do today?', 'Today you had me do 2 things: “write to Dana” (stopped) and “Tidy my downloads”.'], ['what did I ask you to do yesterday', 'Yesterday you had me do one thing: “make a table of the prices” (taken back).'], ['Bob, what have you done this week', 'This week you had me do 4 things: “rename the photos” (did not work), “make a table of the prices” (taken back), “write to Dana” (stopped) and “Tidy my downloads”.'],
    ['what did you do this morning', 'This morning: no jobs so far. Small things such as opening a program or answering a question are not in my history.'], ['what did you get done last night', 'Last night: no jobs. Small things such as opening a program or answering a question are not in my history.'],
  ]) assert.equal(tale(lately(ask, now), jobs), line);
  const many = Array.from({ length: 9 }, (_, i) => ({ at: now - i * 6e4, text: `job ${9 - i}` }));
  assert.equal(tale(lately('what did you do today', now), many), 'Today you had me do 9 things: “job 1”, “job 2”, “job 3”, “job 4” and 5 more.');
  for (const s of ['what did I do yesterday', 'what did you say yesterday', 'what do I have to do today', 'what did you do', 'what should I do today', 'what did Dana do yesterday']) assert.equal(lately(s, now), null, s);
  const { lines, out } = await said(t, ['what did you do yesterday', 'open notepad', 'what was the last thing you did']);
  assert.match(lines[0], /^Yesterday: no jobs\./);
  assert.equal(lines[2], 'I heard “open notepad” and opened Notepad.');
  assert.ok(!out.some(byModel));
});

test('a doubt about an exact answer: he says what he had heard, and what it makes', async (t) => {
  for (const [ask, then, line] of [
    ['what’s 12 times 14', 'that’s wrong', 'I heard “what\'s 12 times 14”. I worked it out on this PC: 168. What did you mean?'], ['what’s 12 times 14', 'are you sure?', 'Yes. I worked it out on this PC: 168.'],
    ['what’s 12 times 14', 'I meant 15', '180.'], ['what’s 12 times 14', 'no, 13 times 14', '182.'],
  ]) {
    const { lines, out } = await said(t, [ask, then]);
    assert.equal(lines[1], line, then);
    assert.ok(!out.some(byModel));
  }
  const { lines } = await said(t, ['what’s 12 times 14', 'that’s not right', '12 times 40']);
  assert.equal(lines[2], '480.');
});

test('the tab they have just closed comes back at once, and is no question for Rewind', async (t) => {
  for (const ask of ['reopen the tab I just closed', 'open the tab that I closed by accident', 'I closed a tab by accident', 'I accidentally closed the wrong tab']) {
    const { lines } = await said(t, [ask]);
    assert.equal(lines[0], 'Reopened the tab', ask);
  }
  const { understand } = require('../src/main/rewind/skill');
  for (const s of ['open the tabs I closed yesterday', 'open the page I closed earlier', 'what was the recipe I had open this morning']) assert.ok(understand(s), s);
});

test('two alarms, two timers and the week are exact, and cost nothing', async (t) => {
  const { facts } = require('../src/main/facts'), now = new Date(2026, 11, 25, 14, 20);
  const asked = (q) => facts(q, { now })?.answer;
  assert.equal(asked('What week is it?'), 'It’s week 52, Monday, December 21, to Sunday, December 27.');
  const winter = (q) => facts(q, { now: new Date(2026, 11, 28) })?.answer;
  assert.equal(winter('how many weeks until june'), '22 weeks and 1 day until June 1.');
  assert.equal(winter('how old is someone born in 1987'), '39, or 38 if the birthday is still to come this year.');
  for (const s of ['who was born in 1987', 'how old is the queen', 'how old is a car from 1987', 'how old is someone born in 2140']) assert.ok(!/birthday/.test(winter(s) || ''), s);
  assert.match(facts('what week number is it', { now: new Date(2025, 11, 29) }).answer, /^It’s week 1, /, 'the first week has the first Thursday in it');
  assert.match(asked('How long until 5?'), /^2 hours and 40 minutes until 5:00.PM\.$/);
  assert.equal(asked('How long until midnight?'), '9 hours and 40 minutes until midnight.');
  assert.equal(asked('How long until the meeting?'), undefined);
  // The second alarm became a reminder "about an alarm for".
  for (const say of ['set an alarm for 7 and an alarm for 7:15', 'set two alarms, 7 and 7:15', 'set an alarm for 7 and one for 7:15', 'wake me at 7 and again at 7:15']) {
    const { lines, out, b } = await said(t, [say]);
    assert.match(lines[0], /^Alarm set for \w+ at 7.AM\. Alarm set for \w+ at 7:15.AM\.$/, say);
    assert.ok(!out.some(byModel));
  }
  assert.match((await said(t, ['set two alarms, 7 and 7:15 pm'])).lines[0], /at 7.PM\. .* at 7:15.PM\.$/);
  assert.equal((await said(t, ['timer for the eggs, 6 minutes, and one for the pasta, 9'])).lines[0], '6 minutes for the eggs and 9 minutes for the pasta. Both running.');
  const { sense } = require('../src/main/sense/kind');
  assert.equal(sense('timer for the pasta, 9 minutes').name, 'Pasta');
  assert.equal(sense('set a timer for the next 9 minutes').name, '');
});

test('six hundred sentences of a day go where they belong', { timeout: 90000 }, async (t) => {
  const day = require('./corpus/natural.json'), { b } = await said(t, []), { talk } = b;
  const { isQuestion } = require('../src/main/quick');
  const lane = (s) => {
    const { text, parts } = talk.reading(s);
    return parts || talk.knows(text) || talk.skillFor(text) ? 'here' : isQuestion(text) ? 'question' : 'model';
  };
  const astray = ['here', 'question', 'model'].flatMap((where) => day[where].filter((s) => lane(s) !== where).map((s) => `${s} => ${lane(s)}, not ${where}`));
  assert.deepEqual(astray, []);
  assert.deepEqual(day.either.filter((s) => lane(s) === 'question'), [], 'the lane that sees nothing would guess');
  // What sounds like one of his own parts and is not: a wrong grab does something nobody asked for.
  for (const s of ['is my vpn on', 'is my mouse charged', 'make a rule in outlook that moves newsletters to a folder', 'rewind the video', 'quiz night is on friday', 'when I press print it says offline']) assert.equal(lane(s), 'model', s);
  for (const s of ['set the table', 'lay the table for four', 'book a table for two']) assert.equal(lane(s), 'model', s);
  for (const s of ['wait, what’s the time', 'hold on, open notepad']) assert.equal(lane(s), 'here', s);
  assert.ok(!talk.understand('switch to my speakers').complete, 'no tab of the browser is called that');
});
