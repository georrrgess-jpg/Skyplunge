'use strict';
// Beats, songs and sounds without any music program: the model writes a compact score, Bob's own engine (../music) plays it,
// mixes and masters it, and writes it out for whichever program the user goes on in.
const { late } = require('../../late');
const fs = require('fs');
const path = require('path');
const { compile } = late(() => require('../music/score'));
const { render } = late(() => require('../music/engine'));
const { SOUNDS, DRUMS } = require('../music/sounds');
const { GENRES } = require('../music/genres');
const { nameOf } = late(() => require('../music/piece'));
const wishes = require('../music/wishes');
const listening = require('../music/study');
const { study, fileIn, drop, KINDS } = listening;

const no = (text) => Object.assign(new Error(text), { mend: true });
const soundsOf = (group) => Object.values(SOUNDS).filter((s) => s.group === group).map((s) => s.name).join(', ');

const brief = `The source is a score as JSON. An engine on this PC plays it with its own synthesizers and drums, balances, mixes and masters it and writes the WAV, stems, MIDI and project files. You decide the music: write it as a producer who has released records in that genre.

SHAPE
{
 "genre": "trap", "tempo": 142, "key": "F minor", "swing": 0, "meter": "4/4",
 "chords": { "verse": "Fm9 | Dbmaj7 | Bbm9 | C7b9", "hook": "Dbmaj9 | Eb | Fm9 | %" },
 "tracks": {
  "drums": { "kit": "trap", "mix": { "hat": -1, "clap": { "vol": 1, "reverb": 0.25 } }, "patterns": {
    "a": { "kick": "x.....x...x.....|x..x......x...x.", "clap": "........X.......", "hat": "x.x.x.x.x.x.x3x.|x.x.x.x4x.x.x.36" },
    "b": { "kick": "x..........x....", "hat": "x...x...x...x..." } } },
  "808": { "sound": "808 bass", "patterns": { "a": "1:6 .:4 1:4 5:2~ | 1:3 .:3 1:4 .:4 8:2~" } },
  "bells": { "sound": "bell", "reverb": 0.4, "patterns": { "a": "c5:3 ab4:3 f4:2 g4:4 .:4 | c5:3 ab4:3 f4:2 e4:6 .:2" } },
  "pad": { "sound": "dark pad", "patterns": { "a": "x:16" } }
 },
 "sections": [
  { "name": "Intro", "bars": 4, "chords": "verse", "play": { "bells": "a", "pad": "a" }, "auto": { "bells": { "cutoff": [500, 9000] } }, "fx": "riser" },
  { "name": "Hook", "bars": 8, "chords": "hook", "play": { "drums": "a", "808": "a", "bells": "a", "pad": "a" }, "fx": "impact crash", "fill": true },
  { "name": "Verse", "bars": 8, "chords": "verse", "play": { "drums": "b a", "808": "a", "pad": "a" } },
  { "again": "Hook", "name": "Hook 2", "play": { "drums": "a -openhat" } }
 ]
}
Each pattern on one line of its own, so that it can be changed on its own. Keep it short: %, "again", "auto" and what the genre brings by itself instead of writing it out.

DRUM STEPS. One letter for a sixteenth, | between bars: x hit, X accent, o ghost note, . rest, 2 to 9 a roll of so many hits within the step. A bar in 4/4 has 16 steps; 8, 32, and 12 or 24 for triplets work too. % repeats the bar before. A pattern has 1, 2 or 4 bars and goes round until the section ends. "auto" as the pattern is the usual groove of the genre.
Drums: ${Object.keys(DRUMS).join(', ')}. Kits: trap, dusty (lo-fi, boom bap), 909 (house, techno), break (drum and bass), 80s, pop, rock, latin (afrobeats, reggaeton), cinematic, jazz.

NOTES. "what:length", the length in sixteenths, kept until another is given; every bar adds up to 16 in 4/4 (12 in 3/4 and 6/8), | between bars.
- a note: c4 (middle C), f#3, bb5. A chord tone: 1 root, 3, 5, 7, 9, 8 the root an octave up, 10 the third above; it follows the chords by itself, best for bass and arpeggios. x: the whole chord, voiced smoothly. [c4 e4 g4] or [1 5 8]: together. ' after it an octave up, a comma an octave down. . a rest, _ holds on, also over a bar line: "x:16 | _:16".
- marks: ! accent, ? soft, * short, ~ glides here from the note before (808, basses, leads).
- whole patterns: "auto root", "auto 808" (with the kick), "auto offbeat", "auto octaves", "auto walking" for bass; "auto hold", "auto stabs", "auto strum", "auto arp", "auto arp8" for chords. For lines that nobody listens to closely; write melodies and hooks yourself.

SOUNDS
bass: ${soundsOf('bass')}
chords: ${soundsOf('chords')}
melody: ${soundsOf('lead')}
between: ${soundsOf('fx')} ("x:16" plays them through a bar)
Track, all optional: vol (dB on top of a balance that is already right for the genre; -4 to 4), pan -1..1, octave, reverb 0..1, delay 0..1, duck 0..1 (sidechain from the kick), cutoff and lowcut in Hz, drive 0..1, chorus 0..1, width 0..2, attack and release in seconds, voices 2..6 and "open": true for chords.
Section: chords (a name, or the chords themselves), play (track: pattern, "a b" takes turns, "a -hat" leaves a drum out), fx (riser, riser4, impact, crash, downlifter, stop: silence on the last beat, stop2), fill (true, or a drum pattern for the last bar), auto ({"track, group or all": {"cutoff": [from, to]}} or "vol" in dB, over the section), transpose (semitones, for a lift), fade ("in", "out"). On top: "transpose" shifts all of it, "loudness" in LUFS, "loose" 0..3 for how human the timing is.
Chords: Am7, Dbmaj9, F#m7b5, G/B, C7b9, Esus4, Fadd9, or i, bVI, iv7, V7 in the key. "F G" in one bar takes half a bar each.
Genres with their usual tempo: ${Object.values(GENRES).map((g) => `${g.key} ${g.usual}`).join(', ')}. Each brings its groove, swing, mix and loudness. Anything else: take the nearest and say what differs.

WHAT MAKES IT GOOD
- One idea that stays in the ear: a motif of 3 to 7 notes, repeated, then answered. Rhyme the rhythm (bar 1 and 3 alike), change the end. Leave rests. Long notes are tones of the chord, the short ones between may be others of the key. Two or four bars, with a second pattern for the hook.
- The bass plays with the kick or between its hits, mostly the root when the chord changes.
- Drums: a second bar that differs, ghost notes, a fill before a new section, not every drum all the time.
- Register: bass below c3, chords from f3 to c5, melody above, never two things in the same octave with the same rhythm. Five to nine tracks, two or three lead at a time.
- Arrangement: begin with part of it, add or take away something every 4 or 8 bars, empty the bar before the hook, let the hook be the fullest, end on purpose (few tracks, or a fade). Two sections never play exactly the same. A loop: 8 bars. A beat: 60 to 100 seconds, a song 2 to 3 minutes, if they name no length. Bars = seconds * tempo / 240 in 4/4.
- "Dark": minor or phrygian, low, few notes, slow filter. "Happy": major, higher, syncopated. Never copy a melody of a song that exists; "like X" means tempo, sounds and mood.

If they want only some of the files: "options: give=stems", or mix, midi, projects, joined by +.
You cannot hear it. You get a picture of the mix (waveform, arrangement, notes, spectrum) and figures; judge by those, and say in "done" what it is like, without claiming that it was listened to.`;

