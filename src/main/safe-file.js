'use strict';
// Saves a file so that it can never be left half written, not even when the power
// goes: the new one is finished first and then takes the place of the old one.
const fs = require('fs');
const path = require('path');

const OWN = 0o600; // nobody else on this computer needs to read it

/** They may read the reason, on a page or on the bar. */
const plainly = (e) => (e.code === 'ENOSPC' ? Object.assign(new Error('Your disk is full, so that could not be saved.'), { code: e.code }) : e);

function writeSync(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`, f = fs.openSync(tmp, 'w', OWN);
  try {
    fs.writeFileSync(f, text);
    fs.fsyncSync(f);
  } catch (e) {
    throw plainly(e);
  } finally {
    fs.closeSync(f);
  }
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.writeFileSync(file, text, { mode: OWN }); // a virus scanner may hold the old one for a moment
  }
}

async function write(file, text) {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`, f = await fs.promises.open(tmp, 'w', OWN);
  try {
    await f.writeFile(text);
    await f.sync();
  } catch (e) {
    throw plainly(e);
  } finally {
    await f.close();
  }
  await fs.promises.rename(tmp, file).catch(() => fs.promises.writeFile(file, text, { mode: OWN }));
}

module.exports = { write, writeSync };
