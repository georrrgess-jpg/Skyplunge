'use strict';
// Where Bob may touch files at all: in the user's own folders. Everything that Windows,
// the programs and other people own is out of reach, whatever a request or a page says.
const fs = require('fs');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';
/** Whether "A.txt" and "a.txt" are the same file here. */
const FOLDS = isWin || process.platform === 'darwin';
const key = (p) => (FOLDS ? p.toLowerCase() : p);
const same = (a, b) => key(a) === key(b);
/** Whether p is this folder or somewhere in it. */
const within = (p, dir) => same(p, dir) || key(p).startsWith(key(dir.endsWith(path.sep) ? dir : dir + path.sep));

// At the top of any drive these belong to Windows or to programs, and in the home folder those of the second line.
const SYSTEM = /^(?:windows(?:\.old)?|program files(?: \(x86\))?|programdata|system volume information|recovery|boot|efi|msocache|perflogs|config\.msi|windowsapps|users)$/i;
const PROGRAMS = /^(?:appdata|application data|local settings|ntuser.*)$/i;
/** Files that Windows keeps in every folder, and those that a program holds while a document is open. */
const PRIVATE = /^(?:\..*|desktop\.ini|thumbs\.db|~\$.*|ntuser.*|~bob-.*)$/i;
// Opening one of these runs it, so Bob neither writes one nor makes one out of something else.
const RUNS = /\.(?:exe|com|bat|cmd|ps1|psm1|psd1|vbs?|vbe|jse?|wsf|wsh|msi|msp|mst|scr|lnk|url|hta|reg|pif|cpl|jar|appx|msix|appinstaller|application|gadget|inf|scf|sct|ws|chm|library-ms|search-ms|settingcontent-ms|sh|desktop|msc|wsc|xll|xla|xlam|iqy|oqy|rqy|dqy|slk|rdp|theme|themepack|deskthemepack|diagcab|website|searchconnector-ms|appref-ms|ahk)$/i;

const NAMED = { desktop: 'desktop', documents: 'documents', 'my documents': 'documents', downloads: 'downloads', 'my downloads': 'downloads', pictures: 'pictures', 'my pictures': 'pictures', photos: 'pictures', music: 'music', videos: 'videos', home: 'home' };

const refuse = (why) => Object.assign(new Error(why), { refused: true });

class Where {
  /**
   * @param folder (name) => the path of 'desktop', 'documents', ... or null
   * @param home   the user's own folder
   * @param cloud  folders that are synchronised, such as OneDrive
   * @param never  folders that are out of bounds as well, such as Bob's own
   */
  constructor({ folder = () => null, home = os.homedir(), cloud = [process.env.OneDrive, process.env.OneDriveCommercial, process.env.OneDriveConsumer], never = [], drives = isWin } = {}) {
    Object.assign(this, { folder, drives });
    this.home = path.resolve(home);
    this.cloud = cloud.filter(Boolean).map((p) => path.resolve(p));
    const { SystemRoot, ProgramFiles, ProgramData, APPDATA, LOCALAPPDATA, ProgramW6432 } = process.env;
    this.never = [...never, ...(isWin ? [SystemRoot, ProgramFiles, process.env['ProgramFiles(x86)'], ProgramW6432, ProgramData, APPDATA, LOCALAPPDATA] : [])].filter(Boolean).map((p) => path.resolve(p));
    this.system = path.parse(isWin ? path.resolve(SystemRoot || 'C:\\Windows') : this.home).root;
    this.last = null; // the folder of the line before, for bare names
  }

  /** The folders everybody knows by name, such as Documents. */
  known() {
    const out = { home: this.home };
    for (const name of new Set(Object.values(NAMED))) if (name !== 'home') out[name] = this.folder(name) || path.join(this.home, name[0].toUpperCase() + name.slice(1));
    return out;
  }

