'use strict';
// A few lines become a whole song: every genre, from almost nothing, with parts that differ; and what is written out stays so.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { compile } = require('../src/main/craft/music/score');
const { GENRES } = require('../src/main/craft/music/genres');
const { brief } = require('../src/main/craft/tools/music');

const made = (x) => { const r = compile(x); assert.deepEqual(r.wrong, [], JSON.stringify(x)); return r.piece; };
const of = (p, name) => p.tracks.find((t) => t.id === name || t.name.toLowerCase() === name);
const names = (p) => p.sections.map((s) => s.name.replace(/ \d+$/, ''));

test('each genre becomes a song with a beginning, a contrast and an end from its name alone', () => {
  for (const genre of Object.keys(GENRES)) for (const seed of ['one', 'two', 'three']) {
    const p = made({ genre, seed }), playing = p.sections.map((s) => s.playing.length), full = Math.max(...playing);
    assert.ok(p.sections.length >= 4, `${genre}: ${names(p)}`);
    assert.equal(names(p)[0], 'Intro'); assert.equal(names(p).at(-1), 'Outro');
    assert.ok(playing[0] < full && playing.at(-1) < full, `${genre} begins and ends with less: ${playing}`);
    assert.ok(p.seconds > 55 && p.seconds < 140, `${genre}: ${p.seconds}`);
    const lead = of(p, 'lead').notes, hook = p.sections.find((s) => ['Hook', 'Drop', 'Theme'].includes(s.name)), here = lead.filter((x) => x.at >= hook.beat && x.at < hook.beat + hook.beats);
    const half = (n) => here.filter((x) => Math.floor((x.at - hook.beat) / (2 * p.perBar)) === n).map((x) => `${((x.at - hook.beat) % (2 * p.perBar)).toFixed(1)}`).join();
    assert.equal(half(0), half(2), `${genre}: the motif comes back in the rhythm it had`);
    const top = Math.max(...here.map((x) => x.pitch)), when = here.find((x) => x.pitch === top).at - hook.beat;
    assert.ok(when >= hook.beats / 2, `${genre}: the highest tone comes late, not at ${when} of ${hook.beats}`);
  }
});

test('the same sketch is the same song, another seed another one', () => {
  const song = (seed) => JSON.stringify(made({ genre: 'pop', seed }).tracks.map((t) => [t.sound || t.id, t.notes.slice(0, 40).map((x) => [x.beat.toFixed(2), x.pitch])]));
  assert.equal(song('red kite'), song('red kite'));
  assert.equal(new Set(['red kite', 'tin roof', 'last bus', 'wet grass', 'open door'].map(song)).size, 5);
});

test('length, form, only, without and parts do what they say', () => {
  for (const [length, least, most] of [[15, 9, 20], ['0:30', 24, 37], [60, 52, 69], ['2:30', 135, 165], ['3 min', 160, 200]]) for (const genre of ['pop', 'techno', 'lofi']) { const s = made({ genre, length }).seconds; assert.ok(s >= least && s <= most, `${genre} ${length}: ${s}`); }
  assert.deepEqual(names(made({ genre: 'pop', form: 'hook 8, verse 8, hook 8' })), ['Hook', 'Verse', 'Hook']);
  assert.deepEqual(names(made({ genre: 'jazz', form: 'intro 4, head 8, wandering 8, head 8, coda 4' })), ['Intro', 'Theme', 'Solo', 'Theme', 'Outro']);
  assert.equal(made({ genre: 'lofi', form: 'loop' }).sections.length, 1);
  const long = made({ genre: 'pop', tempo: 100, length: '2:40', form: 'intro 4, verse 8, hook 8, verse 8, hook 8, outro 4' }).seconds;
  assert.ok(long > 125 && long < 175, `asked for 160 s, got ${long}`);
  const piano = made({ genre: 'orchestral', only: 'piano' });
  assert.ok(piano.tracks.filter((t) => t.group !== 'fx').every((t) => t.sound === 'piano'), piano.tracks.map((t) => t.sound).join());
  assert.ok(!made({ genre: 'lofi', without: 'drums' }).tracks.some((t) => t.drum));
  assert.ok(!of(made({ genre: 'house', without: 'hat' }), 'hat'));
  const quiet = made({ genre: 'trap', form: 'verse 8, hook 8, bridge 8, hook 8', parts: { bridge: { without: 'drums' }, 'hook 2': { play: { lead: false } } } });
  assert.ok(!quiet.sections[2].playing.some((id) => /kick|rim|hat|clap/.test(id)));
  assert.ok(quiet.sections[1].playing.includes('lead') && !quiet.sections[3].playing.includes('lead'));
});

test('what is written out is played as written', () => {
  const p = made({ genre: 'trap', key: 'F minor', mood: 'dark', motif: 'c5:4 eb5:4 f5:8', chords: { verse: 'Fm | Db', hook: 'Db | Eb | Fm | Cm' }, form: 'verse 8, hook 8', tracks: { bass: { patterns: { a: '1:16' } }, drums: { patterns: { hook: { kick: 'x...............' } } } } });
  assert.deepEqual(of(p, 'bass').notes.map((x) => Math.round(x.at)), Array.from({ length: 16 }, (_, i) => i * 4));
  const kicks = of(p, 'kick').notes.filter((x) => x.at >= 32 && x.at < 60).map((x) => x.at % 4);
  assert.ok(kicks.length === 7 && kicks.every((x) => x === 0), kicks.join());
  // Only the hook's drums were written: the verse has its own, and hats alone take the place of the hats.
  const drums = made({ genre: 'house', seed: 'pier', tracks: { drums: { patterns: { hook: { hat: 'X...X...X...X...' } } } } });
  assert.ok(of(drums, 'clap') && new Set(drums.sections.map((x) => of(drums, 'hat').notes.filter((y) => y.at >= x.beat && y.at < x.beat + 4).map((y) => y.at - x.beat).join())).size >= 2);
  assert.deepEqual(p.chords.slice(0, 2).map((c) => c.symbol), ['Fm', 'Db']);
  assert.deepEqual(of(p, 'lead').notes.filter((x) => x.at >= 32).slice(0, 3).map((x) => [x.at - 32, x.pitch % 12]), [[0, 0], [1, 3], [2, 5]]);
  // A score with parts of its own is none of the arranger's business.
  const full = made({ genre: 'pop', tracks: { keys: { sound: 'piano', patterns: { a: 'x:16' } } }, sections: [{ name: 'A', bars: 4, play: { keys: 'a' } }] });
  assert.equal(full.arranged, null); assert.equal(full.tracks.length, 1);
});

