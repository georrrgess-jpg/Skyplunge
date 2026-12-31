'use strict';
// A REAPER project (.rpp): the sections as regions, each stem on a track of its own, and below them a folder with the notes as MIDI,
// muted, for going on with other sounds. The format is text; it is written as REAPER 6 and 7 save it, without what they add by themselves.
const path = require('path');
const { ticks, PPQ } = require('../midi');
const { plain, num, gain, colour, guid } = require('./words');

/** A word in the file. There is no way to escape a quote in it: another kind of quote is put around instead. */
const quoted = (s) => {
  const t = plain(s, 400);
  const mark = ['"', "'", '`'].find((q) => !t.includes(q));
  return mark ? mark + t + mark : `\`${t.replaceAll('`', "'")}\``;
};
// red, green, blue as Windows keeps them, and a bit that says "this one is chosen"
const native = (hex) => 0x1000000 | parseInt(hex.slice(4, 6) + hex.slice(2, 4) + hex.slice(0, 2), 16);
const hex = (n) => n.toString(16).padStart(2, '0');

/** A track; `folder` as REAPER counts: 1 opens a folder, -1 is the last one in it. */
function track({ id, name, tint, folder = 0, muted = false, vol = 1, pan = 0 }, item = []) {
  return [
    `<TRACK ${id}`, `  NAME ${quoted(name)}`, `  PEAKCOL ${native(tint)}`, '  BEAT -1', '  AUTOMODE 0', `  VOLPAN ${num(vol)} ${num(pan)} -1 -1 1`,
    `  MUTESOLO ${muted ? 1 : 0} 0 0`, '  IPHASE 0', `  ISBUS ${folder > 0 ? '1 1' : folder < 0 ? '2 -1' : '0 0'}`, '  BUSCOMP 0 0 0 0 0', '  FREEMODE 0', '  SEL 0',
    '  REC 0 0 0 0 0 0 0 0', '  TRACKHEIGHT 0 0 0 0 0 0', '  NCHAN 2', '  FX 1', `  TRACKID ${id}`, '  PERF 0', '  MIDIOUT -1', '  MAINSEND 1 0',
    ...item.map((l) => `  ${l}`), '>',
  ];
}
const item = ({ id, name, seconds, source }) => [
  '<ITEM', '  POSITION 0', '  SNAPOFFS 0', `  LENGTH ${num(seconds, 9)}`, '  LOOP 0', '  ALLTAKES 0', '  FADEIN 1 0 0 1 0 0 0', '  FADEOUT 1 0 0 1 0 0 0', '  MUTE 0 0', '  SEL 0',
  `  IGUID ${id('item')}`, `  NAME ${quoted(name)}`, '  VOLPAN 1 0 1 -1', '  SOFFS 0', '  PLAYRATE 1 1 0 -1 0 0.0025', '  CHANMODE 0', `  GUID ${id('take')}`,
  ...source.map((l) => `  ${l}`), '>',
];

/** The whole project as text. `dir` is the folder it will be in: files are named from there, so that the folder can be moved. */
function rpp({ piece, stems = [], dir }) {
  const at = (beat) => num(beat * 60 / piece.tempo, 9), id = (...what) => guid('rpp', piece.title, ...what), [top, below] = piece.meter;
  const lines = [
    '<REAPER_PROJECT 0.1 "6.80/win64" 0', '  RIPPLE 0', '  AUTOXFADE 1', '  PANLAW 1', '  PROJOFFS 0 0 0', '  GRID 3199 8 1 8 1 0 0 0', '  TIMEMODE 1 5 -1 30 0 0 -1',
    '  PANMODE 3', '  CURSOR 0', '  LOOP 0', `  SAMPLERATE ${stems[0]?.rate || 44100} 0 0`, '  TIMELOCKMODE 1', '  TEMPOENVLOCKMODE 1',
    `  TEMPO ${num(piece.tempo)} ${top} ${below}`, '  PLAYRATE 1 0 0.25 4', '  SELECTION 0 0', '  MASTER_NCH 2 2', '  MASTER_VOLUME 1 0 -1 -1 1', '  MASTERMUTESOLO 0',
  ];
  piece.sections.forEach((s, i) => { // a region is two lines with one number: where it begins, with its name, and where it ends
    lines.push(`  MARKER ${i + 1} ${at(s.beat)} ${quoted(s.name)} 1 0 1 B ${id('region', String(i))} 0`, `  MARKER ${i + 1} ${at(s.beat + s.beats)} "" 1`);
  });
  const add = (...a) => lines.push(...track(...a).map((l) => `  ${l}`));
  for (const s of stems) {
    const of = piece.tracks.find((t) => t.id === s.id), own = (what) => id('stem', s.id, what), file = path.relative(dir, s.path).split(path.sep).join('\\');
    add({ id: own('track'), name: s.name, tint: colour(of) }, item({ id: own, name: s.name, seconds: s.seconds, source: [`<SOURCE ${/\.flac$/i.test(file) ? 'FLAC' : 'WAVE'}`, `  FILE ${quoted(file)}`, '>'] }));
  }
  const played = piece.tracks.filter((t) => t.notes.length);
  if (played.length) add({ id: id('folder'), name: 'MIDI for your own sounds', tint: '7d8794', folder: 1 });
  played.forEach((t, i) => {
    const own = (what) => id('midi', t.id, what), ch = hex(t.drum ? 9 : t.channel & 15).slice(1), list = [];
    const notes = ticks(t, PPQ, { legato: PPQ / 16 }), end = Math.max(Math.round(piece.beats * PPQ), ...notes.map((n) => n.end));
    for (const n of notes) list.push([n.at, 1, `9${ch}`, n.pitch, n.vel], [n.end, 0, `8${ch}`, n.pitch, 0]);
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let now = 0;
    const source = ['<SOURCE MIDI', `  HASDATA 1 ${PPQ} QN`];
    for (const [when, , status, a, b] of list) { source.push(`  E ${when - now} ${status} ${hex(a)} ${hex(b)}`); now = when; }
    source.push(`  E ${end - now} b${ch} 7b 00`, `  GUID ${own('source')}`, '  IGNTEMPO 0 120 4 4', '>'); // the last event says how long it is
    add({ id: own('track'), name: `${t.name} (MIDI)`, tint: colour(t), folder: i === played.length - 1 ? -1 : 0, muted: true, vol: gain(t.vol), pan: t.pan || 0 },
      item({ id: own, name: t.name, seconds: end / PPQ * 60 / piece.tempo, source }));
  });
  lines.push('>', '');
  return lines.join('\r\n');
}

module.exports = { rpp, quoted };
