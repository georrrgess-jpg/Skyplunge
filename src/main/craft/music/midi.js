'use strict';
// Reads and writes MIDI files. Written: one named track for each instrument, the sections as markers. Read: whatever the user has,
// also old and careless files; what cannot be read is said in plain words.
const { NAMES, FLATS, nameOf } = require('./piece');
const { plain, clamp } = require('./programs/words');

const PPQ = 960;
const LARGEST = 32 * 2 ** 20, MOST = 400000; // more than any song; beyond that a file is a mistake or a trap

const GM = ('Grand Piano,Bright Piano,Electric Grand,Honky-tonk Piano,Electric Piano 1,Electric Piano 2,Harpsichord,Clavinet,Celesta,Glockenspiel,Music Box,'
  + 'Vibraphone,Marimba,Xylophone,Tubular Bells,Dulcimer,Drawbar Organ,Percussive Organ,Rock Organ,Church Organ,Reed Organ,Accordion,Harmonica,Bandoneon,'
  + 'Nylon Guitar,Steel Guitar,Jazz Guitar,Clean Guitar,Muted Guitar,Overdriven Guitar,Distorted Guitar,Guitar Harmonics,Acoustic Bass,Finger Bass,Pick Bass,'
  + 'Fretless Bass,Slap Bass 1,Slap Bass 2,Synth Bass 1,Synth Bass 2,Violin,Viola,Cello,Contrabass,Tremolo Strings,Pizzicato Strings,Harp,Timpani,Strings 1,'
  + 'Strings 2,Synth Strings 1,Synth Strings 2,Choir,Voice Oohs,Synth Voice,Orchestra Hit,Trumpet,Trombone,Tuba,Muted Trumpet,French Horn,Brass Section,'
  + 'Synth Brass 1,Synth Brass 2,Soprano Sax,Alto Sax,Tenor Sax,Baritone Sax,Oboe,English Horn,Bassoon,Clarinet,Piccolo,Flute,Recorder,Pan Flute,Bottle,'
  + 'Shakuhachi,Whistle,Ocarina,Square Lead,Saw Lead,Calliope Lead,Chiff Lead,Charang Lead,Voice Lead,Fifths Lead,Bass Lead,New Age Pad,Warm Pad,Polysynth Pad,'
  + 'Choir Pad,Bowed Pad,Metallic Pad,Halo Pad,Sweep Pad,Rain,Soundtrack,Crystal,Atmosphere,Brightness,Goblins,Echoes,Sci-fi,Sitar,Banjo,Shamisen,Koto,Kalimba,'
  + 'Bagpipe,Fiddle,Shanai,Tinkle Bell,Agogo,Steel Drums,Woodblock,Taiko,Melodic Tom,Synth Drum,Reverse Cymbal,Fret Noise,Breath,Seashore,Birds,Telephone,'
  + 'Helicopter,Applause,Gunshot').split(',');

/**
 * The notes of a track on a grid of ticks, as other programs want them: whole numbers, none before the start, each at least a tick
 * long, and the same key never pressed again before it is let go.
 * @param legato ticks by which a note reaches into the slide that follows: a synth set to mono with glide then really glides
 * @returns [{ at, end, pitch, vel: 1..127, slide }] in order
 */
function ticks(track, ppq = PPQ, { legato = 0 } = {}) {
  const notes = (track.notes || []).filter((n) => Number.isFinite(n.beat) && Number.isFinite(n.length) && Number.isFinite(n.pitch)).map((n) => {
    const at = Math.max(0, Math.round(n.beat * ppq));
    return { at, end: Math.max(at + 1, Math.round((n.beat + n.length) * ppq)), pitch: clamp(Math.round(n.pitch), 0, 127), vel: clamp(Math.round((n.vel ?? 0.8) * 127), 1, 127), slide: !!n.slide };
  }).sort((a, b) => a.at - b.at || a.pitch - b.pitch || b.end - a.end);
  const last = new Map(), out = [];
  notes.forEach((n) => {
    const before = last.get(n.pitch);
    if (before && before.at === n.at) return void (before.vel = Math.max(before.vel, n.vel)); // the same note twice
    if (before && before.end > n.at) before.end = n.at;
    last.set(n.pitch, n);
    out.push(n);
  });
  if (legato) out.forEach((n, i) => {
    const before = out[i - 1];
    if (n.slide && before && before.pitch !== n.pitch && n.at - before.end < ppq / 2 && before.end < n.at + legato) before.end = Math.min(n.at + legato, Math.max(n.end, n.at + 1));
  });
  return out;
}

