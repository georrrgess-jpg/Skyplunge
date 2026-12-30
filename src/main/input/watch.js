'use strict';
// What the user does with the mouse and keyboard, as events, for as long as Bob
// is being taught something. See watch-worker.js. Events: 'event'(e) with
//   { kind: 'button', button, down, x, y, mods, root: the window there, own: it is Bob's, shell: the taskbar or desktop, at }
//   { kind: 'key', name, char, mods, own, at }    { kind: 'held', name }    { kind: 'rest', x, y } the pointer has stopped
const path = require('path');
const { Worker } = require('worker_threads');
const EventEmitter = require('events');
const { known } = require('../leave');

class Watch extends EventEmitter {
  start() {
    this.stop();
    if (process.platform !== 'win32') return; // tests play the events themselves
    const worker = (this.worker = known(new Worker(path.join(__dirname, 'watch-worker.js'))));
    worker.on('message', (e) => this.worker === worker && (e.kind === 'ready' ? this.emit('ready') : this.emit('event', e)));
    worker.on('error', (e) => this.worker === worker && this.emit('problem', e));
    worker.unref();
  }

  stop() {
    this.worker?.postMessage('stop');
    this.worker = null;
  }
}

module.exports = { Watch };
