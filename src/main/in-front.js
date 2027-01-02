'use strict';
// What a question may be about that goes to the web chat: the title of the window in front, and its site. "Is that a good price?"
// over a shop is then no riddle there. Only these two go along, never what stands on the page, and nothing at all from a window that
// is none of his business: a private one, a password manager, one of his own private pages, or a place that they have left out.
const { isBrowser } = require('./apps');
const { pageTitle } = require('./guides');
const { short } = require('./outline');
const { tame } = require('./outside');
const { isProtected, version } = require('./private-view');
const { isPrivate } = require('./carry-over/private');
const { offLimits } = require('./text/selected');
const { skips } = require('./rewind/watcher');

const WAIT_MS = 300; // the answer does not wait any longer for it
const DESK = /^(?:program manager|desktop|task ?bar|)$/i, OWN = /^(?:bob|electron)$/i;
const MAIL = /\S+@\S+\.\S+/g;

const hostOf = (url) => {
  try {
    return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

/** @returns “Blue mug” on mugs.example, or '' */
async function inFront({ input, uia, settings }) {
  const w = input.front?.() || input.listWindows?.().find((x) => x.front), since = version();
  if (!w?.id || DESK.test((w.title || '').trim()) || OWN.test(w.exe || '') || isProtected(w.id) || offLimits(w)) return '';
  const left = skips(settings?.get('rewindSkip')), exe = (w.exe || '').toLowerCase().replace(/\.exe$/, '');
  if (left.includes(exe)) return '';
  let site = '';
  if (isBrowser(w)) {
    let timer;
    const bar = await Promise.race([
      Promise.resolve().then(() => uia.address(w.id, input.windowInfo(w.id), { privacy: true })).catch(() => null),
      new Promise((r) => (timer = setTimeout(r, WAIT_MS, null))),
    ]).finally(() => clearTimeout(timer));
    // Chrome does not say in its title that a window leaves no trace. Where nobody can tell, nothing goes along.
    if (bar?.hidden !== false || isProtected(w.id, since)) return '';
    site = hostOf(String(bar.address || '').trim());
    if (left.some((s) => s === site || site.endsWith(`.${s}`))) return '';
  }
  const title = short((pageTitle(w.title) || w.title).replace(MAIL, '').replace(/\s+/g, ' ').replace(/[\s–—|-]+$/, '').trim(), 90);
  return !title || isPrivate(title) ? site : `“${tame(title)}”${site ? ` on ${site}` : ` in ${w.exe || 'a program'}`}`;
}

module.exports = { inFront };
