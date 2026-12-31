'use strict';
// What can be told of a piece of music without hearing it: from the score as it was read (../../craft/music/piece.js), from what
// the ears measured of the mix (../../craft/music/ears.js) and of each track. Few findings that are true, the worst first.
const { nameOf, NAMES, FLATS } = require('../../craft/music/piece');

const MOST = 8;
// loud: LUFS that finished records of the kind are found at, with room below for a mix that is not pressed as hard.
// low: how much of all energy lies below 150 Hz. mud and harsh: how much of what is above 150 Hz lies at 150-400 and at 1500-5000 Hz
// at most. top: how much lies above 1500 Hz at least. Shares from 0 to 1; the usual ones follow from the falling spectrum of
// 2 dB an octave that studies of chart music find. sub: lowest level of 20-60 Hz against the whole, in dB.
const BASE = { loud: [-15, -6.5], low: [0.2, 0.93], mud: 0.8, harsh: 0.42, top: 0.025, sub: null, drums: true, bass: true, free: 0, still: 20, duck: true };
const GENRES = {
  default: {},
  trap: { loud: [-13.5, -6], low: [0.35, 0.975], sub: -11 },
  drill: { loud: [-13.5, -6], low: [0.35, 0.975], sub: -11, free: 1 },
  lofi: { loud: [-18, -9], mud: 0.86, top: 0.008, low: [0.18, 0.95], free: 1, still: 24, duck: false },
  boombap: { loud: [-15, -7], low: [0.28, 0.96], free: 1, still: 24, duck: false },
  house: { loud: [-13.5, -6], low: [0.3, 0.95], sub: -14, still: 24 },
  techno: { loud: [-13.5, -5.5], low: [0.35, 0.97], sub: -13, still: 32, free: 1 },
  dnb: { loud: [-12.5, -5], low: [0.3, 0.95], sub: -13 },
  synthwave: { loud: [-14.5, -7] },
  pop: { loud: [-14.5, -6], harsh: 0.45 },
  afrobeats: { loud: [-14, -6.5], low: [0.28, 0.95] },
  reggaeton: { loud: [-13.5, -6], low: [0.3, 0.95], sub: -15 },
  ambient: { loud: [-26, -11], low: [0, 0.95], mud: 0.9, top: 0.003, drums: false, bass: false, free: 1, still: 48, duck: false },
  orchestral: { loud: [-27, -10], low: [0.02, 0.85], mud: 0.86, top: 0.006, drums: false, bass: false, free: 2, still: 32, duck: false },
  jazz: { loud: [-20, -9], low: [0.12, 0.9], mud: 0.86, top: 0.01, free: 2, still: 32, duck: false },
  rock: { loud: [-14, -6], low: [0.15, 0.85], harsh: 0.52, duck: false, free: 1 },
};
const ALIASES = [[/drill/, 'drill'], [/trap|phonk/, 'trap'], [/lo.?fi|chill.?hop/, 'lofi'], [/boom.?bap|hip.?hop|rap/, 'boombap'], [/jazz|swing|bossa/, 'jazz'], [/techno/, 'techno'], [/house|edm|garage|trance/, 'house'], [/dnb|drum.{0,5}bass|jungle/, 'dnb'], [/synth.?wave|retro|80s/, 'synthwave'], [/afro|amapiano/, 'afrobeats'], [/reggaeton|dembow|latin/, 'reggaeton'], [/ambient|drone|meditat/, 'ambient'], [/orchest|classic|cinematic|film|epic/, 'orchestral'], [/rock|metal|punk/, 'rock'], [/pop|r.?n.?b|soul|funk|disco/, 'pop']];
function limits(genre = '') {
  const g = String(genre).toLowerCase(), key = GENRES[g] ? g : ALIASES.find(([p]) => p.test(g))?.[1] || 'default';
  return { ...BASE, ...GENRES[key], key };
}

const mod = (n) => ((n % 12) + 12) % 12, percent = (x) => `${Math.round(x * 100)}%`, power = (v) => 10 ** ((v ?? -120) / 10), median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const listed = (list, most = 4) => `${list.slice(0, most).join(', ')}${list.length > most ? ' …' : ''}`;
const called = (t) => t.name || t.id;
/** "bars 3, 7 and others": where to look in the score */
const bars = (piece, beats) => { const all = [...new Set(beats.map((b) => Math.floor(b / piece.perBar + 1e-3) + 1))]; return `bar${all.length > 1 ? 's' : ''} ${listed(all)}`; };
const chordAt = (piece, beat) => { const list = piece.chords || []; let found = null; for (const c of list) if (c.beat <= beat + 0.06 && c.beat + c.length > beat + 0.06) found = c; return found; };
const tonesOf = (c) => (c.pitches || []).map((p) => mod(c.root + p));