  /** "Downloads\\a.pdf", "%USERPROFILE%\\x", "D:\\x" or a bare name to a full path. @param here the folder in front */
  path(said, here = null) {
    let p = String(said).trim().replace(/^["'“]|["'”]$/g, '').trim();
    if (!p) throw new Error('a file or folder is missing');
    if (/^[a-z]+:\/\//i.test(p) || /^(?:shell|ms-[\w-]+):/i.test(p)) throw refuse('that is an address, not a folder on this PC');
    // Only looking at such a path would already tell another computer who is asking.
    if (/^(?:\\\\|\/\/)/.test(p)) throw refuse('folders of other computers are out of bounds; use File Explorer for those');
    if (!isWin) p = p.replace(/\\/g, '/');
    p = p.replace(/^%([\w() ]+)%/, (all, v) => ({ userprofile: this.home, onedrive: this.cloud[0] })[v.toLowerCase()] || all).replace(/^~(?=[\\/]|$)/, this.home);
    if (/^%/.test(p)) throw refuse('that folder is out of bounds');
    if (isWin && /^[a-z]:(?![\\/])/i.test(p)) p = `${p.slice(0, 2)}\\${p.slice(2)}`; // "D:x" would depend on where Bob was started
    if (path.isAbsolute(p) && (!isWin || /^[a-z]:/i.test(p))) return path.resolve(p);
    const [first, ...rest] = p.split(/[\\/]+/);
    if (/^(?:here|this folder)$/i.test(first)) {
      if (!here) throw new Error('no folder is in front, so say which one, such as Downloads');
      return path.resolve(here, ...rest);
    }
    if (/^onedrive$/i.test(first) && this.cloud[0]) return path.resolve(this.cloud[0], ...rest);
    const known = NAMED[first.toLowerCase()];
    if (known) return path.resolve(this.known()[known], ...rest);
    const base = this.last || here;
    if (!base) throw new Error(`which folder is "${said}" in? Write it like Downloads\\${first}`);
    return path.resolve(base, p);
  }

  /** Whether it takes the folder in front to know where this is. */
  leans(said) {
    const p = String(said).trim().replace(/^["'“]/, ''), first = p.split(/[\\/]/)[0].toLowerCase();
    return /^(?:here|this folder)$/.test(first) || (!this.last && !/^(?:[a-z]:|[\\/~%]|[a-z]+:)/i.test(p) && first !== 'onedrive' && !Object.hasOwn(NAMED, first));
  }

  /** @returns why this path is out of bounds, or '' */
  against(p) {
    const parts = p.slice(path.parse(p).root.length).split(path.sep).filter(Boolean);
    if (this.never.some((dir) => within(p, dir))) return 'that belongs to Windows or to a program';
    const own = [this.home, ...this.cloud].filter((dir) => within(p, dir)).sort((a, b) => b.length - a.length)[0];
    const below = own ? path.relative(own, p).split(path.sep).filter(Boolean) : parts;
    if (!own && !(this.drives && !same(path.parse(p).root, this.system))) return 'only the user’s own folders are allowed: Desktop, Documents, Downloads, Pictures, OneDrive and other drives';
    if (below.some((s, i) => (i === 0 && (own ? PROGRAMS : SYSTEM).test(s)) || /^appdata$/i.test(s) || /^(?:\$|\.)/.test(s))) return 'that belongs to Windows or to a program';
    if (isWin && below.some((s) => s.includes(':'))) return 'a name cannot have a colon in it';
    return '';
  }

  /** Throws unless this is in the user's own folders, also when a link on the way leads somewhere else. */
  async check(p) {
    const why = this.against(p);
    if (why) throw refuse(`${p}: ${why}`);
    // The nearest part of it that exists, without links.
    for (let dir = p; ; dir = path.dirname(dir)) {
      const real = await fs.promises.realpath(dir).catch(() => null);
      if (!real) {
        if (path.dirname(dir) === dir) return p;
        continue;
      }
      if (same(real, dir)) return p;
      const roots = await Promise.all([this.home, ...this.cloud].map((r) => fs.promises.realpath(r).catch(() => r)));
      const back = roots.map((r, i) => (within(real, r) ? path.join([this.home, ...this.cloud][i], path.relative(r, real)) : null)).find(Boolean) || real;
      if (this.against(back)) throw refuse(`${p} leads to ${real}, which is out of bounds`);
      return p;
    }
  }

  /** Folders that may be filled and emptied but must stay where they are. */
  fixed(p) {
    return same(p, path.parse(p).root) || same(p, this.home) || this.cloud.some((c) => same(c, p)) || Object.values(this.known()).some((k) => same(k, p));
  }

  /** How a folder is called when talking to the user: "Downloads", "Invoices". */
  name(p) {
    const known = Object.entries(this.known()).find(([, k]) => same(k, p));
    return known ? (known[0] === 'home' ? 'your home folder' : known[0][0].toUpperCase() + known[0].slice(1)) : path.basename(p) || p;
  }

  /** The shortest way to write a path that `path` understands. */
  short(p) {
    const base = Object.entries(this.known()).filter(([n, k]) => n !== 'home' && within(p, k)).sort((a, b) => b[1].length - a[1].length)[0];
    return base ? [base[0][0].toUpperCase() + base[0].slice(1), path.relative(base[1], p)].filter(Boolean).join(path.sep) : p;
  }
}

module.exports = { Where, PRIVATE, RUNS, FOLDS, key, same, within, refuse };
