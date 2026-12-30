'use strict';
// Music theory for the score: keys and scales, chord symbols, voicings that move as little as they can, and lines that fit
// the chords. Pure sums, no sound.
const { NAMES, FLATS } = require('./piece');

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], 'harmonic minor': [0, 2, 3, 5, 7, 8, 11], 'melodic minor': [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], 'phrygian dominant': [0, 1, 4, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10], 'minor pentatonic': [0, 3, 5, 7, 10], 'major pentatonic': [0, 2, 4, 7, 9], blues: [0, 3, 5, 6, 7, 10], hirajoshi: [0, 2, 3, 7, 8], 'whole tone': [0, 2, 4, 6, 8, 10],
};
const LETTER = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const mod = (n, m = 12) => ((n % m) + m) % m;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const no = (text) => Object.assign(new Error(text), { mend: true });

/** "Eb" as 3. */
function pitchClass(s) {
  const m = /^([a-g])([#♯]{1,2}|[b♭]{1,2})?$/i.exec(s);
  if (!m) return null;
  return mod(LETTER[m[1].toLowerCase()] + (m[2] ? (/[#♯]/.test(m[2]) ? 1 : -1) * m[2].length : 0));
}

/** "F# minor", "Am", "D dorian" as { root, mode, name, flats, scale }, or null. */
function keyOf(text) {
  const m = /^\s*([a-g](?:#|♯|b|♭| sharp| flat)?)(m(?![a-z])|\s*-?\s*[a-z ]+)?\s*$/i.exec(String(text || ''));
  if (!m) return null;
  const root = pitchClass(m[1].replace(/ sharp/i, '#').replace(/ flat/i, 'b')), said = (m[2] || '').trim();
  let mode = said === 'm' || /^(?:min|natural minor|aeolian)$/i.test(said) ? 'minor' : !said || /^(?:maj|ionian|M)$/.test(said) ? 'major' : said.toLowerCase();
  if (root === null || !SCALES[mode]) return null;
  // The way it is usually written: as few signs as possible.
  const toMajor = { minor: 3, 'harmonic minor': 3, 'melodic minor': 3, dorian: 10, phrygian: 8, 'phrygian dominant': 7, lydian: 7, mixolydian: 5, locrian: 1, 'minor pentatonic': 3, blues: 3, hirajoshi: 3 }[mode] || 0;
  const flats = /[b♭]/.test(m[1].slice(1)) || (!/[#♯]/.test(m[1]) && [5, 10, 3, 8, 1].includes(mod(root + toMajor)));
  return { root, mode, name: `${(flats ? FLATS : NAMES)[root]} ${mode}`, flats, scale: SCALES[mode] };
}
const inKey = (key, pitch) => key.scale.includes(mod(pitch - key.root));
const minorish = (key) => key.scale.includes(3) && !key.scale.includes(4);

const QUALITY = [ // the longest first, as each is the beginning of a shorter one
  [/^(?:maj|M|Δ|\^)13/, [0, 4, 7, 11, 14, 21]], [/^(?:maj|M|Δ|\^)9/, [0, 4, 7, 11, 14]], [/^(?:maj|M|Δ|\^)7/, [0, 4, 7, 11]],
  [/^(?:m|min|-)\(?(?:maj|M|Δ)7\)?/, [0, 3, 7, 11]], [/^(?:m|min|-)7b5|^ø7?|^m7\(b5\)/, [0, 3, 6, 10]], [/^(?:m|min|-)11/, [0, 3, 7, 10, 14, 17]], [/^(?:m|min|-)9/, [0, 3, 7, 10, 14]],
  [/^(?:m|min|-)7/, [0, 3, 7, 10]], [/^(?:m|min|-)6\/?9/, [0, 3, 7, 9, 14]], [/^(?:m|min|-)6/, [0, 3, 7, 9]], [/^(?:m|min|-)add9/, [0, 3, 7, 14]], [/^(?:dim7|°7|o7)/, [0, 3, 6, 9]], [/^(?:dim|°|o)/, [0, 3, 6]],
  [/^(?:aug|\+)7?/, [0, 4, 8]], [/^7sus4|^7sus/, [0, 5, 7, 10]], [/^9sus4?/, [0, 5, 7, 10, 14]], [/^sus2/, [0, 2, 7]], [/^sus4|^sus/, [0, 5, 7]], [/^add9|^2(?!\d)/, [0, 4, 7, 14]], [/^6\/?9/, [0, 4, 7, 9, 14]], [/^6/, [0, 4, 7, 9]],
  [/^13/, [0, 4, 7, 10, 14, 21]], [/^11/, [0, 4, 7, 10, 14, 17]], [/^9/, [0, 4, 7, 10, 14]], [/^7/, [0, 4, 7, 10]], [/^5/, [0, 7]], [/^(?:maj|M(?!i))/, [0, 4, 7]], [/^(?:m(?!aj)|min|-)/, [0, 3, 7]], [/^/, [0, 4, 7]],
];
const ALTER = { b5: [7, 6], '#5': [7, 8], b9: [14, 13], '#9': [14, 15], '#11': [17, 18], b13: [21, 20], add9: [14, 14], add11: [17, 17], sus4: [4, 5] };
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

/** "Dbmaj9/Ab" or "bVI", "iv7" in a key as { symbol, root, bass, pitches }. Throws what is wrong with it. */
function chordOf(text, key) {
  const said = String(text).trim();
  let m = /^([A-G](?:#|♯|b|♭)?)([^/]*(?:\/9)?)(?:\/([A-G](?:#|b)?))?$/.exec(said), root, rest, bass;
  if (m) { root = pitchClass(m[1]); rest = m[2]; bass = m[3] ? pitchClass(m[3]) : root; }
  else {
    m = /^([b#])?(vii|vi|iv|v|iii|ii|i)([^/]*)$/i.exec(said);
    if (!m) throw no(`“${said.slice(0, 20)}” is no chord symbol; write them as Am7, Dbmaj9, G/B, F#m7b5`);
    const scale = minorish(key) ? SCALES.minor : SCALES.major, degree = ROMAN.indexOf(m[2].toLowerCase());
    root = mod(key.root + (m[1] ? SCALES.major[degree] : scale[degree]) + (m[1] === 'b' ? -1 : m[1] ? 1 : 0));
    rest = m[2] === m[2].toLowerCase() && !/^(?:dim|°|o|ø|m)/.test(m[3]) ? `m${m[3]}` : m[3];
    bass = root;
  }
  const [re, base] = QUALITY.find(([q]) => q.test(rest));
  let pitches = [...base], left = rest.replace(re, '').replace(/[(),\s]/g, '');
  while (left) {
    const a = Object.keys(ALTER).find((k) => left.startsWith(k));
    if (!a) throw no(`I don’t know the “${left.slice(0, 12)}” in the chord “${said.slice(0, 20)}”`);
    const [from, to] = ALTER[a];
    pitches = [...pitches.filter((p) => p !== from && !(a === 'sus4' && p === 3)), to];
    left = left.slice(a.length);
  }
  const symbol = /^[A-G]/.test(said) ? said : `${(key.flats ? FLATS : NAMES)[root]}${rest}`;
  return { symbol, root, bass, pitches: [...new Set(pitches)].sort((x, y) => x - y) };
}

/** Which note of a chord a number means: 1 the root, 3 and 5 its third and fifth, 8 the root above, 10 the third above. */
function degreeOf(chord, n) {
  const octave = Math.floor((n - 1) / 7), d = ((n - 1) % 7) + 1, has = (...of) => of.find((x) => chord.pitches.includes(x));
  // When the chord itself has no seventh or ninth, the usual one is meant.
  const semis = { 1: 0, 2: has(14, 2, 13, 15) ?? 14, 3: has(3, 4, 5, 2) ?? 7, 4: has(17, 5, 18) ?? 5, 5: has(7, 6, 8) ?? 7, 6: has(9, 21, 8) ?? 9, 7: has(10, 11, 9) ?? (chord.pitches.includes(3) ? 10 : 11) }[d];
  return (d === 1 || d === 3 || d === 5 ? semis : semis % 12) + 12 * octave;
}

/** Voices a chord near `centre`, moving as little as it can from the voicing before. @returns pitches, low to high */
function voice(chord, before, { centre = 60, size = 4, low = 46, high = 81, open = false } = {}) {
  let tones = [...new Set(chord.pitches.map((p) => mod(chord.root + p)))];
  const fifth = mod(chord.root + 7);
  if (tones.length > size) tones = tones.filter((t) => t !== fifth || tones.length <= size); // the fifth says the least
  if (tones.length > size) tones = tones.filter((t) => t !== chord.root); // the bass has the root
  if (tones.length > size) tones = [...tones.slice(0, 2), ...tones.slice(-(size - 2))];
  let best = null, least = Infinity;
  for (let i = 0; i < tones.length; i++) for (let base = low; base < centre + 7; base++) {
    if (mod(base) !== tones[i]) continue;
    const v = [base];
    for (let k = 1; k < tones.length; k++) { let p = v[k - 1] + 1; while (mod(p) !== tones[(i + k) % tones.length]) p++; v.push(p); }
    if (open && v.length > 3) { v[1] += 12; v.sort((a, b) => a - b); }
    if (v[v.length - 1] > high) continue;
    let cost = Math.abs(v.reduce((a, b) => a + b, 0) / v.length - centre) * (before ? 0.35 : 1);
    if (before) for (const p of v) cost += Math.min(...before.map((q) => Math.abs(p - q))) + (before.length === v.length ? 0 : 0.2);
    if (before && before.length === v.length) cost += Math.abs(v[v.length - 1] - before[before.length - 1]) * 0.6;
    for (let k = 1; k < v.length; k++) { if (v[k] - v[k - 1] === 1) cost += 2.5; if (v[k] < 53 && v[k] - v[k - 1] < 4) cost += 3; } // close and low is mud
    if (cost < least) { least = cost; best = v; }
  }
  return best || tones.map((t) => 60 + t).sort((a, b) => a - b);
}

/** The octave of a pitch class that lies nearest to `centre`. */
const near = (pc, centre) => { const d = mod(pc - centre); return centre + (d > 6 ? d - 12 : d); };
/** Moves a pitch by steps of the scale. */
function step(key, pitch, by) {
  if (!Number.isFinite(pitch + by)) return pitch;
  let p = Math.round(pitch), left = Math.round(Math.abs(by));
  while (!inKey(key, p)) p--;
  while (left) { p += Math.sign(by); if (inKey(key, p)) left--; }
  return p;
}
/** The same thing always gives the same numbers, so a song sounds the same each time it is made. */
function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

module.exports = { SCALES, pitchClass, keyOf, inKey, minorish, chordOf, degreeOf, voice, near, step, random, mod, clamp, no };
