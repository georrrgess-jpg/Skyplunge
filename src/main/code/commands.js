'use strict';
// Runs a project's own tests, build or start, without a shell of ours. npm on Windows is a .cmd, which would need one, so its
// program is given to node directly. What the script itself starts is npm's doing, and the user has seen its text and said yes.
const fs = require('fs');
const path = require('path');
const { explain } = require('./trace');

const isWin = process.platform === 'win32', MS = 10 * 60e3;
const FIND = {
  node: { exe: ['node.exe'], places: ['%ProgramFiles%\\nodejs\\node.exe', '%LOCALAPPDATA%\\Programs\\nodejs\\node.exe', '%NVM_SYMLINK%\\node.exe', '%LOCALAPPDATA%\\Volta\\bin\\node.exe'], path: ['node'], linux: [] },
  python: { exe: [], places: ['%LOCALAPPDATA%\\Programs\\Python\\Python*\\python.exe', '%ProgramFiles%\\Python*\\python.exe', '%SystemRoot%\\py.exe'], path: ['python3', 'python'], linux: [] },
  cargo: { places: ['%USERPROFILE%\\.cargo\\bin\\cargo.exe'], path: ['cargo'] }, go: { places: ['%ProgramFiles%\\Go\\bin\\go.exe'], path: ['go'] }, dotnet: { places: ['%ProgramFiles%\\dotnet\\dotnet.exe'], path: ['dotnet'] },
  java: { places: ['%JAVA_HOME%\\bin\\java.exe', '%ProgramFiles%\\Eclipse Adoptium\\*\\bin\\java.exe', '%ProgramFiles%\\Java\\*\\bin\\java.exe'], path: ['java'] }, php: { places: [], path: ['php'] }, make: { places: ['%ProgramData%\\chocolatey\\bin\\make.exe', '%ProgramFiles(x86)%\\GnuWin32\\bin\\make.exe'], path: ['make'] },
};
const NAMES = { node: 'Node.js', python: 'Python', cargo: 'Rust', go: 'Go', dotnet: '.NET', java: 'Java', php: 'PHP', make: 'Make' };
const said = (t) => Object.assign(new Error(t), { said: true });
const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };

class Commands {
  constructor({ finder, start }) { Object.assign(this, { finder, start }); }

  async where(name) {
    const found = await this.finder.where({ key: name, find: FIND[name] });
    if (!found) throw said(`${NAMES[name]} isn’t on this PC, and this project needs it`);
    return found.file;
  }
  /** The same, but '' when it is not there. */
  has(name) { return this.where(name).catch(() => ''); }

  /** npm's own program file, beside the node that belongs to it. */
  async npm() {
    const node = await this.where('node'), real = (() => { try { return fs.realpathSync(node); } catch { return node; } })();
    const cli = [path.join(path.dirname(node), 'node_modules/npm/bin/npm-cli.js'), path.join(path.dirname(real), '../lib/node_modules/npm/bin/npm-cli.js'), path.join(path.dirname(real), 'node_modules/npm/bin/npm-cli.js'), ...(process.env.APPDATA ? [path.join(process.env.APPDATA, 'npm/node_modules/npm/bin/npm-cli.js')] : []), '/usr/share/nodejs/npm/bin/npm-cli.js'].find(isFile);
    if (!cli) throw said('npm isn’t on this PC, and this project needs it');
    return { node, cli };
  }

  /** @returns { file, args } for a command of ./read.js. @param only a test file of the project, already looked at */
  async program(dir, cmd, only = '') {
    if (cmd.kind === 'npm') { const { node, cli } = await this.npm(); return { file: node, args: [cli, '--silent', ...cmd.args, ...(only ? ['--', only] : [])], bin: path.dirname(node) }; }
    if (cmd.kind === 'python') { const own = [path.join(dir, '.venv', isWin ? 'Scripts/python.exe' : 'bin/python'), path.join(dir, 'venv', isWin ? 'Scripts/python.exe' : 'bin/python')].find(isFile); return { file: own || await this.where('python'), args: [...cmd.args, ...(only ? [only] : [])] }; }
    if (cmd.kind === 'gradle') return { file: await this.where('java'), args: ['-cp', 'gradle/wrapper/gradle-wrapper.jar', 'org.gradle.wrapper.GradleWrapperMain', '--console=plain', ...cmd.args] };
    if (cmd.kind === 'mvn') { if (isWin) throw said('Maven can only be started from a terminal on Windows. Run “mvn test” there and show me what it says'); return { file: 'mvn', args: cmd.args }; }
    return { file: await this.where(cmd.kind), args: [...cmd.args, ...(only && cmd.kind === 'node' ? [only] : [])] };
  }

  /**
   * @param at another folder with the same project in it, see ./hunt.js
   * @returns { ok, code, text, ms, …explain }. A run that takes too long counts as failed, and says so.
   */
  async run(dir, cmd, { signal, only = '', files = [], onLine, ms = MS, at = dir } = {}) {
    const { file, args, bin } = await this.program(dir, cmd, only);
    // The tools that watch for changes would never end; CI tells them not to.
    const env = { CI: '1', NO_COLOR: '1', FORCE_COLOR: '0', PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1', NODE_TEST_CONTEXT: undefined, ...(bin ? { PATH: `${bin}${path.delimiter}${process.env.PATH || ''}` } : {}) };
    let r;
    try {
      r = await this.start(file, args, { cwd: at, signal, ms, env, onLine });
    } catch (e) {
      if (!e.late) throw e;
      return { ok: false, late: true, code: null, ...explain(`${e.out}\n${e.err}`, { files, dir: at }), message: `it didn’t end within ${Math.round(ms / 60e3)} minutes, so I stopped it` };
    }
    return { ok: r.code === 0, code: r.code, ms: r.ms, ...explain(`${r.out}\n${r.err}`, { files, dir: at }) };
  }
}

module.exports = { Commands };
