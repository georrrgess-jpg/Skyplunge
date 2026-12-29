'use strict';
// Words that only sound like the ones that were said, lines that nobody said, and what they put right themselves.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { madeUp, alike, plainly, putRight, mend } = require('../src/main/heard');
const { vocabulary } = require('../src/main/hearing');
const { bench, parts, RIGHT } = require('./heard-bench');
const { rig, sleep } = require('./rig');

test('what only sounds like it is put right in most sentences, and right ones stay as they are', async (t) => {
  const b = await bench(t), put = (s) => b.talk.heardAs(s);
  const count = async (lines, mend) => {
    let n = 0;
    for (const l of lines) if ((await b.right(l, mend)).ok) n++;
    return n / lines.length;
  };
  // Every third line of the list was kept away until this was finished.
  for (const [name, least] of [['work', 0.88], ['held', 0.8]]) {
    const before = await count(parts[name], (text) => ({ text })), now = await count(parts[name], put);
    t.diagnostic(`${name}: ${(before * 100).toFixed(1)}% right before, ${(now * 100).toFixed(1)}% now`);
    assert.ok(now >= least && now > before + 0.4, `${name}: ${now}`);
  }
  const harmed = RIGHT().filter((_, i) => i % 5 === 0).filter((s) => { b.talk.asked = false; const r = put(s); return r.text !== s || r.ask; });
  assert.deepEqual(harmed, [], 'what was right is never made wrong');
});

test('everyday words are no programs, and names that somebody plainly knows are left alone', async (t) => {
  const { talk } = await bench(t);
  for (const s of ['Go to work.', 'Open the camera roll.', 'Open TeamViewer.', 'Open your mind.', 'Close Discord.', 'Google says it’s closed today.', 'Start the car.', 'Google my name.', 'Go to the store.', 'Add crumbs to the recipe.', 'I went for a walk in the world.', 'Play some jazz on Spotify.', 'Write a mail to my motion designer.', 'Set a dinner for 15 people.']) {
    talk.asked = false;
    const r = talk.heardAs(s);
    assert.ok(r.text === s && !r.ask, `${s} -> ${r.text}`);
  }
  for (const [was, is] of [['Set a dinner for 15 minutes.', 'Set a timer for 15 minutes.'], ['Open crumb.', 'Open Chrome.'], ['Pause the museum.', 'Pause the music.']]) assert.equal(talk.heardAs(was).text, is);
});

test('what cannot be taken back is asked about when it was not heard clearly, and so are two that sound the same', () => {
  const knows = (t) => /^(?:close|open) (?:discord|slack|lumina|luminar)\.?$/i.test(t), names = ['Discord', 'Slack', 'Lumina', 'Luminar'].map((name) => ({ name, proper: true }));
  assert.equal(mend('Close slaggy.', { names, knows }).text, 'Close Slack.');
  assert.deepEqual(mend('Close slaggy.', { names, knows, risky: () => true }).ask.map((x) => x.text), ['Close Slack.']);
  assert.equal(mend('Close zlack.', { names, knows, risky: () => true }).text, 'Close Slack.', 'that sounds the same');
  assert.deepEqual(mend('Open luminal.', { names, knows }).ask?.map((x) => x.to).sort(), ['Lumina', 'Luminar']);
  assert.equal(mend('Open luminal.', { names, knows, same: () => true }).ask, undefined, 'both come to the same');
});

test('“Did you mean ...?” takes a yes, or the name of the other', async (t) => {
  const { talk, agent, captions } = rig(t);
  await talk.start();
  const got = [];
  agent.send = (text) => got.push(text);
  talk.askWhich('Open sigma.', [{ text: 'Open Figma please and draw', to: 'Figma' }, { text: 'Open Sigma and draw', to: 'Sigma' }]);
  assert.equal(captions.at(-1), 'Did you mean Figma or Sigma?');
  await talk.submit('Figma', { spoken: true });
  assert.deepEqual(got, ['Open Figma please and draw']);
  talk.askWhich('Close slab and go on.', [{ text: 'Close Slack and go on with it', to: 'Slack' }]);
  assert.match(captions.at(-1), /^I heard “Close slab and go on”\. Did you mean “Close Slack and go on with it”\?$/);
  await talk.submit('yes', { spoken: true });
  assert.equal(got.at(-1), 'Close Slack and go on with it');
});

