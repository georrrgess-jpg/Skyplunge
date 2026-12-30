'use strict';
// What Bob knows about music programs: that he sees which one is in front, gets the line for what is asked and no other, and hears no program in everyday talk.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { appOf, mentioned, recipes, extras, advice, PROGRAMS } = require('../src/main/guides');
const { programs } = require('../src/main/know/music');

const page = (title, exe = 'chrome') => ({ title: `${title} - ${exe === 'chrome' ? 'Google Chrome' : 'Mozilla Firefox'}`, exe });
const line = (key, wish) => recipes(key, wish)[0]?.text || '';

test('music programs are recognised by their window', () => {
  const cases = [
    ['FL64', 'beat.flp - FL Studio 2025', 'flstudio'], ['FL', 'FL Studio 20', 'flstudio'], ['', 'beat.flp - FL Studio 21', 'flstudio'],
    ['Ableton Live 12 Suite', 'Night - Ableton Live 12 Suite', 'ableton'], ['Ableton Live 11 Lite', 'Untitled', 'ableton'], ['Ableton Live 10 Standard', 'x', 'ableton'], ['Ableton Live 12 Trial', 'x', 'ableton'],
    ['Ableton Live 12 Beta', 'x', 'ableton'], ['Ableton Live 12 Intro', 'x', 'ableton'], ['', 'Night - Ableton Live 12 Suite', 'ableton'],
    ['lmms', 'song.mmpz - LMMS 1.2.2', 'lmms'], ['reaper', 'song.rpp - REAPER v7.16', 'reaper'], ['Cubase14', 'Cubase Pro Project - song', 'cubase'], ['Studio One', 'Studio One - Song', 'studioone'],
    ['Reason', 'song', 'reason'], ['Serato DJ Pro', 'Serato DJ Pro', 'seratodj'], ['Serato Studio', 'Serato Studio', 'seratostudio'], ['rekordbox', 'rekordbox', 'rekordbox'],
  ];
  for (const [exe, title, key] of cases) assert.equal(appOf({ exe, title }), key, `${exe} | ${title}`);
  for (const title of ['BandLab', 'BandLab - Make Music Online', 'Night Drive | BandLab', 'Night Drive - BandLab', 'BandLab Studio', '(2) BandLab - Feed']) {
    assert.equal(appOf(page(title)), 'bandlab', title);
    assert.equal(appOf(page(title, 'firefox')), 'bandlab', title);
  }
  assert.equal(appOf(page('Soundtrap - Make music online')), 'soundtrap');
  assert.equal(appOf(page('My song - Soundtrap')), 'soundtrap');
});

test('a page about a program is not the program', () => {
  for (const [title, key] of [['How to use BandLab for free - YouTube', 'youtube'], ['BandLab - Wikipedia', 'web'], ['BandLab - Google Search', 'web'], ['10 BandLab alternatives', 'web'], ['BandLab alternatives - The best free studios', 'web'], ['Bandlab tips for beginners - A Blog', 'web'], ['Reason and faith | A Blog', 'web'], ['Soundtrap review - A Blog', 'web']]) assert.equal(appOf(page(title)), key, title);
});

test('they are recognised by name when somebody speaks of them', () => {
  const cases = [['open FL Studio', 'flstudio'], ['open f l studio', 'flstudio'], ['start Fruity Loops', 'flstudio'], ['put it into Ableton', 'ableton'], ['open able ton live', 'ableton'], ['upload it to band lab', 'bandlab'], ['open BandLab', 'bandlab'], ['record this in Soundtrap', 'soundtrap'],
    ['export it from LMMS', 'lmms'], ['open Reaper', 'reaper'], ['add a track in Reaper', 'reaper'], ['open Cubase', 'cubase'], ['open Studio One', 'studioone'], ['open Fender Studio Pro', 'studioone'], ['open Reason', 'reason'], ['quantize the loop in Reason', 'reason'], ['open Serato', 'seratodj'], ['export the beat in Serato Studio', 'seratostudio'], ['open rekordbox', 'rekordbox']];
  for (const [said, key] of cases) assert.deepEqual(mentioned(said).filter((k) => k !== 'web'), [key], said);
});

test('everyday sentences name no music program', () => {
  const own = new Set(programs.map((p) => p.key));
  for (const said of ['what is the live score', 'show me the live stream', 'where do I live', 'is it live', 'the reason why I ask is the price', 'for that reason', 'open the reason for my trip', 'give me one good reason', 'it stands to reason', 'the grim reaper', 'a reaper costume for Halloween', "don't fear the reaper", 'a studio one bedroom flat', 'the studio one street away', 'I want a studio apartment',
    'put the records in a box', 'my band has a lab', 'lead singer of the band', 'the florida studio', 'fill in the form', 'play some music', 'next song', 'mix the dough', 'record a meeting', 'export this as a PDF', 'add a track to my playlist', 'a cube base', 'live 12 years longer', 'open the door', 'reboot the PC', 'within reason, buy the cheapest', 'I live in Berlin']) {
    assert.deepEqual(mentioned(said).filter((k) => own.has(k)), [], said);
  }
});

