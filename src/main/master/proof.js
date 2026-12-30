'use strict';
// Whether a stage has worked, seen the way it looked when it was shown: a new file, one that is gone, a title, a word.
// All of it is looked up on this PC. A file is certain; a word may be another one today, so it only raises doubts.
const fs = require('fs');
const { sleep, Aborted } = require('../input');
const { fill } = require('../teach/lines');

const EVERY_MS = 120;
const at = async (file) => fs.promises.stat(file).catch(() => null);

/** The proofs of a stage with the values in them. @returns [{ is, text, file }] */
function filled(stage, values, places) {
  return stage.proof.map((p) => {
    const text = fill(`proof ${p.text}`, values).slice(6);
    return { is: p.is, text, ...(p.is === 'word' || p.is === 'title' ? {} : { file: places.full(text) }) };
  });
}

/** How the files were before, so that an old one is not taken for a new one. */
async function before(proofs) {
  return Promise.all(proofs.map(async (p) => { const s = p.file && (await at(p.file)); return s ? { time: s.mtimeMs, size: s.size, ino: s.ino } : null; }));
}

/**
 * @param was from before()  @param ms how long to wait for it
 * @returns { ok, sure: a file has shown it, missing: [proof] }
 */
async function shown(proofs, was, { ms = 4000, signal, uia, input } = {}) {
  let open = proofs.map((p, i) => ({ p, was: was?.[i] || null })), last = null;
  for (const end = Date.now() + ms; ; await sleep(EVERY_MS)) {
    if (signal?.aborted) throw new Aborted();
    const still = [];
    for (const o of open) {
      const { p } = o, s = p.file && (await at(p.file));
      let ok;
      if (p.is === 'nofile') ok = !s;
      else if (p.file) {
        ok = !!s && (s.isDirectory() || s.size > 0) && (!o.was || s.mtimeMs !== o.was.time || s.ino !== o.was.ino || s.size !== o.was.size);
        // A big file grows for a while: it is there once it has stopped.
        if (ok && !s.isDirectory() && o.size !== s.size) { ok = false; o.size = s.size; }
      } else ok = (input?.foregroundTitle?.() || '').toLowerCase().includes(p.text.toLowerCase()) || !!(await uia?.sees?.(input.foreground(), [p.text])?.catch?.(() => false));
      if (!ok) still.push(o);
    }
    last = open = still;
    if (!open.length || Date.now() >= end) break;
  }
  const missing = last.map((o) => o.p), files = proofs.filter((p) => p.file);
  return { ok: !missing.length, sure: files.length > 0 && !missing.some((p) => p.file), missing };
}

/** "There is a new file “beach.png” in Pictures" */
function words(p, say = (t) => t) {
  const name = say(p.text.split('/').at(-1)), dir = say(p.text.split('/').slice(0, -1).join('/'));
  return { file: `“${name}” is in ${dir || 'your files'}`, nofile: `“${name}” is no longer in ${dir}`, changed: `“${name}” in ${dir} was saved just now`, word: `it says “${say(p.text)}”`, title: `the window is called “${say(p.text)}”` }[p.is] || '';
}

module.exports = { filled, before, shown, words };
