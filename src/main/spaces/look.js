'use strict';
// Takes down what is open: which programs, with which files, folders and pages, and where
// their windows are. Nothing is touched, brought to the front or clicked for it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isBrowser } = require('../apps');
const { DOCUMENT } = require('../files');
const { RUNS } = require('../undo/where');
const { cleanUrl, openTitle, forbidden } = require('./safe');
const { screenOf, relative } = require('./place');
const { facts } = require('./facts');
const { lookUp, filesOf } = require('./history');

const NAMES = {
  chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', brave: 'Brave', opera: 'Opera', vivaldi: 'Vivaldi', arc: 'Arc', explorer: 'File Explorer', winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint',
  outlook: 'Outlook', olk: 'Outlook', onenote: 'OneNote', code: 'VS Code', notepad: 'Notepad', 'notepad++': 'Notepad++', mspaint: 'Paint', spotify: 'Spotify', discord: 'Discord', slack: 'Slack', 'ms-teams': 'Teams', teams: 'Teams',
  zoom: 'Zoom', obsidian: 'Obsidian', notion: 'Notion', acrobat: 'Acrobat', acrord32: 'Acrobat Reader', vlc: 'VLC', steam: 'Steam', whatsapp: 'WhatsApp', windowsterminal: 'Terminal', calculatorapp: 'Calculator', photos: 'Photos', figma: 'Figma', photoshop: 'Photoshop',
};
const KEYS = { chrome: 'chrome', msedge: 'edge', firefox: 'firefox', brave: 'brave', vivaldi: 'vivaldi', opera: 'opera', arc: 'arc' };
/** Parts of Windows that have a window with a name without being anything one has open. */
const NOBODY = /^(?:textinputhost|shellexperiencehost|startmenuexperiencehost|searchhost|searchapp|lockapp|systemsettingsadminflows|screenclippinghost|snippingtool|consent|gamebar|peopleexperiencehost|nvcontainer|nvidia overlay|widgets|bob)$/i;
const UNSAVED = /^(?:untitled|new tab|neuer tab|document\d*|book\d*|presentation\d*|new text document|blank page)$/i;

const strip = (title) => title.replace(/^[*•●]\s*/, '').replace(/\s*[*•●]$/, '').trim();
/** "budget.xlsx - Excel" is about "budget.xlsx" and made by Excel. */
function parts(title) {
  const all = strip(title).split(/\s[-–—|]\s/).map((s) => strip(s.replace(/\s*[[(](?:read.?only|protected view|compatibility mode|autorecovered|saved.*|last saved.*|schreibgeschützt)[\])]\s*$/i, '')));
  return { first: all[0] || '', last: all.length > 1 ? all.at(-1) : '' };
}
/** The browser adds its own name, and Edge how many tabs there are. */
const pageTitle = (title) => title.replace(/\s[-–—]\s(?:Google Chrome(?: for Testing)?|Chromium|Mozilla Firefox|Brave|Vivaldi|Opera|(?:[^-–—]+ [-–—] )?Microsoft\W*Edge)\W*$/i, '').replace(/ and \d+ more (?:pages?|tabs?)$/i, '').trim();

/** "100% done.docx" lies in the cloud under that very name, and is no code for anything. */
const decoded = (name) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

class Look {
  /**
   * @param deps { input, uia, apps, files, screens(): in real pixels, recent: folder of the shortcuts to what was open lately,
   *               readShortcut(file) => target, facts, lookUp, filesOf, icon }
   */
  constructor(deps) {
    Object.assign(this, { facts, lookUp, filesOf, recent: '', readShortcut: () => '', exists: (f) => fs.existsSync(f), homes: ['', 'Documents', 'Desktop', 'Downloads'].map((d) => path.join(os.homedir(), d)) }, deps);
  }

  windows() {
    return this.input.listWindows().filter((w) => !NOBODY.test(w.exe || '') && w.title);
  }

