'use strict';
// Opens what Bob or somebody he asked has made. Windows starts some files at a click on Open, so those are only shown in their
// folder, with a word about it: what is in them came out of a model, which may have read somebody else's words.
const path = require('path');
const { RUNS } = require('../undo/where');

const ALSO = /\.(?:py[cowz]?|pyzw|cjs|mjs|rbw?|pl|php|lua|tcl|bash|zsh|command|cdxml|ps1xml|psc1|hlp|vsix)$/i;
/** Whether Open would run it, or let something in it run. Windows drops dots and blanks at the end of a name, and what stands behind a colon is a stream of the file. */
function runs(file) {
  const base = path.win32.basename(String(file)), name = base.replace(/:.*$/, '').replace(/[. ]+$/, '');
  return [name, base.replace(/[. ]+$/, '')].some((n) => RUNS.test(n) || ALSO.test(n));
}

/** @returns '' or what to tell the user  @param ctx with files.open or shell */
async function openMade(ctx, file) {
  if (!runs(file)) {
    const said = await (ctx.files?.open ? ctx.files.open(file) : ctx.shell.openPath(file));
    return typeof said === 'string' ? said : '';
  }
  ctx.shell.showItemInFolder(file);
  return `“${path.basename(file)}” is something that runs, so I only show you where it is. Start it yourself if you want to.`;
}

module.exports = { runs, openMade };