/** What the mix sounds like, by the figures. */
function sound(add, { heard: h, piece, stems, g }) {
  if (!h) return;
  if (h.lufs <= -70) return add(100, true, 'The mix is silent', 'Check that the tracks have notes, sounds and a vol above -20');
  if (h.truePeak > 0.1 || h.clipped > 20) add(90, true, `The mix clips: it reaches ${h.truePeak} dBTP${h.clipped ? ` and ${h.clipped} samples are cut off` : ''}`, 'Set "loudness" 2 dB lower, and lower vol of the loudest tracks');
  else if (h.truePeak > -0.75) add(35, false, `The peaks reach ${h.truePeak} dBTP, which can crackle once it is made into an MP3`, 'Lower vol of the loudest tracks by 1 dB, so that it stays below -1 dBTP');
  const [quiet, loud] = g.loud, asked = g.key === 'default' ? 'finished songs' : g.key;
  if (h.lufs < quiet) add(h.lufs < quiet - 5 ? 60 : 38, h.lufs < quiet - 5, `It is too quiet: ${h.lufs} LUFS, ${asked} lies between ${quiet} and ${loud}`, `Leave "loudness" out of the score or set it to ${Math.round((quiet + loud) / 2)}; if single hits stand in the way, lower vol of the track that peaks, mostly kick or snare`);
  if (h.lufs > loud) add(50, h.lufs > loud + 2, `It is pressed too hard: ${h.lufs} LUFS, louder than ${asked} usually is (up to ${loud})`, `Set "loudness" to about ${Math.round((quiet + loud) / 2)}, so that the drums can breathe`);
  const b = h.bands;
  if (b) {
    const low = power(b.sub) + power(b.bass), rest = power(b.lowmid) + power(b.mid) + power(b.highmid) + power(b.high) + power(b.air) || 1e-12;
    const mud = power(b.lowmid) / rest, harsh = power(b.highmid) / rest, top = (power(b.highmid) + power(b.high) + power(b.air)) / rest;
    const who = (...names) => { // the track that puts the most into these bands
      const list = (stems || []).filter((s) => s.bands && s.lufs > -60).map((s) => ({ s, v: names.reduce((n, k) => n + power(s.bands[k]), 0) * power(s.lufs) })).sort((x, y) => y.v - x.v);
      return list[0] && (piece?.tracks?.find((t) => t.id === list[0].s.id)?.name || list[0].s.id);
    };
    const drumless = piece && !piece.tracks.some((t) => t.group === 'bass' || t.drum);
    if (low < g.low[0] && !drumless) add(55, low < g.low[0] / 3, `It is thin: only ${percent(low)} of the energy is below 150 Hz, ${asked} has at least ${percent(g.low[0])}`, 'Raise vol of bass and kick by 2 to 4 dB, or play the bass an octave lower');
    else if (g.sub !== null && (b.sub ?? -120) < g.sub && !drumless) add(48, b.sub < g.sub - 12, `There is almost nothing below 60 Hz (${b.sub} dB against the whole), where ${g.key} lives`, 'Play the bass an octave lower, around F1 to C2, or take an 808 or a sub sound for it');
    if (low > g.low[1]) add(46, false, `The low end buries the rest: ${percent(low)} of the energy is below 150 Hz`, `Lower vol of ${who('sub', 'bass') || 'bass and kick'} by 3 dB and raise chords and lead`);
    if (mud > g.mud) add(44, false, `It is muddy: ${percent(mud)} of what lies above the bass is crowded between 150 and 400 Hz`, `Play ${who('lowmid') || 'the chords'} an octave higher or 3 dB lower, and let only one track fill that range`);
    if (harsh > g.harsh) add(45, false, `It is harsh: ${percent(harsh)} of what lies above the bass is between 1.5 and 5 kHz`, `Lower vol of ${who('highmid') || 'the brightest track'} by 3 dB, or take a softer sound for it`);
    else if (top < g.top) add(36, false, `It is dull: hardly anything (${(top * 100).toFixed(1)}%) lies above 1.5 kHz`, 'Add hats, a shaker or a brighter sound for lead or chords, or raise the ones there are');
  }
  if (h.correlation < 0.1) add(47, h.correlation < -0.2, `Left and right work against each other (correlation ${h.correlation}), so on a phone or in a club much of it disappears`, 'Bring pan closer to 0 on the main tracks and use less reverb and delay');
  if ((h.width?.low ?? -60) > -10 && b && power(b.sub) + power(b.bass) > 0.08) {
    const off = piece?.tracks?.filter((t) => (t.group === 'bass' || /kick|808/i.test(`${t.id} ${t.sound}`)) && Math.abs(t.pan || 0) > 0.05).map(called);
    add(40, false, 'The low end is not in the middle: below 120 Hz left and right differ', `Set pan to 0 and reverb to 0 for ${off?.length ? listed(off) : 'bass and kick'}`);
  }
  const bar = piece ? piece.perBar * 60 / piece.tempo : 2, hole = (h.silence || []).filter((s) => s.where === 'middle' && s.length > bar * 0.95), last = (h.silence || []).find((s) => s.where === 'end' && s.length > 5.5), lead = (h.silence || []).find((s) => s.where === 'start' && s.length > 1);
  if (hole.length && !piece) add(50, true, `There is silence in the middle, at ${listed(hole.map((s) => `${s.from} s`))}`, 'Let something ring or play there');
  if (lead) add(30, false, `It begins with ${lead.length} seconds of silence`, 'Let the first notes begin on beat 0');
  if (last) add(20, false, `It ends with ${last.length} seconds of silence`, 'Shorten the last section or the reverb at the end');
  // An intro of nothing but one chord that dies away cannot be heard after what follows it.
  const sec = piece ? 60 / piece.tempo : 0, parts = (piece?.sections || []).map((x) => ({ name: x.name, at: (h.curve || []).slice(Math.ceil(x.beat * sec), Math.floor((x.beat + x.beats) * sec)) })).filter((x) => x.at.length >= 3).map((x) => ({ name: x.name, lufs: median(x.at) }));
  const top = parts.length > 1 ? parts.reduce((a, b) => (b.lufs > a.lufs ? b : a)) : null, faint = top ? parts.slice(0, -1).filter((x) => top.lufs - x.lufs > (g.free ? 26 : 18)) : [];
  if (faint.length) add(54, false, `“${faint[0].name}” is almost silent, ${Math.round(top.lufs - faint[0].lufs)} dB below “${top.name}”`, 'Let its chords be struck again every bar or half bar, or add one more track that carries it, and leave out "fade" there');
}

