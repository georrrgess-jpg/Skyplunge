'use strict';
// Starts browsers directly instead of through a shortcut. A shortcut can stop
// at "Who's using Chrome?" or a welcome tour. Naming the profile that was used
// last goes straight to the page.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const env = process.env;
const roots = () => [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);

const BROWSERS = {
  chrome: { exe: 'chrome', at: 'Google\\Chrome\\Application\\chrome.exe', data: 'Google\\Chrome\\User Data', id: /^Chrome/i },
  edge: { exe: 'msedge', at: 'Microsoft\\Edge\\Application\\msedge.exe', data: 'Microsoft\\Edge\\User Data', id: /^MSEdge/i },
  brave: { exe: 'brave', at: 'BraveSoftware\\Brave-Browser\\Application\\brave.exe', data: 'BraveSoftware\\Brave-Browser\\User Data', id: /^Brave/i },
  vivaldi: { exe: 'vivaldi', at: 'Vivaldi\\Application\\vivaldi.exe', data: 'Vivaldi\\User Data', id: /^Vivaldi/i },
  firefox: { exe: 'firefox', at: 'Mozilla Firefox\\firefox.exe', id: /^Firefox/i },
};

/** "Google Chrome" or "my edge browser" to a key above, or null. "Chrome Remote Desktop" is not Chrome. */
const keyFor = (name) => /^(?:the |my )?(?:google |microsoft |mozilla )?(chrome|edge|brave|vivaldi|firefox)(?: browser)?$/i.exec((name || '').trim())?.[1].toLowerCase() || null;

/** The profile folder that was used last, if this browser has been used at all. */
function lastProfile(dataDir) {
  try {
    const { profile = {} } = JSON.parse(fs.readFileSync(path.join(dataDir, 'Local State'), 'utf8'));
    const known = Object.keys(profile.info_cache || {});
    const active = [profile.last_used, ...(profile.last_active_profiles || []), 'Default', ...known];
    return active.find((p) => p && known.includes(p) && fs.existsSync(path.join(dataDir, p))) || null;
  } catch {
    return null;
  }
}

class Browsers {
  constructor() {
    this.preferred = null;
  }

  /** Which browser opens links on this PC. */
  load() {
    if (process.platform !== 'win32') return Promise.resolve();
    return new Promise((resolve) => {
      const key = 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice';
      execFile('reg.exe', ['query', key, '/v', 'ProgId'], { windowsHide: true, timeout: 5000 }, (_e, out) => {
        const id = /ProgId\s+REG_SZ\s+(\S+)/i.exec(out || '')?.[1] || '';
        this.preferred = Object.keys(BROWSERS).find((k) => BROWSERS[k].id.test(id)) || null;
        resolve();
      });
    });
  }

  /** @returns { exe, args(url) } for a browser that is installed, or null. */
  find(name) {
    const key = name ? keyFor(name) : this.preferred;
    const b = key && BROWSERS[key];
    if (!b) return null;
    const file = roots().map((r) => path.join(r, b.at)).find((f) => fs.existsSync(f));
    if (!file) return null;
    return {
      key,
      exe: b.exe,
      file,
      args: (url) => {
        const page = url ? [url] : [];
        if (!b.data) return page;
        const profile = lastProfile(path.join(env.LOCALAPPDATA || '', b.data));
        return ['--no-first-run', '--no-default-browser-check', ...(profile ? [`--profile-directory=${profile}`] : []), ...page];
      },
    };
  }

  /** Opens an address (or just a window). Resolves with the browser used, or null when it can't be started this way. */
  async launch(name, url = '') {
    const b = this.find(name);
    if (!b) return null;
    await new Promise((resolve, reject) => {
      const child = spawn(b.file, b.args(url), { detached: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('spawn', () => (child.unref(), resolve()));
    });
    return b;
  }
}

module.exports = { Browsers, BROWSERS, keyFor, lastProfile };
