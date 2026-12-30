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
const PROGRAMS = /^(?:filter\..+\.(?:clean|smudge|process)|merge\..+\.driver|core\.(?:sshcommand|gitproxy|askpass|alternaterefscommand)|gpg\.(?:.+\.)?program|credential\.(?:.+\.)?helper|remote\..+\.(?:uploadpack|receivepack|vcs))$/i;
const CLOUD_MS = 120e3, HERE_MS = 30e3;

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

class Git {
  /** @param finder of ../craft/find.js */
  constructor({ finder, start = run }) {
    Object.assign(this, { finder, start, guards: new Map() });
  }

  async file() {
    const found = await this.finder.where(PLACES);
    if (!found) throw Object.assign(new Error('Git isn’t on this PC. It’s free at git-scm.com.'), { said: true });
    return found.file;
  }

  async call(dir, args, { trusted = false, input, ms, signal, onLine, env } = {}, guard = []) {
    const still = trusted ? [] : ['-c', `core.hooksPath=${NOWHERE}`];
    const from = Object.fromEntries(DROPPED.map((k) => [k, undefined]));
    return this.start(await this.file(), ['--no-pager', '-c', 'core.fsmonitor=false', ...still, ...guard, '-c', 'core.quotePath=false', '-c', 'color.ui=false', '-c', 'log.showSignature=false', '-c', 'protocol.ext.allow=never', '-C', dir, ...args], {
      cwd: dir, input, signal, onLine, ms: ms || HERE_MS, calm: false, env: { ...from, ...ENV, ...env },
    });
  }

  /** The project's own settings that would start a program, as { name: value }. Looked at again once its settings have changed. */
  async programs(dir) {
    const file = path.join(dir, '.git', 'config'), stamp = (() => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } })(), had = this.guards.get(dir);
    if (had && stamp && had.stamp === stamp) return had.found;
    // Asking for the settings starts nothing, not even with a hostile project.
    const { code, out } = await this.call(dir, ['config', '--show-scope', '--list', '-z']).catch((e) => { if (e.code === 'ENOENT' || e.said) throw e; return { code: 1, out: '' }; });
    const found = {}, parts = code ? [] : out.split('\0');
    for (let i = 0; i + 1 < parts.length; i += 2) {
      const [name, ...value] = parts[i + 1].split('\n');
      if (/^(?:local|worktree)$/.test(parts[i]) && PROGRAMS.test(name) && value.join('\n')) found[name] = value.join('\n');
    }
    this.guards.set(dir, { stamp, found });
    return found;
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