/** Tracks that cannot be heard, or that stand in each other's way. */
function balance(add, { heard, piece, stems, g }) {
  if (!stems?.length) return;
  const mix = heard?.lufs ?? Math.max(...stems.map((s) => s.lufs)), name = (s) => piece?.tracks?.find((t) => t.id === s.id)?.name || s.id, track = (s) => piece?.tracks?.find((t) => t.id === s.id);
  const lost = stems.filter((s) => { const t = track(s); return (!t || t.notes.length > 3) && s.lufs < mix - (s.group === 'fx' ? 40 : s.group === 'drums' && !/kick|snare|clap/i.test(`${s.id} ${s.sound}`) ? 36 : 28); }); // hats are far below and still heard
  if (lost.length) add(52, lost.some((s) => s.group !== 'drums' && s.group !== 'fx'), `${listed(lost.map((s) => `${name(s)} (${Math.round(mix - s.lufs)} dB below the mix)`), 3)} can hardly be heard`, 'Raise vol there by 4 dB, give it longer or more notes or another sound, or leave the track out');
  const tonal = stems.filter((s) => ['chords', 'lead'].includes(s.group) && s.bands && !lost.includes(s));
  let worst = null;
  for (const a of tonal) for (const b of tonal) {
    if (a === b || a.lufs - b.lufs < (g.free > 1 || !g.drums ? 14 : b.group === 'lead' ? 8 : 11)) continue;
    const share = ['lowmid', 'mid', 'highmid', 'high'].reduce((n, k) => n + Math.min(power(a.bands[k]), power(b.bands[k])), 0), ta = track(a), tb = track(b);
    let together = 1;
    if (ta?.notes.length && tb?.notes.length) {
      const pa = ta.notes.map((n) => n.pitch), pb = tb.notes.map((n) => n.pitch);
      if (Math.min(...pb) - 2 > Math.max(...pa) || Math.max(...pb) + 2 < Math.min(...pa)) continue; // in another octave it stays audible
      together = tb.notes.filter((n) => ta.notes.some((m) => m.beat < n.beat + n.length && m.beat + m.length > n.beat)).length / tb.notes.length;
    }
    if (share > 0.6 && together > 0.5 && (!worst || a.lufs - b.lufs > worst.by)) worst = { a, b, by: a.lufs - b.lufs };
  }
  if (worst) add(worst.b.group === 'lead' ? 51 : 34, false, `${name(worst.a)} covers ${name(worst.b)}: they play at the same time in the same range, and it is ${Math.round(worst.by)} dB louder`, `Move ${name(worst.b)} an octave up, raise its vol by ${Math.min(4, Math.round(worst.by / 2))} dB, or pan the two apart`);
}

