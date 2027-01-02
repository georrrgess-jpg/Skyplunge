'use strict';
// Every switch of Bob, on and off by a word, with the whole Bob: the setting is what was said, his answer is true, and the
// part that it belongs to does what it says, as if it had been pressed on that part's own page.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { himself, sleep } = require('./self-rig');
const { catalogue } = require('../src/main/self/catalogue');
const { styleOf } = require('../src/renderer/appearance.js');

/** What the windows heard last. Their own pages follow from that, see the tests of the pages. */
const windows = (key) => (b) => b.heard[key];
const kit = (key) => (b) => styleOf(b.heard.styleKit)[key];
/** What the screens are told to do when he has finished something. */
const signal = (b) => b.parts.signals.signal('done', 'x') && [...b.parts.signals.wins.values()][0].queue.findLast(([c]) => c === 'signs:flash')[1];
const page = (name, view, key = 'on') => async (b) => (await b.pages.get(name)[view]())[key];
/**
 * [the setting, what switches it on, what switches it off, whether it is on by what its part does]. Where a part has
 * something of its own to start, to stop or to show, that is what is looked at, and not the setting once more.
 */
const SWITCHES = [
  ['roomy', 'make your buttons bigger', 'turn off your bigger buttons', windows('roomy')],
  ['seen', 'turn on your windows in recordings', 'turn off your windows in recordings', windows('seen')],
  ['narrate', 'tell me what you are doing again', 'stop telling me what you are doing', windows('narrate')],
  ['readAll', 'turn on your reading long answers to the end', 'turn off your reading long answers to the end', windows('readAll')],
  ['flash', 'turn on your light for sounds', 'turn off your light for sounds', (b) => signal(b)?.light],
  ['signalSounds', 'turn on your signal sounds', 'turn off your signal sounds', (b) => signal(b)?.sound],
  ['wakeWord', 'listen for hey bob', 'stop listening for hey bob', (b) => { b.talk.active = false; b.parts.wake.update(); const { ears } = b.parts.wake; b.talk.active = true; b.parts.wake.update(); return ears === 'on'; }],
  ['wakeBare', 'wake up at your bare name', 'don’t wake up at your bare name', (b) => (b.parts.wake.update(), JSON.parse(b.parts.wake.told).bare)],
  ['wakeSound', 'turn on your wake sound', 'turn off your wake sound', windows('wakeSound')],
  ['learning', 'learn from my corrections', 'don’t learn from my corrections', async (b) => {
    b.store.set({ misheard: {}, spellings: {} });
    b.parts.heard.keep('the frombulator', 'the thermostat');
    const kept = Object.keys(b.get('misheard')).length > 0;
    assert.equal(b.told.findLast(([p]) => p === 'learned')?.[1].on ?? true, kept, 'the open page shows it');
    return kept;
  }],
  ['quicker', 'turn on quicker ways', 'turn off quicker ways', async (b) => {
    const on = await page('quicker', 'list')(b);
    assert.equal(b.told.findLast(([p]) => p === 'quicker')?.[1].on ?? true, on, 'the open page shows it');
    return on;
  }],
  ['sayTimes', 'turn on your time estimates', 'turn off your time estimates', async (b) => {
    const { jobs } = b.talk, { kept } = jobs.pace, n = b.captions.length;
    jobs.pace.kept = { files: [60, 62, 64, 61] };
    jobs.aside('Tidy my downloads', { kind: 'pc', work: () => sleep(500).then(() => 'Tidied.') });
    await sleep(700);
    jobs.pace.kept = kept;
    return b.captions.slice(n).some((c) => /I’ll call you/.test(c.text));
  }],
  ['share', 'turn on your sharing the PC on two monitors', 'turn off your sharing the PC on two monitors', (b) => (b.parts.share?.share ? b.parts.share.share.on() : b.get('share') !== false)],
  ['goOn', 'keep going when I take the mouse', 'stop going on when I take the mouse', (b) => b.parts.crew.view().goOn],
  ['suggest', 'turn on your suggestions while I write', 'turn off your suggestions while I write', windows('suggest')],
  ['proof', 'turn on your proofreader', 'turn off your proofreader', windows('proof')],
  ['proofCloud', 'turn on your second look by OpenAI', 'turn off your second look by OpenAI', windows('proofCloud')],
  ['marks', 'turn on your template marks', 'turn off your template marks', windows('marks')],
  ['liveOffer', 'turn on your offering to type live', 'turn off your offering to type live', windows('liveOffer')],
  ['rewriteStrip', 'turn on your choices after a rewrite', 'turn off your choices after a rewrite', windows('rewriteStrip')],
  ['launchAtLogin', 'start with Windows', 'don’t start with Windows', windows('launchAtLogin')],
  ['ring', 'turn on the ring', 'turn off the ring', (b) => b.parts.ring.state().on],
  ['ringSigns', 'show only signs in the ring', 'show the words in the ring', (b) => b.parts.ring.state().signs],
  ['askMenu', 'put yourself in the right-click menu', 'take yourself out of the right-click menu', async (b) => (await b.parts['right-click'].settled(), b.parts['right-click'].status().on)],
  ['updates', 'turn on your looking for updates', 'turn off your looking for updates', (b) => b.parts.updates.view().on],
  ['describe', 'turn on your describing the screen', 'turn off your describing the screen', windows('describe')],
  ['memory', 'turn on your memory', 'turn off your memory', async (b) => {
    const on = await page('memory', 'list')(b);
    assert.equal(b.told.findLast(([p]) => p === 'memory')?.[1].on ?? true, on, 'the open page shows it');
    return on;
  }],
  ['fileSearch', 'turn on your file search', 'turn off your file search', async (b) => {
    const { on } = await b.pages.get('files').view();
    assert.equal(b.told.findLast(([p]) => p === 'files')?.[1].on ?? true, on, 'the open page shows it');
    return on;
  }],
  ['rewind', 'turn on Rewind', 'turn off Rewind', (b) => {
    const { watcher, state } = b.parts.rewind;
    assert.equal(state().on, !!watcher.timer, 'it runs when its page says so, and only then');
    assert.equal(b.told.findLast(([p]) => p === 'rewind')?.[1].on ?? false, state().on, 'the open page shows it');
    return !!watcher.timer;
  }],
  ['studyRemind', 'turn on your study reminder', 'turn off your study reminder', async (b) => {
    await sleep(40);
    const { remind } = b.parts.study.view();
    assert.equal(b.told.findLast(([p]) => p === 'study')?.[1].remind ?? true, remind, 'the open page shows it');
    return remind;
  }],
  ['videoJump', 'turn on your jumping to the place in a video', 'turn off your jumping to the place in a video', async (b) => {
    await sleep(60);
    const { jump } = b.parts.video.inside.view();
    assert.equal(b.told.findLast(([p]) => p === 'video')?.[1].jump ?? true, jump, 'the open page shows it');
    return b.parts.video.inside.core().session.settings().jump === jump && jump;
  }],
  ['videoStills', 'turn on your looking at pictures of a video', 'turn off your looking at pictures of a video', (b) => b.parts.video.inside.core().lesson.allow()],
  ['widgetTimers', 'turn on your timers as widgets', 'turn off your timers as widgets', async (b) => {
    const { list } = b.parts.tasks.inside, timer = () => list.items.find((x) => x.when?.type === 'timer');
    if (!timer()) await b.say('set a timer for 20 minutes');
    return b.parts.widgets.takes(timer().id);
  }],
  ['boardDark', 'turn on your dark drawing board', 'turn off your dark drawing board', (b) => {
    assert.equal(b.sent.findLast((s) => s.channel === 'canvas:look')?.data.dark ?? false, b.board.isDark(), 'the board that is up follows');
    return b.board.isDark();
  }],
  ['singleColor', 'turn on your one colour for all signs', 'turn off your one colour for all signs', kit('singleColor')],
  ['iconsOnly', 'turn on your narrow sidebar', 'turn off your narrow sidebar', kit('iconsOnly')],
  ['recap', 'show recent work on your start page', 'turn off your recent work on Start', kit('recap')],
  ['todayFirst', 'turn on your today above the shortcuts', 'turn off your today above the shortcuts', kit('todayFirst')],
  ['ideas', 'show suggestions on your start page', 'turn off your suggestions on Start', kit('ideas')],
  ['week', 'show your weekly summary', 'turn off your weekly summary', kit('week')],
  ['edges', 'light up the edges of the screen while you work', 'don’t light up the edges of the screen', kit('edges')],
  ['activity', 'turn on your step at the screen edge', 'turn off your step at the screen edge', kit('activity')],
  ['halo', 'turn on your glow around the pointer', 'turn off your glow around the pointer', kit('halo')],
  ['rings', 'turn on your rings at each click', 'turn off your rings at each click', kit('rings')],
  ['follow', 'keep your plan open while you work', 'stop showing the plan while you work', kit('follow')],
  ['sounds', 'turn on your little sounds', 'turn off your little sounds', (b) => b.heard.signalSounds && b.heard.wakeSound],
  ['craftOpen', 'open what you’ve made as soon as it’s ready', 'don’t open what you’ve made by yourself', (b) => b.heard.craftOpen],
  ['claudeCode', 'you may start Claude Code yourself', 'don’t start Claude Code any more', (b) => b.heard.claudeCode],
  ['guard', 'turn on your scam guard', 'turn off your scam guard', (b) => b.parts.guard.enabled()],
];

