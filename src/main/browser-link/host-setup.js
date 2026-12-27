'use strict';
// Register only Bob's native messaging host for the selected browser and user.
// Browser approval, extension installation and site access stay in the browser.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { writeSync } = require('../safe-file');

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
  const dir = path.join(ctx.app.getPath('userData'), 'browser-host');
  if ([dir, exe].some((p) => !path.isAbsolute(p) || p.startsWith('\\\\'))) throw new Error('Choose a local installation.');
  function target(browser) {
    if (!choices.includes(browser)) throw new Error('Choose Chrome, Edge or Firefox.');
    const { vendor, page, name } = BROWSERS[browser];
    const key = 'Software\\' + vendor + '\\NativeMessagingHosts\\' + NAME;
    const folder = path.join(resources, 'browser-63', browser === 'firefox' ? 'firefox' : 'chromium');
    const file = path.join(dir, browser, NAME + '.json');
    return { key, file, folder, page, name };
  }

  function check(browser) {
    const { key, file } = target(browser);
    if (!fs.existsSync(file)) return { configured: false };
    const configured = registry.read(key) === file;
    const ready = configured && fs.existsSync(exe) && fs.statSync(file).size < 8192 &&
      fs.readFileSync(file, 'utf8') === manifest(browser, exe);
    return { configured, ready };
  }

  function install(browser) {
    const { file, key, folder } = target(browser);
    if (!fs.existsSync(exe) || !validExtension(browser, folder))
      return 'This copy of Bob is missing the matching browser files. Rebuild or reinstall Bob.';
    const old = registry.read(key);
    if (old !== null && old !== file) return 'Another copy of Bob has this link. Remove it in that copy first.';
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
      }
    }
    return '';
  }

  // Only after a confirmed change. Bob cannot tell whether the browser
  // honored an internal URL, so keep the exact address in the instructions.
  async function guide(browser, removing) {
    const info = target(browser), firefox = browser === 'firefox';
    const page = info.page;
    let message;
    if (removing) {
      message = 'Link removed. To remove Bob for Browser too, open ' + page + ' in ' + info.name + ' and choose Remove.';
    } else {
      try { ctx.shell.showItemInFolder(firefox ? path.join(info.folder, 'manifest.json') : info.folder); } catch {}
      message = 'Link registered. In ' + info.name + ', open ' + page + '. ' +
        (firefox ? 'Choose Load Temporary Add-on and select manifest.json in the firefox folder. Repeat after restarting Firefox.' :
          'Turn on Developer mode, choose Load unpacked and select the chromium folder.') +
        ' Open Bob for Browser and choose Connect if needed.';
    }
    try { await ctx.agent.browsers.launch(browser, page); } catch {}
    return { ok: true, message, page, ...(!removing && { path: info.folder }) };
  }

  return { exe, check, install, uninstall, guide };
}

module.exports = { createSetup, choices, manifest, validExtension };