/** Wrong notes: outside the key, against the chord, in the wrong octave. */
function notes(add, { piece, g }) {
  const { key } = piece, tonal = piece.tracks.filter((t) => !t.drum && t.group !== 'fx' && t.notes.length), scale = new Set((key?.scale || []).map((s) => mod(key.root + s)));
  const spell = (p) => (key?.flats ? FLATS : NAMES)[mod(p)];
  if (scale.size >= 5) {
    const wrong = tonal.map((t) => {
      const off = t.notes.filter((n) => {
        const pc = mod(n.pitch), c = chordAt(piece, n.beat);
        if (scale.has(pc) || (c && tonesOf(c).includes(pc)) || n.length <= 0.5) return false;
        const step = mod(pc - key.root), minor = key.mode !== 'major';
        return !(n.length <= 1 && ((minor && [11, 6].includes(step)) || (!minor && [3, 6, 10].includes(step)) || g.free)); // leading note and blue notes, as long as they pass
      });
      return { t, off, share: off.length / t.notes.length };
    }).filter((w) => w.off.length >= 1 + g.free * 2 && w.share > 0.01 + 0.06 * g.free).sort((a, b) => b.off.length - a.off.length);
    if (wrong.length) {
      const { t, off, share } = wrong[0], names = [...new Set(off.map((n) => spell(n.pitch)))];
      add(58 + Math.min(20, share * 60), share > 0.08 && off.length >= 3, `${called(t)} plays notes outside ${key.name} that no chord explains: ${listed(names)} in ${bars(piece, off.map((n) => n.beat))}${wrong.length > 1 ? `; ${listed(wrong.slice(1).map((w) => called(w.t)))} too` : ''}`, `Take the nearest note of ${key.name}: ${[...scale].map(spell).join(' ')}`);
    }
  }
  // A piano or a harp alone whose lowest tone is in the middle of the keys: a tune with chords, and no left hand.
  const lowest = Math.min(...tonal.flatMap((t) => t.notes.map((n) => n.pitch)));
  if (tonal.length && piece.bars >= 8 && !piece.tracks.some((t) => t.drum && t.notes.length) && tonal.every((t) => /piano|harp$/i.test(t.sound || '')) && lowest >= 43) add(64, true, `The ${tonal[0].sound} plays alone and has no left hand: its lowest note is ${nameOf(lowest, key?.flats)}, so nothing carries the tune`, 'Write "only": "piano" and leave the left hand to the arranger, or add a track "left hand" with "octave": -2, "pedal": true and broken chords such as "1:4 5:4? 10:8?"');
  if (piece.chords?.length) {
    const clash = tonal.filter((t) => t.group === 'lead').map((t) => ({ t, off: t.notes.filter((n) => {
      const c = chordAt(piece, n.beat);
      if (!c || n.length < 1 || n.beat % 1 > 0.12) return false;
      const set = tonesOf(c), pc = mod(n.pitch), until = Math.min(n.beat + n.length, c.beat + c.length) - n.beat;
      return until >= 1 && !set.includes(pc) && set.includes(mod(pc - 1)); // a half step above a note of the chord grates; below it, it is only colour
    }) })).filter((c) => c.off.length >= 3 + g.free * 2 && c.off.length / c.t.notes.length > 0.08).sort((a, b) => b.off.length - a.off.length)[0];
    if (clash) add(57, clash.off.length / clash.t.notes.length > 0.2, `${called(clash.t)} holds notes a half step above a note of the chord, which grates: ${listed(clash.off.slice(0, 3).map((n) => `${spell(n.pitch)} over ${chordAt(piece, n.beat).symbol} in bar ${Math.floor(n.beat / piece.perBar + 1e-3) + 1}`), 3)}`, 'Hold notes of the chord on the beat, and use these only in passing, half a beat at most');
    for (const t of tonal.filter((x) => x.group === 'bass')) {
      if (new Set(t.notes.map((n) => mod(n.pitch))).size === 1) continue; // one note held under all chords is meant
      const met = [], off = [];
      piece.chords.forEach((c, i) => {
        if (i && piece.chords[i - 1].root === c.root) return;
        const n = t.notes.find((x) => x.beat >= c.beat - 0.13 && x.beat < c.beat + 0.5);
        if (!n) return;
        met.push(c);
        if (![mod(c.root), mod(c.bass ?? c.root)].includes(mod(n.pitch))) off.push({ c, n });
      });
      if (off.length >= 3 && off.length / met.length > 0.35) add(56, off.length / met.length > 0.6 && !g.free, `${called(t)} is not on the root when the chord changes, ${off.length} of ${met.length} times: ${listed(off.slice(0, 3).map(({ c, n }) => `${spell(n.pitch)} under ${c.symbol} in bar ${Math.floor(c.beat / piece.perBar + 1e-3) + 1}`), 3)}`, 'Begin each chord with its root in the bass, and move away from it only afterwards');
    }
  }
  for (const t of tonal) {
    const pitches = t.notes.map((n) => n.pitch), middle = median(pitches), high = pitches.filter((p) => p >= 60).length / pitches.length;
    if (t.group === 'bass' && high > 0.4) add(54, high > 0.7, `${called(t)} is too high for a bass: ${percent(high)} of its notes are at C4 or above`, `Lower it by ${middle >= 72 ? 'three octaves' : middle >= 60 ? 'two octaves' : 'an octave'}, to about E1 to G2`);
    else if (t.group === 'bass' && middle < 24) add(42, false, `${called(t)} is so low (around ${nameOf(middle, key?.flats)}) that most speakers can’t play it`, 'Raise it by an octave');
    if (t.group === 'chords' && middle < 48 && t.notes.some((n, i) => i && Math.abs(n.beat - t.notes[i - 1].beat) < 0.05 && Math.abs(n.pitch - t.notes[i - 1].pitch) <= 4)) add(43, false, `${called(t)} plays close chords below C3 (around ${nameOf(middle, key?.flats)}), which turns to mud`, 'Raise it by an octave, or leave only root and fifth down there');
    if (t.group === 'lead' && middle < 50 && !tonal.some((x) => x.group === 'lead' && median(x.notes.map((n) => n.pitch)) >= 50)) add(33, false, `${called(t)} is very low for a melody (around ${nameOf(middle, key?.flats)})`, 'Raise it by an octave or two, to about C4 to C6');
    if (t.group !== 'bass' && middle > 100) add(33, false, `${called(t)} is so high (around ${nameOf(middle, key?.flats)}) that it only whistles`, 'Lower it by an octave or two');
  }
}

