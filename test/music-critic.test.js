'use strict';
// The critic for music: each fault is found in a piece that has it, and not in one that hasn't. No sound is needed for it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { measure, rubric, limits, GENRES } = require('../src/main/critic/measures/music');

const GROUP = { kick: 'drums', snare: 'drums', hat: 'drums', bass: 'bass', keys: 'chords', pad: 'chords', lead: 'lead' };
const LOOP = [[5, 'Fm', [0, 3, 7]], [1, 'Dbmaj7', [0, 4, 7, 11]], [8, 'Ab', [0, 4, 7]], [3, 'Eb', [0, 4, 7]]];
/** A decent piece in F minor: intro, hook, verse, a fuller hook with other notes, outro. `change` may spoil it. */
function piece(change = () => {}, plan = [['Intro', 4, 'keys hat'], ['Hook', 8, 'kick snare hat bass keys lead'], ['Verse', 8, 'kick snare hat bass keys'], ['Hook 2', 8, 'kick snare hat bass keys lead pad'], ['Outro', 4, 'keys pad']]) {
  let bar = 0;
  const sections = plan.map(([name, bars, playing]) => { const s = { name, bar, bars, beat: bar * 4, beats: bars * 4, playing: playing.split(' ') }; bar += bars; return s; });
  const chords = Array.from({ length: bar }, (_, b) => { const [root, symbol, pitches] = LOOP[b % 4]; return { beat: b * 4, length: 4, symbol, root, bass: root, pitches }; });
  const tracks = Object.keys(GROUP).map((id) => ({ id, name: { bass: '808', keys: 'Piano' }[id] || id, group: GROUP[id], sound: { bass: '808 bass', keys: 'grand piano' }[id] || id, drum: GROUP[id] === 'drums', program: { keys: 0, pad: 89, lead: 80, bass: 38 }[id] ?? 0, vol: -6, pan: 0, reverb: 0.1, delay: 0, duck: id === 'bass' ? 0.4 : 0, notes: [] }));
  const by = Object.fromEntries(tracks.map((t) => [t.id, t]));
  for (const s of sections) for (let b = s.bar; b < s.bar + s.bars; b++) {
    const c = chords[b], low = c.root > 6 ? c.root - 12 : c.root, put = (id, list) => { if (s.playing.includes(id)) list.forEach(([at, length, pitch], i) => by[id].notes.push({ beat: b * 4 + at, length, pitch, vel: 0.6 + 0.1 * ((i * 7 + b) % 4) })); };
    put('kick', (b % 2 ? [0, 1.75, 2.5] : [0, 0.75, 2.5]).map((at) => [at, 0.25, 36]));
    put('snare', [[2, 0.25, 38]]);
    put('hat', Array.from({ length: b % 8 === 7 ? 16 : 8 }, (_, i) => [i / (b % 8 === 7 ? 4 : 2), 0.1, 42]));
    put('bass', [[0, 1.5, 36 + low], [2.5, 1.5, 36 + low]]);
    put('keys', c.pitches.map((p) => [0, 3.8, 60 + low + p]));
    put('pad', c.pitches.map((p) => [0, 4, 60 + low + p]));
    put('lead', [[[0, 1, 72], [1.5, 0.5, 75], [2, 1, 77], [3, 1, 75]], [[0, 1, 73], [1, 1, 72], [2, 2, 68]], [[0, 1.5, 72], [1.5, 0.5, 75], [2.5, 1, 80]], [[0, 1, 79], [1, 1, 77], [2, 2, 75]]][b % 4]);
  }
  const p = { title: 'Night', genre: 'trap', tempo: 142, meter: [4, 4], perBar: 4, bars: bar, beats: bar * 4, seconds: bar * 240 / 142 + 2, swing: 0, key: { root: 5, mode: 'minor', name: 'F minor', flats: true, scale: [0, 2, 3, 5, 7, 8, 10] }, sections, chords, tracks };
  change(p, by);
  return p;
}
const BANDS = { sub: -4, bass: -3.5, lowmid: -10, mid: -12, highmid: -16, high: -22, air: -28 };
const heard = (more = {}) => ({ seconds: 56, lufs: -9, shortTerm: -8, momentary: -7, lra: 5, truePeak: -1, peak: -1.1, rms: -11, crest: 10, clipped: 0, dc: 0, correlation: 0.8, width: { all: -12, low: -40 }, tilt: -5, centroid: 2000, silence: [], curve: [], ...more, bands: { ...BANDS, ...more.bands } });
const stem = (id, lufs, bands = {}) => ({ id, group: GROUP[id], sound: id, lufs, peak: -6, bands: { sub: -60, bass: -30, lowmid: -6, mid: -3, highmid: -8, high: -20, air: -40, ...bands } });
const find = (made, request = '') => measure({ request, made, source: '' });
const says = (list, pattern, grave) => { const f = list.find((x) => pattern.test(x.what)); assert.ok(f, `${pattern} is missing in: ${list.map((x) => x.what).join(' / ') || 'nothing'}`); assert.ok(f.fix, 'with a way to mend it'); if (grave !== undefined) assert.equal(f.grave, grave, f.what); };
const silent = (list, pattern) => assert.ok(!list.some((x) => pattern.test(x.what)), `${pattern} should not be in: ${list.map((x) => x.what).join(' / ')}`);

