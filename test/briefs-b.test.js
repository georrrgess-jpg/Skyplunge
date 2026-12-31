'use strict';
// What the model is told by the tools for slides, music, sound, film, cards, LaTeX and notebooks: a fixed text that comes from the
// cache, and chapters that go along only when the wish needs them. See `doing` in ../src/main/parts/craft.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { textTokens } = require('../src/main/sight');

const KEYS = ['slides', 'music', 'audio', 'film', 'cards', 'latex', 'notebook', 'motion'], tool = Object.fromEntries(KEYS.map((k) => [k, require(`../src/main/craft/tools/${k}`)]));
const told = (key, wish) => (tool[key].more || []).filter((m) => m.when.test(wish)).map((m) => m.text);
const LATER = (first) => `make it better\n${first}`; // a project that goes on: the new words, a line break, the first ones

// What the core may cost, and [wish, one word of each chapter that it needs]. A chapter too many is no mistake, so only those that lack are.
const CASES = {
  motion: [1250, [
    ['an explainer video about how vaccines work', ['STAGE']],
    ['make an animated bar chart race of world population', ['RACE']],
    ['make a gif of a bouncing ball', ['STAGE']],
    ['animate my logo', ['STAGE']],
    ['make a birthday greeting for grandma', []],
  ]],
  slides: [2100, [
    ['a presentation about volcanoes', []],
    ['make a deck for our board about the third quarter', []],
    ['a 5 minute talk on bees for my class', ['NOTES']],
    ['slides about solar power with speaker notes for ten minutes', ['NOTES']],
    ['a conference poster about my results on sleep, A1', ['A POSTER']],
    ['a deck for my cafe, use our logo C:\\Pictures\\logo.png', ['THEIR PICTURES']],
    ['an instagram carousel about saving water, every slide as an image', ['THEIR PICTURES']],
    ['a pitch for my start-up, tell me what to say', ['NOTES']],
    ['make slide 3 simpler\na presentation about volcanoes', ['WHEN SOMETHING IS CHANGED']],
  ]],
  music: [1800, [
    ['make a beat', []],
    ['a dark trap beat with 808s', ['trap']],
    ['something to study to', ['lofi']],
    ['calm music for yoga', ['ambient']],
    ['epic music for my film', ['orchestral']],
    ['a sad piano piece', ['orchestral']],
    ['a rap beat like in the 90s', ['boombap', 'trap']],
    ['a swinging tune with walking bass', ['jazz']],
    ['a beat under my vocals.wav', ['THEIR RECORDING']],
    ['turn the melody I hummed into a song', ['THEIR RECORDING']],
    ['make the drums harder\na house track', ['CHANGES', 'house']],
  ]],
  audio: [900, [
    ['remove the noise from my recording', ['CUTTING']],
    ['convert talk.wav to mp3', []],
    ['my voice memo sounds muffled', ['THE NUMBERS OF A VOICE']],
    ['clean up my podcast episode and put music under the intro', ['MUSIC', 'CUTTING', 'CHAPTERS']],
    ['cut out every um', ['CUTTING']],
    ['shorten the interview to ten minutes', ['CUTTING']],
    ['convert all of them to mp3', ['SEVERAL FILES']],
    ['join a.mp3 and b.mp3', ['SEVERAL FILES']],
    ['make an audiobook chapter for ACX', ['DELIVERY', 'CHAPTERS']],
    ['split the lecture by topic', ['CHAPTERS']],
  ]],
  film: [1100, [
    ['make a film from my holiday clips', []],
    ['trim beach.mp4 to the first minute', []],
    ['cut my clips to the song', ['CUTS TO MUSIC']],
    ['make a tiktok from this video', ['A SHORT', 'SPEECH']],
    ['remove the silences from my video', ['SPEECH']],
    ['add subtitles', ['SPEECH']],
    ['a trailer for our school play', ['A TRAILER']],
    ['a time lapse of the sunset', ['TIME LAPSE']],
    ['rough cut for DaVinci Resolve with chapters', ['FOR AN EDITOR']],
    ['sync the two cameras of the interview', ['SEVERAL CAMERAS', 'SPEECH']],
  ]],
  cards: [800, [
    ['Anki cards about the French Revolution', []],
    ['20 Quizlet cards from my biology notes', []],
    ['an Anki deck of Spanish food words', []],
    ['turn chapter 3 into Anki', []],
    ['cloze cards on the Krebs cycle for Anki', []],
    ['add five more on glycolysis\nAnki cards about respiration', ['CHANGES']],
    ['make them shorter\nAnki cards about respiration', ['CHANGES']],
  ]],
  latex: [800, [
    ['a cover letter in LaTeX', []],
    ['my CV in LaTeX', []],
    ['an essay on Goethe in LaTeX with sources', []],
    ['a lab report on the pendulum in LaTeX', ['MATHEMATICS']],
    ['a LaTeX worksheet with ten problems for class 9', ['MATHEMATICS']],
    ['a beamer talk about quantum computers', ['MATHEMATICS']],
    ['a paper with a proof that root two is irrational, in LaTeX', ['MATHEMATICS']],
  ]],
  notebook: [950, [
    ['simulate a pendulum in Python in a Jupyter notebook', []],
    ['a Jupyter notebook that plots a sine wave', []],
    ['analyse penguins.csv', ['THE QUESTION DECIDES']],
    ['do men and women differ in height, in a notebook', ['THE QUESTION DECIDES']],
    ['a notebook that shows whether the new fertilizer helps', ['THE QUESTION DECIDES']],
    ['a t-test on my survey in R', ['THE QUESTION DECIDES', 'R.']],
    ['an R Markdown report on sales.xlsx', ['THE QUESTION DECIDES', 'R.']],
    ['a MATLAB script for a damped spring', ['MATLAB']],
    ['write fit.m for Octave', ['MATLAB']],
  ]],
};