const kick = (piece) => piece.tracks.find((t) => t.drum && t.notes.length && /kick|bass drum|bd\b/i.test(`${t.id} ${t.name} ${t.sound}`));
/** The bar of a track as a word, without the small differences of a human hand. */
const print = (t, from, to, perBar) => t.notes.filter((n) => n.beat >= from - 0.1 && n.beat < to - 0.1).map((n) => `${Math.round((n.beat - from) * 6) % (perBar * 6 * 64)}:${t.drum ? '' : n.pitch}`).sort().join(' ');

/** How it is laid out: contrast, repetition, holes, beginning and end. */
function shape(add, { piece, g, loop }) {
  const { perBar } = piece, tracks = piece.tracks.filter((t) => t.notes.length), sections = piece.sections || [];
  const idle = piece.tracks.filter((t) => !t.notes.length);
  if (!tracks.length) return add(100, true, 'There is not a single note in it', 'Give the sections tracks to play and the tracks patterns');
  if (idle.length) add(41, false, `${listed(idle.map(called))} never play${idle.length > 1 ? '' : 's'}`, 'Let it play in a section, or take it out');
  const total = Math.max(piece.bars || 0, 1), sounding = Array.from({ length: total }, () => new Set());
  for (const t of tracks) for (const n of t.notes) for (let b = Math.max(0, Math.floor(n.beat / perBar + 0.02)); b < total && b * perBar < n.beat + Math.max(n.length, 0.01) - 0.02; b++) sounding[b].add(t.id);
  const first = sounding.findIndex((s) => s.size), end = sounding.findLastIndex((s) => s.size), empty = sounding.map((s, b) => (s.size || b < first || b > end ? 0 : b + 1)).filter(Boolean), late = total - 1 - end;
  if (first > 0) add(49, first > 1, `The first ${first > 1 ? `${first} bars are` : 'bar is'} empty`, 'Begin at bar 1 with something');
  if (empty.length) add(empty.length > 1 ? 62 : 32, empty.length > 1, `Nothing at all plays in bar${empty.length > 1 ? 's' : ''} ${listed(empty)}`, 'Let a pad, a tail or a fill carry over it; for a break half a bar of silence is enough');
  if (late > 1) add(31, false, `The last ${late} bars are empty`, 'Shorten the last section or let it fade out there');
  // Bars, sections and longer stretches that are the same.
  const bar = (t, b) => print(t, b * perBar, (b + 1) * perBar, perBar), whole = Array.from({ length: total }, (_, b) => tracks.map((t) => bar(t, b)).join('|'));
  const same = [];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i], n = Math.min(a.bars, b.bars);
    if (n < 4) continue;
    const alike = Array.from({ length: n }, (_, k) => whole[a.bar + k] === whole[b.bar + k]).filter(Boolean).length / n;
    if (alike > 0.85) same.push([a, b]);
  }
  if (same.length && !loop) add(53, same.length > 1, `“${same[0][1].name}” plays exactly what “${same[0][0].name}” before it plays${same.length > 1 ? `, and so do ${same.length - 1} more sections` : ''}`, 'Bring one track in or take one out, change the drum pattern or the octave of the lead, and end the section with a fill');
  let still = 0, from = 0, longest = 0, where = 0;
  for (let b = 4; b < total; b++) { // four bars are heard as one phrase, so what comes back after four has not changed
    if (whole[b] && whole[b] === whole[b - 4]) { still++; if (still > longest) { longest = still; where = from; } } else { still = 0; from = b - 3; }
  }
  if (!same.length && !loop && longest + 4 > g.still) add(47, false, `Nothing changes for ${longest + 4} bars, from bar ${where + 1} on`, 'Every 8 bars something should come, go or vary: a hat pattern, a counter melody, a fill, a filter or a gap in the drums');
  const leads = tracks.filter((x) => x.group === 'lead').map((t) => { const list = Array.from({ length: total }, (_, b) => bar(t, b)).filter(Boolean); return { t, times: list.length, kinds: new Set(list).size }; });
  // Beside a real melody a small figure may go round and round.
  if (leads.length && leads.every((l) => l.kinds === 1) && leads[0].times >= (['techno', 'house'].includes(g.key) ? 12 : 6)) add(50, false, `${called(leads[0].t)} repeats one single bar ${leads[0].times} times`, 'Write a phrase of at least two, better four bars: a call, an answer, and an ending that differs the second time');
  // The drums that never change are what gives a beat away as a machine's. In house and techno only the hats have to move.
  const steady = tracks.filter((t) => t.group === 'drums' && (['techno', 'house'].includes(g.key) ? /hat/i : /kick|hat/i).test(`${t.id} ${t.name} ${t.voice || ''}`)).map((t) => { const list = Array.from({ length: total }, (_, b) => bar(t, b)).filter(Boolean), often = {}; for (const x of list) often[x] = (often[x] || 0) + 1; return { t, most: Math.max(0, ...Object.values(often)), times: list.length }; }).filter((x) => x.times >= 12 && x.most / x.times > 0.92);
  if (!loop && steady.length) add(46, false, `${listed(steady.map((x) => called(x.t)))} play${steady.length > 1 ? '' : 's'} the same bar ${steady[0].most} times out of ${steady[0].times}`, 'Write a second and a third drum pattern (a kick moved or left out, a hat roll or an open hat at the end of bar 4) and give each section its own order of them, such as "a a b c"');
  if (loop || total < 16) return;
  const set = (s) => tracks.filter((t) => Array.from({ length: s.bars }, (_, k) => sounding[s.bar + k]).filter((x) => x?.has(t.id)).length > s.bars / 3).map((t) => t.id).sort().join(' ');
  const sets = sections.map(set), full = sounding.filter((s) => s.size >= tracks.length * 0.95).length / total;
  if (tracks.length >= 3 && full > 0.9) add(59, true, `All ${tracks.length} tracks play from the first bar to the last, so nothing is built up`, 'Begin with one or two tracks, let the drums drop in, thin out before the hook, and take parts away at the end');
  else if (sections.length < 2 && total >= 24) add(48, false, `It has no parts: ${total} bars in one stretch`, 'Divide it into intro, verse, hook, break and outro that differ in what plays');
  else if (sections.length > 2 && new Set(sets).size === 1) add(48, false, 'The same tracks play in every section, so there is no contrast', 'Let the hook have more than the verse (lead, second chords, open hats) and the break less (no drums)');
  else if (total >= 24 && tracks.length >= 4) {
    const most = Math.max(...sounding.map((s) => s.size));
    if (sounding[0].size >= most) add(33, false, 'It begins with everything at once, without an intro', 'Give it 4 bars with only one or two tracks first');
    const busy = (b) => tracks.reduce((n, t) => n + t.notes.filter((x) => Math.floor(x.beat / perBar + 0.02) === b).length, 0);
    if (sounding[end].size >= most && busy(end) >= 0.7 * busy(end - 4)) add(32, false, 'It just stops: the last bar is like those before, with all tracks playing', 'End with an outro of 2 to 4 bars that thins out, or with one last held chord');
  }
}

