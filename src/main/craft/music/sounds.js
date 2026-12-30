'use strict';
// The instruments that Bob's own engine has: what each is called in a score, which General MIDI sound comes closest, where it
// plays, how loud it stands in a mix, and with which numbers ./voices.js makes it.
//
//   level   how loud it stands, in LU below the kick, before a genre or a score changes it
//   centre  the pitch around which chords and melodies are laid when only chord tones are written
//   voice   [name in ./voices.js, numbers for it]     fx  what belongs to the sound itself, see ./engine.js

const bass = (o) => ({ group: 'bass', centre: 36, level: -1, reverb: 0, delay: 0, duck: 0.35, ...o });
const keys = (o) => ({ group: 'chords', centre: 60, level: -6.5, reverb: 0.18, delay: 0, duck: 0.1, ...o });
const pad = (o) => ({ group: 'chords', centre: 62, level: -9, reverb: 0.35, delay: 0, duck: 0.25, ...o });
const lead = (o) => ({ group: 'lead', centre: 72, level: -5, reverb: 0.2, delay: 0.14, duck: 0.08, ...o });

const SOUNDS = {
  // Basses
  '808 bass': bass({ program: 38, centre: 31, level: 0.5, duck: 0.45, mono: true, voice: ['sub808', { drive: 2.2, decay: 1.5 }], is: /^808(?: sub| slide| bass)*$/ }),
  'distorted 808': bass({ program: 38, centre: 31, level: 0.8, duck: 0.5, mono: true, voice: ['sub808', { drive: 6, decay: 1.3 }], is: /(?:dist|hard|dirty|drill).*808/ }),
  'sub bass': bass({ program: 38, centre: 31, level: 0, mono: true, voice: ['synth', { osc: [['sine', 1], ['tri', 0.22, { oct: 1 }]], cut: 900, env: [0.006, 0.2, 0.9, 0.08], drive: 0.6 }], is: /\bsub\b/ }),
  'synth bass': bass({ program: 38, mono: true, voice: ['synth', { osc: [['saw', 0.7], ['square', 0.45, { cents: 6 }], ['sine', 0.8, { oct: -0 }]], cut: 420, sweep: 1900, fall: 0.16, q: 0.9, env: [0.003, 0.35, 0.55, 0.06], drive: 1.1 }], is: /synth bass|moog|analog bass|electro bass/ }),
  'house bass': bass({ program: 39, duck: 0.5, mono: true, voice: ['synth', { osc: [['saw', 0.55], ['square', 0.4, { cents: -7 }], ['sine', 0.9]], cut: 260, sweep: 1500, fall: 0.11, q: 1.2, env: [0.003, 0.2, 0.45, 0.05], drive: 0.8 }], is: /house bass|pluck(?:ed|y)? bass|bouncy bass/ }),
  'fm bass': bass({ program: 36, mono: true, voice: ['fm', { ratio: 1, index: 2.6, fall: 0.14, tone: 0.35, env: [0.002, 0.7, 0.35, 0.06], sub: 0.6, drive: 0.7 }], is: /fm bass|dx bass|solid bass/ }),
  'reese bass': bass({ program: 39, centre: 33, duck: 0.4, mono: true, voice: ['reese', { cents: 17, cut: 620, drive: 1.8 }], is: /reese|neuro|growl/ }),
  'acid bass': bass({ program: 38, centre: 40, level: -3.5, mono: true, voice: ['synth', { osc: [['saw', 1]], cut: 260, sweep: 2900, fall: 0.17, q: 7, env: [0.002, 0.25, 0.3, 0.04], drive: 1.6, accent: 1 }], delay: 0.08, is: /acid|303/ }),
  'finger bass': bass({ program: 33, centre: 35, duck: 0.2, voice: ['string', { bright: 0.32, sustain: 2.6, pick: 0.23, body: 'bass', sub: 0.55, noise: 0.12 }], is: /finger(?:ed)? bass|electric bass|bass guitar|^bass$/ }),
  'pick bass': bass({ program: 34, centre: 35, duck: 0.15, voice: ['string', { bright: 0.36, sustain: 3, pick: 0.13, body: 'bass', top: 2400, sub: 0.45, noise: 0.16, drive: 0.5 }], is: /pick(?:ed)? bass|rock bass/ }),
  'upright bass': bass({ program: 32, centre: 35, duck: 0.1, voice: ['string', { bright: 0.2, sustain: 1.1, pick: 0.3, body: 'upright', sub: 0.6, noise: 0.3 }], is: /upright|double bass|acoustic bass|contrabass|jazz bass/ }),
  // Keys
  piano: keys({ program: 0, voice: ['piano', { bright: 0.6 }], is: /^(?:grand |acoustic |soft )?piano$/ }),
  'felt piano': keys({ program: 0, voice: ['piano', { bright: 0.22, felt: 1 }], reverb: 0.3, is: /felt|upright piano|lo[- ]?fi piano|dusty piano|sad piano/ }),
  'electric piano': keys({ program: 4, voice: ['epiano', { tine: 0.5, index: 1.1 }], fx: { trem: [4.6, 0.32], chorus: 0.3 }, is: /electric piano|rhodes|e-?piano|\bep\b|\bkeys\b/ }),
  wurlitzer: keys({ program: 4, voice: ['epiano', { tine: 0.16, index: 2.0, reed: 1 }], fx: { trem: [5.6, 0.3], drive: 0.8 }, is: /wurli/ }),
  organ: keys({ program: 16, voice: ['organ', { bars: [0.8, 0.5, 1, 0.55, 0.25, 0.3, 0.1, 0.12, 0.14] }], fx: { leslie: 1 }, duck: 0.2, is: /organ|hammond/ }),
  clavinet: keys({ program: 7, voice: ['string', { bright: 0.8, sustain: 2, pick: 0.08, body: 'none', noise: 0.15 }], fx: { wah: 0.5 }, is: /clav/ }),
  'house stab': keys({ program: 81, voice: ['synth', { osc: [['saw', 0.8, { voices: 3, cents: 11 }], ['square', 0.3, { oct: -1 }]], cut: 700, sweep: 4200, fall: 0.16, q: 1.1, env: [0.002, 0.28, 0.12, 0.1] }], reverb: 0.28, delay: 0.15, duck: 0.3, is: /stab|chord hit/ }),
  // Pads and ensembles
  'warm pad': pad({ program: 89, voice: ['synth', { osc: [['saw', 0.5, { voices: 5, cents: 13 }], ['tri', 0.5, { oct: -1 }]], cut: 1100, sweep: 700, rise: 1.4, q: 0.6, env: [0.5, 1, 0.85, 0.9], drift: 1 }], fx: { chorus: 0.4 }, is: /warm pad|analog pad|^pad$|soft pad/ }),
  'dark pad': pad({ program: 89, voice: ['synth', { osc: [['saw', 0.6, { voices: 5, cents: 16 }], ['square', 0.25, { oct: -1, cents: 5 }]], cut: 480, sweep: 380, rise: 2.4, q: 0.8, env: [0.9, 1, 0.9, 1.4], drift: 1 }], fx: { chorus: 0.35 }, level: -9.5, is: /dark pad|drone|evolving/ }),
  'glass pad': pad({ program: 92, voice: ['fm', { ratio: 2.003, index: 0.9, fall: 2.6, tone: 0.3, env: [0.35, 2, 0.7, 1.2], pair: 9, air: 0.05 }], fx: { chorus: 0.5 }, is: /glass|crystal|shimmer|airy pad|bright pad/ }),
  strings: pad({ program: 48, voice: ['bowed', { players: 7, attack: 0.16, bright: 0.55 }], level: -7.5, reverb: 0.4, duck: 0.08, is: /strings?(?: section| ensemble)?$|orchestra(?:l)? strings/ }),
  'slow strings': pad({ program: 49, voice: ['bowed', { players: 8, attack: 0.55, bright: 0.38 }], reverb: 0.42, duck: 0.08, is: /slow strings|soft strings|string pad/ }),
  staccato: keys({ program: 48, voice: ['bowed', { players: 6, attack: 0.018, bright: 0.75, short: 1 }], level: -6.5, reverb: 0.3, duck: 0.05, is: /staccat|spiccat|short strings|ostinato/ }),
  choir: pad({ program: 52, voice: ['choir', { singers: 6, vowel: 'a' }], reverb: 0.45, is: /choir|voices|aahs?|vox pad/ }),
  brass: keys({ program: 61, voice: ['brass', { players: 4, bright: 0.75 }], level: -5.5, reverb: 0.25, is: /^brass|trumpets?|trombone|horn section|horn stab/ }),
  'french horns': pad({ program: 60, centre: 55, voice: ['brass', { players: 4, bright: 0.34, attack: 0.09 }], level: -6.5, reverb: 0.4, duck: 0.05, is: /horns?$/ }),
  supersaw: keys({ program: 81, voice: ['synth', { osc: [['saw', 1, { voices: 7, cents: 19 }], ['saw', 0.35, { voices: 3, cents: 12, oct: 1 }], ['square', 0.2, { oct: -1 }]], cut: 5200, sweep: 2600, fall: 0.5, q: 0.6, env: [0.006, 0.5, 0.8, 0.22] }], level: -5, reverb: 0.25, delay: 0.1, duck: 0.4, is: /super ?saw|trance|big saw|edm chords/ }),
  // Leads, plucks, bells
  'saw lead': lead({ program: 81, voice: ['synth', { osc: [['saw', 0.8, { voices: 3, cents: 9 }], ['square', 0.3]], cut: 2600, sweep: 2600, fall: 0.35, q: 0.9, env: [0.006, 0.3, 0.75, 0.14], vib: [5.4, 11, 0.3] }], is: /saw lead|synth lead|^lead$|analog lead/ }),
  'square lead': lead({ program: 80, voice: ['synth', { osc: [['square', 0.8], ['square', 0.4, { cents: 8 }]], cut: 3000, sweep: 1500, fall: 0.2, q: 0.7, env: [0.004, 0.25, 0.7, 0.1], vib: [5.6, 9, 0.25] }], is: /square|chip|8.?bit|game/ }),
  'soft lead': lead({ program: 82, voice: ['synth', { osc: [['tri', 0.9], ['sine', 0.5], ['saw', 0.12]], cut: 2800, sweep: 800, fall: 0.3, q: 0.6, env: [0.012, 0.3, 0.8, 0.18], vib: [5.1, 13, 0.3], air: 0.02 }], is: /soft lead|sine lead|theremin|whistle|triangle/ }),
  pluck: lead({ program: 45, voice: ['synth', { osc: [['saw', 0.7, { voices: 3, cents: 9 }], ['square', 0.35]], cut: 500, sweep: 5200, fall: 0.13, q: 1.4, env: [0.001, 0.32, 0.0, 0.16] }], level: -7, reverb: 0.28, delay: 0.25, is: /pluck|arp/ }),
  bell: lead({ program: 14, centre: 76, voice: ['modes', { set: 'bell', decay: 2.4 }], level: -8, reverb: 0.35, delay: 0.2, is: /^(?:trap |dark |church |tubular )?bells?$|glock|celesta|music ?box/ }),
  'fm bell': lead({ program: 98, centre: 72, voice: ['fm', { ratio: 3.503, index: 1.8, fall: 0.5, tone: 0.2, env: [0.001, 1.7, 0, 0.5], pair: 5 }], level: -8, reverb: 0.35, delay: 0.2, is: /fm bell|digital bell|dx bell|synth bell/ }),
  kalimba: lead({ program: 108, voice: ['modes', { set: 'kalimba', decay: 1.1 }], level: -6.5, reverb: 0.25, is: /kalimba|mbira|thumb piano/ }),
  marimba: lead({ program: 12, centre: 67, voice: ['modes', { set: 'marimba', decay: 0.8 }], level: -6.5, reverb: 0.2, is: /marimba|xylo|wood(?:en)? mallet|mallets?/ }),
  vibraphone: lead({ program: 11, centre: 67, voice: ['modes', { set: 'vibes', decay: 3.4 }], fx: { trem: [5.2, 0.25] }, level: -7, reverb: 0.3, is: /vib(?:e|raphone)s?/ }),
  'steel drum': lead({ program: 114, voice: ['modes', { set: 'steel', decay: 1.0 }], level: -6.5, is: /steel ?(?:drum|pan)/ }),
  flute: lead({ program: 73, centre: 74, voice: ['flute', { breath: 0.16 }], level: -6, reverb: 0.3, is: /flute|pan ?pipe|recorder|shakuhachi/ }),
  violin: lead({ program: 40, centre: 74, voice: ['bowed', { players: 1, attack: 0.07, bright: 0.7, vib: 1 }], level: -6, reverb: 0.35, is: /violin|viola|solo string|fiddle/ }),
  cello: lead({ program: 42, centre: 50, voice: ['bowed', { players: 1, attack: 0.09, bright: 0.5, vib: 1 }], level: -5, reverb: 0.35, is: /cello/ }),
  'vocal chop': lead({ program: 85, voice: ['choir', { singers: 2, vowel: 'o', chop: 1 }], level: -6, delay: 0.25, is: /vocal|vox|voice/ }),
  // Strings that are plucked
  'nylon guitar': keys({ program: 24, group: 'lead', centre: 60, voice: ['string', { bright: 0.42, sustain: 4.8, pick: 0.2, body: 'guitar', noise: 0.12 }], level: -5.5, strum: 0.016, is: /nylon|spanish|classical guitar|^guitar$/ }),
  'steel guitar': keys({ program: 25, centre: 57, voice: ['string', { bright: 0.68, sustain: 7, pick: 0.14, body: 'guitar', noise: 0.25 }], strum: 0.018, is: /(?:steel|acoustic|folk|western) ?(?:string)? ?guitar/ }),
  'clean guitar': keys({ program: 27, centre: 60, voice: ['string', { bright: 0.55, sustain: 7.5, pick: 0.15, body: 'electric', noise: 0.12 }], fx: { chorus: 0.35, cab: 0.4 }, strum: 0.012, delay: 0.12, is: /clean guitar|electric guitar|jazz guitar|muted guitar|funk guitar/ }),
  'distorted guitar': keys({ program: 30, centre: 47, voice: ['string', { bright: 0.75, sustain: 6, pick: 0.12, body: 'electric', noise: 0.15 }], fx: { amp: 1, double: 1 }, power: true, level: -4.5, reverb: 0.1, duck: 0.05, is: /dist(?:orted|ortion)? guitar|metal guitar|power ?chords?|heavy guitar|crunch|overdrive|rock guitar/ }),
  'lead guitar': lead({ program: 29, centre: 69, voice: ['string', { bright: 0.8, sustain: 7, pick: 0.12, body: 'electric', noise: 0.1, vib: 1 }], fx: { amp: 0.8 }, level: -5, delay: 0.25, is: /lead guitar|guitar solo/ }),
  harp: lead({ program: 46, centre: 67, voice: ['string', { bright: 0.4, sustain: 5.5, pick: 0.35, body: 'guitar', noise: 0.03 }], level: -7, reverb: 0.4, is: /harp$/ }),
  pizzicato: lead({ program: 45, centre: 64, voice: ['string', { bright: 0.28, sustain: 1, pick: 0.3, body: 'upright', noise: 0.1 }], level: -6.5, reverb: 0.35, is: /pizz/ }),
  timpani: bass({ program: 47, centre: 43, level: -3, duck: 0, voice: ['modes', { set: 'timpani', decay: 1.5 }], reverb: 0.4, is: /timp/ }),
  // Between and beneath
  riser: { group: 'fx', program: 119, centre: 60, level: -11, reverb: 0.3, delay: 0, duck: 0.2, voice: ['riser', {}], is: /riser|uplift|sweep up|build/ },
  downlifter: { group: 'fx', program: 119, centre: 60, level: -13, reverb: 0.35, delay: 0, duck: 0.2, voice: ['downlifter', {}], is: /down ?lift|sweep down|fall/ },
  impact: { group: 'fx', program: 127, centre: 36, level: -5, reverb: 0.5, delay: 0, duck: 0, voice: ['impact', {}], is: /impact|boom|braam|sub ?drop/ },
  vinyl: { group: 'fx', program: 122, centre: 60, level: -25, reverb: 0, delay: 0, duck: 0, voice: ['vinyl', {}], is: /vinyl|crackle|tape noise|record noise/ },
  rain: { group: 'fx', program: 122, centre: 60, level: -23, reverb: 0.1, delay: 0, duck: 0, voice: ['rain', {}], is: /rain|water|ocean|nature|wind/ },
};
for (const [name, s] of Object.entries(SOUNDS)) s.name = name;

