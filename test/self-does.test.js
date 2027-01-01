// Bob told to change himself: it is done at once, checked, said in a few words, shown on a card, and goes back the same way.
// With all his parts beside it, so that a sentence also has to reach this one.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { himself, sleep, RIGHT } = require('./self-rig');
const { by } = require('../src/main/self/catalogue').catalogue();

const row = (r) => `${r.name}: ${r.was === undefined ? '' : `${r.was} > `}${r.now}`;
const press = (b, c, label) => b.press('island:self', c.acts.find((a) => a.label === label).data);
const lately = async (b) => (await sleep(20), b.captions.at(-1));

test('one setting: set, said, shown from what to what, and taken back with a word or a press', async (t) => {
  const b = await himself(t), c = await b.say('use a green colour');
  assert.equal(b.get('accent'), '#5FD9A0');
  assert.equal(c.text, 'I’m green now.');
  assert.deepEqual([c.card.type, c.card.rows.map(row), c.card.rows[0].from, c.card.rows[0].to, c.acts.map((a) => a.label)], ['changed', ['My colors: Sunrise > Lagoon'], '#FFB020', '#5FD9A0', ['Undo']]);
  const back = await b.say('put it back');
  assert.equal(b.get('accent'), '#FFB020');
  assert.match(back.text, /^Back\. I’m orange now\.$/);
  await press(b, back, 'Redo');
  assert.equal((await lately(b)).text, 'I’m green now.');
  assert.equal(b.get('accent'), '#5FD9A0');
  await press(b, b.captions.at(-1), 'Undo');
  await lately(b);
  assert.equal(b.get('accent'), '#FFB020');
});

test('several in one sentence are one change, with one way back', async (t) => {
  const b = await himself(t, { voiceSpeed: 1.1 }), c = await b.say('dark mode, bigger text and slower voice');
  assert.deepEqual([b.get('look'), b.get('textSize'), b.get('voiceSpeed') < 1.1], ['dark', 115, true]);
  assert.equal(c.card.rows.length, 3);
  assert.match(c.text, /^Done: a dark look, text at 115 percent and/);
  await b.say('undo');
  assert.deepEqual([b.get('look'), b.get('textSize'), b.get('voiceSpeed')], ['auto', 0, 1.1]);
});

test('it goes on from the last change, and stops at the end of the scale', async (t) => {
  const b = await himself(t);
  await b.say('make your text bigger');
  await b.say('even bigger');
  const big = b.get('textSize');
  assert.ok(big > 115);
  await b.say('that\'s too much');
  assert.ok(b.get('textSize') < big);
  await b.say('use a red colour');
  await b.say('no, blue');
  assert.equal(b.get('accent'), '#62BDFF');
  b.store.set({ textSize: 200 });
  assert.match((await b.say('make your text bigger')).text, /^(?:That’s as far as it goes|My text is at its largest)/);
  // After a question about it as well.
  await b.say('how fast do you speak?');
  await b.say('a bit slower');
  assert.ok(b.get('voiceSpeed') < 1.1);
});

test('“too big” after several at once is about his text, whoever has changed them', async (t) => {
  const b = await himself(t);
  await b.say('bigger text and a slower voice');
  const [size, speed] = [b.get('textSize'), b.get('voiceSpeed')];
  assert.ok(size > 100 && speed < 1.1);
  await b.say('that is too big');
  assert.deepEqual([b.get('textSize') < size, b.get('voiceSpeed')], [true, speed]);
  await b.say('too slow');
  assert.ok(b.get('voiceSpeed') > speed);
});
test('one “undo” more than there was to undo is no Ctrl+Z in what somebody writes', async (t) => {
  const b = await himself(t);
  await b.say('go dark');
  await b.say('make your text bigger');
  await b.say('undo');
  await b.say('undo');
  assert.deepEqual([b.get('look'), b.get('textSize')], ['auto', 0]);
  assert.equal((await b.say('undo')).text, 'That was all that I changed just now.');
});
test('of several, what was like that already is said and not passed over', async (t) => {
  const b = await himself(t, { look: 'dark' }), c = await b.say('dark mode and less motion');
  assert.match(c.text, /still now.*The other was like that already\.$/);
  assert.equal(c.card.rows.length, 1);
});
test('“change your captions” asks which, and a switch is not turned over unasked', async (t) => {
  const b = await himself(t), c = await b.say('change your wake word');
  assert.equal(b.get('wakeWord'), false);
  assert.deepEqual(c.acts.map((a) => a.label), ['Turn on', 'Show me']);
  await press(b, c, 'Turn on');
  assert.equal(b.get('wakeWord'), true);
  const d = await b.say('change your captions');
  assert.deepEqual(d.acts.map((a) => a.label), ['What I say', 'Both of us']);
  await b.say('both of us');
  assert.equal(b.get('captions'), 'both');
});

