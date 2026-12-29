'use strict';
// Reads what is written in pictures and on scanned pages. The work is done by a helper (./windows.js),
// which is started when it is needed, serves one after the other, and goes home when nobody asks.
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const { spawn } = require('child_process');
const { script } = require('./windows');
const careful = require('./careful');
const { sense, tongueOf } = require('./sense');

const START_MS = 25e3; // PowerShell for the first time on a slow PC
const PAGE_MS = 40e3;
const HOME_MS = 60e3;
const LARGEST = 60 << 20;

/** What went wrong, in Bob's words. `code` says it to the program. */
const TROUBLE = {
  none: 'I can’t read text in pictures on this PC. That needs a language with text recognition in the settings of Windows, under Time & language.',
  language: 'Windows has no text recognition for that language here. You can add it in its settings, under Time & language.',
  locked: 'That one is locked with a password.',
  busy: 'Another program is holding on to that file. Close it there and ask me again.',
  gone: 'I can’t find that file any more.',
  unknown: 'Windows can’t open pictures of that kind here.',
  large: 'That picture is too large for me.',
  small: 'That picture is too small to read.',
  slow: 'Reading that took too long, so I stopped.',
  failed: 'I couldn’t read that one. It may be damaged.',
};
const trouble = (code, detail = '') => Object.assign(new Error(TROUBLE[code] || TROUBLE.failed), { code: TROUBLE[code] ? code : 'failed', detail });

/**
 * The lines of an answer. Their places are those on the picture turned straight by `angle` degrees about its middle, which is what
 * the reader of Windows does with a crooked one.
 * @returns { w, h, angle, lang, pages, turned, lines: [[{ x, y, w, h, text }]] }, or { points, w, h, per, scale } of a picture
 */
function parse(rows) {
  const [kind, ...head] = (rows[0] || '').split('\t');
  if (kind === 'ERR') throw trouble(head[0], head[1]);
  if (kind === 'POINTS') return { w: +head[0], h: +head[1], per: +head[2], scale: +head[3], points: Buffer.from(head[4], 'base64') };
  if (kind !== 'OK') throw trouble('failed', rows[0]);
  const lines = [];
  for (const row of rows.slice(1)) {
    if (row === 'L') lines.push([]);
    else {
      const [, x, y, w, h, text] = row.split('\t');
      if (text) lines.at(-1)?.push({ x: +x, y: +y, w: +w, h: +h, text });
    }
  }
  return { w: +head[0], h: +head[1], angle: +head[2] / 10, lang: head[3], pages: +head[4], turned: head[5] === '1', lines: lines.filter((l) => l.length) };
}

class Recogniser {
  /** @param start (pipe name) => the helper, a child process; null where there is none */
  constructor({ start = process.platform === 'win32' ? powershell : null, home = HOME_MS } = {}) {
    Object.assign(this, { start, home });
    this.queue = [];
    this.now = null; // what it is at
    this.falls = 0;
    this.tongues = null; // the languages, once they are known: { first, all }
  }

  /** @returns { first, all } languages. Throws what to say when nothing can be read here. */
  async ready() {
    if (!this.start || this.falls >= 3) throw trouble('none');
    if (this.link) return this.link;
    const mine = (this.link = this.connect());
    try {
      this.tongues = await mine;
      if (!this.tongues.first) throw trouble('none');
      return this.tongues;
    } catch (e) {
      if (this.link === mine) this.end();
      if (e.code !== 'none') this.falls++;
      if (e.detail) console.error('Reading pictures:', e.detail);
      throw e.code === 'none' || this.falls >= 3 ? trouble('none') : e;
    }
  }

  /** Whether it can be used, as far as is known without a try. */
  get able() {
    return !!this.start && this.falls < 3 && this.tongues?.first !== '';
  }

  connect() {
    const name = `bob-${crypto.randomBytes(16).toString('hex')}`;
    return new Promise((resolve, reject) => {
      const server = net.createServer(), rows = [];
      let rest = '', child = null;
      const fail = (code, detail) => (clearTimeout(timer), server.close(), reject(trouble(code, detail)));
      const timer = setTimeout(() => (child?.kill(), fail('failed', 'the helper did not start in time')), START_MS);
      server.on('error', (e) => fail('failed', e.message));
      server.once('connection', (socket) => {
        server.close(); // one guest, and no other
        this.socket = socket;
        socket.setEncoding('utf8');
        socket.on('error', () => {});
        socket.on('data', (d) => {
          const all = (rest + d).split(/\r?\n/);
          rest = all.pop();
          for (const row of all) {
            if (row !== 'END') rows.push(row);
            else this.hear(rows.splice(0));
          }
        });
        this.greet = (first) => {
          this.greet = null;
          clearTimeout(timer);
          const [kind, own = '', all = '', most] = (first[0] || '').split('\t');
          if (+most) this.most = +most;
          kind === 'READY' ? resolve({ first: own, all: all.split(',').filter(Boolean) }) : reject(trouble('none', first[0]));
        };
      });
      server.listen(pipeOf(name), () => {
        child = this.start(name);
        this.child = child;
        child.on('error', (e) => fail('failed', e.message));
        child.on('exit', () => {
          fail('failed', 'the helper ended');
          if (this.child === child) this.lost('failed');
        });
      });
    });
  }

  hear(rows) {
    if (this.greet) return this.greet(rows);
    const { now } = this;
    if (!now) return;
    this.now = null;
    clearTimeout(now.timer);
    try {
      now.resolve(parse(rows));
      this.falls = 0;
    } catch (e) {
      now.reject(e);
    }
    this.next();
  }

  /** The helper is gone. What it was at fails; the others get a new one. */
  lost(code) {
    const { now } = this;
    this.now = null;
    this.end();
    if (now) clearTimeout(now.timer), now.reject(trouble(code)), this.falls++;
    this.next();
  }

