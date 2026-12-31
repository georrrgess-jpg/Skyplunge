'use strict';
// Register only Bob's native messaging host for the selected browser and user.
// Browser approval, extension installation and site access stay in the browser.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { writeSync } = require('../safe-file');
const { keeper } = require('./folder');

const NAME = 'com.skyplunge.bob';
const CHROMIUM = 'jijickbbihkinhfaedbphfjhelpidnhi', FIREFOX = 'bob-browser@skyplunge.com';
const BROWSERS = {
  chrome: { vendor: 'Google\\Chrome', page: 'chrome://extensions/', name: 'Chrome' },
  edge: { vendor: 'Microsoft\\Edge', page: 'edge://extensions/', name: 'Edge' },
  firefox: { vendor: 'Mozilla', page: 'about:debugging#/runtime/this-firefox', name: 'Firefox' },
};
const choices = Object.keys(BROWSERS);

// Keep Unicode paths intact. Never run a shell or write to machine or policy keys.
function windowsRegistry() {
  const registry = require('koffi').load('advapi32.dll'), user = -2147483647;
  const get = registry.func('int32 __stdcall RegGetValueW(intptr root, str16 key, str16 name, uint32 flags, void *type, void *data, _Inout_ uint32 *size)');
  const set = registry.func('int32 __stdcall RegSetKeyValueW(intptr root, str16 key, str16 name, uint32 type, void *data, uint32 size)');
  const remove = registry.func('int32 __stdcall RegDeleteKeyValueW(intptr root, str16 key, str16 name)');
  return {
    read(key) {
      const data = Buffer.alloc(65536), size = [data.length];
      const code = get(user, key, '', 2, null, data, size); // REG_SZ only
      if (code === 2) return null;
      if (code) throw new Error('Cannot check the browser link.');
      return data.toString('utf16le', 0, size[0] - 2);
    },
    write(key, file) {
      const data = Buffer.from(file + '\0', 'utf16le');
      if (set(user, key, '', 1, data, data.length)) throw new Error('Cannot register the browser link.');
    },
    remove(key) {
      // Leave unrelated values and subkeys alone.
      if (remove(user, key, '')) throw new Error('Cannot remove the browser link.');
    },
  };
}

function manifest(browser, exe) {
  return JSON.stringify({
    name: NAME, description: 'Bob for Browser', type: 'stdio', path: exe,
    ...(browser === 'firefox' ? { allowed_extensions: [FIREFOX] } :
      { allowed_origins: ['chrome-extension://' + CHROMIUM + '/'] }),
  }, null, 2);
}

function validExtension(browser, folder) {
  try {
    const ext = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
    if (!Array.isArray(ext.permissions) || !ext.permissions.includes('nativeMessaging')) return false;
    if (browser === 'firefox') return ext.browser_specific_settings?.gecko?.id === FIREFOX;
    const hex = createHash('sha256').update(Buffer.from(ext.key, 'base64')).digest('hex').slice(0, 32);
    return Array.from(hex, (c) => 'abcdefghijklmnop'[parseInt(c, 16)]).join('') === CHROMIUM;
  } catch { return false; }
}