test('a decent piece is left alone, and missing pieces of knowledge do no harm', () => {
  assert.deepEqual(find({ piece: piece(), heard: heard(), stems: ['kick', 'bass', 'keys', 'lead'].map((id) => stem(id, -16)) }, 'a dark trap beat with piano, 142 BPM in F minor, no guitar, about 55 seconds'), []);
  for (const made of [undefined, null, {}, { piece: null }, { heard: {} }, { piece: {} }, { piece: { tracks: [] } }, { stems: [] }, { piece: { tracks: [{ id: 'x', notes: [] }] } }]) assert.ok(Array.isArray(measure({ request: 'x', made })));
  assert.ok(rubric.length < 900);
  assert.equal(limits('Lo-Fi hip hop').key, 'lofi'); assert.equal(limits('drum and bass').key, 'dnb'); assert.equal(limits('polka').key, 'default');
  for (const g of Object.keys(GENRES)) assert.ok(limits(g).loud[0] < limits(g).loud[1]);
});

test('the sound of the mix', () => {
  const clean = heard();
  for (const [pattern, more, grave] of [
    [/clips/, { truePeak: 0.6, clipped: 400 }, true], [/crackle/, { truePeak: -0.3 }, false], [/too quiet/, { lufs: -16, truePeak: -8 }, false], [/too quiet/, { lufs: -24, truePeak: -8 }, true], [/pressed too hard/, { lufs: -3 }, true],
    [/muddy/, { bands: { lowmid: -5, mid: -14, highmid: -20 } }], [/harsh/, { bands: { highmid: -9, mid: -13, lowmid: -14 } }], [/dull/, { bands: { highmid: -40, high: -50, air: -60 } }], [/below 60 Hz/, { bands: { sub: -18, bass: -1 } }], [/thin/, { bands: { sub: -20, bass: -12, lowmid: -4, mid: -4 } }],
    [/buries/, { bands: { sub: -1, bass: -7, lowmid: -25, mid: -25, highmid: -28 } }], [/not in the middle/, { width: { all: -6, low: -4 } }], [/against each other/, { correlation: -0.4 }, true], [/seconds of silence/, { silence: [{ from: 0, to: 2, length: 2, where: 'start' }] }], [/silent/, { lufs: -120 }, true],
  ]) { says(find({ piece: piece(), heard: heard(more) }), pattern, grave); silent(find({ piece: piece(), heard: clean }), pattern); }
  // What is a fault in trap is none in quiet music.
  const calm = heard({ lufs: -18, truePeak: -5, bands: { sub: -20, bass: -8, lowmid: -3, mid: -6, highmid: -20 } });
  assert.ok(find({ heard: calm, piece: piece() }).length >= 2);
  silent(find({ heard: calm, piece: piece((p) => { p.genre = 'ambient'; }) }), /quiet|thin|60 Hz|muddy/);
});

test('tracks that nobody can hear', () => {
  const all = [stem('kick', -14), stem('keys', -15), stem('lead', -17)];
  says(find({ piece: piece(), heard: heard(), stems: [...all.slice(0, 2), stem('lead', -48)] }), /lead .*hardly be heard/, true);
  silent(find({ piece: piece(), heard: heard(), stems: all }), /hardly|covers/);
  silent(find({ piece: piece(), heard: heard(), stems: [...all, stem('hat', -40)] }), /hardly/);
  const near = (p, by) => by.lead.notes.forEach((n) => { n.pitch -= 12; });
  says(find({ piece: piece(near), heard: heard(), stems: [stem('keys', -12), stem('lead', -22)] }), /Piano covers lead/);
  silent(find({ piece: piece(near), heard: heard(), stems: [stem('keys', -12), stem('lead', -14)] }), /covers/);
});