/** Kick and bass, and how alive the playing is. */
function playing(add, { piece, g }) {
  const k = kick(piece), low = piece.tracks.filter((t) => t.group === 'bass' && t.notes.length);
  if (k && g.duck) for (const t of low) {
    if ((t.duck || 0) >= 0.15) continue;
    const both = k.notes.filter((n) => t.notes.some((m) => m.beat <= n.beat + 0.1 && m.beat + m.length > n.beat + 0.1)).length / k.notes.length;
    if (both > 0.4) { add(37, false, `Kick and ${called(t)} share the low end: ${percent(both)} of the kicks fall on a bass note, and nothing makes room`, `Set duck of ${called(t)} to about ${g.key === 'house' || g.key === 'techno' ? '0.6' : '0.4'}`); break; }
  }
  const stiff = piece.tracks.filter((t) => t.notes.length >= 12 && t !== k && !/snare|clap/i.test(`${t.id} ${t.sound}`) && Math.max(...t.notes.map((n) => n.vel)) - Math.min(...t.notes.map((n) => n.vel)) < 0.03);
  if (stiff.length > (['techno', 'house'].includes(g.key) ? 2 : 0) && stiff.some((t) => t.drum || t.group === 'lead' || stiff.length > 1)) add(39, false, `Every note of ${listed(stiff.map(called), 3)} is struck equally hard, which sounds like a machine`, 'Vary velocity: accents on the beat, quieter ones between, between about 0.5 and 1');
}

