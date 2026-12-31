'use strict';
// Reads the score that the model has written (JSON, see the brief in ../tools/music.js) and makes a `piece` of it (see ./piece.js):
// patterns become notes, sections are laid one after the other, chords are voiced, and it is swung and humanised as the genre
// wants it. What is wrong is said with the track and the bar, so that the model can mend just that.
const { SOUNDS, soundOf, DRUMS, drumOf } = require('./sounds');
const { GENRES, genreOf } = require('./genres');
const { keyOf, chordOf, degreeOf, voice, near, step, random, mod, clamp, inKey, no } = require('./theory');
const { nameOf } = require('./piece');
const { arrange, isSketch } = require('./arrange');

const MOST = { seconds: 480, tracks: 24, notes: 40000, bars: 400 };
const LOUD = { x: 0.78, X: 1, o: 0.42 };

/** JSON as a model writes it: with comments and a comma too many. */
function parse(source) {
  const text = String(source).trim();
  try { return JSON.parse(text); } catch {}
  const plain = text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[^]*?\*\//g, (_, s) => s || '').replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, (_, s) => s || '');
  try { return JSON.parse(plain); } catch (e) {
    const at = Number(/position (\d+)/.exec(e.message)?.[1]), line = Number.isFinite(at) ? plain.slice(0, at).split('\n').length : 0;
    throw no(`The score is not valid JSON${line ? ` near line ${line}: ${plain.split('\n')[line - 1]?.trim().slice(0, 80)}` : ''} (${e.message.slice(0, 80)})`);
  }
}

/** "x..x|x3.o" as [{ at, length, vel, roll }] in quarter notes, with the length of the pattern in bars. */
function steps(text, perBar, where) {
  const grid = perBar * 4, bars = [];
  for (const raw of String(text).split('|')) {
    const s = raw.replace(/\s+/g, '');
    if (!s) continue;
    if (s === '%' && bars.length) { bars.push(bars[bars.length - 1]); continue; }
    const bad = /[^xXo.\-_1-9]/.exec(s);
    if (bad) throw no(`${where}: “${bad[0]}” is no step; use x, X (accent), o (soft), . (rest), 2 to 9 (a roll of so many)`);
    if (s.length > grid && s.length % grid === 0 && !text.includes('|')) for (let i = 0; i < s.length; i += grid) bars.push(s.slice(i, i + grid));
    else if ([1, 2, 0.5, 0.75, 1.5, 0.25, 4, 3].some((f) => s.length === grid * f)) bars.push(s);
    // Miscounted by one or two, as is easily done with so many dots: the end is cut, or filled with rests.
    else if (Math.abs(s.length - grid) <= 2) bars.push(s.slice(0, grid).padEnd(grid, '.'));
    else throw no(`${where}, bar ${bars.length + 1} has ${s.length} steps; a bar has ${grid} (${grid / 2}, or ${grid * 0.75} and ${grid * 1.5} for triplets, or ${grid * 2} also work)`);
  }
  const hits = [];
  bars.forEach((s, b) => {
    const one = perBar / s.length;
    [...s].forEach((c, i) => {
      const at = b * perBar + i * one;
      if (LOUD[c]) hits.push({ at, length: one, vel: LOUD[c] });
      else if (/[1-9]/.test(c)) for (let k = 0, n = Number(c); k < n; k++) hits.push({ at: at + k * one / n, length: one / n, vel: n === 1 ? LOUD.x : 0.5 + 0.32 * (k / Math.max(1, n - 1)), roll: n > 1 });
    });
  });
  return { bars: Math.max(1, bars.length), hits };
}

