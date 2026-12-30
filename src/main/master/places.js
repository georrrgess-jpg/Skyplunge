'use strict';
// Files in a skill are written as "Downloads/Miller/Invoice.pdf": the names of the user's own folders are the same on
// every PC, wherever they really are. This turns such a name into a path here and back, and never leads out of them.
const fs = require('fs');
const path = require('path');

const NAMES = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos'];
const RUNS = /\.(?:exe|com|bat|cmd|ps1|vbs?|vbe|jse?|wsf|wsh|msi|msp|scr|lnk|url|hta|reg|pif|cpl|jar|appx|msix|appinstaller|sh|msc|ahk)$/i;

class Places {
  /** @param folder (name) => where "Downloads" is on this PC, or '' */
  constructor(folder) { this.folder = folder; }

  all() { return NAMES.map((n) => this.folder(n)).filter(Boolean); }

  /** "C:\Users\…\Downloads\a.pdf" to "Downloads/a.pdf", or '' for what is not in one of the user's folders. */
  short(file) {
    for (const n of NAMES) {
      const dir = this.folder(n), rel = dir && path.relative(dir, file);
      if (dir && rel === '') return n;
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return [n, ...rel.split(path.sep)].join('/');
    }
    return '';
  }

  /** The path of such a name here. Throws for one that would lead somewhere else. */
  full(short) {
    const [top, ...rest] = String(short).split(/[\\/]+/), name = NAMES.find((n) => n.toLowerCase() === top.toLowerCase()), dir = name && this.folder(name);
    if (!dir) throw new Error(`I don’t know the folder “${top.slice(0, 40)}”.`);
    if (rest.some((p) => p === '..' || /[:*?"<>|\0]/.test(p) || (p !== p.trim() && !p.trim()))) throw new Error(`“${rest.join('/').slice(0, 60)}” is no name for a file.`);
    return path.join(dir, ...rest.filter((p) => p && p !== '.'));
  }

  /** What is meant by "beach", "beach.jpg" or a whole path. @param near the folder in which it was when it was shown  @returns a path, or null */
  async find(said, near = '') {
    const name = String(said || '').trim().replace(/^["“]|["”]$/g, '');
    // Only looking at a folder of another computer would already tell it who is asking, and lists come from anybody.
    if (!name || /^[\\/]{2}/.test(name)) return null;
    if (path.isAbsolute(name)) return fs.promises.access(name).then(() => name, () => null);
    if (/[\\/]/.test(name)) { try { const f = this.full(name); return await fs.promises.access(f).then(() => f, () => null); } catch { return null; } }
    const dirs = [...new Set([...(near ? [near] : []), ...this.all()])], want = name.toLowerCase();
    for (const exact of [true, false]) {
      for (const dir of dirs) {
        const list = await fs.promises.readdir(dir).catch(() => []);
        const hit = list.filter((f) => (exact ? f.toLowerCase() === want : path.basename(f, path.extname(f)).toLowerCase() === want));
        if (hit.length) return path.join(dir, hit[0]);
      }
    }
    return null;
  }
}

module.exports = { Places, NAMES, RUNS };
