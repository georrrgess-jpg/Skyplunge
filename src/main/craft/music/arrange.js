'use strict';
// Makes a full score out of a sketch of a few lines: genre, mood, length, chords and a motif become an arrangement with intro,
// verse, hook, contrast and end, drums that vary and fill, a bass that follows the kick, and a melody that repeats and answers.
// So a small model only has to have the idea and to say what is special. What it writes out itself (a track with patterns, a
// list of sections with what plays) counts as written. The same sketch always gives the same music; another "seed" another one.
const { genreOf } = require('./genres');
const { keyOf, chordOf, degreeOf, near, step, random, mod, inKey, no } = require('./theory');
const { SOUNDS, DRUMS, soundOf, drumOf } = require('./sounds');
const { nameOf } = require('./piece');

const isMap = (x) => x && typeof x === 'object' && !Array.isArray(x);
/** A sketch has no parts with what plays in them, and says at least one of the things that only a sketch has. */
const MARKS = ['motif', 'mood', 'length', 'form', 'seed', 'sounds', 'without', 'only', 'parts'];
const someParts = (s) => Array.isArray(s.sections) && s.sections.length > 0, written = (t) => (Array.isArray(t) ? t : Object.values(t || {})).some((x) => x?.patterns || x?.pattern);
/** With a sketch and no pattern written, "sections" can only mean what is special in some parts: one of them must not become the whole song. */
const isSketch = (s) => isMap(s) && (someParts(s) ? !written(s.tracks) && MARKS.some((k) => s[k] !== undefined) : !s.tracks || MARKS.some((k) => s[k] !== undefined));

// What a mood does: how much energy, which mode, which sounds are taken first, and how the melody lies.
const MOODS = [
  { is: /dark|evil|menac|sinister|horror|scary|gritty|\bmean\b|cold|villain|creepy|tense/, energy: 0.1, mode: 'minor', like: /dark|bell|choir|cello|reese|distorted|strings/, octave: 0, tempo: 0.98 },
  { is: /sad|melanch|lonel|heartbr|nostalg|rain|longing|bitter/, energy: -0.15, mode: 'minor', like: /piano|cello|strings|soft|warm|violin/, tempo: 0.95 },
  { is: /happy|sunny|joy|\bfun|playful|bright|cheer|cute|summer|silly|party/, energy: 0.15, mode: 'major', like: /pluck|marimba|kalimba|clean|steel|brass|supersaw|pizz/, tempo: 1.03 },
  { is: /calm|chill|soft|peace|sleep|relax|gentle|stud|co[sz]y|quiet|slow|warm/, energy: -0.3, mode: '', like: /electric|felt|warm|glass|nylon|soft|vibra|kalimba/, tempo: 0.96 },
  { is: /hard|aggress|angry|heavy|energ|intense|hype|fast|power|workout|battle|boss/, energy: 0.35, mode: 'minor', like: /distorted|saw|brass|reese|staccato|horn/, tempo: 1.04 },
  { is: /epic|heroic|triumph|grand|majestic|adventur/, energy: 0.3, mode: '', like: /brass|horn|strings|choir|staccato/, tempo: 1 },
  { is: /dream|float|space|ethereal|magic|night/, energy: -0.1, mode: '', like: /glass|bell|choir|pad|vocal|harp/, tempo: 0.98 },
];

// The players of each genre, in the order in which they are thought of.
const P = (bass, chords, pad, lead, answer, arp, texture = '') => ({ bass, chords, pad, lead, answer, arp, texture });
const PLAYERS = {
  trap: P('808 bass, distorted 808', 'piano, dark pad, strings, felt piano', 'dark pad, choir, warm pad', 'bell, flute, pluck, vocal chop, fm bell', 'flute, choir, vocal chop, bell', 'pluck, bell, harp'),
  drill: P('distorted 808, 808 bass', 'piano, strings, dark pad', 'choir, slow strings, dark pad', 'violin, bell, flute, vocal chop', 'choir, bell, cello', 'pizzicato, pluck, harp'),
  lofi: P('upright bass, finger bass', 'electric piano, felt piano, wurlitzer, nylon guitar', 'warm pad, glass pad, slow strings', 'vibraphone, nylon guitar, soft lead, flute, kalimba', 'flute, kalimba, vibraphone', 'harp, kalimba, nylon guitar', 'vinyl, rain'),
  boombap: P('upright bass, finger bass', 'piano, electric piano, wurlitzer, organ', 'slow strings, warm pad', 'vibraphone, flute, brass, cello, nylon guitar', 'brass, vocal chop, strings, vibraphone', 'pizzicato, nylon guitar, harp', 'vinyl'),
  house: P('house bass, synth bass, fm bass', 'house stab, electric piano, organ, piano', 'warm pad, strings', 'vocal chop, pluck, saw lead, marimba', 'pluck, marimba, vocal chop', 'pluck, fm bell'),
  techno: P('sub bass, acid bass, reese bass', 'house stab, dark pad', 'dark pad, choir', 'fm bell, square lead, pluck, bell', 'vocal chop, bell, square lead', 'pluck, fm bell'),
  dnb: P('reese bass, sub bass', 'electric piano, warm pad, piano', 'warm pad, glass pad, strings', 'vocal chop, pluck, soft lead, piano', 'bell, flute, pluck', 'pluck, fm bell, harp'),
  synthwave: P('synth bass, fm bass', 'supersaw, warm pad, brass', 'warm pad, glass pad, strings', 'saw lead, square lead, soft lead', 'bell, pluck, fm bell', 'pluck, square lead'),
  pop: P('synth bass, finger bass, pick bass', 'piano, clean guitar, steel guitar, electric piano', 'warm pad, strings, supersaw', 'pluck, vocal chop, soft lead, marimba, violin', 'bell, strings, clean guitar, kalimba', 'pluck, harp, marimba'),
  afrobeats: P('synth bass, sub bass, finger bass', 'electric piano, nylon guitar, clean guitar', 'warm pad, glass pad', 'kalimba, flute, marimba, vocal chop', 'nylon guitar, vocal chop, steel drum', 'marimba, nylon guitar, kalimba'),
  reggaeton: P('sub bass, 808 bass, synth bass', 'pluck, piano, nylon guitar', 'warm pad, dark pad', 'flute, nylon guitar, brass, vocal chop', 'vocal chop, brass, bell', 'pluck, nylon guitar, marimba'),
  ambient: P('sub bass', 'glass pad, felt piano, warm pad', 'slow strings, choir, warm pad', 'felt piano, bell, soft lead, flute', 'cello, harp, vibraphone', 'harp, kalimba', 'rain'),
  orchestral: P('cello, timpani', 'staccato, strings, piano', 'slow strings, choir', 'french horns, violin, flute, cello, brass', 'flute, brass, violin, choir', 'harp, pizzicato, staccato'),
  rock: P('pick bass, finger bass', 'distorted guitar, clean guitar, steel guitar', 'organ, strings', 'lead guitar, clean guitar, organ', 'clean guitar, organ, piano', 'clean guitar, steel guitar'),
  funk: P('finger bass, synth bass', 'clavinet, clean guitar, electric piano', 'strings, organ', 'brass, vocal chop, flute, vibraphone', 'organ, brass, strings', 'clavinet, clean guitar'),
  jazz: P('upright bass', 'piano, electric piano, nylon guitar', 'slow strings, organ', 'vibraphone, brass, flute, violin', 'nylon guitar, piano, vibraphone', 'nylon guitar'),
};

// Progressions for whoever gives none, and for the parts that he gives none for.
const PROGRESSIONS = {
  minor: ['i9 | bVImaj7 | iv9 | V7', 'i7 | bVII | bVImaj7 | v7', 'i9 | iv9 | bVII7 | bIIImaj7', 'bVImaj7 | bVII | i9 | v7', 'i | v7 | bVImaj7 | iv7', 'i9 | bIIImaj7 | iv7 | bVI V7'],
  major: ['Imaj9 | vi7 | ii9 | V', 'I | V | vi7 | IVmaj7', 'IVmaj7 | V | iii7 | vi7', 'I | iii7 | IVmaj7 | iv', 'vi7 | IVmaj7 | I | V', 'Imaj7 | IVmaj7 | ii7 | V7'],
  plainminor: ['i | bVI | bIII | bVII', 'i | iv | bVI | V', 'i | bVII | bVI | V', 'bVI | bVII | i | bIII'],
  still: ['i | i | i | i', 'i | i | bVI | i', 'i | i | i | bII'],
};
const BRIDGE = { minor: ['iv9 | v7 | bVImaj7 | V7', 'bVImaj7 | iv7 | bIIImaj7 | V7', 'bIImaj7 | iv | bVI | V7'], major: ['vi7 | iii7 | IVmaj7 | V', 'ii9 | iii7 | IVmaj7 | V7', 'iv | I | ii7 | V7'] };