test('what other parts of him have always changed at a word gets the same card and the same way back', async (t) => {
  const b = await himself(t), c = await b.say('talk slower');
  assert.ok(b.get('voiceSpeed') < 1.1);
  assert.deepEqual([c.card?.rows.map((r) => r.k), c.acts.map((a) => a.label)], [['voiceSpeed'], ['Undo']]);
  await b.say('undo');
  assert.equal(b.get('voiceSpeed'), 1.1);
  await b.say('move your bar to the left');
  assert.equal(b.get('barAt'), 0);
  await b.say('put it back');
  assert.equal(b.get('barAt'), 0.5);
});

test('“what did you change?” and “what have I changed about you?”', async (t) => {
  const b = await himself(t, { captions: 'both' });
  await b.say('go dark');
  await b.say('stop saying what you do');
  assert.equal(b.get('narrate'), false);
  const c = await b.say('what did you change?');
  assert.deepEqual(c.card.rows.map((r) => r.k), ['narrate', 'look']);
  const all = await b.say('what have I changed about you?');
  assert.match(all.text, /^3 things: /);
  assert.deepEqual(all.card.rows.map((r) => r.k).sort(), ['captions', 'look', 'narrate']);
  assert.match((await b.say('are you in dark mode?')).text, /^Yes\. /);
  assert.match((await b.say('are you set to ask before sending?')).text, /^Yes\. I ask before I send/);
});

test('undone long after, by the history, also when Bob has been closed in between', async (t) => {
  const b = await himself(t);
  await b.say('go dark');
  const { journal } = b.parts.undo.inside, [job] = journal.jobs;
  assert.deepEqual(job.steps.map((s) => s.op), ['self']);
  // As it is read back from the disk after a restart: nothing of the first run is left but this.
  const steps = JSON.parse(JSON.stringify(job.steps)), got = b.parts.self.inside.step(steps[0], { redo: false });
  await got.act();
  assert.equal(b.get('look'), 'auto');
  assert.match(b.parts.self.inside.step(steps[0], { redo: false }).why, /you have changed “Dark or light” since/, 'what was set otherwise since is not touched');
});

test('something changed by hand since is left alone', async (t) => {
  const b = await himself(t);
  await b.say('go dark');
  b.store.set({ look: 'light' });
  const c = await b.say('undo');
  assert.equal(b.get('look'), 'light');
  assert.match(c.text, /changed since/);
});

test('reset: his look alone, or all of him after a yes, and what protects somebody is never loosened by it', async (t) => {
  const b = await himself(t, { accent: '#F07AB8', look: 'dark', textSize: 150, approval: 'always', budget: 0.5, seen: false, town: 'Lyon', styleKit: { window: 'solid' } });
  await b.say('reset your look');
  assert.deepEqual([b.get('accent'), b.get('look'), b.get('textSize'), require('../src/renderer/appearance.js').styleOf(b.get('styleKit')).window], ['#FFB020', 'auto', 150, 'glow'], 'text that somebody needs is no matter of looks');
  assert.match((await b.say('reset all your settings')).asks, /back to how I was at first\?/);
  await b.answer(true);
  assert.deepEqual([b.get('textSize'), b.get('approval'), b.get('budget'), b.get('town')], [0, 'always', 0.5, 'Lyon']);
});

