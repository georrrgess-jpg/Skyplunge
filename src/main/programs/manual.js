'use strict';
// Explicit reads can also use a shipped plain-text keyboard reference. Only
// inspect fixed filenames in a local Program Files installation. Never open
// links, launch a help viewer, follow junctions or search the user's folders.
const fs = require('node:fs');
const path = require('node:path').win32;
const { label,shortcut } = require('./guide');
const FILES = ['shortcuts.txt','keyboard-shortcuts.txt','help.txt','help.md','docs\\shortcuts.md','docs\\keyboard-shortcuts.md'];
const LIMIT = 128 * 1024;
function bindings(text) {
  const out = [];
  for (const line of text.slice(0,LIMIT).split(/\r?\n/)) {
    if (line.length > 120 || out.length >= 120) continue;
    const pair = line.trim().replace(/^\|\s*|\s*\|$/g,'').split(/\s*(?:\||:|\t| — | – | - )\s*/);
    if (pair.length !== 2) continue;
    const [a,b] = pair.map((s) => s.replace(/^\x60|\x60$/g,'').trim());
    const keys = shortcut(a) || shortcut(b), name = label(shortcut(a) ? b : a);
    if (keys && name) out.push({ name,keys });
  }
  return out;
}
function reference(exe,items,{ roots = [process.env.ProgramFiles,process.env['ProgramFiles(x86)']],io = fs } = {}) {
  if (typeof exe !== 'string' || !/^[a-z]:\\[^:]+\.exe$/i.test(exe) || path.normalize(exe) !== exe) return [];
  const dir = path.dirname(exe);
  const root = roots.find((s) => s && /^[a-z]:\\Program Files(?: \(x86\))?$/i.test(s) &&
    dir.toLowerCase().startsWith(s.toLowerCase() + '\\'));
  if (!root) return [];
  const safeDir = (p) => {
    const stat = io.lstatSync(p);
    return stat.isDirectory() && !stat.isSymbolicLink();
  };
  const out = [];
  try {
    let folder = root;
    if (!safeDir(folder)) return [];
    for (const part of path.relative(root,dir).split('\\')) {
      if (!part || part === '..' || !safeDir(folder = path.join(folder,part))) return [];
    }
    for (const name of FILES) {
      let fd;
      try {
        const file = path.join(dir,name);
        if (path.dirname(file) !== dir && !safeDir(path.dirname(file))) continue;
        const meta = io.lstatSync(file);
        if (meta.isSymbolicLink() || !meta.isFile() || meta.nlink !== 1 || meta.size > LIMIT || meta.size < 3) continue;
        fd = io.openSync(file,'r');
        const opened = io.fstatSync(fd);
        if (!opened.isFile() || opened.ino !== meta.ino || opened.dev !== meta.dev || opened.size !== meta.size) continue;
        const bytes = Buffer.alloc(meta.size);
        if (io.readSync(fd,bytes,0,bytes.length,0) !== bytes.length) continue;
        const text = bytes.toString(bytes.readUInt16LE() === 0xfeff ? 'utf16le' : 'utf8').replace(/^\ufeff/,'');
        // Only enrich an exact, unique control already exposed by UIA.
        for (const binding of bindings(text)) {
          const found = items.filter((r) => r.name === binding.name && !r.keys && !r.password && [50000,50011,50019,50031].includes(r.type));
          if (found.length === 1) out.push(binding);
        }
        if (out.length) break;
      } catch {} finally { if (fd !== undefined) io.closeSync(fd); }
    }
  } catch { return []; }
  return out.filter((b) => out.filter((x) => x.name === b.name || x.keys === b.keys).length === 1);
}
module.exports = { bindings,reference };