// Drums by family: a few kicks of two bars, hats, and what comes on top when it is full.
const FAMILY = { trap: 'half', drill: 'drill', lofi: 'hip', boombap: 'hip', house: 'four', techno: 'four', dnb: 'break', synthwave: 'back', pop: 'back', rock: 'back', funk: 'funk', afrobeats: 'afro', reggaeton: 'dembow', ambient: 'none', orchestral: 'film', jazz: 'jazz' };
const DRUM = {
  half: { kick: ['x.....x...x.....|x..x......x...x.', 'x......x..x.....|x.x.......x..x..', 'x.........x..x..|x.....x.x.......', 'x..x......x.....|x......x...x..x.'], back: { clap: '........X.......' }, hat: ['X.x.X.x.X.x.x3x.|X.x.X.x4..x.X.36', 'X..x..X.x..x..X.|X..x..x3X.x..x44', 'X.x.o.X.x.o.X.x.|X.x.o.X.x.x.x6..'], more: { openhat: '..............o.|......o.........', perc: '...o......o.....|..........o..o..' }, sparse: { kick: 'x...............', rim: '........x.......' } },
  drill: { kick: ['x.....x.....x...|...x.....x......', 'x..x......x.....|....x.....x..x..', 'x......x....x...|x..x.....x......'], back: { snare: '......X.......o.|............X...' }, hat: ['x..x..x..x..x.x.|x..x..x..x..x3x.', 'x..x..x.x..x..x.|x..x3.x..x..x.x4'], more: { perc: '...o......o.....', openhat: '..........o.....|................' }, sparse: { rim: '......x.........|............x...' } },
  hip: { kick: ['x.......x.x.....|x..x......x.....', 'x..x......x.....|x.....xx..x.....', 'x.....x...x.....|x......xx.......', 'x.x.....x..x....|x..x....x.x.....', 'x......x..x.....|x.x....x..x..o..'], back: { snare: '....X.......X...|....X..o....X..o' }, hat: ['X.x.X.x.X.x.X.x.|X.x.X.xoX.x...x.', 'X.xoX.x.X..oX.x.|X.x...xoX.x.X.xo', 'X..xX..xX..xX.x.|X..xX...X.xoX.x.'], more: { openhat: '..............o.|......o.........', shaker: 'x..ox..ox..ox.o.' }, sparse: { rim: '....x.......x...', hat: 'x...x...x...x...', kick: 'x.........o.....' } },
  four: { kick: ['X...X...X...X...'], back: { clap: '....x.......x...|....x.......x..o' }, hat: ['..X...X...X...X.|..X...X...X..oX.', '..Xo..X...Xo..Xo|..X...Xo..X...xx', 'o.Xo..X.o.Xo.oX.|o.Xo..X.o.X..oX.'], more: { openhat: '..x...x...x...x.', shaker: 'x.oXx..Xx.oXx..o', perc: '...o..o....o.o..|...o..o...o..o.o', ride: 'x...x...x...x...' }, sparse: { hat: '..x...x...x...x.', shaker: 'x.o.x.o.x.o.x.oo' } },
  break: { kick: ['X.........x.....|X.........x..o..', 'X..x......x.....|X.......x.x.....', 'X.........x.....|..x.......x...x.'], back: { snare: '....X.......X...|....X..o.o..X..o' }, hat: ['X.x.X.x.X.x.X.x.|X.x.X...X.xxX.x.', 'X.oxX.x.X.ox..x.|X.oxX.x...oxX.xo'], more: { shaker: 'X.oxX..xX.oxX..x', ride: 'x...x...x...x...' }, sparse: { rim: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } },
  back: { kick: ['X.....x.X.......|X.....x.X.x.....', 'X.......x.x.....|X..x....X.......', 'X..x....X.....x.|X.x.....X.x.....', 'X.......X.......|X.......X.x...x.'], back: { snare: '....X.......X...|....X.......X..o' }, hat: ['X.x.X.x.X.x.X.x.|X.x.X.x.X.x...xx', 'X.oxX.x.X.oxX.x.|X.oxX.x.X...X.x.', 'X...X...X...X...|X...X...X...X.x.'], more: { openhat: '..............x.|................', tamb: '..x...x...x...x.', clap: '....x.......x...' }, sparse: { kick: 'X...............', rim: '....x.......x...' } },
  funk: { kick: ['X..x......x..x..|X.x.......x.....', 'X.......x.x...x.|X..x......x.....', 'X...X...X...X...'], back: { snare: '....X..o.o..X..o|....X..o.o..X.oo' }, hat: ['X.xoX.x.X.xoX..x|X.xoX.x.X..xX.x.', '..X...X...X...X.|..X...X...X.x.X.'], more: { openhat: '......o.......o.', conga: '..o..xx...o.x.x.', tamb: '....x.......x...' }, sparse: { conga: '..o..xx...o.x.x.', hat: 'x...x...x...x...' } },
  afro: { kick: ['x.....x...x.....|x..x......x.....', 'x..x..x...x.....|x.....x...x..x..', 'x...x...x...x...|x...x...x...x.x.'], back: { rim: '...x..x...x..x..|...x..x...x.x.x.', snare: '............x...|............x..o' }, hat: ['..X...X...X...X.|..X...X...x.X.x.', 'X.oxX.o.X.oxX.o.|X.oxX.o.X..xX.ox'], more: { shaker: 'X.oxX.oxX.oxX..x', conga: '..o...x...o..x..|..o..xx...o.x.x.' }, sparse: { shaker: 'X.oxX.oxX.oxX..x', rim: '...x..x...x..x..', kick: 'x.........o.....' } },
  dembow: { kick: ['X...X...X...X...', 'X...X...X...X...|X...X...X...X.x.'], back: { snare: '...x..x....x..x.|...x..x....x.xx.' }, hat: ['x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x3x.', '..x...x...x...x.|..x...x...x.xxx.'], more: { perc: '..............o.|......o.......o.', shaker: 'X.oxX..xX.oxX..x', openhat: '..............o.|................' }, sparse: { rim: '...x..x....x..x.' } },
  film: { kick: ['X...............|X.........X.....', 'X.......X.......|X.....X.........'], back: { tomlow: 'X.....x.X...x...|X.....x.X.x.x.x.' }, hat: [], more: { crash: 'x...............|................|................|................', snare: 'X..xx.X..xx.X.xx|X..xx.X..x.xXxxx', tommid: '....x.....x.....|......x...x...xx' }, sparse: { tomlow: 'X...............|................' } },
  jazz: { kick: ['o...o...o...o...'], back: { hat: '....x.......x...', snare: '..........o.....|......o......o..' }, hat: [], ride: ['x...x.x.x...x.x.|x...x.x.x...x..x', 'x...x..xx...x.x.|x...x.x.x..xx.x.'], more: {}, sparse: { hat: '....x.......x...' } },
  three: { kick: ['x...........|x.......o...', 'x...........|x.....o.....'], back: { snare: '....o...x...|....o...x..o' }, hat: ['x...x...x...|x...x.x.x...', '....x...x...|....x...x.x.'], more: { tamb: '....x...x...' }, sparse: { hat: '....x...x...' } },
  none: null,
};

// How the chords are played: in the verse and in the hook. One text goes round.
const COMP = {
  half: [['x:16', '1:4 5:4 8:4 5:4', 'x:12 .:4'], ['x:6 x:6 x:4', 'x:16', '1:2 5:2 8:2 10:2 8:2 5:2 8:2 5:2']],
  hip: [['x:10 .:2 x:4?', 'x:6 .:2 x:3* .:5 | x:12 .:4', '.:2 x:4 .:2 x:6? .:2'], ['x:3 .:3 x:6 .:4 | x:3 .:3 x:4 .:2 x:4?', 'x:6 x:2* .:2 x:6 | x:6 .:4 x:4 .:2']],
  four: [['.:3 x:2* .:3 x:2* .:6', 'auto offbeat', '.:6 x:2* .:8 | .:3 x:2* .:5 x:2* .:4'], ['x:3* .:3 x:3* .:3 x:2* .:2 | x:3* .:3 x:3* .:1 x:2* .:4', 'auto stabs']],
  break: [['x:16'], ['x:6 .:4 x:6 | x:16', 'x:3* .:3 x:10']],
  back: [['x:8 x:8', 'x:16', 'x:6 .:2 x:8'], ['auto strum', 'x:6 x:6 x:4 | x:6 x:4 x:2 x:4', 'auto eighths']],
  afro: [['.:2 x:2* .:4 x:2* .:6 | .:2 x:2* .:4 x:4 .:4', 'x:6 .:4 x:6?'], ['x:3* .:3 x:4 .:2 x:4 | x:3* .:3 x:2* .:2 x:4 .:2', '.:2 x:2* .:2 x:2* .:2 x:4 .:2']],
  film: [['x:16'], ['auto eighths', 'x:4! x:2* x:2* x:4 x:4 | x:4! x:2* x:2* x:2 x:2 x:4']],
  jazz: [['.:6 x:2* .:8 | x:3* .:7 x:4? .:2', 'x:3* .:3 x:2* .:8 | .:6 x:2* .:6 x:2*'], ['x:3 .:3 x:4 .:6 | .:2 x:4 .:4 x:4 .:2']],
  none: [['x:16'], ['x:16']],
  three: [['.:4 x:3* .:1 x:3* .:1', 'x:12'], ['.:4 x:3* .:1 x:3* .:1 | .:4 x:4 x:4', '1:2 5:2 8:2 10:2 8:2 5:2']],
};
COMP.drill = COMP.half; COMP.funk = [['.:2 x:1* x:1* .:4 .:2 x:1* x:1* .:4', '.:3 x:1* .:2 x:2* .:3 x:1* .:4'], ['x:1* .:2 x:1* .:2 x:2* .:1 x:1* .:2 x:2* .:2', '.:2 x:1* x:1* .:2 x:2* .:3 x:1* x:2* .:2']]; COMP.dembow = COMP.afro;

