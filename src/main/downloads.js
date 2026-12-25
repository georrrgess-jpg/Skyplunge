'use strict';
// Whether a download has arrived. A browser shows that in a bubble of its own, which Windows often does not tell
// about, but the file itself does not lie: while it is coming in it has another ending, and it grows.
const fs = require('fs');
const path = require('path');

const COMING = /\.(?:crdownload|part|partial|opdownload|download|tmp)$/i;
const ABOUT = /\bdownloaded\b|\bdownloads? (?:is |has )?(?:complete\w*|finished|done|ready|over)\b|\bfinished downloading\b/i; // not "Download", which is a button
const FILE = /^[^\\/:*?"<>|]{1,120}\.[a-z\d]{1,8}$/i;

/** What lies in the folder: { name: { size, time } } */
async function list(dir) {
  const names = await fs.promises.readdir(dir).catch(() => []), out = {};
  await Promise.all(names.map(async (n) => {
    const s = await fs.promises.stat(path.join(dir, n)).catch(() => null);
    if (s?.isFile()) out[n] = { size: s.size, time: Math.max(s.mtimeMs, s.birthtimeMs) };
  }));
  return out;
}

const STEP = 16; // ms: the clock for files goes in steps, so a new file may look a little older than it is
const plain = (n) => n.toLowerCase().replace(/ \(\d+\)(?=\.[a-z\d]+$)/, ''); // "plan (1).pdf" is plan.pdf, once more

/**
 * Follows the folder for somebody who waits for words such as "Download complete" or "plan.pdf".
 * @param since only what has come in after this counts
 * @returns null when the words are about something else, or { arrived(): the name of the file or '', coming(): how much of it is there }
 */
function follow(dir, words, since) {
  const files = words.filter((w) => FILE.test(w)).map(plain);
  if (!dir || (!files.length && !words.some((w) => ABOUT.test(w)))) return null;
  const now = async () => Object.entries(await list(dir)).filter(([, f]) => f.time >= since - STEP);
  return {
    arrived: async () => {
      const all = await now();
      if (all.some(([n]) => COMING.test(n))) return '';
      return all.filter(([n, f]) => f.size > 0 && (!files.length || files.includes(plain(n)))).sort((a, b) => b[1].time - a[1].time)[0]?.[0] || '';
    },
    coming: async () => (await now()).filter(([n]) => COMING.test(n)).map(([, f]) => `${(f.size / 1048576).toFixed(2)} MB have come in`).join(' / '),
  };
}

module.exports = { follow };
