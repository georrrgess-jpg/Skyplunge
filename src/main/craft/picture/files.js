'use strict';
// Which files a source may name: whole paths on this PC, of pictures that the user has spoken of or that lie where people
// keep their pictures. An address on the internet or in the network is never one of them.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILE = process.platform === 'win32' ? /^[a-z]:[\\/](?![\\/])[^<>"|?*\x00-\x1f]+$/i : /^(?:\/(?!\/)|[a-z]:[\\/](?![\\/]))[^<>"|?*\x00-\x1f]+$/i;
const same = (s) => path.normalize(s).replace(/(?<![\\/])[\\/]+$/, '').toLowerCase();
const usual = () => {
  const roots = [os.homedir(), process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].filter(Boolean);
  return [...roots.flatMap((r) => ['Pictures', 'Downloads', 'Desktop', 'Documents'].map((d) => path.join(r, d))), path.join(os.tmpdir(), 'bob-craft')];
};

/** Whether a source may read this file. @param known all that was said and brought by other jobs */
function allowed(file, { known = '', dirs = usual() } = {}) {
  if (!FILE.test(file) || /(?:^|[\\/])\.\.?(?:[\\/]|$)/.test(file)) return false;
  const at = same(file);
  // Named as a whole: C:\Trip\cat.jpg in their words does not open up C:\Trip.
  const said = String(known).toLowerCase().replace(/[\\/]+/g, path.sep);
  for (let i = said.indexOf(at); i >= 0; i = said.indexOf(at, i + 1)) if (/^[\\/]?(?:$|[\s"'“”’,;:!?)\]]|\.(?:$|\s))/.test(said.slice(i + at.length, i + at.length + 3))) return true;
  let real = at;
  try { real = same(fs.realpathSync(file)); } catch {}
  return dirs.some((d) => { let r = same(d); try { r = same(fs.realpathSync(d)); } catch {} return real.startsWith(r + path.sep); });
}

/** Where only Bob writes: what other jobs of his have just made. */
const OWN = [path.join(os.tmpdir(), 'bob-craft')];

module.exports = { FILE, OWN, allowed, usual };