for (const key of KEYS) test(`${key}: a wish brings the chapters that it needs, and a simple one brings none`, () => {
  const [most, wishes] = CASES[key], { brief, more } = tool[key];
  assert.ok(textTokens(brief) <= most, `${textTokens(brief)} tokens`);
  for (const [wish, needs] of wishes) {
    const got = told(key, wish);
    for (const n of needs) assert.ok(got.some((t) => t.startsWith(n) || t.startsWith(`Usual in ${n},`)), `“${wish}” lacks ${n}`);
    if (!needs.length) assert.deepEqual(got.map((t) => t.slice(0, 30)), [], wish);
  }
  for (const m of more) {
    assert.ok(m.when instanceof RegExp && !m.when.global && !m.when.sticky, 'a pattern that remembers where it was finds only every other wish');
    assert.ok(m.text.length > 20 && !brief.includes(m.text), 'said twice');
  }
});

test('the briefs are the same every time and hold nothing of this PC or this day', () => {
  for (const key of KEYS) {
    const file = require.resolve(`../src/main/craft/tools/${key}`), { brief, more } = tool[key], was = Date.now;
    const own = Object.keys(require.cache).filter((f) => f === file || /[\\/]slides[\\/]brief\.js$/.test(f)), kept = own.map((f) => [f, require.cache[f]]);
    for (const f of own) delete require.cache[f];
    Date.now = () => 0;
    try {
      const again = require(file);
      assert.equal(typeof brief, 'string');
      assert.equal(again.brief, brief, key);
      assert.deepEqual(again.more.map((m) => m.text), more.map((m) => m.text), key);
    } finally {
      Date.now = was;
      for (const [f, m] of kept) require.cache[f] = m;
    }
    const all = [brief, ...more.map((m) => m.text)].join('\n');
    assert.ok(!/undefined|\[object|NaN/.test(all), key);
    for (const here of [require('node:os').homedir(), process.cwd(), new Date().toISOString().slice(0, 10)]) assert.ok(!all.includes(here), `${key}: ${here}`);
  }
});

const between = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to));
const MEDIA = { a1: { id: 'a1', name: 'a.wav', seconds: 3600 }, a2: { id: 'a2', name: 'b.wav', seconds: 200 } };