test('the line for a task comes with that task', () => {
  const cases = [
    ['flstudio', 'quantize the drums', /ctrl\+q/], ['flstudio', 'the notes are out of time', /ctrl\+q/], ['flstudio', 'sidechain the bass to the kick', /Sidechain to this track/], ['flstudio', 'export it as a wav', /ctrl\+r/], ['flstudio', 'export the stems', /Split mixer tracks/],
    ['flstudio', 'turn on the metronome', /ctrl\+m/], ['flstudio', 'record my vocals', /One click recording/], ['flstudio', 'transpose it an octave up', /ctrl\+up/], ['flstudio', 'import this midi file', /one channel per track/], ['flstudio', 'automate the filter', /Create automation clip/], ['flstudio', 'auto-tune my voice', /NewTone/],
    ['flstudio', 'remove the vocals from this song', /Extract stems/], ['flstudio', 'put some EQ on the vocals', /Parametric EQ 2/], ['flstudio', 'set the tempo to 140', /toolbar/],
    ['ableton', 'quantize this clip', /ctrl\+u/], ['ableton', 'export all tracks as stems', /All Individual Tracks/], ['ableton', 'export this as a wav', /ctrl\+shift\+r/], ['ableton', 'export the midi', /Export MIDI Clip/], ['ableton', 'import a midi file', /Import MIDI file/], ['ableton', 'sidechain the pad', /Audio From/], ['ableton', 'turn the metronome on', /: o /],
    ['ableton', 'automate the volume', /\ba shows/], ['ableton', 'change the tempo to 120', /top left/], ['ableton', 'my vst does not show', /Rescan/], ['ableton', 'tune my vocals', /Auto Shift/], ['ableton', 'record my guitar', /Arm/],
    ['bandlab', 'import this midi file', /Import Audio\/MIDI/], ['bandlab', 'export it as mp3', /Mixdown As/], ['bandlab', 'download the stems', /Tracks, WAV/], ['bandlab', 'quantize it', /\bq;/], ['bandlab', 'change the tempo', /40 to 240/], ['bandlab', 'autotune my voice', /AutoPitch/], ['bandlab', 'add a drum track', /Drum Machine/],
    ['lmms', 'export this song', /ctrl\+e/], ['lmms', 'export the stems', /ctrl\+shift\+e/], ['reaper', 'render it', /ctrl\+alt\+r/], ['cubase', 'export the mix as a wav', /Audio Mixdown/], ['studioone', 'export the stems', /Export Stems/], ['reason', 'import a midi file', /Import MIDI File/], ['soundtrap', 'export it', /top right/], ['rekordbox', 'export the playlist to my usb stick', /Export Playlist/],
  ];
  for (const [key, wish, must] of cases) assert.match(line(key, wish), must, `${key}: ${wish}`);
  assert.match(extras('ableton', 'split the clip here').map((m) => m.text).join(' '), /ctrl\+e/);
  assert.match(extras('bandlab', 'how long can a song be').map((m) => m.text).join(' '), /15 minutes/);
});

test('and not with any other', () => {
  for (const p of programs) for (const wish of ['play the song', 'stop', 'what is this window', 'close the window', 'save it', 'who made this', 'compress the folder to a zip file', 'go to the record label page', 'undo that', 'make the window bigger']) {
    assert.deepEqual(recipes(p.key, wish).map((r) => r.text), [], `${p.key}: ${wish}`);
  }
});

test('they are short, each its own, and confirm what others will see', () => {
  for (const p of programs) {
    assert.ok(p.guide.length <= 470, `${p.key}: ${p.guide.length}`);
    for (const [when, text] of [...(p.jobs || []), ...(p.more || [])]) assert.ok(when instanceof RegExp && text.length < 260, `${p.key}: ${text.length} ${text}`);
    assert.equal(PROGRAMS.filter((x) => x.key === p.key).length, 1, p.key);
  }
  for (const key of ['bandlab', 'soundtrap']) assert.match(programs.find((p) => p.key === key).guide, /confirm/);
  const told = advice({ front: { exe: 'FL64', title: 'x - FL Studio 2025' }, texts: 'quantize the hats', wish: 'quantize the hats' });
  assert.deepEqual([told[0].key, told.length], ['flstudio', 2]);
});
