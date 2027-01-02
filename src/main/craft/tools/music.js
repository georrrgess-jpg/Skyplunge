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
const { told } = late(() => require('../music/arrange'));
const wishes = require('../music/wishes');
const listening = require('../music/study');
const { study, fileIn, drop, KINDS } = listening;

const no = (text) => Object.assign(new Error(text), { mend: true });
/** One bar that they wrote goes into the patterns of several sections: its slip is told once, and not under names that nobody has written. */
const once = (wrong, source) => [...new Set(wrong.map((w) => w.replace(/, pattern “([^”]+)”/, (all, name) => (source.includes(`"${name}"`) ? all : ''))))];
const soundsOf = (group) => Object.values(SOUNDS).filter((s) => s.group === group).map((s) => s.name).join(', ');

const brief = `The source is a score as JSON. An engine on this PC arranges it, plays it with its own synthesizers and drums, mixes and masters it and writes the WAV, stems, MIDI and project files. You are the producer: you have the idea, the engine does the craft.

A SKETCH is enough, and usually better than writing all of it out:
{
 "genre": "trap", "mood": "dark, lonely", "seed": "<two words from their wish>", "tempo": 142, "key": "F minor", "length": "1:20",
 "chords": { "verse": "Fm9 | Dbmaj7 | Bbm9 | C7b9", "hook": "Dbmaj9 | Eb | Fm9 | Cm7" },
 "motif": "c5:3 eb5:3 ab5:4 .:2 g5:4 | f5:6 .:2 eb5:2 c5:4 .:2",
 "sounds": { "lead": "vocal chop", "pad": "choir" }
}
From it come intro, verse, build, hook, bridge and end, drums that vary and fill, a bass on the kick, chords and pad, and a tune that says the motif, answers it, climbs to a peak and comes home. Everything but the genre may be missing. Put your work into what makes this one unlike any other:
- motif: one or two bars to hum after one hearing. 3 to 7 notes, a rhythm of its own (long and short, a rest, one leap, one highest note), not a scale.
- chords: with a turn that one does not expect, the hook's unlike the verse's.
- seed: another one gives other patterns, sounds and form.
- mood, tempo, key and sounds that fit just this wish. Roles: drums (a kit), bass, chords, pad, lead, answer, arp, texture (rain, vinyl).
More, only when it is asked for or special: "form": "intro 4, verse 8, hook 8, bridge 4, hook 8, outro 4" ("loop" for a loop), "without": "drums, hat", "only": "piano" or "drums, bass",
"parts": { "hook 2": { "transpose": 2 }, "bridge": { "without": "drums", "fx": "stop2" }, "intro": { "play": { "drums": false } } } (fields of a section, below),
"tracks": { "lead": { "octave": -1, "reverb": 0.5 }, "drums": { "drive": 0.3, "patterns": { "hook": { "kick": "x..x..x...x.x...", "snare": "....X.......X..o", "hat": "x.x.x.x.x.x.x.xx" } } }, "sax": { "sound": "brass", "in": "bridge", "patterns": { "a": "5:4 6:4 8:8" } } }: what you write out is played as written, the rest is arranged around it. Patterns of the drums: hook, verse, sparse.

IN FULL, only if they give every part themselves: leave out mood, length, seed and motif, and add
"tracks": { "drums": { "kit": "trap", "patterns": { "a": { "kick": "x.....x...x.....", "clap": "........X......." } } }, "808": { "sound": "808 bass", "patterns": { "a": "1:6 .:4 1:4 5:2~" } } },
"sections": [ { "name": "Hook", "bars": 8, "chords": "hook", "play": { "drums": "a", "808": "a" }, "fx": "impact crash", "fill": true }, { "again": "Hook", "name": "Hook 2", "play": { "drums": "a -hat" } } ]
Then every pattern is yours. Each on a line of its own, so that it can be changed on its own.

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

LENGTH. A beat 60 to 100 seconds, a song 2 to 3 minutes, a jingle 10 to 20, if they name none; "length" is kept to within a bar or two.
"Dark": minor or phrygian, low, few notes. "Happy": major, higher, syncopated. Never copy a melody of a song that exists; "like X" means tempo, sounds and mood.
If it is vague, decide: a genre, a place or a scene, and a sound nobody would expect in it.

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
const chapterOf = (g) => ({ genre: g.key, when: new RegExp(`${g.is.source}|${ALSO[g.key].source}`, 'i'), text: `Usual in ${g.key}, though nobody asked for each of it: ${g.tempo[0]} to ${g.tempo[1]} bpm${g.swing ? `, swing ${g.swing}` : ''}; ${g.chords[0]}; ${g.sounds}.` });
/** The chapters that only some wishes need, see `doing` in ../../parts/craft.js. */
const more = [
  ...Object.values(GENRES).map(chapterOf),
  { // something that they have recorded or hummed
    when: /\.(?:wave?|mp3|m4a|flac|ogg|aac|opus|wma|aiff?|webm|mp4|midi?)\b|\b(?:my|our|this|that|the|these) (?:[\w'-]+ ){0,3}?(?:recording|vocals?|voice|singing|melody|riff|take|humming|audio|file|sample|a ?capp?ella|memo)s?\b|\b(?:i|we)(?:'ve| have)? (?:just )?(?:recorded|sang|sung|hummed|played)\b|\bhum(?:med|ming)?\b|\bsample\b|\brecordings?\b/i,
    text: 'THEIR RECORDING. Only when a recording of theirs was listened to: "own": {"file": "vocals.wav", "bar": 5, "from": 0.42} on top lets it play along, so that second 0.42 of it falls on the first beat of bar 5; also vol, reverb. It is never stretched: "tempo" has to be exactly the measured one. Leave it out when a melody was only hummed as an idea.',
  },
  { // a score that is there is changed: a line break stands between the new words and the first ones
    when: /\n/,
    text: 'CHANGES. Keep the seed, or all of it changes. Harder drums: tracks.drums with drive 0.3, vol 1.5 and a hook pattern with accents and more kicks. Slower: tempo. Another key: "transpose" and nothing else. Longer: "length". Another tune: only "motif". One part alone: "parts".',
  },
];

const wants = (o) => { const s = String(o.give || 'all').toLowerCase(), all = /all|^$/.test(s); return { mix: all || /mix|wav|master|song|beat/.test(s), stems: all || /stem/.test(s), midi: all || /midi/.test(s), projects: all || /project|ableton|fl|reaper|lmms|daw/.test(s) }; };
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function make({ source, title, options = {}, dir, project = null, signal, step }) {
  // Each version has a folder of its own: whoever has the stems of the first one in a project must not find others under their names.
  const folder = project ? `Stems v${project.version + 1}` : 'Stems';
  const { piece, wrong } = compile(source, { title });
  if (!piece) throw no(wrong.join('\n'));
  if (piece.own) {
    piece.own.path = await own.find(piece.own.file);
    if (!piece.own.path) throw Object.assign(new Error(`I can’t find “${piece.own.file}” any more. Put it on the desktop, or say “without my recording”.`), { cannot: true });
    if (KINDS.test(piece.own.path)) piece.own.path = await listening.decode(piece.own.path, { signal });
  }
  const give = wants(options), name = title.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').trim().slice(0, 50) || 'Song', picture = path.join(dir, 'look.png');
  let played;
  try { played = await render({ piece, dir, name, picture, pack: options.stems !== 'wav', folder, signal, step }); } finally { if (piece.own) drop(piece.own.path); }
  const { mix, stems, heard, moved, held, small } = played;
  step?.('Writing the MIDI and project files');
  const files = give.mix ? [{ path: mix.path, what: `the finished ${piece.seconds > 45 ? 'track' : 'loop'}, mixed and mastered` }, ...(small ? [{ path: small, what: 'the same in a small file, also without loss', stay: true }] : [])] : [], notes = [];
  if (give.projects || give.midi) {
    // Something for another program must never cost the user the music itself.
    try {
      const more = await require('../music/programs').exportAll({ piece, stems, mix, dir, whole: /dawproject|bitwig|studio ?one|cubase/i.test(options.give || '') });
      files.push(...more.filter((f) => give.projects || /\.mid$/i.test(f.path)).map((f) => f));
      if (more.skipped?.length) notes.push(`Not written: ${more.skipped.map((x) => `${x.what} (${x.why.slice(0, 80)})`).join('; ')}.`);
    } catch (e) { console.error('Music, projects:', e); notes.push(`The files for other programs could not be written: ${e.message.slice(0, 120)}`); }
  }
  // Projects point at the stems, so these come along with them.
  if (piece.arranged) notes.push(told(piece.arranged));
  if (give.stems || give.projects) for (const s of stems) files.push({ path: s.path, what: s.sound, folder });
  if (!give.mix) files.sort((a, b) => !!b.folder - !!a.folder);
  // These stay in their places when a newer version comes. What is large comes from the score again at any time, so ../shelf.js may
  // take it away when they ask for that; not where a recording of theirs is in it, which may be gone by then.
  for (const f of files) if (f.folder === folder || /\.(?:wav|dawproject|rpp)$/i.test(f.path)) f[piece.own ? 'stay' : 'again'] = true;
  const melody = piece.tracks.filter((t) => !t.drum && t.group !== 'fx').map((t) => { const p = t.notes.map((x) => x.pitch); return `${t.name} ${nameOf(Math.min(...p), piece.key.flats)}-${nameOf(Math.max(...p), piece.key.flats)}`; });
  notes.push(`Ranges: ${melody.join(', ')}.`, `The master moved 40 Hz, 100, 250, 1 k, 3.5 k and 10 k by ${moved.join(', ')} dB and held the peaks back by up to ${held} dB; much of that means that the balance of the tracks is off there.`);
  return {
    files, pictures: fs.existsSync(picture) ? [picture] : [], notes, piece, heard, stems,
    facts: { length: time(piece.seconds), tempo: `${piece.tempo} bpm`, key: piece.key.name, tracks: piece.tracks.length, loudness: `${heard.lufs} LUFS`, peak: `${heard.truePeak} dBTP` },
  };
}

/** Set by ../../parts/producer.js: where a file is that somebody names. */
const own = { find: async () => '' };
/**
 * Whoever writes the sketch comes back to the same key and the same night drive each time, so the lot decides what they left open.
 * @param random 0 to 1, for the tests
 */
function lot(request, random = Math.random) {
  const from = (list) => list[Math.floor(random() * list.length)], open = !more.some((m) => m.genre && m.when.test(request)), beat = /\bbeats?\b/i.test(request);
  const root = from(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']), style = from(beat ? ['trap', 'boombap', 'drill', 'afrobeats', 'reggaeton', 'dnb', 'funk', 'lofi'] : ['pop', 'funk', 'house', 'afrobeats', 'synthwave', 'rock', 'jazz', 'reggaeton', 'boombap', 'orchestral']);
  return `Drawn by lot, so that no two songs are alike; it gives way to anything that they said: the key is on ${root}${open ? `, the genre ${style}` : ''}.`;
}
/** A recording or a MIDI file of theirs that is spoken of is listened to first, on this PC. */
async function prepare({ request, project, signal, step }) {
  const name = fileIn(request);
  if (!name) return project ? {} : { given: lot(request) };
  const file = await own.find(name);
  if (!file) throw Object.assign(new Error(`I can’t find “${name}”. Put it on the desktop or tell me where it is.`), { cannot: true });
  step?.(`Listening to ${path.basename(file)}`);
  const heard = await study(file, { signal });
  return { given: `Their file “${path.basename(file)}”, as measured on this PC:\n${heard.text}\n${heard.tempo && !/\.midi?$/i.test(file) ? `To let it play along: "own": {"file": "${path.basename(file)}", "bar": 1, "from": ${heard.first}} with "tempo": ${heard.tempo}.\n` : ''}Take its tempo and key as they are, unless they asked for others. If it is a hummed melody, keep its notes and rhythm, only cleaned up, as the main motif. A beat for a voice leaves room for it: nothing busy between c4 and c5.` };
}

module.exports = {
  own,
  key: 'music', finds: true, reads: true, name: 'Bob’s studio',
  makes: 'beats, songs, melodies, loops as WAV, stems, MIDI, projects for FL, Live, Reaper',
  about: /\b(?:beats?|songs?|melod(?:y|ies)|music|midi|drums?|bass ?lines?|chords?|jingles?|instrumentals?|soundtracks?|ringtones?|remix|stems?|hum(?:ming)?)\b/i,
  side: 768, glance: false, asks: '', wants: wishes.wants, follows: wishes.follows, brief, more, critic: 'music',
  check: (source) => once(compile(source).wrong, source), make, prepare, lot, sure: true,
};
