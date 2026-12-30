'use strict';
// Where each kind of music starts from: tempo, groove, usual chords and sounds, and how its mix is weighted. A score only has
// to say what is different. The model gets the short line of each, the engine all of it.
//
//   grid: { voice: steps }  a bar or two of its typical drums, as they are written in a score, see ./score.js
//   feel: seconds that a voice comes late (or early), and how loosely it is played
//   mix: LU that a group or voice stands louder or softer than in ./sounds.js
//   target: loudness in LUFS; tilt: what the master leans towards, in dB at { 40, 100, 250, 1000, 3500, 10000 } Hz against a plain -4.5 dB per octave

const G = (o) => ({ swing: 0, feel: { loose: 0.004 }, mix: {}, target: -10, space: 'plate', drive: 0.3, ...o });

const GENRES = {
  trap: G({
    is: /\btrap\b|\brage\b|\bplugg/, tempo: [130, 160], usual: 142, keys: 'F minor, C# minor', kit: 'trap', half: true,
    chords: ['Fm | Fm | Db | C', 'i | bVI | iv | V'], sounds: '808 bass, bell, piano, dark pad, flute, choir', target: -8.5, space: 'plate', drive: 0.55,
    grid: { kick: 'x.....x...x.....|x..x......x...x.', clap: '........X.......', hat: 'x.x.x.x.x.x.x3x.|x.x.x.x4x.x.x.36', openhat: '..............o.|................' },
    feel: { loose: 0.002 }, mix: { bass: -0.5, hat: 1, chords: -1, lead: 0 }, tilt: [3, 1, -1, 0, 0, 1],
  }),
  drill: G({
    is: /\bdrill\b/, tempo: [138, 146], usual: 142, keys: 'C# minor, G minor', kit: 'trap', half: true,
    chords: ['i | i | bVI | V'], sounds: 'distorted 808 with slides, piano, strings, choir, bell', target: -8.5, drive: 0.55,
    grid: { kick: 'x.....x.....x...|...x.....x......', snare: '......X.......o.|............X...', hat: 'x..x..x..x..x.x.|x..x..x..x..x3x.', perc: '...o......o.....' },
    feel: { loose: 0.003 }, mix: { bass: -1.5, kick: -1, hat: 0.5, chords: -0.5, lead: 0.5 }, tilt: [3, 1, -1, 0, 0, 0.5],
  }),
  lofi: G({
    is: /\blo-?\s?fi\b|\bchill ?hop\b|\bstudy beat/, tempo: [70, 90], usual: 80, swing: 0.55, keys: 'Eb major, D minor', kit: 'dusty',
    chords: ['Dm9 | G13 | Cmaj9 | A7b13', 'Fmaj9 | Em7 | Dm9 | Cmaj9'], sounds: 'electric piano, felt piano, upright bass or finger bass, nylon guitar, vinyl', target: -14, space: 'room', drive: 0.45, tape: 1,
    grid: { kick: 'x......x..x.....|x......x..x..o..', snare: '....x.......x...|....x.......x..o', hat: 'x.o.x.x.x.o.x.x.' },
    feel: { loose: 0.011, snare: 0.012, hat: 0.004, kick: 0.002, bass: 0.006 }, mix: { hat: -2.5, snare: -1.5, kick: -1, chords: 1.5 }, tilt: [-1, 1.5, 1, 0, -3, -8],
  }),
  boombap: G({
    is: /\bboom ?bap\b|\bold ?school hip ?hop\b|\b90s hip ?hop\b|\bhip ?hop\b|\brap beat\b/, tempo: [84, 98], usual: 90, swing: 0.5, keys: 'D minor, A minor', kit: 'dusty',
    chords: ['Dm9 | Dm9 | Bbmaj7 | A7#9'], sounds: 'upright bass or finger bass, piano, electric piano, brass, vibraphone, vinyl', target: -10.5, space: 'room', drive: 0.55, tape: 0.5,
    grid: { kick: 'x.......x.x.....|x..x......x.....', snare: '....X.......X...|....X.......X..o', hat: 'x.x.x.x.x.x.x.x.' },
    feel: { loose: 0.008, snare: 0.007, hat: 0.003 }, mix: { snare: 1, kick: 0.5 }, tilt: [0, 1.5, 0.5, 0, -0.5, -3],
  }),
  house: G({
    is: /\b(?:deep |tech |afro |french |progressive )?house\b|\bedm\b|\bdance (?:track|music|song)\b/, tempo: [118, 128], usual: 124, swing: 0.12, keys: 'A minor, C minor', kit: '909',
    chords: ['Am9 | Am9 | Fmaj7 | G', 'Cm7 | Fm9 | Cm7 | Abmaj7'], sounds: 'house bass, house stab, electric piano, organ, warm pad, vocal chop', target: -9, drive: 0.4,
    grid: { kick: 'X...X...X...X...', clap: '....x.......x...', openhat: '..x...x...x...x.', hat: 'o.oxo.oxo.oxo.ox', shaker: 'x.o.x.o.x.o.x.oo' },
    feel: { loose: 0.002 }, mix: { kick: -2.5, bass: -1.5, openhat: -3, hat: -4, shaker: -3, clap: 0, chords: 1 }, duck: 0.25, tilt: [3, 1.5, -0.5, 0, 0, 0.5],
  }),
  techno: G({
    is: /\btechno\b|\bhard ?style\b|\brave\b/, tempo: [128, 140], usual: 134, keys: 'F minor, A minor', kit: '909',
    chords: ['Fm | Fm | Fm | Fm'], sounds: 'acid bass, sub bass, reese bass, house stab, dark pad, fm bell', target: -9, drive: 0.7, space: 'hall',
    grid: { kick: 'X...X...X...X...', hat: '..x...x...x...x.', openhat: '..o...o...o...o.', clap: '....o.......o...', perc: '...o..o....o.o..', ride: '................' },
    feel: { loose: 0.001 }, mix: { kick: -2, bass: -3, hat: -4, openhat: -3, ride: -2, chords: 0.5, clap: 0 }, duck: 0.3, tilt: [4, 1.5, -0.5, 0, 0, 0],
  }),
  dnb: G({
    is: /\bdrum ?(?:and|&|n|'n'?) ?bass\b|\bdnb\b|\bd ?& ?b\b|\bjungle\b|\bliquid\b/, tempo: [170, 176], usual: 174, keys: 'F minor, E minor', kit: 'break',
    chords: ['Fm9 | Dbmaj7 | Abmaj7 | Eb'], sounds: 'reese bass, sub bass, electric piano, warm pad, vocal chop', target: -8.5, drive: 0.55,
    grid: { kick: 'X.........x.....|X.........x..o..', snare: '....X.......X...|....X..o.o..X..o', hat: 'x.x.x.x.x.x.x.x.', ride: '................', shaker: 'o.xoo.xoo.xoo.xo' },
    feel: { loose: 0.003 }, mix: { snare: 1.5, bass: 0.5, hat: -2.5, shaker: -3, chords: -0.5 }, tilt: [2, 1, -0.5, 0, 0.5, 1],
  }),
  synthwave: G({
    is: /\bsynth ?wave\b|\bretro ?wave\b|\b(?:80s|eighties)\b|\bout ?run\b|\bvapor ?wave\b/, tempo: [84, 118], usual: 100, keys: 'A minor, E minor', kit: '80s',
    chords: ['Am | F | C | G', 'Em | C | G | D'], sounds: 'synth bass in steady eighths, warm pad, saw lead, pluck, bell', target: -10, space: 'hall', drive: 0.4,
    grid: { kick: 'X.......X.......|X.......X.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', tomlow: '................' },
    feel: { loose: 0.002 }, mix: { snare: 1, chords: 0.5 }, duck: 0.15, tilt: [0, 1, 0, 0, 0, 0],
  }),
  pop: G({
    is: /\bpop\b|\bindie\b|\bjingle\b|\bcommercial\b|\bupbeat\b|\bcorporate\b/, tempo: [95, 125], usual: 112, keys: 'C major, G major', kit: 'pop',
    chords: ['C | G | Am | F', 'I | V | vi | IV', 'F | G | Em7 | Am'], sounds: 'piano, clean guitar, synth bass, supersaw, pluck, strings', target: -9.5, drive: 0.35,
    grid: { kick: 'X.....x.X.......|X.....x.X.x.....', snare: '....X.......X...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    feel: { loose: 0.004 }, mix: { lead: 1 }, tilt: [0, 0.5, 0, 0, 0.5, 0.5],
  }),
  afrobeats: G({
    is: /\bafro ?(?:beats?|pop|swing|fusion)\b|\bama ?piano\b/, tempo: [98, 116], usual: 104, swing: 0.2, keys: 'F# minor, G major', kit: 'latin',
    chords: ['F#m7 | D | A | E', 'Gmaj7 | Bm7 | Em7 | D'], sounds: 'nylon guitar, kalimba, electric piano, sub bass or synth bass, flute, vocal chop', target: -9.5, drive: 0.35,
    grid: { kick: 'x.....x...x.....|x..x......x.....', rim: '...x..x...x..x..', shaker: 'xoxoxoxoxoxoxoxo', conga: '..o...x...o..x..|..o..xx...o.x.x.', snare: '............x...', hat: '..x...x...x...x.' },
    feel: { loose: 0.006, shaker: 0.003 }, mix: { conga: 1, rim: 1, bass: -0.5, kick: -1 }, tilt: [1.5, 1, -0.5, 0, 0, 0],
  }),
  reggaeton: G({
    is: /\breggaeton\b|\breggaetón\b|\bdembow\b|\blatin (?:beat|pop|trap)\b|\bperreo\b/, tempo: [88, 100], usual: 94, keys: 'B minor, A minor', kit: 'latin',
    chords: ['Bm | G | D | A'], sounds: 'nylon guitar, pluck, sub bass or 808 bass, flute, brass, warm pad', target: -8.5, drive: 0.45,
    grid: { kick: 'X...X...X...X...', snare: '...x..x....x..x.', hat: 'x.x.x.x.x.x.x.x.', perc: '..............o.' },
    feel: { loose: 0.003 }, mix: { kick: -2.5, bass: -1.5, snare: 1, lead: 0.5 }, tilt: [2, 1, -0.5, 0, 0, 0.5],
  }),
  ambient: G({
    is: /\bambient\b|\bmeditat|\bsleep (?:music|sounds?)\b|\brelax(?:ing|ation) (?:music|track|piece)\b|\bsoundscape\b|\bcalm (?:music|track|piece|background)\b/, tempo: [50, 90], usual: 66, keys: 'D major, Eb lydian', kit: 'dusty',
    chords: ['Dadd9 | Gmaj9 | Bm11 | A6'], sounds: 'glass pad, warm pad, slow strings, felt piano, bell, rain', target: -18, space: 'hall', drive: 0.1,
    grid: {}, feel: { loose: 0.02 }, mix: { chords: 1, lead: -3 }, tilt: [-3, 0, 1, 0, -2.5, -5],
  }),
  orchestral: G({
    is: /\borchestra|\bcinematic\b|\bepic\b|\bfilm (?:score|music)\b|\btrailer\b|\bmovie\b|\bclassical\b|\bsoundtrack\b/, tempo: [60, 140], usual: 90, keys: 'D minor, C minor', kit: 'cinematic',
    chords: ['Dm | Bb | F | C', 'Dm | Bb | Gm | A'], sounds: 'strings, staccato, french horns, brass, timpani, choir, harp, flute, cello', target: -14, space: 'hall', drive: 0.1,
    grid: { tomlow: 'X.....x.X...x...', crash: '................' },
    feel: { loose: 0.012 }, mix: { chords: 1, bass: -1, tomlow: 2 }, tilt: [-2, 0.5, 1, 0, -2, -4],
  }),
  rock: G({
    is: /\brock\b|\bmetal\b|\bpunk\b|\bgrunge\b/, tempo: [100, 170], usual: 126, keys: 'E minor, A major', kit: 'rock',
    chords: ['Em | C | G | D', 'A5 | D5 | F#m | E5'], sounds: 'distorted guitar, pick bass, lead guitar, clean guitar, organ', target: -9, space: 'room', drive: 0.4,
    grid: { kick: 'X.....x.X.......|X..x..x.X.x.....', snare: '....X.......X...', hat: 'X.x.X.x.X.x.X.x.' },
    feel: { loose: 0.007 }, mix: { snare: 1, chords: 1, bass: -0.5 }, tilt: [-2, 0.5, 0.5, 0.5, 0.5, -1],
  }),
  funk: G({
    is: /\bfunk(?:y)?\b|\bdisco\b|\bmotown\b|\bsoul\b/, tempo: [98, 122], usual: 110, swing: 0.15, keys: 'E minor, D dorian', kit: 'rock',
    chords: ['Em9 | Em9 | A13 | A13'], sounds: 'finger bass, clavinet, clean guitar, brass, organ, strings', target: -10, space: 'room',
    grid: { kick: 'X..x......x..x..|X.x.......x.....', snare: '....X..o.o..X..o', hat: 'x.xxx.xxx.xxx.xx' },
    feel: { loose: 0.005 }, mix: { bass: 1 }, tilt: [-1, 1, 0, 0, 0, 0],
  }),
  jazz: G({
    is: /\bjazz(?:y)?\b|\bbossa\b|\bswing (?:tune|track)\b|\bblues\b/, tempo: [80, 180], usual: 120, swing: 1, swingOn: 8, keys: 'Bb major, F major', kit: 'jazz',
    chords: ['Dm9 | G13 | Cmaj9 | A7b9'], sounds: 'upright bass (auto walking), piano, vibraphone, brass, nylon guitar', target: -15, space: 'room', drive: 0.1,
    grid: { ride: 'x...x.x.x...x.x.', hat: '....x.......x...', kick: 'o...o...o...o...', snare: '..........o.....|......o.........' },
    feel: { loose: 0.01 }, mix: { ride: 3.5, kick: -7, snare: -5 }, tilt: [-2, 0, 0.5, 0, -1.5, -3],
  }),
};
for (const [key, g] of Object.entries(GENRES)) g.key = key;

/** The genre that is named, or pop, from which most things can be reached. */
function genreOf(said) {
  const s = String(said || '').toLowerCase().trim();
  return GENRES[s] || GENRES[s.replace(/[^a-z0-9]/g, '')] || Object.values(GENRES).find((g) => g.is.test(s)) || GENRES.pop;
}

module.exports = { GENRES, genreOf };
