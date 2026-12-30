// What Bob knows of himself: every setting and every page of his, by the names people use, and what a sentence about him
// means. Nothing is set here; see self-does.test.js for that.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULTS } = require('../src/main/settings');
const { catalogue, INSIDE } = require('../src/main/self/catalogue');
const { all: places, SECTIONS } = require('../src/main/self/pages');
const { understand } = require('../src/main/self/understand');
const { target } = require('../src/main/self/steps');
const { LOOKS, answerTo, another, patchOf } = require('../src/main/self/looks');

const { list, by } = catalogue();
const settingsPage = fs.readFileSync(path.join(__dirname, '../src/renderer/settings.html'), 'utf8') + fs.readFileSync(path.join(__dirname, '../src/renderer/settings-easier.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../src/renderer/settings-parts.js'), 'utf8');
/** A sentence and what came of it, short enough to compare. */
const short = (r) => (!r ? null : [r.do, ...(r.items || []).map((i) => (typeof i.to === 'object' ? i.e.key : `${i.e.key}${'to' in i ? `=${i.to}` : `${i.by > 0 ? '+' : '-'}${i.deg ? ` ${i.deg}` : ''}`}`)), r.e?.key, r.page?.place, r.name, r.what?.key || r.what, r.to].filter((x) => x !== undefined && x !== '').join(' '));
const are = (table, how) => assert.deepEqual(table.map(([s]) => [s, short(understand(s, how))]), table);

test('nothing that can be set is missing from what he knows about himself', () => {
  const known = new Set([...list.map((e) => e.key), ...Object.keys(INSIDE)]);
  assert.deepEqual(Object.keys(DEFAULTS).filter((k) => !known.has(k)), [], 'say what it is in src/main/self/words.js, or put it into INSIDE when nobody sets it');
  assert.deepEqual(Object.keys(INSIDE).filter((k) => by.has(k)), []);
});

