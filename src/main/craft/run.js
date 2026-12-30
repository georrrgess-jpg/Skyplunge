'use strict';
// Runs another program for Bob, out of sight and without a shell: with a time limit, a way to stop it with all that it has
// started, and none of Bob's own secrets in its surroundings.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fence } = require('./fence');

const MOST = 400000; // letters kept of what it says
const A_TURN = 256 * 1024; // so much of what a program writes is read before the rest of Bob has a turn
const SECRET = /^(?:BOB_|OPENAI_|ANTHROPIC_|GEMINI_|GOOGLE_API|AWS_|AZURE_|GH_|GITHUB_|NPM_)|(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)$|(?:^|_)(?:KEYS?|TOKENS?|SECRETS?|PASS|PASSWORD|PAT|CREDENTIALS?|DSN)(?:_|$)|_UR[IL]$/i;
const SIGNED = /^[a-z][\w+.-]*:\/\/[^/\s]*:[^/\s]*@/i; // an address with a name and a password in it
const LOOK_MS = 500; // how often the size of the folder is looked at
const HERE = new Set(['PWD', 'OLDPWD']); // folders, not passwords

/** What a program may know of its surroundings. @param more { name: value } on top */
function surroundings(more = {}, from = process.env) {
  return { ...Object.fromEntries(Object.entries(from).filter(([k, v]) => !(SECRET.test(k) && !HERE.has(k.toUpperCase())) && !SIGNED.test(v) && k !== 'ELECTRON_RUN_AS_NODE' && k !== 'NODE_OPTIONS')), ...more };
}

/** Ends it together with what it has started itself. Only ever called for a child of ours. */
function end(child) {
  if (!child.pid) return;
  child.fence?.(); // on Windows
  // What it has left behind may still be there when it has gone itself.
  if (process.platform === 'win32') child.exitCode === null && execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { if (child.exitCode === null) child.kill('SIGKILL'); }
}

/** The bytes in a folder with all below it. Links are not followed. */
async function sizeOf(dir) {
  let sum = 0;
  for (const e of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const at = path.join(dir, e.name);
    sum += e.isDirectory() ? await sizeOf(at) : (await fs.promises.lstat(at).catch(() => null))?.size || 0;
  }
  return sum;
}

/**
 * @param file the program  @param args as a list, never one line for a shell
 * @param o { cwd, signal, ms, quiet: so many ms without a word count as hanging, env, input, onLine(line, 'out' | 'err'), calm: leave the processor to others,
 *   room: so many bytes may be in cwd before it is ended, so that it cannot fill the disk }
 * @returns { code, out, err, ms }. Rejects when it cannot start, when it is stopped ("stopped") or takes too long (late: true)
 */
function run(file, args = [], { cwd, signal, ms = 120000, quiet = 0, env = {}, input, onLine, calm = true, room = 0 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    const from = Date.now(), said = { out: '', err: '' }, rest = { out: '', err: '' };
    let child, over = false, left = ms, silent = quiet || Infinity, watch = null;
    const finish = (e, code) => {
      if (over) return;
      over = true;
      clearInterval(timer);
      clearTimeout(watch);
      signal?.removeEventListener('abort', stop);
      if (e) return reject(Object.assign(e, { out: said.out, err: said.err }));
      try { for (const of of ['out', 'err']) if (rest[of]) onLine?.(rest[of], of); } catch (x) { return reject(x); }
      resolve({ code, ...said, ms: Date.now() - from });
    };
    const give = (why, more) => { end(child); finish(Object.assign(new Error(why), more)); };
    const stop = () => give('stopped');
    // Counted in small steps and not by the clock: while the PC slept the program could do nothing either.
    const pace = Math.max(5, Math.min(1000, ms / 10, quiet ? quiet / 10 : 1000)), timer = setInterval(() => {
      if ((left -= pace) <= 0) give('It took too long, so I stopped it.', { late: true });
      else if ((silent -= pace) <= 0) give('It stopped answering, so I ended it.', { late: true });
    }, pace);
    const heard = () => { if (quiet) silent = quiet; };
    try {
      child = spawn(file, args, { cwd, env: surroundings(env), windowsHide: true, detached: process.platform !== 'win32', shell: false, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    } catch (e) {
      return finish(e);
    }
    child.fence = fence(child.pid);
    signal?.addEventListener('abort', stop, { once: true });
    const measured = async () => {
      const size = await sizeOf(cwd);
      if (size > room) give('It wrote too much, so I stopped it.', { late: true });
      else if (!over) watch = setTimeout(measured, LOOK_MS);
    };
    if (room && cwd) watch = setTimeout(measured, LOOK_MS);
    child.on('error', (e) => finish(e));
    // What it leaves running has nobody any more who watches the time, the disk or the user's stop.
    child.on('close', (code) => (end(child), finish(null, code)));
    if (calm && child.pid) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    for (const of of ['out', 'err']) {
      const stream = of === 'out' ? child.stdout : child.stderr;
      let turn = 0;
      stream.setEncoding('utf8');
      stream.on('data', (text) => {
        heard();
        // Windows goes on reading as long as there is something, so one that writes without end would let nothing else of Bob have a turn.
        if ((turn += text.length) > A_TURN && !stream.isPaused()) {
          stream.pause();
          setImmediate(() => { turn = 0; stream.resume(); });
        }
        said[of] = (said[of] + text).slice(-MOST);
        if (!onLine) return;
        const lines = (rest[of] + text).split(/\r\n|[\r\n]/);
        rest[of] = lines.pop().slice(-20000);
        try { for (const line of lines) if (line && !over) onLine(line, of); } catch (e) { give(e.message); }
      });
    }
    if (input !== undefined) {
      child.stdin.on('error', () => {}); // it may have ended without reading
      child.stdin.end(input);
    }
  });
}

module.exports = { run, end, surroundings };