// What people say who mean a genre without its name. One too many costs forty tokens, one missing costs the right feel.
const ALSO = {
  trap: /\b808s?\b|\bphonk\b|\brap\b|\bhard(?:er)? beat|\bdark beat/, drill: /\brap\b/, lofi: /\bchill\w*|\bstud(?:y|ying)\b|\bhomework\b|\bcoffee|\bcaf[eé]|\bco[sz]y\b|\brain|\brelax|\blate[- ]night\b|\bmellow\b|\blo-?fi\w*/, boombap: /\brap(?:per)?\b|\bold[- ]?school\b|\bvinyl\b|\b90s\b/,
  house: /\bclub|\bparty\b|\bdance\b|\bgarage\b|\bdisco\b/, techno: /\btrance\b|\bacid\b|\bclub\b|\bindustrial\b/, dnb: /\bbreak ?beats?\b|\bjungle\b|\bd ?n ?b\b/, synthwave: /\bretro\b|\bneon\b|\barcade\b|\b1980|\bcyber\w*|\bsynth/, pop: /\bcatchy\b|\bhappy\b|\bsummer\b|\bcheer\w*|\bjingles?\b|\bbirthday\b|\badvert|\bcommercials?\b|\bpodcast\b|\bintro\b|\bballad\b|\blove song\b|\bkids?\b|\bringtone\b/,
  afrobeats: /\bafric\w*|\bafro/, reggaeton: /\blatin\w*|\bsalsa\b|\bdance ?hall\b|\breggae\b|\btropical\b/, ambient: /\bcalm\w*|\brelax\w*|\bsleep\w*|\byoga\b|\bpeaceful\b|\bbackground\b|\bdream\w*|\bspa\b|\bdrone\b|\bspace\b|\bsoft\b|\bquiet\b/,
  orchestral: /\bstrings?\b|\bsymphon\w*|\bbattle\b|\bboss\b|\bheroic\b|\bfantasy\b|\bfilm\b|\bwaltz\w*|\bviolins?\b|\bcello\b|\bchoir\b|\bhorror\b|\bdramatic\b|\badventure\b|\bsad\b|\bpiano\b|\bwedding\b|\bvideo ?game|\bgame\b/,
  rock: /\belectric guitars?\b|\bband\b|\bdistort\w*|\briffs?\b|\bcountry\b/, funk: /\bfunk\w*|\bgroov\w*|\bslap\b|\br ?(?:&|and|n) ?b\b/, jazz: /\bbossa\w*|\bswing\w*|\blounge\b|\bsax\w*|\bwalking bass\b|\bbig band\b|\bblues\w*/,
};
const chapterOf = (g) => ({ when: new RegExp(`${g.is.source}|${ALSO[g.key].source}`, 'i'), text: `How ${g.key} is made: ${g.tempo[0]} to ${g.tempo[1]} bpm${g.swing ? `, swing ${g.swing}` : ''}; ${g.chords[0]}; ${g.sounds}.` });
/** The chapters that only some wishes need, see `doing` in ../../parts/craft.js. */
const more = [
  ...Object.values(GENRES).map(chapterOf),
  { // something that they have recorded or hummed
    when: /\.(?:wave?|mp3|m4a|flac|ogg|aac|opus|wma|aiff?|webm|mp4|midi?)\b|\b(?:my|our|this|that|the|these) (?:[\w'-]+ ){0,3}?(?:recording|vocals?|voice|singing|melody|riff|take|humming|audio|file|sample|a ?capp?ella|memo)s?\b|\b(?:i|we)(?:'ve| have)? (?:just )?(?:recorded|sang|sung|hummed|played)\b|\bhum(?:med|ming)?\b|\bsample\b|\brecordings?\b/i,
    text: 'THEIR RECORDING. Only when a recording of theirs was listened to: "own": {"file": "vocals.wav", "bar": 5, "from": 0.42} on top lets it play along, so that second 0.42 of it falls on the first beat of bar 5; also vol, reverb. It is never stretched: "tempo" has to be exactly the measured one. Leave it out when a melody was only hummed as an idea.',
  },
  { // a score that is there is changed: a line break stands between the new words and the first ones
    when: /\n/,
    text: 'CHANGES. Harder drums: accents, drive, vol 1 to 2, more kicks. Slower: tempo. Another key: rewrite key and chords and set nothing else, or use "transpose". "Two minutes": more sections, not a longer loop.',
  },
];

const wants = (o) => { const s = String(o.give || 'all').toLowerCase(), all = /all|^$/.test(s); return { mix: all || /mix|wav|master|song|beat/.test(s), stems: all || /stem/.test(s), midi: all || /midi/.test(s), projects: all || /project|ableton|fl|reaper|lmms|daw/.test(s) }; };
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function make({ source, title, options = {}, dir, signal, step }) {
  const { piece, wrong } = compile(source, { title });
  if (!piece) throw no(wrong.join('\n'));
  if (piece.own) {
    piece.own.path = await own.find(piece.own.file);
    if (!piece.own.path) throw Object.assign(new Error(`I can’t find “${piece.own.file}” any more. Put it on the desktop, or say “without my recording”.`), { cannot: true });
    if (KINDS.test(piece.own.path)) piece.own.path = await listening.decode(piece.own.path, { signal });
  }
  const give = wants(options), name = title.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim().slice(0, 50) || 'Song', picture = path.join(dir, 'look.png');
  let played;
  try { played = await render({ piece, dir, name, picture, signal, step }); } finally { if (piece.own) drop(piece.own.path); }
  const { mix, stems, heard, moved, held } = played;
  step?.('Writing the MIDI and project files');
  const files = give.mix ? [{ path: mix.path, what: `the finished ${piece.seconds > 45 ? 'track' : 'loop'}, mixed and mastered` }] : [], notes = [];
  if (give.projects || give.midi) {
    // Something for another program must never cost the user the music itself.
    try {
      const more = await require('../music/programs').exportAll({ piece, stems, mix, dir });
      files.push(...more.filter((f) => give.projects || /\.mid$/i.test(f.path)).map((f) => f));
      if (more.skipped?.length) notes.push(`Not written: ${more.skipped.map((x) => `${x.what} (${x.why.slice(0, 80)})`).join('; ')}.`);
    } catch (e) { console.error('Music, projects:', e); notes.push(`The files for other programs could not be written: ${e.message.slice(0, 120)}`); }
  }
  // Projects point at the stems, so these come along with them.
  if (give.stems || give.projects) for (const s of stems) files.push({ path: s.path, what: s.sound, folder: 'Stems' });
  if (!give.mix) files.sort((a, b) => !!b.folder - !!a.folder);
  const melody = piece.tracks.filter((t) => !t.drum && t.group !== 'fx').map((t) => { const p = t.notes.map((x) => x.pitch); return `${t.name} ${nameOf(Math.min(...p), piece.key.flats)}-${nameOf(Math.max(...p), piece.key.flats)}`; });
  notes.push(`Ranges: ${melody.join(', ')}.`, `The master moved 40 Hz, 100, 250, 1 k, 3.5 k and 10 k by ${moved.join(', ')} dB and held the peaks back by up to ${held} dB; much of that means that the balance of the tracks is off there.`);
  return {
    files, pictures: fs.existsSync(picture) ? [picture] : [], notes, piece, heard, stems,
    facts: { length: time(piece.seconds), tempo: `${piece.tempo} bpm`, key: piece.key.name, tracks: piece.tracks.length, loudness: `${heard.lufs} LUFS`, peak: `${heard.truePeak} dBTP` },
  };
}

/** Set by ../../parts/producer.js: where a file is that somebody names. */
const own = { find: async () => '' };
/** A recording or a MIDI file of theirs that is spoken of is listened to first, on this PC. */
async function prepare({ request, signal, step }) {
  const name = fileIn(request);
  if (!name) return {};
  const file = await own.find(name);
  if (!file) throw Object.assign(new Error(`I can’t find “${name}”. Put it on the desktop or tell me where it is.`), { cannot: true });
  step?.(`Listening to ${path.basename(file)}`);
  const heard = await study(file, { signal });
  return { given: `Their file “${path.basename(file)}”, as measured on this PC:\n${heard.text}\n${heard.tempo && !/\.midi?$/i.test(file) ? `To let it play along: "own": {"file": "${path.basename(file)}", "bar": 1, "from": ${heard.first}} with "tempo": ${heard.tempo}.\n` : ''}Take its tempo and key as they are, unless they asked for others. If it is a hummed melody, keep its notes and rhythm, only cleaned up, as the main motif. A beat for a voice leaves room for it: nothing busy between c4 and c5.` };
}

module.exports = {
  own,
  key: 'music', name: 'Bob’s studio',
  makes: 'beats, songs, melodies, loops as WAV, stems, MIDI, projects for FL, Live, Reaper',
  about: /\b(?:beats?|songs?|melod(?:y|ies)|music|midi|drums?|bass ?lines?|chords?|jingles?|instrumentals?|soundtracks?|ringtones?|remix|stems?|hum(?:ming)?)\b/i,
  side: 768, glance: false, asks: '', wants: wishes.wants, follows: wishes.follows, brief, more, critic: 'music',
  check: (source) => compile(source).wrong, make, prepare, sure: true,
};
