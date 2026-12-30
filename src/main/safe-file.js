'use strict';
// Saves a file so that it can never be left half written, not even when the power
// goes: the new one is finished first and then takes the place of the old one.
// And reads it again so that one which cannot be read is neither lost nor passed over in silence.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const OWN = 0o600; // nobody else on this computer needs to read it

/** They may read the reason, on a page or on the bar. */
const plainly = (e) => (e.code === 'ENOSPC' ? Object.assign(new Error('Your disk is full, so that could not be saved.'), { code: e.code }) : e);

/** Events: hurt({ file, from }) one that could not be read, unsaved({ file, code }) and what is kept in memory only now */
const news = new EventEmitter();
news.hurt = []; // those from before anybody listened

/** @param from 'copy' when an older one took its place */
function hurt(file, from = '') {
  news.hurt.push({ file, from });
  news.emit('hurt', { file, from });
}

const HELD = new Set(['EBUSY', 'EPERM', 'EACCES']); // a virus scanner or a sync program has it for a moment
const TRIES = 5, NAP_MS = 40; // so 200 ms at the most
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function textOf(file) {
  for (let i = 0; ; i++) {
    try {
      return fs.readFileSync(file, 'utf8');
    } catch (e) {
      if (!HELD.has(e.code) || i === TRIES) throw e;
      nap(NAP_MS);
    }
  }
}

/** Deletes a file, also when something else has it for a moment. */
function drop(file) {
  for (let i = 0; ; i++) {
    try {
      return fs.rmSync(file, { force: true });
    } catch (e) {
      if (!HELD.has(e.code) || i === TRIES) throw e;
      nap(NAP_MS);
    }
  }
}

/** Puts a copy beside it. Not at once: nothing at the start waits for it. */
const copies = new Map();
function keep(file, text) {
  clearTimeout(copies.get(file));
  const spare = `${file}.bak`, timer = setTimeout(async () => {
    const was = await fs.promises.readFile(spare, 'utf8').catch(() => '');
    if (copies.get(file) !== timer) return; // forgotten meanwhile, or there is a newer one
    if (was !== text) await fs.promises.writeFile(spare, text, { mode: OWN }).catch(() => {});
    if (copies.get(file) === timer) copies.delete(file);
    else if (!copies.has(file)) await fs.promises.rm(spare, { force: true }).catch(() => {});
  }, 2000);
  timer.unref();
  copies.set(file, timer);
}

/**
 * What is in one of his own files, or null when there is none yet. One that cannot be read, as after a power cut, is
 * put aside and never written over; `news` tells of it.
 * @param copy true, or (saved) => whether it is worth it: the file as it was at the last start that went well is kept beside it, and takes its place then
 * @param fits(saved) whether it is what it should be
 */
function read(file, { copy = false, fits = (v) => !!v && typeof v === 'object' } = {}) {
  const get = (f) => {
    const text = textOf(f), saved = JSON.parse(text);
    if (!fits(saved)) throw new Error('it holds something else');
    return { text, saved };
  };
  const spare = `${file}.bak`;
  try {
    const { text, saved } = get(file);
    if (typeof copy === 'function' ? copy(saved) : copy) keep(file, text);
    return saved;
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    console.error(`${path.basename(file)} could not be read:`, e.message);
    try {
      fs.copyFileSync(file, `${file}.broken`);
    } catch {} // it may be the disk itself
    let saved = null;
    try {
      if (copy) ({ saved } = get(spare));
    } catch {}
    hurt(file, saved ? 'copy' : '');
    return saved;
  }
}

/** A copy, what was put aside and a save that was cut off hold what the user may have deleted meanwhile. */
function forget(file) {
  clearTimeout(copies.get(file));
  copies.delete(file);
  let held = null;
  for (const end of ['.bak', '.broken', '.tmp', '.new']) {
    try {
      drop(`${file}${end}`);
    } catch (e) {
      held ||= e; // the others go all the same
    }
  }
  if (held) throw held;
}

const unsaved = (file, e) => (news.emit('unsaved', { file, code: e.code }), plainly(e));

const stuck = new Set(); // files that could not be replaced the last time either: nobody waits for those again and again

/** The new one takes the place of the old one, also when a virus scanner holds that for a moment. Everything stands still meanwhile, so not for long. */
function swap(tmp, file) {
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, file);
      return void stuck.delete(file);
    } catch (e) {
      if (!HELD.has(e.code) || i === TRIES || stuck.has(file)) throw e;
      nap(NAP_MS);
    }
  }
}

function writeSync(file, text) {
  const tmp = `${file}.tmp`;
  let ours = false;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const f = fs.openSync(tmp, 'w', OWN);
    ours = true;
    try {
      fs.writeFileSync(f, text);
      fs.fsyncSync(f);
    } finally {
      fs.closeSync(f);
    }
    try {
      swap(tmp, file);
      ours = false;
    } catch {
      stuck.add(file);
      fs.writeFileSync(file, text, { mode: OWN }); // it may not be replaced, but perhaps written into
    }
  } catch (e) {
    throw unsaved(file, e);
  } finally {
    // The key or a password may be in it, and nobody would ever look for it there.
    if (ours) try { drop(tmp); } catch {}
  }
}

/** Two at once for the same file would write into each other: the second waits, and of several that wait only the last counts. */
const lines = new Map(); // file -> { going, next }
function write(file, text, options) {
  const line = lines.get(file);
  if (!line) {
    const mine = {};
    lines.set(file, mine);
    return (mine.going = writeNow(file, text, options).finally(() => mine.next || lines.delete(file)));
  }
  if (line.next) {
    line.next.text = text;
    line.next.options = options;
    return line.next.done;
  }
  const next = (line.next = { text, options });
  next.done = line.going.catch(() => {}).then(() => {
    lines.delete(file);
    return write(file, next.text, next.options);
  });
  return next.done;
}

async function writeNow(file, text, options) {
  options?.signal?.throwIfAborted();
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.new`, f = await fs.promises.open(tmp, 'w', OWN).catch((e) => { throw unsaved(file, e); });
  try {
    try {
      await f.writeFile(text);
      await f.sync();
    } catch (e) {
      throw unsaved(file, e);
    } finally {
      await f.close();
    }
    if (options?.signal) {
      // An opt-in answer can be cancelled while its bytes are being staged.
      // The final consent check and atomic publication must share one turn.
      for (let i = 0; ; i++) {
        options.signal.throwIfAborted();
        await options.validate?.();
        options.signal.throwIfAborted();
        try {
          return void fs.renameSync(tmp, file);
        } catch (e) {
          if (!HELD.has(e.code) || i === TRIES) throw unsaved(file, e);
        }
        await new Promise((r) => setTimeout(r, NAP_MS));
      }
    }
    try {
      for (let i = 0; ; i++) {
        try {
          await fs.promises.rename(tmp, file);
          break;
        } catch (e) {
          if (!HELD.has(e.code) || i === TRIES) throw e;
          await new Promise((r) => setTimeout(r, NAP_MS));
        }
      }
    } catch {
      await fs.promises.writeFile(file, text, { mode: OWN }).catch((e) => { throw unsaved(file, e); });
      await fs.promises.unlink(tmp).catch(() => {});
    }
  } catch (error) {
    // A failed sync can still leave a complete unapproved result in the staging file.
    await fs.promises.unlink(tmp).catch(() => {});
    throw error;
  }
}

module.exports = { read, write, writeSync, keep, forget, drop, hurt, news };
