'use strict';
// A project for LMMS (.mmp, XML): each track with a sound that LMMS has by itself, its notes in one pattern for each section. No
// stems: LMMS 1.2 finds a file only by its full path, and these move. The samples named here come with every LMMS.
const { ticks } = require('../midi');
const { esc, num, gain, clamp, parts } = require('./words');

const BEAT = 48; // ticks in a quarter note
const PLAIN = 57; // the key where a sample sounds as it is. It is called A4 and has 440 Hz, so LMMS counts 12 lower than MIDI (69)

const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${typeof v === 'number' ? num(v) : esc(v)}"`).join('');
const tag = (name, o, inside = '') => (inside ? `<${name}${attrs(o)}>${inside}</${name}>` : `<${name}${attrs(o)}/>`);

/** The envelope and the filter of an instrument; `level` is [attack, decay, sustain, release], `cut` a low-pass in hertz. */
function shape({ level = null, cut = 0 }) {
  const none = { pdel: 0, att: 0, hold: 0.5, dec: 0.5, sustain: 0.5, rel: 0.1, amt: 0, lpdel: 0, latt: 0, lspd: 0.1, lamt: 0, lshp: 0, x100: 0, ctlenvamt: 0, userwavefile: '', lspd_syncmode: 0, lspd_numerator: 4, lspd_denominator: 4 };
  const volume = level ? { ...none, att: level[0], hold: 0, dec: level[1], sustain: level[2], rel: level[3], amt: 1 } : none;
  return tag('eldata', { fwet: cut ? 1 : 0, ftype: 0, fcut: cut || 14000, fres: 0.6 }, tag('elvol', volume) + tag('elcut', none) + tag('elres', none));
}
const osc = (waves) => tag('instrument', { name: 'tripleoscillator' }, tag('tripleoscillator', Object.assign({ modalgo1: 2, modalgo2: 2, modalgo3: 2 }, ...waves.map(([wave, coarse, fine, vol, pan], i) => ({
  [`wavetype${i}`]: wave, [`coarse${i}`]: coarse, [`finel${i}`]: fine, [`finer${i}`]: -fine, [`vol${i}`]: vol, [`pan${i}`]: pan, [`phoffset${i}`]: 0, [`stphdetun${i}`]: 0, [`userwavefile${i}`]: '',
}))))); // waves: 0 sine, 1 triangle, 2 saw, 3 square
const sample = (src) => tag('instrument', { name: 'audiofileprocessor' }, tag('audiofileprocessor', { src: `drums/${src}.ogg`, amp: 100, sframe: 0, eframe: 1, lframe: 0, looped: 0, reversed: 0, stutter: 0, interp: 1 }));
const kicker = () => tag('instrument', { name: 'kicker' }, tag('kicker', { version: 1, startfreq: 170, endfreq: 45, startnote: 0, endnote: 0, decay: 420, decay_syncmode: 0, decay_numerator: 4, decay_denominator: 4, slope: 0.08, env: 0.2, dist: 0.8, distend: 0.8, click: 0.35, noise: 0, gain: 1 }));

const DRUMS = [ // by the General MIDI key
  [[35, 36], null], [[37], 'rim01'], [[39], 'clap02'], [[38, 40], 'snare_hiphop01'], [[42, 44], 'hihat_closed01'], [[46], 'hihat_opened01'], [[49, 52, 55, 57], 'crash01'], [[51, 53, 59], 'ride01'],
  [[41, 43, 45], 'tom_low01'], [[47, 48], 'tom_mid01'], [[50], 'tom_hi01'], [[54, 69, 70, 82], 'shaker01'], [[75, 76, 77], 'wood01'],
];
/** What plays a track: [instrument, its shape, how loud]. */
function sound(t) {
  if (t.drum) {
    const file = (DRUMS.find(([keys]) => keys.includes(t.pitch)) || [0, 'shaker02'])[1];
    return file ? [sample(file), {}, 1] : [kicker(), {}, 1];
  }
  if (t.group === 'bass') return [osc([[0, 0, 0, 70, 0], [1, 0, 0, 14, 0], [0, 12, 0, 8, 0]]), { level: [0, 0.6, 0.7, 0.12], cut: 900 }, 1];
  if (t.group === 'chords') return [osc([[2, 0, -7, 26, -30], [2, 0, 7, 26, 30], [1, -12, 0, 22, 0]]), { level: [0.05, 0.4, 0.75, 0.3], cut: 2400 }, 1.1];
  if (t.group === 'lead') return [osc([[3, 0, 0, 24, 0], [2, 0, 6, 24, 0], [0, 12, 0, 18, 0]]), { level: [0, 0.35, 0.5, 0.25], cut: 4200 }, 1.4];
  return [osc([[2, 0, -9, 25, -40], [2, 0, 9, 25, 40], [0, 0, 0, 20, 0]]), { level: [0.15, 0.5, 0.6, 0.4], cut: 3000 }, 1];
}