// What can be asked for by name: how it is said, how a track with it is called, and which General MIDI sounds are one.
const THINGS = [
  ['piano', /\b(?:piano|keys)\b(?! ?roll)/, /piano|keys|rhodes|\bep\b|wurli/, [0, 7]], ['Rhodes', /\brhodes\b|\belectric piano\b/, /rhodes|electric piano|\bep\b|e-?piano|wurli/, [4, 5]],
  ['guitar', /\bguitars?\b/, /guitar|gtr/, [24, 31]], ['808', /\b808s?\b/, /808/], ['strings', /\bstrings?\b|\bviolins?\b|\bcellos?\b/, /string|violin|viola|cello|ensemble|orchestra/, [40, 51]],
  ['organ', /\borgan\b/, /organ/, [16, 23]], ['flute', /\bflutes?\b/, /flute|pan ?pipe|recorder/, [72, 79]], ['brass', /\bbrass\b|\btrumpets?\b|\btrombones?\b|\bhorns?\b/, /brass|trumpet|horn|trombone|tuba/, [56, 63]],
  ['saxophone', /\bsax(?:ophone)?s?\b/, /sax/, [64, 67]], ['bells', /\bbells?\b|\bglockenspiel\b/, /bell|glock|music ?box|celesta|vibra|chime/, [8, 15]], ['marimba', /\bmarimba\b|\bkalimba\b/, /marimba|kalimba|mallet/, [12, 13]],
  ['harp', /\bharp\b/, /harp/, [46, 46]], ['choir', /\bchoir\b/, /choir|voice|vox|aah|ooh/, [52, 54]], ['pad', /\bpads?\b/, /pad|warm|atmos|string|choir/, [88, 95]], ['pluck', /\bplucks?\b/, /pluck|kalimba|harp|guitar|bell/],
  ['hi-hats', /\bhi-?\s?hats?\b|\bhats\b/, /hat|\bhh\b/], ['clap', /\bclaps?\b/, /clap/], ['snare', /\bsnares?\b/, /snare|rim/], ['shaker', /\bshakers?\b/, /shaker|cabasa|maraca/], ['cowbell', /\bcowbells?\b/, /cowbell|bell/], ['kick', /\bkicks?\b/, /kick|bass drum|\bbd\b/], ['tom', /\btoms?\b/, /tom/],
  ['drums', /\bdrums?\b|\bpercussion\b/, null], ['bass', /\bbass(?:line)?\b(?! ?drum)/, null], ['melody', /\bmelod(?:y|ies)\b|\blead\b/, null], ['chords', /\bchords?\b/, null],
];
const WORDS = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, fifteen: 15, sixteen: 16, twenty: 20, thirty: 30, forty: 40, sixty: 60, ninety: 90 };
const NUMBER = `(\\d+(?:[.,]\\d+)?|${Object.keys(WORDS).join('|')})`, number = (w) => WORDS[w] ?? parseFloat(w.replace(',', '.'));

