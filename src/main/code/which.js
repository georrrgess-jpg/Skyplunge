'use strict';
// Which of their projects is meant: the one they name, the one in the window in front, or the one worked on last. Bob looks
// into the folders where people keep code and into what their editor has open, never through the whole disk.
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');
const { MANIFEST } = require('./read');
const { SKIP, key } = require('./files');

const KEEP_MS = 60e3, MOST = 400, RECENT_MS = 45 * 60e3;
const HOMES = ['source/repos', 'Documents/GitHub', 'GitHub', 'Projects', 'projects', 'repos', 'Repos', 'dev', 'Dev', 'code', 'Code', 'git', 'workspace', 'src', 'work', 'Developer', 'IdeaProjects', 'PycharmProjects', 'WebstormProjects', 'RiderProjects', 'AndroidStudioProjects', 'Documents/Projects', 'Documents/Code', 'Documents', 'Desktop'];
const EDITOR = /^(?:code|code - insiders|cursor|windsurf|vscodium|devenv|idea64|pycharm64|webstorm64|rider64|clion64|goland64|phpstorm64|rubymine64|studio64|sublime_text|zed)$/i;
const TERMINAL = /^(?:windowsterminal|powershell|pwsh|cmd|conhost|openconsole|bash|mintty|alacritty|wezterm-gui|git-bash|gnome-terminal)$/i;
const flat = (s) => s.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const isDir = (d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };

/** Whether a folder is a project of its own. */
function isProject(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch { return false; }
  return names.includes('.git') || names.some((n) => MANIFEST.test(n));
}

/** The folder of the project that this belongs to: the one with .git, or else the topmost with a list of its parts. Never the home folder itself. */
function rootOf(at, home) {
  let dir = path.resolve(at), best = '';
  if (!isDir(dir)) dir = path.dirname(dir);
  for (let i = 0; i < 24 && key(dir) !== key(home) && dir !== path.dirname(dir); i++, dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (isProject(dir)) best = dir;
  }
  return best;
}

/** What a window's title says of the project: { name } of a folder, or { at } a path. */
function seenIn(w) {
  const exe = String(w?.exe || '').split(/[\\/]/).at(-1).replace(/\.exe$/i, ''), title = String(w?.title || '').replace(/^[●*•]\s*/, '');
  if (TERMINAL.test(exe)) {
    const at = /(?:^|[\s:"(])([a-z]:\\[^"<>|*?]*)/i.exec(title)?.[1] || /MINGW\d\d:(\/[^\s"]+)/.exec(title)?.[1]?.replace(/^\/([a-z])\//i, '$1:/') || /(?:^|:\s?)((?:~|\/)[^\s"]*)/.exec(title)?.[1];
    return at ? { at: at.trim().replace(/\s+-\s+.*$/, '') } : null;
  }
  if (!EDITOR.test(exe)) return null;
  const at = /\[([a-z]:\\[^\]]+|[~/][^\]]+)\]/i.exec(title)?.[1];
  if (at) return { at };
  const parts = title.replace(/\s*\[(?:administrator|wsl|ssh|dev container)[^\]]*\]/gi, '').split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean);
  while (parts.length && /^(?:visual studio code(?: - insiders)?|microsoft visual studio|cursor|windsurf|vscodium|sublime text.*|zed|administrator|insiders)$/i.test(parts.at(-1))) parts.pop();
  if (!parts.length) return null;
  // VS Code: "auth.js - shop". JetBrains: "shop – auth.js". Alone it may be the file or the folder.
  const file = (s) => /\.\w{1,8}$/.test(s) && !/\.(?:js|io|net)$/i.test(s);
  const jet = /64$/.test(exe) || /^(?:zed|sublime_text)$/i.test(exe), name = parts.length === 1 ? parts[0] : jet ? parts[0] : parts.at(-1);
  return { name: name.replace(/\s*\((?:workspace|running|debugging)\)$/i, ''), file: parts.length > 1 ? (jet ? parts[1] : parts[0]) : file(name) ? name : '' };
}

class Which {
  /** @param o { home, places: more folders to look into, windows() the open ones with the front one first, recent() => [{ dir, at }], settings: folder of the editors' own settings } */
  constructor({ home, places = [], windows = () => [], recent = () => [], editors = [] }) {
    Object.assign(this, { home, places, windows, recent, editors, had: null });
  }

