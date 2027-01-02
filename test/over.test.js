'use strict';
// Whether somebody is done: the judgement (over.js), how a voice sounds where it stops (melody.js), how somebody
// usually stops (stops.js), and what the session makes of all that.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { judge, missing } = require('../src/main/over');
const { Stops } = require('../src/main/stops');
const { rig, sleep } = require('./rig');

const waits = (text, more = {}) => judge({ text, ...more }).wait;
const FALLS = { sinks: 5, bends: -4, fades: 6, held: 0 }, DRAWN = { sinks: 0, bends: 0, fades: 3, held: 256 };

test('what is certainly over is over at once, and what must go on gets seconds', () => {
  assert.equal(waits('Stop.', { about: { stop: true } }), 0);
  for (const [text, about] of [['Next song.', { known: 'now' }], ['Yes.', { asked: true }], ['What time is it?', {}], ['The second one.', { asked: true }]]) assert.ok(waits(text, { about }) <= 400, `${text} ${waits(text, { about })}`);
  for (const t of ['Send it to', 'Open the.', 'And then because', 'I need a, um', 'If the download is done', 'When it is finished.', 'Send it to anna dot', 'Write “dear Anna', 'How big is.', 'Is there a way.', 'Set it to forty and']) assert.ok(waits(t) >= 1400, `${t} ${waits(t)}`);
  for (const t of ['Find three hotels in Lisbon.', 'Make this shorter.', 'Open the first page.', 'When is Easter?', 'Send it to Tom at home.', 'Add milk, eggs and bread.', 'Write to anna.smith@gmail.com.', 'Remind me at four.']) assert.ok(waits(t) <= 800, `${t} ${waits(t)}`);
});

test('what may be all of it is no half sentence', () => {
  for (const t of ['Send it.', 'Show me.', 'Change that.', 'Let me see.']) assert.ok(waits(t) >= 800 && waits(t) <= 1000, `${t} ${waits(t)}`);
  for (const t of ['Send it', 'Turn it.', 'Set it.', 'Make the title.', 'Make the first column.']) assert.ok(waits(t) >= 1500, `${t} ${waits(t)}`);
  for (const t of ['Make the text purple.', 'Make the font Arial.', 'What is this', 'Where is it', 'How much is that.']) assert.ok(waits(t) <= 800, `${t} ${waits(t)}`);
});

test('numbers, letters and lists are waited for between their parts', () => {
  for (const t of ['My number is 079.', 'The code is four eight.', 'My name is spelled S I O.', 'Add milk, eggs.', 'Email maria dot lopez.', 'Set the width to one thousand.']) assert.ok(waits(t) >= 850, `${t} ${waits(t)}`);
  assert.ok(waits('My number is 555 123 4567.') < waits('My number is 555 123.'), 'ten digits are all of it');
});

test('other languages have words that nothing ends with as well', () => {
  for (const t of ['Öffne die.', 'Schreib eine E-Mail an', 'Abre el', 'Busca un vuelo para', 'Je voudrais une lettre pour', 'Cerca una ricetta con']) assert.ok(waits(t) >= 2000, `${t} ${waits(t)}`);
  for (const t of ['Öffne den Browser.', 'Abre el navegador.', 'Ouvre le navigateur.', 'Who is he waiting for?', 'Turn it on.']) assert.ok(waits(t) < 800, `${t} ${waits(t)}`);
});

test('the voice counts: a drawn-out end waits longer, a fallen one less', () => {
  const t = 'Copy the table.';
  assert.ok(waits(t, { sound: FALLS }) < waits(t));
  assert.ok(waits(t, { sound: DRAWN }) >= 1000);
});

test('what can’t be taken back waits a little longer, and a yes may still get its but', () => {
  assert.ok(waits('Delete these files.', { about: { known: 'certain' } }) > waits('Copy these files.', { about: { known: 'certain' } }));
  assert.ok(waits('Yes.', { about: { approval: true } }) > waits('No.', { about: { approval: true } }));
});

test('somebody who stammers, or stops for long, is given the time for it', () => {
  assert.ok(waits('P play some m music.') >= 1200);
  const way = new Stops(), before = way.usual;
  for (let i = 0; i < 12; i++) (way.stopped(1100), way.over());
  assert.ok(way.usual > 900 && way.usual > before, `${way.usual}`);
  assert.ok(waits('Copy the table.', { stops: way.usual }) > 950);
  for (let i = 0; i < 40; i++) way.over();
  assert.equal(way.usual, 0, 'and nobody is made to wait who talks straight on');
});

test('only three numbers are kept of how somebody talks', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-')), 'stops.json'), way = new Stops(file);
  for (let i = 0; i < 5; i++) (way.stopped(900), way.over());
  way.write();
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file, 'utf8'))).sort(), ['long', 'often', 'seen']);
  assert.ok(Math.abs(new Stops(file).usual - way.usual) < 5);
  fs.writeFileSync(file, '{"long":"x"}');
  assert.equal(new Stops(file).seen, 0, 'a broken file is no trouble');
});