// ---- writing

const vlq = (n) => {
  const out = [n & 0x7f];
  while ((n = Math.floor(n / 128)) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const meta = (type, data) => [0xff, type, ...vlq(data.length), ...data];
const text = (type, s) => meta(type, [...Buffer.from(plain(s, 80), 'utf8')]);

/** Events [{ at, order, bytes }] as a track. What ends comes before what begins at the same moment. */
function chunk(events, end) {
  let now = 0;
  const parts = [];
  for (const e of events.sort((a, b) => a.at - b.at || a.order - b.order)) {
    parts.push(Buffer.from([...vlq(e.at - now), ...e.bytes]));
    now = e.at;
  }
  parts.push(Buffer.from([...vlq(Math.max(0, end - now)), ...meta(0x2f, [])]));
  const body = Buffer.concat(parts), head = Buffer.alloc(8);
  head.write('MTrk', 'latin1');
  head.writeUInt32BE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** Sharps (above 0) or flats (below 0) of a key, and whether it is a minor one. Null for a scale that no key signature fits. */
function signature(key) {
  if (!key || !Number.isInteger(key.root)) return null;
  const has = new Set((key.scale || []).map((s) => (s + key.root) % 12)), minor = has.size ? key.scale.includes(3) && !key.scale.includes(4) : /min/i.test(key.mode || '');
  const major = (tonic) => [0, 2, 4, 5, 7, 9, 11].map((s) => (tonic + s) % 12);
  // a scale with a raised seventh or with five notes has no signature of its own: it is written as the plain minor or major
  let tonic = [...Array(12).keys()].find((t) => has.size === 7 && major(t).every((p) => has.has(p)));
  if (tonic === undefined) tonic = minor ? (key.root + 3) % 12 : key.root;
  let sf = (tonic * 7) % 12; // steps along the circle of fifths
  if (sf > 6 || (sf === 6 && key.flats)) sf -= 12;
  return { sf, minor };
}

/** @param only the id of one track, for a file of its own */
function write(piece, { only = null } = {}) {
  const tracks = piece.tracks.filter((t) => only === null || t.id === only), end = Math.round(piece.beats * PPQ);
  const [top, below] = piece.meter || [4, 4], key = signature(piece.key), tempo = clamp(Math.round(6e7 / piece.tempo), 1, 0xffffff);
  const first = [
    { at: 0, order: 0, bytes: text(3, piece.title) },
    { at: 0, order: 1, bytes: meta(0x51, [tempo >> 16, (tempo >> 8) & 255, tempo & 255]) },
    { at: 0, order: 2, bytes: meta(0x58, [top, Math.round(Math.log2(below)), Math.round(96 / below), 8]) },
    ...(key ? [{ at: 0, order: 3, bytes: meta(0x59, [key.sf & 255, key.minor ? 1 : 0]) }] : []),
    ...(piece.sections || []).map((s) => ({ at: Math.max(0, Math.round(s.beat * PPQ)), order: 4, bytes: text(6, s.name) })),
  ];
  const chunks = [chunk(first, end)];
  for (const t of tracks) {
    const ch = t.drum ? 9 : clamp(t.channel | 0, 0, 15);
    // tracks on one channel have one level and one place in a player of General MIDI: the last to speak would set it for all of them
    const alone = tracks.filter((x) => (x.drum ? 9 : x.channel) === ch).length === 1;
    const events = [{ at: 0, order: 0, bytes: text(3, t.name || t.id) }, { at: 0, order: 1, bytes: [0xc0 | ch, t.drum ? 0 : clamp(t.program | 0, 0, 127)] }];
    if (alone) {
      events.push({ at: 0, order: 2, bytes: [0xb0 | ch, 7, clamp(Math.round(100 * 10 ** ((t.vol || 0) / 40)), 0, 127)] }); // as General MIDI hears it; 100 is 0 dB
      events.push({ at: 0, order: 2, bytes: [0xb0 | ch, 10, clamp(Math.round(64 + (t.pan || 0) * 63), 0, 127)] });
    }
    let last = end;
    for (const n of ticks(t, PPQ, { legato: PPQ / 16 })) {
      events.push({ at: n.at, order: 5, bytes: [0x90 | ch, n.pitch, n.vel] }, { at: n.end, order: 4, bytes: [0x80 | ch, n.pitch, 64] });
      last = Math.max(last, n.end);
    }
    chunks.push(chunk(events, last));
  }
  const head = Buffer.alloc(14);
  head.write('MThd', 'latin1');
  [[6, 6], [1, 8], [chunks.length, 10], [PPQ, 12]].forEach(([v, o]) => head.writeUInt16BE(v, o));
  return Buffer.concat([head, ...chunks]);
}

// ---- reading

const broken = (why) => new Error(why);
const decode = (b) => {
  const s = b.toString('utf8');
  return plain(s.includes('\ufffd') ? b.toString('latin1') : s, 80); // old files are not in UTF-8
};

/** One track: its events with their times in ticks. */
function events(b, from, length) {
  const to = Math.min(b.length, from + length);
  let i = from, now = 0, running = 0, ended = false;
  const out = [];
  const byte = () => { if (i >= to) throw broken('This MIDI file is cut off in the middle, so it can’t be read. Export it again or get a fresh copy.'); return b[i++]; };
  const number = () => {
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const c = byte();
      n = n * 128 + (c & 0x7f);
      if (c < 0x80) return n;
    }
    throw broken('This MIDI file is damaged, so it can’t be read.');
  };
  const some = (n) => { if (i + n > to) throw broken('This MIDI file is cut off in the middle, so it can’t be read. Export it again or get a fresh copy.'); return b.subarray(i, (i += n)); };
  while (i < to) {
    now += number();
    if (i >= to) break; // a careless end: a time and nothing after it
    let status = b[i];
    if (status < 0x80) { if (!(status = running)) throw broken('This MIDI file is damaged, so it can’t be read.'); } else i++;
    if (status === 0xff) {
      const type = byte(), data = some(number());
      if (type === 0x2f) { ended = true; break; }
      out.push({ at: now, meta: type, data });
    } else if (status === 0xf0 || status === 0xf7) some(number());
    else if (status > 0xf0) i += status === 0xf2 ? 2 : status === 0xf3 ? 1 : 0; // belongs on a cable, not in a file
    else {
      running = status;
      const kind = status >> 4, a = byte() & 0x7f, c = kind === 0xc || kind === 0xd ? 0 : byte() & 0x7f;
      out.push({ at: now, kind, ch: status & 15, a, c });
    }
    if (out.length > MOST * 4) throw broken('This MIDI file is far too large to be a song.');
  }
  // some programs write a wrong length; it only matters when the end of the track isn't there either
  if (!ended && from + length > b.length) throw broken('This MIDI file is cut off in the middle, so it can’t be read. Export it again or get a fresh copy.');
  return out;
}

/** The key that fits the notes best, by how long each of them sounds (the weights are Krumhansl's). */
function guessKey(tracks) {
  const long = Array(12).fill(0);
  tracks.filter((t) => t.channel !== 9).forEach((t) => t.notes.forEach((n) => { long[n.pitch % 12] += Math.min(n.length, 4); }));
  if (long.filter(Boolean).length < 4) return null;
  const tables = { major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] };
  const fit = (x, y) => {
    const mx = x.reduce((s, v) => s + v, 0) / 12, my = y.reduce((s, v) => s + v, 0) / 12;
    const top = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
    return top / Math.sqrt(x.reduce((s, v) => s + (v - mx) ** 2, 0) * y.reduce((s, v) => s + (v - my) ** 2, 0) || 1);
  };
  return Object.entries(tables).flatMap(([mode, w]) => long.map((_, root) => ({ root, mode, fit: fit(w.map((_v, i) => long[(i + root) % 12]), w) })))
    .sort((a, b) => b.fit - a.fit)[0];
}
const named = (root, mode, flats) => ({ root, mode, flats, name: `${(flats ? FLATS : NAMES)[root]} ${mode}`, scale: mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11] });