/** What was asked for in so many words. */
function wishes(add, { request, piece }) {
  const text = ` ${request.replace(/[’‘]/g, "'").replace(/\s+/g, ' ')} `, low = text.toLowerCase();
  const NO = String.raw`\b(?:no|without|leave out|minus|skip|(?:don't|do not) (?:want|use|add))\s+(?:(?:[\w-]+,? ){1,2}or )?(?:(?:an?|any|the|more|other|loud|big|live|real|heavy|acoustic|electric) ){0,2}`, PART = /^\w*,?\s*(?:in|at|on|for|until|till|during|before|after)\b/;
  const missing = [], unwanted = [];
  for (const [name, said, has, programs] of THINGS) {
    const at = low.match(said);
    if (!at) continue;
    const not = low.match(new RegExp(`${NO}(?:${said.source})`)), after = low.slice(at.index + at[0].length);
    const there = piece.tracks.filter((t) => t.notes.length && (name === 'drums' ? t.drum || t.group === 'drums' : name === 'bass' ? t.group === 'bass' : name === 'melody' ? t.group === 'lead' : name === 'chords' ? t.group === 'chords' : has.test(`${t.id} ${t.name} ${t.sound}`.toLowerCase())));
    if (not) { if (there.length && !PART.test(after)) unwanted.push([name, there]); continue; }
    if (/\b(?:like|as|less|than|remove|replace|drop|mute|delete|lose|cut|quieter|lower)\s+(?:an?\s+|the\s+)?$/.test(low.slice(0, at.index)) || (name === 'bass' && /drum (?:and|&|n|'n') $/.test(low.slice(0, at.index))) || (name === 'drums' && /^ ?(?:and|&|n|'n') bass/.test(after))) continue;
    if (!there.length && !(programs && piece.tracks.some((t) => !t.drum && t.notes.length && t.program >= programs[0] && t.program <= programs[1])) && !(['melody', 'chords'].includes(name) && piece.tracks.filter((t) => t.notes.length && !t.drum).length > 1)) missing.push(name);
  }
  if (missing.length) add(85, true, `Asked for and not there: ${listed(missing)}`, `Add a track with ${missing[0] === 'drums' ? 'drums' : `the sound ${missing[0]}`}, so loud that it is noticed`);
  if (unwanted.length) add(86, true, `They wanted no ${unwanted[0][0]}, but there is ${listed(unwanted[0][1].map(called))}`, 'Take it out everywhere');

  const range = low.match(/(\d{2,3})\s*(?:-|–|to)\s*(\d{2,3})\s*bpm/), tempo = range ? [+range[1], +range[2]] : (() => { const m = low.match(/(\d{2,3}(?:\.\d+)?)\s*(?:bpm|beats per minute)/) || low.match(/\b(?:bpm|tempo)(?: of| at| to| is|:)?\s*(\d{2,3})\b/); return m && [+m[1], +m[1]]; })();
  if (tempo && ![0.5, 1, 2].some((k) => piece.tempo * k >= tempo[0] - 1 && piece.tempo * k <= tempo[1] + 1)) add(84, true, `They asked for ${range ? `${tempo[0]} to ${tempo[1]}` : tempo[0]} BPM, it is ${piece.tempo}`, `Set the tempo to ${tempo[0]}`);
  // "in a minor key" is no key by name, so a small letter counts only where nothing else can be meant.
  const m = text.match(/\b([A-G])\s?(#|♯|b|♭|[ -]?sharp|[ -]?flat)?[ -]?(major|minor|maj|min|m)\b(?! ?key)/) || text.match(/\b(?:in|key of) ([b-g])\s?(#|b|[ -]?sharp|[ -]?flat)?[ -]?(major|minor)\b/) || text.match(/\bkey of ([a-g])\s?(#|b|[ -]?sharp|[ -]?flat)?[ -]?(major|minor)\b/);
  if (m && piece.key) {
    const root = mod({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()] + (/#|♯|sharp/.test(m[2] || '') ? 1 : /b|♭|flat/.test(m[2] || '') ? -1 : 0)), mode = /^maj/.test(m[3]) ? 'major' : 'minor';
    const near = (piece.key.mode === mode) || (mode === 'minor' ? /dorian|phrygian|aeolian|minor/.test(piece.key.mode) : /lydian|mixolydian|ionian/.test(piece.key.mode));
    if (root !== mod(piece.key.root) || !near) add(83, true, `They asked for ${m[1].toUpperCase()}${/#|♯|sharp/.test(m[2] || '') ? '#' : m[2] ? 'b' : ''} ${mode}, it is in ${piece.key.name}`, 'Change key and chords to it');
  }

  const away = String.raw`(?<!\b(?:at|after|from|first|last|every|until|by|around minute|the)\s)`, minutes = low.match(new RegExp(`${away}\\b${NUMBER}(?: and a half)?[- ]?(?:min(?:ute)?s?)\\b(?:(?: and)? ${NUMBER} ?sec(?:ond)?s?)?`)), half = /half a minute/.test(low), colon = low.match(/(?<!\bat )\b(\d):([0-5]\d)\b(?! ?(?:am|pm))/), secs = low.match(new RegExp(`${away}\\b${NUMBER}[- ]?sec(?:ond)?s?\\b(?! (?:intro|outro|fade|break|build))`));
  const want = half ? 30 : minutes ? number(minutes[1]) * 60 + (/and a half/.test(minutes[0]) ? 30 : 0) + (minutes[2] ? number(minutes[2]) : 0) : colon ? +colon[1] * 60 + +colon[2] : secs ? number(secs[1]) : 0;
  const long = piece.beats * 60 / piece.tempo;
  if (want >= 4 && (long < want * 0.82 || long > want * 1.2)) add(82, long < want * 0.6 || long > want * 1.6, `They asked for ${want >= 60 ? `${Math.round(want / 6) / 10} minutes` : `${want} seconds`}, it is ${Math.round(long)} seconds long`, `Make it ${Math.max(1, Math.round(want * piece.tempo / 60 / piece.perBar / 4) * 4)} bars at this tempo`);
  const count = low.match(new RegExp(`${away}\\b${NUMBER}[- ]bars?\\b(?! (?:intro|outro|verse|hook|chorus|break|bridge|drop|build|fill|each|later|of (?:intro|just|only)))`));
  if (count && !want && number(count[1]) >= 2 && !/\b(?:each|every|per)\b/.test(low) && piece.bars !== number(count[1])) add(81, true, `They asked for ${number(count[1])} bars, it has ${piece.bars}`, `Make it ${number(count[1])} bars long in all`);
}

function measure({ request = '', made = {}, source } = {}) { // eslint-disable-line no-unused-vars
  const { piece: score, heard, stems } = made || {}, piece = score?.tracks?.length ? { perBar: 4, bars: 0, sections: [], chords: [], ...score } : null, g = limits(piece?.genre), found = [];
  if (piece) { piece.beats ??= piece.bars * piece.perBar; piece.tempo ||= 120; }
  const add = (weight, grave, what, fix) => { found.push({ weight: weight + (grave ? 100 : 0), what, fix, grave: !!grave }); };
  const loop = /\bloops?\b|\bjingle\b|\bringtone\b|\bsting(?:er)?\b/i.test(request) && !/without loop/i.test(request), about = { request, piece, heard, stems, g, loop };
  // One measure that stumbles over an odd piece must not take the others with it.
  for (const part of [sound, balance, ...(piece ? [notes, shape, playing, wishes] : [])]) { try { part(add, about); } catch (e) { console.error('Critic: music:', part.name, e.message); } }
  return found.sort((a, b) => b.weight - a.weight).slice(0, MOST).map(({ what, fix, grave }) => ({ what, fix, grave }));
}

const rubric = `Nobody has heard this: you judge from the picture, the figures and your score, so claim nothing about the sound that they do not show. As a strict producer, check:
- the wish, word by word: genre, mood, tempo, length, every instrument named
- groove: do kick, snare and hats have the pattern of the genre, with accents and fills, or a plain grid
- low end: bass on the roots, locked with the kick, room for both
- hook: is there a phrase one could sing back, with rhythm, rests and a peak, or only scales up and down
- tension and release: do chords and melody lead somewhere and come home
- transitions: does something announce each new part
- space: gaps, few notes at once, each track in its own octave
- contrast: is the hook fuller than the verse, is there a break, a beginning and an end
A loop copied for minutes is 4 at best. Better the weakest point first.`;

module.exports = { measure, rubric, GENRES, limits };
