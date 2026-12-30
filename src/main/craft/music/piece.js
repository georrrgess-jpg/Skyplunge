'use strict';
// What a score is after it has been read (see ./score.js), before it is played or written for another program. All that comes
// after works with this and never with the score itself: the engine, MIDI, the projects for other programs, the critic.
//
//   piece = {
//     title, genre: 'trap', tempo: 142, meter: [4, 4], perBar: 4 (quarter notes in a bar), bars: 40, beats: 160, seconds: 71.2 (with the tail),
//     swing: 0..0.7, key: { root: 5 (0 is C), mode: 'minor', name: 'F minor', flats: true, scale: [0, 2, 3, 5, 7, 8, 10] },
//     sections: [{ name: 'Hook', bar: 8, bars: 8, beat: 32, beats: 32, playing: ['kick', …ids] }],
//     chords: [{ beat, length, symbol: 'Dbmaj7', root: 1, bass: 1, pitches: [0, 4, 7, 11] above the root }],
//     own: null, or { file, path, beat, from, vol, reverb, lowcut }: a recording of the user's that plays along, see ./engine.js,
//     tracks: [{ id: 'kick', name: 'Kick', group: 'drums' | 'bass' | 'chords' | 'lead' | 'fx', sound: '808 kick', drum: true,
//                channel: 0..15 (9 for drums), program: 0..127 (General MIDI), pitch: 36 (only for drums: the General MIDI note),
//                vol: dB, pan: -1..1, reverb: 0..1, delay: 0..1, duck: 0..1 (how much the kick pushes it down),
//                notes: [{ beat, length, pitch: 0..127, vel: 0..1, slide: true when it glides here from the note before }] }],
//   }
// All times are in quarter notes from the beginning, already swung and humanised; `at` of a note is where the grid had it.

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** 60 as "C4": the middle C of most programs. FL Studio calls the same note C5, Ableton Live and Cubase C3. */
const nameOf = (pitch, flats = false) => `${(flats ? FLATS : NAMES)[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12) - 1}`;
const seconds = (piece, beat) => beat * 60 / piece.tempo;
/** Where a moment is, as a musician says it: bar and beat, both from 1. */
const place = (piece, beat) => `${Math.floor(beat / piece.perBar + 1e-6) + 1}.${Math.floor(beat % piece.perBar + 1e-6) + 1}`;

module.exports = { NAMES, FLATS, nameOf, seconds, place };
