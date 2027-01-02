'use strict';
// A home folder of the tests' own, so that none of them sees the files of whoever runs them: OneDrive, the history
// of the browsers, the Recycle Bin, and what is open or selected in File Explorer. `npm test` loads it before
// everything else and rig.js loads it as well, for a single file. Programs that a test starts inherit it.
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const env = process.env;
// Nor does a test depend on the hour at which somebody runs it. A page or a program that is only looked at keeps the real time.
if (!process.execArgv.includes('--test') && (env.BOB_TEST_NOW || env.NODE_TEST_CONTEXT || /\.test\.js$/.test(process.argv[1]))) require('./daytime');
if (!env.BOB_TEST_HOME) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-home-')), real = os.homedir();
  const local = path.join(home, 'AppData', 'Local'), roaming = path.join(home, 'AppData', 'Roaming');
  for (const dir of [local, roaming, ...['Desktop', 'Documents', 'Downloads', 'Pictures', 'Music', 'Videos'].map((n) => path.join(home, n))]) fs.mkdirSync(dir, { recursive: true });
  // What was downloaded for the tests is still found, or each run would fetch it again.
  const cache = process.platform === 'win32' ? env.LOCALAPPDATA || path.join(real, 'AppData', 'Local') : process.platform === 'darwin' ? path.join(real, 'Library', 'Caches') : env.XDG_CACHE_HOME || path.join(real, '.cache');
  env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(cache, 'ms-playwright');
  env.electron_config_cache ||= process.platform === 'win32' ? path.join(cache, 'electron', 'Cache') : path.join(cache, 'electron');

  const { root } = path.parse(home), own = { HOME: home, USERPROFILE: home, HOMEDRIVE: root.replace(/[\\/]$/, ''), HOMEPATH: home.slice(root.length - 1), APPDATA: roaming, LOCALAPPDATA: local, XDG_DATA_HOME: path.join(home, '.local', 'share') };
  const names = [...Object.keys(own), 'OneDrive', 'OneDriveCommercial', 'OneDriveConsumer'];
  env.BOB_TEST_REAL = JSON.stringify(Object.fromEntries(names.filter((n) => env[n] !== undefined).map((n) => [n, env[n]])));
  for (const n of names) delete env[n];
  Object.assign(env, own, { BOB_TEST_HOME: home });
  process.on('exit', () => {
    try {
      fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    } catch {} // Windows sweeps its folder for temporary files itself
  });
}

// These ask the real desktop, whatever the folders are called: what is open in Explorer and Office, and how bright the screen is to be.
const DESKTOP = /Shell\.Application|WmiSetBrightness/;
const { execFile } = childProcess;
const quiet = (file, args, ...rest) => {
  if (!Array.isArray(args) || !args.some((a) => DESKTOP.test(a))) return execFile(file, args, ...rest);
  const done = rest.findLast((a) => typeof a === 'function');
  setImmediate(() => done?.(null, '', ''));
  return undefined;
};
childProcess.execFile = Object.defineProperties(quiet, Object.getOwnPropertyDescriptors(execFile));

// Each drive has its own bin, wherever the home folder is. A test that needs one puts a pretend one here.
require('../src/main/undo/bin').places = async () => [];

// Simulate teaching and tutorial events explicitly. A temporary home cannot isolate real Windows input.
require('../src/main/input/watch').Watch.prototype.start = function () { this.stop(); };

/** The surroundings as they were, only for finding a tool that is installed for all of the PC. */
const outside = () => {
  const all = { ...env };
  for (const n of ['HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'XDG_DATA_HOME']) delete all[n];
  return Object.assign(all, JSON.parse(env.BOB_TEST_REAL || '{}'));
};

// A restart test attaches two fixtures to the same profile. Only the last
// fixture to finish flushing its writers can remove their shared directory.
const profiles = new Map();
function shareProfile(dir) {
  profiles.set(dir, (profiles.get(dir) || 0) + 1);
  return function lastToClose() {
    const left = profiles.get(dir) - 1;
    if (!left) return profiles.delete(dir);
    profiles.set(dir, left);
    return false;
  };
}

module.exports = { home: env.BOB_TEST_HOME, outside, shareProfile };