test('each setting has a name, what it does, a value for every state, and words for it', () => {
  for (const e of list) {
    assert.ok(e.name && e.is, e.key);
    assert.match(e.help, /\w/, `${e.key}: nothing says what it does`);
    if (e.kind === 'hand') { assert.ok(e.hand, `${e.key}: he can’t say how it is changed`); continue; }
    for (const v of e.kind === 'switch' ? [true, false] : e.values.length ? e.values.map((x) => x.v) : [e.usual]) {
      for (const said of [e.now(v), e.tells(v)]) assert.match(said, /^[“A-Z$0-9].*[.!?”]$/s, `${e.key} at ${v}: ${said}`);
      assert.ok(e.brief(v) && e.nameOf(v), `${e.key} at ${v}`);
      assert.doesNotMatch([e.now(v), e.tells(v), e.brief(v), String(e.nameOf(v))].join(' '), /undefined|null|NaN|\[object/, e.key);
    }
  }
});

test('the words of the page are the words he uses, and each place he opens is there', () => {
  for (const e of list) {
    const id = /^settings#(.+)$/.exec(e.place || '')?.[1];
    if (id) assert.ok(new RegExp(`id="${id}"|['"]${id}['"]`).test(settingsPage), `${e.key} is to be found at ${id}, which is not on the page`);
  }
  assert.equal(by.get('voice').name, 'How I answer');
  assert.match(settingsPage, />How I answer</);
  assert.deepEqual(by.get('mouse').values.map((v) => v.name), ['Slow', 'Balanced', 'Fast', 'Instant']);
});

const own = (s) => s.replace(/\bmy\b/gi, 'your').replace(/\bI\b/g, 'you').replace(/\byou am\b/g, 'you are').replace(/’/g, '\'');
test('every setting is found by its own name', () => {
  const lost = [];
  for (const e of list) for (const n of new Set([own(e.is), own(e.name)])) {
    for (const s of [`where do I change ${/^your|^what|^how|^telling|\byour?\b/i.test(n) ? '' : 'your '}${n}?`, `show me the setting for ${n}`]) {
      const r = understand(s);
      if (r?.do !== 'where' || r.e !== e) lost.push(`${s} -> ${short(r)}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('every page of his window is opened by its name, however one asks', () => {
  const lost = [], { pages } = places();
  assert.ok(pages.length > 35);
  for (const p of pages) for (const n of [p.title, p.leaf].filter(Boolean)) {
    for (const s of [`open your ${n}`, `open your ${n} page`, `show me the ${n} page`, `go to your ${n}`, `take me to your ${n} page`, `where is your ${n}?`]) {
      const r = understand(s);
      if (r?.do !== 'open' || r.page.page !== p.name) lost.push(`${s} -> ${short(r)}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('pages by ordinary words for them', () => are([
  ['open what you know about me', 'open memory'], ['open your agenda', 'open calendar'], ['show me your costs', 'open coach'], ['open the scam checker page', 'open guard'],
  ['take me to your start page', 'open start'], ['open the page about privacy', 'open privacy'], ['go to your to-do list', 'open tasks'], ['show your release notes', 'open news'],
  ['open the voice settings', 'open settings#s-voice'], ['open your wake word settings', 'open settings#s-wake'], ['open your pointer settings', 'open start#personalize-Working'],
]));
test('each part of the settings has a place on the page', () => {
  for (const id of Object.keys(SECTIONS)) assert.ok(settingsPage.includes(`id="${id}"`), id);
});

test('a wish for one setting', () => are([
  ['go dark', 'set look=dark'], ['make yourself bigger', 'set textSize+'], ['be bigger, darker and slower', 'set textSize+ look=dark voiceSpeed-'], ['make yourself darker and a bit quieter', 'set look=dark voiceVolume- bit'], ['make your text a bit larger', 'set textSize+ bit'], ['make your text much bigger', 'set textSize+ much'],
  ['use a green colour', 'set accent=#5FD9A0'], ['be purple', 'set accent=#B79CFF'], ['talk slower', 'set voiceSpeed-'], ['speak a lot faster', 'set voiceSpeed+ much'],
  ['stop saying what you do', 'set narrate=false'], ['turn off your sounds', 'set sounds=false'], ['stop wobbling', 'set motion=less'],
  ['make your letters easier to read', 'set typeface=easy'], ['move your bar to the left', 'set barAt=0'], ['put the captions at the top', 'set captionPlace=top'],
  ['ask me before every step', 'set approval=always'], ['never ask me before sending', 'set approval=never'], ['raise your spending limit to 5 dollars', 'set budget=5'],
  ['lower your spending limit', 'set budget-'], ['listen for “Hey Bob”', 'set wakeWord=true'], ['start with Windows', 'set launchAtLogin=true'], ['use Firefox for links', 'set browser=firefox'],
  ['make your window solid', 'set window=solid'], ['hide the glow around your pointer', 'set halo=false'], ['keep your history for a month', 'set keepUndo=30'],
  ['be stricter with your work', 'set critic=strict'], ['be a bit less strict with your work', 'set critic=auto'], ['turn off critic mode', 'set critic=off'], ['turn critic mode on', 'set critic=auto'], ['set critic mode to strict', 'set critic=strict'], ['don’t polish your work', 'set critic=off'],
]));
test('several in one sentence', () => are([
  ['dark mode, bigger text and slower voice', 'set look=dark textSize+ voiceSpeed-'], ['go green and turn off your sounds', 'set accent=#5FD9A0 sounds=false'],
  ['make your text bigger, go green and stop narrating', 'set textSize+ accent=#5FD9A0 narrate=false'],
  ['set your spending limit to two dollars and your daily limit to ten', 'set budget=2 easyAfter=10'],
  // Half of it is for somebody else, so all of it is.
  ['go dark and open Word', null], ['make your text bigger and open my email', null],
]));
test('questions about him are answered, and change nothing', () => {
  are([
    ['what are your settings?', 'list'], ['what can I change about you?', 'list'], ['what have I changed about you?', 'mine'], ['what did you change?', 'changed'],
    ['what\'s your voice speed?', 'ask voiceSpeed'], ['are you set to ask before sending?', 'ask approval'], ['how much may you spend?', 'ask budget'], ['which voice are you using?', 'ask voice'],
    ['do you start with Windows?', 'ask launchAtLogin'], ['what does your saver pace do?', 'explain pace'], ['where do I change your voice?', 'where voice'], ['how do I turn on captions?', 'where captions'],
    ['change your pointer', 'alter pointer'], ['reset your look', 'reset look'], ['reset all your settings', 'reset all'], ['reset your voice speed', 'set voiceSpeed=1.1'], ['put your colour back', 'undo accent'],
  ]);
  assert.equal(understand('are you in dark mode?').is, 'dark');
});
test('a wish without a name for it is a look', () => {
  are([
    ['make it look calmer', 'look calm'], ['be more playful', 'look playful'], ['look more professional', 'look serious'], ['dress up for Halloween', 'look halloween'], ['use the ocean theme', 'look ocean'],
    ['make yourself cosy', 'look evening'],
  ]);
  assert.equal(understand('surprise me with a new look').any, true);
  for (const l of Object.values(LOOKS)) {
    const p = patchOf(Object.keys(LOOKS).find((k) => LOOKS[k] === l), {});
    assert.ok(by.get('accent').values.some((v) => v.v === p.accent), `${l.name}: ${p.accent}`);
    for (const [k, v] of Object.entries(p.styleKit)) if (by.get(k)?.values.length) assert.ok(by.get(k).values.some((x) => x.v === v), `${l.name}: ${k} = ${v}`);
    assert.deepEqual(Object.keys(p).filter((k) => !['accent', 'look', 'styleKit'].includes(k)), [], 'text, contrast and movement are nobody’s taste');
  }
  const seen = [];
  for (let i = 0; i < Object.keys(LOOKS).length; i++) seen.push(another(seen));
  assert.equal(new Set(seen).size, seen.length, 'another one is another one, until all have been shown');
});
test('yes and no to a look, however one says it', () => {
  assert.deepEqual(['yes', 'keep it', 'I like it', 'perfect', 'no', 'back', 'put it back', 'I don\'t like it', 'open Chrome'].map((s) => answerTo(s.toLowerCase())), ['keep', 'keep', 'keep', 'keep', 'back', 'back', 'back', 'back', null]);
});

test('it goes on from the sentence before', () => {
  const how = (key, way = 0, more) => ({ last: { e: by.get(key), by: way }, ago: 5000, talking: true, ...more });
  are([['even bigger', 'set textSize+'], ['a bit more', 'set textSize+ bit'], ['that\'s too much', 'set textSize- bit'], ['smaller', 'set textSize-']], how('textSize', 1));
  are([['turn it off', 'set sounds=false'], ['switch it back on', 'set sounds=true']], how('sounds'));
  assert.equal(understand('faster', how('approval')), null, 'how fast has nothing to do with how often he asks');
  assert.equal(understand('even bigger', { ...how('textSize', 1), ago: 200e3 }), null, 'two minutes later it is about something else');
});

test('what is about the PC, a document or somebody else is not about him', () => {
  for (const s of ['make the text bigger', 'turn the volume down', 'dark mode', 'make the video slower', 'make my voice louder in the recording', 'change the font to Arial', 'open settings', 'open the calendar app',
    'turn on dark mode in Word', 'make the picture bigger', 'move the window to the left', 'use a green colour for the chart', 'write a letter with a green heading', 'turn off the sound of the video', 'open the start menu',
    'undo the last change in Word and make the title bigger', 'where is the settings button in Chrome', 'send my settings to Ann', 'what is a budget', 'make a budget for the holiday', 'remind me to change your voice',
    'show me how to change the font', 'speak to Ann about the budget', 'set the limit of the credit card to 500 dollars', 'are there any updates for you', 'show me what you did', 'show my study guides', 'show me what you know about me', 'how much memory do I have',
    'make the background of the slide darker', 'which font is this', 'stop the music', 'change my password', 'delete my account', 'what colour is the sky', 'something for the evening']) {
    assert.equal(short(understand(s)), null, s);
  }
});

test('what is asked and wished for in the words of everyday', () => {
  are([['turn on captions for both of us', 'set captions=both'], ['turn off all your animations', 'set motion=less'], ['talk to me with the windows voice', 'set voice=windows'], ['don’t talk, just write', 'set voice=off'], ['talk to me again', 'set voice=natural'],
    ['give me more time to finish my sentences', 'set patience+'], ['stop interrupting me', 'set patience+'], ['don’t light up the screen edges when you work', 'set edges=false'], ['show temperatures in Fahrenheit', 'set units=f'],
    ['type slower when you type live', 'set liveStyle-'], ['make no mistakes when you type live', 'set liveStyle=careful'], ['you talk too fast and too loud', 'set voiceSpeed- voiceVolume-'], ['your voice is a bit too fast and too quiet', 'set voiceSpeed- voiceVolume+'],
    ['are you always listening?', 'ask doze'], ['which browser do you use for links?', 'ask browser'],
    ['what is the temperature?', null], ['set the temperature to 20 degrees', null], ['are you listening?', null], ['talk to me about the weather again', null]]);
});
test('what is only for their own hands opens the place, and their key goes to no model', () => {
  are([['set your key to sk-abc123', 'hands'], ['my key is sk-proj-12345678', 'hands'], ['sk-proj-1234567890abc', 'hands'], ['use all websites without asking', 'hands'], ['allow all websites', 'hands'], ['remove your spending limit', 'hands'], ['spend as much as you want', 'hands'],
    ['turn off screen privacy', 'set seen=true'], ['go on every site without asking', 'hands'], ['let others see you in screen sharing', 'set seen=true'], ['open all websites', null], ['read every page', null], ['use any site you like for the recipe', null]]);
});
test('his window, his sidebar and what stands in it', () => {
  are([['give your window a green tint', 'set windowColor=#5FD9A0'], ['make your background blue', 'set windowColor=#62BDFF'], ['make the background of your window darker', 'set look=dark'], ['use the split window style', 'set window=split'],
    ['hide your sidebar', 'set iconsOnly=true'], ['use high contrast for yourself', 'set contrast=high'], ['make your buttons bigger', 'set roomy=true'], ['make your captions three lines', 'set captionLines=3'], ['check for updates once a day', 'set updates=true'],
    ['open your menu', 'menu'], ['what’s in your menu?', 'menu'], ['which pages do you have?', 'menu'],
    ['make the window green', null], ['make the background blue', null], ['open the menu', null], ['which pages are important in this document?', null], ['write a poem for yourself', null]]);
  are([['open the menu', 'menu']], { here: true });
  are([['twice as fast', 'set voiceSpeed+'], ['80 percent', 'set voiceSpeed=0.88']], { last: { e: by.get('voiceSpeed'), by: 1 }, ago: 5000 });
});
test('after two at once “that is too big” is about the one that can be too big', () => {
  const lately = [by.get('textSize'), by.get('voiceSpeed')];
  are([['that is too big now', 'set textSize-'], ['too slow', 'set voiceSpeed+'], ['too loud', null], ['a bit more', null]], { lately, ago: 5000 });
});

test('said in a roundabout way it is the same wish', () => {
  are([['can you be a bit bigger please', 'set textSize+ bit'], ['I want you in purple', 'set accent=#B79CFF'], ['now a bit slower when you talk', 'set voiceSpeed- bit'], ['I can’t read your text', 'set textSize+'],
    ['you’re too bright', 'set look=dark'], ['you are much too big', 'set textSize-'], ['your voice should be louder', 'set voiceVolume+'], ['go to spending', 'open coach'], ['where do I put in my key?', 'where secret'],
    // Of the same make, and not about him.
    ['it’s too bright', null], ['I need you in Excel', null], ['I want you in the meeting at 3', null], ['now open Chrome', null], ['change your name', null], ['what is a rewind', null], ['rewind to the start', null], ['mute the sounds', null], ['open the settings for my mouse', null], ['go to the budget tab', null], ['just the first page please', null], ['talk less', null], ['turn on the subtitles', null], ['clear your history', null], ['reset your memory', null], ['minimize this menu', null], ['get larger windows', null], ['be quiet', null]]);
  const then = understand('open your settings and go dark');
  assert.deepEqual([short(then), then.then], ['set look=dark', 'settings']);
  assert.equal(understand('open your settings and tell me a joke'), null, 'the half of it is not enough');
});

test('with his window in front, words without “your” are about him, but not those the PC has as well', () => {
  const here = { here: true };
  are([['make the text bigger', 'set textSize+'], ['open the calendar', 'open calendar'], ['go back', 'step'], ['close this window', 'close'], ['turn up the volume', null], ['turn off the lights', null], ['change the font size to 12', null], ['turn off the computer', null]], here);
});

test('steps are as large as somebody means them, and end where the scale ends', () => {
  const e = by.get('textSize'), step = (now, w) => target(e, now, w, { windows: 100 });
  assert.equal(step(0, { by: 1 }), 115, 'from what Windows has');
  assert.ok(step(100, { by: 1, deg: 'bit' }) < step(100, { by: 1 }) || step(100, { by: 1, deg: 'bit' }) <= 115);
  assert.ok(step(100, { by: 1, deg: 'much' }) > step(100, { by: 1 }));
  assert.equal(step(200, { by: 1 }), 200);
  const b = by.get('budget');
  assert.equal(target(b, 1, { by: -1 }), 0.5);
  assert.ok(target(b, 100, { by: 1 }) <= 100);
});

test('what loosens his care or costs more is marked, the other way is free', () => {
  const risk = (k, was, now) => !!by.get(k).risk(was, now);
  assert.deepEqual([risk('budget', 1, 5), risk('budget', 5, 1), risk('easyAfter', 5, 0), risk('easyAfter', 5, 2), risk('talkLimit', 1, 3), risk('talkLimit', 3, 1)], [true, false, true, false, true, false]);
  assert.deepEqual([risk('approval', 'risky', 'never'), risk('approval', 'never', 'risky'), risk('approval', 'risky', 'always'), risk('approval', 'always', 'risky')], [true, false, false, true]);
  assert.deepEqual([risk('guard', true, false), risk('guard', false, true), risk('seen', false, true), risk('seen', true, false), risk('launchAtLogin', false, true), risk('launchAtLogin', true, false), risk('rewind', false, true), risk('rewind', true, false)],
    [true, false, true, false, true, false, true, false]);
  assert.equal(by.get('secret').kind, 'hand');
  for (const k of ['accent', 'look', 'textSize', 'voiceSpeed', 'narrate', 'sounds', 'window', 'captions']) for (const v of by.get(k).values) assert.ok(!risk(k, by.get(k).usual, v.v), k);
});

test('a voice or a look that is gone since it was chosen is told as such: no error, and never “undefined”', () => {
  for (const e of require('../src/main/self/catalogue').catalogue().list) {
    if (e.kind !== 'one') continue;
    for (const v of [undefined, null, 'one-of-an-older-bob']) {
      const said = e.tells(v);
      assert.ok(said && !/undefined|null/.test(said), `${e.key}: ${said}`);
    }
  }
});