test('one short question for what is missing', () => {
  for (const [text, ask] of [['Send it to', 'Send it to whom?'], ['Open the.', 'Open what?'], ['Please remind me to', 'Remind you to do what?'], ['Rename it to...', 'What should it be called?'], ['Send my report to', 'Send your report to whom?'], ['What is the', '']]) assert.equal(missing(text), ask, text);
});

test('the melody: a voice that sinks, one that is held, and next to nothing', async () => {
  const { Melody } = await import('../src/renderer/melody.js');
  /** @param pitch of a time from 0 to 1, in Hz */
  const sung = (pitch, seconds = 1.2) => {
    const m = new Melody();
    let phase = 0;
    for (let b = 0; b < (seconds * 24000) / 768; b++) {
      m.hear(Float32Array.from({ length: 768 }, (_, i) => {
        phase += (2 * Math.PI * pitch((b * 768 + i) / (seconds * 24000))) / 24000;
        return 0.1 * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase));
      }));
    }
    for (let b = 0; b < 8; b++) m.hear(new Float32Array(768));
    return m.end();
  };
  const falls = sung((x) => (x < 0.7 ? 180 + 25 * Math.sin(x * 9) : 180 - 230 * (x - 0.7))), held = sung((x) => (x < 0.6 ? 160 + 60 * Math.sin(x * 20) : 170));
  assert.ok(falls.sinks > 3 && falls.bends < -1, JSON.stringify(falls));
  assert.ok(held.held >= 224 && falls.held < 180, JSON.stringify([held, falls]));
  assert.equal(sung(() => 150, 0.1), null);
});

/** Tenths of a second count in what follows. On a PC so busy that the clock itself came late it is run again; when the clock was right, a failure is one. */
async function punctual(run) {
  for (let i = 1; ; i++) {
    let late = 0, from = Date.now();
    const tick = setInterval(() => ((late = Math.max(late, Date.now() - from - 10)), (from = Date.now())), 10);
    try {
      return await run();
    } catch (e) {
      if (i > 5 || Math.max(late, Date.now() - from - 10) < 40) throw e;
    } finally {
      clearInterval(tick);
    }
  }
}

/** One that hears how it sounded, as from the capture page. */
async function room(t) {
  const b = rig(t);
  await b.talk.start();
  const { talk } = b, hears = [];
  talk.on('hearing', (on) => hears.push(on));
  talk.stops.often = 0;
  const say = (text, { quiet = 256, sound = FALLS } = {}) => {
    talk.speechStart();
    talk.sounded({ quiet, ...sound });
    talk.speechEnd(true);
    talk.onFinal(text);
  };
  return { ...b, say, hears };
}

test('a stop in the middle of a wish: one request, and the bar goes on listening', (t) => punctual(async () => {
  const b = await room(t);
  b.say('Make the first column.');
  await sleep(300);
  assert.equal(b.requests.length, 0);
  assert.equal(b.hears.at(-1), true);
  b.say('A bit wider.', { quiet: 700 });
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.match(b.lastText(), /Make the first column a bit wider/i);
  assert.equal(b.hears.at(-1), false);
}));

test('a harmless command does not wait, and what follows goes on from it without doing it twice', async (t) => {
  const b = await room(t);
  b.apps.list.push({ name: 'Chrome' });
  b.say('Open Chrome.', { quiet: 400 });
  await sleep(40);
  assert.equal(b.log.filter((l) => /chrome/i.test(l)).length, 1);
  b.say('And Spotify.', { quiet: 400 });
  await sleep(60);
  await b.idle();
  assert.deepEqual([/chrome/i, /spotify/i].map((re) => b.log.filter((l) => re.test(l)).length), [1, 1], b.log.join(', '));
});

test('he began too early: the running job hears the whole of it, once', async (t) => {
  const b = await room(t);
  b.script.push({ text: 'click 5 5\n', ms: 200 }, { text: 'done ok\n' });
  b.say('Sort the table on this page.', { quiet: 900 });
  await sleep(40);
  assert.ok(b.agent.running);
  b.say('By price, from the cheapest.', { quiet: 900 });
  await b.idle();
  assert.match(b.lastText(), /In full they said: “Sort the table on this page/);
  assert.match(b.lastText(), /do nothing twice/);
});

test('nothing comes: he asks for what is missing, and the answer completes it', async (t) => {
  const b = await room(t);
  b.say('Send the report to', { quiet: 2100 });
  await sleep(700);
  assert.equal(b.captions.at(-1), 'Send the report to whom?');
  assert.equal(b.requests.length, 0, 'and the model has not had half a sentence');
  b.say('Anna.', { quiet: 900 });
  await b.idle();
  assert.match(b.lastText(), /Send the report to Anna/);
});

test('“show me” is all of it when somebody here has something to show', async (t) => {
  const b = await room(t);
  let shown = 0;
  b.talk.use({ order: 1, match: (text) => (/^show me\W*$/i.test(text) ? { care: 'soon', run: async () => (shown++, { answer: 'There it is.' }) } : null) });
  b.say('Show me'); // a short breath: he waits for more, and none comes
  await sleep(1900);
  b.say('Show me.', { quiet: 700 });
  await b.idle();
  assert.equal(shown, 2);
  assert.ok(!b.captions.some((c) => /Show you what/.test(c)), b.captions.join(' | '));
});

