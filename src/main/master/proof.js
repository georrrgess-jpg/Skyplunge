'use strict';
// Whether a stage has worked, seen the way it looked when it was shown: a new file, one that is gone, a title, a word.
// All of it is looked up on this PC. A file is certain; a word may be another one today, so it only raises doubts.
const fs = require('fs');
const path = require('path');
const { sleep, Aborted } = require('../input');
const { fill } = require('../teach/lines');

const EVERY_MS = 120;
const at = async (file) => fs.promises.stat(file).catch((e) => e.code === 'ENOENT' ? null : { unknown: true });
/** What is in a file, in short; '' for one that is too large to read just for this. */
const sum = async (file, size) => (size > 2e7 ? '' : fs.promises.readFile(file).then((b) => require('crypto').createHash('sha1').update(b).digest('hex'), () => ''));

/** The files of a kind in a folder, for "*.pdf": what a web page calls its download is not known before. */
const names = async (file) => fs.promises.readdir(path.dirname(file)).then((list) => new Set(list.filter((n) => n.toLowerCase().endsWith(path.basename(file).slice(1).toLowerCase()))), () => null);

/** The proofs of a stage with the values in them. @returns [{ is, text, file }] */
function filled(stage, values, places) {
  return stage.proof.map((p) => {
    const text = fill(`proof ${p.text}`, values).slice(6);
    return { is: p.is, text, ...(p.is === 'word' || p.is === 'title' ? {} : { file: places.full(text) }) };
  });
}

/** How the files were before, so that an old one is not taken for a new one. */
async function before(proofs) {
  return Promise.all(proofs.map(async (p) => { if (p.is === 'any') return { names: await names(p.file) }; const s = p.file && (await at(p.file)); return s?.unknown ? s : s ? { ...(p.is === 'changed' ? { sum: await sum(p.file, s.size) } : {}), time: s.mtimeMs, size: s.size, ino: s.ino } : null; }));
}

/**
 * @param was from before()  @param ms how long to wait for it
 * @returns { ok, sure: a file has shown it, missing: [proof] }
 */
async function shown(proofs, was, { ms = 4000, signal, uia, input } = {}) {
  const checks = proofs.map((p, i) => ({ p, was: was?.[i] || null }));
  let missing;
  for (const end = Date.now() + ms; ; await sleep(EVERY_MS)) {
    if (signal?.aborted) throw new Aborted();
    missing = [];
    for (const o of checks) {
      const { p } = o;
      let file = p.file, ok = false;
      if (p.is === 'any') {
        delete p.found;
        const list = await names(p.file);
        const fresh = o.was?.names && list ? [...list].filter((n) => !o.was.names.has(n)) : [];
        if (fresh.length !== 1) { o.stamp = null; missing.push(p); continue; }
        file = path.join(path.dirname(p.file), fresh[0]);
      }
      if (file) {
        // Check all files together. Losing the first output while waiting for the
        // second undoes its proof. A permissions error never proves a deletion.
        const s = await at(file);
        if (p.is === 'nofile') ok = !!o.was && !o.was.unknown && s === null;
        else if (s && !s.unknown && !o.was?.unknown) {
          ok = (s.isDirectory() ? p.is !== 'any' : s.isFile() && s.size > 0) &&
            (!o.was || s.mtimeMs !== o.was.time || s.ino !== o.was.ino || s.size !== o.was.size);
          const stamp = [file, s.ino, s.mtimeMs, s.size].join('\0');
          if (ok && !s.isDirectory() && stamp !== o.stamp) ok = false;
          o.stamp = stamp;
          if (ok && p.is === 'changed' && o.was?.sum && s.size === o.was.size) {
            const now = await sum(file, s.size);
            ok = !!now && now !== o.was.sum;
          }
          if (ok && p.is === 'any') p.found = file;
        } else o.stamp = null;
      } else {
        const id = input?.foreground?.(), title = input?.foregroundTitle?.() || '';
        const want = p.text?.trim().toLowerCase();
        // “Unsent” and “Not sent” do not confirm “Sent”. Check actual
        // labels, never an arbitrary substring of a button or error.
        ok = !!want && title.toLowerCase().split(/\s+[-–—|]\s+/).some(part => part.trim() === want);
        if (!ok && want && p.is === 'word' && id && uia?.find) {
          const hit = await uia.find(id, [p.text], { exact: true, types: new Set([50020, 50026, 50033, 50035]) }).catch(() => null);
          ok = !!hit && !hit.away && !hit.many && hit.name?.trim().toLowerCase() === want;
        }
        if (!id || id !== input?.foreground?.()) ok = false;
      }
      if (!ok) missing.push(p);
    }
    if (signal?.aborted) throw new Aborted();
    if (!missing.length || Date.now() >= end) break;
  }
  return { ok: !missing.length, sure: proofs.some((p) => p.file) && !missing.some((p) => p.file), missing };
}

/** "There is a new file “beach.png” in Pictures" */
function words(p, say = (t) => t) {
  const name = say(p.text.split('/').at(-1)), dir = say(p.text.split('/').slice(0, -1).join('/'));
  return { any: `there is a new ${name.slice(2).toUpperCase()} in ${dir}`, file: `“${name}” is in ${dir || 'your files'}`, nofile: `“${name}” is no longer in ${dir}`, changed: `“${name}” in ${dir} was saved just now`, word: `it says “${say(p.text)}”`, title: `the window is called “${say(p.text)}”` }[p.is] || '';
}

module.exports = { filled, before, shown, words };
