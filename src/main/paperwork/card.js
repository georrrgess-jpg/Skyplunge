'use strict';
// One encrypted item in a separate vault. Field names, as well as values, go
// inside the envelope. No decrypted card is kept between requests.
const fs = require('node:fs');
const { Vault } = require('../connect/vault');
const { forget } = require('../safe-file');
const { checked, retired } = require('./labels');

class Card {
  constructor({ file, safe }) {
    this.file = file;
    this.safe = safe;
  }
  available() {
    try { return !!this.safe?.isEncryptionAvailable() && this.safe.getSelectedStorageBackend?.() !== 'basic_text'; }
    catch { return false; }
  }
  exists() {
    return fs.existsSync(this.file);
  }
  read() {
    if (!this.exists()) return {};
    try {
      if (!this.available()) throw new Error();
      const vault = new Vault(this);
      const item = vault.get('details');
      if (vault.all.length !== 1 || item?.kind !== 'paperwork') throw new Error();
      const card = vault.secret('details');
      if (card.version !== 1 || !card.values || Array.isArray(card.values) || typeof card.values !== 'object') throw new Error();
      return Object.fromEntries(Object.entries(card.values).filter(([key]) => !retired(key)).map(([key, value]) => [key, checked(key, value)]));
    } catch {
      throw new Error('I can’t unlock what I know about you. Sign in to Windows with the account you used before, or delete it and start again.');
    } finally {
      // Vault normally keeps a delayed backup. A removed detail must not reappear.
      this.clean();
    }
  }
  clean() {
    try {
      forget(this.file);
      fs.rmSync(this.file + '.tmp', { force: true });
    } catch { throw new Error('I couldn’t delete an older copy of your details. Try again.'); }
  }
  clear() {
    this.clean();
    try { fs.rmSync(this.file, { force: true }); }
    catch { throw new Error('I couldn’t delete your details. Try again in a moment.'); }
    return {};
  }
  change(key, value) { return this.put([[key, value]]); }
  /** Several at once, all of them or none. A null takes one out. @param entries [[key, value]] */
  put(entries) {
    const values = this.read();
    for (const [key, value] of entries) {
      if (value === null) {
        if (typeof key !== 'string' || !Object.hasOwn(values, key)) throw new Error('Choose a detail to remove.');
        delete values[key];
      } else {
        try { values[key] = checked(key, value); }
        catch (e) { throw Object.assign(e, { key }); }
      }
    }
    if (Object.keys(values).length > 60) throw new Error('That is as much as I can keep about you.');
    if (!Object.keys(values).length) return this.exists() ? this.clear() : {};
    if (!this.available()) throw new Error('Encryption doesn’t work on this PC, so I didn’t keep anything.');
    try {
      const vault = new Vault(this);
      vault.all = [{ id: 'details', kind: 'paperwork', secret: vault.lock({ version: 1, values }) }];
      vault.clients = {};
      vault.save();
    } catch {
      throw new Error('I couldn’t encrypt your details, so I didn’t keep them. Check that the disk is not full.');
    } finally { this.clean(); }
    return values;
  }
}

module.exports = { Card };