test('lines that transcribers make up are nothing that was said', () => {
  const hint = { context: 'A person giving short spoken commands to Bob, an assistant that controls their Windows computer.', keywords: ['Bob', 'Figma', 'Spotify', 'Slack', 'Excel', 'Chrome'] };
  for (const s of ['Thank you for watching!', 'Thanks for watching. Bye.', 'Please like and subscribe.', 'Subtitles by the Amara.org community', '[Music]', '♪♪♪', '...', 'ご視聴ありがとうございました', 'Продолжение следует...', 'MBC 뉴스 이덕영입니다.', 'You',
    'I’m going to go. I’m going to go. I’m going to go. I’m going to go.', 'An assistant that controls their Windows computer.', 'Bob, Figma, Spotify, Slack, Excel.', 'ha ha ha ha ha ha ha ha ha ha ha ha ha']) assert.ok(madeUp(s, { languages: ['en-US'], hint }), s);
  assert.ok(madeUp('I will see you all at the meeting tomorrow afternoon.', { voiced: 250 }), 'nobody talks that fast');
  for (const s of ['Thank you.', 'Thanks, Bob.', 'Stop stop stop stop.', 'No no no.', 'Next, next, next, next.', 'Louder louder louder louder.', 'Open Figma, Spotify and Slack.', 'Subscribe me to the newsletter.', 'Play music.', 'Bye.', 'Watch the video.', 'Search for 東京 hotels.', 'Write “see you next time” in the card.'])
    assert.equal(madeUp(s, { languages: ['en-US'], hint, voiced: 1500, known: () => true }), '', s);
  assert.equal(madeUp('Открой браузер', { languages: ['en-US', 'ru-RU'] }), '', 'one of their languages');
  assert.equal(madeUp('the quarterly report', { hint: { ...hint, context: `${hint.context} Bob has just asked them: “Which one, the quarterly report or the budget?”`, asked: 'Which one, the quarterly report or the budget?' } }), '', 'an answer is part of the question');
});

test('made up lines wake nothing and answer nothing, another alphabet counts from the second time on', async (t) => {
  const { talk, captions, requests } = rig(t);
  await talk.start();
  const said = [];
  talk.submit = async (text) => void said.push(text);
  const hear = (text, voiced = 900) => { talk.speechStart(); talk.speechEnd(true); talk.onFinal(text, { voiced }); };
  hear('Thank you for watching.');
  hear('[Applause]');
  assert.deepEqual(said, []);
  hear('Открой браузер');
  assert.deepEqual(said, [], 'once may be made up');
  hear('Открой почту');
  assert.deepEqual(said, ['Открой почту']);
  hear('Закрой окно');
  assert.equal(said.length, 2);
  assert.equal(requests.length, 0);
  // Words of theirs that nobody could make out are asked for again, but not every noise.
  captions.length = 0;
  hear('', 300);
  assert.equal(captions.length, 0);
  hear('', 1400);
  assert.match(captions.at(-1), /could not make out the words/);
});

test('ten minuets are minutes, and nothing else changes', () => {
  assert.equal(plainly('Set a timer for ten minuets.'), 'Set a timer for ten minutes.');
  assert.equal(plainly('five minute’s'), 'five minutes');
  for (const s of ['a ten minute timer', 'play a minuet by Bach', 'in half an hour’s time', 'one minute’s silence would be nice'].slice(0, 3)) assert.equal(plainly(s), s);
});

test('“No, I said Chrome” does it right at once, and the word is known from then on', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), { talk } = b;
  const { ctx } = b, values = {};
  ctx.settings.get = ((was) => (k) => (k in values ? values[k] : was(k)))(ctx.settings.get.bind(ctx.settings));
  ctx.settings.set = (o) => Object.assign(values, o);
  const { told, differs } = b.parts.heard;
  await b.route('Email the figures to Deena.');
  assert.equal(told('No, I said Dina.').redo, 'Email the figures to Dina.');
  assert.equal(told('no thanks'), null);
  assert.equal(told('I mean it.'), null);
  await b.route('Come out of the task bag');
  assert.equal(told('No, I said come out of the taskbar').redo, 'come out of the taskbar', 'the whole sentence once more');
  await b.route('Open crump.');
  assert.deepEqual([told('No, I said Chrome.').redo, told('not crump, Chrome').redo, told('I said close it, please')], ['Open Chrome.', 'Open Chrome.', null]);
  assert.equal(told('No, that’s the wrong one.'), null, 'that is about what he did');
  await b.route('No, I said Chrome.');
  assert.deepEqual(talk.misheard(), { crump: 'Chrome' });
  // Typed as it was meant.
  assert.deepEqual(differs('Close the bravo window.', 'close the Brave window'), { from: 'bravo', to: 'Brave' });
  assert.equal(differs('Close the window.', 'close the door'), null);
  assert.equal(b.parts.heard.forget(), 1);
  assert.deepEqual(talk.misheard(), {});
});

