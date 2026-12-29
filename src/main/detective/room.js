'use strict';
const { Worker } = require('node:worker_threads');
const path = require('node:path');

class Room {
  constructor(files) {
    this.worker = new Worker(path.join(__dirname, 'worker.js'), {
      workerData: files, resourceLimits: { maxOldGenerationSizeMb: 224, maxYoungGenerationSizeMb: 24 },
    });
    this.worker.on('message', (result) => this.pending?.(result));
    this.worker.on('error', () => this.close('That file was too large or unreadable. Try a smaller copy.'));
    this.worker.on('exit', () => this.close('The reader closed. Choose the files again.'));
  }
  ask(message, signal, ms = message.open ? 25000 : 4000) {
    signal.throwIfAborted();
    if (this.closed) throw Error('Choose your files again to continue.');
    if (this.pending) throw Error('I’m still working on the previous question.');
    return new Promise((resolve, reject) => {
      const stop = () => this.close('Stopped. Your files are unchanged.');
      const timer = setTimeout(() => this.close('That took too long. Try fewer rows or a simpler question.'), ms);
      this.pending = ({ value, error }) => {
        this.pending = null;
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
        this.worker.unref();
        if (error) reject(Error(error)); else resolve(value);
      };
      signal.addEventListener('abort', stop, { once: true });
      this.worker.ref();
      this.worker.postMessage(message);
    });
  }
  close(error = 'Stopped.') {
    if (this.closed) return;
    this.closed = true;
    this.pending?.({ error });
    this.worker.terminate().catch(() => {});
  }
}

module.exports = { Room };