const TOKEN = /^(\[[^\]]+\]|[^:!?~*]+)([!?~*]*)(?::(\d+(?:\.\d+)?|\.\d+))?([!?~*]*)$/;
const NOTE = /^([a-g](?:#|b)?)(-?\d)$/i;
/** "c4:2 e4! . | [1 3 5]:4 x:8" as [{ at, length, what: [...], vel, slide }]; lengths are in sixteenths and stay until another is given. */
function line(text, perBar, where) {
  const events = [], bars = String(text).split('|');
  if (!bars[bars.length - 1].trim()) bars.pop();
  if (bars.length && !bars[0].trim()) bars.shift();
  let length = 4, bar = 0, last = null, before = [];
  for (const raw of bars) {
    let words = raw.replace(/\[\s*/g, '[').replace(/\s*\]/g, ']').match(/\[[^\]]*\][^\s]*|\S+/g) || [];
    if (words.length === 1 && words[0] === '%') words = before;
    before = words;
    let at = 0;
    for (const word of words) {
      const m = TOKEN.exec(word);
      if (!m) throw no(`${where}, bar ${bar + 1}: I can’t read “${word.slice(0, 20)}”; write notes as c4:2, chord tones as 1:2 or 5:2, the whole chord as x:4, a rest as .:2`);
      const marks = m[2] + m[4];
      length = m[3] ? Number(m[3]) : length;
      if (!(length > 0)) throw no(`${where}, bar ${bar + 1}: “${word}” has no length`);
      const beat = bar * perBar + at / 4, names = m[1].startsWith('[') ? m[1].slice(1, -1).split(/[\s,]+/).filter(Boolean) : [m[1]];
      at += length;
      if (names[0] === '.' || names[0] === 'r' || names[0] === '-') { last = null; continue; }
      if (names[0] === '_') { if (last) last.length += length / 4; continue; }
      const what = names.map((n) => {
        if (/^x$/i.test(n)) return { chord: true };
        const oct = (n.match(/'/g) || []).length - (n.match(/,/g) || []).length, bare = n.replace(/[',]/g, '');
        const d = /^(R|1[0-7]|[1-9])([#b])?$/.exec(bare);
        if (d) return { degree: d[1] === 'R' ? 1 : Number(d[1]), oct, bend: d[2] === '#' ? 1 : d[2] === 'b' ? -1 : 0 };
        const p = NOTE.exec(bare);
        if (p) { const pc = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[p[1][0].toLowerCase()] + (p[1][1] === '#' ? 1 : p[1][1] === 'b' ? -1 : 0); return { pitch: pc + 12 * (Number(p[2]) + 1 + oct) }; }
        throw no(`${where}, bar ${bar + 1}: “${n.slice(0, 12)}” is neither a note (c#4), a chord tone (1, 3, 5, 7, 8) nor x for the chord`);
      });
      last = { at: beat, length: length / 4, what, vel: marks.includes('!') ? 1 : marks.includes('?') ? 0.48 : 0.76, slide: marks.includes('~'), short: marks.includes('*') };
      events.push(last);
    }
    // A bar that misses by a little is filled with silence or cut short, since asking again costs the user something; one that misses by more was not thought through.
    const off = at / 4 - perBar, first = bar * perBar, end = first + perBar;
    if (Math.abs(off) <= 0.51) { if (off > 0.02) { while (events.length && events[events.length - 1].at >= end - 0.02) events.pop(); last = events[events.length - 1] || null; if (last && last.at >= first) last.length = Math.min(last.length, end - last.at); } } else throw no(`${where}, bar ${bar + 1} has ${+at.toFixed(2)} sixteenths instead of ${perBar * 4}: ${raw.trim().slice(0, 70)}`);
    bar++;
  }
  return { bars: Math.max(1, bar), hits: events };
}

const E = (at, length, what, vel = 0.76, more = {}) => ({ at, length, what: [].concat(what).map((w) => (typeof w === 'object' ? w : { degree: w })), vel, ...more });
const C = { chord: true };
/** Lines that write themselves, one bar at a time, from the chords. @param o { bar, chordAt(beat), nextChord, perBar, kicks: [beats], rnd, key, track } */
const AUTO = {
  hold: (o) => o.changes.map(([at, length]) => E(at, length, C, 0.7)),
  stabs: ({ perBar }) => [[0, 0.5], [0.75, 0.5], [1.5, 0.5], [2.5, 0.5], [3.25, 0.4]].filter(([a]) => a < perBar).map(([a, l], i) => E(a, l * 0.7, C, i ? 0.66 : 0.8)),
  offbeat: ({ perBar, bass }) => Array.from({ length: perBar }, (_, i) => E(i + 0.5, bass ? 0.4 : 0.3, bass ? 1 : C, 0.8)),
  eighths: ({ perBar, bass }) => Array.from({ length: perBar * 2 }, (_, i) => E(i / 2, 0.46, bass ? 1 : C, i % 2 ? 0.62 : 0.8)),
  sixteenths: ({ perBar }) => Array.from({ length: perBar * 4 }, (_, i) => E(i / 4, 0.22, 1, i % 4 ? 0.6 : 0.82)),
  octaves: ({ perBar }) => Array.from({ length: perBar * 2 }, (_, i) => E(i / 2, 0.42, i % 2 ? 8 : 1, i % 2 ? 0.66 : 0.8)),
  root: (o) => o.changes.map(([at, length]) => E(at, length * 0.96, 1, 0.8)),
  808: ({ kicks, perBar }) => (kicks.length ? kicks : [0, 2.5]).map((k, i, a) => E(k, Math.min(1.75, ((a[i + 1] ?? perBar) - k) * 0.95), i && i === a.length - 1 && a.length > 2 ? 5 : 1, 0.85)),
  walking: ({ perBar, key, chordAt, nextRoot, rnd, centre }) => Array.from({ length: perBar }, (_, i) => {
    if (!i) return E(0, 0.92, 1, 0.84);
    if (i === perBar - 1 && nextRoot !== null) return E(i, 0.9, { pitch: near(nextRoot, centre) + (rnd() < 0.5 ? -1 : 1) }, 0.72); // a semitone away from where it goes
    return E(i, 0.92, [3, 5, 6, 8][Math.floor(rnd() * (chordAt(i) ? 3 : 2)) + (i > 1 ? 1 : 0)] || 5, 0.74);
  }),
  strum: ({ perBar }) => [[0, 1, 0.8], [1, 0.5, 0.6], [1.5, 0.5, 0.7], [2.5, 0.5, 0.66], [3, 0.5, 0.76], [3.5, 0.5, 0.6]].filter(([a]) => a < perBar).map(([a, l, v]) => E(a, l * 0.95, C, v)),
  arp: ({ perBar }) => Array.from({ length: perBar * 4 }, (_, i) => E(i / 4, 0.24, [1, 3, 5, 8, 10, 8, 5, 3][i % 8], i % 4 ? 0.62 : 0.8)),
  arp8: ({ perBar }) => Array.from({ length: perBar * 2 }, (_, i) => E(i / 2, 0.48, [1, 5, 8, 10, 12, 10, 8, 5][i % 8], i % 2 ? 0.64 : 0.78)),
  /** A phrase of four bars, A A' A B: the same rhythm comes back, which is what the ear keeps; the second half answers and comes to rest. */
  melody: ({ bar, perBar, rnd: _, phrase, key, chordAt, centre }) => {
    const part = bar % 4, rhythm = part === 3 ? phrase.b : phrase.a;
    let p = near(mod(chordAt(0).root + chordAt(0).pitches[phrase.start % chordAt(0).pitches.length]), centre);
    return rhythm.filter(([at]) => at < perBar).map(([at, length], i, all) => {
      const chord = chordAt(at), strong = at % 1 === 0;
      if (i) p = step(key, p, phrase.moves[(i + (part === 1 ? 1 : 0)) % phrase.moves.length]);
      if (strong || i === all.length - 1) { const tones = chord.pitches.map((x) => near(mod(chord.root + x), p)); p = tones.sort((a, b) => Math.abs(a - p) - Math.abs(b - p))[0]; }
      if (part === 3 && i === all.length - 1) p = near(chord.root, p);
      if (p > centre + 9) p -= 12;
      if (p < centre - 9) p += 12;
      return E(at, length * 0.94, { pitch: p }, strong ? 0.8 : 0.68);
    });
  },
};
const RHYTHMS = [[[0, 0.75], [0.75, 0.25], [1, 1], [2.5, 0.5], [3, 1]], [[0, 0.5], [0.5, 0.5], [1, 0.75], [1.75, 0.25], [2, 1.5]], [[0, 1.5], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]], [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 1]]];
const AUTO_NAME = /^auto\b[\s:]*([\w-]*)/i;
const autoFor = (sound, said) => {
  const s = String(said || '').toLowerCase();
  if (AUTO[s]) return s;
  const like = [[/walk/, 'walking'], [/off/, 'offbeat'], [/oct/, 'octaves'], [/stab|comp/, 'stabs'], [/hold|pad|sustain|long/, sound.group === 'bass' ? 'root' : 'hold'], [/16|sixteen/, 'sixteenths'], [/8th|eight/, 'eighths'], [/arp/, 'arp'], [/strum/, 'strum'], [/mel|lead|hook/, 'melody'], [/808|kick/, '808'], [/root/, 'root']].find(([re]) => re.test(s));
  return like ? like[1] : sound.group === 'bass' ? 'root' : sound.group === 'lead' ? 'melody' : 'hold';
};

const FILLS = { trap: { hat: 'x.x.x.x.x3x4x6x8' }, any: { snare: '........o.x.x.XX', kick: 'x.......x.......', tomhigh: '........x.......', tommid: '..........xx....', tomlow: '............x.x.' }, 909: { clap: '....x.......x.xx', hat: 'o.oxo.oxo.oxoooo' }, soft: { snare: '....x.......x.oo' }, big: { tomlow: 'x...x...x.x.xxxx' } };
const fillOf = (kit) => FILLS[{ trap: 'trap', 909: '909', dusty: 'soft', jazz: 'soft', latin: 'soft', cinematic: 'big' }[kit] || 'any'];

const num = (x, or, a, b) => { const n = typeof x === 'string' ? parseFloat(x) : x; return Number.isFinite(n) ? clamp(n, a, b) : or; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'track';
const isMap = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** The bars of a progression: "Am7 | F G | C" as [[chord], [chord, chord], [chord]]. */
function progression(text, key, where) {
  const bars = [];
  for (const raw of (Array.isArray(text) ? text.join(' | ') : String(text)).split('|')) {
    const words = raw.trim().replace(/([A-G][#b]?m?7?)\s+(?=(?:sus|add|maj|dim|aug)\d*)/g, '$1').split(/[\s,]+/).filter(Boolean);
    if (!words.length) continue;
    if (words[0] === '%' && bars.length) { bars.push(bars[bars.length - 1]); continue; }
    try { bars.push(words.filter((w) => w !== '-').map((w) => chordOf(w, key))); } catch (e) { throw no(`${where}, bar ${bars.length + 1}: ${e.message}`); }
  }
  if (!bars.length) throw no(`${where} has no chords`);
  return bars;
}

/** @returns { piece, wrong: ['what is not right'] }: all that is wrong at once, as each round costs something */
function compile(source, { title = 'Song' } = {}) {
  let arranged = null;
  const wrong = [], tell = (f, or) => { try { return f(); } catch (e) { if (!e.mend) throw e; const bare = (t) => t.replace(/pattern “[^”]*”/, ''); if (!arranged || !wrong.some((w) => bare(w) === bare(e.message))) wrong.push(e.message); return or; } };
  let score;
  try { score = typeof source === 'string' ? parse(source) : source; } catch (e) { return { piece: null, wrong: [e.message] }; }
  if (!isMap(score)) return { piece: null, wrong: ['The score has to be one JSON object.'] };
  // Parts with what plays in them are sections, whatever they are called.
  if (!score.sections && Array.isArray(score.form) && score.form.some((f) => isMap(f?.play))) score = { ...score, sections: score.form, form: undefined };
  if (isSketch(score)) { const full = tell(() => arrange(score, { line, progression, title }), null); if (!full) return { piece: null, wrong }; score = full; arranged = full; }
  const genre = genreOf(score.genre), tempo = num(score.tempo, genre.usual, 30, 240), [n, d] = String(score.meter || '4/4').split('/').map(Number), perBar = (n * 4) / d || 4;
  if (![2, 2.5, 3, 3.5, 4, 5, 6].includes(perBar)) wrong.push(`The meter “${score.meter}” is not possible; use 4/4, 3/4 or 6/8.`);
  let key = keyOf(score.key || genre.keys.split(',')[0]);
  if (!key) { wrong.push(`“${score.key}” is no key; write it as "F minor", "C major" or "D dorian".`); key = keyOf('C minor'); }
  const swing = num(score.swing, genre.swing, 0, 1), looser = num(score.loose, 1, 0, 4), shift = Math.round(num(score.transpose, 0, -24, 24));

  // Chords
  const chordSets = {};
  const given = isMap(score.chords) ? score.chords : { main: score.chords || genre.chords[0] };
  for (const [name, text] of Object.entries(given)) chordSets[name] = tell(() => progression(text, key, `chords “${name}”`), null);
  const firstChords = Object.values(chordSets).find(Boolean) || progression(genre.chords[0], key, 'chords');

  // Tracks with their patterns
  const defs = {}, list = Array.isArray(score.tracks) ? Object.fromEntries(score.tracks.map((t, i) => [t?.name || `track ${i + 1}`, t])) : score.tracks;
  if (!isMap(list) || !Object.keys(list).length) return { piece: null, wrong: [...wrong, 'There are no “tracks”.'] };
  for (const [name, t] of Object.entries(list)) {
    if (!isMap(t)) { wrong.push(`track “${name}” has to be an object with “sound” (or “kit”) and “patterns”`); continue; }
    const patterns = isMap(t.patterns) ? t.patterns : t.patterns || t.pattern ? { a: t.patterns || t.pattern } : t.kit ? { a: 'auto' } : {}, kit = t.kit || (/^(?:drums?|beat|percussion)$/i.test(name) && !t.sound) || Object.values(patterns).some(isMap);
    if (kit) {
      const def = (defs[name] = { name, kit: typeof t.kit === 'string' ? t.kit.toLowerCase() : genre.kit, t, patterns: {}, voices: new Set() });
      def.kit = { '808': 'trap', trap: 'trap', drill: 'trap', '909': '909', house: '909', techno: '909', acoustic: 'pop', pop: 'pop', rock: 'rock', dusty: 'dusty', lofi: 'dusty', boombap: 'dusty', vinyl: 'dusty', break: 'break', dnb: 'break', '80s': '80s', synthwave: '80s', latin: 'latin', afro: 'latin', cinematic: 'cinematic', orchestral: 'cinematic', jazz: 'jazz', brushes: 'jazz' }[def.kit] || (GENRES[def.kit] || genre).kit;
      for (const [p, body] of Object.entries(Object.keys(patterns).length ? patterns : { a: 'auto' })) {
        const voices = {};
        for (const [v, text] of Object.entries(isMap(body) ? body : genre.grid)) {
          const d2 = drumOf(v);
          if (!d2) { wrong.push(`track “${name}”: there is no drum “${v}”; there are ${Object.keys(DRUMS).join(', ')}`); continue; }
          const s = tell(() => steps(text, perBar, `track “${name}”, pattern “${p}”, ${v}`), null);
          if (s) { voices[d2] = voices[d2] ? { bars: Math.max(s.bars, voices[d2].bars), hits: [...voices[d2].hits, ...s.hits] } : s; if (s.hits.length) def.voices.add(d2); }
        }
        def.patterns[p] = { voices, bars: Math.max(1, ...Object.values(voices).map((v) => v.bars)) };
      }
    } else {
      const sound = soundOf(t.sound || name);
      if (!sound) { wrong.push(`track “${name}”: there is no sound “${t.sound || name}”; there are ${Object.keys(SOUNDS).join(', ')}`); continue; }
      const def = (defs[name] = { name, sound, t, patterns: {} });
      for (const [p, body] of Object.entries(Object.keys(patterns).length ? patterns : { a: 'auto' })) {
        const auto = AUTO_NAME.exec(String(body).trim());
        def.patterns[p] = auto ? { auto: autoFor(sound, auto[1]), bars: 1 } : tell(() => line(Array.isArray(body) ? body.join(' | ') : body, perBar, `track “${name}”, pattern “${p}”`), { bars: 1, hits: [] });
      }
    }
  }
  if (Object.keys(defs).length > MOST.tracks) wrong.push(`That are more than ${MOST.tracks} tracks.`);

  // Sections
  const sections = [], chords = [], raw = Array.isArray(score.sections) && score.sections.length ? score.sections : [{ name: 'Loop', bars: 8, play: 'all' }];
  let bar = 0;
  raw.forEach((s0, i) => {
    let s = isMap(s0) ? s0 : { again: String(s0) };
    if (s.again) {
      const model = raw.slice(0, i).find((x) => isMap(x) && x.name === s.again) || raw.find((x) => isMap(x) && x.name === s.again);
      if (!model) { wrong.push(`section ${i + 1}: there is no section “${s.again}” to play again`); return; }
      s = { ...model, ...s, play: isMap(s.play) && isMap(model.play) ? { ...model.play, ...s.play } : s.play || model.play };
    }
    const bars = Math.round(num(s.bars, 8, 1, 64)), name = String(s.name || `Part ${i + 1}`).slice(0, 40);
    let prog = firstChords;
    if (s.chords) prog = chordSets[s.chords] || (isMap(score.chords) && Object.hasOwn(score.chords, s.chords) ? firstChords : tell(() => progression(s.chords, key, `section “${name}”, chords`), firstChords));
    const from = chords.length;
    for (let b = 0; b < bars; b++) { const set = prog[b % prog.length]; set.forEach((c, k) => chords.push({ beat: (bar + b) * perBar + (k * perBar) / set.length, length: perBar / set.length, ...c, move: Math.round(num(s.transpose, 0, -12, 12)) })); }
    let play = s.play === 'all' || s.play === undefined || s.play === true ? Object.fromEntries(Object.keys(defs).map((k) => [k, true])) : Array.isArray(s.play) ? Object.fromEntries(s.play.map((k) => [k, true])) : isMap(s.play) ? s.play : Object.fromEntries(String(s.play).split(/\s*,\s*/).map((k) => [k, true]));
    for (const k of Object.keys(play)) if (!defs[k]) { if (!Object.hasOwn(list, k)) wrong.push(`section “${name}” plays “${k}”, but there is no such track; there are ${Object.keys(defs).join(', ')}`); delete play[k]; } else if (!play[k]) delete play[k];
    sections.push({ s, name, bar, bars, beat: bar * perBar, beats: bars * perBar, play, chords: [from, chords.length] });
    bar += bars;
  });
  if (!sections.length) return { piece: null, wrong: wrong.length ? wrong : ['There are no sections.'] };
  if (bar > MOST.bars || (bar * perBar * 60) / tempo > MOST.seconds) wrong.push(`It is ${Math.round((bar * perBar) / tempo)} minutes long; at most ${MOST.seconds / 60}.`);
  if (wrong.length) return { piece: null, wrong: [...new Set(wrong)] };

  // Notes. `at` is where the grid has them; swing and hands come after.
  const beats = bar * perBar, chordAt = (beat) => { let lo = 0, hi = chords.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (chords[m].beat <= beat + 1e-6) lo = m; else hi = m - 1; } return chords[lo]; };
  const tracks = [], byId = new Map(), moves = [], kicks = [];
  const track = (id, make) => { if (!byId.has(id)) { const t = { id, notes: [], ...make() }; byId.set(id, t); tracks.push(t); } return byId.get(id); };
  const unique = (name) => { let id = slug(name), k = 2; const base = id; while (byId.has(id)) id = `${base}-${k++}`; return id; };
  const mixOf = (t, or) => ({ vol: num(t.vol, 0, -30, 12), pan: num(t.pan, or.pan ?? 0, -1, 1), reverb: num(t.reverb, or.reverb, 0, 1), delay: num(t.delay, or.delay || 0, 0, 1), duck: num(t.duck, or.duck ?? 0, 0, 1), cutoff: num(t.cutoff, 0, 0, 20000), lowcut: num(t.lowcut, 0, 0, 2000), drive: num(t.drive, 0, 0, 1), width: num(t.width, 1, 0, 2), tune: num(t.tune, 0, -24, 24), decay: num(t.decay, 1, 0.1, 4), muted: !!t.mute });
  const several = Object.values(defs).filter((x) => x.kit).length > 1;

  for (const def of Object.values(defs).sort((a, b) => !!b.kit - !!a.kit)) {
    if (def.kit) {
      const ids = {};
      for (const v of Object.keys(DRUMS)) if (def.voices.has(v) || sections.some((s) => s.play[def.name] && s.s.fill && fillOf(def.kit)[v])) {
        const own = isMap(def.t.mix) ? Object.entries(def.t.mix).find(([k]) => drumOf(k) === v)?.[1] : null, D = DRUMS[v];
        ids[v] = () => track(`${several ? `${slug(def.name)}-` : ''}${v}`, () => ({ name: several ? `${def.name} ${D.name}` : D.name, group: 'drums', sound: `${def.kit} ${v}`, voice: v, kit: def.kit, drum: true, channel: 9, program: 0, pitch: D.note,
          ...mixOf({ ...(isMap(own) ? own : { vol: own ?? undefined }), ...(def.t.reverb !== undefined && v !== 'kick' && !own?.reverb ? { reverb: def.t.reverb } : {}) }, { ...D, duck: 0 }), vol: num(isMap(own) ? own.vol : own, 0, -30, 12) + num(def.t.vol, 0, -30, 12), drive: num(own?.drive ?? def.t.drive, 0, 0, 1) }));
      }
      for (const s of sections) {
        const said = s.play[def.name];
        if (!said) continue;
        const words = said === true ? [] : String(said).split(/[\s,]+/).filter(Boolean), without = new Set(words.filter((w) => w.startsWith('-')).map((w) => drumOf(w.slice(1)))), only = words.filter((w) => w.startsWith('+')).map((w) => drumOf(w.slice(1)));
        let names = words.filter((w) => !/^[-+]/.test(w));
        for (const w of names) if (!def.patterns[w] && Object.keys(def.patterns).length > 1) wrong.push(`section “${s.name}”: track “${def.name}” has no pattern “${w}”; it has ${Object.keys(def.patterns).join(', ')}`);
        names = names.filter((w) => def.patterns[w]);
        if (!names.length) names = [Object.keys(def.patterns)[0]];
        const fill = s.s.fill && (def.patterns[s.s.fill] || { bars: 1, voices: Object.fromEntries(Object.entries(fillOf(def.kit)).filter(([v]) => /tom|hat/.test(v) ? true : def.voices.has(v)).map(([v, x]) => [v, steps(perBar === 4 ? x : x.slice(-perBar * 4), perBar, 'fill')])) });
        for (let b = 0, k = 0; b < s.bars; k++) {
          const last = fill && b === s.bars - 1, p = last ? fill : def.patterns[names[k % names.length]], left = s.bars - b - (fill && !last ? 1 : 0);
          // What a fill says nothing of goes on as before, or the beat would fall apart.
          const voices = last ? { ...Object.fromEntries(Object.entries(def.patterns[names[0]].voices).map(([v, x]) => [v, { bars: 1, hits: x.hits.filter((h) => h.at < perBar && (v !== 'openhat')) }])), ...p.voices } : p.voices;
          for (const [v, x] of Object.entries(voices)) {
            if (without.has(v) || (only.length && !only.includes(v)) || !ids[v]) continue;
            for (let r = 0; r < p.bars; r += x.bars) for (const h of x.hits) {
              const at = r * perBar + h.at;
              if (at >= Math.min(left, p.bars) * perBar - 1e-6) continue;
              const t = ids[v](), pulse = /hat|shaker|tamb|ride/.test(v) && !h.roll ? [1, 0.74, 0.88, 0.72][Math.round((at % 1) * 4) % 4] : 1;
              t.notes.push({ at: s.beat + b * perBar + at, length: h.length, pitch: t.pitch, vel: h.vel * pulse, roll: h.roll });
              if (v === 'kick') kicks.push(s.beat + b * perBar + at);
            }
          }
          b += Math.max(1, Math.min(p.bars, left));
        }
      }
      continue;
    }
    const { sound, t: T } = def, rnd = random(`${def.name}${sound.name}`), oct = Math.round(num(T.octave, 0, -3, 3)) * 12, centre = num(T.centre, sound.centre, 24, 96) + oct, bassy = sound.group === 'bass';
    const own = track(unique(def.name), () => ({ name: def.name.replace(/(^|\s)\w/g, (c) => c.toUpperCase()).slice(0, 40), group: ['drums', 'bass', 'chords', 'lead', 'fx'].includes(T.group) ? T.group : sound.group, sound: sound.name, drum: false, channel: 0, program: sound.program, mono: !!sound.mono || !!T.mono, ...mixOf(T, sound), chorus: num(T.chorus, 0, 0, 1), attack: num(T.attack, 0, 0, 10), release: num(T.release, 0, 0, 10) }));
    def.id = own.id;
    let before = null, held = null;
    const phrase = { a: RHYTHMS[Math.floor(rnd() * RHYTHMS.length)], b: [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]], start: Math.floor(rnd() * 3), moves: Array.from({ length: 5 }, () => [-2, -1, -1, 1, 1, 2, 3][Math.floor(rnd() * 7)]) };
    /** The pitches of what is written, at the chord that sounds then. */
    const pitches = (what, beat) => {
      const c = chordAt(beat);
      return what.flatMap((w) => {
        if (w.pitch !== undefined) return [w.pitch + oct + c.move];
        if (w.chord) {
          if (bassy) return [near(c.bass, centre) + c.move];
          if (sound.power) return [0, 7, 12].map((x) => near(c.root, 40 + oct) + x + c.move);
          if (held !== c) { before = voice(c, before, { centre, size: Math.round(num(T.voices, 4, 2, 6)), low: centre - 14, high: centre + 21, open: !!T.open }); held = c; }
          return before.map((p) => p + c.move);
        }
        const base = bassy && w.degree % 7 === 1 && w.degree === 1 ? near(c.bass, centre) : T.pedal && T.centre ? (w.degree === 1 ? near(c.bass, centre - 3) : near(c.root, centre - 3)) : near(c.root, bassy ? centre : centre - 3);
        return [base + degreeOf(c, w.degree) + 12 * w.oct + (w.bend || 0) + c.move].map((p) => (Number.isFinite(p) ? p : base + degreeOf(c, w.degree)));
      });
    };
    for (const s of sections) {
      const said = s.play[def.name];
      if (!said) continue;
      let names = said === true ? [] : String(said).split(/[\s,]+/).filter((w) => w && !/^[-+]/.test(w));
      if (/^auto$/i.test(names[0] || '')) { def.patterns[names.join(' ')] = { auto: autoFor(sound, names[1]), bars: 1 }; names = [names.join(' ')]; }
      for (const w of names) if (!def.patterns[w] && Object.keys(def.patterns).length > 1) wrong.push(`section “${s.name}”: track “${def.name}” has no pattern “${w}”; it has ${Object.keys(def.patterns).join(', ')}`);
      names = names.filter((w) => def.patterns[w]);
      if (!names.length) names = [Object.keys(def.patterns)[0]];
      for (let b = 0, k = 0; b < s.bars; k++) {
        const p = def.patterns[names[k % names.length]], at0 = s.beat + b * perBar, span = Math.min(p.bars, s.bars - b) * perBar;
        const hits = p.auto ? AUTO[p.auto]({ bar: b, perBar, rnd, phrase, key, centre, bass: bassy, chordAt: (x) => chordAt(at0 + x), nextRoot: at0 + perBar < beats ? chordAt(at0 + perBar).bass : null, kicks: kicks.filter((x) => x >= at0 && x < at0 + perBar).map((x) => x - at0), changes: chords.filter((c) => c.beat >= at0 - 1e-6 && c.beat < at0 + perBar - 1e-6).map((c) => [c.beat - at0, c.length]) }) : p.hits;
        for (const h of hits) {
          if (h.at >= span - 1e-6) continue;
          const all = pitches(h.what, at0 + h.at).filter((x) => Number.isFinite(x)), length = Math.min(h.length, s.beat + s.beats - at0 - h.at) * (h.short ? 0.45 : 1);
          all.forEach((pitch, i) => own.notes.push({ at: at0 + h.at, length, pitch: clamp(pitch + shift, 12, 115), vel: h.vel * (all.length > 2 && i && i < all.length - 1 ? 0.88 : 1), slide: h.slide || undefined, short: h.short || undefined, order: all.length > 2 ? i : 0 }));
        }
        b += p.bars;
      }
    }
    // With the pedal down everything rings on until the chord changes, or the bar ends.
    if (T.pedal) for (const x of own.notes) if (!x.short) { const to = Math.min((Math.floor(x.at / perBar + 1e-6) + 1) * perBar, ...chords.filter((c) => c.beat > x.at + 1e-6).slice(0, 1).map((c) => c.beat)); x.length = Math.max(x.length, to - x.at); }
    for (const x of own.notes) delete x.short;
  }

  // What leads from one section to the next
  const effect = (name, vol = 0) => track(name, () => ({ name: name[0].toUpperCase() + name.slice(1), group: 'fx', sound: name, drum: false, channel: 0, program: SOUNDS[name].program, ...mixOf({ vol }, SOUNDS[name]) }));
  const crash = () => track('crash', () => ({ name: 'Crash', group: 'drums', sound: `${genre.kit} crash`, voice: 'crash', kit: genre.kit, drum: true, channel: 9, program: 0, pitch: 49, ...mixOf({}, DRUMS.crash) }));
  const stops = [];
  for (const s of sections) {
    for (const w of String(s.s.fx || '').toLowerCase().split(/[\s,+]+/).filter(Boolean)) {
      const m = /^([a-z]+)(\d*)$/.exec(w), many = m?.[2] ? Number(m[2]) : 0;
      if (/^(?:riser|build|uplifter)$/.test(m?.[1])) { const l = Math.min(s.bars, many || 2) * perBar; effect('riser').notes.push({ at: s.beat + s.beats - l, length: l, pitch: near(key.root, 60), vel: 0.8 }); }
      else if (/^(?:impact|boom|drop)$/.test(m?.[1])) effect('impact').notes.push({ at: s.beat, length: 4, pitch: near(key.root + shift, 36), vel: 0.9 });
      else if (/^(?:downlifter|down)$/.test(m?.[1])) effect('downlifter').notes.push({ at: s.beat, length: Math.min(s.beats, (many || 2) * perBar), pitch: 60, vel: 0.8 });
      else if (m?.[1] === 'crash') { if (!crash().notes.some((x) => Math.abs(x.at - s.beat) < 0.1)) crash().notes.push({ at: s.beat, length: 2, pitch: 49, vel: 0.85 }); }
      else if (m?.[1] === 'stop') stops.push([s.beat + s.beats - (many || 1), s.beat + s.beats]);
      else wrong.push(`section “${s.name}”: there is no fx “${w}”; there are riser, riser4, impact, crash, downlifter, stop`);
    }
    const auto = { ...(isMap(s.s.auto) ? s.s.auto : {}) };
    if (/in/.test(s.s.fade || '')) moves.push({ track: 'all', what: 'vol', beat: s.beat, beats: s.beats, from: -18, to: 0 });
    if (/out|true/.test(String(s.s.fade || ''))) moves.push({ track: 'all', what: 'vol', beat: s.beat, beats: s.beats, from: 0, to: -40 });
    for (const [who, what] of Object.entries(auto)) for (const [k, v] of Object.entries(isMap(what) ? what : {})) {
      const id = who === 'all' || ['drums', 'bass', 'chords', 'lead'].includes(who) && !defs[who] ? who : defs[who]?.kit ? 'drums' : defs[who]?.id, ends = Array.isArray(v) ? v.map(Number) : typeof v === 'number' ? [v, v] : String(v).split(/\s*(?:>|to|-+>|,)\s*/).map(Number);
      if (!id || !/^(?:cutoff|vol)$/.test(k) || ends.length < 2 || ends.some((x) => !Number.isFinite(x))) { wrong.push(`section “${s.name}”: auto is written as {"track name": {"cutoff": [300, 8000]}} or {"vol": [-12, 0]}`); continue; }
      moves.push({ track: id, what: k, beat: s.beat, beats: s.beats, from: ends[0], to: ends[ends.length - 1] });
    }
  }
  if (wrong.length) return { piece: null, wrong: [...new Set(wrong)] };

  // Hands: swing, a little early or late, a little louder or softer
  const unit = genre.swingOn === 8 ? 1 : 0.5, half = 0.5 + swing / 6;
  const swung = (b) => { const u = Math.floor(b / unit + 1e-6), f = b / unit - u; return (u + (f < 0.5 ? f * 2 * half : half + (f - 0.5) * 2 * (1 - half))) * unit; };
  const perSecond = tempo / 60;
  for (const t of tracks) {
    const rnd = random(`${t.id}·`), feel = genre.feel, late = (feel[t.voice] ?? feel[t.group] ?? 0) * looser, loose = (t.voice === 'kick' || t.sound.includes('808') ? 0.4 : 1) * feel.loose * looser * (t.group === 'fx' ? 0 : 1);
    t.notes = t.notes.filter((x) => !stops.some(([a, b]) => x.at >= a - 1e-6 && x.at < b - 1e-6)).sort((a, b) => a.at - b.at || a.pitch - b.pitch);
    for (const [a, b] of stops) for (const x of t.notes) if (x.at < a && x.at + x.length > a && t.group !== 'fx') x.length = a - x.at;
    let was = -1, nudge = 0, soft = 1;
    for (const x of t.notes) {
      if (Math.abs(x.at - was) > 1e-6) { nudge = (rnd() + rnd() + rnd() - 1.5) * 1.1 * loose; soft = 1 + (rnd() - 0.5) * (t.drum ? 0.13 : 0.16) * Math.min(1.5, looser); was = x.at; }
      const on = swung(x.at), strum = x.order ? x.order * (SOUNDS[t.sound]?.strum || (/piano|harp/.test(t.sound) ? 0.004 : 0)) : 0;
      x.beat = Math.max(0, on + (late + nudge + strum) * perSecond);
      x.length = Math.max(0.03, (swung(x.at + x.length) - on));
      x.vel = +clamp(x.vel * soft, 0.05, 1).toFixed(3);
      delete x.order;
    }
    // One voice at a time, unless it slides: then the one before goes on into it.
    if (t.mono) for (let i = 0; i + 1 < t.notes.length; i++) { const a = t.notes[i], b = t.notes[i + 1]; if (b.slide && b.beat - a.beat - a.length < 0.3) a.length = b.beat - a.beat; else if (a.beat + a.length > b.beat) a.length = Math.max(0.03, b.beat - a.beat); }
    const open = new Map();
    for (const x of t.notes) { const o = open.get(x.pitch); if (o && o.beat + o.length > x.beat) o.length = Math.max(0.02, x.beat - o.beat); open.set(x.pitch, x); }
    // One late hit must not hang over the end.
    for (const x of t.notes) if (x.beat > beats) x.beat = beats - 0.01;
  }
  const all = tracks.filter((t) => t.notes.length && !t.muted);
  if (!all.length) return { piece: null, wrong: ['Nothing is played: no section plays a pattern with notes.'] };
  if (all.reduce((a, t) => a + t.notes.length, 0) > MOST.notes) return { piece: null, wrong: [`That are more than ${MOST.notes} notes.`] };
  let ch = 0;
  for (const t of all) if (!t.drum) { t.channel = ch; ch = (ch + 1) % 16; if (ch === 9) ch = 10; }

  // A recording of theirs that plays along: `from` in seconds is the place in it that falls on the first beat of `bar`.
  let own = null;
  if (score.own) {
    const o = isMap(score.own) ? score.own : { file: String(score.own) }, at = Math.round(num(o.bar, 1, 1, 400));
    if (!o.file || !/\.(?:wave?|mp3|m4a|aac|ogg|flac|opus)$/i.test(String(o.file))) return { piece: null, wrong: ['“own” is written as {"file": "their recording.wav", "bar": 5, "from": 0.42}; only a recording can play along.'] };
    if (at > bar) return { piece: null, wrong: [`“own” begins in bar ${at}, but there are only ${bar} bars.`] };
    own = { file: String(o.file), beat: (at - 1) * perBar, from: num(o.from, 0, 0, 3600), vol: num(o.vol, 0, -20, 12), reverb: num(o.reverb, 0.14, 0, 1), lowcut: num(o.lowcut, 90, 20, 2000) };
  }
  const moved = shift ? keyOf(`${nameOf(60 + mod(key.root + shift), key.flats).replace(/-?\d+$/, '')} ${key.mode}`) : key;
  const tail = genre.space === 'hall' ? 4 : 2.6;
  const piece = {
    title, genre: genre.key, tempo, meter: [n, d], perBar, bars: bar, beats, seconds: (beats * 60) / tempo + tail, tail, swing, key: moved, target: num(score.loudness, genre.target, -24, -6),
    sections: sections.map((s) => ({ name: s.name, bar: s.bar, bars: s.bars, beat: s.beat, beats: s.beats, playing: all.filter((t) => t.notes.some((x) => x.at >= s.beat - 1e-6 && x.at < s.beat + s.beats - 1e-6)).map((t) => t.id) })),
    chords: chords.map((c) => { const by = mod(shift + c.move); return { beat: c.beat, length: c.length, symbol: by ? c.symbol.replace(/[A-G][#b]?/g, (r) => nameOf(60 + mod(require('./theory').pitchClass(r) + by), moved.flats).replace(/-?\d+$/, '')) : c.symbol, root: mod(c.root + by), bass: mod(c.bass + by), pitches: c.pitches }; }),
    tracks: all, own, moves, arranged, kicks: [...new Set(all.filter((t) => t.voice === 'kick').flatMap((t) => t.notes.map((x) => x.beat)))].sort((a, b) => a - b),
  };
  return { piece, wrong: [] };
}

module.exports = { compile, parse, steps, line, AUTO, MOST };
