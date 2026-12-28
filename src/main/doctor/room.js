'use strict';
// The way to the thread in ./worker.js, and where linked files are looked for.
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { Worker } = require('node:worker_threads');
const { safeStat, UnsafeFile } = require('../evidence/local');

class Room {
  /** @param script another thread that answers in the same way  @param what the file is called when something is wrong with it */
  constructor({ data, kind, file, script = path.join(__dirname, 'worker.js'), what = 'workbook' }) {
    this.what = what;
    this.asked = new Map();
    this.n = 0;
    this.worker = new Worker(script, { workerData: { data, kind, file }, resourceLimits: { maxOldGenerationSizeMb: 1024 } });
    this.worker.on('message', ({ id, value, error }) => { if (this.asked.size < 2) this.worker.unref(); const a = this.asked.get(id); this.asked.delete(id); a && (error ? a.reject(Error(error)) : a.resolve(value)); });
    this.worker.on('error', () => this.end(`This ${what} is too large for me.`));
    this.worker.on('exit', () => this.end('Stopped.'));
  }
  /** @param most seconds after which it is given up */
  ask(name, args = {}, { signal, most = 90 } = {}) {
    signal?.throwIfAborted();
    if (this.over) return Promise.reject(Error(`Open the ${this.what} again.`));
    const id = ++this.n;
    return new Promise((resolve, reject) => {
      const stop = () => { this.close(); reject(Error('Stopped.')); }, timer = setTimeout(() => { this.close(); reject(Error(`That took too long. Try a smaller ${this.what}.`)); }, most * 1000);
      const done = (fn) => (v) => { clearTimeout(timer); signal?.removeEventListener('abort', stop); fn(v); };
      this.asked.set(id, { resolve: done(resolve), reject: done(reject) });
      signal?.addEventListener('abort', stop, { once: true });
      this.worker.ref();
      this.worker.postMessage({ id, name, args });
    });
  }
  end(why) { this.over = true; for (const a of this.asked.values()) a.reject(Error(why)); this.asked.clear(); }
  close() { if (this.over) return; this.end('Stopped.'); this.worker.terminate().catch(() => {}); }
}

/**
 * Whether the files are there that a workbook takes numbers from. Only on this PC: a look at a network address could
 * hand the Windows sign-in to a stranger's server, and that address stands in a file which anybody may have sent.
 */
async function links(targets, folder, signal) {
  return Promise.all(targets.map(async (t) => {
    let file = t.replace(/\\/g, '/');
    const name = decode(file.split('/').at(-1)) || 'another file';
    if (/^file:/i.test(file)) { if (/^file:\/{2}[^/]|^file:\/{4,}/i.test(file)) return { state: 'unknown', name }; try { file = fileURLToPath(file.replace(/^file:\/*/i, 'file:///')); } catch { return { state: 'unknown', name }; } } else if (/^[a-z][a-z\d+.-]+:/i.test(file) || file.startsWith('//')) return { state: 'unknown', name };
    else file = decode(file);
    if (!path.isAbsolute(file)) { if (!folder) return { state: 'unknown', name }; file = path.resolve(folder, file); }
    try { await safeStat(path.normalize(file), signal); return { state: 'here', name }; } catch (e) {
      signal?.throwIfAborted();
      if (e.absent) return { state: 'gone', name, locked: true }; // Windows does not say whether it is gone or only closed to us
      return { state: ['ENOENT', 'ENOTDIR'].includes(e.code) && !(e instanceof UnsafeFile) ? 'gone' : 'unknown', name };
    }
  }));
}
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
module.exports = { Room, links };
