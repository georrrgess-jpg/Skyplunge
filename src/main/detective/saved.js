'use strict';
const path = require('node:path');
const { Vault } = require('../connect/vault');
const { ownerOf } = require('../browser-link/activity');

function saved(ctx) {
  const vault = new Vault({ file: path.join(ctx.app.getPath('userData'), 'detective-private.json'), safe: (ctx.electron || require('electron')).safeStorage });
  const mine = () => vault.list('detective').filter((row) => row.owner === ownerOf(ctx));
  const read = (id) => {
    if (!mine().some((row) => row.id === id)) throw Error('That question is no longer available for this account.');
    return vault.secret(id);
  };
  return {
    list(privatePage = false) {
      return mine().map(({ id, added }) => ({ id, at: added, name: privatePage ? read(id).question : 'Saved number question' })).reverse();
    },
    put({ question, plan, schema }) {
      if (mine().length >= 40) throw Error('You have 40 saved questions. Remove one to make room.');
      // The question, headings and filters are encrypted together. The files,
      // paths, source rows and reports are never persisted.
      return vault.add({ kind: 'detective', owner: ownerOf(ctx) }, { question, plan, schema }).id;
    },
    drop(id) { if (mine().some((row) => row.id === id)) vault.remove(id); },
    read,
  };
}
module.exports = { saved };