test('“nothing” is no answer to what is missing', async (t) => {
  const { waves } = require('../src/main/talk/missing');
  assert.deepEqual(['Nothing.', 'No.', 'Not now.', 'Anna.', 'No one.'].map(waves), [true, true, true, false, false]);
  const b = await room(t);
  b.say('Search for', { quiet: 2350 });
  await sleep(250);
  assert.equal(b.captions.at(-1), 'Search for what?');
  b.say('Nothing.', { quiet: 900 });
  await b.idle();
  assert.equal(b.captions.at(-1), 'Okay, I’ll leave it.');
  assert.equal(b.requests.length, 0);
});

test('something new instead of the answer is something new', async (t) => {
  const b = await room(t);
  b.say('Search for', { quiet: 2350 });
  await sleep(250);
  assert.equal(b.captions.at(-1), 'Search for what?');
  b.say('Open Spotify.', { quiet: 900 });
  await sleep(60);
  assert.ok(b.log.includes('launch Spotify') || b.log.some((l) => /spotify/i.test(l)));
  assert.ok(!JSON.stringify(b.requests).includes('Search for'));
});

test('“stop” never waits, whatever is waiting', async (t) => {
  const b = await room(t);
  b.say('Send an email to');
  await sleep(30);
  b.say('Stop.');
  await sleep(2500);
  assert.equal(b.requests.length, 0);
  assert.ok(!b.captions.some((c) => /whom/.test(c)));
  assert.equal(b.hears.at(-1), false);
});

test('what somebody else says does not get into a whole request that is waiting', async (t) => {
  const b = await room(t);
  b.say('Find three hotels in Lisbon.');
  await sleep(20);
  b.say('She told me that they were really angry about it.', { quiet: 900 });
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.ok(!/angry/.test(b.lastText()));
});

test('the moment somebody begins again, he does not begin', (t) => punctual(async () => {
  const b = await room(t);
  b.say('Find three hotels in Lisbon.', { quiet: 350 });
  assert.ok(b.talk.held);
  b.talk.stirs();
  await sleep(90);
  assert.equal(b.requests.length, 0);
  b.talk.speechStart();
  await sleep(200);
  assert.equal(b.requests.length, 0);
}));

test('a verb that needs to know what, and a "way to": he waits for the rest', () => {
  for (const t of ['Where did I put.', 'I can’t find.', 'I want to see', 'Let me just change.', 'Could you please replace', 'What is the best way to…']) assert.ok(judge({ text: t }).wait >= 1500, t);
  for (const t of ['What did I find?', 'Which one did you take?', 'I can’t see.', 'What do I need?', 'How do I look.', 'Is there anything I need to know?']) assert.ok(judge({ text: t }).wait < 1000, `${t} ${judge({ text: t }).wait}`);
});

test('something must follow and nothing comes: he asks for just that', () => {
  const ask = (t) => missing(t, { must: judge({ text: t }).must });
  assert.equal(ask('Copy the first three rows and'), 'And what else?');
  assert.equal(ask('Play something by.'), 'By what?');
  assert.match(ask('Change the colour of the'), /^I have “Change the colour of the”/);
  assert.equal(ask('Copy the first three rows.'), '');
});

test('whoever has stopped for long in this sentence gets as much once more; whoever has not is not kept waiting', () => {
  const text = 'Tell me a story about a robot.', plain = judge({ text, about: { resumed: true, paused: 400 } }).wait, slow = judge({ text, about: { resumed: true, paused: 1300 } }).wait;
  assert.ok(slow > plain + 300 && slow <= 1200, `${plain} ${slow}`);
  assert.equal(judge({ text: 'Open Chrome.', about: { resumed: true, paused: 1300, known: 'now' } }).wait, judge({ text: 'Open Chrome.', about: { resumed: true, paused: 400, known: 'now' } }).wait);
});

test('a message of which only the who is there gets the time to look something up, and is joined without a seam', () => {
  const { join } = require('../src/main/listen');
  for (const t of ['Write to Ines that the lesson on Friday...', 'Tell Tom that my flight from Berlin', 'Text mum that the cake for Saturday', 'Reply that our order of last week.', 'Let Ben know that the keys'])
    assert.ok(waits(t) >= 4000, `${t} ${waits(t)}`);
  for (const t of ['Write to Ines that the lesson on Friday is off.', 'Tell him that the key under the mat fits.', 'Tell Nadia that I am late.', 'Say that all is well.', 'Write a mail that the whole team can read.', 'Write me something that the kids in my class understand.', 'Remind me that the train leaves at six.'])
    assert.ok(waits(t) <= 1000, `${t} ${waits(t)}`);
  assert.equal(join('Write to Ines that the lesson on Friday...', '...is moved to Monday.', 3000), 'Write to Ines that the lesson on Friday is moved to Monday.');
  assert.equal(missing('Book a table for tomorrow, no wait', { must: true }), 'What should it be instead?');
});