  /** The projects that are known, newest first: [{ name, dir }]. Two levels below the usual folders, and what the editor had open. */
  all() {
    if (this.had && Date.now() - this.had.at < KEEP_MS) return this.had.list;
    for (const scan = this.scan(); !scan.next().done;);
    return this.had.list;
  }
  /** The same a little at a time, so that nothing stands still for it. */
  async warm() { for (const scan = this.scan(); !scan.next().done;) await new Promise((r) => setImmediate(r)); }
  /** What is known without looking at the disk. */
  known() { return this.had?.list || this.recent().map((r) => ({ name: path.basename(r.dir), dir: r.dir })); }
  *scan() {
    const out = new Map(), add = (dir) => out.size < MOST && dir && key(dir) !== key(this.home) && !out.has(key(dir)) && out.set(key(dir), { name: path.basename(dir), dir });
    for (const r of this.recent()) if (isDir(r.dir)) add(r.dir);
    for (const dir of this.opened()) add(dir);
    const homes = [...new Set([...this.places, ...HOMES.map((h) => path.join(this.home, h))].map((d) => path.resolve(d)))], until = Date.now() + 400;
    for (const top of homes) {
      yield;
      const kids = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP.test(e.name)).slice(0, 200).map((e) => path.join(d, e.name)); } catch { return []; } };
      for (const d of kids(top)) {
        if (Date.now() > until) break;
        if (isProject(d)) add(d);
        else if (!/[\\/](?:Documents|Desktop)$/i.test(top) || /project|code|repo|dev|git/i.test(path.basename(d))) for (const e of kids(d).slice(0, 60)) if (isProject(e)) add(e);
      }
    }
    this.had = { at: Date.now(), list: [...out.values()] };
  }

  /** Folders that VS Code and its relatives had open last, from their own notes. */
  opened() {
    const found = [];
    for (const dir of this.editors) {
      let names = [];
      try { names = fs.readdirSync(dir).slice(0, 400); } catch { continue; }
      for (const n of names) {
        try {
          const file = path.join(dir, n, 'workspace.json'), { folder } = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (typeof folder === 'string' && folder.startsWith('file:///')) { const at = fileURLToPath(folder.replace(/%3A/i, ':')); if (isDir(at)) found.push({ at, time: fs.statSync(path.join(dir, n)).mtimeMs }); }
        } catch {}
      }
    }
    return found.sort((a, b) => b.time - a.time).slice(0, 40).map((f) => f.at);
  }

  /** The one that the editor or terminal in front shows, @returns { dir, file } or null */
  front() {
    const w = this.windows()[0], seen = w && seenIn(w);
    if (!seen) return null;
    if (seen.at) {
      const at = seen.at.replace(/^~(?=[\\/]|$)/, this.home), dir = isDir(at) ? rootOf(at, this.home) : '';
      return dir ? { dir, file: '' } : null;
    }
    const same = this.all().filter((p) => p.name.toLowerCase() === seen.name.toLowerCase());
    return same.length ? { dir: rootOf(same[0].dir, this.home) || same[0].dir, file: seen.file || '', others: same.slice(1) } : null;
  }

  /** Whether they are at their code right now, so that "run the tests" can only mean one thing. */
  coding() {
    const w = this.windows()[0], exe = String(w?.exe || '').split(/[\\/]/).at(-1).replace(/\.exe$/i, '');
    return EDITOR.test(exe) || TERMINAL.test(exe) || Date.now() - (this.recent()[0]?.used || 0) < RECENT_MS;
  }

  /** The ones that a sentence names, by path or by name. */
  named(text, among = this.all()) {
    const at = /(?:^|\s)["“]?([a-z]:[\\/][^"”<>|*?]+|(?:~|\/)[\w./~-]{2,}[^"”\s]*)["”]?/i.exec(text)?.[1];
    if (at) {
      const full = path.resolve(at.trim().replace(/[.,?!]+$/, '').replace(/^~(?=[\\/]|$)/, this.home));
      const dir = fs.existsSync(full) ? rootOf(full, this.home) : '';
      if (dir) return [{ name: path.basename(dir), dir, path: true }];
    }
    const said = ` ${flat(text)} `, hits = among.map((p) => ({ ...p, words: flat(p.name) })).filter((p) => p.words.length > 2 && said.includes(` ${p.words} `));
    // A name that is an everyday word counts only when it is called a project.
    const sure = hits.filter((p) => p.words.includes(' ') || new RegExp(`\\b(?:project|repo(?:sitory)?|app|code|in|of|for) (?:called |named )?${p.words}\\b|\\b${p.words} (?:project|repo(?:sitory)?|app|code(?:base)?)\\b`, 'i').test(said));
    const longest = Math.max(0, ...sure.map((p) => p.words.length));
    return sure.filter((p) => p.words.length === longest);
  }

  /** The project that the lines of a terminal speak of, by the last path in them that lies in one. */
  inText(text) {
    const all = [...String(text).slice(-20000).matchAll(/(?:^|[\s"'(:=])((?:[a-z]:[\\/]|~?\/)[^\s"'<>|*?():]+)/gim)].map((m) => m[1].replace(/^~(?=\/)/, this.home)).reverse();
    for (const at of new Set(all.slice(0, 60))) if (!/[\\/](?:node_modules|site-packages|lib[\\/]python[\d.]*|\.venv|\.cargo|\.rustup)[\\/]/.test(at) && fs.existsSync(at)) { const dir = rootOf(at, this.home); if (dir) return { dir, name: path.basename(dir), how: 'text' }; }
    return null;
  }

  /**
   * @returns { dir, name, how, file } or { ask: 'Which project …?', among: [...] }
   */
  pick(text = '') {
    const named = this.named(text), as = (p, how, file = '') => ({ dir: rootOf(p.dir, this.home) || p.dir, name: path.basename(rootOf(p.dir, this.home) || p.dir), how, file });
    if (named.length === 1) return as(named[0], 'named');
    if (named.length > 1) return { ask: `There are ${named.length} called ${named[0].name}. Which one: ${named.slice(0, 3).map((p) => path.basename(path.dirname(p.dir))).join(' or ')}?`, among: named.map((p) => ({ ...p, words: flat(path.basename(path.dirname(p.dir))) })) };
    const front = this.front();
    if (front && !front.others?.length) return as(front, 'front', front.file);
    if (front) { const last = this.recent().find((r) => [front, ...front.others].some((p) => key(p.dir) === key(r.dir))); if (last) return as(last, 'front', front.file); }
    const last = this.recent()[0];
    if (last && isDir(last.dir)) return as(last, 'last');
    const all = this.all();
    if (all.length === 1) return as(all[0], 'only');
    if (!all.length) return { ask: 'I don’t know where your project is. Tell me its folder, like C:\\dev\\shop, or bring it to the front in your editor.', among: [] };
    return { ask: `Which project do you mean: ${all.slice(0, 3).map((p) => p.name).join(', ')}${all.length > 3 ? ' or another one' : ''}?`, among: all.map((p) => ({ ...p, words: flat(p.name) })) };
  }
}

module.exports = { Which, seenIn, rootOf, isProject, flat };
