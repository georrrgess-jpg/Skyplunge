'use strict';
// Reads what is written in pictures and on scanned pages. The work is done by a helper (./windows.js),
// which is started when it is needed, serves one after the other, and goes home when nobody asks.
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { script } = require('./windows');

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

/** The lines of an answer. @returns { w, h, angle, lang, pages, lines: [[{ x, y, w, h, text }]] } */
function parse(rows) {
  const [kind, ...head] = (rows[0] || '').split('\t');
  if (kind === 'ERR') throw trouble(head[0], head[1]);
  if (kind !== 'OK') throw trouble('failed', rows[0]);
  const lines = [];
  for (const row of rows.slice(1)) {
    if (row === 'L') lines.push([]);
    else {
      const [, x, y, w, h, text] = row.split('\t');
      if (text) lines.at(-1)?.push({ x: +x, y: +y, w: +w, h: +h, text });
    }
  }
  return { w: +head[0], h: +head[1], angle: +head[2] / 10, lang: head[3], pages: +head[4], lines: lines.filter((l) => l.length) };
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
          const [kind, own = '', all = ''] = (first[0] || '').split('\t');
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
   *   in memory. `rect` is a part of it. `calm`: nobody waits for it. `full`: try harder where hardly anything is found
   */
  read({ file, page = 1, data, rect, lang, calm = false, full = !calm, signal }) {
    const bytes = data || Buffer.from(file || '', 'utf8'), kind = data ? 'data' : /\.pdf$/i.test(file) ? 'pdf' : 'file';
    if (bytes.length > LARGEST) return Promise.reject(trouble('large'));
    return new Promise((resolve, reject) => {
      const job = { calm, resolve, reject, line: (tag) => [kind, calm ? 1 : 0, page, lang || tag, rect ? [rect.x, rect.y, rect.w, rect.h].map(Math.round).join(',') : '', full ? 1 : 0, bytes.toString('base64')].join('\t') };
      signal?.addEventListener('abort', () => {
        const at = this.queue.indexOf(job);
        if (at >= 0) this.queue.splice(at, 1);
        reject(trouble('failed', 'stopped'));
      }, { once: true });
      const at = calm ? this.queue.length : this.queue.findIndex((j) => j.calm);
      this.queue.splice(at < 0 ? this.queue.length : at, 0, job); // whoever waits comes before what can wait
      this.next();
    });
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