/** The sound that is meant, or null. */
function soundOf(said) {
  const s = String(said || '').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (SOUNDS[s]) return SOUNDS[s];
  const all = Object.values(SOUNDS);
  if (/^(?:saw|synth)$/.test(s)) return SOUNDS['saw lead'];
  return all.find((x) => x.is.test(s)) || all.find((x) => s.includes(x.name) || (s.length > 3 && x.name.includes(s)))
    || [[/bass/, 'synth bass'], [/guitar/, 'clean guitar'], [/pad|atmos|texture/, 'warm pad'], [/string/, 'strings'], [/lead|synth/, 'saw lead'], [/bell|chime/, 'bell'], [/piano|key/, 'piano'], [/noise/, 'riser']].filter(([re]) => re.test(s)).map(([, k]) => SOUNDS[k])[0] || null;
}

/** The parts of a drum kit: the General MIDI note, how loud each stands below the kick, where it sits, and what else it is called. */
const DRUMS = {
  kick: { note: 36, name: 'Kick', level: 0, pan: 0, reverb: 0, is: /^(?:kick|bd|bass ?drum|k)$/ },
  snare: { note: 38, name: 'Snare', level: -1.5, pan: 0, reverb: 0.14, is: /^(?:snares?|sd|sn|s)$/ },
  clap: { note: 39, name: 'Clap', level: -3, pan: 0, reverb: 0.2, is: /^(?:claps?|cp)$/ },
  snap: { note: 39, name: 'Snap', level: -6, pan: 0.1, reverb: 0.25, is: /^(?:finger ?)?snaps?$/ },
  rim: { note: 37, name: 'Rim', level: -6, pan: 0.15, reverb: 0.15, is: /^(?:rims?|rim ?shot|side ?stick|cross ?stick)$/ },
  hat: { note: 42, name: 'Hi-hat', level: -10.5, pan: 0.12, reverb: 0.03, is: /^(?:hats?|hi[- ]?hats?|hh|ch|closed(?: ?hats?)?|chh)$/ },
  openhat: { note: 46, name: 'Open hat', level: -9.5, pan: 0.12, reverb: 0.06, is: /^(?:open ?-?_?(?:hi-?)?hats?|ohh?|open)$/ },
  ride: { note: 51, name: 'Ride', level: -12, pan: -0.3, reverb: 0.08, is: /^(?:rides?|rd)$/ },
  crash: { note: 49, name: 'Crash', level: -8, pan: -0.2, reverb: 0.15, is: /^(?:crash(?:es)?|cymbals?|cr)$/ },
  tomlow: { note: 41, name: 'Low tom', level: -4, pan: 0.35, reverb: 0.15, is: /^(?:tom ?low|low ?tom|floor ?tom|tom ?1|lt|toms?)$/ },
  tommid: { note: 47, name: 'Mid tom', level: -4, pan: 0, reverb: 0.15, is: /^(?:tom ?mid|mid ?tom|tom ?2|mt)$/ },
  tomhigh: { note: 50, name: 'High tom', level: -4, pan: -0.35, reverb: 0.15, is: /^(?:tom ?high|hi(?:gh)? ?tom|tom ?3|ht)$/ },
  shaker: { note: 70, name: 'Shaker', level: -14, pan: -0.35, reverb: 0.06, is: /^(?:shakers?|maracas?|cabasa|sh)$/ },
  tamb: { note: 54, name: 'Tambourine', level: -14, pan: 0.35, reverb: 0.1, is: /^(?:tamb(?:ourine)?s?)$/ },
  conga: { note: 63, name: 'Conga', level: -7, pan: 0.3, reverb: 0.12, is: /^(?:conga(?: ?high)?s?|bongos?|djembe)$/ },
  congalow: { note: 64, name: 'Low conga', level: -7, pan: -0.25, reverb: 0.12, is: /^(?:low ?congas?|conga ?low|tumba|talking ?drum|log ?drum)$/ },
  cowbell: { note: 56, name: 'Cowbell', level: -10, pan: 0.25, reverb: 0.08, is: /^(?:cow ?bell|bell|agogo)$/ },
  clave: { note: 75, name: 'Clave', level: -10, pan: -0.25, reverb: 0.15, is: /^(?:claves?|wood ?blocks?)$/ },
  perc: { note: 76, name: 'Percussion', level: -9, pan: -0.3, reverb: 0.18, is: /^(?:perc(?:ussion)?s?|perc ?\d|blip|timbales?)$/ },
};
const drumOf = (said) => { const s = String(said).toLowerCase().replace(/[_-]+/g, ' ').trim(); return DRUMS[s] ? s : Object.keys(DRUMS).find((k) => DRUMS[k].is.test(s)) || Object.keys(DRUMS).find((k) => DRUMS[k].is.test(s.replace(/s?\s*(?:\d+|main|layer|top|loop)$/, ''))) || ''; };

module.exports = { SOUNDS, soundOf, DRUMS, drumOf };