test('the examples in the briefs and in the chapters are what the tools take', () => {
  // slides
  const poster = 'size: a1 upright\n\n== poster\ntitle: Bees find home\nby: A. Bee\nsub: University\nsay: They use the sun.\n# Why\nBees fly far.\n# How\n- We watched them\n# Found\nfigure: 2.1× | faster in the sun\n# Counted\nkind: column\n| Day | Bees\n| Mon | 20\n| Tue | 30\n# So\nPlant more.\nsource: Own data';
  assert.deepEqual(tool.slides.check(poster), []);
  // each layout with nothing more than what the brief says of it
  const lines = [...tool.slides.brief.matchAll(/^== (\w+) {2}(.*)$/gm)].map((m) => m[1]);
  assert.deepEqual([...lines, 'funnel'].sort(), Object.keys(require('../src/main/craft/slides/layouts').LAYOUTS).sort());
  // music
  const sketch = between(tool.music.brief, '{\n', '\nFrom it come'), full = between(tool.music.brief, '\n"tracks": { "drums": { "kit"', '\nThen every pattern');
  assert.deepEqual(tool.music.check(sketch), []);
  const { genre, tempo, key, chords } = JSON.parse(sketch);
  assert.deepEqual(tool.music.check(JSON.stringify({ genre, tempo, key, chords, ...JSON.parse(`{${full}}`) }, null, 1)), []);
  // sound
  const ready = { media: MEDIA, words: { a1: [{ word: 'um', start: 1, end: 2 }] } }, inside = (key, name) => new RegExp(`"${name}": \\[.*?\\](?=[;,. ])`).exec(told(key, 'music chapters resolve captions silence').join('\n'))[0];
  assert.deepEqual(tool.audio.check(between(tool.audio.brief, '{\n', '\nThere are also'), { ready }), []);
  assert.deepEqual(tool.audio.check('{"kind": "voice"}', { ready }), []);
  assert.deepEqual(tool.audio.check(`{"kind": "voice", ${inside('audio', 'music')}, "lead": 4, "tail": 4, ${inside('audio', 'chapters')}, "tags": {"title": "", "artist": "", "album": "", "year": "", "genre": "", "track": "", "comment": ""}}`, { ready }), []);
  // cards
  assert.deepEqual(tool.cards.check(between(tool.cards.brief, 'deck: Biology', '\n- deck: applies').replace(/^S:.*\n/gm, ''), { ready: { notes: '', from: 'general' }, request: 'Anki cards about respiration' }), []);
  // notebook
  assert.deepEqual(tool.notebook.check(between(tool.notebook.brief, '# %% [markdown]\n', '\nA text cell begins'), { ready: { language: 'python' } }), []);
});

test('the example of an edit list is one that the tool takes, chapters and all', () => {
  const clip = (id, kind) => ({ id, kind, name: `${id}.mp4`, seconds: 60, width: 1920, height: 1080, rate: [50, 1], cuts: [], dark: [], blurred: [], still: [], focus: [0.5, 0.5], channels: 2, wav: 'x.wav', music: { sure: 0.9, bpm: 120, beats: Array.from({ length: 100 }, (_, i) => i * 0.5), bars: Array.from({ length: 25 }, (_, i) => i * 2) }, sound: { pauses: [], lufs: -20, snr: 40 } });
  const ready = { media: { c1: clip('c1', 'video'), c2: clip('c2', 'video'), c3: clip('c3', 'audio'), c4: clip('c4', 'audio') }, words: { c3: [{ word: 'Hello', start: 2.2, end: 2.6 }] }, sync: { 'c1 c3': 0 }, wanted: [] };
  const example = between(tool.film.brief, '{\n', '\nThere are also'), extra = told('film', 'music silences captions resolve chapters').join('\n');
  const parts = ['"beat": {"music": "c4", "every": 4}', '"tighten": {"longer": 0.6, "keep": 0.25, "fillers": false, "zoom": true}', '"captions": {"from": "speech", "burn": true}', '"markers": [{"clip": 1, "at": 0, "name": "Intro", "note": "", "colour": "blue"}]', '"for": ["film"]'];
  for (const p of parts) assert.ok(extra.includes(p), p);
  assert.deepEqual(tool.film.check(example, { ready }), []);
  assert.deepEqual(tool.film.check(`{${parts.join(', ')},${example.slice(1)}`, { ready }), []);
});

test('what only a job with notes, sources or data needs is said there, and only there', async () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'briefs-')), file = path.join(dir, 'weights.csv');
  fs.writeFileSync(file, 'group,weight\na,1\na,2\nb,3\nb,4\n');
  try {
    const none = (await tool.notebook.prepare({ ctx: {}, request: 'a Jupyter notebook that simulates a coin', after: [] })).given, some = (await tool.notebook.prepare({ ctx: {}, request: 'analyse weights.csv in a notebook', after: [file] })).given;
    assert.ok(/fixed seed/.test(none) && !/Clean before you count/.test(none));
    assert.ok(/Clean before you count/.test(some) && !/fixed seed/.test(some));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  for (const key of ['notebook', 'latex', 'cards']) assert.ok(!/Clean before you count|refs\.bib|every card gets its S:/i.test(tool[key].brief), key);
  assert.ok(told('cards', LATER('Anki cards about rivers')).length === 1);
});
