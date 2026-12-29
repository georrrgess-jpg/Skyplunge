'use strict';
// Only this side of the worker boundary can choose or open a local file.
const path = require('node:path');
const { opendir } = require('node:fs/promises');
const { local, bytes, kindOf } = require('../doctor/source');
const { safeParent } = require('../evidence/local');
const kinds = ['csv', 'tsv', 'xlsx', 'xlsm'];
const maxFiles = 16, maxBytes = 16 * 1024 * 1024;
const rules = { kinds, most: 16, wrong: () => 'Choose CSV, TSV or Excel files saved as .xlsx or .xlsm.' };

async function directory(dir, signal) {
  // Validate the directory itself as an ancestor, before enumerating it.
  if (typeof dir !== 'string') throw Error('Choose a local folder.');
  const root = dir.replace(/[\\/]$/, '');
  await safeParent(root + path.sep + 'selection.csv', signal);
  if (!path.isAbsolute(dir)) throw Error('Use the full path to a folder on this PC.');
  const files = [];
  let seen = 0;
  for await (const entry of await opendir(dir)) {
    signal.throwIfAborted();
    if (++seen > 5000) throw Error('Choose a smaller folder or drop just the files you need.');
    if (!entry.name.startsWith('~$') && kinds.includes(kindOf(entry.name)) && !entry.isDirectory()) files.push(path.join(dir, entry.name));
    if (files.length > maxFiles) throw Error('Choose up to 16 spreadsheets together.');
  }
  if (!files.length) throw Error('I found no CSV or Excel files directly inside that folder.');
  return files.sort();
}

async function chosen(ctx, { files, folder, path: named }, signal) {
  if (named != null) files = await directory(named, signal);
  else if (!files) {
    const { dialog } = ctx.electron || require('electron');
    const got = await dialog.showOpenDialog(ctx.home.window(), folder
      ? { title: 'Choose a folder of spreadsheets', properties: ['openDirectory'] }
      : { title: 'Choose spreadsheets', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Spreadsheets', extensions: kinds }] });
    signal.throwIfAborted();
    if (got.canceled) return;
    files = folder ? await directory(got.filePaths[0], signal) : got.filePaths;
  }
  if (!Array.isArray(files) || !files.length || files.length > maxFiles || files.some((f) => typeof f !== 'string')) throw Error('Choose 1 to 16 files.');
  const picked = [], seen = new Set();
  let total = 0;
  for (const file of files) {
    const source = await local(file, rules, signal);
    // Include the inode to catch the same sheet dropped under two names.
    const key = source.stamp.split('-').slice(0, 2).join('-');
    if (seen.has(key)) throw Error('The same file was chosen twice. Keep just one copy.');
    seen.add(key);
    const data = await bytes(source, signal);
    if ((total += data.length) > maxBytes) throw Error('Choose up to 16 MB of spreadsheets in all.');
    picked.push({ name: source.name, kind: source.kind, data });
  }
  return picked;
}

function sample() {
  return [
    { name: 'Orders.csv', kind: 'csv', data: Buffer.from([
      'Date,Customer ID,Type,Amount USD',
      '2025-11-25,A1,Sale,150', '2025-12-01,C1,Sale,290', '2026-01-15,A1,Sale,260',
      '2026-01-22,B1,Sale,175', '2026-02-03,C1,Return,-65', '2026-02-10,C1,Sale,530',
      '2026-03-05,D1,Sale,320', '2026-03-17,A1,Sale,180', '2026-03-21,B1,Sale,220',
    ].join('\n')) },
    { name: 'Customers.csv', kind: 'csv', data: Buffer.from('Customer ID,Region\nA1,West\nB1,South\nC1,North\nD1,East') },
  ];
}

module.exports = { chosen, sample, directory };