test('wrong notes', () => {
  says(find({ piece: piece((p, by) => by.lead.notes.forEach((n, i) => { if (i % 5 === 0) { n.pitch = 78; n.length = 2; } })) }), /lead plays notes outside F minor.*Gb in bar/, true);
  silent(find({ piece: piece((p, by) => by.lead.notes.forEach((n, i) => { if (i % 5 === 1) { n.pitch = 78; n.length = 0.25; } })) }), /outside/); // in passing
  silent(find({ piece: piece((p, by) => { for (const c of p.chords) if (c.symbol === 'Eb') Object.assign(c, { symbol: 'C', root: 0, bass: 0 }); by.keys.notes.filter((n) => n.beat % 16 === 12).forEach((n) => { n.pitch = 64; }); }) }), /outside/); // the chord explains it
  says(find({ piece: piece((p, by) => by.lead.notes.forEach((n) => { if (n.beat % 8 === 0) { n.pitch = 73; n.length = 3; } })) }), /half step above.*Db over Fm/);
  says(find({ piece: piece((p, by) => by.bass.notes.forEach((n) => { n.pitch += 7; })) }), /not on the root/, true);
  silent(find({ piece: piece((p, by) => by.bass.notes.forEach((n) => { n.pitch = 29; })) }), /not on the root/); // one held note is meant
  says(find({ piece: piece((p, by) => by.bass.notes.forEach((n) => { n.pitch += 36; })) }), /too high for a bass/, true);
  says(find({ piece: piece((p, by) => by.keys.notes.forEach((n) => { n.pitch -= 24; })) }), /close chords below C3/);
  says(find({ piece: piece((p, by) => by.lead.notes.forEach((n) => { n.pitch -= 36; })) }), /very low for a melody/);
});

test('layout: holes, repetition, contrast', () => {
  const cut = (from, to) => (p) => p.tracks.forEach((t) => { t.notes = t.notes.filter((n) => n.beat < from * 4 || n.beat >= to * 4); });
  says(find({ piece: piece(cut(12, 15)) }), /Nothing at all plays in bars 13, 14, 15/, true);
  says(find({ piece: piece(cut(0, 2)) }), /first 2 bars are empty/, true);
  says(find({ piece: piece(cut(28, 32)) }), /last 4 bars are empty/);
  says(find({ piece: piece((p, by) => { by.pad.notes = []; }) }), /pad never plays/);
  const FULL = 'kick snare hat bass keys lead', twice = piece(undefined, [['Intro', 4, 'keys'], ['Hook', 8, FULL], ['Hook again', 8, FULL], ['Outro', 4, 'keys']]);
  says(find({ piece: twice }), /“Hook again” plays exactly what “Hook”/);
  silent(find({ piece: twice }, 'a loop for my video'), /exactly/);
  says(find({ piece: piece(undefined, [['Intro', 4, 'keys'], ['Verse', 24, 'kick snare bass keys'], ['Outro', 4, 'keys lead']]) }), /Nothing changes for 24 bars, from bar 5/);
  silent(find({ piece: piece(undefined, [['Intro', 4, 'keys'], ['Verse', 12, 'kick snare bass keys'], ['Outro', 4, 'keys lead']]) }), /Nothing changes/);
  says(find({ piece: piece((p, by) => { by.lead.notes = Array.from({ length: 16 }, (_, b) => [0, 1, 2].map((i) => ({ beat: 16 + b * 4 + i, length: 0.5, pitch: 72 + i * 3 % 8, vel: 0.6 + i / 10 }))).flat(); }) }), /repeats one single bar 16 times/);
  says(find({ piece: piece(undefined, [['A', 8, FULL], ['B', 8, FULL], ['C', 8, FULL]]) }), /from the first bar to the last/, true);
  says(find({ piece: piece(undefined, [['A', 24, 'kick keys']]) }), /no parts/);
  says(find({ piece: piece(undefined, [['Hook', 8, FULL], ['Verse', 8, 'keys bass kick'], ['Hook', 8, FULL]]) }), /without an intro/);
  says(find({ piece: piece(undefined, [['Hook', 8, FULL], ['Verse', 8, 'keys bass kick'], ['Hook', 8, FULL]]) }), /just stops/);
  silent(find({ piece: piece() }), /intro|stops|contrast|parts|changes|exactly/);
  silent(find({ piece: piece((p) => { p.genre = 'ambient'; p.tracks = p.tracks.filter((t) => t.notes.length); }, [['A', 8, 'pad'], ['B', 8, 'pad keys'], ['C', 8, 'pad lead']]) }), /drum|bass|kick/i);
});