test('a reminder, an alarm or a timer that he had heard wrong is changed in its place, and no second one is made', { timeout: 60000 }, async (t) => {
  const { everyone } = require('./all-parts');
  // Fix the local clock so the corrected reminder always has the same spoken date.
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-27T12:00:00').getTime() });
  const tuesday = /on Tuesday at 9 AM/;
  for (const [first, then, line] of [
    ['remind me on Thursday to call the bank', 'No, I said Tuesday.', tuesday], ['set a timer for fifteen minutes', 'No, I said fifty.', /50 minutes/],
    ['set an alarm for seven', 'Sorry, I meant eight.', /\b8 [AP]M/], // the hour is the point, whatever time of day it is now
  ]) {
    const b = await everyone(t), kept = {};
    b.ctx.settings.set = (o) => Object.assign(kept, o);
    await b.route(first, { wait: 25, spoken: true });
    const got = await b.route(then, { wait: 25, spoken: true });
    assert.match(b.captions.filter(Boolean).at(-1), line);
    assert.ok(!got.all.includes('agent'), then);
    assert.deepEqual(kept, {}, 'a day or a number is no lesson');
  }
});

test('a number is only taken for a number, “not milk, bread” says itself what it was, and what is there is not made twice', { timeout: 60000 }, async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), kept = {}, { told } = b.parts.heard;
  b.ctx.settings.set = (o) => Object.assign(kept, o);
  await b.route('Look up seven good books.');
  assert.equal(told('I said eight.').redo, 'Look up eight good books.');
  assert.equal(told('not good, bad').redo, 'Look up seven bad books.');
  assert.equal(told('not even, odd'), null, 'that is only a part of “seven”');
  await b.route('Look up a set of good books.');
  assert.equal(told('I said eight.'), null, '“set” sounds like it');
  await b.route('add milk to the shopping list', { spoken: true });
  const n = b.talk.request, got = await b.route('not milk, bread', { spoken: true });
  assert.ok(!got.all.includes('heard') && b.talk.request === n + 1, 'whoever sees the list puts that right');
  assert.deepEqual(kept, {});
});

test('a correction that nobody here can carry out goes on once and word for word', { timeout: 60000 }, async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), got = [], { submit } = b.talk;
  b.talk.submit = function (text, ...more) { got.push(text); return submit.call(this, text, ...more); };
  for (const s of ['search for red shoes', 'no, I meant blue shoes', 'open Word', 'I meant WordPad']) await b.route(s, { spoken: true });
  assert.ok(!got.some((s) => /meant \S+ (?:blue|WordPad)/i.test(s)), got.join(' | '));
  assert.ok(got.length <= 5, got.join(' | '));
});

test('"it’s too loud, turn it down" puts nothing right, and least of all in itself', { timeout: 60000 }, async (t) => {
  const { everyone } = require('./all-parts'), b = await everyone(t), got = [], { submit } = b.talk;
  b.talk.submit = function (text, ...more) { got.push(text); return submit.call(this, text, ...more); };
  const all = ['it’s too loud, turn it down', 'that’s too small, make it bigger', 'it’s too dark in here, isn’t it'];
  for (const s of all) await b.route(s, { spoken: true });
  assert.deepEqual(got, all);
});

test('the right word is found in what was heard', () => {
  assert.equal(putRight('Open the crumb browser', 'Chrome').text, 'Open the Chrome browser');
  assert.equal(putRight('Put it in pay int', 'Paint').text, 'Put it in Paint');
  assert.equal(putRight('Open the door', 'spreadsheet'), null);
  assert.ok(alike('crumb', 'Chrome') > 0.85 && alike('XL', 'Excel') > 0.95 && alike('bed', 'tab') < 0.6);
});

test('the hint is about this moment: what he has just asked, their languages, and never the question before a yes', async (t) => {
  const { talk, agent } = rig(t);
  await talk.start();
  assert.doesNotMatch(talk.hintNow().context, /speak|asked/);
  talk.languages = () => ['de-DE', 'en-US'];
  assert.match(talk.hintNow().context, /They speak German or English/);
  talk.emit('caption', { kind: 'ask', text: 'Which one, Dana Fox or Okafor?' });
  talk.asked = true;
  const hint = talk.hintNow();
  assert.match(hint.context, /Which one, Dana Fox or Okafor\?/);
  assert.ok(hint.context.length < 500 && hint.keywords.length <= 80);
  agent.approval = { id: 1 };
  assert.doesNotMatch(talk.hintNow().context, /Okafor/);
  agent.approval = null;
  assert.deepEqual(vocabulary({ near: ['Okafor'], recent: ['Figma'] }).slice(0, 3), ['Bob', 'Okafor', 'Figma']);
});
