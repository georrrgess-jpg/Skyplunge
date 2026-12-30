'use strict';
// Google Docs, Sheets and Slides have no way in from outside without an account, so there text goes in by one
// paste. That needs the cursor in the document: from the address bar or the box for its name it gets back here.
const { appOf } = require('../guides');
const { Aborted, sleep } = require('../input');

const GOOGLE = new Set(['gdocs', 'gsheets', 'gslides']);
const EDIT = 50004;
const BESIDE = /^(?:address and search bar|rename|menus?\b.*|search the menus.*)$/i; // what Chrome, Edge and Google call them
const LANDS_MS = 400;

/** Puts the cursor back into the document when it is in one of those boxes. It never clicks. @returns true when it had to */
async function toEditor(bob, signal) {
  const { uia, input } = bob;
  if (!GOOGLE.has(appOf(bob.front()))) return;
  const inBox = async () => {
    const now = await uia.focused?.();
    if (signal?.aborted) throw new Aborted();
    return now?.type === EDIT && BESIDE.test(now.name || '') ? now.name : '';
  };
  let name = await inBox();
  if (!name) return;
  // Escape closes the box of the document. In the address bar it only takes back what was typed; F6 goes on to the page.
  for (const key of /^address/i.test(name) ? ['esc', 'f6', 'f6'] : ['esc', 'esc']) {
    await input.combo([key], signal);
    for (const end = Date.now() + LANDS_MS; name && Date.now() < end; ) {
      await sleep(40);
      name = await inBox();
    }
    if (!name) return true;
  }
  throw new Error(`the cursor is in the box “${name}” and not in the document, so nothing was put in; click into the document first`);
}

module.exports = { toEditor };
