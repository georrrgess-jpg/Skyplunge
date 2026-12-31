'use strict';
// Reads and searches the user's documents, in a process of its own with the lowest
// priority: whatever a strange PDF does, Bob's bar goes on moving. It is told what
// to do by ./library.js and never asks for anything itself.
const os = require('os');
const fs = require('fs');
const { Index } = require('./index');
const { scan, news } = require('./scan');
const { under, present } = require('./scope');
const { extract, PICTURE } = require('./extract');

const port = process.parentPort || require('worker_threads').parentPort;
const say = (m) => port.postMessage(m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let index = null, going = null, again = null, stop = false;
let ease = 1; // how long it rests after working, as a multiple of the work: 0 when somebody waits for it
let at = { state: 'idle', done: 0, total: 0, cloud: 0, more: 0 };
let worked = 0, told = 0;

try {
  if (process.parentPort) os.setPriority(os.constants.priority.PRIORITY_LOW);
} catch {}

const tell = (now = false) => {
  if (!now && Date.now() - told < 400) return;
  told = Date.now();
  say({ event: 'status', status: { ...at, ...index.numbers() } });
};
/** Gives the PC back for a while, in proportion to what was taken. */
async function rest() {
  const took = Date.now() - worked;
  if (took > 12) await sleep(Math.min(4000, took * ease));
  else await new Promise(setImmediate);
  worked = Date.now();
}

/** Brings the index up to date: only what is new or has changed is read. */
async function update({ roots, skip = [], avoid = [], pictures = false }) {
  worked = Date.now();
  at = { ...at, state: 'looking', done: 0, total: 0 };
  tell(true);
  const { files, reached, cloud, more } = await scan(roots, { pause: rest, skip, pictures, cancelled: () => stop });
  if (stop) return;
  const known = index.known(), there = new Set(files.map((f) => f.file));
  // What is on a drive that is not plugged in is not gone. What is in a folder that they took out is.
  const within = (file, dirs) => dirs.some((dir) => under(file, dir));
  const gone = [...known.keys()].filter((f) => !there.has(f) && (within(f, reached) || !within(f, roots) || within(f, skip)));
  for (let i = 0; i < gone.length && !stop; i += 50) index.remove(gone.slice(i, i + 50)), await rest();
  const todo = news(files, known);
  at = { ...at, state: 'reading', done: 0, total: todo.length, cloud, more };
  tell(true);
  let room = index.room; // adding up all of it after every file would take longer than reading them
  for (const f of todo) {
    if (room <= 0 && (room = index.room) <= 0) {
      at.more += todo.length - at.done;
      break;
    }
    if (stop) return;
    let doc;
    say({ event: 'at', file: f.file }); // so that it is known which one it was if this is the end of me
    if (f.away) doc = { state: 'cloud' };
    else if (avoid.includes(f.file)) doc = { state: 'failed' };
    else {
      try {
        doc = await extract(f.file, { pause: rest });
        doc.state = stateOf(f.file, doc);
      } catch (e) {
        if (['EBUSY', 'EPERM', 'EACCES', 'ENOENT', 'ETIMEDOUT'].includes(e.code)) { // in use, or gone since; another time
          at.done++;
          continue;
        }
        doc = { state: e.locked ? 'locked' : 'failed' };
      }
    }
    if (stop) return;
    index.put(f, doc);
    at.done++;
    room -= (doc.passages || []).reduce((n, p) => n + p.text.length, 0);
    tell();
    await rest();
  }
}

const stateOf = (file, doc) => (doc.large ? 'large' : doc.passages.length ? 'ok' : !PICTURE.test(file) ? 'empty' : doc.scans.length ? 'wait' : 'blank');

async function keepUp(wish) {
  if (going) {
    again = wish;
    if (wish.changed) stop = true; // a folder may no longer be allowed
    return;
  }
  stop = false;
  const mine = (going = update(wish).catch((e) => say({ event: 'trouble', message: e.message })));
  await mine;
  going = null;
  say({ event: 'at', file: null });
  const next = again;
  again = null;
  if (next) return void keepUp(next);
  at = { ...at, state: 'idle', done: 0, total: 0, at: Date.now() };
  if (index && !stop) tell(true);
}

const DO = {
  open: ({ file }) => {
    index = new Index(file);
    return index.numbers();
  },
  update: (wish) => {
    ease = wish.by;
    void keepUp(wish);
  },
  ease: ({ by }) => void (ease = by),
  search: async ({ question, options }) => {
    const found = index.search(question, options);
    if (!options?.quoting) return found;
    // An unplugged drive stays searchable locally. Before sharing a quotation,
    // however, check that its document is still here.
    // Several passages often come from the same file. Check that file once.
    const unique = new Map(found.map((p) => [p.id, p]));
    await Promise.all([...unique.values()].map(async (p) => {
      if (!(await present(p.path, p.mtime)) || index?.path(p.id) !== p.path) unique.delete(p.id);
    }));
    return found.filter((p) => unique.has(p.id));
  },
  /** The next one for the reader of pictures. */
  waiting: ({ without }) => index.waiting(without),
  /** What it has found there: [[page, [{ text, head }]]]. Where the document has changed since, it has been read again already, and comes again. */
  seen: async ({ file, mtime, size, pages }) => {
    const known = index.entry(file);
    if (!known || known.mtime !== mtime || known.size !== size) return false;
    const { mtimeMs, size: now } = await fs.promises.stat(file).catch(() => ({}));
    if (now !== size || Math.abs(mtimeMs - mtime) > 1) return false;
    const doc = await extract(file, { pause: rest, seen: new Map(pages) }).catch(() => ({ passages: [], scans: [] }));
    if (stop || index?.entry(file)?.id !== known.id) return false;
    index.put({ file, mtime, size, root: known.root }, { ...doc, state: stateOf(file, doc) });
    tell(true);
    return true;
  },
  /** The words of one document, whether it is in the index or not. */
  words: async ({ file, lines = false }) => {
    const doc = await extract(file, { lines });
    return { scans: doc.scans, large: !!doc.large, passages: doc.passages, ...(lines && { tables: doc.tables || [], privateForm: !!doc.privateForm }) };
  },
  path: async ({ fileId, mtime }) => {
    const file = index.path(fileId);
    return (await present(file, mtime)) && index?.path(fileId) === file ? file : null;
  },
  status: () => ({ ...at, ...index.numbers() }),
  /** Waits for what is being read right now, so that nothing writes afterwards. */
  drop: async () => {
    stop = true;
    again = null;
    await going;
    index.drop();
    index = null;
  },
};

port.on('message', async (e) => {
  const { requestId, act, wish } = e.data || e;
  try {
    say({ requestId, value: await DO[act](wish) });
  } catch (err) {
    say({ requestId, error: err.message });
  }
});
