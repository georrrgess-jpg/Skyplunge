'use strict';
// What all the programs next to this need: titles and names as safe text for XML, HTML and file names, and the sections of a piece
// without gaps. Titles come from a model or from the user, so nothing of them may end up as anything but text.
const crypto = require('crypto');

/** One line of ordinary text: no control characters, no half characters, not endless. */
const plain = (s, most = 120) => [...String(s ?? '').toWellFormed().replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff]+/g, ' ')]
  .slice(0, most).join('').replace(/\s+/g, ' ').trim();
/** For XML and HTML, in text as in quotes. */
const esc = (s, most) => plain(s, most).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A name for a file on Windows. */
function fileName(s, or = 'Song') {
  const name = plain(s, 60).replace(/[<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
  if (!name) return or;
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? `${name.split('.')[0]}_` : name;
}
/** Gives each name once: the second "Kick" is "Kick 2". Upper and lower case are the same on Windows. */
function once() {
  const taken = new Set();
  return (name) => {
    let n = name;
    for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${name} ${i}`;
    taken.add(n.toLowerCase());
    return n;
  };
}

/** A number as every program reads it: a point, no exponent, no tail of nines. */
const num = (n, places = 6) => (Number.isFinite(+n) ? String(+(+n).toFixed(places) + 0) : '0');
const gain = (db) => 10 ** ((Number.isFinite(db) ? db : 0) / 20);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** The sections in order from 0 to the end; what lies between them gets a name of its own, so that no note falls out. */
function parts(piece) {
  const out = [];
  let at = 0;
  const end = Math.max(piece.beats || 0, 0);
  const gap = (to) => { if (to - at > 1e-6) out.push({ name: out.length ? 'Break' : 'Start', beat: at, beats: to - at }); };
  for (const s of [...(piece.sections || [])].sort((a, b) => a.beat - b.beat)) {
    const from = Math.max(at, s.beat), to = Math.min(end, s.beat + s.beats);
    if (to - from < 1e-6) continue;
    gap(from);
    out.push({ name: plain(s.name, 60) || 'Part', beat: from, beats: to - from });
    at = to;
  }
  gap(end);
  return out;
}

const COLOURS = { kick: 'd64545', snare: 'e08a3c', hat: 'd9b93b', drums: 'd9793b', bass: '4c78c9', chords: '5aa469', lead: 'a565c4', fx: '7d8794' };
/** One colour for the same thing in all programs, as rrggbb. */
const colour = (track) => COLOURS[/kick/i.test(track?.id) ? 'kick' : /snare|clap/i.test(track?.id) ? 'snare' : /hat/i.test(track?.id) ? 'hat' : track?.group] || COLOURS.fx;

/** An id that looks random and is the same each time, so that the same song gives the same file. */
const guid = (...what) => {
  const h = crypto.createHash('sha256').update(what.join('\0')).digest('hex').toUpperCase();
  return `{${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-A${h.slice(17, 20)}-${h.slice(20, 32)}}`;
};

module.exports = { plain, esc, fileName, once, num, gain, clamp, parts, colour, guid };
