'use strict';
// A finished song for other programs: MIDI, projects for REAPER, LMMS and the programs that read DAWproject, a script for FL Studio,
// and a page about it all. The stems and the mix are there already, see ../engine; here everything else is written around them.
const fs = require('fs');
const path = require('path');
const midi = require('../midi');
const ableton = require('./ableton');
const dawproject = require('./dawproject');
const flstudio = require('./flstudio');
const lmms = require('./lmms');
const reaper = require('./reaper');
const sheet = require('./sheet');
const { fileName, once } = require('./words');

/**
 * @param whole also the DAWproject, which holds all stems once more
 * @param dir where it is written; the stems are in its folder "Stems". What points at them does so from `dir`, so it can be moved
 * @returns [{ path, what, folder }], `folder` being the one below the top one. `skipped` on it says what could not be written, and why
 */
async function exportAll({ piece, stems = [], mix, dir, whole = true }) {
  const name = mix?.path ? path.parse(mix.path).name : fileName(piece.title), out = [], skipped = []; // all of them called as the mix is
  const put = async (file, what, where, write) => {
    const target = path.join(dir, where, file);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    const made = await write(target);
    if (made !== undefined) await fs.promises.writeFile(target, made);
    out.push({ path: target, what, folder: where });
    return file;
  };
  const maybe = async (what, ...rest) => { // one program that goes wrong does not take the others with it
    try { return await put(rest[0], what, ...rest.slice(1)); } catch (e) { skipped.push({ what, why: e.message }); return null; }
  };
  const files = { midi: await put(`${name}.mid`, 'All notes as MIDI', '', () => midi.write(piece)) };
  const single = once();
  for (const t of piece.tracks.filter((x) => x.notes.length)) await put(`${single(fileName(t.name || t.id, 'Track'))}.mid`, `The notes of ${t.name || t.id}`, 'MIDI', () => midi.write(piece, { only: t.id }));
  files.reaper = await maybe('Project for REAPER', `${name}.rpp`, '', () => reaper.rpp({ piece, stems, dir }));
  if (whole) files.dawproject = await maybe('Project for Bitwig, Studio One and Cubase', `${name}.dawproject`, '', (target) => dawproject.write({ piece, stems, target }));
  files.lmms = await maybe('Project for LMMS', `${name}.mmp`, '', () => lmms.mmp({ piece }));
  files.flstudio = await maybe('Notes for FL Studio’s piano roll', `${name}.pyscript`, 'FL Studio', () => flstudio.pyscript({ piece }));
  await maybe('One page about the song', `${name} - sheet.html`, '', () => sheet.html({ piece, files }));
  return Object.assign(out, { skipped });
}

module.exports = { exportAll, STEPS: { ableton: ableton.STEPS, flstudio: flstudio.STEPS } };