test('every switch is in the table above', () => {
  assert.deepEqual(catalogue().list.filter((e) => e.kind === 'switch' && !SWITCHES.some(([k]) => k === e.key)).map((e) => e.key), []);
});

test('switched by a word, each part does what it says', async (t) => {
  const b = await himself(t), wrong = [];
  Object.assign(b, { heard: b.store.view(), parts: b.ctx.parts });
  b.settled.push((s) => (b.heard = s));
  for (const [key, on, off, is] of SWITCHES) {
    const e = catalogue().by.get(key), read = () => (key === 'guard' ? b.parts.guard.enabled() : e.keys ? e.keys.some((k) => b.get(k)) : e.kit ? styleOf(b.get('styleKit'))[key] : b.get(key));
    for (const to of read() ? [false, true] : [true, false]) {
      let c = await b.say(to ? on : off);
      if (c.asks) c = await b.answer(true);
      await sleep(1);
      let does;
      try { does = !!(await is(b)); } catch (err) { does = err.message.split('\n')[0]; }
      if (!!read() !== to || does !== to) wrong.push(`${to ? on : off}: the setting is ${read()}, and what it does is ${does} (${c.text})`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('“turn on Rewind” goes on when it was only paused, and off is off', async (t) => {
  const b = await himself(t, { rewind: true }), { watcher, state } = b.ctx.parts.rewind;
  for (const fn of b.settled) fn(b.store.view());
  await b.say('pause Rewind for an hour');
  assert.ok(watcher.paused && state().paused > Date.now());
  assert.match((await b.say('turn on Rewind')).text, /Rewind/);
  assert.deepEqual([watcher.paused, state().paused, b.told.findLast(([p]) => p === 'rewind')[1].paused], [false, 0, 0]);
  assert.match((await b.say('turn off Rewind')).text, /^Rewind is off\./);
  assert.equal(watcher.timer, null);
});

test('a no to Rewind leaves it off, and nothing runs', async (t) => {
  const b = await himself(t);
  assert.match((await b.say('turn on Rewind')).asks, /^Keep the words/);
  assert.match((await b.answer(false)).text, /stays as it was: Rewind off/);
  assert.deepEqual([b.get('rewind'), !!b.ctx.parts.rewind.watcher.timer], [false, false]);
});

test('“keep no history”: what there is goes at once, and not only with the next start', async (t) => {
  const b = await himself(t), { journal } = b.ctx.parts.undo.inside, old = { id: 'old1', at: Date.now() - 3 * 86400e3, text: 'long ago', how: 'instant', steps: [], old: true };
  journal.load();
  journal.jobs.push(old);
  assert.match((await b.say('keep your history for one day')).asks, /What is older goes at once/);
  await b.answer(true);
  assert.equal(b.get('keepUndo'), 1);
  assert.equal(journal.jobs.includes(old), false);
});

test('natural conversation is refused where it can’t be had, however it is asked for', async (t) => {
  const b = await himself(t, { voice: 'windows' });
  assert.match((await b.say('talk naturally and use bigger text')).text, /needs my natural voice/);
  assert.equal(b.get('conversation'), 'quick');
  b.store.set({ voice: 'natural' });
  b.ctx.settings.sessionSaver = true;
  const { changer } = b.ctx.parts.self.inside, e = catalogue().by.get('conversation');
  assert.match((await changer.set([{ e, to: 'natural' }])).left[0].why, /cheapest way today/);
  b.ctx.settings.sessionSaver = false;
  b.ctx.parts.talk.call.denied = true;
  await changer.set([{ e, to: 'natural' }]);
  assert.deepEqual([b.get('conversation'), b.ctx.parts.talk.call.denied], ['natural', false]);
});

test('a ring that is put on somebody is none of his switches', async (t) => {
  const b = await himself(t);
  await b.say('turn off the ring');
  for (const s of ['put a ring on it', 'put a ring on her']) { await b.say(s); assert.equal(b.get('ring'), false, s); }
  await b.say('turn on the ring at the mouse');
  assert.equal(b.get('ring'), true);
});

test('“unmute yourself” brings back the voice that he had, also when it was switched off elsewhere', async (t) => {
  const b = await himself(t, { voice: 'windows' });
  for (const fn of b.settled) fn(b.store.view()); // the parts here were made before that was put in
  await b.say('answer in writing only');
  assert.equal(b.get('voice'), 'off');
  await b.say('unmute yourself');
  assert.equal(b.get('voice'), 'windows', 'and not the one that costs something');
});

test('photo search and face groups need a download, so a word opens their page, and off is off', async (t) => {
  const b = await himself(t), { photos } = b.ctx.parts.photos;
  assert.match((await b.say('turn on photo search')).text, /one download of 179 MB/);
  assert.deepEqual([b.get('photoSearch'), !!photos.loading, !!photos.worker.child], [false, false, false]);
  await b.say('turn on face groups');
  assert.equal(b.get('photoFaces'), false);
  b.store.set({ photoSearch: true, photoFaces: true });
  for (const [word, key] of [['turn off face groups', 'photoFaces'], ['turn off photo search', 'photoSearch']]) {
    assert.match((await b.say(word)).asks, /The photos themselves stay/);
    await b.answer(false);
    assert.equal(b.get(key), true, `${word}, and no`);
    await b.say(word);
    assert.match((await b.answer(true)).text, / off\./);
    assert.equal(b.get(key), false, word);
  }
});
