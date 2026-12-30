'use strict';
// Runs another program for Bob, out of sight and without a shell: with a time limit, a way to stop it with all that it has
// started, and none of Bob's own secrets in its surroundings.
const { spawn, execFile } = require('child_process');
const os = require('os');

const MOST = 400000; // letters kept of what it says
const SECRET = /^(?:BOB_|OPENAI_|ANTHROPIC_|GEMINI_|GOOGLE_API|AWS_|AZURE_|GH_|GITHUB_|NPM_)|(?:KEY|TOKEN|SECRET|PASSWORD)$/i;

/** What a program may know of its surroundings. @param more { name: value } on top */
function surroundings(more = {}, from = process.env) {
  return { ...Object.fromEntries(Object.entries(from).filter(([k]) => !SECRET.test(k) && k !== 'ELECTRON_RUN_AS_NODE' && k !== 'NODE_OPTIONS')), ...more };
}

/** Ends it together with what it has started itself. Only ever called for a child of ours. */
function end(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === 'win32') execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
}

/**
 * @param file the program  @param args as a list, never one line for a shell
 * @param o { cwd, signal, ms, quiet: so many ms without a word count as hanging, env, input, onLine(line, 'out' | 'err'), calm: leave the processor to others }
 * @returns { code, out, err, ms }. Rejects when it cannot start, when it is stopped ("stopped") or takes too long (late: true)
 */
function run(file, args = [], { cwd, signal, ms = 120000, quiet = 0, env = {}, input, onLine, calm = true } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    const from = Date.now(), said = { out: '', err: '' }, rest = { out: '', err: '' };
    let child, over = false, still = null;
    const finish = (e, code) => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      clearTimeout(still);
      signal?.removeEventListener('abort', stop);
      if (e) return reject(Object.assign(e, { out: said.out, err: said.err }));
      for (const of of ['out', 'err']) if (rest[of]) onLine?.(rest[of], of);
      resolve({ code, ...said, ms: Date.now() - from });
    };
    const give = (why, more) => { end(child); finish(Object.assign(new Error(why), more)); };
    const stop = () => give('stopped');
    const timer = setTimeout(() => give('It took too long, so I stopped it.', { late: true }), ms);
    const heard = () => { if (quiet) clearTimeout(still), (still = setTimeout(() => give('It stopped answering, so I ended it.', { late: true }), quiet)); };
    try {
      child = spawn(file, args, { cwd, env: surroundings(env), windowsHide: true, detached: process.platform !== 'win32', shell: false, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    } catch (e) {
      return finish(e);
    }
    signal?.addEventListener('abort', stop, { once: true });
    heard();
    child.on('error', (e) => finish(e));
    child.on('close', (code) => finish(null, code));
    if (calm && child.pid) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    for (const of of ['out', 'err']) {
      const stream = of === 'out' ? child.stdout : child.stderr;
      stream.setEncoding('utf8');
      stream.on('data', (text) => {
        heard();
        said[of] = (said[of] + text).slice(-MOST);
        if (!onLine) return;
        const lines = (rest[of] + text).split(/\r\n|[\r\n]/);
        rest[of] = lines.pop().slice(-20000);
        for (const line of lines) if (line) onLine(line, of);
      });
    }
    if (input !== undefined) {
      child.stdin.on('error', () => {}); // it may have ended without reading
      child.stdin.end(input);
    }
  });
}

module.exports = { run, end, surroundings };
