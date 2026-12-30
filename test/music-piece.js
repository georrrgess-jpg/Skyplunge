'use strict';
// A short trap beat as the engine would have it after reading a score (see src/main/craft/music/piece.js), written by hand for the
// tests: 24 bars, three sections, drums, an 808 that slides, chords and a melody. A little early and late, as if played.
const wobble = (i) => ((i * 7919) % 13 - 6) / 1000; // always the same, never more than 0.006 of a beat

function samplePiece(over = {}) {
  const roots = [29, 25, 32, 27], chordNotes = [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]], symbols = ['Fm', 'Db', 'Ab', 'Eb'];
  const track = (id, name, group, more) => ({ id, name, group, sound: name.toLowerCase(), drum: group === 'drums', channel: 9, program: 0, vol: -6, pan: 0, reverb: 0, delay: 0, duck: 0, notes: [], ...more });
  const kick = track('kick', 'Kick', 'drums', { sound: '808 kick', pitch: 36, vol: -3 }), snare = track('snare', 'Snare', 'drums', { sound: 'trap snare', pitch: 38, reverb: 0.2 });
  const hat = track('hat', 'Hat', 'drums', { sound: 'closed hat', pitch: 42, vol: -12, pan: 0.2 });
  const bass = track('bass', '808', 'bass', { sound: '808 bass', channel: 0, program: 38, vol: -4 });
  const chords = track('chords', 'Chords', 'chords', { sound: 'warm pad', channel: 1, program: 89, vol: -10, pan: -0.15, reverb: 0.4 });
  const lead = track('lead', 'Lead', 'lead', { sound: 'bell', channel: 2, program: 9, vol: -9, delay: 0.3 });
  const put = (t, beat, length, pitch, vel, slide) => t.notes.push({ beat: Math.max(0, beat + wobble(t.notes.length)), at: beat, length, pitch, vel, ...(slide ? { slide: true } : {}) });
  for (let bar = 0; bar < 24; bar++) {
    const b = bar * 4, c = bar % 4, full = bar >= 8;
    chordNotes[c].forEach((p) => put(chords, b, 3.9, p, 0.6));
    if (full) {
      [0, 1.5, 2.75].forEach((x) => put(kick, b + x, 0.25, 36, 0.95));
      put(snare, b + 2, 0.25, 38, 0.9);
      for (let i = 0; i < 8; i++) put(hat, b + i / 2, 0.2, 42, i % 2 ? 0.5 : 0.75);
      if (c === 3) for (let i = 0; i < 4; i++) put(hat, b + 3 + i / 8, 0.1, 42, 0.4 + i / 10); // a roll; its first hit falls on one that is there
      put(bass, b, 1.5, roots[c], 0.95);
      put(bass, b + 1.5, 1.5, roots[c], 0.8);
      put(bass, b + 3, 0.9, roots[c] + 12, 0.85, true);
    }
    if (bar < 8 || bar >= 16) [72, 68, 65, 67].forEach((p, i) => put(lead, b + i, 0.75, p, 0.7));
  }
  return {
    title: 'Night Drive', genre: 'trap', tempo: 142, meter: [4, 4], perBar: 4, bars: 24, beats: 96, seconds: 96 * 60 / 142 + 2, swing: 0.1,
    key: { root: 5, mode: 'minor', name: 'F minor', flats: true, scale: [0, 2, 3, 5, 7, 8, 10] },
    sections: [
      { name: 'Intro', bar: 0, bars: 8, beat: 0, beats: 32, playing: ['chords', 'lead'] },
      { name: 'Verse', bar: 8, bars: 8, beat: 32, beats: 32, playing: ['kick', 'snare', 'hat', 'bass', 'chords'] },
      { name: 'Hook', bar: 16, bars: 8, beat: 64, beats: 32, playing: ['kick', 'snare', 'hat', 'bass', 'chords', 'lead'] },
    ],
    chords: Array.from({ length: 24 }, (_, i) => ({ beat: i * 4, length: 4, symbol: symbols[i % 4], root: [5, 1, 8, 3][i % 4], bass: [5, 1, 8, 3][i % 4], pitches: i % 4 ? [0, 4, 7] : [0, 3, 7] })),
    tracks: [kick, snare, hat, bass, chords, lead],
    ...over,
  };
}

/** A plain WAV of 16 bits with a quiet tone, so that projects have something real to point at. */
function tone({ seconds = 0.5, rate = 44100, channels = 2, hertz = 220 } = {}) {
  const frames = Math.round(seconds * rate), b = Buffer.alloc(44 + frames * channels * 2);
  b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8, 'latin1');
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * channels * 2, 28); b.writeUInt16LE(channels * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36, 'latin1'); b.writeUInt32LE(frames * channels * 2, 40);
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels; c++) b.writeInt16LE(Math.round(6000 * Math.sin(2 * Math.PI * hertz * i / rate)), 44 + (i * channels + c) * 2);
  return b;
}

module.exports = { samplePiece, tone };
