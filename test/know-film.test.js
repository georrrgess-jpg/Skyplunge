'use strict';
// What Bob knows about Resolve, Audacity, Premiere, After Effects, CapCut, Clipchamp and Descript: whether each line comes with
// the wishes it is for, and stays away from the others, since every line is paid for.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { programs } = require('../src/main/know/film');
const { appOf, mentioned, recipes, advice, PROGRAMS, GUIDES } = require('../src/main/guides');

const KEYS = programs.map((p) => p.key);
const first = (key, wish) => recipes(key, wish)[0]?.text || '';

test('the programs are known by their window', () => {
  for (const [exe, key] of [['Resolve', 'resolve'], ['Audacity', 'audacity'], ['Adobe Premiere Pro', 'premiere'], ['AfterFX', 'aftereffects'], ['CapCut', 'capcut'], ['Clipchamp', 'clipchamp'], ['Descript', 'descript']]) assert.equal(appOf({ title: 'Something', exe }), key, exe);
  for (const [title, key] of [['Beach day - CapCut', 'capcut'], ['My video – Clipchamp', 'clipchamp'], ['Episode 4 | Descript', 'descript'], ['CapCut tutorial for beginners - YouTube', 'youtube'], ['How to cut in Premiere Pro - Blog', 'web']]) assert.equal(appOf({ title: `${title} - Google Chrome`, exe: 'chrome' }), key, title);
  assert.equal(appOf({ title: 'Clipchamp', exe: 'applicationframehost' }), 'clipchamp');
});

test('and by what is said, not by words that only sound like them', () => {
  const said = {
    'open DaVinci Resolve': ['resolve'], 'export this in da vinci resolve': ['resolve'], 'split the clip in resolve': ['resolve'], 'the resolve timeline is empty': ['resolve'], 'remove the noise in audacity': ['audacity'], 'open audacity': ['audacity'],
    'add captions in cap cut': ['capcut'], 'open premiere': ['premiere'], 'make a new sequence in premiere pro': ['premiere'], 'open after effects': ['aftereffects'], 'trim this in clip champ': ['clipchamp'], 'open descript': ['descript'],
    'resolve the merge conflict': [], 'help me resolve this argument': [], 'he had the audacity to laugh': [], 'the film had its premiere in Berlin': [], 'what are the after effects of the vaccine': [], 'who painted it, Leonardo da Vinci': [], 'read the script': [], 'we want to resolve issues quickly': [], 'send the cut to resolve': ['resolve'],
  };
  for (const [text, keys] of Object.entries(said)) assert.deepEqual(mentioned(text).filter((k) => KEYS.includes(k)), keys, text);
});

test('short, with a name in front, and nothing twice', () => {
  assert.equal(new Set(PROGRAMS.map((p) => p.key)).size, PROGRAMS.length);
  const exes = PROGRAMS.flatMap((p) => p.exe || []);
  for (const p of programs) {
    assert.ok(p.guide.length <= 470, `${p.key}: ${p.guide.length}`);
    assert.match(p.guide, /^[\w ]+\. /);
    assert.equal(p.ideas.length, 3);
    for (const idea of p.ideas) assert.ok(idea.length <= 30, idea);
    for (const [when, text] of p.more) assert.ok(when instanceof RegExp && text.length < 300, text);
    for (const [when, text] of p.jobs) assert.ok(when instanceof RegExp && text.length < 260, `${text.length}: ${text}`);
    for (const e of p.exe) assert.equal(exes.filter((x) => x === e).length, 1, e);
    assert.match(GUIDES[p.key] + p.jobs.map((j) => j[1]).join(' '), /confirm/i, p.key);
    for (const [, text] of [...p.more, ...p.jobs]) if (/\bupload|\bsubscri|\bcosts? money|\breplaces? a file|\bexisting file/i.test(text)) assert.match(text, /confirm/i, text);
  }
});

