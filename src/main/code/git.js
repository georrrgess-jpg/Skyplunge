'use strict';
// Starts git, always the same careful way. A folder that somebody has sent can hold a .git of their making, whose settings
// start programs as soon as git only looks at it. So reading starts nothing at all: no hooks, no watcher, no pager, no
// programs for comparing, no filters that the project itself names. What the user has asked for and said yes to, such as a
// commit, runs their hooks as it would in a terminal, and `starts` tells beforehand what that is.
const fs = require('fs');
const path = require('path');
const { run } = require('../craft/run');

const NOWHERE = '/dev/null'; // git for Windows knows that name too
const PLACES = {
  key: 'git', find: {
    exe: ['git.exe'], path: ['git'], linux: ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git'],
    places: ['%ProgramFiles%\\Git\\cmd\\git.exe', '%LOCALAPPDATA%\\Programs\\Git\\cmd\\git.exe', '%ProgramFiles(x86)%\\Git\\cmd\\git.exe', '%USERPROFILE%\\scoop\\apps\\git\\current\\cmd\\git.exe', '%LOCALAPPDATA%\\GitHubDesktop\\app-*\\resources\\app\\git\\cmd\\git.exe'],
  },
};
const ENV = { GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_PAGER: 'cat', PAGER: 'cat', GIT_EDITOR: 'true', GIT_SEQUENCE_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no', LC_ALL: 'C', LANGUAGE: 'C', GIT_ALLOW_PROTOCOL: 'https:http:ssh:git:file' };
const DROPPED = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_EXTERNAL_DIFF', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT', 'GIT_NAMESPACE', 'GIT_OBJECT_DIRECTORY'];
/** Settings that name a program, when they stand in the project and not in the user's own settings. */
const PROGRAMS = /^(?:filter\..+\.(?:clean|smudge|process)|merge\..+\.driver|core\.(?:sshcommand|gitproxy|askpass|alternaterefscommand)|gpg\.(?:.+\.)?program|gpg\.ssh\.defaultkeycommand|hook\..+\.command|credential\.(?:.+\.)?helper|remote\..+\.(?:uploadpack|receivepack|vcs))$/i;
const CLOUD_MS = 120e3, HERE_MS = 30e3;
const MOST = 390e3; // letters of settings; ../craft/run.js keeps only the end of what is longer, and the beginning would go unseen