  end() {
    clearTimeout(this.leave);
    const { child, socket } = this;
    this.child = this.socket = this.link = this.greet = null;
    socket?.destroy(); // it ends by itself then
    if (child?.exitCode === null) (setTimeout(() => child.exitCode === null && child.kill(), 1500).unref?.());
  }

  /**
   * @param what { file, page, data, rect, lang, calm, full }: a picture or a page of a PDF from the disk, or `data`, a picture
   *   in memory. `rect` is a part of it. `calm`: nobody waits for it. `full`: try harder where hardly anything is found.
   *   `plain`: once, as it is
   * @returns { w, h, angle, lang, pages, lines }, with `unsure` at words that two readings do not agree on, `missed`, the share of
   *   the letters that no word lies on, and `reason`, why it was read twice
   */
  async read(what) {
    const { lang, plain = false } = what, first = this.ask(what);
    if (plain) return first;
    const read = await this.care(what, first), tongue = !lang && read.lang && !read.turned && tongueOf(read.lines);
    // A letter in German that was read with English eyes has lost its dots. Windows can do better when it knows that language.
    const other = tongue && !read.lang.toLowerCase().startsWith(tongue) && this.tongues?.all.find((t) => t.toLowerCase().startsWith(tongue));
    if (!other) return read;
    const again = await this.care({ ...what, lang: other }, this.ask({ ...what, lang: other })).catch(() => null);
    return again && sense(again.lines).score > sense(read.lines).score * 0.9 ? again : read;
  }

  /** The picture as it was read, or read once more when something was in the way. */
  async care(what, first) {
    const { file = '', data, rect, calm = false, full = !calm, signal } = what;
    first.catch(() => {});
    const own = data || (/\.png$/i.test(file) && (await fs.promises.readFile(file).catch(() => null)));
    // What does not lie in memory is first read as it is, and only fetched when that was no success or a camera took it.
    const read = own ? null : await first;
    if (read && (read.turned || !this.poor(read, file, { calm, full }))) return read;
    const got = own ? null : await this.ask({ ...what, points: true }).catch(() => null);
    if (!own && !got?.points) return first;
    const view = got ? { x: 0, y: 0, k: got.scale || 1 } : rect ? { x: rect.x, y: rect.y, k: 1 } : undefined;
    const again = (png) => this.ask({ data: png, lang: what.lang, calm, full: false, signal });
    return careful.read(got ? got.points : own, again, { first, raw: got && { w: got.w, h: got.h, per: got.per }, rect: own && rect, view, most: this.most, calm: calm && !full });
  }

  /** Whether it is worth to fetch the picture itself. */
  poor(read, file, { calm, full }) {
    const { doubt, words } = sense(read.lines);
    if (calm && !full) return doubt ? words >= 5 : false; // the leaves of a tree
    return doubt || words < 40 || Math.abs(read.angle) >= 1.5 || /\.(?:jpe?g|heic|webp|tiff?)$/i.test(file);
  }

  ask({ file, page = 1, data, rect, lang, calm = false, full = !calm, points = false, signal }) {
    if (signal?.aborted) return Promise.reject(trouble('failed', 'stopped'));
    const bytes = data ? Buffer.from(data.buffer ?? data, data.byteOffset, data.byteLength) : Buffer.from(file || '', 'utf8'), kind = data ? 'data' : /\.pdf$/i.test(file) ? 'pdf' : 'file';
    if (bytes.length > LARGEST) return Promise.reject(trouble('large'));
    let cancel;
    const result = new Promise((resolve, reject) => {
      const job = { calm, resolve, reject, line: (tag) => [kind, calm ? 1 : 0, page, lang || tag, rect ? [rect.x, rect.y, rect.w, rect.h].map(Math.round).join(',') : '', full ? 1 : 0, bytes.toString('base64'), points ? 1 : 0].join('\t') };
      if (signal) {
        cancel = () => {
          const at = this.queue.indexOf(job);
          if (at >= 0) this.queue.splice(at, 1);
          reject(trouble('failed', 'stopped'));
        };
        signal.addEventListener('abort', cancel, { once: true });
      }
      const at = calm ? this.queue.length : this.queue.findIndex((j) => j.calm);
      this.queue.splice(at < 0 ? this.queue.length : at, 0, job); // whoever waits comes before what can wait
      this.next();
    });
    // A batch often shares one signal. The listener closes over this image's
    // bytes, so release it on success and failure as well as on cancellation.
    return signal ? result.finally(() => signal.removeEventListener('abort', cancel)) : result;
  }

  async next() {
    clearTimeout(this.leave);
    if (this.now || this.opening) return;
    if (!this.queue.length) {
      if (this.child) (this.leave = setTimeout(() => this.end(), this.home)).unref?.();
      return;
    }
    this.opening = true;
    let tongues;
    try {
      tongues = await this.ready();
    } catch (e) {
      this.opening = false;
      for (const j of this.queue.splice(0)) j.reject(e);
      return;
    }
    this.opening = false;
    const job = this.queue.shift();
    if (!job) return this.next();
    this.now = job;
    job.timer = setTimeout(() => {
      this.child?.kill(); // stuck, and it is only ours
      this.lost('slow');
    }, PAGE_MS);
    if (!this.socket || this.socket.destroyed) return this.lost('failed');
    this.socket.write(`${job.line(tongues.first)}\n`);
  }
}

const pipeOf = (name) => (process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : path.join(require('os').tmpdir(), name));
const powershell = (pipe) => spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script(pipe)], { windowsHide: true, stdio: 'ignore' });

module.exports = { Recogniser, parse, trouble, pipeOf };
