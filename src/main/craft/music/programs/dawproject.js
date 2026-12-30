'use strict';
// A DAWproject (.dawproject): the open format for handing a song from one studio program to another. Bitwig Studio 5, Studio One 6.5
// and Cubase 14 open it. It is a zip with the song as XML and the stems in it; the schema is at github.com/bitwig/dawproject.
const fs = require('fs');
const path = require('path');
const { zip } = require('../../../undo/zip');
const { ticks, PPQ } = require('../midi');
const { esc, num, gain, clamp, colour, once, fileName } = require('./words');

const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${typeof v === 'number' ? num(v) : esc(v)}"`).join('');
const tag = (name, o, inside = '') => (inside ? `<${name}${attrs(o)}>${inside}</${name}>` : `<${name}${attrs(o)}/>`);

/** @returns { project, metadata, audio: [{ file, name }] }: the two documents and what goes into the zip beside them */
function xml({ piece, stems = [] }) {
  const beats = (seconds) => seconds * piece.tempo / 60, name = once(), audio = stems.map((s) => ({ stem: s, file: s.path, name: `audio/${name(fileName(s.name, 'Stem'))}${path.extname(s.path).toLowerCase() || '.wav'}` }));
  let last = 0;
  const id = () => `id${last++}`, tracks = [], lanes = [], main = id();
  const channel = (o, muted, vol, pan) => tag('Channel', { audioChannels: 2, solo: 'false', id: id(), ...o }, tag('Mute', { value: String(muted), id: id(), name: 'Mute' })
    + tag('Pan', { max: 1, min: 0, unit: 'normalized', value: clamp((pan + 1) / 2, 0, 1), id: id(), name: 'Pan' }) + tag('Volume', { max: 2, min: 0, unit: 'linear', value: clamp(vol, 0, 2), id: id(), name: 'Volume' }));
  const add = (o, content, muted, vol, pan, clip) => {
    const own = id();
    tracks.push(tag('Track', { contentType: content, loaded: 'true', id: own, ...o }, channel({ destination: main, role: 'regular' }, muted, vol, pan)));
    lanes.push(tag('Lanes', { track: own, id: id() }, tag('Clips', { id: id() }, clip())));
  };
  for (const a of audio) {
    const s = a.stem, long = beats(s.seconds), of = piece.tracks.find((t) => t.id === s.id);
    add({ name: s.name, color: `#${colour(of)}` }, 'audio', false, 1, 0, () => tag('Clip', { time: 0, duration: long, playStart: 0, name: s.name }, tag('Clips', { id: id() },
      tag('Clip', { time: 0, duration: long, contentTimeUnit: 'beats', playStart: 0 }, tag('Warps', { contentTimeUnit: 'seconds', timeUnit: 'beats', id: id() },
        tag('Audio', { algorithm: 'raw', channels: s.channels, duration: s.seconds, sampleRate: s.rate, id: id() }, tag('File', { path: a.name }))
        + tag('Warp', { time: 0, contentTime: 0 }) + tag('Warp', { time: long, contentTime: s.seconds }))))));
  }
  for (const t of piece.tracks.filter((x) => x.notes.length)) { // muted, or without instruments they would only be in the way
    const notes = ticks(t, PPQ, { legato: PPQ / 16 }), end = Math.max(piece.beats, ...notes.map((n) => n.end / PPQ));
    add({ name: `${t.name} (MIDI)`, color: `#${colour(t)}` }, 'notes', true, gain(t.vol), t.pan || 0, () => tag('Clip', { time: 0, duration: end, playStart: 0, name: t.name }, tag('Notes', { id: id() },
      notes.map((n) => tag('Note', { time: n.at / PPQ, duration: (n.end - n.at) / PPQ, channel: t.drum ? 9 : t.channel & 15, key: n.pitch, vel: n.vel / 127, rel: 0.5 })).join(''))));
  }
  tracks.push(tag('Track', { contentType: 'audio notes', loaded: 'true', id: id(), name: 'Master' }, channel({ role: 'master', id: main }, false, 1, 0)));
  const project = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${tag('Project', { version: '1.0' }, tag('Application', { name: 'Bob', version: '9.0' })
    + tag('Transport', {}, tag('Tempo', { max: 666, min: 20, unit: 'bpm', value: piece.tempo, id: id(), name: 'Tempo' }) + tag('TimeSignature', { denominator: piece.meter[1], numerator: piece.meter[0], id: id() }))
    + tag('Structure', {}, tracks.join('\n'))
    + tag('Arrangement', { id: id() }, tag('Lanes', { timeUnit: 'beats', id: id() }, lanes.join('\n'))
      + (piece.sections.length ? tag('Markers', { timeUnit: 'beats', id: id() }, piece.sections.map((s) => tag('Marker', { time: s.beat, name: s.name })).join('')) : '')) + '<Scenes/>')}\n`;
  const metadata = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<MetaData><Title>${esc(piece.title)}</Title><Genre>${esc(piece.genre)}</Genre><Comment>${esc(piece.key?.name)}</Comment></MetaData>\n`;
  return { project, metadata, audio };
}

async function write({ piece, stems, target }) {
  const { project, metadata, audio } = xml({ piece, stems }), time = Date.now(), beside = [`${target}.project`, `${target}.metadata`]; // the zip writer takes files
  try {
    await fs.promises.writeFile(beside[0], project);
    await fs.promises.writeFile(beside[1], metadata);
    await fs.promises.rm(target, { force: true });
    await zip([{ file: beside[0], name: 'project.xml', time }, { file: beside[1], name: 'metadata.xml', time }, ...audio.map((a) => ({ file: a.file, name: a.name, time }))], target);
  } finally {
    await Promise.all(beside.map((f) => fs.promises.rm(f, { force: true })));
  }
}

module.exports = { xml, write };