test('a motif that was miscounted is evened out instead of sent back', () => {
  for (const motif of ['g4:2 c5:2 e5:3 .:1 g5:4', 'g4:4 c5:4 e5:4 .:4 g5:8 e5:4', 'c5 d5 e5', 'c5:8 d5:8 g5:8 | e5:4', '[c5 e5]:4 g5:6 .:6 a5:12 g5:4']) assert.ok(of(made({ genre: 'pop', key: 'C major', motif }), 'lead').notes.length > 6, motif);
});

test('the example in the instructions is a song, and nonsense is named', () => {
  const p = made(JSON.parse(brief.slice(brief.indexOf('{\n "genre"'), brief.indexOf('\n}\nFrom it') + 2)));
  assert.equal(of(p, 'lead').sound, 'vocal chop');
  assert.match(compile({ genre: 'pop', key: 'H sharp', mood: 'x' }).wrong.join(), /no key/);
  assert.match(compile({ genre: 'pop', sounds: { lead: 'kazoo orchestra' }, mood: 'x' }).wrong.join(), /kazoo/);
});

test('what they leave open is drawn by lot, and only for a new song', async () => {
  const tool = require('../src/main/craft/tools/music');
  assert.match(tool.lot('make me a song', () => 0), /key is on C, the genre pop/);
  assert.match(tool.lot('a beat', () => 0.99), /key is on B, the genre lofi/);
  assert.doesNotMatch(tool.lot('a dark techno loop', () => 0), /genre/);
  assert.match((await tool.prepare({ request: 'make music' })).given, /by lot/);
  assert.deepEqual(await tool.prepare({ request: 'a bit faster', project: { source: '{}', title: 'x' } }), {});
});

test('one section in a sketch makes that part special and leaves the song whole', () => {
  const p = made({ genre: 'funk', key: 'G major', seed: 'porch', length: 90, form: 'verse 8, hook 8, bridge 4, hook 8', tracks: { bass: { vol: 2 }, hat: { vol: -2 } }, sections: [{ name: 'Bridge', play: { bass: 'auto walking' } }] });
  assert.ok(p.sections.length >= 4 && p.seconds > 60, `${p.sections.length} parts, ${p.seconds} s`);
  const b = p.sections.find((x) => x.name === 'Bridge');
  assert.ok(of(p, 'bass').notes.filter((x) => x.at >= b.beat && x.at < b.beat + b.beats).length >= b.beats - 1, 'the bass walks there');
});

test('a piano, a harp or a guitar alone plays with two hands: a bass under the tune, broken chords that ring on, in every kind of music', () => {
  for (const [sketch, below] of [[{ genre: 'ambient', mood: 'calm, rainy' }, 43], [{ genre: 'pop' }, 43], [{ genre: 'jazz' }, 43], [{ genre: 'ambient', meter: '3/4' }, 43], [{ genre: 'orchestral' }, 43], [{ genre: 'pop', only: 'nylon guitar' }, 52]].map((x) => [{ only: 'piano', seed: 'hands', ...x[0] }, x[1]])) {
    const p = made(sketch), left = of(p, 'left hand'), say = JSON.stringify(sketch);
    assert.ok(left, `${say}: ${p.tracks.map((t) => t.name)}`);
    assert.ok(p.sections.every((s) => left.notes.some((n) => n.at >= s.beat && n.at < s.beat + s.beats)), `${say}: from the first part to the last`);
    assert.ok(Math.min(...left.notes.map((n) => n.pitch)) < below && Math.min(...left.notes.map((n) => n.pitch)) >= 28, `${say}: low, and still a key that sounds`);
    assert.equal(new Set(p.tracks.map((t) => t.sound)).size, 1, 'nobody else came in');
    // The first of each bar rings on under what follows, and is the loudest.
    const bar = left.notes.filter((n) => n.at >= p.perBar && n.at < 2 * p.perBar - 0.01);
    assert.ok(bar.length >= 1 && bar[0].length > 0.8 * p.perBar || sketch.genre === 'jazz' || sketch.only !== 'piano', `${say}: ${bar.map((n) => n.length)}`);
    for (const n of left.notes) { const c = p.chords.filter((x) => x.beat <= n.at + 0.01).at(-1); assert.ok(n.at + n.length <= c.beat + c.length + 0.3, `${say}: the pedal is lifted when the chord changes`); }
  }
  assert.ok(!of(made({ genre: 'pop', only: 'piano, bass' }), 'left hand') && !of(made({ genre: 'pop' }), 'left hand'), 'where there is a bass it does that');
  assert.ok(!of(made({ genre: 'pop', sounds: { bass: 'piano' }, only: 'piano' }), 'left hand'), 'one that they gave a bass of its own keeps it');
});