/**
 * Any MIDI file as { ppq, tempo, tempos: [{ beat, tempo }], meter, key, tracks: [{ name, channel, program, notes: [{ beat, length, pitch, vel }] }],
 * markers: [{ beat, name }], beats }. `key` is null when the file does not say it; times are in quarter notes.
 */
function read(buffer) {
  let b = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (b.length > LARGEST) throw broken('This MIDI file is far too large to be a song.');
  const start = b.subarray(0, 4096).indexOf('MThd'); // some are wrapped (RIFF) or have a few bytes before them
  if (start < 0) throw broken(b.length ? 'This isn’t a MIDI file.' : 'This MIDI file is empty.');
  b = b.subarray(start);
  if (b.length < 14) throw broken('This MIDI file is cut off right at its beginning, so it can’t be read.');
  const division = b.readUInt16BE(12);
  let ppq = division;
  if (division & 0x8000) ppq = (256 - (division >> 8)) * (division & 255) / 2; // counted in film frames: at 120 a quarter is half a second
  if (!ppq) throw broken('This MIDI file is damaged, so it can’t be read.');

  const lists = [];
  for (let i = 8 + b.readUInt32BE(4); i + 8 <= b.length;) {
    const length = b.readUInt32BE(i + 4), id = b.toString('latin1', i, i + 4);
    if (!/^[\x20-\x7e]{4}$/.test(id)) break;
    if (id === 'MTrk') lists.push(events(b, i + 8, length));
    i += 8 + length;
  }
  if (!lists.length) throw broken('There is no music in this MIDI file.');

  const tempos = [], markers = [], tracks = [];
  let meter = null, key = null, beats = 0, many = 0;
  lists.forEach((list, index) => {
    let name = '';
    const channels = new Map(), open = new Map();
    const of = (ch) => channels.get(ch) || channels.set(ch, { name: '', channel: ch, program: 0, notes: [] }).get(ch);
    const close = (id, at) => {
      const n = open.get(id)?.shift();
      if (n) n.length = Math.max(at / ppq - n.beat, 1 / 960);
    };
    for (const e of list) {
      const beat = e.at / ppq;
      if (e.meta === 3 && !name) name = decode(e.data);
      else if (e.meta === 0x51 && e.data.length >= 3) { const us = e.data.readUIntBE(0, 3); if (us) tempos.push({ beat, tempo: Math.round(6e10 / us) / 1000 }); }
      else if (e.meta === 0x58 && e.data.length >= 2 && e.data[0] && e.data[1] < 7) meter ||= [e.data[0], 2 ** e.data[1]];
      else if (e.meta === 0x59 && e.data.length >= 2 && !key) {
        const sf = e.data.readInt8(0), minor = e.data[1] === 1;
        if (Math.abs(sf) <= 7) key = named((((sf * 7) % 12 + 12) % 12 + (minor ? 9 : 0)) % 12, minor ? 'minor' : 'major', sf < 0);
      } else if (e.meta === 6) markers.push({ beat, name: decode(e.data) });
      else if (e.kind === 0xc) { const t = of(e.ch); if (!t.notes.length) t.program = e.a; }
      else if (e.kind === 9 && e.c) {
        if (++many > MOST) throw broken('This MIDI file has far too many notes to be a song.');
        const id = e.ch * 128 + e.a, note = { beat, length: 0, pitch: e.a, vel: Math.round(e.c / 127 * 1000) / 1000 };
        of(e.ch).notes.push(note);
        (open.get(id) || open.set(id, []).get(id)).push(note);
      } else if (e.kind === 8 || e.kind === 9) close(e.ch * 128 + e.a, e.at);
    }
    const last = list.length ? list[list.length - 1].at : 0;
    for (const [id, notes] of open) while (notes.length) close(id, last); // never let go: they last to the end of the track
    const full = [...channels.values()].filter((t) => t.notes.length);
    full.forEach((t) => {
      const own = t.channel === 9 ? 'Drums' : GM[t.program];
      t.name = full.length === 1 ? name || own : lists.length === 1 || !name ? own : `${name}: ${own}`;
      if (!t.name) t.name = `Track ${index + 1}`;
      t.notes.sort((x, y) => x.beat - y.beat || x.pitch - y.pitch);
      for (const n of t.notes) beats = Math.max(beats, n.beat + n.length);
      tracks.push(t);
    });
  });
  if (!tracks.length) throw broken('There are no notes in this MIDI file.');
  tempos.sort((x, y) => x.beat - y.beat);
  markers.sort((x, y) => x.beat - y.beat);
  return { ppq, tempo: tempos[0]?.tempo || 120, tempos: tempos.length ? tempos : [{ beat: 0, tempo: 120 }], meter: meter || [4, 4], key, tracks, markers: markers.slice(0, 500), beats };
}