test('kick and bass, and the touch', () => {
  says(find({ piece: piece((p, by) => { by.bass.duck = 0; }) }), /share the low end/);
  silent(find({ piece: piece((p, by) => { by.bass.duck = 0; p.genre = 'rock'; }) }), /share/);
  says(find({ piece: piece((p, by) => by.hat.notes.forEach((n) => { n.vel = 0.8; })) }), /hat is struck equally hard/);
  silent(find({ piece: piece((p, by) => by.kick.notes.forEach((n) => { n.vel = 1; })) }), /equally/);
});

test('what was asked for in so many words', () => {
  const made = { piece: piece() }, bad = /Asked for|They (?:asked|wanted)/;
  for (const [request, pattern] of [
    ['a trap beat with a guitar', /not there: guitar/], ['trap with strings and a flute', /strings, flute/], ['a sad melody without drums', /no drums, but there is kick/], ['trap, no 808 please', /no 808/], ["don't use any piano", /no piano/], ['no bass or drums', /wanted no/],
    ['a beat at 90 BPM', /90 BPM, it is 142/], ['tempo 100', /100 BPM/], ['something in A minor', /A minor, it is in F minor/], ['a beat in C# major', /C# major/], ['in F major', /F major/], ['a two minute beat', /2 minutes, it is 54 seconds/], ['30 seconds for my video', /30 seconds, it is 54/], ['an 8 bar loop', /8 bars, it has 32/], ['make it 3:30 long', /3.5 minutes/],
  ]) says(find(made, request), pattern);
  for (const request of ['a trap beat in F minor at 142 bpm', 'about 71 bpm', '140-150 bpm', 'a minute long', '50 seconds', '32 bars', 'dark piano with 808s and hi-hats', 'a trap beat with drums, bass, chords and a melody', 'no guitar, just piano', 'no vocals, piano and drums', 'no drums in the intro', 'an 8 bar intro and an 8 bar hook', 'a beat in a minor key', 'make a minor change to the hook', 'drop the drums after 20 seconds', 'like a guitar but softer', 'remove the flute', 'drum and bass feeling', 'a fill every 8 bars', 'show it in the piano roll', 'at 1:30 it should drop'])
    silent(find(made, request), bad);
});

test('few findings, the worst first', () => {
  const list = find({ piece: piece((p, by) => { by.bass.notes.forEach((n) => { n.pitch += 43; }); by.bass.duck = 0; by.hat.notes.forEach((n) => { n.vel = 0.8; }); by.lead.notes.forEach((n) => { n.pitch = 78; n.length = 2; }); by.pad.notes = []; }), heard: heard({ lufs: -25, truePeak: 1, clipped: 90, correlation: 0, width: { all: 3, low: 3 }, bands: { highmid: -2, lowmid: -30, mid: -20 } }) }, 'a 5 minute song with guitar at 60 BPM in D major');
  assert.equal(list.length, 8);
  assert.ok(list.every((f, i) => !i || f.grave <= list[i - 1].grave));
  assert.deepEqual(Object.keys(list[0]), ['what', 'fix', 'grave']);
});

test('drums that never change, and an intro that cannot be heard', () => {
  const stiff = piece((p, by) => { const hat = p.tracks.find((t) => t.id === 'hat'); hat.notes = Array.from({ length: 28 * 8 }, (_, i) => ({ ...hat.notes[0], beat: i / 2, vel: hat.notes[i % 8].vel })); });
  says(find({ piece: stiff }), /hat plays the same bar 28 times out of 28/, false);
  silent(find({ piece: piece() }), /same bar/);
  const curve = (first, last) => Array.from({ length: 54 }, (_, s) => (s < 7 ? first : s >= 47 ? last : -9));
  says(find({ piece: piece(), heard: heard({ curve: curve(-40, -9) }) }), /“Intro” is almost silent, 31 dB below/, false);
  silent(find({ piece: piece(), heard: heard({ curve: curve(-20, -45) }) }), /almost silent/); // an outro may fade away
});

test('a piano alone without a left hand is found, and one that has it, or a band, is left alone', () => {
  const alone = (low) => piece((p, by) => { p.genre = 'ambient'; by.keys.sound = 'piano'; if (low) by.keys.notes.push(...p.chords.map((c) => ({ beat: c.beat, length: 4, pitch: 36, vel: 0.6 }))); p.tracks = [by.keys]; p.sections.forEach((s) => { s.playing = ['keys']; }); });
  says(find({ piece: alone(false) }), /no left hand/, true);
  silent(find({ piece: alone(true) }), /left hand/);
  silent(find({ piece: piece() }), /left hand/);
});