// One instrument that two hands play alone: what the left hand, or the thumb, does under the tune. Tones of the chord from its root on,
// 8 an octave up, 10 the third above that; the first is the bass and rings on, those after it are soft.
const LEFT = {
  calm: { verse: '1:4 5:4? 10:8?', hook: '1:2 5:2? 8:2? 10:2? 12:4? 10:2? 8:2? | 1:2 5:2? 10:2? 8:2? 12:4? 8:2? 5:2?', full: '1:2 5:2? 8:2? 10:2? 12:2? 10:2? 8:2? 5:2?', long: '1:4 5:4? 8:8?' },
  song: { verse: '1:4 5:4? 8:4? 5:4?', hook: '[1 8]:4 5:2? 8:2? 10:4? 8:2? 5:2? | [1 8]:4 5:2? 10:2? 8:4? 5:4?', full: '[1 8]:2 5:2? 8:2? 10:2? 1:2 5:2? 8:2? 10:2?', long: '[1 8]:8 5:8?' },
  stride: { verse: '1:4 [7 10]:4*? 5:4 [7 10]:4*?', hook: '1:4 [7 10]:4*? 5:4 [7 10]:4*? | 1:4 3:4? 5:4 7:4?', full: '1:4 3:4? 5:4 7:4? | 8:4 7:4? 5:4 3:4?', long: '1:8 [7 10]:8?' },
  picked: { verse: '1:4 5:2? 8:2? 5:4 8:4?', hook: '1:2 8:2? 5:2 10:2? 1:2 8:2? 5:2 10:2?', full: '1:2 8:2? 5:2 10:2? 1:2 8:2? 5:2 12:2? | 1:2 10:2? 5:2 8:2? 1:2 8:2? 5:2 10:2?', long: '1:4 5:4? 8:8?' },
  waltz: { verse: '1:4 [8 12]:4? [8 12]:4?', hook: '1:4 [8 12]:4? [10 12]:4? | 1:2 5:2? 8:2? 10:2? 8:2? 5:2?', full: '1:2 5:2? 8:2? 10:2? 12:2? 10:2?', long: '1:12' },
};
const HANDS = /piano|wurlitzer|harp$|(?:nylon|steel|clean) guitar/;

// Motifs for whoever has none: steps of the scale from a tone of the chord, with the length in sixteenths. Each has rests and one peak.
const IDEAS = ['0:3 1:1 2:4 4:4 .:4 | 3:3 2:1 0:6 .:6', '4:2 .:2 4:2 5:2 2:4 .:4 | 4:2 .:2 7:6 5:2 .:4', '0:2 0:2 .:2 2:2 1:4 -1:4 | 0:8 .:8', '2:6 4:2 3:4 .:4 | 2:4 1:2 0:6 .:4', '.:4 0:2 2:2 4:6 2:2 | 5:4 4:2 2:6 .:4', '0:3 0:3 4:2 3:4 .:4 | 0:3 0:3 6:2 4:4 .:4', '7:4 4:2 5:2 .:4 2:4 | 4:6 .:2 2:2 1:2 0:4', '0:1 1:1 2:2 .:4 4:6 .:2 | 2:3 1:3 2:6 .:4', '4:8 2:4 3:4 | 0:10 .:6', '0:2 .:2 3:2 .:2 2:6 .:2 | 0:2 .:2 5:2 .:2 4:8'];

// Which parts there are, for so many bars. "hook" first catches at once, "verse" first builds up.
const FORMS = ['hook4', 'verse2 hook4', 'hook4 outro2', 'verse4 hook4 outro2', 'verse2 hook4 outro2', 'intro2 hook8 outro2', 'verse4 hook8 outro2', 'intro4 hook8 outro4', 'intro4 verse4 hook8 outro4', 'intro4 verse8 hook8 outro4', 'intro4 verse8 build4 hook8 outro4', 'intro4 hook8 verse8 hook8 outro4', 'intro4 verse8 hook8 bridge4 hook8 outro4', 'intro4 hook8 verse8 bridge4 hook8 outro4', 'intro4 verse8 build4 hook8 bridge4 hook8 outro4', 'intro4 verse8 hook8 verse8 bridge4 hook8 outro4', 'intro4 verse8 build4 hook8 verse8 bridge4 hook8 outro4', 'intro4 hook8 verse8 build4 hook8 bridge4 hook8 outro4', 'intro4 verse8 build4 hook8 verse8 build4 hook8 bridge8 hook8 outro4', 'intro8 verse16 build4 hook8 verse16 build4 hook8 bridge8 hook16 outro8'];
const PART = { intro: 'intro', start: 'intro', verse: 'verse', groove: 'verse', a: 'verse', build: 'build', prechorus: 'build', rise: 'build', hook: 'hook', chorus: 'hook', drop: 'hook', refrain: 'hook', theme: 'hook', b: 'hook', bridge: 'bridge', break: 'bridge', breakdown: 'bridge', c: 'bridge', outro: 'outro', end: 'outro', ending: 'outro', opening: 'intro', head: 'hook', main: 'hook', climax: 'hook', finale: 'hook', peak: 'hook', solo: 'verse', drift: 'verse', swell: 'build', buildup: 'build', interlude: 'bridge', middle: 'bridge', calm: 'bridge', coda: 'outro', fade: 'outro' };
const CALLED = { four: { verse: 'Groove', hook: 'Drop', bridge: 'Break' }, film: { hook: 'Theme' }, jazz: { hook: 'Theme', verse: 'Solo' }, none: { hook: 'Theme', verse: 'Drift' } };
const SIZE = { intro: 4, verse: 8, build: 4, hook: 8, bridge: 4, outro: 4 };

const seconds = (x) => { const m = /^\s*(\d+):(\d\d)\s*$/.exec(String(x)); if (m) return m[1] * 60 + Number(m[2]); const n = parseFloat(x); return Number.isFinite(n) ? (/min/i.test(String(x)) ? n * 60 : n) : null; };
const listOf = (x) => (Array.isArray(x) ? x : String(x || '').split(/\s*,\s*/)).map(String).filter(Boolean);
/** Steps written out to so many bars, with the last one changed by `last`. */
const barsOf = (text, n) => { const b = String(text).split('|'); return Array.from({ length: n }, (_, i) => b[i % b.length]); };
const put = (bar, at, c) => (bar[at] === undefined || bar[at] !== '.' ? bar : bar.slice(0, at) + c + bar.slice(at + 1));

/** A motif whose bars do not add up is still an idea: what is missing is a rest, what is too much is cut, and one long line is laid over as many bars as it needs. */
function evened(text, grid) {
  let len = 4;
  const bars = String(text).split('|').map((b) => b.trim().split(/\s+(?![^[]*\])/).filter(Boolean).map((w) => { const m = /^(.*?)(?::(\d+(?:\.\d+)?))?$/.exec(w); if (m[2]) len = Number(m[2]); return [m[1], len]; })).filter((b) => b.length);
  const flow = bars.length === 1 && bars[0].reduce((a, [, l]) => a + l, 0) > grid * 1.25 ? bars[0].reduce((all, [w, l]) => { let left = l; while (left > 0.001) { const b = all[all.length - 1], room = grid - b.reduce((a, x) => a + x[1], 0); if (room < 0.01) { all.push([]); continue; } const cut = Math.min(room, left); b.push([left === l ? w : '_', cut]); left -= cut; } return all; }, [[]]) : bars;
  return flow.map((b) => { let at = 0; const t = []; for (const [w, l] of b) { if (at > grid - 0.01) break; const x = Math.min(l, grid - at); t.push(`${w}:${+x.toFixed(3)}`); at += x; } if (at < grid - 0.01) t.push(`.:${+(grid - at).toFixed(3)}`); return t.join(' '); }).join(' | ');
}

