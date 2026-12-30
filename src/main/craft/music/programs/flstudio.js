'use strict';
// For FL Studio: its project files are closed, but its piano roll runs small Python scripts (FL Studio 21.1 and later). So a song
// becomes a script that asks which track and which part, and writes the notes into the piano roll that is open, slides as FL's own
// slide notes. FL runs it by itself; no Python has to be installed.
const path = require('path');
const { ticks, PPQ } = require('../midi');
const { plain, fileName, parts, once } = require('./words');

const DATA = 'Image-Line\\FL Studio'; // in Documents, unless it was moved in Options > File settings > User data folder
const SCRIPTS = `${DATA}\\Settings\\Piano roll scripts`;
const MIDDLE_C = 'C5'; // what FL calls the key 60 that others call C4 or C3
/** Where FL Studio keeps what belongs to the user. `documents` is the folder Documents of Windows. */
const foldersOf = (documents) => {
  const data = path.win32.join(documents, DATA);
  return { data, scripts: path.win32.join(documents, SCRIPTS), projects: path.win32.join(data, 'Projects'), audio: path.win32.join(data, 'Audio') };
};

/** Text for Python in plain ASCII: whatever a title says, it stays a title. */
const py = (s, most) => `'${[...plain(s, most)].map((c) => {
  const n = c.codePointAt(0);
  return n > 31 && n < 127 && c !== '\\' && c !== "'" ? c : n < 256 ? `\\x${n.toString(16).padStart(2, '0')}` : n < 65536 ? `\\u${n.toString(16).padStart(4, '0')}` : `\\U${n.toString(16).padStart(8, '0')}`;
}).join('')}'`;
const label = (s) => plain(s, 40).replace(/[,|]+/g, ' ').trim() || 'Track'; // FL takes a comma in a list for the next entry

function pyscript({ piece }) {
  const name = once();
  const tracks = piece.tracks.filter((t) => t.notes.length).map((t) => {
    const notes = ticks(t, PPQ).map((n) => `(${n.at}, ${n.end - n.at}, ${n.pitch}, ${n.vel}${n.slide ? ', 1' : ''})`), lines = [];
    for (let i = 0; i < notes.length; i += 6) lines.push(`        ${notes.slice(i, i + 6).join(', ')},`);
    return `    (${py(name(label(t.name || t.id)))}, [\n${lines.join('\n')}\n    ]),`;
  });
  const song = once(), sections = parts(piece).map((s) => `    (${py(song(`${label(s.name)} (bar ${Math.round(s.beat / piece.perBar) + 1})`))}, ${Math.round(s.beat * PPQ)}, ${Math.round((s.beat + s.beats) * PPQ)}),`);
  const about = `${plain(piece.title)}: ${piece.tempo} BPM, ${piece.key?.name || 'no key'}`;
  return `# Notes for FL Studio's piano roll. To run it: the piano roll's menu (the arrow at its top left), Script.
import flpianoroll as flp

TITLE = ${py(piece.title)}
ABOUT = ${py(`${about}. Set FL's tempo to ${piece.tempo}. Pick a track and a part; the notes go into the piano roll that is open.`, 400)}
PPQ = ${PPQ}

# (start, length, key, velocity 1-127, 1 when it slides here from the note before)
TRACKS = [
${tracks.join('\n')}
]
PARTS = [
    ('Whole song', 0, ${Math.round(piece.beats * PPQ)}),
${sections.join('\n')}
]


def call(form, name, *args):
    # older versions of FL write AddInputCombo, newer ones addInputCombo
    f = getattr(form, name, None) or getattr(form, name[0].lower() + name[1:])
    return f(*args)


def chosen(form, name, entries):
    # the place in the list, or in some versions its text
    v = call(form, 'GetInputValue', name)
    if isinstance(v, str):
        return entries.index(v) if v in entries else 0
    return max(0, min(len(entries) - 1, int(v)))


def createDialog():
    form = flp.ScriptDialog(TITLE, ABOUT)
    call(form, 'AddInputCombo', 'Track', [t[0] for t in TRACKS], 0)
    call(form, 'AddInputCombo', 'Part', [p[0] for p in PARTS], 0)
    call(form, 'AddInputCheckbox', 'Start at bar 1', True)
    call(form, 'AddInputCheckbox', 'Clear first', True)
    call(form, 'AddInputCheckbox', 'Slide notes', True)
    return form


def slides(notes):
    # In FL a note that slides moves the notes that sound under it. So the note before is held until the slide is over.
    out, held = [], None
    for at, length, key, vel, slide in notes:
        if slide and held and at - (held[0] + held[1]) < PPQ // 2:
            held[1] = max(held[1], at + length - held[0])
            out.append([at, min(length, PPQ // 4), key, vel, 1])
        else:
            held = [at, length, key, vel, 0]
            out.append(held)
    return out


def apply(form):
    track = TRACKS[chosen(form, 'Track', [t[0] for t in TRACKS])]
    part = PARTS[chosen(form, 'Part', [p[0] for p in PARTS])]
    early = PPQ // 16  # a note played a little before the bar belongs to the bar
    notes = []
    for n in track[1]:
        at, end = n[0], n[0] + n[1]
        if part[1] - early <= at < part[2] - early:
            at = max(at, part[1])
            notes.append((at, max(1, min(end, part[2]) - at), n[2], n[3], len(n) > 4))
    if call(form, 'GetInputValue', 'Slide notes'):
        notes = slides(notes)
    else:
        notes = [n[:4] + (0,) for n in notes]
    move = part[1] if call(form, 'GetInputValue', 'Start at bar 1') else 0
    scale = flp.score.PPQ / PPQ
    if call(form, 'GetInputValue', 'Clear first'):
        flp.score.clearNotes(True)
    for at, length, key, vel, slide in notes:
        note = flp.Note()
        note.time = int(round((at - move) * scale))
        note.length = max(1, int(round(length * scale)))
        note.number = key
        note.velocity = vel / 127
        note.slide = bool(slide)
        flp.score.addNote(note)
`;
}

/** The file as it is called in FL's menu. */
const scriptName = (piece) => `${fileName(piece.title)}.pyscript`;

const STEPS = [
  `Copy the .pyscript file to Documents\\${SCRIPTS} (FL Studio 21.1 or later).`,
  'In FL Studio open the piano roll of a channel, click the arrow at its top left and choose the script under Script (in some versions Tools > Scripts or Tools > Scripting).',
  'Pick a track and a part in the dialog and confirm it. Slide notes work with FL’s own instruments such as Sampler and 3x Osc, not with VST plugins.',
  'Or use File > Import > MIDI file; the dialog there also asks whether to begin a new project.',
  'To see the stems in the Browser, add their folder in Options > File settings > Browser extra search folders, or drag them into the Playlist.',
];

module.exports = { pyscript, scriptName, py, SCRIPTS, DATA, MIDDLE_C, foldersOf, STEPS };
