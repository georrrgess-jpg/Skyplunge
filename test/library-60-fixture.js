'use strict';
// Only temporary documents, with the real SQLite worker and a shell that records requests.
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { EventEmitter } = require('node:events');
const Module = require('node:module');
const pack = require('../src/main/packs/library');

function fixture(t, { spawn, enabled = true, prepare } = {}) {
  const dir = fs.mkdtempSync(path.join(home, 'library-')), root = path.join(dir, 'Documents');
  fs.mkdirSync(root);
  const save = (name, text) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    return file;
  };
  const a = save('North/Orchard.txt', 'Plum harvest in September.');
  const b = save('South/Lighthouse.txt', 'The harbor opens tomorrow.');
  prepare?.(path.join(dir, 'library'), a);
  const workers = [], actions = [], views = [];
  const utilityProcess = { fork(file) {
    const w = spawn?.(workers.length) ?? new Worker(file, { execArgv: ['--disable-warning=ExperimentalWarning'] });
    workers.push(w);
    return w;
  } };
  let page, settings, quit;
  const talk = new EventEmitter(), agent = new EventEmitter(), load = Module._load, old = pack.library;
  agent.settle = async () => {};
  talk.use = () => {};
  Module._load = function (name, ...args) {
    return name === 'electron' ? { utilityProcess } : load.call(this, name, ...args);
  };
  let part;
  try {
    part = require('../src/main/parts/library')({
      app: { getPath: () => dir }, settings: { get: () => enabled }, agent, talk, parts: {},
      files: { roots: () => [root], open: (file) => { actions.push(['open', file]); } },
      shell: { showItemInFolder: (file) => { actions.push(['reveal', file]); } },
      home: { page: (_, handlers) => { page = handlers; }, tell: (_, view) => views.push(view), open() {} },
      onSettings: (fn) => { settings = fn; }, onQuit: (fn) => { quit = fn; },
    });
  } finally {
    Module._load = load;
  }
  t.after(async () => {
    quit();
    pack.library = old;
    await Promise.all(workers.map((w) => w.terminate()));
  });
  const { library } = part;
  async function update() {
    await library.update();
    if (library.status.state !== 'idle') await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('The worker did not finish indexing.')), 5000);
      const finished = ({ state }) => {
        if (state !== 'idle') return;
        clearTimeout(timeout);
        library.off('status', finished);
        resolve();
      };
      library.on('status', finished);
    });
  }
  return { a, b, root, save, library, page, update, actions, workers, views, agent, talk, skill: part.skill, switchTo(next) { enabled = next; settings(); } };
}

module.exports = { fixture };