/** @param s the sketch @param o { line, progression } of ./score.js, which reads the same words @returns a score as if it had been written out */
function arrange(s, { line, progression, title = '' }) {
  // All of it is worked out before the score is measured, so what is endless is sent back here.
  const size = (x) => (typeof x === 'string' ? x : JSON.stringify(x) || '').length;
  for (const [k, most] of [['motif', 3000], ['chords', 6000], ['form', 1500], ['parts', 20000], ['sections', 20000], ['sounds', 4000], ['mood', 500], ['seed', 500], ['without', 1000], ['only', 1000], ['meter', 8]]) if (s[k] !== undefined && size(s[k]) > most) throw no(`“${k}” is far too long; a few words or bars are enough.`);
  if (s.meter && !/^(?:[2-9]|1[0-2])\/(?:4|8)$/.test(String(s.meter).trim())) throw no(`The meter “${s.meter}” is not possible; use 4/4, 3/4 or 6/8.`);
  if (someParts(s)) {
    const { sections, ...rest } = s, named = sections.filter((x) => isMap(x) && x.name);
    s = { ...rest, parts: { ...Object.fromEntries(named.map(({ name, bars, ...x }) => [name, x])), ...(isMap(s.parts) ? s.parts : {}) }, ...(!s.form && named.length > 2 ? { form: named.map((x) => `${String(x.name).replace(/\s*\d+$/, '')} ${x.bars || ''}`).join(', ') } : {}) };
  }
  const mood = `${s.mood || ''} ${s.genre || ''}`.toLowerCase(), moods = MOODS.filter((m) => m.is.test(mood)), genre = genreOf(s.genre || s.mood), family = FAMILY[genre.key] || 'back', soft = ['none', 'jazz'].includes(family) || genre.key === 'lofi';
  const seed = String((/^<|^$/.test(s.seed ?? '') ? '' : s.seed) || (s.title || title || genre.key));
  // Each choice has dice of its own, so that a change in one place leaves all the others as they were.
  const pick = (what, list) => list[Math.floor(random(`${seed}·${what}`)() * list.length)];
  const energy = Math.min(1, Math.max(0, 0.5 + moods.reduce((a, m) => a + m.energy, 0)));
  const usual = Math.min(genre.tempo[1], Math.max(genre.tempo[0], genre.usual * moods.reduce((a, m) => a * m.tempo, 1) + Math.round((random(`${seed}·tempo`)() - 0.5) * 6)));
  const tempo = Math.min(240, Math.max(30, parseFloat(s.tempo) || Math.round(usual))), meter = String(s.meter || '4/4'), [n, d] = meter.split('/').map(Number), perBar = (n * 4) / d || 4, three = perBar === 3, grid = perBar * 4;
  const mode = moods.map((m) => m.mode).find(Boolean), usualKeys = genre.keys.split(/,\s*/), roots = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'];
  const keyName = s.key || usualKeys.find((k) => mode && k.endsWith(mode)) && pick('key', [...usualKeys.filter((k) => k.endsWith(mode)), ...roots.map((r) => `${r} ${mode}`)]) || (mode ? `${pick('key', roots)} ${mode}` : pick('key', usualKeys)), key = keyOf(keyName);
  if (!key) throw no(`“${s.key}” is no key; write it as "F minor", "C major" or "D dorian".`);
  const minor = key.scale.includes(3) && !key.scale.includes(4), kind = minor ? 'minor' : 'major';

  // Chords: what is given stays, and what is missing is made to go with it.
  const chords = {}, given = isMap(s.chords) ? s.chords : s.chords ? { verse: listOf(s.chords).length && Array.isArray(s.chords) ? s.chords.join(' | ') : String(s.chords) } : {};
  for (const [k, v] of Object.entries(given)) chords[PART[k.toLowerCase().replace(/[^a-z]/g, '')] || k] = Array.isArray(v) ? v.join(' | ') : String(v);
  const own = Object.values(chords)[0], split = (t) => String(t).split('|').map((x) => x.trim()).filter(Boolean);
  const plain = ['rock', 'orchestral', 'reggaeton', 'synthwave'].includes(genre.key), set = genre.key === 'techno' ? PROGRESSIONS.still : minor ? (plain ? PROGRESSIONS.plainminor : PROGRESSIONS.minor) : PROGRESSIONS.major;
  chords.verse ??= own || pick('verse chords', set);
  if (!chords.hook) {
    const v = split(chords.verse);
    if (own && v.length >= 4 && new Set(v).size > 2) { const h = v.length >> 1; chords.hook = [...v.slice(h), ...v.slice(0, h)].join(' | '); } else chords.hook = own ? own : pick('hook chords', set.filter((x) => x !== chords.verse));
  }
  if (genre.key !== 'techno' && family !== 'none') { // the eighth bar leads back
    const h = split(chords.hook), eight = Array.from({ length: Math.max(8, h.length) }, (_, i) => h[i % h.length]);
    if (h.length <= 4) { eight[7] = minor ? 'iv7 V7' : 'ii7 V7'; chords.hook = eight.join(' | '); }
  }
  chords.bridge ??= genre.key === 'techno' ? chords.verse : pick('bridge chords', BRIDGE[kind]);
  const home = split(chords.verse), tonic = `${nameOf(60 + key.root, key.flats).replace(/-?\d+$/, '')}${minor ? 'm' : ''}`;

  // The parts
  const loop = /\bloop\b/i.test(`${s.form || ''} ${s.length || ''}`), asked = s.bars ? Number(s.bars) : seconds(s.length) ? Math.max(2, ((seconds(s.length) - 2) * tempo) / 60 / perBar) : loop ? 8 : ((genre.key === 'ambient' ? 110 : 80) * tempo) / 60 / perBar;
  /** What is left over goes to the longest parts, what is too much comes off them. */
  const sum = (f) => f.reduce((a, x) => a + x.bars, 0), evenOut = (near4) => {
    for (let i = 0, by = near4 < 14 ? 2 : 4; i < 40 && Math.abs(sum(form) - near4) >= by; i++) { const more = sum(form) < near4, order = more ? ['verse', 'hook', 'bridge'] : ['build', 'intro', 'verse', 'hook', 'outro'], f = order.map((p) => form.filter((x) => x.part === p && (more ? x.bars < 16 : x.bars > (p === 'hook' ? by : 2)))).find((x) => x.length)?.sort((a, b) => (more ? a.bars - b.bars : b.bars - a.bars))[0]; if (!f) break; f.bars += more ? by : -by; }
  };
  let form = [...String(Array.isArray(s.form) ? s.form.map((f) => (isMap(f) ? `${f.name} ${f.bars || ''}` : f)).join(' ') : s.form || '').toLowerCase().matchAll(/\b([a-z]+)[\s-]*(\d+)?\b/g)].map((m) => ({ part: Object.hasOwn(PART, m[1]) ? PART[m[1]] : /^(?:bars?|and|then|of|x|the|loop|with|a)$/.test(m[1]) ? '' : 'verse', bars: Number(m[2]) || 0 })).filter((x) => x.part);
  if (loop && !form.length) form = [{ part: 'hook', bars: Math.max(4, Math.round(asked / 4) * 4) }];
  if (form.length) { // sizes that are not said come from the length, if there is one
    const open = form.filter((f) => !f.bars), said = form.reduce((a, f) => a + f.bars, 0), usually = open.reduce((a, f) => a + SIZE[f.part], 0), k = s.length || s.bars ? Math.max(0.5, (asked - said) / Math.max(1, usually)) : 1;
    for (const f of open) f.bars = Math.max(2, Math.round((SIZE[f.part] * k) / 4) * 4);
    // Bars that they counted wrong for the length that was asked for.
    if (s.length && !loop && Math.abs(sum(form) - asked) > asked * 0.2) evenOut(Math.round(asked / 2) * 2);
  } else {
    const forms = FORMS.map((f) => f.split(' ').map((x) => ({ part: x.replace(/\d+/, ''), bars: Number(/\d+/.exec(x)[0]) }))), near4 = asked < 14 ? Math.max(2, Math.round(asked / 2) * 2) : Math.round(asked / 4) * 4;
    const least = Math.min(...forms.map((f) => Math.abs(sum(f) - near4)));
    form = pick('form', forms.filter((f) => Math.abs(sum(f) - near4) <= (near4 >= 32 ? Math.max(4, least) : least))).map((x) => ({ ...x }));
    evenOut(near4);
  }
  if (form.length > 60 || form.reduce((n, f) => n + f.bars, 0) > 400) throw no('The form is too long: at most 400 bars and 60 parts.');

  // Who plays
  const players = PLAYERS[genre.key] || PLAYERS.pop, given2 = Array.isArray(s.tracks) ? Object.fromEntries(s.tracks.map((t, i) => [t?.name || `track ${i + 1}`, t])) : { ...(s.tracks || {}) }, tracks = {}, used = new Set(), ROLES = ['bass', 'lead', 'chords', 'pad', 'answer', 'arp', 'texture'];
  const roleOf = (k) => { const w = String(k).toLowerCase().trim(); return ROLES.includes(w) || w === 'drums' ? w : { melody: 'lead', hook: 'lead', keys: 'chords', harmony: 'chords', pads: 'pad', counter: 'answer', 'counter melody': 'answer', arpeggio: 'arp', drum: 'drums', beat: 'drums', 808: 'bass', noise: 'texture' }[w] || ''; };
  const wishes = {}, extra = {};
  for (const [k, v] of Object.entries(isMap(s.sounds) ? s.sounds : {})) { const r = roleOf(k); if (r) wishes[r] = { ...(isMap(v) ? v : { [r === 'drums' ? 'kit' : 'sound']: String(v) }) }; else extra[k] = isMap(v) ? v : { sound: String(v) }; }
  for (const x of Array.isArray(s.sounds) || typeof s.sounds === 'string' ? listOf(s.sounds) : []) { const found = soundOf(x); if (!found) throw no(`There is no sound “${x}”; there are ${Object.keys(SOUNDS).join(', ')}`); const r = [found.group === 'bass' ? 'bass' : found.group === 'lead' ? 'lead' : found.group === 'fx' ? 'texture' : /pad|strings|choir/.test(found.name) ? 'pad' : 'chords', 'answer', 'arp'].find((q) => !wishes[q]); if (r) wishes[r] = { sound: found.name }; else extra[x] = { sound: x }; }
  for (const [k, v] of Object.entries(given2)) { const r = roleOf(k); if (r) wishes[r] = { ...wishes[r], ...(isMap(v) ? v : { sound: String(v) }) }; else if (drumOf(k) && !v?.sound) { const { patterns: _q, pattern: _q1, ...how } = isMap(v) ? v : {}; wishes.drums = { ...wishes.drums, mix: { ...wishes.drums?.mix, [drumOf(k)]: how } }; } else extra[k] = v; }
  const out = new Set(listOf(s.without).flatMap((x) => [roleOf(x), drumOf(x), x.toLowerCase()]).filter(Boolean));
  if (s.only) { // "only piano": that instrument plays the chords and the tune; "only drums and bass": just these
    const say = String(Array.isArray(s.only) ? s.only.join(',') : s.only).split(/\s*(?:,|\+|&|\band\b)\s*/).filter(Boolean), stay = new Set(say.map((x) => roleOf(x)).filter(Boolean)), them = say.filter((x) => !roleOf(x)).map((x) => soundOf(x)).filter(Boolean);
    for (const x of them) { const r = [x.group === 'bass' ? 'bass' : x.group === 'fx' ? 'texture' : x.group === 'lead' ? 'lead' : 'chords', 'lead', 'answer', 'pad'].find((q) => !stay.has(q)); if (r) { stay.add(r); wishes[r] = { sound: x.name, ...wishes[r] }; } }
    const tuned = them.filter((x) => !['bass', 'fx'].includes(x.group));
    if (tuned.length) for (const r of ['chords', 'lead', ...(tuned.length === 1 ? ['arp'] : [])]) if (!stay.has(r)) { stay.add(r); wishes[r] = { sound: tuned[r === 'chords' ? tuned.length - 1 : 0].name, ...wishes[r] }; }
    if (stay.size) for (const r of [...ROLES, 'drums']) if (!stay.has(r) && !wishes[r]) out.add(r);
  }
  for (const w of Object.values(wishes)) if (w.sound) used.add(soundOf(w.sound)?.name);
  const LEVEL = { bass: { vol: ['hip', 'afro', 'jazz'].includes(family) ? 1 : 0 }, lead: { vol: 1.5, reverb: 0.26, delay: soft ? 0.1 : 0.2 }, chords: {}, pad: { vol: -1.5, width: 1.3, open: true, voices: 3 }, answer: { vol: -1, pan: -0.32, reverb: 0.3 }, arp: { vol: -3, pan: 0.36, delay: 0.2 }, texture: {} };
  for (const r of ROLES) {
    const all = players[r].split(/,\s*/).filter(Boolean);
    if (out.has(r) || (!all.length && !wishes[r])) continue;
    const free = all.filter((x) => !used.has(x)), liked = free.filter((x) => moods.some((m) => m.like.test(x))), name = wishes[r]?.sound || pick(r, liked.length ? [...liked, ...liked, ...(r === 'bass' ? [] : free)] : free.length ? free : all);
    used.add(soundOf(name)?.name);
    tracks[r] = { ...LEVEL[r], ...wishes[r], sound: name, patterns: {} };
  }
  // A piano, a harp or a guitar alone has two hands: without the left one there is a tune with chords and nothing under it.
  const alone = [...new Set(Object.values(tracks).map((t) => soundOf(t.sound)?.name))], hands = !tracks.bass && (out.has('drums') || !DRUM[family]) && !wishes.drums && !Object.keys(extra).length && tracks.lead && tracks.chords && alone.length === 1 && HANDS.test(alone[0]) ? alone[0] : null;
  if (hands) {
    const guitar = /guitar/.test(hands), how = three ? 'waltz' : guitar ? 'picked' : family === 'jazz' ? 'stride' : soft || energy < 0.45 || family === 'film' ? 'calm' : 'song', L = Object.fromEntries(Object.entries(LEFT[how]).map(([k, t]) => [k, grid === 16 || three ? t : evened(t, grid)]));
    if (guitar && how === 'waltz') L.verse = L.hook;
    // From G1 to F#2 on the keys, from E2 on for the lowest string of a guitar.
    tracks.bass = { sound: hands, vol: 1, pedal: true, centre: guitar ? 49 : 40, ...(guitar ? {} : { pan: -0.12 }), patterns: L };
    delete tracks.arp; delete tracks.pad; delete tracks.answer;
    tracks.chords = { ...tracks.chords, voices: 3, vol: (parseFloat(tracks.chords.vol) || 0) - 4 };
    tracks.lead = { ...tracks.lead, pedal: !guitar, vol: (parseFloat(tracks.lead.vol) || 0) + 0.5 };
  }
  const written = Object.fromEntries(Object.entries(wishes).filter(([r, w]) => r !== 'drums' && (w.patterns || w.pattern)).map(([r, w]) => [r, w.patterns || w.pattern]));

  // Drums
  const D = three || grid === 12 ? DRUM.three : DRUM[family], noDrums = out.has('drums') || !D || (family === 'none' && !wishes.drums);
  const fit = (t) => String(t).split('|').map((b) => (b.length === grid ? b : b.slice(0, grid).padEnd(grid, '.'))).join('|');
  const kicks = D?.kick.length ? D.kick.map(fit) : [], kickA = kicks.length ? pick('kick', kicks) : '', kickB = kicks.length ? pick('second kick', kicks.length > 1 ? kicks.filter((k) => k !== kickA) : kicks) : '';
  if (!noDrums) {
    const hatA = D.hat.length ? fit(pick('hat', D.hat)) : '', hatB = D.hat.length ? fit(pick('second hat', D.hat.length > 1 ? D.hat.filter((h) => fit(h) !== hatA) : D.hat)) : '', ride = D.ride && fit(pick('ride', D.ride));
    const kit = (kick, hat, more, { ghosts = false } = {}) => {
      const p = {};
      if (kick) { const b = barsOf(kick, 4); b[3] = family === 'four' ? put(b[3].slice(0, grid - 2) + '..', grid - 1, energy > 0.6 ? 'x' : '.') : put(put(b[1 % b.length], grid - 2, 'x'), grid - 5, 'o'); p.kick = b.join('|'); }
      for (const [v, t] of Object.entries(D.back)) { const b = barsOf(fit(t), 4); if (/snare|clap|rim/.test(v) && family !== 'half') { b[3] = put(b[3], grid - 1, 'o'); if (ghosts) b[1] = put(b[1], grid - 9, 'o'); } else if (v === 'hat') b[3] = put(b[3], grid - 2, 'o'); p[v] = b.join('|'); }
      if (hat) { const b = barsOf(hat, 4); b[3] = `${b[3].slice(0, grid - 4)}${family === 'half' || family === 'drill' ? 'x3x6' : soft ? 'x.o.' : 'xxx.'}`; p.hat = b.join('|'); }
      if (ride) p.ride = barsOf(ride, 4).join('|');
      for (const v of more) if (D.more[v]) { const b = barsOf(fit(D.more[v]), 4); if (/hat|ride/.test(v)) b[3] = `${b[3].slice(0, grid >> 1)}${b[3].slice(grid >> 1).replace(/[xo](?=[^xo]*$)/, '.')}`; p[v] = b.join('|'); }
      return p;
    };
    const extras = Object.keys(D.more).filter((v) => !(family === 'film' && v === 'snare' && energy < 0.65)), first = family === 'film' && extras.includes('snare') ? 'snare' : extras.length ? pick('extra', extras) : '', others = extras.filter((v) => v !== first && !(v === 'ride' && energy < 0.6)), v0 = kit(kickB, hatB, [], {}), roll = perBar === 4 ? 'x...x...x...x...|x...x...x...x...|x.x.x.x.x.x.x.x.|xxxxxxxxx2x2x3x4' : 'x...x...x...|x...x...x...|x.x.x.x.x.x.|xxxxxxx2x3x4';
    const hatC = hatA && hatB ? `${hatB.split('|')[0]}|${hatA.split('|').at(-1)}` : hatA, kickC = kickA && kickB && family !== 'four' ? `${kickA.split('|')[0]}|${kickB.split('|').at(-1)}` : kickA;
    const patterns = { hook: kit(kickA, hatA, [first]), hook2: kit(kickC, hatC, [first], { ghosts: true }), full: kit(kickA, hatA, [first, ...others.slice(0, 2)], { ghosts: true }), verse: v0, verse3: kit(kickC, hatC, [], { ghosts: true }), verse2: kit(kickB, hatA, [pick('verse extra', extras.length ? extras : [''])], { ghosts: true }), sparse: Object.fromEntries(Object.entries(D.sparse).map(([v, t]) => [v, fit(t)])), build: { ...(D.back.tomlow ? { tomlow: roll } : { snare: roll.replace(/x/g, 'o').replace(/^[^|]*\|[^|]*/, fit('................|............o...')) }), ...(hatB ? { hat: hatB } : {}), ...(family === 'four' ? { kick: `${fit('X...X...X...X...')}|${fit('X...X...X...X...')}|${fit('X...X...X...X...')}|${'.'.repeat(grid)}` } : {}) } };
    if (family === 'film') { // drums that wait for the theme, and stay soft when the scene is
      const wait = { tomlow: `${fit('X...............')}|${fit('X.......x.......')}|${fit('X...............')}|${fit('X.....x.x...x...')}` };
      patterns.verse = patterns.verse3 = wait; patterns.verse2 = { ...wait, tommid: `${fit('....x.....x.....')}|${fit('......x.........')}` };
      if (energy < 0.6) { patterns.hook = patterns.hook2 = patterns.verse2; patterns.full = { ...patterns.verse2, ...(D.more.crash ? { crash: fit(D.more.crash) } : {}) }; }
    }
    if (['film', 'back'].includes(family)) { const last = `${('.'.repeat(grid) + '|').repeat(3)}X${'.'.repeat(grid - 1)}`; patterns.end = { [family === 'film' ? 'tomlow' : 'kick']: last, crash: last }; }
    for (const p of Object.values(patterns)) for (const v of Object.keys(p)) if (out.has(v)) delete p[v];
    const { patterns: mine, pattern, ...rest } = wishes.drums || {};
    // What is written for the drums is the hook's and the verse's; one of these names replaces just that.
    const m = isMap(mine) ? mine : mine || pattern ? { hook: mine || pattern } : {}, flat = Object.keys(m).some((k) => drumOf(k)) && !Object.values(m).some(isMap) ? { hook: m } : m, names = Object.keys(flat), known = names.filter((k) => patterns[k]);
    if (names.length && !known.length) { patterns.hook = patterns.full = flat[names[0]]; patterns.verse = patterns.verse2 = patterns.verse3 = flat[names[1] || names[0]]; patterns.hook2 = patterns.hook; } else for (const k of names) {
      // With a kick in it, it is a groove of their own; hats alone only take the place of the hats.
      const v = flat[k], whole = !isMap(v) || !patterns[k] || Object.keys(v).some((x) => drumOf(x) === 'kick'), mine2 = isMap(v) ? Object.fromEntries(Object.entries(v).map(([x, t]) => [drumOf(x) || x, t])) : v;
      patterns[k] = whole ? mine2 : { ...patterns[k], ...mine2 };
      // A bar or two that go round for a minute get a small turn at the end of each four.
      if (isMap(mine2) && typeof mine2.hat === 'string' && !/%/.test(mine2.hat)) { const b = mine2.hat.split('|').map((x) => x.replace(/\s/g, '')); if (b.length < 3 && b.every((x) => x.length === grid)) { const f = barsOf(b.join('|'), 4); f[3] = `${f[3].slice(0, grid - 2)}${soft ? 'o.' : 'xx'}`; patterns[k] = { ...patterns[k], hat: f.join('|') }; } } if (k === 'hook' && !flat.hook2) patterns.hook2 = patterns.hook; if (k === 'verse' && !flat.verse3) patterns.verse3 = patterns.verse; if (k === 'hook') patterns.full = flat.full || (isMap(patterns.hook) ? { ...Object.fromEntries(others.slice(0, 2).filter((v) => D.more[v] && !out.has(v)).map((v) => [v, fit(D.more[v])])), ...patterns.hook } : flat[k]); if (k === 'verse') patterns.verse2 = flat.verse2 || flat[k]; }
    tracks.drums = { kit: genre.kit, ...rest, patterns };
  }

  // Bass: on the kicks, mostly the root, with a way to the next chord at the end of each four bars.
  const slide = tracks.bass && SOUNDS[soundOf(tracks.bass.sound)?.name]?.mono ? '~' : '';
  const onKicks = (kick, what) => barsOf(kick, 4).map((bar, b) => {
    const at = [...bar].map((c, i) => (c === '.' ? -1 : i)).filter((i) => i >= 0), rnd = random(`${seed}·bass ${what} ${b % 2}`), long = family === 'half' || family === 'drill' || family === 'break';
    if (at[0] !== 0) at.unshift(0);
    if (b === 3 || (!long && b === 1)) { if (at[at.length - 1] < grid - 3) at.push(grid - 2); }
    let t = '';
    at.forEach((a, i) => { const end = at[i + 1] ?? grid, room = end - a, len = Math.max(1, Math.min(room, long ? 7 : room > 4 ? room - 2 : room)), last = i === at.length - 1 && i > 0, tone = !i ? '1' : last ? (b === 3 ? '5' : ['8', '5', '1', '7'][Math.floor(rnd() * 4)]) : ['1', '1', '5', '1', '8'][Math.floor(rnd() * 5)]; t += ` ${tone}${last && b % 2 ? slide : ''}${room <= 2 && !last ? '*' : ''}:${len}${room > len ? ` .:${room - len}` : ''}`; });
    return t.trim();
  }).join(' | ');
  if (hands) { /* the left hand has its own */ } else if (tracks.bass && !written.bass && tracks.bass.sound && soundOf(tracks.bass.sound)?.name === 'timpani') {
    // Timpani mark the bars, they do not walk.
    tracks.bass.patterns = { verse: `1!:4 .:${grid - 4} | .:${grid}`, hook: `1!:4 .:${grid - 8} 1:4 | 1!:4 .:${grid - 8} 1:2 1:2`, long: `1!:4 .:${grid - 4}` };
  } else if (tracks.bass && !written.bass) {
    const eights = '1!:2 1:2 1:2 1:2 1!:2 1:2 1:2 8:2 | 1!:2 1:2 1:2 1:2 1!:2 1:2 5:2 7:2';
    const B = three ? ['1:12', '1:4 5:4 8:4 | 1:8 5:4'] : { four: [pick('bass line', ['auto offbeat', '.:2 1:2* .:2 1:2* .:2 1:2* 8:1* 1:1* 5:2*', '1:3* .:3 1:2* .:2 5:2* .:2 8:2*']), pick('bass drop', ['1:1* .:1 1:2* .:1 1:1* 8:2* .:2 1:2* 5:2* 7:2* | 1:1* .:1 1:2* .:1 1:1* 8:2* .:2 5:2* 8:2* .:2', 'auto octaves', '.:2 1:2 .:1 1:1* .:2 .:2 1:2 8:2* 5:2*'])], jazz: ['auto walking', 'auto walking'], film: ['auto root', '1:4! 1:2* 1:2* 1:4 5:4 | 1:4! 1:2* 1:2* 8:4 5:4'], none: ['auto root', 'auto root'] }[family] || (genre.key === 'synthwave' ? ['1:2* 1:2* 1:2* 1:2* 1:2* 1:2* 1:2* 1:2*', eights] : genre.key === 'rock' ? [onKicks(kickB, 'verse'), eights] : kickA ? [onKicks(kickB, 'verse'), onKicks(kickA, 'hook')] : ['auto root', 'auto root']);
    tracks.bass.patterns = { verse: B[0], hook: B[1], long: 'auto root' };
  }

  // Chords, pad, arpeggio
  const comp = hands && family !== 'jazz' ? [['x:' + grid], [family === 'back' && !three ? 'x:8 x:8' : 'x:' + grid]] : COMP[three ? 'three' : family] || COMP.back, held = `x:${grid}`;
  if (tracks.chords && !written.chords) { const still = /pad|strings$|choir/.test(tracks.chords.sound); tracks.chords.patterns = { verse: still ? held : pick('comping', comp[0]), hook: still ? held : pick('hook comping', comp[1]), long: held }; }
  if (tracks.pad && !written.pad) tracks.pad.patterns = { long: held };
  if (tracks.arp && !written.arp) tracks.arp.patterns = { arp: three ? '1:2 5:2 8:2 10:2 8:2 5:2' : pick('arpeggio', ['1:2 5:2 8:2 10:2 12:2 10:2 8:2 5:2', '.:2 8:1* 5:1* .:2 10:2 .:2 8:1* 5:1* 3:2 .:2', '8:3* 5:3* 3:2* 8:3* 5:3* 10:2*', '5:1* 8:1* 10:1* 8:1* .:4 5:1* 8:1* 12:1* 10:1* .:4', '10:2* .:2 8:2* 5:2* .:2 8:2* .:2 5:2*']) };
  if (tracks.texture && !written.texture) tracks.texture.patterns = { long: soundOf(tracks.texture.sound)?.group === 'fx' || three ? `c4:${grid}` : soundOf(tracks.texture.sound)?.group === 'chords' ? `5?:${grid}` : '.:4 8:2* .:4 5:2* .:2 3:2* | .:6 5:2* .:4 8:2* .:2' };

  const has2 = (r) => !!tracks[r];

  // The melody
  const centreOf = (r) => { const x = soundOf(tracks[r].sound); if (x?.name === 'cello') return r === 'lead' ? 60 : 55; return (x?.group === 'lead' ? x.centre : (x?.centre || 60) + 12) + (r === 'answer' && x?.centre > 60 ? -3 : 0); };
  const progOf = (name) => progression(chords[name], key, `chords “${name}”`), chordIn = (prog, beat) => { const set = prog[Math.floor(beat / perBar + 1e-6) % prog.length]; return set[Math.min(set.length - 1, Math.floor(((beat % perBar) / perBar) * set.length + 1e-6))]; };
  const tones = (c) => c.pitches.map((x) => mod(c.root + x));
  /** The nearest tone of the chord when it would grate: long, or on the beat, and a half step above one of its tones. */
  const settle = (p, c, { sure = false } = {}) => { const t = tones(c), pc = mod(p); if (t.includes(pc)) return p; if (!sure && !t.some((x) => mod(pc - x) === 1 || mod(x - pc) === 1) && inKey(key, p)) return p; return t.map((x) => near(x, p)).sort((a, b) => Math.abs(a - p) - Math.abs(b - p) || b - a)[0]; };
  const ideas = () => { const centre = 72, start = near(chordIn(progOf('hook'), 0).root + [0, 3, 7][Math.floor(random(`${seed}·start`)() * 3)], centre), t = pick('motif', IDEAS), base = inKey(key, start) ? start : step(key, start, 1); let at = 0; const notes = []; t.split('|').forEach((b, k) => { at = k * perBar; for (const w of b.trim().split(' ')) { const [x, l] = w.split(':'), length = Number(l) / 4; if (x !== '.' && at < (k + 1) * perBar) notes.push({ at, length: Math.min(length, (k + 1) * perBar - at), pitch: Number(x) ? step(key, base, Number(x)) : base }); at += length; } }); return { bars: 2, notes }; };
  let motif = null;
  if (s.motif) {
    const read = line(evened(Array.isArray(s.motif) ? s.motif.join(' | ') : s.motif, grid), perBar, 'motif'), prog = progOf('hook');
    const notes = read.hits.map((h) => { const w = h.what.find((x) => !x.chord) || { degree: 1, oct: 0 }, c = chordIn(prog, h.at); return { at: h.at, length: h.length, vel: h.vel, pitch: w.pitch ?? near(c.root, 69) + degreeOf(c, w.degree) + 12 * w.oct + (w.bend || 0) }; }).filter((x) => Number.isFinite(x.pitch));
    if (notes.length > 1) motif = { bars: Math.min(8, read.bars), notes };
  }
  motif ??= ideas();
  if (motif.bars === 1) { // said once and said again with another end
    const again = motif.notes.map((x) => ({ ...x, at: x.at + perBar })), last = again[again.length - 1];
    if (last) { last.pitch = step(key, last.pitch, random(`${seed}·end`)() < 0.5 ? 2 : -2); last.length = Math.max(last.length, Math.min(1.5, 2 * perBar - last.at)); }
    motif = { bars: 2, notes: [...motif.notes, ...again] };
  }
  const unit = motif.bars > 2 ? motif.bars : 2, high = Math.max(...motif.notes.map((x) => x.pitch)), low = Math.min(...motif.notes.map((x) => x.pitch));
  const place = (notes, centre) => { const by = Math.round((centre + 2 - (high + low) / 2) / 12) * 12; return notes.map((x) => ({ ...x, pitch: x.pitch + by })); };
  const first = motif.notes.filter((x) => x.at < perBar), second = motif.notes.filter((x) => x.at >= perBar && x.at < 2 * perBar);
  /** Two bars that answer: the motif on other steps, and its second bar runs to a tone that comes to rest. */
  const answer = (by) => { const a = first.map((x) => ({ ...x, pitch: step(key, x.pitch, by) })), end = a[a.length - 1] || motif.notes[0]; const run = second.filter((x) => x.at < 1.5 * perBar - 0.2).slice(0, 3).map((x) => ({ ...x, pitch: step(key, x.pitch, by > 0 ? 1 : -1) })), from = run.length ? Math.max(1.5 * perBar, Math.ceil(run[run.length - 1].at + 0.5)) : perBar; return [...a, ...run.map((x) => ({ ...x, length: Math.min(x.length, from - x.at) })), { at: from, length: Math.min(perBar * 0.62, 2 * perBar - from - 0.25), pitch: step(key, (run[run.length - 1] || end).pitch, by > 0 ? -1 : 1), rest: true, vel: 0.8 }]; };
  /** Up to the highest tone, held, and home. */
  const peak = () => { const a = first.map((x) => ({ ...x, pitch: step(key, x.pitch, 2) })), top = step(key, high, 2), cut = a.filter((x) => x.at < perBar / 2), t = second[0]?.pitch ?? high; return [...cut, { at: perBar / 2, length: perBar / 2 - 0.25, pitch: top, vel: 1, top: true }, { at: perBar, length: 0.5, pitch: step(key, top, -1) }, { at: perBar + 0.5, length: 0.5, pitch: t < top ? step(key, top, -3) : t }, { at: perBar + 1, length: perBar * 0.5, pitch: key.root + 12 * Math.round((((high + low) / 2) - key.root) / 12), rest: true, vel: 0.85 }]; };
  const text = (notes, bars) => {
    const own2 = notes.filter((x) => x.at < bars * perBar - 1e-6).sort((a, b) => a.at - b.at), res = [];
    for (let b = 0; b < bars; b++) {
      const from = b * perBar, here = own2.filter((x) => x.at >= from - 1e-6 && x.at < from + perBar - 1e-6); let at = 0, t = '';
      const f = (x) => +(x * 4).toFixed(3);
      here.forEach((x, i) => { const on = x.at - from, end = Math.min(here[i + 1] ? here[i + 1].at - from : perBar, on + x.length); if (end - on < 0.02 || on < at - 1e-6) return; if (on - at > 0.01) t += ` .:${f(on - at)}`; t += ` ${nameOf(x.pitch, key.flats).toLowerCase()}${x.vel >= 0.95 ? '!' : x.vel && x.vel < 0.55 ? '?' : ''}:${f(end - on)}`; at = end; });
      if (perBar - at > 0.01) t += ` .:${f(perBar - at)}`;
      res.push(t.trim());
    }
    return res.join(' | ');
  };
  const over = (notes, from, prog) => notes.map((x) => { const at = x.at + from, c = chordIn(prog, at), then = chordIn(progOf('hook'), x.at); if (s.motif && motif.notes.includes(x) && then.root === c.root && String(then.pitches) === String(c.pitches)) return { ...x, at }; return { // their own motif over its own chords stays as it is
      ...x, at, pitch: x.rest ? settle(x.pitch, c, { sure: true }) : x.length >= 0.75 || x.at % 1 === 0 ? settle(x.pitch, c) : x.pitch }; });
  /** The tune over so many bars: said, answered, said again, carried to its peak and brought home; the second time round with more in it. */
  const tune = (bars, name, centre, { more = false } = {}) => {
    const prog = progOf(name), res = [], up = random(`${seed}·answer`)() < 0.5 ? 2 : -2;
    if (unit > 2) for (let b = 0; b < bars; b += unit) res.push(...over(motif.notes, b * perBar, prog));
    else for (let b = 0, k = 0; b < bars; b += 2, k++) { const last = b + 2 >= bars; let u = last ? peak() : k % 4 === 0 || k % 4 === 2 ? motif.notes : k % 4 === 1 ? answer(up) : peak(); if ((more || k >= 4) && !last && k % 2 === 0) u = [...u.slice(0, -1), ...((x) => (x.length >= 1 ? [{ ...x, length: x.length / 2 }, { ...x, at: x.at + x.length / 2, length: x.length / 2, pitch: step(key, x.pitch, 1) }] : [x]))(u[u.length - 1])]; res.push(...over(u, b * perBar, prog)); }
    // Whatever the chords made of it, the highest tone of all is the one that it climbs to.
    const top = res.filter((x) => x.top && x.at >= (bars - 2) * perBar)[0], most = Math.max(...res.filter((x) => x !== top).map((x) => x.pitch));
    if (top && top.pitch <= most) { const c = chordIn(prog, top.at); top.pitch = Math.min(...tones(c).map((t) => { let y = near(t, most); while (y <= most) y += 12; return y; })); }
    return place(res, centre);
  };
  /** A word of it here and there, so that the verse belongs to the hook and leaves room. */
  const hint = (bars, name, centre, every = 4) => { const prog = progOf(name), res = []; for (let b = 0; b < bars; b += every) { res.push(...over(first, (b + every - 2) * perBar, prog)); const l = res[res.length - 1]; if (l && b + every >= bars) l.length = Math.max(l.length, 1); } return place(res, centre); };
  /** The same tones twice as slow. */
  const slow = (bars, name, centre) => { const prog = progOf(name), wide = motif.notes.filter((x) => x.at < perBar * Math.min(2, unit)).map((x) => ({ ...x, at: x.at * 2, length: x.length * 2 })), res = []; for (let b = 0; b < bars; b += 4) res.push(...over(wide, b * perBar, prog)); return place(res.filter((x) => x.length >= 0.5), centre); };
  /** What answers in the rests of the tune: the first tones of the motif, small, on tones of the chord. */
  const reply = (t, prog, bars) => {
    const res = [], short = first.slice(0, 3);
    t.forEach((x, i) => {
      const from = Math.ceil((x.at + Math.min(x.length, 2)) * 2) / 2, to = t[i + 1]?.at ?? bars * perBar, room = to - from;
      if (room < 1 || !short.length || to >= bars * perBar - 0.01) return;
      const start = short[0].at, span = short[short.length - 1].at - start || 1, k = Math.min(1, (room - 0.5) / span);
      for (const y of k >= 0.5 ? short.map((z) => ({ at: from + Math.round((z.at - start) * k * 4) / 4, pitch: z.pitch })) : [{ at: from, pitch: x.pitch }]) if (y.at < to - 0.2) res.push({ at: y.at, length: 0.5, vel: 0.6, pitch: settle(y.pitch, chordIn(prog, y.at), { sure: true }) });
    });
    return res.filter((x, i) => !i || x.at > res[i - 1].at);
  };
  /** A third or so below the long tones. */
  const below = (notes, prog) => notes.filter((x) => x.length >= 0.7).map((x) => { const c = chordIn(prog, x.at), t = tones(c).map((y) => near(y, x.pitch - 4)).filter((y) => x.pitch - y >= 3); return { ...x, vel: 0.6, pitch: t.sort((a, b) => b - a)[0] ?? x.pitch - 12 }; });

  // Part by part. Rain once is enough.
  if (has2('texture') && !wishes.texture && Object.values(extra).some((x) => soundOf(isMap(x) ? x.sound : x)?.group === 'fx')) delete tracks.texture;
  const sections = [], count = {}, many = form.filter((f) => f.part === 'hook').length, called = CALLED[family] || {}, own3 = Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, isMap(v) ? v : { sound: String(v) }]));
  const pats = (r) => (tracks[r] ? tracks[r].patterns : {}), has = (r) => !!tracks[r];
  form.forEach((f, i) => {
    const k = (count[f.part] = (count[f.part] || 0) + 1), play = {}, next = form[i + 1], end = !next, last = f.part === 'hook' && k === many && many > 1, first2 = !i, big = !soft && energy >= 0.45;
    const sec = { name: `${called[f.part] || f.part[0].toUpperCase() + f.part.slice(1)}${k > 1 ? ` ${k}` : ''}`, bars: f.bars, chords: chords[f.part] ? f.part : f.part === 'hook' || f.part === 'build' && split(chords.verse).length < 2 ? 'hook' : f.part === 'bridge' ? 'bridge' : 'verse', play, auto: {} };
    const on = (r, p) => { if (has(r)) play[r] = written[r] ? true : p; }, sing = (r, id, notes) => { if (!has(r) || (written[r] && !pats(r)[id])) { if (has(r)) play[r] = true; return; } pats(r)[id] = text(notes, f.bars); play[r] = id; };
    if (has('texture')) on('texture', 'long');
    if (f.part === 'intro') {
      const who = pick('intro', ['chords', 'arp', 'pad']), lone = has(who) ? who : has('chords') ? 'chords' : 'pad';
      on(lone, lone === 'arp' ? 'arp' : lone === 'chords' ? 'verse' : 'long');
      if (lone !== 'chords' || family === 'four') on('pad', 'long');
      if (lone === 'pad' && !has('arp')) on('chords', 'long');
      if (has('lead')) sing('lead', `intro${k}`, hint(f.bars, sec.chords, centreOf('lead'), Math.min(4, Math.max(2, f.bars))));
      if (has('drums') && (family === 'four' || (f.bars >= 4 && pick('intro drums', [0, 1, 1])))) on('drums', 'sparse');
      sec.auto[lone] = { cutoff: [soft ? 1200 : 500, 9000] };
      if (big) sec.fx = 'riser';
      if (has('drums') && !big) sec.fill = true;
    } else if (f.part === 'verse') {
      on('drums', k > 1 ? 'verse2 verse' : 'verse verse3'); on('bass', 'verse'); on('chords', k > 1 ? 'hook' : 'verse');
      if (k > 1) { on(has('arp') ? 'arp' : 'pad', has('arp') ? 'arp' : 'long'); if (has('answer')) sing('answer', `verse${k}`, hint(f.bars, 'verse', centreOf('answer'), 2)); } else if (has('answer')) sing('answer', 'verse1', hint(f.bars, 'verse', centreOf('answer')));
      // The tune looks in on the verse: lower and in pieces the first time, more of it the second.
      if (has('lead') && !(k === 1 && f.bars < 8)) { const at = k > 1 ? 0 : (f.bars / 2) * perBar, res = []; for (let b = at; b < f.bars * perBar - 0.1; b += 4 * perBar) res.push(...over([...first, ...second.slice(0, 2)], b, progOf('verse'))); if (res.length) sing('lead', `verse${k}`, place(res, centreOf('lead')).map((x) => ({ ...x, vel: 0.62 }))); }
      if (next && next.part !== 'build') { sec.fill = has('drums'); if (big) sec.fx = 'riser1'; }
    } else if (f.part === 'build') {
      on('drums', 'build'); on('chords', 'verse'); on('pad', 'long'); on('arp', 'arp');
      if (has('pad')) sec.auto.pad = { cutoff: [500, 9000], vol: [-6, 1] };
      if (has('arp')) sec.auto.arp = { cutoff: [900, 11000] };
      sec.fx = big ? 'riser4 stop' : 'stop';
    } else if (f.part === 'hook') {
      on('drums', last ? 'full hook2' : 'hook hook2'); on('bass', 'hook'); on('chords', 'hook'); if (energy > 0.3 || last) on('pad', 'long');
      const t = has('lead') ? tune(f.bars, 'hook', centreOf('lead'), { more: k > 1 }) : null;
      if (t) sing('lead', `hook${k}`, t);
      const lots = last || (many === 1 && energy > 0.7);
      if (has('answer') && t) { const r2 = reply(t, progOf('hook'), f.bars), lower = lots ? below(t, progOf('hook')).filter((x) => !r2.some((y) => y.at < x.at + x.length && y.at + y.length > x.at)) : [], both = [...r2, ...lower].sort((a, b) => a.at - b.at); if (both.length) sing('answer', `hook${k}`, place(both, centreOf('answer') - 3)); }
      if (lots || k > 1 || wishes.arp) on('arp', 'arp');
      if (wishes.pad) on('pad', 'long');
      if (big && !first2) sec.fx = 'impact crash'; else if (!soft && has('drums')) sec.fx = 'crash';
      sec.fill = has('drums') && (!!next || loop);
    } else if (f.part === 'bridge') {
      if (family !== 'none') on('drums', 'sparse'); on('pad', 'long'); if (!has('pad') || soft) on('chords', 'long'); on('bass', 'long');
      const who = has('answer') ? 'answer' : 'lead'; if (has(who)) sing(who, `bridge${k}`, slow(f.bars, 'bridge', centreOf(who)));
      if (has('pad')) sec.auto.pad = { cutoff: [7000, 1800] };
      if (next) { sec.fx = big ? 'downlifter riser stop' : 'stop'; }
    } else {
      on('chords', 'long'); if (!soft || !has('chords')) on('pad', 'long'); if (f.bars >= 4 && family === 'four') on('drums', 'sparse');
      if (has('lead')) { const prog = progOf('verse'), a = over(first, 0, prog); sing('lead', `outro${k}`, place([...a, { at: Math.max(1, f.bars - 1) * perBar, length: perBar * 0.9, pitch: key.root + 12 * Math.round(((high + low) / 2 - key.root) / 12), vel: 0.6 }], centreOf('lead'))); }
      if (family !== 'four' && has('bass')) on('bass', 'long');
      sec.chords = Array.from({ length: f.bars }, (_, b) => (b === f.bars - 1 ? tonic : chords.outro ? split(chords.outro)[b % split(chords.outro).length] : home[b % home.length])).join(' | ');
      // What was loud ends on a hit, all else dies away.
      const hit = has('drums') && tracks.drums.patterns.end && energy >= 0.6 && f.bars === 4;
      if (hit) { on('drums', 'end'); on('bass', 'long'); }
      sec.auto.all = { vol: hit ? [-3, 0] : soft ? [-2, -6] : [-2, -8] };
    }
    // The left hand is there from the first bar to the last, and does more where the piece does.
    if (hands) play.bass = f.part === 'hook' ? (last ? 'full' : 'hook') : f.part === 'verse' && k > 1 || f.part === 'build' ? 'verse hook' : f.part === 'verse' ? 'verse' : 'long';
    if (end && f.part !== 'outro' && !loop && f.bars >= 4) { const p = split(chords[sec.chords]); sec.chords = Array.from({ length: f.bars }, (_, b) => (b === f.bars - 1 ? tonic : p[b % p.length])).join(' | '); }
    for (const [name, t] of Object.entries(own3)) { const where = listOf(t.in).map((x) => PART[x.toLowerCase()]).filter(Boolean); if (where.length ? where.includes(f.part) : ['hook', 'bridge'].includes(f.part) || (f.part === 'verse' && k > 1)) play[name] = true; }
    // Not in a fill either.
    if (play.drums) for (const v of out) if (Object.hasOwn(DRUMS, v)) play.drums = `${play.drums} -${v}`;
    if (!Object.keys(play).length) for (const r of ['chords', 'pad', 'lead', 'drums', 'bass']) if (has(r)) { play[r] = true; break; }
    // The hook is the loudest because the others hold back.
    const back = { intro: -4, verse: -2.6, build: -2.6, bridge: -4, outro: 0 }[f.part];
    if (back && many && !sec.auto.all) sec.auto.all = { vol: [back, f.part === 'build' ? -0.4 : back] };
    // What they want to be special in this part, by its name or by its kind.
    for (const [name, x] of Object.entries(isMap(s.parts) ? s.parts : {})) {
      const m = /^\s*(.+?)\s*(\d+|last)?\s*$/i.exec(name), kind2 = PART[m[1].toLowerCase()], which = m[2] && (/last/i.test(m[2]) ? form.filter((y) => y.part === f.part).length : Number(m[2]));
      if (!isMap(x) || !(sec.name.toLowerCase() === name.trim().toLowerCase() || (kind2 === f.part && (!which || which === k)))) continue;
      const { play: p, auto: a, without: w, ...more } = x;
      Object.assign(sec, more);
      if (a) sec.auto = { ...sec.auto, ...a };
      for (const [t, v] of Object.entries(isMap(p) ? p : {})) { const q = roleOf(t) || t; if (v === false || v === null || v === 'off') { delete play[q]; continue; }
        // "auto", true, or a name that does not exist: what that player usually does in such a part
        // or notes right here
        if (tracks[q] && q !== 'drums' && typeof v === 'string' && /^auto \w|:\d/.test(v)) { tracks[q].patterns[`${f.part} own`.replace(' ', '')] = v; play[q] = `${f.part}own`; continue; }
        const names = Object.keys(tracks[q]?.patterns || {}), usual = [play[q], f.part, `${f.part}${k}`, 'verse', 'hook', 'long', 'arp'].find((y) => y && (y === play[q] || names.includes(y)));
        play[q] = q in tracks && !String(v).split(/[\s,]+/).filter((y) => !/^[-+]/.test(y)).every((y) => names.includes(y)) ? usual || names[0] : v;
      }
      for (const t of listOf(w)) { delete play[roleOf(t) || t]; if (drumOf(t) && play.drums) play.drums = `${play.drums} -${drumOf(t)}`; }
    }
    // A lone piano needs no riser.
    if (s.only && sec.fx && noDrums) { sec.fx = /stop/.test(sec.fx) ? 'stop' : ''; if (!sec.fx) delete sec.fx; }
    for (const t of Object.keys(sec.auto)) if (t !== 'all' && !play[t] && (ROLES.includes(t) || has(t))) delete sec.auto[t];
    if (!Object.keys(sec.auto).length) delete sec.auto;
    sections.push(sec);
  });
  for (const [r, p] of Object.entries(written)) { tracks[r].patterns = p; delete tracks[r].pattern; }
  // Nobody stands there who never plays, nor a pattern that nobody needs.
  const all = { ...tracks, ...own3 };
  for (const k of Object.keys(all)) if (!sections.some((x) => x.play[k])) delete all[k];
  if (hands && all.bass) { // by the name that a player gives it
    all['left hand'] = all.bass; delete all.bass;
    for (const x of sections) if ('bass' in x.play) { x.play['left hand'] = x.play.bass; delete x.play.bass; if (x.auto?.bass) { x.auto['left hand'] = x.auto.bass; delete x.auto.bass; } }
  }
  const { motif: _m, mood: _o, length: _l, form: _f, seed: _s, sounds: _u, without: _w, bars: _b, only: _y, parts: _p, ...rest } = s;
  // A little quieter than the loudest records, so that the hook can still stand out from the verse.
  return { ...(hands && genre.swingOn !== 8 ? { loose: 2 } : {}), loudness: genre.target <= -14 ? genre.target : Math.max(-14, genre.target - (energy > 0.8 ? 1 : 2)), ...rest, genre: genre.key, tempo, key: keyName, meter, chords, tracks: all, sections };
}

/** What was made of a sketch, in few words, so that a change can name it. */
function told(full) {
  const tune = full.sections.map((x) => full.tracks.lead?.patterns?.[x.play.lead]).filter(Boolean).sort((a, b) => b.length - a.length)[0], of = full.tracks.drums?.patterns?.hook, drums = isMap(of) ? Object.entries(of).slice(0, 5).map(([v, t]) => `${v} ${String(t).split('|').slice(0, 2).join('|')}`).join(', ') : '';
  return `Arranged from the sketch: ${full.sections.map((x) => `${x.name} ${x.bars} (${Object.keys(x.play).join(', ')})`).join('; ')}. Sounds: ${Object.entries(full.tracks).map(([k, t]) => `${k} ${t.sound || t.kit}`).join(', ')}.${typeof tune === 'string' ? ` The tune of the hook: ${tune.split(' | ').slice(0, 8).join(' | ')}.` : ''}${drums ? ` Drums of the hook, first bars: ${drums}.` : ''}`;
}

module.exports = { arrange, told, isSketch, FORMS, PLAYERS };