const count = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/** What is in a file that `read` has read, in five to ten lines for somebody who does not read MIDI. */
function explain(read) {
  const { tracks, tempos, meter, markers, beats } = read, bar = meter[0] * 4 / meter[1], notes = tracks.reduce((s, t) => s + t.notes.length, 0);
  let seconds = 0;
  tempos.forEach((t, i) => {
    const from = i ? t.beat : 0, to = tempos[i + 1]?.beat ?? beats;
    seconds += Math.max(0, Math.min(to, beats) - from) * 60 / t.tempo;
  });
  const different = new Set(tempos.map((t) => Math.round(t.tempo))).size, guessed = read.key ? null : guessKey(tracks);
  const flats = read.key ? !!read.key.flats : [1, 3, 5, 8, 10].includes(guessed?.root);
  const lines = [
    `${count(tracks.length, 'track')} with ${count(notes, 'note')}, ${count(Math.max(1, Math.ceil(beats / bar - 0.05)), 'bar')}, about ${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')} long.`,
    `Tempo ${+read.tempo.toFixed(1)} BPM${different > 1 ? `, and it changes ${tempos.length - 1 === 1 ? 'once' : `${tempos.length - 1} times`}` : ''}, in ${meter.join('/')}.`,
    read.key ? `Key: ${read.key.name}, as the file says.` : guessed ? `The file doesn’t name a key; by its notes it sounds like ${named(guessed.root, guessed.mode, flats).name}.` : 'The file doesn’t name a key.',
  ];
  const drums = tracks.filter((t) => t.channel === 9), rest = tracks.filter((t) => t.channel !== 9).sort((a, b) => b.notes.length - a.notes.length);
  if (drums.length) {
    const hits = (low) => drums.reduce((s, t) => s + t.notes.filter((n) => low.includes(n.pitch)).length, 0);
    const kinds = [[hits([35, 36]), 'kick'], [hits([37, 38, 39, 40]), 'snare or clap'], [hits([42, 44, 46]), 'hi-hat']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`);
    lines.push(`Drums: ${count(drums.reduce((s, t) => s + t.notes.length, 0), 'hit')}${kinds.length ? ` (${kinds.join(', ')})` : ''}.`);
  }
  const shown = rest.length > 5 ? 4 : 5;
  rest.slice(0, shown).forEach((t) => {
    const low = Math.min(...t.notes.map((n) => n.pitch)), high = Math.max(...t.notes.map((n) => n.pitch)), sound = GM[t.program];
    const starts = new Set(t.notes.map((n) => Math.round(n.beat * 16)));
    lines.push(`${t.name}${sound && t.program && !t.name.includes(sound) ? ` (${sound})` : ''}: ${count(t.notes.length, 'note')} from ${nameOf(low, flats)} to ${nameOf(high, flats)}, ${t.notes.length > starts.size * 1.5 ? 'mostly chords' : 'one at a time'}.`);
  });
  if (rest.length > shown) lines.push(`And ${rest.length - shown} more: ${rest.slice(shown, shown + 6).map((t) => t.name).join(', ')}${rest.length > shown + 6 ? ' …' : ''}.`);
  if (markers.length) lines.push(`Marked parts: ${markers.slice(0, 8).map((m) => `${m.name || 'a marker'} (bar ${Math.floor(m.beat / bar + 1e-6) + 1})`).join(', ')}${markers.length > 8 ? ' …' : ''}.`);
  const early = lines.length < 5 && tracks.length && Math.min(...tracks.map((t) => t.notes[0].beat));
  if (lines.length < 5) lines.push(`The first note is in bar ${Math.floor(early / bar + 1e-6) + 1}, the last one ends in bar ${Math.max(1, Math.ceil(beats / bar - 1e-6))}.`);
  return lines;
}

module.exports = { write, read, explain, ticks, signature, PPQ, GM };
