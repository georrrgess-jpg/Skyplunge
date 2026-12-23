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

/** They search with Google, unless they name another one. Models now and then reach for Bing. */
function ownEngine(url, said = '') {
  const m = /^https?:\/\/(?:www\.)?(bing|duckduckgo|yahoo)\.com\/(?:search|html)?\/?\?(.*)$/i.exec(url || '') || /^https?:\/\/search\.(yahoo)\.com\/search\?(.*)$/i.exec(url || '');
  if (!m || new RegExp(m[1] === 'duckduckgo' ? 'duck ?duck' : m[1], 'i').test(said)) return url;
  const words = new URLSearchParams(m[2]), q = words.get('q') || words.get('p');
  return q ? `https://www.google.com/search?q=${encodeURIComponent(q)}` : url;
}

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

// "In Chrome", "use Chrome", "not in Edge": which browser a sentence names, for once or for good.
const NAMES = '(?:google |microsoft |mozilla )?(chrome|edge|brave|vivaldi|firefox)\\b(?! (?:of\\b|web ?store|remote|os\\b|extension|settings|flags|version|book))';
const AGAINST = new RegExp(`\\b(?:not|don'?t|do not|never|stop|without|instead of|rather than|avoid|quit|no more|isn'?t|hate)\\b(?: (?!but\\b|and\\b|use\\b(?= (?:google )?chrome))[\\w']+){0,7}? ${NAMES}`, 'gi');
const FOR = new RegExp(`\\b(?:in|on|with|using|through|via|inside|into|use|uses|to|prefer|want|browser is|make|set|open|launch|start) (?:up )?(?:my |the |your )?${NAMES}|^${NAMES}`, 'i');
const LASTING = /\b(?:always|never|stop|from now on|every ?time|by default|default browser|permanently|for good|whenever|(?:my|your|the) (?:main|usual|standard|preferred|normal|favou?rite|own|web)? ?browser|every ?thing|all (?:the |my |of (?:the |my )?)?(?:links|searches|pages|websites)|(?<!the |this |that |these |those )(?:links|searches|websites|web ?pages|sites))\b/i;
// Nothing but these left over: the sentence is about the browser and asks for nothing else.
const ABOUT_IT = new Set("a again all always and any anything as at avoid be been bob browser browsers but by can change could default do don't dont ever every everything favorite favourite for from good google hate have hey i i'd i'm if in instead internet into is isn't it just keep like link links look main make me microsoft more mozilla my need never new no normal not now of ok okay on online only open opening or own page pages people permanently please prefer preferred quit rather remember memory save add put store note update your user said search searches searching set should site sites so standard start stop stuff switch tab tabs than that the them then things through time to up use uses using usual via want web webpages website websites when whenever will windows with would you your".split(' '));

