'use strict';
// Lets Bob work in Audacity from the inside, through its own documented way for scripts (mod-script-pipe): clean a voice,
// cut it, put music under it and bring it to the right loudness. What goes in is a fixed list of steps with checked numbers,
// never commands from elsewhere, and it happens to a copy in a window that has nothing of the user's in it.
//
// What is known of the versions, tried for real:
//   3.4 to 3.7  the module comes with it, but is off until it is switched on in audacity.cfg while Audacity is closed.
//   4           has no module and no macros any more. It can't be steered.
//   A command is one line of at most 1023 bytes. A wrong value for a choice opens a window in Audacity and everything waits.
//   “Get Noise Profile” has no command. But the first NoiseReduction after a start always takes the profile, and each one
//   after that uses it. So each noise profile needs a fresh start, and the settings are read from the preferences then.
const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { surroundings, end } = require('../run');
const { onPath, matching } = require('../find');
const safe = require('../../safe-file');

const isWin = process.platform === 'win32';
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const fault = (why, more = {}) => Object.assign(new Error(why), more);
const stopped = (signal) => { if (signal?.aborted) throw new Error('stopped'); };

const places = {
  exe: ['Audacity.exe'],
  places: ['%ProgramFiles%\\Audacity\\Audacity.exe', '%ProgramFiles(x86)%\\Audacity\\Audacity.exe', '%LOCALAPPDATA%\\Programs\\Audacity\\Audacity.exe', '%LOCALAPPDATA%\\Audacity\\Audacity.exe', '%ProgramFiles%\\Audacity*\\Audacity.exe', '%LOCALAPPDATA%\\Microsoft\\WinGet\\Packages\\Audacity.Audacity*\\Audacity.exe', '%USERPROFILE%\\scoop\\apps\\audacity\\current\\Audacity.exe'],
  path: ['audacity'],
  linux: ['/usr/bin/audacity', '/usr/local/bin/audacity'],
};

const QUESTION = 'To work in Audacity I have to switch on its own connection for scripts. After that, other programs on this PC could steer Audacity too while it’s open. You can switch it off again at any time. Shall I?';
const SAYS = {
  none: 'This version of Audacity can’t be steered by other programs. Audacity 3 can.',
  module: 'Audacity’s connection for scripts isn’t switched on yet.',
  closed: 'Audacity is open, but I can’t reach it. Please close it once, then ask me again.',
  running: 'Please close Audacity first. It would write over that setting.',
  yours: 'Audacity has a project of yours open. I don’t want to change it, so please save and close it, then ask me again.',
  other: 'Another project was opened in Audacity while I was working, so I stopped before I changed the wrong one.',
  asks: 'Audacity is waiting for an answer in a window. Please have a look at it, then ask me again.',
  first: 'Audacity shows a window of its own first, about news or updates. Please answer it, then ask me again.',
  rescue: 'Audacity wasn’t closed properly last time and wants to ask you about an unsaved project. Please open it once and answer that, then ask me again.',
  gone: 'Audacity closed while I was working in it.',
};

/* ---- The switch in audacity.cfg ---- */

const MODULE = 'mod-script-pipe';
const theExe = () => { for (const p of isWin ? places.places : places.linux) { const f = matching(p)[0]; if (f) return f; } return onPath('audacity'); };

/** Where this Audacity keeps its settings. A portable one has them beside it. */
function cfgOf(exe = theExe()) {
  const own = exe && path.join(path.dirname(exe), 'Portable Settings');
  if (own && fs.existsSync(own)) return path.join(own, 'audacity.cfg');
  if (isWin) return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'audacity', 'audacity.cfg');
  const old = path.join(os.homedir(), '.audacity-data', 'audacity.cfg');
  return isFile(old) ? old : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'audacity', 'audacity.cfg');
}