  // --- pages of a browser ------------------------------------------------------------------------
  /**
   * The tabs of one window of a browser.
   * @returns { tabs: [{ title, url }], unseen: how many there are besides, profile } or null for a private window
   */
  async tabs(w) {
    const info = this.input.windowInfo(w.id), key = KEYS[w.exe] || '';
    const ask = () => Promise.resolve(this.uia.address?.(w.id, info)).catch(() => null);
    const [names, first] = await Promise.all([this.uia.tabs(w.id, info).catch(() => []), ask()]);
    const bar = first || await ask();
    if (bar?.hidden) return null;
    const now = pageTitle(w.title), shown = names.map((t) => t.name).filter(Boolean);
    const all = shown.length ? shown : [now];
    if (bar?.hidden !== false) return { tabs: [], unseen: all.length, left: 0, profile: '' }; // nobody can say whether it is a private one
    const said = /^(?:https?:\/\/)?[^\s/]+\.[^\s/]+(?:\/\S*)?$/i.test(bar?.address || '') ? bar.address : '';
    const known = await this.lookUp({ files: this.filesOf(key), titles: [...new Set(all.filter(openTitle))], urls: said ? [said] : [] });
    const at = Math.max(0, all.findIndex((t) => t === now || now.startsWith(t) || t.startsWith(now)));
    // The bar is right about the page in front, but it counts only when the history has it too: a private window
    // whose browser doesn't say so would be found out here. Where no history can be read, nobody can tell, so it is left out.
    const front = known.seen.get(said) || '';
    const tabs = [], out = new Set();
    let unseen = 0, left = 0;
    all.forEach((title, i) => {
      const raw = openTitle(title) ? (i === at && front) || known.found.get(title) || '' : 'left out', url = cleanUrl(raw);
      if (url && !out.has(url)) out.add(url), tabs.push({ title, url, ...(i === at ? { front: true } : {}) });
      else if (raw && !url) left++;
      else if (!raw && !UNSAVED.test(title)) unseen++;
    });
    // Tabs open in this order, and the last one that a browser opens is not the one it shows: the first is.
    tabs.sort((a, b) => (b.front ? 1 : 0) - (a.front ? 1 : 0));
    return { tabs: tabs.map(({ title, url }) => ({ title, url })), unseen, left, profile: known.profile };
  }

  // --- files ------------------------------------------------------------------------------------------
  /** Whether a file may be opened again: something that is there, and no program. */
  async good(file) {
    return !!file && !RUNS.test(file) && !/^(?:\\\\|\/\/)[?.]/.test(file) && (await Promise.resolve(this.exists(file)).catch(() => false));
  }