const LINES = {
  resolve: {
    'do I need the paid version for magic mask': /^Only in Studio/, 'import the timeline that you made': /^Import a timeline/, 'open the fcpxml': /^Import a timeline/, 'export the timeline as an xml': /^Hand on/, 'run the script you wrote': /^Script/, 'add subtitles': /^Subtitles/, 'make a vertical version for TikTok': /^Vertical/,
    'my media is offline': /^Media offline/, 'playback is choppy': /^Smooth playback/, 'export it for YouTube': /^Export/, 'render this as mp4': /^Export/, 'lower the music when I talk': /^Music under voice/, 'bring it to -14 LUFS': /^Loudness/,
    'remove the background noise': /^Noise/, 'the voice sounds muffled, use the EQ': /^Voice/, 'stabilise this clip': /^Stabilise/, 'the footage is shaky': /^Stabilise/, 'slow this down to half speed': /^Speed/, 'key out the green screen': /^Green/,
    'add a merge node in fusion': /^Fusion/, 'track her face': /^One part/, 'put a power window on the car': /^One part/, 'use the qualifier on the sky': /^One colour/, 'apply this LUT': /^LUT/, 'match these two shots': /^Match/, 'it looks too dark': /^Colour/,
    'grade this clip': /^Colour/, 'put a title at the start': /^Title/, 'add a cross dissolve': /^Transition/, 'cut out the first two seconds': /^Cut/, 'trim the end': /^Cut/, 'split the clip here': /^Cut/,
  },
  audacity: {
    'open my old project in audacity 4': /^Audacity 4/, 'cut out the long pauses': /^Pauses/, 'remove the noise': /^Noise, in two/, 'there is a hum in the recording': /^Noise, in two/, 'take out the clicks': /^Clicks/, 'make it louder': /^Loudness/, 'normalize to -16 LUFS': /^Loudness/, 'put a compressor on it': /^Even level/,
    'he sounds muffled': /^EQ/, 'put the music under my voice': /^Music under voice/, 'fade out at the end': /^Fade/, 'add a label here': /^Into several/, 'split it into separate songs': /^Into several/, 'export as mp3': /^Export/, 'make it a bit faster': /^Speed/,
    'record my microphone': /^Record/, 'add the intro music file': /^Another file/, 'delete the first ten seconds': /^Cut out/,
  },
  premiere: {
    'import the xml': /^Import a timeline/, 'delete the ums': /^Pauses/, 'add captions': /^Captions/, 'make it 9:16': /^Vertical/, 'the clips are offline': /^Media offline/, 'it stutters': /^Smooth/, 'export for YouTube': /^Export/, 'duck the music': /^Music under/, 'fix the loudness': /^Loudness/,
    'the interview is noisy': /^Noise/, 'stabilize it': /^Stabilise/, 'slow motion please': /^Speed/, 'remove the green screen': /^Green/, 'fix the white balance': /^Colour/, 'add a lower third': /^Title/, 'add a transition': /^Transition/, 'ripple delete this': /^Cut/,
  },
  aftereffects: { 'render this': /^Render/, 'follow the car with the text': /^Follow/, 'key out the green screen': /^Green/, 'animate the logo': /^Animate/, 'make the composition longer': /^Size/, 'add a mask': /^Show only/, 'put a glow on it': /^For all/ },
  capcut: { 'add auto captions': /^Captions/, 'make it vertical': /^Vertical/, 'export it': /^Export/, 'reduce the noise': /^Noise/, 'make the voices the same loudness': /^Loudness/, 'speed it up': /^Speed/, 'swap the green screen': /^Green/, 'use a template': /^Template/, 'put music under it': /^Music/, 'add a title': /^Title/, 'add a transition between them': /^Transition/ },
  clipchamp: { 'add subtitles': /^Captions/, 'remove the silences': /^Pauses/, 'make it a reel': /^Vertical/, 'export it in 1080p': /^Export/, 'there is a lot of background noise': /^Noise/ },
  descript: { 'remove filler words': /^Filler/, 'shorten the pauses': /^Pauses/, 'turn on studio sound': /^Studio Sound/, 'export the mp3': /^Export/ },
};
test('each wish brings the line it needs, and it comes first', () => {
  for (const [key, wishes] of Object.entries(LINES)) for (const [wish, line] of Object.entries(wishes)) assert.match(first(key, wish), line, `${key}: ${wish}`);
});

test('a line that no wish here brings has no reason to be there', () => {
  for (const p of programs) for (const [when, text] of p.jobs) assert.ok(Object.keys(LINES[p.key]).some((w) => when.test(w)), `${p.key}: ${text}`);
});

test('and what is about something else brings none', () => {
  for (const key of KEYS) for (const wish of ['save the project', 'what is this?', 'play it', 'zoom in on the timeline', 'close the window', 'who made this program', 'go back one step', 'open the settings']) assert.equal(first(key, wish), '', `${key}: ${wish}`);
  for (const [key, wish, not] of [['resolve', 'put a title at the start', /^Cut/], ['resolve', 'export the timeline as an xml', /^(?:Export|Import)/], ['resolve', 'open the edit page', /./], ['audacity', 'insert silence here', /^Pauses/], ['premiere', 'cut here', /^Speed/]]) assert.doesNotMatch(first(key, wish), not, wish);
});

test('what is said in the window brings the guide and the line, once', () => {
  const front = { title: 'Beach day - DaVinci Resolve', exe: 'Resolve' }, has = new Set();
  const lines = advice({ front, texts: 'cut out the first two seconds', has });
  assert.deepEqual(lines.map((l) => l.key.split(' ')[0]), ['resolve', 'resolve']);
  lines.forEach((l) => has.add(l.key));
  assert.deepEqual(advice({ front, texts: 'cut out the first two seconds', has }), []);
  assert.match(advice({ front: { title: 'Program Manager', exe: 'explorer' }, texts: 'remove the noise in audacity' }).map((l) => l.text).join('\n'), /Guide\. Audacity.*Get Noise Profile/s);
});
