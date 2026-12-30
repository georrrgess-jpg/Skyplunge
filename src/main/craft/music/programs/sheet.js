'use strict';
// One page about a song for whoever goes on working on it: tempo, key, chords, arrangement, the sounds with their levels, and how it
// gets into each program. A page of HTML that needs nothing else, looks the same on paper, and runs no script.
const { nameOf } = require('../piece');
const { esc, num, parts, colour } = require('./words');

const time = (seconds) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
const db = (n) => `${n > 0 ? '+' : ''}${num(n || 0, 1)} dB`;
const side = (pan) => (Math.abs(pan || 0) < 0.03 ? 'middle' : `${Math.round(Math.abs(pan) * 100)}% ${pan < 0 ? 'left' : 'right'}`);

/** The chords of a stretch as bars; a row that comes again and again is written once. */
function progression(piece, from, to) {
  const bars = [];
  for (let b = from; b < to - 1e-6; b += piece.perBar) {
    const here = (piece.chords || []).filter((c) => c.beat < b + piece.perBar - 1e-6 && c.beat + c.length > b + 1e-6).map((c) => c.symbol);
    bars.push(here.filter((c, i) => c !== here[i - 1]).join(' ') || '–');
  }
  if (bars.every((b) => b === '–')) return null;
  const long = [1, 2, 4, 8].find((n) => n < bars.length && bars.length % n === 0 && bars.every((b, i) => b === bars[i % n])) || bars.length;
  return { bars: bars.slice(0, long), times: bars.length / long };
}

/** Which instrument plays in which bar. */
function arrangement(piece) {
  const tracks = piece.tracks.filter((t) => t.notes.length), left = 104, wide = 700 - left, bar = wide / piece.bars, row = 17, top = 34, end = top + tracks.length * row;
  const x = (b) => num(left + b * bar, 2), out = [];
  parts(piece).forEach((s, i) => {
    const from = s.beat / piece.perBar, long = s.beats / piece.perBar, room = Math.floor(long * bar / 6.2), name = [...s.name];
    out.push(`<rect x="${x(from)}" y="0" width="${num(long * bar, 2)}" height="${end}" fill="${i % 2 ? '#fff' : '#f3f4f6'}"/>`);
    if (room > 1) out.push(`<text x="${num(+x(from) + 4, 2)}" y="13" class="s">${esc(name.length > room ? `${name.slice(0, room - 1).join('')}…` : s.name)}</text>`);
    out.push(`<text x="${num(+x(from) + 4, 2)}" y="26" class="n">${Math.round(from) + 1}</text>`);
  });
  tracks.forEach((t, i) => {
    const y = top + i * row, on = new Set(t.notes.flatMap((n) => {
      const a = Math.floor(n.beat / piece.perBar + 0.02), b = Math.max(a, Math.floor((n.beat + n.length) / piece.perBar - 0.05));
      return Array.from({ length: Math.min(b, piece.bars - 1) - a + 1 }, (_, k) => a + k);
    })), name = [...String(t.name)];
    out.push(`<text x="0" y="${y + 11}" class="t">${esc(name.length > 15 ? `${name.slice(0, 14).join('')}…` : t.name)}</text>`);
    for (let b = 0; b < piece.bars; b++) {
      if (!on.has(b)) continue;
      const from = b;
      while (on.has(b + 1)) b++;
      out.push(`<rect x="${num(+x(from) + 0.5, 2)}" y="${y + 2}" width="${num(Math.max(1, (b - from + 1) * bar - 1), 2)}" height="${row - 5}" rx="2" fill="#${colour(t)}"/>`);
    }
  });
  return `<svg viewBox="0 0 700 ${end + 2}" role="img" aria-label="Which instrument plays in which bar">${out.join('')}</svg>`;
}

