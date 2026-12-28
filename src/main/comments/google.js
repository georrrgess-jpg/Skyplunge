'use strict';
// A document of Google Docs: its own download as Word, through the browser in which one is signed in already. Then it goes
// on like any other Word document.
const path = require('node:path');
const { recentFiles } = require('../downloads');

/** @returns the address under which Google hands the document out as Word, or '' */
function address(link) {
  const m = /^(?:https?:\/\/)?docs\.google\.com\/(?:a\/[\w.-]+\/)?document\/(?:u\/\d+\/)?d\/([\w-]{20,120})(?=[/?#]|$)/i.exec(String(link || '').trim());
  return m ? `https://docs.google.com/document/d/${m[1]}/export?format=docx` : '';
}
/** Waits for the file in Downloads. @returns its path */
async function arrived(dir, since, signal, { seconds = 75, pause = 700 } = {}) {
  const until = Date.now() + seconds * 1000;
  let last = '';
  while (Date.now() < until) {
    signal.throwIfAborted();
    const got = (await recentFiles(dir, since, (n) => /\.docx$/i.test(n) && !n.startsWith('~$'))).filter((f) => f.size > 0).sort((a, b) => b.time - a.time)[0];
    const now = got ? `${got.name}|${got.size}` : '';
    if (now && now === last) return path.join(dir, got.name); // it has stopped growing
    last = now;
    await new Promise((r) => setTimeout(r, pause));
  }
  throw Error('Nothing came into your Downloads folder. Sign in to Google in your browser and try again, or choose File, Download, Microsoft Word in the document and drop the file here.');
}
module.exports = { address, arrived };
