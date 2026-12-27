'use strict';
// Whether a download has arrived. A browser shows that in a bubble of its own, which Windows often does not tell
// about, but the file itself does not lie: while it is coming in it has another ending, and it grows.
const fs = require('fs');
const path = require('path');

const COMING = /\.(?:crdownload|part|partial|opdownload|download|tmp)$/i;
const ABOUT = /\bdownloaded\b|\bdownloads? (?:is |has )?(?:complete\w*|finished|done|ready|over)\b|\bfinished downloading\b/i; // not "Download", which is a button
const FILE = /^[^\\/:*?"<>|]{1,120}\.[a-z\d]{1,8}$/i;

const STEP = 16; // ms: a new file may look a little older than it is
const TOGETHER = 16;
/** Filter the names before asking Windows for sizes and dates. A crowded folder should not fill the I/O queue. */
async function* recentIn(dir, since, acceptsName = () => true, names) {
  const candidates = (names || await fs.promises.readdir(dir).catch(() => [])).filter(acceptsName);
  for (let i = 0; i < candidates.length; i += TOGETHER) {
    const part = candidates.slice(i, i + TOGETHER);
    const stats = await Promise.all(part.map((name) => fs.promises.stat(path.join(dir, name)).catch(() => null)));
    for (const [j, s] of stats.entries()) {
      if (!s?.isFile()) continue;
      const time = Math.max(s.mtimeMs, s.birthtimeMs || 0);
      if (time >= since - STEP) yield { name: part[j], size: s.size, time, mtime: s.mtimeMs, created: s.birthtimeMs || time };
    }
  }
}

const recentFiles = (dir, since, acceptsName, names) => Array.fromAsync(recentIn(dir, since, acceptsName, names));

/** A later installer or archive means "the file I just downloaded" is not the indexed document. */
async function hasNewerFile(dir, after) {
  const finished = (name) => !COMING.test(name) && !/^(?:\.|~\$|desktop\.ini$|thumbs\.db$)/i.test(name);
  for await (const f of recentIn(dir, after, finished)) if (f.mtime > after) return true;
  return false;
}

const plain = (n) => n.toLowerCase().replace(/ \(\d+\)(?=\.[a-z\d]+$)/, ''); // "plan (1).pdf" is plan.pdf, once more

/**
 * Follows the folder for somebody who waits for words such as "Download complete" or "plan.pdf".
 * @param since only what has come in after this counts
 * @returns null when the words are about something else, or check() for the name and progress from the same look
 */
function follow(dir, words, since) {
  const files = new Set(words.filter((w) => FILE.test(w)).map(plain));
  if (!dir || (!files.size && !words.some((w) => ABOUT.test(w)))) return null;
  const check = async (progressOnly = false) => {
    const names = await fs.promises.readdir(dir).catch(() => []);
    // A partial download may still be named "Unconfirmed 12", even when we know the final name.
    const partial = await recentFiles(dir, since, (name) => COMING.test(name), names);
    const coming = partial.map((f) => `${(f.size / 1048576).toFixed(2)} MB have come in`).join(' / ');
    if (coming || progressOnly) return { arrived: '', coming };
    const done = await recentFiles(dir, since, (name) => !COMING.test(name) && (!files.size || files.has(plain(name))), names);
    const last = done.reduce((best, f) => f.size && (!best || f.time > best.time) ? f : best, null);
    return { arrived: last?.name || '', coming: '' };
  };
  return { check, arrived: async () => (await check()).arrived, coming: async () => (await check(true)).coming };
}

module.exports = { follow, recentFiles, hasNewerFile, originalName: plain, STEP };