/** @returns { use, not, lasting, only } `use` and `not` are keys of BROWSERS; `only`: it says nothing else */
function namedIn(text) {
  const plain = String(text || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  let not = null;
  const rest = plain.replace(AGAINST, (_, name) => ((not = name.toLowerCase()), ' '));
  // "Chrome instead of Edge" and "not Edge but Chrome": what is left is what they want.
  const m = FOR.exec(rest) || (not && new RegExp(`\\b${NAMES}`, 'i').exec(rest));
  const use = m ? m.slice(1).find(Boolean).toLowerCase() : null;
  if (use && use === not) not = null;
  const only = (use || not) && plain.toLowerCase().replace(new RegExp(NAMES, 'gi'), ' ').split(/[^a-z']+/).filter(Boolean).every((w) => ABOUT_IT.has(w));
  const lasting = LASTING.test(plain) || (only && (/^(?:(?:please|bob|hey|no|ok|okay|just|i said|i want you to|you should|can you|could you)[ ,.!]+)*use\b/i.test(plain) || /\bi (?:only |just )?(?:use|prefer)\b/i.test(plain) || !!not));
  return { use, not, lasting: !!lasting, only: !!only };
}

/**
 * Which browser opens a page: the one named in the request, else the one they chose for good, else the
 * one they said earlier in the session, and only then what Windows uses. Windows often says Edge to
 * people who never open it.
 */
class Browsers {
  constructor() {
    this.preferred = null;
    this.chosen = () => ''; // for good: see parts/browsers.js
    this.learned = () => {}; // named so often that it is what they always want
    this.decided = () => {}; // "always open links in Chrome", said along with something else
    this.running = () => []; // the programs with a window, the one in front first
    this.said = '';
    this.paths = {};
    this.named = this.lately = null;
    this.times = {};
  }

  /** Every request passes here before anything is done about it. @param goingOn it belongs to what is being done already */
  heard(text, { goingOn = false } = {}) {
    if (Date.now() - (this.asked || 0) > 10 * 60e3) this.load(); // they may have changed it in Windows
    this.said = goingOn ? `${this.said} ${text}`.slice(-2000) : String(text);
    const { use, not, lasting, only } = namedIn(text), key = use || (not && this.other(not));
    if (!key) return void (goingOn || (this.named = null));
    if (!this.find(key)) return;
    this.named = this.lately = key;
    if (lasting && (only || (/\b(?:always|from now on|every ?time|by default|never|whenever)\b/i.test(text) && /\b(?:links|searches|(?:web ?)?pages|websites|browser|every ?thing|the web|the internet|online)\b/i.test(text)))) return void this.decided(key);
    if (!use || only || goingOn) return;
    this.times[key] = (this.times[key] || 0) + 1;
    if (this.times[key] === 2 && !this.chosen()) this.learned(key);
  }

  /** The browser that is meant when the model names this one: only theirs, unless they have named it themselves. */
  meant(name) {
    const key = keyFor(name), theirs = this.wanted();
    return key && theirs && key !== theirs && !new RegExp(`\\b${key}\\b`, 'i').test(this.said) ? theirs : name;
  }

  /** Any browser but this one, the likeliest first. */
  other(key) {
    return [this.chosen(), this.lately, this.preferred, 'chrome', 'firefox', 'brave', 'vivaldi', 'edge'].find((k) => k && k !== key && this.find(k)) || null;
  }

  /** The browser that they have asked for in some way, or null when it is only what Windows says. */
  wanted() {
    return [this.named, this.chosen(), this.lately].find((k) => k && this.find(k)) || null;
  }

  /** Without a word from them: the one they have open, if that is not the one that Windows says. */
  usual() {
    const wanted = this.wanted();
    if (wanted) return wanted;
    const open = this.running().map((exe) => Object.keys(BROWSERS).find((k) => BROWSERS[k].exe === exe)).filter(Boolean);
    return !open.length || open.includes(this.preferred) ? this.preferred : open.find((k) => this.find(k)) || this.preferred;
  }

  wantedExe() {
    return BROWSERS[this.wanted()]?.exe || null;
  }

  installed() {
    return Object.keys(BROWSERS).filter((k) => this.find(k));
  }

  /** Which browser opens links on this PC. */
  load() {
    this.asked = Date.now();
    if (process.platform !== 'win32') return Promise.resolve();
    const https = 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https';
    const read = (key) => new Promise((resolve) => execFile('reg.exe', ['query', `${https}\\${key}`, '/s', '/v', 'ProgId'], { windowsHide: true, timeout: 5000 }, (_e, out) => resolve(/ProgId\s+REG_SZ\s+(\S+)/i.exec(out || '')?.[1] || '')));
    // Newer versions of Windows 11 keep it in the first place and leave an old answer in the second.
    this.locate();
    return Promise.all([read('UserChoiceLatest'), read('UserChoice')]).then((ids) => {
      this.preferred = ids.map((id) => Object.keys(BROWSERS).find((k) => BROWSERS[k].id.test(id))).find(Boolean) || null;
    });
  }

  /** Where Windows itself says that they are, for one that was installed somewhere else. */
  locate() {
    for (const [key, { exe }] of Object.entries(BROWSERS)) {
      for (const root of ['HKLM', 'HKCU']) {
        execFile('reg.exe', ['query', `${root}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}.exe`, '/ve'], { windowsHide: true, timeout: 5000 }, (_e, out) => {
          const file = /REG_(?:EXPAND_)?SZ\s+"?([^"\r\n]+\.exe)/i.exec(out || '')?.[1];
          if (file) this.paths[key] = file.trim();
        });
      }
    }
  }

  /** @returns { exe, args(url) } for a browser that is installed, or null. */
  find(name) {
    const key = name ? keyFor(name) : this.usual();
    const b = key && BROWSERS[key];
    if (!b) return null;
    const file = roots().map((r) => path.join(r, b.at)).concat(this.paths[key] || []).find((f) => fs.existsSync(f));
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
      const child = spawn(b.file, b.args(ownEngine(url, this.said)), { detached: true, stdio: 'ignore' });
      child.once('error', reject);
      child.once('spawn', () => (child.unref(), resolve()));
    });
    return b;
  }
}

module.exports = { Browsers, BROWSERS, keyFor, lastProfile, namedIn, ownEngine };
