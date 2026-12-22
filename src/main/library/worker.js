'use strict';
// Reads and searches the user's documents, in a process of its own with the lowest
// priority: whatever a strange PDF does, Bob's bar goes on moving. It is told what
// to do by ./library.js and never asks for anything itself.
const os = require('os');
const { Index } = require('./index');
const { scan } = require('./scan');
const { extract } = require('./extract');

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
async function update({ roots, skip = [], avoid = [] }) {
  worked = Date.now();
  at = { ...at, state: 'looking', done: 0, total: 0 };
  tell(true);
  const { files, reached, cloud, more } = await scan(roots, { pause: rest, skip });
  if (stop) return;
  const known = index.known(), there = new Set(files.map((f) => f.file));
  // What is on a drive that is not plugged in is not gone. What is in a folder that they took out is.
  const under = (file, dirs) => dirs.some((d) => file.startsWith(d.endsWith('/') || d.endsWith('\\') ? d : d + require('path').sep));
  const gone = [...known.keys()].filter((f) => !there.has(f) && (under(f, reached) || !under(f, roots) || under(f, skip)));
  for (let i = 0; i < gone.length && !stop; i += 50) index.remove(gone.slice(i, i + 50)), await rest();
  const todo = files.filter((f) => {
    const k = known.get(f.file);
    return !k || Math.abs(k.mtime - f.mtime) > 1 || k.size !== f.size;
  });
  at = { ...at, state: 'reading', done: 0, total: todo.length, cloud, more };
  tell(true);
  for (const f of todo) {
    if (stop) return;
    let doc;
    say({ event: 'at', file: f.file }); // so that it is known which one it was if this is the end of me
    if (avoid.includes(f.file)) doc = { state: 'failed' };
    else {
      try {
        doc = await extract(f.file, { pause: rest });
        doc.state = doc.large ? 'large' : doc.passages.length ? 'ok' : 'empty';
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
    tell();
    await rest();
    if (at.done % 200 === 0 && index.full) {
      at.more += todo.length - at.done;
      break;
    }
  }
  say({ event: 'at', file: null });
}

async function keepUp(wish) {
  if (going) return void (again = wish);
  stop = false;
  const mine = (going = update(wish).catch((e) => say({ event: 'trouble', message: e.message })));
  await mine;
  going = null;
  at = { ...at, state: 'idle', done: 0, total: 0, at: Date.now() };
  if (index) tell(true);
  const next = again;
  again = null;
  if (next) keepUp(next);
}

const DO = {
  open: ({ file }) => {
    index = new Index(file);
    return index.numbers();
  },
  update: (wish) => void keepUp(wish),
  ease: ({ by }) => void (ease = by),
  search: ({ question, options }) => index.search(question, options),
  path: ({ id }) => index.path(id),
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
  const { id, act, ...wish } = e.data || e;
  try {
    say({ id, value: await DO[act](wish) });
  } catch (err) {
    say({ id, error: err.message });
  }
});