function mmp({ piece }) {
  const [top, below] = piece.meter, bar = Math.round(4 * BEAT * top / below);
  const sections = parts(piece).map((s) => ({ ...s, from: Math.round(s.beat * BEAT / bar) * bar, name: s.name })); // a pattern begins on a bar
  const tracks = piece.tracks.filter((t) => t.notes.length).map((t) => {
    const notes = ticks(t, BEAT), [instrument, form, loud] = sound(t);
    const patterns = sections.map((s, i) => {
      const to = Math.max(s.from + bar, sections[i + 1]?.from ?? Math.ceil(piece.beats * BEAT / bar - 1e-6) * bar);
      // a note played a little before the bar belongs to the bar
      const mine = notes.map((n, k) => ({ ...n, before: notes[k - 1] })).filter((n) => (i === 0 || n.at >= s.from - 5) && (i === sections.length - 1 || n.at < to - 5));
      if (!mine.length) return '';
      return tag('pattern', { type: 1, name: `${t.name}: ${s.name}`, pos: s.from, len: to - s.from, steps: 16, muted: 0 }, mine.map((n) => {
        const length = n.end - n.at, bend = n.slide && n.before && !t.drum ? n.before.pitch - n.pitch : 0, glide = Math.min(length, 10);
        return tag('note', { pos: Math.max(0, n.at - s.from), len: length, key: t.drum ? PLAIN : clamp(n.pitch - 12, 0, 127), vol: Math.round(n.vel / 1.27), pan: 0 },
          bend ? tag('automationpattern', {}, tag('detuning', { name: '', pos: 0, len: length, prog: 1, tens: 1, mute: 0 }, tag('time', { pos: 0, value: bend }) + tag('time', { pos: glide, value: 0 }))) : '');
      }).join(''));
    }).join('');
    const own = { vol: clamp(100 * gain(t.vol) * loud, 0, 200), pan: clamp((t.pan || 0) * 100, -100, 100), pitch: 0, pitchrange: 1, basenote: PLAIN, usemasterpitch: 1, fxch: 0 };
    return tag('track', { type: 0, name: t.name, muted: 0, solo: 0 }, tag('instrumenttrack', own, instrument + shape(form) + tag('fxchain', { enabled: 0, numofeffects: 0 })) + patterns);
  });
  // the names of the sections in the song editor: empty blocks of an automation track of their own
  const names = tag('track', { type: 5, name: 'Sections', muted: 0, solo: 0 }, `<automationtrack/>${sections.map((s, i) => tag('automationpattern', {
    name: s.name, pos: s.from, len: Math.max(bar, (sections[i + 1]?.from ?? Math.ceil(piece.beats * BEAT / bar - 1e-6) * bar) - s.from), prog: 0, tens: 1, mute: 0 })).join('')}`);
  return `<?xml version="1.0"?>\n<!DOCTYPE lmms-project>\n${tag('lmms-project', { version: '1.0', creator: 'LMMS', creatorversion: '1.2.2', type: 'song' },
    // LMMS takes whole beats a minute only
    tag('head', { bpm: clamp(Math.round(piece.tempo), 10, 999), timesig_numerator: top, timesig_denominator: below, mastervol: 60, masterpitch: 0 })
    + tag('song', {}, tag('trackcontainer', { type: 'song', width: 700, height: 420, x: 5, y: 5, visible: 1, maximized: 0, minimized: 0 }, tracks.join('\n') + names)
    + tag('fxmixer', { x: 5, y: 440, width: 530, height: 332, visible: 1, maximized: 0, minimized: 0 }, // without a mixer LMMS plays silence
      tag('fxchannel', { num: 0, name: 'Master', volume: 1, muted: 0, soloed: 0 }, tag('fxchain', { enabled: 0, numofeffects: 0 })))
    + `<projectnotes width="480" height="300" x="700" y="10" visible="0" maximized="0" minimized="0"><![CDATA[${esc(`${piece.title}, ${piece.key?.name || ''}`)}]]></projectnotes>`
    + tag('timeline', { lp0pos: 0, lp1pos: bar * 4, lpstate: 0 })))}\n`;
}

module.exports = { mmp, PLAIN };
