'use strict';
// Watching it grow: a visible Blender that Bob has started himself, with a small script (live.py) in it. The script looks into one
// private folder of Bob's for the next source, checks it against the same allow-list as always and builds it before their eyes.
// It opens no port, and it takes nothing that does not carry the word which only this start knows.
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');

const FRESH_MS = 12e3, START_MS = 60e3, SHOW_MS = 3 * 60e3;
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms).unref?.());

class Live {
  /** @param kit(dir) puts the kit there and gives back its folder  @param start for tests */
  constructor({ kit, start = spawn, now = Date.now } = {}) { Object.assign(this, { kit, start, now, dir: '', word: '', n: 0, child: null }); }

  /** Whether that Blender is still there: it says so itself every other second, unless it is busy building. */
  get on() {
    if (!this.dir || !this.child || this.child.exitCode !== null) return false;
    try { return this.now() - fs.statSync(path.join(this.dir, 'alive')).mtimeMs < (this.busy ? SHOW_MS : FRESH_MS); } catch { return false; }
  }

  async open(file, { env } = {}) {
    this.leave();
    this.file = file;
    this.env = env;
    this.dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bob-blender-live-'));
    this.word = crypto.randomBytes(24).toString('hex');
    this.n = 0;
    const kit = await this.kit(this.dir), jobs = path.join(this.dir, 'jobs');
    await fsp.mkdir(jobs);
    await fsp.writeFile(path.join(this.dir, 'word'), this.word, { mode: 0o600 });
    this.child = this.start(file, ['--disable-autoexec', '--python', path.join(kit, 'live.py'), '--', this.dir], { env, detached: true, stdio: 'ignore', shell: false });
    this.child.on?.('error', () => { this.child = null; });
    this.child.unref?.();
    for (const from = this.now(); this.now() - from < START_MS; await later(400)) if (this.on) return;
    throw new Error('I couldn’t open Blender’s window beside it, so you’ll see it when it’s done.');
  }

  /** The window is theirs alone from now on: without its folder the script in it stops looking. */
  leave() {
    if (this.dir) fs.rmSync(this.dir, { recursive: true, force: true });
    Object.assign(this, { dir: '', child: null, busy: false });
  }

  /** Has the next version built there. If they have changed something in that window it stays as it is, and a new one opens. */
  async show(job, signal) {
    const r = await this.build(job, signal);
    if (!r.theirs) return r;
    await this.open(this.file, { env: this.env });
    return this.build(job, signal);
  }

  /** @returns { ok }, { theirs } or { error } */
  async build(job, signal) {
    const n = ++this.n, at = path.join(this.dir, 'jobs', `${n}.json`), answer = path.join(this.dir, 'jobs', `${n}.done`);
    await fsp.writeFile(`${at}.part`, JSON.stringify({ ...job, word: this.word }));
    await fsp.rename(`${at}.part`, at); // it never sees half a job
    this.busy = true;
    try {
      for (const from = this.now(); this.now() - from < SHOW_MS; await later(300)) {
        if (signal?.aborted || this.child?.exitCode !== null) return { error: 'closed' };
        try { return JSON.parse(await fsp.readFile(answer, 'utf8')); } catch {}
      }
      return { error: 'late' };
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { Live };