/** @param files what is in the folder: { midi, reaper, dawproject, lmms, flstudio, ableton }, names or nothing */
function html({ piece, files = {} }) {
  const flats = !!piece.key?.flats, tracks = piece.tracks.filter((t) => t.notes.length), file = (n) => `<b>${esc(n)}</b>`;
  const facts = [['Tempo', `${num(piece.tempo, 2)} BPM`], ['Key', piece.key?.name || 'none'], ['Meter', piece.meter.join('/')], ['Length', `${piece.bars} bars, ${time(piece.seconds)}`],
    ...(piece.swing > 0.01 ? [['Swing', `${Math.round(piece.swing * 100)}%`]] : []), ...(piece.genre ? [['Style', piece.genre]] : [])];
  const seen = new Map();
  for (const s of parts(piece)) {
    const p = progression(piece, s.beat, s.beat + s.beats);
    if (!p) continue;
    const key = p.bars.join('|') + p.times;
    seen.has(key) ? seen.get(key).names.push(s.name) : seen.set(key, { ...p, names: [s.name] });
  }
  const chords = [...seen.values()].map((p) => `<tr><th>${esc([...new Set(p.names)].join(', '), 80)}</th><td>${p.bars.map((b) => `<span>${esc(b)}</span>`).join(' | ')}${p.times > 1 ? ` <i>× ${p.times}</i>` : ''}</td></tr>`).join('');
  const rows = tracks.map((t) => {
    const low = Math.min(...t.notes.map((n) => n.pitch)), high = Math.max(...t.notes.map((n) => n.pitch));
    const range = t.drum ? `drum, key ${t.pitch ?? low}` : low === high ? nameOf(low, flats) : `${nameOf(low, flats)} to ${nameOf(high, flats)}`;
    return `<tr><td><u style="background:#${colour(t)}"></u>${esc(t.name)}</td><td>${esc(t.sound)}</td><td>${db(t.vol)}</td><td>${side(t.pan)}</td><td>${range}</td><td>${t.notes.length}</td></tr>`;
  }).join('');
  const tempo = `${num(piece.tempo, 2)} BPM`, ways = [
    ['Ableton Live', files.ableton ? `Try ${file(files.ableton)} (Live 12, an experiment: save what is open in Live first). The sure way: set ${tempo}, press Tab for the Arrangement View, and drag all of <b>Stems</b> in at bar 1 while holding Ctrl.`
      : `Set ${tempo}, press Tab for the Arrangement View, and drag all of <b>Stems</b> in at bar 1 while holding Ctrl. Drag files from <b>MIDI</b> onto MIDI tracks.`],
    ['FL Studio', `Set ${tempo} and drag the files of <b>Stems</b> into the Playlist at bar 1.${files.midi ? ` Notes: File &gt; Import &gt; MIDI file, ${file(files.midi)}` : ''}${files.flstudio ? `; or the script in <b>FL Studio</b>, which goes to Documents\\Image-Line\\FL Studio\\Settings\\Piano roll scripts.` : '.'}`],
    ['BandLab', `Make a new project in the browser, set ${tempo}, and drag the files of <b>Stems</b> or <b>MIDI</b> into it, all at the beginning.`],
    ['Reaper', files.reaper ? `Open ${file(files.reaper)}: everything is in its place, with the notes in a muted folder below.` : 'File &gt; Open project, or drag the stems in.'],
    ...(files.dawproject ? [['Bitwig, Studio One, Cubase', `Open ${file(files.dawproject)} (Bitwig Studio 5, Studio One 6.5, Cubase 14 or later).`]] : []),
    ...(files.lmms ? [['LMMS', `Open ${file(files.lmms)}. It plays the notes with LMMS’s own sounds, so it sounds different from the mix.`]] : []),
  ].map(([name, how]) => `<tr><th>${name}</th><td>${how}</td></tr>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(piece.title)}</title>
<style>
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; }
body { font: 13px/1.4 "Segoe UI", system-ui, sans-serif; color: #1c2024; background: #fff; max-width: 760px; margin: 24px auto; padding: 0 20px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 26px; line-height: 1.2; margin: 0 0 10px; overflow-wrap: anywhere; }
h2 { font-size: 14px; margin: 18px 0 6px; }
dl { display: flex; flex-wrap: wrap; gap: 6px 26px; margin: 0; }
dt { color: #5b636b; font-size: 11px; }
dd { margin: 0; font-size: 15px; font-weight: 600; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; vertical-align: top; padding: 3px 10px 3px 0; border-top: 1px solid #e3e6e9; overflow-wrap: anywhere; }
thead th { border: 0; color: #5b636b; font-weight: 400; font-size: 11px; }
tbody th { font-weight: 600; width: 130px; }
td span { font-weight: 600; white-space: nowrap; }
i { font-style: normal; color: #5b636b; }
u { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 7px; }
svg { display: block; width: 100%; height: auto; }
.s { font-size: 11px; font-weight: 600; fill: #1c2024; } .n { font-size: 9px; fill: #5b636b; } .t { font-size: 11px; fill: #1c2024; }
p { margin: 8px 0 0; color: #5b636b; font-size: 11px; }
@media print { body { margin: 0; padding: 0; max-width: none; font-size: 11.5px; } h2 { margin-top: 12px; } tr, svg { break-inside: avoid; } }
</style>
</head>
<body>
<h1>${esc(piece.title)}</h1>
<dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
<h2>Arrangement</h2>
${arrangement(piece)}
${chords ? `<h2>Chords</h2>\n<table><tbody>${chords}</tbody></table>` : ''}
<h2>Tracks</h2>
<table><thead><tr><th>Track</th><th>Sound</th><th>Level</th><th>Side</th><th>Notes from, to</th><th>Count</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Into your program</h2>
<table><tbody>${ways}</tbody></table>
<p>The stems already have the levels and effects of the mix, so begin with all faders at 0 dB. The levels above are for the notes, when you play them with your own sounds. Middle C is C4 here; FL Studio calls it C5, Ableton Live C3.</p>
</body>
</html>
`;
}

module.exports = { html, progression };