const escaped = (s) => s.replace(/\\/g, '\\\\'); // as Audacity itself writes a path there
const plain = (s) => s.replace(/^"(.*)"$/, '$1').replace(/\\\\/g, '\\');
const section = (lines, name) => { const at = lines.findIndex((l) => l.trim() === `[${name}]`); if (at < 0) return null; let end = at + 1; while (end < lines.length && !/^\[/.test(lines[end])) end++; return { at, end }; };
function valueOf(lines, name, key) {
  const s = section(lines, name);
  const line = s && lines.slice(s.at + 1, s.end).find((l) => l.toLowerCase().startsWith(`${key}=`));
  return line === undefined || line === null ? null : line.slice(key.length + 1).trim();
}
function put(lines, name, key, value) {
  let s = section(lines, name);
  if (!s) { while (lines.length && !lines.at(-1)) lines.pop(); lines.push(`[${name}]`, ''); s = section(lines, name); s.end = s.at + 1; }
  const i = lines.findIndex((l, n) => n > s.at && n < s.end && l.toLowerCase().startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else lines.splice(s.end, 0, `${key}=${value}`);
}
const settings = (cfg) => { try { return fs.readFileSync(cfg, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return ''; throw e; } };

/** The file of the module that belongs to this Audacity, or '' when it has none. */
function moduleFile(exe, lines = []) {
  const name = `${MODULE}${isWin ? '.dll' : '.so'}`, dir = exe && path.dirname(exe);
  let real = '';
  try { real = exe && path.dirname(fs.realpathSync(exe)); } catch {}
  const beside = [dir, real].filter(Boolean).flatMap((d) => [path.join(d, 'modules', name), path.join(d, '..', 'lib', 'audacity', 'modules', name), path.join(d, '..', 'lib64', 'audacity', 'modules', name)]);
  const there = beside.find(isFile);
  if (there) return path.resolve(there);
  const noted = plain(valueOf(lines, 'ModulePath', MODULE) || '');
  return !exe && noted && isFile(noted) ? noted : '';
}
/** As Audacity writes the time of a file: local, without a zone. A module with another time counts as a new one, which stays off. */
const timeOf = (file) => { const d = new Date(Math.floor(fs.statSync(file).mtimeMs / 1000) * 1000), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`; };

/** @returns 'on', 'off' (somebody switched it off), 'new' (never switched on, or Audacity was updated since) or 'none' (cannot be steered) */
function moduleOn({ exe = theExe(), cfg = cfgOf(exe), module } = {}) {
  const lines = settings(cfg).split(/\r?\n/), file = module || moduleFile(exe, lines);
  if (!file) return 'none';
  const is = valueOf(lines, 'Module', MODULE);
  if (is === '0') return 'off';
  return is === '1' && path.resolve(plain(valueOf(lines, 'ModulePath', MODULE) || '')) === path.resolve(file) && valueOf(lines, 'ModuleDateTime', MODULE) === timeOf(file) ? 'on' : 'new';
}

/** Whether Audacity runs, no matter who started it. */
const runs = () => new Promise((resolve) => (isWin
  ? execFile('tasklist.exe', ['/FI', 'IMAGENAME eq Audacity.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 8000 }, (_e, out = '') => resolve(/audacity\.exe/i.test(out)))
  : execFile('pgrep', ['-x', 'audacity'], { timeout: 8000 }, (_e, out = '') => resolve(!!out.trim()))));

async function write({ cfg, change, running = runs }) {
  if (await running()) throw fault(SAYS.running, { running: true }); // it writes its settings when it closes
  const text = settings(cfg), eol = /\r\n/.test(text) || (!text && isWin) ? '\r\n' : '\n', lines = text.split(/\r?\n/);
  change(lines);
  fs.mkdirSync(path.dirname(cfg), { recursive: true });
  if (text && !fs.existsSync(`${cfg}.before-bob`)) fs.copyFileSync(cfg, `${cfg}.before-bob`);
  if (lines.at(-1)) lines.push('');
  safe.writeSync(cfg, lines.join(eol));
}

/** Switches the connection on for the next start. Whoever calls this has asked the user the QUESTION before. */
async function switchOn({ exe = theExe(), cfg = cfgOf(exe), module, running } = {}) {
  const file = module || moduleFile(exe, settings(cfg).split(/\r?\n/));
  if (!file) throw fault(SAYS.none, { none: true });
  if (moduleOn({ exe, cfg, module: file }) === 'on') return 'on';
  await write({ cfg, running, change: (lines) => { put(lines, 'Module', MODULE, '1'); put(lines, 'ModulePath', MODULE, escaped(file)); put(lines, 'ModuleDateTime', MODULE, timeOf(file)); } });
  return moduleOn({ exe, cfg, module: file });
}
async function switchOff({ exe = theExe(), cfg = cfgOf(exe), running } = {}) {
  if (valueOf(settings(cfg).split(/\r?\n/), 'Module', MODULE) !== '1') return 'off';
  await write({ cfg, running, change: (lines) => put(lines, 'Module', MODULE, '0') });
  return 'off';
}
/** The projects that are open, or were when it crashed. */
const projects = (cfg) => { const lines = settings(cfg).split(/\r?\n/), s = section(lines, 'ActiveProjects'); return s ? lines.slice(s.at + 1, s.end).map((l) => plain(/^\d+=(.*)$/.exec(l)?.[1]?.trim() || '')).filter((f) => f && isFile(f)) : []; };

/* ---- The pipe ---- */

const uid = process.getuid?.() ?? 0;
const PIPES = isWin ? { to: '\\\\.\\pipe\\ToSrvPipe', from: '\\\\.\\pipe\\FromSrvPipe' } : { to: `/tmp/audacity_script_pipe.to.${uid}`, from: `/tmp/audacity_script_pipe.from.${uid}` };
const DONE = /(?:^|\n)BatchCommand finished: (OK|Failed!)[ \t\r]*(?:\n|$)/;
const LONGEST = 1000; // bytes of a command. Audacity takes 1023, and what is longer would be cut in two

/** The two ends of the connection as streams. */
async function join({ to, from }) {
  if (!isWin) {
    const out = fs.openSync(to, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); // fails at once when nobody reads, such as after a crash
    const back = await new Promise((resolve, reject) => fs.open(from, 'r', (e, fd) => (e ? (fs.closeSync(out), reject(e)) : resolve(fd))));
    return { writer: new net.Socket({ fd: out, readable: false, writable: true }), reader: new net.Socket({ fd: back, readable: true, writable: false }) };
  }
  const one = (name) => new Promise((resolve, reject) => { const s = net.connect(name); s.once('connect', () => { s.off('error', reject); resolve(s); }); s.once('error', reject); });
  const writer = await one(to);
  try { return { writer, reader: await one(from) }; } catch (e) { writer.destroy(); throw e; }
}

class Pipe {
  /** @param end what a command ends with: on Windows as in Audacity's own pipe_test.py  @param streams { writer, reader } for tests */
  constructor({ names = PIPES, end = isWin ? '\r\n\0' : '\n', streams = null } = {}) {
    Object.assign(this, { names, end, streams, text: '', open: false, ours: false, known: null, wake: null, stuck: false });
    this.line = Promise.resolve();
  }

  /** Connects once. Rejects when there is no Audacity that listens. */
  async connect() {
    const { writer, reader } = this.streams || await join(this.names);
    Object.assign(this, { writer, reader, open: true, text: '', stuck: false, line: Promise.resolve() });
    reader.setEncoding('utf8');
    reader.on('data', (d) => { this.text += d; this.wake?.(); });
    for (const s of [writer, reader]) { s.on('error', () => this.close()); s.on('close', () => this.close()); }
    reader.on('end', () => this.close());
    return this;
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.writer.destroy();
    this.reader.destroy();
    this.wake?.();
  }

  /**
   * One command, after those before it. @returns what Audacity says to it, without the last line
   * Rejects with { failed: true } when it says that it failed, { late: true } when it takes too long. Whoever stops waiting
   * leaves the answer to the connection: the next command only goes out when Audacity is through with this one.
   */
  say(command, { ms = 60000, signal } = {}) {
    if (/[\0-\x1f\x7f]/.test(command) || Buffer.byteLength(command) > LONGEST) return Promise.reject(fault('That is not a command I can send to Audacity.'));
    return new Promise((resolve, reject) => {
      let timer = null;
      const off = () => reject(new Error('stopped')), over = () => { clearTimeout(timer); signal?.removeEventListener('abort', off); };
      if (signal?.aborted) return off();
      signal?.addEventListener('abort', off, { once: true });
      const late = () => reject(fault(SAYS.asks, { late: true }));
      if (this.stuck) timer = setTimeout(late, Math.min(ms, 8000)); // the one before has not come back yet
      this.line = this.line.then(async () => {
        if (signal?.aborted) return;
        clearTimeout(timer);
        timer = setTimeout(() => { this.stuck = true; late(); }, ms);
        resolve(await this.#say(command));
        this.stuck = false;
      }).catch(reject).finally(over);
    });
  }
  async #say(command) {
    if (!this.open) throw fault(SAYS.gone, { gone: true });
    this.text = '';
    this.writer.write(command + this.end);
    for (let done; ;) {
      if ((done = DONE.exec(this.text))) {
        const said = this.text.slice(0, done.index).trim();
        this.stuck = false;
        if (done[1] !== 'OK') throw fault(`Audacity couldn’t do “${command.split(':')[0]}”${said ? `: ${said.slice(0, 300)}` : '.'}`, { failed: true, said });
        return said;
      }
      if (!this.open) throw fault(SAYS.gone, { gone: true });
      await new Promise((resolve) => (this.wake = resolve));
    }
  }

  /** Whether it answers by now. Before the first window is there, the answer is only an empty line. */
  async ready(ms = 1500) {
    const until = Date.now() + ms;
    while (this.open && Date.now() < until) {
      try { await this.tracks(700); return true; } catch (e) { if (!e.late) throw e; }
      if (this.text.trim() || !this.text) continue; // it is busy, not deaf
      this.wake?.(this.text = 'BatchCommand finished: OK'); // that empty line was all
    }
    return false;
  }
  async json(command, o) {
    const said = await this.say(command, o);
    // On Windows it leaves the backslashes of paths as they are, which isn't JSON.
    for (const text of [said, said.replace(/\\(?!")/g, '\\\\')]) try { return JSON.parse(text); } catch {}
    throw fault('I couldn’t read what Audacity answered.', { said: said.slice(0, 300) });
  }
  tracks(ms = 20000) { return this.json('GetInfo: Type=Tracks Format=JSON', { ms }); }
  /** The commands of this version with the names of their values: Map of id -> [{ key, enum }] */
  async commands() { return (this.known ||= new Map((await this.json('GetInfo: Type=Commands Format=JSON')).map((c) => [c.id, c.params || []]))); }
}

/* ---- Starting it ---- */

const START_MS = 60000;
async function reach(pipe, ms, signal, alive = () => true) {
  const until = Date.now() + ms;
  let last = null;
  while (Date.now() < until && alive()) {
    stopped(signal);
    try { await pipe.connect(); if (await pipe.ready(Math.min(4000, until - Date.now()))) return true; } catch (e) { last = e; if (e.message === 'stopped') throw e; }
    pipe.close();
    await nap(250);
  }
  return last && false;
}

/**
 * The connection to an Audacity that has nothing of the user's in it. A running one is used when it is empty; otherwise it is started.
 * @param o { file: Audacity's program, cfg, signal, ask(question) => boolean: asked before the connection is switched on }
 * @returns a Pipe with { ours: Bob started it, file, cfg, quit() }
 * Errors carry what is the matter: none, module, running, yours, rescue, asks
 */
async function open({ file = theExe(), cfg = cfgOf(file), signal, ask, ms = START_MS, running = runs, names } = {}) {
  if (!file) throw fault('Audacity isn’t on this PC. It’s free at audacityteam.org.', { missing: true });
  const pipe = Object.assign(new Pipe({ names }), { file, cfg });
  pipe.quit = () => quit(pipe);
  const was = await running();
  if (was) {
    if (!(await reach(pipe, 6000, signal))) throw fault(moduleOn({ exe: file, cfg }) === 'none' ? SAYS.none : SAYS.closed, { running: true });
    const there = await pipe.tracks(), all = projects(cfg);
    // Commands go to whichever window was used last, and that can't be told from outside. So only one that is empty and alone will do.
    if (there.length || all.length > 1 || all.some((f) => !/unsaved$/i.test(f))) { pipe.close(); throw fault(SAYS.yours, { yours: true }); }
    return pipe;
  }
  const is = moduleOn({ exe: file, cfg });
  if (is === 'none') throw fault(SAYS.none, { none: true });
  if (is !== 'on') {
    if (!ask || !(await ask(QUESTION))) throw fault(SAYS.module, { module: is });
    if ((await switchOn({ exe: file, cfg, running })) !== 'on') throw fault(SAYS.module, { module: is });
  }
  if (projects(cfg).length) throw fault(SAYS.rescue, { rescue: true });
  stopped(signal);
  let there = true;
  const child = spawn(file, [], { env: surroundings(), detached: true, stdio: 'ignore', shell: false, cwd: os.homedir() }); // started from /usr/bin its Nyquist effects fail
  child.on('error', () => (there = false));
  child.on('exit', () => (there = false));
  child.unref(); // it may stay open when Bob ends
  if (!(await reach(pipe, ms, signal, () => there))) throw there ? fault(SAYS.asks, { asks: true }) : fault('Audacity didn’t start.');
  Object.assign(pipe, { ours: true, child });
  return pipe;
}

const READY = 'bob-ready';
/**
 * Waits until Audacity can open and save files. While its first window is open, about updates or news, it answers commands already but
 * knows no kind of file yet, and an import would only open one window more. What that window asks is the user's to answer. Saving a tenth of
 * a second of its own tells how it stands, without a window.
 */
async function awake(pipe, dir, { signal, step, ms = 90000 }) {
  if (pipe.awake) return;
  const until = Date.now() + ms, say = (c) => pipe.say(c, { signal, ms: 20000 });
  await say('NewMonoTrack:');
  await say(`SetTrackStatus: Name="${READY}"`);
  await say(span(0, 0.1));
  await say('Chirp: StartFreq=440 EndFreq=440 StartAmp=0.1 EndAmp=0.1');
  for (let told = false; !pipe.awake; told = true) {
    try { await say(`Export2: Filename=${quoted(path.join(dir, `${READY}.wav`))} NumChannels=1`); pipe.awake = true; } catch (e) {
      if (!e.failed) throw e;
      if (Date.now() > until) break;
      if (!told) step('Audacity shows a window of its own. Please answer it there, then I go on');
      await nap(1000);
      stopped(signal);
    }
  }
  const there = await pipe.tracks();
  if (there.some((t) => t.name !== READY)) throw fault(SAYS.other, { yours: true });
  await say('SelectAll:');
  await say('RemoveTracks:');
  if (!pipe.awake) throw fault(SAYS.first, { asks: true });
}

/** Closes an Audacity that Bob has started. It would ask whether to save, so what is left in it is saved into nowhere first. */
async function quit(pipe) {
  if (!pipe.ours || !pipe.open) return pipe.close();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-audacity-')), name = (f) => quoted(path.join(dir, f));
  try {
    if (pipe.used) {
      if (!(await pipe.tracks()).some((t) => t.kind === 'wave')) { fs.writeFileSync(path.join(dir, 'end.wav'), silent()); await pipe.say(`Import2: Filename=${name('end.wav')}`); }
      await pipe.say(`SaveProject2: Filename=${name('end.aup3')} AddToHistory=0`);
    }
    await pipe.say('Exit:', { ms: 8000 }).catch((e) => { if (!e.gone && !e.late) throw e; }); // it is mostly gone before it could answer
    pipe.close(); // as long as somebody listens, it doesn’t end
    const over = async (n) => { for (let i = 0; i < n && await runs(); i++) await nap(150); return !(await runs()); };
    // On Windows version 3.7 closes its window and then stays, unseen, and a new one could not start. It is our own child,
    // so it is ended, but only when no project is open in it any more.
    if (!(await over(25)) && !projects(pipe.cfg).length) { pipe.ended = true; end(pipe.child); await over(40); }
  } finally {
    pipe.close();
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

/* ---- WAV files: reading what came out, and one that carries the tags ---- */

/** Where the sound in a WAV file is. null when it isn't one that can be read here. */
async function wav(file) {
  const f = await fs.promises.open(file, 'r');
  try {
    const size = (await f.stat()).size, b = Buffer.alloc(40), read = async (at, n) => (await f.read(b, 0, n, at)).bytesRead === n;
    if (!(await read(0, 12)) || !/^RIFF|^RF64/.test(b.toString('latin1', 0, 4)) || b.toString('latin1', 8, 12) !== 'WAVE') return null;
    let is = null;
    for (let at = 12; at + 8 <= size;) {
      if (!(await read(at, 8))) return null;
      const id = b.toString('latin1', 0, 4), n = b.readUInt32LE(4);
      if (id === 'fmt ') { const m = Math.min(n, 40); if (m < 16 || !(await read(at + 8, m))) return null; const tag = b.readUInt16LE(0); is = { format: tag === 0xfffe && m >= 26 ? b.readUInt16LE(24) : tag, channels: b.readUInt16LE(2), rate: b.readUInt32LE(4), bits: b.readUInt16LE(14) }; }
      if (id === 'data') { if (!is || ![1, 3].includes(is.format) || ![16, 24, 32].includes(is.bits) || !is.channels || !is.rate) return null; const bytes = Math.min(n, size - at - 8), frame = is.channels * is.bits / 8; return { ...is, at: at + 8, frames: Math.floor(bytes / frame), seconds: Math.floor(bytes / frame) / is.rate }; }
      at += 8 + n + (n & 1);
    }
    return null;
  } finally { await f.close(); }
}

/** The two filters of ITU-R BS.1770 for any rate. */
function ears(rate) {
  const k1 = Math.tan(Math.PI * 1681.974450955533 / rate), q1 = 0.7071752369554196, vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416, a = 1 + k1 / q1 + k1 * k1;
  const k2 = Math.tan(Math.PI * 38.13547087602444 / rate), q2 = 0.5003270373238773, c = 1 + k2 / q2 + k2 * k2;
  return [[(vh + vb * k1 / q1 + k1 * k1) / a, 2 * (k1 * k1 - vh) / a, (vh - vb * k1 / q1 + k1 * k1) / a, 2 * (k1 * k1 - 1) / a, (1 - k1 / q1 + k1 * k1) / a], [1, -2, 1, 2 * (k2 * k2 - 1) / c, (1 - k2 / q2 + k2 * k2) / c]];
}
const dB = (x) => Math.round(20 * Math.log10(Math.max(x, 1e-6)) * 10) / 10;

/**
 * Measures a WAV file in small bites, so that Bob goes on listening. @param at { from, to } also the level of this part
 * @returns { seconds, channels, rate, bits, lufs, peak, part, top: its peak }, null when it can't be read
 */
async function measure(file, { from = 0, to = 0, signal } = {}) {
  const w = await wav(file);
  if (!w) return null;
  const f = await fs.promises.open(file, 'r'), wide = w.bits / 8, frame = wide * w.channels, [p, q] = ears(w.rate), state = Array.from({ length: w.channels }, () => new Float64Array(4));
  const hop = Math.round(w.rate / 10), hops = [], a = Math.round(from * w.rate), z = Math.round(to * w.rate);
  let sum = 0, n = 0, peak = 0, part = 0, top = 0;
  try {
    const b = Buffer.alloc(frame * 32768);
    for (let done = 0; done < w.frames;) {
      stopped(signal);
      const got = Math.floor((await f.read(b, 0, Math.min(b.length, (w.frames - done) * frame), w.at + done * frame)).bytesRead / frame);
      if (!got) break;
      for (let i = 0; i < got; i++) {
        for (let c = 0; c < w.channels; c++) {
          const o = i * frame + c * wide, x = w.format === 3 ? (wide === 4 ? b.readFloatLE(o) : 0) : b.readIntLE(o, wide) / 2 ** (w.bits - 1), s = state[c];
          if (Math.abs(x) > peak) peak = Math.abs(x);
          if (done + i >= a && done + i < z) { part += x * x; if (Math.abs(x) > top) top = Math.abs(x); }
          const y = p[0] * x + s[0]; s[0] = p[1] * x - p[3] * y + s[1]; s[1] = p[2] * x - p[4] * y;
          const v = q[0] * y + s[2]; s[2] = q[1] * y - q[3] * v + s[3]; s[3] = q[2] * y - q[4] * v;
          sum += v * v;
        }
        if (++n === hop) { hops.push(sum / hop); sum = 0; n = 0; }
      }
      done += got;
    }
  } finally { await f.close(); }
  const blocks = [], mean = (l) => l.reduce((t, x) => t + x, 0) / l.length, loud = (x) => -0.691 + 10 * Math.log10(x);
  for (let i = 3; i < hops.length; i++) blocks.push((hops[i] + hops[i - 1] + hops[i - 2] + hops[i - 3]) / 4);
  const heard = blocks.filter((x) => x > 0 && loud(x) > -70), over = heard.length ? loud(mean(heard)) - 10 : 0, kept = heard.filter((x) => loud(x) > over);
  return { seconds: Math.round(w.seconds * 1000) / 1000, channels: w.channels, rate: w.rate, bits: w.bits, lufs: kept.length ? Math.round(loud(mean(kept)) * 10) / 10 : null, peak: dB(peak), part: z > a ? dB(Math.sqrt(part / Math.max(1, (z - a) * w.channels))) : null, top: z > a ? dB(top) : null };
}

// Audacity asks for tags in a window, so they are put into the finished MP3 here.
const TAGS = { title: 'TIT2', artist: 'TPE1', album: 'TALB', year: 'TYER', genre: 'TCON', track: 'TRCK' };
const seven = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]; // sizes in ID3 have seven bits in a byte
/** An MP3 with these tags instead of those it had. */
function tagged(mp3, tags) {
  const old = mp3.toString('latin1', 0, 3) === 'ID3' ? 10 + ((mp3[6] << 21) | (mp3[7] << 14) | (mp3[8] << 7) | mp3[9]) + (mp3[5] & 16 ? 10 : 0) : 0;
  const frames = Object.entries(tags).map(([k, v]) => { const text = Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(String(v), 'utf16le')]), h = Buffer.alloc(10); h.write(TAGS[k], 'latin1'); h.writeUInt32BE(text.length, 4); return Buffer.concat([h, text]); });
  const body = Buffer.concat(frames);
  return Buffer.concat([...(frames.length ? [Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, ...seven(body.length)]), body] : []), mp3.subarray(old)]);
}
/** Half a second of nothing, as a sound. */
function silent(rate = 44100) {
  const chunk = (id, body) => { const h = Buffer.alloc(8); h.write(id, 'latin1'); h.writeUInt32LE(body.length, 4); return Buffer.concat([h, body]); };
  const fmt = Buffer.alloc(16); fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(rate, 4); fmt.writeUInt32LE(rate * 2, 8); fmt.writeUInt16LE(2, 12); fmt.writeUInt16LE(16, 14);
  return chunk('RIFF', Buffer.concat([Buffer.from('WAVE', 'latin1'), chunk('fmt ', fmt), chunk('data', Buffer.alloc(rate))]));
}

/* ---- The steps ---- */

/** A name between quotes. What could end them early is refused; Bob's own copies never have it. */
function quoted(s) {
  if (/["\0-\x1f\x7f]/.test(s)) throw fault('That name has a sign in it that Audacity can’t take.');
  return `"${s}"`;
}
const num = (x) => String(Math.round(x * 1e6) / 1e6);
const span = (from, to, first = 0, count = 1) => `Select: Start=${num(from)} End=${num(to)} RelativeTo=ProjectStart Track=${first} TrackCount=${count} Mode=Set`;
const range = (lo, hi, def) => ({ lo, hi, def }); // def undefined: it has to be given
const FILE = { file: true }, YES = { yes: true };

// Each step: its numbers with their limits, `more` for what a range can't say, and run(k, s) with k = { say, effect, length, … }
const STEPS = {
  silence: {
    values: { threshold: range(-80, -20, -40), min: range(0.05, 600, 0.6), keep: range(0, 60, 0.4) },
    more: (s) => (s.keep > s.min ? 'keep must not be longer than min' : ''),
    run: (k, s) => k.effect(`TruncateSilence: Threshold=${num(s.threshold)} Action="Truncate Detected Silence" Minimum=${num(s.min)} Truncate=${num(s.keep)} Compress=50 Independent=0`),
  },
  cut: {
    values: { fade: range(0, 0.5, 0.01) }, lists: { parts: { most: 500, values: { from: range(0, 86400), to: range(0, 86400) } } },
    more: (s) => { const l = [...s.parts].sort((a, b) => a.from - b.from); return l.some((p) => p.to - p.from < 0.02) ? 'each part needs to be at least 0.02 seconds long' : l.some((p, i) => i && p.from < l[i - 1].to) ? 'the parts must not overlap' : ''; },
    // From the back, so that the times of the others stay right. The join is blended, or it would click.
    run: async (k, s) => {
      const end = await k.length(), parts = [...s.parts].sort((a, b) => b.from - a.from);
      if (parts[0].to > end + 0.05) throw fault(`A part to cut ends at ${num(parts[0].to)} s, but the sound is only ${num(end)} s long there.`, { mend: true });
      if (parts.reduce((t, p) => t + p.to - p.from, 0) > end - 0.1) throw fault('Nothing would be left after these cuts.', { mend: true });
      let last = end;
      for (const { from, to } of parts) {
        const f = Math.min(s.fade, (to - from) / 2), blend = f >= 0.002 && from > f && to + f < last;
        await k.mine();
        await k.say(blend ? span(from + f / 2, to - f / 2) : span(from, Math.min(to, end)));
        await k.say(blend ? 'SplitDelete:' : 'Delete:');
        if (blend) { await k.say(span(from - f / 2, to + f / 2)); await k.say('CrossfadeClips:'); }
        last = from;
      }
    },
  },
  noise: {
    values: { from: range(0, 86400), to: range(0, 86400), amount: range(1, 48, 12), sensitivity: range(0.01, 24, 6), smoothing: range(0, 12, 3) },
    more: (s) => (s.to - s.from < 0.2 ? 'the part with nothing but noise has to be at least 0.2 seconds long' : ''),
    run: async (k, s) => {
      const end = await k.length();
      if (s.to > end) throw fault(`The part with nothing but noise ends at ${num(s.to)} s, but the sound is only ${num(end)} s long there.`, { mend: true });
      if (k.fresh) {
        await k.say(span(s.from, s.to));
        await k.say('NoiseReduction:'); // the first one after a start only takes the profile
        return k.effect('NoiseReduction:');
      }
      const top = k.floor ?? -38;
      k.notes.push('This Audacity was open already, so its real noise reduction couldn’t learn this noise. I used a noise gate, which only makes the pauses quiet. Close Audacity once and ask again for the better way.');
      return k.effect(`NoiseGate: MODE="Gate" STEREO-LINK="LinkStereo" THRESHOLD=${num(Math.max(-90, Math.min(-12, top + 2)))} GATE-FREQ=0 LEVEL-REDUCTION=${num(-s.amount)} ATTACK=15 HOLD=120 DECAY=200`);
    },
  },
  hum: {
    values: { base: range(50, 60, 50), harmonics: range(1, 10, 4), width: range(1, 20, 6) },
    more: (s) => (s.base !== 50 && s.base !== 60 ? 'base is 50 or 60' : !Number.isInteger(s.harmonics) ? 'harmonics is a whole number' : ''),
    run: async (k, s) => { for (let n = 1; n <= s.harmonics; n++) await k.effect(`NotchFilter: FREQUENCY=${s.base * n} Q=${num(s.base * n / s.width)}`); },
  },
  highpass: { values: { hz: range(10, 2000, 80), slope: range(6, 48, 24) }, more: (s) => slope(s), run: (k, s) => k.effect(`High-passFilter: FREQUENCY=${num(s.hz)} ROLLOFF="dB${s.slope}"`) },
  lowpass: { values: { hz: range(500, 22000, 15000), slope: range(6, 48, 24) }, more: (s) => slope(s), run: (k, s) => k.effect(`Low-passFilter: FREQUENCY=${num(Math.min(s.hz, k.rate * 0.45))} ROLLOFF="dB${s.slope}"`) },
  eq: {
    lists: { points: { most: 20, least: 2, values: { hz: range(20, 20000), db: range(-60, 20) } } },
    more: (s) => (s.points.some((p, i) => i && p.hz <= s.points[i - 1].hz) ? 'the points go from low to high' : ''),
    run: (k, s) => k.effect(`FilterCurve: ${s.points.map((p, i) => `f${i}="${num(p.hz)}" v${i}="${num(p.db)}"`).join(' ')} FilterLength=8191 InterpolateLin=0 InterpolationMethod="B-spline"`),
  },
  // Audacity has none of its own, so this is a small one in its language: what is above `hz` gets quieter while it is too loud.
  deess: {
    values: { hz: range(2500, 12000, 5500), threshold: range(-70, 0, -35), amount: range(1, 24, 8), ratio: range(1.5, 20, 4) },
// Split so that both halves add up to what it was (Linkwitz-Riley), or it would sound hollow where they meet.
    run: (k, s) => k.effect(`NyquistPrompt: Command="(let ((x *track*)) (setf *track* nil) (multichan-expand #'(lambda (y) (let* ((h (highpass2 (highpass2 y ${lisp(s.hz)}) ${lisp(s.hz)})) (e (s-max (rms h 200.0) 0.00001)) (g (s-exp (s-max ${lisp(-s.amount * Math.LN10 / 20)} (s-min 0.0 (mult ${lisp(1 - 1 / s.ratio)} (diff ${lisp(s.threshold * Math.LN10 / 20)} (s-log e)))))))) (sum (lowpass2 (lowpass2 y ${lisp(s.hz)}) ${lisp(s.hz)}) (mult h g)))) x))" Version=4`),
  },
  compress: {
    values: { threshold: range(-60, -1, -20), ratio: range(1.1, 10, 3), attack: range(0.1, 5, 0.1), release: range(1, 30, 1), makeup: range(0, 24, 0), floor: range(-80, -20, -45) },
    run: async (k, s) => {
      const has = k.has('Compressor');
      // Since 3.6 it is another one, with times in milliseconds and no floor.
      if (has('thresholdDb')) return k.effect(`Compressor: ${has('thresholdDb')}=${num(s.threshold)} ${has('makeupGainDb')}=${num(s.makeup)} ${has('kneeWidthDb')}=5 ${has('compressionRatio')}=${num(s.ratio)} ${has('lookaheadMs')}=5 ${has('attackMs')}=${num(Math.min(200, s.attack * 100))} ${has('releaseMs')}=${num(Math.min(1000, s.release * 150))}`);
      await k.effect(`Compressor: Threshold=${num(s.threshold)} NoiseFloor=${num(s.floor)} Ratio=${num(s.ratio)} AttackTime=${num(s.attack)} ReleaseTime=${num(s.release)} Normalize=0 UsePeak=0`);
      if (s.makeup) await k.effect(`Amplify: Ratio=${num(10 ** (s.makeup / 20))} AllowClipping=1`);
    },
  },
  limit: { values: { ceiling: range(-10, 0, -1) }, run: (k, s) => limit(k, s.ceiling) },
  loudness: {
    values: { lufs: range(-36, -8, null), peak: range(-9, 0, -1) }, // without lufs: -16 for stereo, -19 for one channel, which sound the same
    run: async (k, s) => {
      const lufs = s.lufs ?? (k.channels > 1 ? -16 : -19), to = () => k.effect(`LoudnessNormalization: StereoIndependent=0 LUFSLevel=${num(lufs)} RMSLevel=-20 DualMono=0 NormalizeTo=0`);
      // Louder means higher peaks. Holding them back costs a little loudness, so it takes a second round.
      for (let i = 0; i < 2; i++) { await to(); await limit(k, s.peak); }
      if (k.channels < 2 && s.lufs === null) k.notes.push('It has one channel, so -19 LUFS is as loud as -16 in stereo.');
    },
  },
  normalize: { values: { peak: range(-30, 0, -1) }, run: (k, s) => k.effect(`Normalize: PeakLevel=${num(s.peak)} ApplyGain=1 RemoveDcOffset=1 StereoIndependent=0`) },
  gain: { values: { db: range(-60, 30) }, run: (k, s) => k.effect(`Amplify: Ratio=${num(10 ** (s.db / 20))} AllowClipping=1`) },
  fadein: { values: { seconds: range(0.01, 60, 1) }, run: (k, s) => fade(k, 'FadeIn:', 0, s.seconds) },
  fadeout: { values: { seconds: range(0.01, 60, 1) }, run: async (k, s) => { const end = await k.length(); return fade(k, 'FadeOut:', Math.max(0, end - s.seconds), end); } },
  // Another sound before or after this one, one blended into the other.
  join: {
    values: { file: FILE, crossfade: range(0, 30, 0.5), before: YES },
    run: async (k, s) => {
      const end = await k.length(), other = await k.add(s.file), len = Math.min(s.crossfade, end / 2, other / 2), at = s.before ? other - len : end - len;
      if (s.before) await k.up(1); // the upper one is the first
      await k.say('SelectTracks: Track=1 TrackCount=1 Mode=Set');
      await k.say(`SetClip: At=0 Start=${num(at)}`);
      if (len > 0.01) { await k.say(span(at, at + len, 0, 2)); await k.say('CrossfadeTracks: TYPE="ConstantPower1" CURVE=0 DIRECTION="Automatic"', { ms: k.ms }); }
      await k.mix();
    },
  },
  // Music under the voice, which steps back while somebody speaks.
  duck: {
    values: { file: FILE, amount: range(1, 24, 14), gain: range(-40, 12, -6), threshold: range(-60, -5, -35), pause: range(0.1, 10, 1), down: range(0.05, 3, 0.4), up: range(0.05, 3, 0.8), fade: range(0, 20, 2) },
    run: async (k, s) => {
      const end = await k.length();
      let long = await k.add(s.file);
      await k.up(1); // it takes the track below as the one to listen to
      const all = () => span(0, Math.max(end, long));
      if (s.gain) { await k.say(all()); await k.say(`Amplify: Ratio=${num(10 ** (s.gain / 20))} AllowClipping=1`, { ms: k.ms }); }
      if (long < end) {
        const times = Math.ceil(end / long) - 1;
        if (times > 1000) throw fault('That music is too short to lie under all of it.', { mend: true });
        await k.say(span(0, long)); await k.say(`Repeat: Count=${times}`, { ms: k.ms });
        k.notes.push('The music was shorter than the voice, so it repeats.');
        long *= times + 1;
      }
      if (long > end + 0.01) { await k.say(span(end, long)); await k.say('Delete:'); }
      if (s.fade) { const f = Math.min(s.fade, end / 3); await k.say(span(0, Math.min(f, 1))); await k.say('FadeIn:'); await k.say(span(end - f, end)); await k.say('FadeOut:'); }
      await k.say(span(0, end));
      await k.say(`AutoDuck: DuckAmountDb=${num(-s.amount)} InnerFadeDownLen=0 InnerFadeUpLen=0 OuterFadeDownLen=${num(s.down)} OuterFadeUpLen=${num(s.up)} ThresholdDb=${num(s.threshold)} MaximumPause=${num(Math.max(s.pause, s.down + s.up))}`, { ms: k.ms });
      await k.mix();
    },
  },
  // Marks with a name. Their times are those of the finished sound, so they are set last, wherever they stand in the list.
  chapters: { lists: { list: { most: 200, values: { at: range(0, 86400), text: { text: 200 } } } } },
};
const lisp = (x) => { const s = x.toFixed(6); return /\./.test(s) ? s : `${s}.0`; };
const slope = (s) => ([6, 12, 24, 36, 48].includes(s.slope) ? '' : 'slope is 6, 12, 24, 36 or 48');
const fade = async (k, how, from, to) => { await k.mine(); await k.say(span(from, to)); return k.say(how, { ms: k.ms }); };
const limit = (k, ceiling) => {
  const has = k.has('Limiter');
  if (has('thresholdDb')) return k.effect(`Limiter: ${has('thresholdDb')}=${num(ceiling)} ${has('makeupTargetDb')}=${num(ceiling)} ${has('kneeWidthDb')}=0 ${has('lookaheadMs')}=5 ${has('releaseMs')}=50`);
  return k.effect(`Limiter: TYPE="HardLimit" GAIN-L=0 GAIN-R=0 THRESH=${num(ceiling)} HOLD=10 MAKEUP="No"`);
};
const NEEDS = { silence: ['TruncateSilence'], hum: ['NotchFilter'], highpass: ['High-passFilter'], lowpass: ['Low-passFilter'], eq: ['FilterCurve'], deess: ['NyquistPrompt'], compress: ['Compressor'], limit: ['Limiter'], loudness: ['LoudnessNormalization', 'Limiter'], normalize: ['Normalize'], gain: ['Amplify'], fadein: ['FadeIn'], fadeout: ['FadeOut'], join: ['CrossfadeTracks'], duck: ['AutoDuck'], noise: ['NoiseReduction'], cut: ['CrossfadeClips'] };

/** One value against its rule. @returns [what is wrong, the value] */
function one(rule, x, name) {
  if (rule.file) return typeof x === 'string' && path.isAbsolute(x) && isFile(x) && sound(x) ? ['', x] : [`${name} has to be a WAV, FLAC, MP3, OGG or AIFF file that is there`];
  if (rule.yes) return x === undefined || typeof x === 'boolean' ? ['', !!x] : [`${name} is true or false`];
  if (rule.text) return typeof x === 'string' && x.trim() && x.length <= rule.text ? ['', x.replace(/[\0-\x1f\x7f]+/g, ' ').trim()] : [`${name} has to be a short text`];
  if (x === undefined && rule.def !== undefined) return ['', rule.def];
  return typeof x === 'number' && x >= rule.lo && x <= rule.hi ? ['', x] : [`${name} has to be a number from ${rule.lo} to ${rule.hi}`];
}
function values(rules, given, name) {
  const bad = Object.keys(given).filter((k) => !rules[k]).map((k) => `${name} has no “${String(k).slice(0, 30)}”`), out = {};
  for (const [k, rule] of Object.entries(rules)) { const [why, x] = one(rule, given[k], `${name}: ${k}`); if (why) bad.push(why); else out[k] = x; }
  return [bad, out];
}

/** All steps checked and filled in, before anything is sent. @returns { bad: [what is wrong], steps } */
function read(steps) {
  if (!Array.isArray(steps) || steps.length > 60) return { bad: ['steps has to be a list of at most 60'], steps: [] };
  const bad = [], out = [];
  steps.forEach((given, i) => {
    const name = `step ${i + 1}`;
    if (!given || typeof given !== 'object' || !Object.hasOwn(STEPS, given.do)) return bad.push(`${name}: there is only ${Object.keys(STEPS).join(', ')}`);
    const { do: what, ...rest } = given, is = STEPS[what], lists = {};
    for (const [k, l] of Object.entries(is.lists || {})) {
      const list = rest[k];
      delete rest[k];
      if (!Array.isArray(list) || list.length < (l.least || 1) || list.length > l.most) { bad.push(`${name} (${what}): ${k} has to be a list of ${l.least || 1} to ${l.most}`); continue; }
      lists[k] = list.map((x, n) => { const [no, v] = x && typeof x === 'object' ? values(l.values, x, `${name} (${what}), ${k} ${n + 1}`) : [[`${name} (${what}): ${k} ${n + 1} is missing its values`]]; bad.push(...no); return v; });
    }
    const [no, v] = values(is.values || {}, rest, `${name} (${what})`), full = { do: what, ...v, ...lists };
    bad.push(...no);
    const why = !no.length && Object.keys(is.lists || {}).every((k) => lists[k]?.every((x) => x && Object.keys(x).length === Object.keys(is.lists[k].values).length)) && is.more?.(full);
    if (why) bad.push(`${name} (${what}): ${why}`);
    out.push(full);
  });
  if (steps.filter((s) => s?.do === 'noise').length > 1) bad.push('noise can only be done once');
  return { bad, steps: out };
}
/** Whether it is a kind of sound that every Audacity reads. One that it can't read opens a window there, and all would wait for it. */
function sound(file) {
  const b = Buffer.alloc(12);
  try { const f = fs.openSync(file, 'r'); try { fs.readSync(f, b, 0, 12, 0); } finally { fs.closeSync(f); } } catch { return false; }
  const head = b.toString('latin1'), end = path.extname(file).toLowerCase();
  if (/^\.(?:wav|aiff?|flac|ogg|oga|opus)$/.test(end)) return /^(?:RIFF|RF64|FORM|fLaC|OggS)/.test(head);
  return /^\.mp[23]$/.test(end) && (head.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
}
const check = (steps) => read(steps).bad;

const WORDS = { silence: 'Shortening the pauses', cut: 'Cutting', noise: 'Taking out the noise', hum: 'Taking out the hum', highpass: 'Taking out the rumble', lowpass: 'Taking off the hiss', eq: 'Making the voice clearer', deess: 'Softening the sharp S', compress: 'Evening out loud and quiet', limit: 'Holding back the peaks', loudness: 'Setting the loudness', normalize: 'Setting the level', gain: 'Setting the level', fadein: 'Fading in', fadeout: 'Fading out', join: 'Joining the sounds', duck: 'Putting the music under the voice' };

/**
 * Works through the steps on a copy and writes the results.
 * @param o { file: the sound, steps: [{ do: 'loudness', … }], out: { wav, mp3?, aup3?, labels? }, tags: { title, artist, album, year, genre, track, },
 *   signal, step(text), pipe: from open(), stay: leave it open in Audacity to look at,
 *   patience: how long, in ms, a first window of Audacity may wait for the user }
 * @returns { files: [{ path, what }], facts, notes }
 */
async function play({ file, steps = [], out = {}, tags = {}, signal, step = () => {}, pipe, stay = false, patience = 90000 }) {
  const { bad, steps: all } = read(steps);
  for (const k of Object.keys(out)) if (!['wav', 'mp3', 'aup3', 'labels'].includes(k) || typeof out[k] !== 'string' || !path.isAbsolute(out[k]) || (k !== 'labels' && path.extname(out[k]).toLowerCase() !== `.${k}`)) bad.push(`out: ${String(k).slice(0, 30)} can’t be written there`);
  if (!out.wav) bad.push('out: wav is missing');
  for (const [k, v] of Object.entries(tags)) if (!TAGS[k] || !/^(?:string|number)$/.test(typeof v) || String(v).length > 300) bad.push(`tags: there is only ${Object.keys(TAGS).join(', ')}`);
  if (typeof file !== 'string' || !path.isAbsolute(file) || !isFile(file)) bad.push('the sound file isn’t there');
  else if (!sound(file)) bad.push('this kind of sound file has to be turned into a WAV file first');
  else if (Object.values(out).some((f) => typeof f === 'string' && path.resolve(f) === path.resolve(file))) bad.push('the result must not take the place of the original');
  if (bad.length) throw fault(`Not started yet:\n- ${[...new Set(bad)].slice(0, 12).join('\n- ')}`, { mend: true });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-audio-')), mark = `bob-${crypto.randomBytes(4).toString('hex')}`, notes = [], files = [];
  const noise = all.find((s) => s.do === 'noise'), chapters = all.filter((s) => s.do === 'chapters').flatMap((s) => s.list).sort((a, b) => a.at - b.at);
  const say = (command, o) => pipe.say(command, { signal, ...o });
  const copy = async (from, name) => { const f = path.join(dir, name + path.extname(from).toLowerCase().replace(/[^.\w]/g, '')); await fs.promises.copyFile(from, f); return f; };
  let marks = false, touched = false, had = null;
  try {
    const before = await measure(file, { from: noise?.from, to: noise?.to, signal }).catch((e) => { if (signal?.aborted) throw e; return null; });
    if (before && before.channels > 2) throw fault('That sound has more than two channels. Make it stereo first.', { mend: true });
    if (before && before.lufs === null && all.some((s) => s.do === 'loudness')) throw fault('There is nothing to hear in that file, or it is shorter than half a second.', { mend: true });
    if (noise && pipe.ours && pipe.known) { step('Starting Audacity afresh'); await again(pipe, signal); } // its noise profile can only be taken once
    if ((await pipe.tracks()).length) throw fault(SAYS.yours, { yours: true });
    pipe.used = true;
    await awake(pipe, dir, { signal, step, ms: patience });
    const fresh = pipe.ours && !pipe.known;
    if (noise && fresh) { // before anything else, as the effect reads them when it is first looked at
      had = {};
      for (const [key, x] of [['Gain', noise.amount], ['Sensitivity', noise.sensitivity], ['FreqSmoothing', noise.smoothing]]) { had[key] = await say(`GetPreference: Name=/Effects/NoiseReduction/${key}`).catch((e) => { if (!e.failed) throw e; return '6'; }); await say(`SetPreference: Name=/Effects/NoiseReduction/${key} Value=${num(key === 'FreqSmoothing' ? Math.round(x) : x)}`); }
    }
    const known = await pipe.commands();
    for (const s of all) for (const c of NEEDS[s.do] || []) if (!known.has(c)) throw fault(`This Audacity has no “${c}”, which I need for that.`, { without: c });

    const k = { pipe, notes, say, fresh, floor: before?.top, rate: before?.rate || 44100, channels: 0, ms: 60000 };
    /** Only a window with nothing but our own tracks in it is worked in. */
    k.mine = async () => {
      const there = await pipe.tracks(), waves = there.filter((t) => t.kind === 'wave');
      if (!waves.length || waves.some((t) => !String(t.name).startsWith(mark)) || there.length - waves.length > (marks ? 1 : 0)) throw fault(SAYS.other, { yours: true });
      return waves;
    };
    k.length = async () => (await k.mine())[0].end;
    k.effect = async (command) => { const w = await k.mine(); await say(span(0, w[0].end)); return say(command, { ms: k.ms }); };
    k.has = (id) => { const list = known.get(id) || []; return (key) => list.find((p) => p.key.toLowerCase() === key.toLowerCase())?.key || ''; };
    k.size = (w) => { k.channels = w[0].channels; k.ms = 60000 + Math.max(...w.map((t) => t.end)) * 400; };
    k.add = async (from) => { await k.mine(); const f = await copy(from, `${mark}-more`); await bring(f); const w = await k.mine(); if (w.length !== 2) throw fault(`“${path.basename(from)}” has more than one track in it. Make it stereo first.`, { mend: true }); k.size(w); return w[1].end; };
    k.up = async (n) => { await say(`SelectTracks: Track=${n} TrackCount=1 Mode=Set`); await say(`SetTrackStatus: Focused=1`); await say('TrackMoveUp:'); };
    k.mix = async () => { await k.mine(); await say('SelectAll:'); await say('MixAndRender:', { ms: k.ms }); const there = await pipe.tracks(); if (there.length !== 1) throw fault('Audacity couldn’t mix that.'); await say('SelectTracks: Track=0 TrackCount=1 Mode=Set'); await say(`SetTrackStatus: Name="${mark}"`); k.size(await k.mine()); };
    /** An import that Audacity can't do is the fault of the file. */
    const bring = async (f) => { const n = (await pipe.tracks()).length; try { await say(`Import2: Filename=${quoted(f)}`, { ms: 25000 + fs.statSync(f).size / 2000 }); } catch (e) { if (e.failed) throw fault('Audacity can’t read that sound file. A WAV file always works.', { mend: true }); throw e; } if ((await pipe.tracks()).length <= n) throw fault('Audacity can’t read that sound file. A WAV file always works.', { mend: true }); };

    step('Opening a copy in Audacity');
    touched = true;
    await bring(await copy(file, mark));
    await say(`SetProject: Rate=${num(k.rate)}`);
    const waves = await k.mine();
    if (waves.length > 1) throw fault('That sound has more than two channels. Make it stereo first.', { mend: true });
    k.size(waves);
    const start = waves[0].end;

    for (const s of all) {
      if (!STEPS[s.do].run) continue;
      step(WORDS[s.do]);
      await STEPS[s.do].run(k, s);
      stopped(signal);
    }
    const end = await k.length();
    if (chapters.some((c) => c.at > end)) throw fault(`A chapter begins after the end, which is at ${num(end)} s.`, { mend: true });
    if (chapters.length) {
      step('Setting the chapters');
      marks = true;
      for (const [i, c] of chapters.entries()) { await say(span(c.at, c.at)); await say('AddLabel:'); await say(`SetLabel: Label=${i} Text=${quoted(c.text.replace(/["\\]/g, '’'))} Start=${num(c.at)} End=${num(c.at)} Selected=0`); }
      if (out.labels) { fs.mkdirSync(path.dirname(out.labels), { recursive: true }); fs.writeFileSync(out.labels, chapters.map((c) => `${c.at.toFixed(6)}\t${c.at.toFixed(6)}\t${c.text}`).join('\n') + '\n'); } // its own export opens a window
    }

    step('Saving the result');
    const kinds = { wav: 'The sound', mp3: 'As MP3', aup3: 'As an Audacity project' };
    for (const what of ['wav', 'mp3', 'aup3']) {
      if (!out[what]) continue;
      const f = path.join(dir, `out.${what}`);
      await k.mine();
      await say(span(0, end));
      await say(what === 'aup3' ? `SaveCopy: Filename=${quoted(f)}` : `Export2: Filename=${quoted(f)} NumChannels=${k.channels}`, { ms: k.ms * 2 });
      if (!isFile(f) || !fs.statSync(f).size) throw fault(`Audacity didn’t write the ${what.toUpperCase()} file.`);
      fs.mkdirSync(path.dirname(out[what]), { recursive: true });
      if (what === 'mp3') await fs.promises.writeFile(out.mp3, tagged(await fs.promises.readFile(f), tags));
      else await fs.promises.copyFile(f, out[what]);
      files.push({ path: out[what], what: kinds[what] });
    }
    if (out.labels && chapters.length) files.push({ path: out.labels, what: 'The chapters' });

    const after = await measure(out.wav, { signal }), facts = { seconds: Number(num(after?.seconds ?? end)), 'seconds before': Number(num(start)), channels: k.channels, rate: after?.rate || k.rate };
    if (after?.lufs != null) Object.assign(facts, { LUFS: after.lufs, 'peak dB': after.peak });
    if (before?.lufs != null) facts['LUFS before'] = before.lufs;
    if (after && after.seconds < 0.05) throw fault('Nothing is left of the sound.', { mend: true });
    if (after?.peak > -0.05 && all.length) notes.push('Its peaks touch the limit. A step “limit” at the end would help.');
    return { files, facts, notes };
  } finally {
    const tidy = async () => {
      const calm = (c) => pipe.say(c, { ms: 60000 }).catch(() => {});
      if (had) for (const [key, x] of Object.entries(had)) if (/^-?[\d.]+$/.test(x)) await calm(`SetPreference: Name=/Effects/NoiseReduction/${key} Value=${x}`);
      if (touched && !stay) {
        const there = await pipe.tracks(60000).catch(() => []);
        if (there.length && there.every((t) => String(t.name).startsWith(mark) || t.kind === 'label')) { await calm('SelectAll:'); await calm('RemoveTracks:'); }
      }
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    };
    // Who said stop doesn't wait until Audacity is through with what it is at.
    if (signal?.aborted) tidy(); else await tidy();
  }
}

/** Closes our Audacity and starts it again behind the same Pipe. */
async function again(pipe, signal) {
  await quit(pipe);
  const next = await open({ file: pipe.file, cfg: pipe.cfg, signal, names: pipe.names });
  for (const s of [next.writer, next.reader]) s.removeAllListeners();
  Object.assign(pipe, { child: next.child, used: false, awake: false, known: null, streams: { writer: next.writer, reader: next.reader } });
  await pipe.connect();
  pipe.streams = null;
}

module.exports = { places, QUESTION, SAYS, cfgOf, moduleOn, switchOn, switchOff, running: runs, Pipe, open, play, check, measure, STEPS: Object.keys(STEPS) };
