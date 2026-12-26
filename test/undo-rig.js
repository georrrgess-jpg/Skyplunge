'use strict';
// For the tests of undo: a home folder of its own with a pretend Recycle Bin, and Bob in it.
require('./own-home');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Disk, parse } = require('../src/main/undo/disk');
const { Where } = require('../src/main/undo/where');
const { Journal } = require('../src/main/undo/journal');
const { Back } = require('../src/main/undo/back');
const bin = require('../src/main/undo/bin');

/** A home of its own, with a pretend Recycle Bin that is laid out as the one of Windows. */
function home(t, tree = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-undo-')));
  const user = path.join(dir, 'Dana'), trash = path.join(dir, 'bin');
  for (const d of [user, trash, ...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos'].map((n) => path.join(user, n))]) fs.mkdirSync(d);
  const at = (p) => path.join(user, ...p.split('/'));
  const put = (p, text = p, time) => {
    fs.mkdirSync(path.dirname(at(p)), { recursive: true });
    fs.writeFileSync(at(p), text);
    if (time) fs.utimesSync(at(p), new Date(time), new Date(time));
  };
  for (const [p, v] of Object.entries(tree)) Array.isArray(v) ? put(p, ...v) : put(p, v);
  let n = 0;
  const { trash: was, places } = bin;
  bin.places = async () => [trash];
  const throwAway = (bin.trash = async (file) => {
    const id = `${String(++n).padStart(6, '0')}${path.extname(file)}`, name = Buffer.from(`${file}\0`, 'utf16le'), note = Buffer.alloc(28);
    note.writeBigInt64LE(2n, 0);
    note.writeBigInt64LE(BigInt(fs.statSync(file).size), 8);
    note.writeBigInt64LE(BigInt(Date.now() + 11644473600000) * 10000n, 16);
    note.writeInt32LE(name.length / 2, 24);
    fs.writeFileSync(path.join(trash, `$I${id}`), Buffer.concat([note, name]));
    fs.renameSync(file, path.join(trash, `$R${id}`));
  });
  t.after(() => {
    Object.assign(bin, { trash: was, places });
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const where = new Where({ home: user, cloud: [], folder: () => null });
  const journal = new Journal(path.join(dir, 'journal'));
  const back = new Back(journal);
  let job = journal.begin({ text: 'a job', how: 'job' });
  const disk = new Disk({ where, note: (s) => journal.step(job, s), mark: (s, m) => journal.mark(job, s, m) });
  const run = async (line) => (await disk.plan(parse(line, (s) => s.replace(/\\n/g, '\n')))).run();
  const ls = (p = '') => fs.readdirSync(at(p)).sort();
  const read = (p) => fs.readFileSync(at(p), 'utf8');
  return { dir, user, trash, throwAway, at, put, where, journal, back, disk, run, ls, read, plan: (line) => disk.plan(parse(line)), next: () => (job = journal.begin({ text: 'another', how: 'job' })), get job() { return job; } };
}


/**
 * Bob with his task list and undo, in that home folder. `settings` is what he is set to,
 * `ask` what the user answers, and `folder` the one that File Explorer shows.
 */
async function bob(t, tree, options) {
  const { whole } = require('./whole');
  const h = home(t, tree), b = await whole(t, options);
  const values = { approval: options?.approval || 'risky', keepUndo: 7, ...options?.settings }, get = b.agent.settings.get;
  b.agent.settings.get = (k) => (k in values ? values[k] : get(k));
  b.talk.on('prefer', (patch) => Object.assign(values, patch));
  const own = path.join(h.dir, 'bob'), pages = {}, told = [], quit = [], opened = [], parts = { tasks: b.api };
  fs.mkdirSync(own, { recursive: true });
  const make = () => require('../src/main/parts/undo')({
    app: { getPath: (n) => ({ home: h.user, userData: own })[n] || h.at(n.charAt(0).toUpperCase() + n.slice(1)) },
    shell: { trashItem: h.throwAway }, settings: b.agent.settings, input: b.input, uia: b.uia, agent: b.agent, talk: b.talk, files: b.files, parts, onQuit: (fn) => quit.push(fn),
    home: { page: (n, handlers) => (pages[n] = handlers), tell: (n) => told.push(n), open: (n) => opened.push(n) },
  });
  const undo = make().inside;
  undo.watch.folders = async () => (b.folder ? [{ id: '7', name: path.basename(b.folder), path: b.folder }] : []);
  t.after(() => quit.forEach((fn) => fn()));
  /** What is said, and everything that comes of it. @returns what Bob answered last */
  const say = async (text) => {
    const n = b.captions.length;
    await b.talk.submit(text);
    await b.idle();
    await undo.settled();
    return b.captions.slice(n).at(-1);
  };
  return Object.assign(b, { ...h, own, values, parts, page: pages.history, told, opened, undo, tell: say, job: () => undo.journal.jobs[0] });
}

module.exports = { home, bob };