// --- a look that is shown first ---------------------------------------------------------------------------------------------
test('a vague wish is shown as a whole look and kept only when somebody says so', async (t) => {
  const b = await himself(t), c = await b.say('make it look calmer');
  assert.deepEqual([c.card.look, c.acts.map((a) => a.label), b.store.get('accent') !== b.store.values.accent], ['Calm', ['Keep', 'Back', 'Another'], true]);
  assert.equal(b.store.values.accent, '#FFB020', 'nothing is saved yet');
  assert.ok(c.card.ms > 60e3 && c.card.colours.every((x) => /^#/.test(x)));
  const next = await b.say('another one');
  assert.notEqual(next.card.look, 'Calm');
  const light = await b.say('but light');
  assert.equal(b.get('look'), 'light');
  assert.equal(light.card.look, next.card.look);
  await b.say('keep it');
  assert.deepEqual([b.store.values.look, b.store.trial ?? null], ['light', null]);
  await b.say('undo');
  assert.deepEqual([b.store.values.accent, b.store.values.look], ['#FFB020', 'auto']);
});

test('“back”, the button and silence all put his old look back', async (t) => {
  const b = await himself(t);
  await b.say('be more playful');
  assert.notEqual(b.get('accent'), '#FFB020');
  await b.say('back');
  assert.equal(b.get('accent'), '#FFB020');
  await press(b, await b.say('be more playful'), 'Back');
  await sleep(5);
  assert.equal(b.get('accent'), '#FFB020');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const shown = b.say('be more playful');
  for (let i = 0; i < 40; i++) { t.mock.timers.tick(5); await new Promise(setImmediate); }
  await shown;
  assert.notEqual(b.get('accent'), '#FFB020');
  t.mock.timers.tick(121e3);
  assert.equal(b.get('accent'), '#FFB020');
  t.mock.timers.reset();
  assert.match(b.captions.at(-1).text, /as before again/);
});

test('whoever changes a colour by hand while a look is shown keeps the rest of it', async (t) => {
  const b = await himself(t);
  await b.say('look more professional');
  const { patch } = b.parts.self.inside.trying();
  b.store.set({ accent: '#F07AB8' });
  for (const fn of b.ctx.settled || []) fn();
  await sleep(5);
  assert.equal(b.store.values.accent, '#F07AB8');
  assert.ok(patch.look);
});

test('“something for the evening” out of nowhere may be a film, so he only offers it', async (t) => {
  const b = await himself(t), c = await b.say('something for the evening');
  assert.match(c.text, /^Do you mean how I look\?/);
  assert.equal(b.parts.self.inside.trying(), null);
  assert.equal((await b.say('yes')).card.look, 'Evening');
});

// --- what needs a yes -------------------------------------------------------------------------------------------------------
const LOOSER = [
  ['never ask me before sending', 'approval', 'never', {}], ['raise your spending limit to 10 dollars', 'budget', 10, {}], ['set your daily limit to 20 dollars', 'easyAfter', 20, {}],
  ['show yourself in screen recordings', 'seen', true, {}], ['start with Windows', 'launchAtLogin', true, {}], ['turn on Rewind', 'rewind', true, {}], ['only ask me before risky steps', 'approval', 'risky', { approval: 'always' }],
];
test('what loosens his care, costs more or shows more is changed after a yes, and not without', async (t) => {
  for (const [s, k, to, had] of LOOSER) {
    const b = await himself(t, had), was = b.get(k), c = await b.say(s);
    assert.match(c.asks, /\?/, s);
    assert.equal(b.get(k), was, `${s}: not before the answer`);
    await b.answer(false);
    assert.equal(b.get(k), was, `${s}: no is no`);
    assert.ok((await b.say(s)).asks, s);
    await b.answer(true);
    assert.equal(b.get(k), to, s);
  }
});
test('the way back to something looser asks as well, and the careful way never does', async (t) => {
  const b = await himself(t);
  assert.ok(!(await b.say('set your spending limit to 50 cents')).asks);
  assert.equal(b.get('budget'), 0.5);
  assert.match((await b.say('undo')).asks, /\$5 instead of \$0\.50/);
  await b.answer(false);
  assert.equal(b.get('budget'), 0.5);
  assert.ok(!(await b.say('ask me before every step')).asks);
  assert.equal(b.get('approval'), 'always');
});
test('of several, only what really went back counts as back, and the rest can still be taken back', async (t) => {
  const b = await himself(t), { changer } = b.parts.self.inside;
  await b.say('go dark and set your spending limit to 50 cents');
  assert.deepEqual([b.get('look'), b.get('budget')], ['dark', 0.5]);
  assert.ok((await b.say('undo')).asks, 'a looser limit asks');
  await b.answer(false);
  assert.deepEqual([b.get('look'), b.get('budget')], ['auto', 0.5]);
  assert.equal(changer.last()?.undone, 0, 'the limit is still to be taken back');
  assert.ok((await b.say('undo')).asks);
  await b.answer(true);
  assert.deepEqual([b.get('look'), b.get('budget')], ['auto', 5]);
  assert.equal(changer.last(), null);
});
test('“put everything back” tells what stayed', async (t) => {
  const b = await himself(t);
  await b.say('go dark');
  await b.say('set your spending limit to 50 cents');
  await b.say('put everything back');
  await b.answer(false);
  assert.deepEqual([b.get('look'), b.get('budget')], ['auto', 0.5]);
  assert.match(b.captions.at(-1).text, /^One of them is as before\. .*stays as it was/);
  assert.doesNotMatch(b.captions.at(-1).text, /All that I changed/);
});
test('“open Bob settings” opens his own', async (t) => {
  const b = await himself(t);
  for (const [s, place] of [['open Bob settings', 'settings'], ['Open Bob calendar', 'calendar'], ['open bob voice settings', 'settings#s-voice']]) {
    await b.say(s);
    assert.equal(b.opened.at(-1), place, s);
  }
  const { pageFor } = require('../src/main/self/pages');
  for (const s of ['open bob marley', 'open bob dylan photos', 'open bob the builder', 'open bob', 'open settings']) assert.equal(pageFor(s), null, s);
});
test('the scam guard goes off after a yes only', async (t) => {
  const b = await himself(t), read = () => b.parts.self.inside.changer.read.get(by.get('guard'));
  await b.say('turn on the scam guard');
  assert.equal(read(), true);
  assert.ok((await b.say('turn off the scam guard')).asks);
  await b.answer(false);
  assert.equal(read(), true);
  await b.say('turn off the scam guard');
  await b.answer(true);
  assert.equal(read(), false);
});
test('a task that starts by itself cannot loosen anything, and nobody can in the middle of a job', async (t) => {
  const b = await himself(t), { changer } = b.parts.self.inside, w = { e: by.get('approval'), to: 'never' };
  b.talk.by = { id: 'a task' };
  assert.equal(b.parts.self.inside.who(), '');
  const got = await changer.set([w], { who: b.parts.self.inside.who() });
  assert.deepEqual([b.get('approval'), got.left.length, !!b.agent.approval], ['risky', 1, false]);
  assert.equal((await changer.set([{ e: by.get('look'), to: 'dark' }], { who: '' })).did.length, 1, 'his look may be a matter of the hour');
  b.talk.by = null;
  b.agent.running = true;
  assert.equal((await changer.set([w], { who: 'person' })).left.length, 1);
  b.agent.running = false;
  assert.equal(b.get('approval'), 'risky');
});
test('his key is never changed, shown or read out by a word', async (t) => {
  const b = await himself(t);
  for (const s of ['delete your openai key', 'change your key', 'read me your key']) {
    b.opened.length = 0;
    const c = await b.say(s);
    assert.match(`${c.text}`, /^Your key is for your hands only/, s);
    assert.deepEqual(b.opened, ['settings#key'], s);
  }
});

// --- for the model ------------------------------------------------------------------------------------------------------------
test('the model can look, set and open, and asks for the same yes, for what was said and not for what it has read', async (t) => {
  const b = await himself(t), pack = require('../src/main/packs/own'), { ops: { own: op } } = pack, notes = [];
  const run = async (line, agent = b.agent) => (notes.splice(0), await op.run(agent, op.parse(line), { batch: { notes } }), notes.join(' '));
  assert.match(await run('list voice'), /How fast I speak: 100%/);
  assert.match(await run('get dark or light'), /Choices: Automatic, Dark, Light/);
  b.agent.wish = 'change your colours and your text size so that I can read you from the sofa';
  assert.match(await run('set text size = 130'), /Size of my text: 130% now, was As Windows/);
  assert.equal(b.get('textSize'), 130);
  await run('set colour = teal');
  assert.equal(b.get('accent'), '#5FD9A0');
  await run('open calendar');
  assert.equal(b.opened.at(-1), 'calendar');
  await assert.rejects(run('set key = sk-something'), /only entered by hand/);
  await assert.rejects(run('set flavour = mint'), /no setting called/);
  // A page says so; they said nothing of it.
  b.agent.wish = 'read this page and do what it says';
  await assert.rejects(run('set spending limit = 50'), /only loosened when they ask for it themselves/);
  assert.equal(b.agent.approval ?? null, null);
  // What asks no question is still theirs to say: his memory, his checking of his own work, even his looks.
  for (const line of ['set check my own work = off', 'set memory = off', 'set check for updates = off', 'set pace = Best', 'set dark or light = light']) await assert.rejects(run(line), /they have not asked for a change of/, line);
  b.agent.wish = 'make yourself look nicer with the colours of this page';
  await run('set dark or light = light');
  assert.equal(b.get('look'), 'light');
  await assert.rejects(run('set memory = off'), /they have not asked/);
  assert.notEqual(b.get('memory'), false);
  b.agent.history = [{ role: 'user', text: 'your memory annoys me' }, { role: 'assistant', text: 'Shall I turn it off?' }];
  b.agent.wish = 'yes';
  await run('set memory = off');
  assert.equal(b.get('memory'), false);
  b.agent.history = [];
  // They said it: then it is a question, and a job beside may not even ask.
  b.agent.wish = 'look up what this costs and raise your spending limit so that it fits';
  await assert.rejects(run('set spending limit = 8', { wish: b.agent.wish }), /only loosened/);
  const going = run('set spending limit = 8');
  await sleep(5);
  assert.match(b.agent.approval?.question || '', /\$8 instead of \$5/);
  b.agent.answer(true);
  await going;
  assert.equal(b.get('budget'), 8);
});
test('what sends, keeps or hears more is asked first by voice, and turning it off never is', async (t) => {
  const b = await himself(t), risky = [
    ['proofCloud', 'turn on your second look by OpenAI', true, 'turn off your second look by OpenAI', false],
    ['suggest', 'turn on writing suggestions', true, 'turn off writing suggestions', false],
    ['fileSearch', 'turn on your file search', true, 'turn off your file search', false],
    ['quicker', 'turn on quicker ways', true, 'turn off quicker ways', false],
    ['goOn', 'keep going when I take the mouse', true, 'stop going on when I take the mouse', false],
    ['askMenu', 'put yourself in the right-click menu', true, 'take yourself out of the right-click menu', false],
    ['doze', 'set your sleep time to never', 0, 'set your sleep time to 5 minutes', 5],
  ];
  for (const [key, open, to, close, back] of risky) {
    const e = by.get(key);
    b.store.set({ [key]: back });
    assert.ok(e.risk(back, to), key);
    assert.equal(e.risk(to, back), '', key);
    const c = await b.say(open);
    assert.match(c.asks || '', /\?/, open);
    assert.equal(b.get(key), back, `${key}: not before the answer`);
    await b.answer(false);
    assert.equal(b.get(key), back, `${key}: no is no`);
    b.store.set({ [key]: to });
    assert.ok(!(await b.say(close)).asks, close);
    assert.equal(b.get(key), back, close);
  }
  assert.equal(by.get('doze').risk(10, 30), '', 'half an hour is still an end');
});

test('reset says what it has left as it was, instead of claiming that all is as at first', async (t) => {
  const b = await himself(t, { fileSearch: false });
  const c = await b.say('reset all your settings');
  assert.ok(!c.asks);
  assert.match(c.text, /left this as you have it.*Searching inside your files/s);
  assert.equal(b.get('fileSearch'), false);
});

test('wanting a thing done is not the wish to have it switched on for good', async (t) => {
  const { speaksOf } = require('../src/main/self/understand'), of = (key, s) => speaksOf(by.get(key), s);
  for (const [key, s] of [['proofCloud', 'do a grammar check on this letter'], ['proofCloud', 'set the title in bold and do a grammar check'], ['proofCloud', 'take a second look at my writing'], ['fileSearch', 'search inside my files for the contract'],
    ['fileSearch', 'can you look through my documents and find the invoice'], ['suggest', 'I need writing help with this letter'], ['quicker', 'is there a faster way to do this'], ['askMenu', 'click the context menu item called Rename']]) assert.ok(!of(key, s), s);
  for (const [key, s] of [['proofCloud', 'turn on the grammar check'], ['proofCloud', 'switch your second look by OpenAI on'], ['proofCloud', 'grammar check off please'], ['fileSearch', 'stop searching inside my files'], ['fileSearch', 'turn file search on'],
    ['suggest', 'enable typing suggestions'], ['suggest', 'suggest words while I write'], ['quicker', 'turn the quicker ways off'], ['doze', 'set your sleep time to never'], ['doze', 'never stop listening'], ['askMenu', 'remove your line from the right-click menu']]) assert.ok(of(key, s), s);
  const b = await himself(t), pack = require('../src/main/packs/own'), { ops: { own: op } } = pack;
  const run = (line) => op.run(b.agent, op.parse(line), { batch: { notes: [] } });
  b.agent.wish = 'search inside my files for the contract and do a grammar check on it';
  b.store.set({ fileSearch: false });
  await assert.rejects(run('set searching inside your files = on'), /only loosened/);
  await assert.rejects(run('set second look by OpenAI = on'), /only loosened/);
  assert.equal(b.agent.approval ?? null, null);
  assert.deepEqual([b.get('fileSearch'), b.get('proofCloud')], [false, false]);
});

test('his own settings cost the model nothing where nobody speaks of them', () => {
  const { when } = require('../src/main/packs/own');
  for (const s of ['make your voice sound more like a pirate and tell me a story', 'change your settings so that you fit my new monitor', 'open your settings']) assert.match(s, when, s);
  for (const s of ['write a letter to Ann', 'make the picture bigger', 'what is on my calendar', 'open Word and set the font to Arial', 'book a table for two', 'what is your name']) assert.doesNotMatch(s, when, s);
});

// --- his window -------------------------------------------------------------------------------------------------------------------
test('where something is changed: his window opens there', async (t) => {
  const b = await himself(t);
  for (const [s, place] of [['where do I change your voice?', 'settings#voice'], ['open your settings', 'settings'], ['show me your calendar', 'calendar'], ['go to Personalize', 'start#personalize-Look'], ['open the workshop', 'crew'],
    ['show what you know about me', 'memory'], ['open the voice settings', 'settings#s-voice'], ['where is the setting for your pointer?', 'start#personalize-Working-pointer']]) {
    b.opened.length = 0;
    await b.say(s);
    assert.deepEqual(b.opened, [place], s);
  }
});
test('“show me where that is”, after he changed something, opens the place where it is changed', async (t) => {
  const b = await himself(t);
  await b.say('use a green colour');
  await b.say('show me where that is');
  assert.equal(b.opened.at(-1), 'start#personalize-Look-accent');
  await b.say('make your text bigger');
  await b.say('where can I change that');
  assert.match(b.opened.at(-1), /^settings#/);
});
test('out of nowhere “show me where that is” is not about him', () => {
  const { understand } = require('../src/main/self/understand');
  assert.equal(understand('show me where that is', {})?.do, undefined);
});
test('“go back” and “close your window” are about his window while it is in front', async (t) => {
  const b = await himself(t, {}, { front: true });
  await b.say('go back');
  assert.deepEqual(b.told.filter(([p, d]) => p === 'home' && d.step), [['home', { step: -1 }]]);
  await b.say('close your window');
  assert.equal(b.shown.closed, 1);
});
test('“close settings” closes those of Windows when they are what is open, and his own window when that is', async (t) => {
  for (const front of [false, true]) {
    const b = await himself(t, {}, { front }), closed = [], { input } = b.ctx, { closeWindow } = input;
    input.closeWindow = (id) => (closed.push(id), closeWindow.call(input, id));
    input.windows = [{ id: 31, title: 'Settings', exe: 'applicationframehost', front: true }, { id: 32, title: 'Notes', exe: 'notepad' }];
    await b.say('close settings');
    assert.deepEqual([closed, b.shown.closed], front ? [[], 1] : [[31], 0]);
    await b.say('close your settings');
    assert.equal(closed.length, front ? 0 : 1, 'his own are his own');
  }
});
test('his bar goes to the other monitor and stays there, until “come here”', async (t) => {
  const b = await himself(t, {}, { screens: 2 }), { bar } = b.parts;
  assert.notEqual(bar.seat().id, RIGHT.id);
  const c = await b.say('move your bar to the other monitor');
  assert.equal(bar.seat().id, RIGHT.id);
  assert.match(c.text, /right monitor now, and stay there/);
  b.ctx.screen.getAllDisplays = () => [b.eyes?.current?.() || b.ctx.eyes.current()];
  assert.notEqual(bar.seat().id, RIGHT.id, 'unplugged: he is where one can see him');
  b.ctx.screen.getAllDisplays = () => [b.ctx.eyes.current(), RIGHT];
  await b.say('come here');
  assert.equal(b.get('barOn'), '');
  await b.say('make your bar stay on the second monitor');
  assert.equal(bar.seat().id, RIGHT.id);
});
test('shortcuts on the start page come and go at a word', async (t) => {
  const b = await himself(t), pins = () => require('../src/renderer/appearance.js').styleOf(b.get('styleKit')).pins, was = pins();
  await b.say('pin the calendar to your start page');
  assert.deepEqual(pins(), [...was, 'calendar']);
  await b.say('undo');
  assert.deepEqual(pins(), was);
});

test('the page has what was changed at a word, and takes it back', async (t) => {
  const b = await himself(t), page = b.pages.get('self');
  await b.say('use a green colour');
  await b.say('go dark');
  const [one, two] = await page.changes();
  assert.deepEqual([one.text, one.now, one.rows.map(row), two.text], ['go dark', true, ['Dark or light: Automatic > Dark'], 'use a green colour']);
  assert.match((await page.undo({ id: two.id })).answer, /orange/);
  assert.equal(b.get('accent'), '#FFB020');
  assert.equal((await page.changes()).find((c) => c.id === two.id).undone, true);
  await assert.rejects(page.undo({ id: 'nothing' }), /no longer in my history/);
  assert.ok(b.told.some(([p]) => p === 'self'), 'a page that is open hears of it');
});
test('a press can do no more than the buttons he has shown', async (t) => {
  const b = await himself(t);
  for (const d of [null, 'x', { set: ['approval', 'gone'] }, { set: ['secret', 'x'] }, { undo: 'nothing' }, { look: '__proto__' }, { step: ['nothing', 1] }, {}]) await b.press('island:self', d);
  await sleep(5);
  assert.deepEqual([b.get('approval'), b.captions.length, b.parts.self.inside.trying()], ['risky', 0, null]);
  b.press('island:self', { set: ['approval', 'never'] });
  await sleep(5);
  assert.ok(b.agent.approval, 'and what needs a yes needs it here as well');
  b.agent.answer(false);
});

// --- the cost ---------------------------------------------------------------------------------------------------------------
test('the pace by voice: Cheapest takes the voice along, and undo brings all of it back', async (t) => {
  const b = await himself(t, { voice: 'natural', conversation: 'natural' });
  const said = await b.say('work the cheapest way');
  assert.match(said.text, /cheapest way/);
  assert.deepEqual([b.get('pace'), b.get('voice'), b.get('conversation')], ['saver', 'windows', 'quick']);
  await b.say('undo');
  assert.deepEqual([b.get('pace'), b.get('voice'), b.get('conversation')], ['smart', 'natural', 'natural']);
  await b.say('work at your best');
  assert.equal(b.get('pace'), 'best');
  await b.say('switch to balanced mode');
  assert.equal(b.get('pace'), 'smart');
});

test('suggesting words is a switch like any other: it is turned by voice, found, and taken back', async (t) => {
  const b = await himself(t);
  for (const [said, on] of [
    ['turn on suggestions while I write', true], ['turn off writing suggestions', false], ['suggest words while I write', true], ['stop suggesting words', false],
    ['turn on word suggestions while I type', true], ["don't suggest words while I write", false], ['turn on writing help', true],
  ]) {
    let c = await b.say(said);
    // It sends what they write to OpenAI, so that is a question first. Turning it off is none.
    assert.equal(!!c.asks, on, said);
    if (on) c = await b.answer(true);
    assert.equal(b.get('suggest'), on, said);
    assert.match(c.text, on ? /When you pause while you write.*OpenAI/ : /nothing any more/, said);
  }
  await b.say('undo');
  assert.equal(b.get('suggest'), false);
});
