'use strict';
// Where a program is on this PC, without asking the user and without starting it.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const isWin = process.platform === 'win32';
const AGAIN_MS = 5 * 60e3; // what was not there may have been installed since
const exists = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const spread = (s) => s.replace(/%([^%]+)%/g, (all, name) => process.env[name] ?? process.env[name.toUpperCase()] ?? all);
const version = (name) => (name.match(/\d+/g) || []).map(Number);
/** 4.10 comes after 4.9. */
const newer = (a, b) => { const x = version(a), y = version(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (y[i] ?? -1) - (x[i] ?? -1); return b < a ? -1 : 1; };

/** The files that a place with stars in it names, the newest version first: %ProgramFiles%\\Blender Foundation\\*\\blender.exe */
function matching(pattern) {
  const full = spread(pattern).replace(/[\\/]+/g, path.sep);
  if (/%[^%]+%/.test(full)) return [];
  const parts = full.split(path.sep);
  let at = [parts.shift() + path.sep];
  for (const part of parts) {
    if (!part) continue;
    if (!part.includes('*')) { at = at.map((d) => path.join(d, part)); continue; }
    const re = new RegExp(`^${part.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
    at = at.flatMap((d) => { try { return fs.readdirSync(d).filter((f) => re.test(f)).sort(newer).map((f) => path.join(d, f)); } catch { return []; } });
  }
  return at.filter(exists);
}

/** What the registry says of an .exe. */
const registered = (exe) => new Promise((resolve) => {
  if (!isWin) return resolve('');
  const roots = ['HKCU', 'HKLM'].map((r) => `${r}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`);
  const ask = ([key, ...rest]) => (!key ? resolve('') : execFile('reg.exe', ['query', key, '/ve'], { windowsHide: true, timeout: 4000 }, (_e, out = '') => {
    const file = /REG_(?:EXPAND_)?SZ\s+"?([^"\r\n]+?)"?\s*$/m.exec(out)?.[1];
    file && exists(spread(file)) ? resolve(spread(file)) : ask(rest);
  }));
  ask(roots);
});

/** One on the PATH. On Windows only real programs count, as a .cmd would need a shell. */
function onPath(name) {
  const ends = isWin ? ['.exe'] : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) for (const end of ends) if (path.isAbsolute(dir) && exists(path.join(dir, name + end))) return path.join(dir, name + end);
  return '';
}

class Finder {
  /** @param known { key: file } for tests and for a place that the user has named  @param now for tests */
  constructor({ known = {}, now = Date.now } = {}) {
    Object.assign(this, { known, now });
    this.seen = new Map(); // key -> { at, found }
  }

  /**
   * @param tool { key, find: { exe: ['x.exe'], places: ['%ProgramFiles%\\X*\\x.exe'], path: ['x'], linux: [...] } }
   * @returns { file } or null
   */
  async where({ key, find }) {
    if (!find) return null;
    if (this.known[key]) return exists(this.known[key]) ? { file: this.known[key] } : null;
    const had = this.seen.get(key);
    if (had && (had.found ? exists(had.found.file) : this.now() - had.at < AGAIN_MS)) return had.found;
    let file = '';
    for (const place of isWin ? find.places || [] : find.linux || []) if ((file = matching(place)[0] || '')) break;
    for (const exe of find.exe || []) file ||= await registered(exe);
    for (const name of find.path || []) file ||= onPath(name);
    const found = file ? { file } : null;
    this.seen.set(key, { at: this.now(), found });
    return found;
  }
}

module.exports = { Finder, matching, onPath, exists };
