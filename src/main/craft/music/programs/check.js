'use strict';
// Read Bob's export before handing it to another application. Never launch
// programs mentioned inside a project, or follow media outside this project.
const fs = require('fs');
const path = require('path');
const { names } = require('../../../toolkit/unzip');

function present(file) {
  try { const s = fs.statSync(file); return s.isFile() && s.size > 0; } catch { return false; }
}
function within(folder, file) {
  const sub = path.relative(folder, file);
  return sub && !path.isAbsolute(sub) && sub !== '..' && !sub.startsWith('..' + path.sep);
}
function readyFiles(p, ext) {
  return [...new Set(p.files.map((f) => f.path).filter((f) => ext.test(f) && within(p.folder, f) && present(f)))];
}
function media(p) {
  const parts = readyFiles(p, /\.(?:flac|wav)$/i).filter(f => /^Stems(?: v\d+)?$/i.test(path.basename(path.dirname(f))));
  const midi = readyFiles(p, /\.midi?$/i);
  return { parts, midi, mix: readyFiles(p, /\.(?:flac|wav)$/i).find(f => path.dirname(f) === p.folder) };
}
async function checkProject(p, file) {
  try {
    if (!present(file) || !within(p.folder, file)) return 'The project file is missing.';
    if (/\.dawproject$/i.test(file)) {
      const entries = await names(file);
      return entries.includes('project.xml') && entries.includes('metadata.xml') && entries.some(n => /^audio[\\/].+\.(?:flac|wav)$/i.test(n)) ? '' : 'The DAWproject package is incomplete.';
    }
    if ((await fs.promises.stat(file)).size > 32 * 1024 * 1024) return 'The project is too large for me to check here.';
    const text = await fs.promises.readFile(file, 'utf8');
    if (/\.mmp$/i.test(file)) return /<lmms-project\b/.test(text) && /<instrumenttrack\b/.test(text) && /<\/lmms-project>\s*$/.test(text) ? '' : 'The LMMS song is incomplete.';
    if (!/^<REAPER_PROJECT\b/.test(text) || !/<TRACK\b/.test(text) || !/\n>\s*$/.test(text)) return 'The REAPER project is incomplete.';
    const refs = text.split(/\r?\n/).filter(l => /^\s*FILE\s/.test(l));
    const expected = new Set(media(p).parts.map(f => path.resolve(f)));
    for (const line of refs) {
      const raw = /^\s*FILE\s+(["'`])(.+)\1\s*$/.exec(line)?.[2];
      if (!raw || path.win32.isAbsolute(raw)) return 'I can’t verify one of the linked tracks.';
      const linked = path.resolve(path.dirname(file), raw.replaceAll('\\', '/'));
      if (!within(p.folder, linked) || !expected.delete(linked) || !present(linked)) return 'A linked track is missing. Restore the stems for this version first.';
    }
    if (expected.size) return 'The project doesn’t include all the stems for this version.';
    return refs.length || /<SOURCE MIDI\b/.test(text) ? '' : 'I found no audio or MIDI in the project.';
  } catch { return 'I couldn’t read this project. I left it closed.'; }
}

const apps = { REAPER: 'reaper', LMMS: 'lmms', Bitwig: 'bitwig', 'Studio One': 'studioone', Cubase: 'cubase' };
function inView(win, name, file) {
  if (!win?.exe || !win.title) return false;
  const exe = win.exe.replace(/\.exe$/i, '').toLowerCase();
  if ((name === 'Bitwig' ? !/^bitwig studio(?: \d+)?$/.test(exe) : require('../../../guides').appOf({ exe, title: '' }) !== apps[name])) return false;
  const title = win.title.toLowerCase().replace(/\s*\*+\s*/g, ' ').trim();
  const match = [path.basename(file),path.parse(file).name].map(s => s.toLowerCase());
  return title.split(/\s+[-–—]\s+| \[|\] | project\s*[-–:]\s*/).some(s => match.includes(s.trim()));
}
module.exports = { readyFiles, checkProject, media, inView };