  /** The file with this name that was open lately, by the shortcut that Windows keeps to it. */
  async lately(name) {
    if (!this.recent || !name || /[<>:"/\\|?*]/.test(name)) return '';
    const links = [`${name}.lnk`];
    if (!/\.\w{1,5}$/.test(name)) { // Notepad of today leaves the ending away
      const all = await fs.promises.readdir(this.recent).catch(() => []);
      links.push(...all.filter((f) => f.toLowerCase().startsWith(`${name.toLowerCase()}.`) && DOCUMENT.test(f.slice(0, -4))).slice(0, 3));
    }
    for (const link of links) {
      try {
        const file = this.readShortcut(path.join(this.recent, link));
        if (file && (await this.good(file))) return file;
      } catch {}
    }
    return '';
  }

  /** The file that a window shows, or ''. */
  async fileOf(w, known, program) {
    const { first } = parts(w.title);
    if (!first || UNSAVED.test(first)) return '';
    const base = path.win32.basename(first), told = known.office.get(String(w.id)) || '';
    if (told && !/^https?:/i.test(told) && (await this.good(told))) return told;
    const name = told ? decoded(told.split('/').pop()) : base, whole = /^[a-z]:\\|^\//i.test(first) ? first : '';
    if (whole && (await this.good(whole))) return whole;
    // "notepad.exe C:\x\notes.txt" was started with it.
    const line = (program?.line || '').match(/"[^"]+"|\S+/g)?.map((s) => s.replace(/^"|"$/g, '')) || [];
    const started = line.slice(1).find((s) => /[\\/]/.test(s) && path.win32.basename(s).toLowerCase() === name.toLowerCase());
    if (started && (await this.good(started))) return started;
    if (!DOCUMENT.test(name) && !known.office.has(String(w.id)) && !['notepad', 'winword', 'excel', 'powerpnt'].includes(w.exe)) return '';
    const late = await this.lately(name);
    if (late) return late;
    if (!DOCUMENT.test(name)) return '';
    const hits = (await this.files.find(name).catch(() => [])).filter((h) => h.score === 3);
    return hits.length === 1 && (await this.good(hits[0].file)) ? hits[0].file : ''; // two of the same name are a guess
  }

  /** The file that this window shows, or ''. Office is only asked when its title does not lead there. */
  async shown(w) {
    return (await this.fileOf(w, { office: new Map() }, null)) || (/^(?:winword|excel|powerpnt|acrobat|acrord32|sumatrapdf|foxit\w*|photos|notepad)$/.test(w.exe || '') ? (async () => {
      const known = await this.facts_([w]);
      return this.fileOf(w, known, known.programs.get(String(this.input.programOf?.(w.id)?.pid)));
    })() : '');
  }

  // --- all of it ------------------------------------------------------------------------------------------
  nameOf(w, program) {
    if (Object.hasOwn(NAMES, w.exe || '')) return NAMES[w.exe];
    const { first, last } = parts(w.title);
    // Programs from the Store all run in the same frame, so their window says who they are.
    if (/^applicationframehost$/i.test(w.exe || '')) return last || first;
    const about = program?.about || '';
    if (about && about.length < 40 && !/^(?:electron|java|python|node)/i.test(about)) return about;
    return last && last.length < 30 ? last : (w.exe || first).replace(/^./, (c) => c.toUpperCase());
  }

  /** One window as a setup keeps it, or null when it is none of its business. */
  async item(w, known, screens, front = false) {
    if (forbidden(w)) return null;
    const p = this.input.programOf?.(w.id) || {}, program = known.programs.get(String(p.pid));
    const where = this.input.placement?.(w.id) || (() => {
      const i = this.input.windowInfo(w.id);
      return { state: w.minimized ? 'min' : 'normal', x: i.x, y: i.y, w: i.width, h: i.height };
    })();
    if (where.w < 60 || where.h < 40) return null;
    const screen = screenOf(where, screens), exe = (w.exe || '').toLowerCase();
    const out = { name: this.nameOf(w, program), exe, title: openTitle(w.title) ? w.title : '', path: p.path || program?.path || '', screen, at: relative(where, screens[screen]), state: where.state, ...(front ? { front: true } : {}) };
    if (isBrowser(w)) {
      const pages = await this.tabs(w);
      return pages && { ...out, kind: 'browser', ...pages };
    }
    if (exe === 'explorer') {
      const all = known.folders.get(String(w.id)) || [], named = parts(w.title).first.toLowerCase();
      const dir = all.find((d) => path.win32.basename(d).toLowerCase() === named) || all[0];
      if (dir && (/^::\{/.test(dir) || (await this.good(dir)))) return { ...out, kind: 'folder', file: dir };
      // Explorer does not always tell, for instance after it was started anew. Its title says the name, and most folders are near.
      const near = known.folders.size || !named || /[<>:"/\\|?*]/.test(named) ? [] : this.homes.map((h) => path.join(h, parts(w.title).first));
      for (const d of near) if (await this.good(d)) return { ...out, kind: 'folder', file: d };
      return { ...out, kind: 'program' };
    }
    const file = await this.fileOf(w, known, program);
    return file ? { ...out, kind: 'file', file } : { ...out, kind: 'program' };
  }

  async facts_(list) {
    return this.facts(list.map((w) => this.input.programOf?.(w.id)?.pid));
  }

  /** Everything that is open. @returns { screens, items: front to back, left: how many windows were left out on purpose } */
  async all() {
    const list = this.windows(), screens = this.screens();
    const known = await this.facts_(list.filter((w) => !forbidden(w)));
    const items = await Promise.all(list.map((w) => this.item(w, known, screens, !!w.front).catch((e) => (console.error('Setup:', e.message), undefined))));
    const kept = items.filter(Boolean);
    if (kept.length && !kept.some((i) => i.front)) (kept.find((i) => i.state !== 'min') || kept[0]).front = true; // Bob's own window was
    return { screens, items: kept, left: items.filter((i) => i === null).length };
  }

  /** Just this window. */
  async one(w) {
    const screens = this.screens(), item = await this.item(w, await this.facts_([w]), screens);
    return item && { item, screens };
  }
}

module.exports = { Look, NAMES, KEYS, NOBODY, parts, pageTitle, UNSAVED };