const says = (e) => String(e || '').replace(/^(?:hint|warning): .*$/gm, '').trim();
/** What git says went wrong, for somebody who doesn't know git. */
function plainly(err) {
  const t = says(err), to = (re) => re.exec(t);
  if (to(/dubious ownership/)) return 'that folder belongs to another user of this PC, so git won’t touch it';
  if (to(/not a git repository/i)) return 'that folder isn’t kept with git yet';
  if (to(/index\.lock/)) return 'another program is using git there right now; try again in a moment';
  if (to(/Please tell me who you are|unable to auto-detect email|empty ident/i)) return 'git doesn’t know your name and email yet; tell me both and I’ll write them into its settings';
  if (to(/terminal prompts disabled|could not read (?:Username|Password)|Authentication failed|Permission denied \(publickey|403/i)) return 'the server wants you to sign in first; do it once in your terminal or in GitHub Desktop, then ask me again';
  if (to(/Could not resolve host|unable to access|Connection (?:timed out|refused)|Could not read from remote/i)) return 'I can’t reach the server it’s kept on';
  if (to(/\[rejected\]|non-fast-forward|fetch first|stale info/i)) return 'somebody has pushed something there that you don’t have yet; pull first';
  if (to(/protected branch|GH006/i)) return 'that branch is protected on the server; push another branch and open a pull request';
  if (to(/would be overwritten by (?:checkout|merge)/i)) return 'it would write over files that you have changed and not committed';
  if (to(/not something we can merge|unknown revision|bad revision|did not match any|pathspec|invalid reference/i)) return 'I can’t find that name there';
  if (to(/already exists/i)) return 'there is one with that name already';
  if (to(/not a valid (?:branch|tag|object) name|not a valid ref/i)) return 'that name isn’t allowed there';
  return (/(?:fatal|error): ([^\n]{3,200})/.exec(t)?.[1] || t.split('\n')[0].slice(0, 200) || 'git gave up without saying why').replace(/\.$/, '');
}

const stamp = (file) => { try { const s = fs.statSync(file); return `${s.mtimeMs}:${s.ctimeMs}:${s.size}`; } catch { return ''; } };
/** Where git keeps its things for this folder: mostly .git, but that can also be a file that names the place. */
function home(dir) {
  const at = path.join(dir, '.git');
  try { if (fs.statSync(at).isFile()) return path.resolve(dir, /^gitdir: (.+)$/m.exec(fs.readFileSync(at, 'utf8'))[1].trim()); } catch {}
  return at;
}
const strange = (dir) => Object.assign(new Error(`the git settings of ${path.basename(dir)} are not like any I know and could start a program or reach another computer, so I leave it alone`), { said: true });

const FAR = /^[ \t]*(?:gitdir: |(?:path|worktree)[ \t]*=[ \t]*"?|(?=[\\/]{2}))[\\/]{2}/im;
/** Whether what git keeps here sends it to another computer, to which Windows would sign in by itself. */
function away(dir) {
  if (/^[\\/]{2}/.test(dir)) return false; // the project is there itself, by the user's own choice
  const has = (file) => { try { return FAR.test(fs.readFileSync(file, 'utf8')); } catch { return false; } }, at = path.join(dir, '.git');
  if (has(at)) return true;
  const own = home(dir);
  return [path.join(own, 'config'), path.join(own, 'config.worktree'), path.join(own, 'objects', 'info', 'alternates'), path.join(own, 'commondir')].some(has);
}

class Git {
  /** @param finder of ../craft/find.js */
  constructor({ finder, start = run }) {
    Object.assign(this, { finder, start, guards: new Map(), inner: new Map() });
  }

  async file() {
    const found = await this.finder.where(PLACES);
    if (!found) throw Object.assign(new Error('Git isn’t on this PC. It’s free at git-scm.com.'), { said: true });
    return found.file;
  }

  async call(dir, args, { trusted = false, input, ms, signal, onLine, env } = {}, guard = []) {
    if (away(dir)) throw strange(dir);
    const still = trusted ? [] : ['-c', `core.hooksPath=${NOWHERE}`];
    const from = Object.fromEntries(DROPPED.map((k) => [k, undefined]));
    return this.start(await this.file(), ['--no-pager', '-c', 'core.fsmonitor=false', ...still, ...guard, '-c', 'core.quotePath=false', '-c', 'color.ui=false', '-c', 'log.showSignature=false', '-c', 'protocol.ext.allow=never', '-C', dir, ...args], {
      cwd: dir, input, signal, onLine, ms: ms || HERE_MS, calm: false, env: { ...from, ...ENV, ...env },
    });
  }

  /**
   * The project's own settings that would start a program, as { name: value }, with those of the projects inside it: git
   * looks into these as well, with their settings. Looked at again once something of it has changed.
   */
  async programs(dir, deep = 0) {
    const found = { ...(await this.own(dir)) };
    if (deep > 8) throw strange(dir);
    for (const at of await this.within(dir)) Object.assign(found, await this.programs(at, deep + 1));
    return found;
  }
  async own(dir) {
    const at = home(dir), now = stamp(path.join(at, 'config')), mark = `${now} ${stamp(path.join(at, 'config.worktree'))}`, had = this.guards.get(dir);
    if (had && now && had.mark === mark) return had.found;
    // Asking for the settings starts nothing, not even with a hostile project.
    const ask = (...how) => this.call(dir, ['config', ...how, '--list', '-z']);
    let { code, out } = await ask('--show-scope'), scoped = !code;
    if (code) ({ code, out } = await ask('--local', '--includes')); // git before 2.26
    if (out.length > MOST) throw strange(dir);
    const found = {}, parts = code ? [] : out.split('\0');
    let more = false; // a file that is taken in can change without this one
    for (let i = scoped ? 1 : 0; i < parts.length; i += scoped ? 2 : 1) {
      const [name, ...value] = parts[i].split('\n');
      if (scoped && !/^(?:local|worktree)$/.test(parts[i - 1])) continue;
      if (/^include(?:if)?\./i.test(name)) more = true;
      if (!PROGRAMS.test(name) || !value.join('\n')) continue;
      if (name.includes('=')) throw strange(dir); // -c would take it for another name, and not switch it off
      found[name] = value.join('\n');
    }
    this.guards.set(dir, { mark: more ? null : mark, found });
    return found;
  }
  /** The folders of other projects in this one, as its index names them. */
  async within(dir) {
    const now = stamp(path.join(home(dir), 'index')), had = this.inner.get(dir);
    if (!now) return [];
    if (had?.now === now) return had.all.filter((d) => fs.existsSync(path.join(d, '.git')));
    const all = [];
    let odd = false;
    await this.call(dir, ['ls-files', '--stage'], { onLine: (l, of) => { const m = of === 'out' && /^160000 \S+ \d\t(.+)$/.exec(l); if (m) m[1].startsWith('"') ? (odd = true) : all.push(path.join(dir, m[1])); } });
    if (odd) throw strange(dir);
    this.inner.set(dir, { now, all });
    return all.filter((d) => fs.existsSync(path.join(d, '.git')));
  }

  /** What a commit, push or switch would start here besides git: hooks and programs that the project names. */
  async starts(dir, hooks = []) {
    const { out } = await this.call(dir, ['rev-parse', '--git-path', 'hooks'], { trusted: true }).catch(() => ({ out: '' }));
    const at = path.resolve(dir, out.trim() || '.git/hooks'), there = hooks.filter((h) => { try { const s = fs.statSync(path.join(at, h)); return s.isFile() && (process.platform === 'win32' || s.mode & 0o111); } catch { return false; } });
    return { hooks: there, programs: Object.keys(await this.programs(dir)) };
  }

  /**
   * Only looks. @returns what it says; throws in plain words, unless `fine` lists the code that it ended with
   */
  async read(dir, args, how = {}) {
    const guard = Object.keys(await this.programs(dir)).flatMap((name) => ['-c', `${name}=`]);
    const r = await this.call(dir, args, { ...how, env: { GIT_ASKPASS: '', SSH_ASKPASS: '', ...how.env } }, guard);
    if (r.code && !how.fine?.includes(r.code)) throw Object.assign(new Error(plainly(r.err || r.out)), { said: true, git: says(r.err) });
    return how.whole ? r : r.out.replace(/\r?\n$/, '');
  }

  /**
   * Changes something. @param how trusted: the user has said yes to this, so their hooks run; cloud: it goes to a server
   */
  async write(dir, args, { trusted = false, cloud = false, ...how } = {}) {
    const guard = trusted ? [] : Object.keys(await this.programs(dir)).flatMap((name) => ['-c', `${name}=`]);
    const r = await this.call(dir, args, { trusted, ms: trusted || cloud ? CLOUD_MS * 2 : HERE_MS, ...how, env: { GIT_OPTIONAL_LOCKS: '1', ...how.env } }, guard);
    if (r.code && !how.fine?.includes(r.code)) throw Object.assign(new Error(plainly(r.err || r.out)), { said: true, git: `${says(r.err)}\n${r.out}`.trim(), code: r.code });
    return how.whole ? r : r.out.trim();
  }
}

module.exports = { Git, plainly, PLACES };