function createSetup(ctx, resources, registry = windowsRegistry()) {
  const exe = path.join(resources, 'browser-host-63', 'BobBrowserHost.exe');
  const home = ctx.app.getPath('userData'), dir = path.join(home, 'browser-host');
  if ([dir, exe].some((p) => !path.isAbsolute(p) || p.startsWith('\\\\'))) throw new Error('Choose a local installation.');
  const files = keeper(path.join(resources, 'browser-63'), path.join(home, 'browser-extension'));
  function target(browser) {
    if (!choices.includes(browser)) throw new Error('Choose Chrome, Edge or Firefox.');
    const { vendor, page, name } = BROWSERS[browser];
    const key = 'Software\\' + vendor + '\\NativeMessagingHosts\\' + NAME;
    return { key, file: path.join(dir, browser, NAME + '.json'), folder: files.at(browser), page, name };
  }

  function check(browser) {
    const { key, file } = target(browser);
    if (!fs.existsSync(file)) return { configured: false };
    const configured = registry.read(key) === file;
    const ready = configured && fs.existsSync(exe) && fs.statSync(file).size < 8192 &&
      fs.readFileSync(file, 'utf8') === manifest(browser, exe);
    return { configured, ready };
  }

  /** What a check-up needs to know. Looks only. `link`: 'none', 'ours', 'moved' to an older Bob folder, 'missing' from Windows or 'other' */
  function inspect(browser) {
    const { key, file } = target(browser);
    const old = registry.read(key), mine = fs.existsSync(file);
    const link = old !== null && old !== file ? 'other' : !mine ? 'none' : old === null ? 'missing' : check(browser).ready ? 'ours' : 'moved';
    return { link, program: fs.existsSync(exe) && validExtension(browser, files.from(browser)), files: files.same(browser),
      version: files.version(browser), latest: files.latest(browser) };
  }

  function install(browser) {
    const { file, key, folder } = target(browser);
    if (!fs.existsSync(exe) || !validExtension(browser, files.from(browser)))
      return 'This copy of Bob is missing the matching browser files. Rebuild or reinstall Bob.';
    const old = registry.read(key);
    if (old !== null && old !== file) return 'Another copy of Bob has this link. Remove it in that copy first.';
    files.refresh(browser);
    if (!validExtension(browser, folder)) throw new Error('The browser files could not be verified.');
    if (old && check(browser).ready) return '';
    writeSync(file, manifest(browser, exe));
    try {
      if (!old) registry.write(key, file);
      if (!check(browser).ready) throw new Error('The new link could not be verified.');
    } catch (error) {
      if (!old) uninstall(browser);
      throw error;
    }
    return '';
  }

  /**
   * After an update of Bob his program or the extension may have moved or changed. Only for a browser that was set
   * up before and whose registration is still this copy's own: it writes his own two files again and never Windows'
   * registry. What somebody took out of the registry stays out until they ask.
   * @returns null, or { link: 'same', 'moved' (put right), 'missing', 'other' or 'lost', files: 'same', 'new' or 'changed' }
   */
  function repair(browser) {
    const { key, file } = target(browser);
    if (!fs.existsSync(file)) return null;
    const old = registry.read(key);
    if (old !== file) return { link: old === null ? 'missing' : 'other', files: 'same' };
    if (!fs.existsSync(exe) || !validExtension(browser, files.from(browser))) return { link: 'lost', files: 'same' };
    const fresh = files.refresh(browser);
    if (check(browser).ready) return { link: 'same', files: fresh };
    writeSync(file, manifest(browser, exe));
    if (!check(browser).ready) throw new Error('The link could not be verified.');
    return { link: 'moved', files: fresh };
  }

  function uninstall(browser) {
    const { key, file } = target(browser);
    let foreign = false;
    try {
      const old = registry.read(key);
      foreign = old !== null && old !== file;
      if (foreign) return 'Another copy of Bob owns this registration. I left it alone.';
      if (old) registry.remove(key);
      if (registry.read(key) !== null) throw new Error('The registration is still present.');
    } finally {
      // Even if Windows kept the key, a stale registration must not be
      // permission to reconnect when Bob restarts.
      if (!foreign) {
        fs.rmSync(file, { force: true });
        fs.rmSync(file + '.tmp', { force: true });
        fs.rmSync(path.join(path.dirname(file), 'told'), { force: true });
        // Chrome and Edge load the same folder. It goes with the last of them.
        const twin = { chrome: 'edge', edge: 'chrome' }[browser];
        if (!twin || !fs.existsSync(target(twin).file)) try { files.remove(browser); } catch {}
      }
    }
    return '';
  }

  /** Whether the person has not been told yet that this browser still runs the version before the present one. True once for each version. */
  function first(browser) {
    const note = path.join(path.dirname(target(browser).file), 'told'), latest = files.latest(browser);
    try { if (fs.readFileSync(note, 'utf8').split(' ')[0] === latest) return false; } catch { /* never told */ }
    writeSync(note, latest);
    return true;
  }
  /** Whether they were told of the old one and have not heard yet that the new one runs. True once, also after a restart of Bob. */
  function renewed(browser) {
    const note = path.join(path.dirname(target(browser).file), 'told'), latest = files.latest(browser);
    try { if (fs.readFileSync(note, 'utf8') !== latest) return false; } catch { return false; }
    writeSync(note, latest + ' done');
    return true;
  }

  /** Where things are for this browser: the address of its own page and the folder it is to load. */
  function place(browser) {
    const { page, name, folder } = target(browser);
    return { page, name, path: browser === 'firefox' ? path.join(folder, 'manifest.json') : folder };
  }

  return { exe, check, inspect, install, repair, uninstall, place, first, renewed };
}

module.exports = { createSetup, choices, manifest, validExtension, CHROMIUM, FIREFOX, NAME };
