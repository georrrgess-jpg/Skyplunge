'use strict';
// What is said about a video, in many ways, and what only sounds like it and belongs to somebody else.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { linkIn, read, onList, onWait, onKeep } = require('../src/main/video/phrases');

const about = (text, state) => { const r = read(text, state); return r && r.act; };

test('a video is asked, followed and wound to in many ways', () => {
  const WAYS = {
    follow: ['do what this video does', 'Bob, do what this tutorial shows to my photo harbor.jpg', 'follow along with the video', 'do what https://youtu.be/abc123 shows', 'watch this video and do the same', 'do it like in the video', 'repeat what is shown in this clip', 'learn this from the video', 'please carry out the steps in this tutorial', 'I want you to do what this video does'],
    ask: ['When does she talk about pricing in this video?', 'where in the video does he mention Python', 'in this video, how long does it bake?', 'does the video explain how to export?', 'ask the video what he says about costs'],
    points: ['what are the five main points of this video?', 'give me the key takeaways from this lecture', 'summarize this lecture in 3 points', 'what is this video about?', 'listen to the video'],
    intro: ['skip the introduction', 'skip the intro', 'jump to where it starts'],
    alert: ['tell me when he gets to the settings', 'let me know when she talks about the exam', 'tell me when the video gets to the export', 'tell me as soon as the lecture gets to transformers'],
    goto: ['go to the part where he explains the crop tool', 'jump to the settings in the video'],
    time: ['go to 4:12 in the video'],
  };
  for (const [act, list] of Object.entries(WAYS)) for (const text of list) assert.equal(about(text), act, text);
  assert.equal(read('summarize this lecture in 3 points').n, 3);
  assert.equal(read('go to 1:04:12 in the video').at, 3852);
  assert.equal(read('do what this tutorial shows to my photo harbor.jpg').file, 'my photo harbor.jpg');
});

test('once a video has been talked about, it need not be named again', () => {
  const state = { fresh: true, words: (s) => (/flour|settings/.test(s) ? 1 : 0.2) };
  for (const [text, act] of [['other places?', 'more'], ['Where else?', 'more'], ['the previous one', 'before'], ['what are the five main points?', 'points'], ['how much flour does he use?', 'ask'], ['go to the settings', 'goto'], ['do what he does', 'follow']]) assert.equal(about(text, state), act, text);
  assert.equal(about('how tall is the Eiffel Tower', state), null);
  for (const text of ['listen to the radio', 'listen to me', 'ask Paula what he says about costs', 'watch the video']) assert.equal(about(text, state), null, text);
});

test('what only sounds like it is left to others', () => {
  for (const text of ['pause the video', 'rewind the video a bit', 'play the video in this folder', 'open youtube', 'tell me when the mail comes', 'let me know when she arrives', 'find a video about cats', 'how long is this video?', 'download this video', 'skip this song', 'skip the ad', 'do what I said', 'learn how I do my invoice', 'summarize this page', 'what are the main points of this article?', 'record a video', 'make a video of this', 'send this video to Anna', 'turn on captions in the video', 'what are the three main points of the contract', 'make the video full screen', 'what did he say in his mail?', 'make a tutorial of this', 'what was that video I watched yesterday', 'where is the tutorial I saw last week'])
    assert.equal(about(text), null, text);
});

test('links are read out of a sentence, and nothing else is taken for one', () => {
  assert.equal(linkIn('look at youtu.be/abc123.'), 'https://youtu.be/abc123');
  assert.equal(linkIn('https://user:secret@example.com/x'), '');
  assert.equal(linkIn('the file video.mp4'), '');
});

const STEPS = [{ id: 's1', does: 'menu', words: 'Open the crop window', label: 'Crop', path: ['Image', 'Crop'] }, { id: 's2', does: 'set', words: 'Set the width', label: 'Width' }, { id: 's3', does: 'set', label: 'Warmth', words: 'Warmer' }, { id: 's4', does: 'menu', label: 'Export As', path: ['File', 'Export As'], words: 'Save a copy' }];
test('steps are taken out, put back and set by a word', () => {
  for (const [text, want] of [['start', { act: 'start' }], ['yes, go ahead', { act: 'start' }], ['take out step 3', { act: 'out', ids: ['s3'] }], ['remove steps 2 to 4', { act: 'out', ids: ['s2', 's3', 's4'] }], ['leave out the export', { act: 'out', ids: ['s4'] }], ['without the last one', { act: 'out', ids: ['s4'] }], ['put step 3 back', { act: 'in', ids: ['s3'] }], ['set the warmth to 20', { act: 'value', ids: ['s3'], value: '20' }], ['what is step 3?', null]])
    assert.deepEqual(onList(text, STEPS), want, text);
});
test('a step that waits is answered by a word, and what is kept gets its name', () => {
  for (const [text, kind, want] of [['take his value', 'taste', { kind: 'value', value: '35' }], ['set it to 15 percent', 'taste', { kind: 'value', value: '15%' }], ['next', 'hand', { kind: 'done' }], ['skip it', 'missing', { kind: 'skip' }], ['stop', 'taste', { kind: 'stop' }], ['it’s called Crop to Content now', 'missing', { kind: 'name', name: 'Crop to Content' }], ['yes', 'check', { kind: 'fine' }], ['what does it do?', 'missing', null]])
    assert.deepEqual(onWait(text, { kind, step: { value: '35' } }), want, text);
  assert.deepEqual([onKeep('keep it as a skill'), onKeep('call it web photo'), onKeep('no thanks')], [{ act: 'keep', name: '' }, { act: 'keep', name: 'web photo' }, { act: 'drop' }]);
});
