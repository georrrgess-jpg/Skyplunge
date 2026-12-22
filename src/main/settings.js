'use strict';
const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

const DEFAULTS = {
  pace: 'fast', // fast | careful | saver
  mouse: 'fast', // instant | fast | balanced | slow
  approval: 'risky', // risky | never | always
  shortcut: 'Control+Shift+Space',
  micId: '',
  voice: 'natural', // natural | windows | off
  accent: '#FFB020',
  inkSize: 21, // text that Bob writes on the screen, in pixels
  inkColour: '', // empty for Bob's own colour
  boardDark: false, // paper of the board for diagrams and pictures
  town: '', // for the weather; empty to go by the clock's time zone
  units: 'auto', // auto | c | f
  budget: 1,
  instructions: '',
  launchAtLogin: false,
  onboarded: false,
};

const PACES = {
  fast: { effort: 'none', tier: 'fast' },
  careful: { effort: 'low', tier: 'fast' },
  saver: { effort: 'none', tier: 'default' },
};

class Settings {
  constructor() {
    this.file = path.join(app.getPath('userData'), 'settings.json');
    let saved = {};
    try {
      saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {}
    this.secret = saved.secret || '';
    delete saved.secret;
    this.values = { ...DEFAULTS, ...saved };
    delete this.values.speakReplies; // replaced by `voice`
  }

  get(k) {
    return this.values[k];
  }

  set(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (k in DEFAULTS && typeof v === typeof DEFAULTS[k]) this.values[k] = v;
    }
    this.save();
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify({ ...this.values, secret: this.secret }, null, 2), { mode: 0o600 });
  }

  pace() {
    return PACES[this.values.pace] || PACES.fast;
  }

  // The key is encrypted by Windows for this user account and never leaves the main process.
  setKey(key) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer cannot encrypt the key, so it was not saved.');
    this.secret = safeStorage.encryptString(key.trim()).toString('base64');
    this.save();
  }

  key() {
    if (process.env.BOB_OPENAI_KEY) return process.env.BOB_OPENAI_KEY;
    if (!this.secret) return '';
    try {
      return safeStorage.decryptString(Buffer.from(this.secret, 'base64'));
    } catch {
      return '';
    }
  }

  clearKey() {
    this.secret = '';
    this.save();
  }

  // What renderers may see. Never the key itself.
  view() {
    const key = this.key();
    return { ...this.values, hasKey: !!key, keyHint: key ? `…${key.slice(-4)}` : '' };
  }
}

module.exports = { Settings, DEFAULTS };
