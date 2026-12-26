'use strict';
// One encrypted item in a separate vault. Field names, as well as values, go
// inside the envelope. No decrypted card is kept between requests.
const fs = require('node:fs');
const { Vault } = require('../connect/vault');
const { forget } = require('../safe-file');
const { checked } = require('./labels');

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
      return Object.fromEntries(Object.entries(card.values).map(([key, value]) => [key, checked(key, value)]));
    } catch {
      throw new Error('I couldn’t unlock My details. Try again with the same Windows account or clear the card to start over.');
    } finally {
      // Vault normally keeps a delayed backup. A removed detail must not reappear.
      this.clean();
    }
  }
  clean() {
    try {
      forget(this.file);
      fs.rmSync(this.file + '.tmp', { force: true });
    } catch { throw new Error('I couldn’t remove an older copy of My details. Try clearing the card again.'); }
  }
  clear() {
    this.clean();
    try { fs.rmSync(this.file, { force: true }); }
    catch { throw new Error('I couldn’t clear My details. Check that you can write to Bob’s folder.'); }
    return {};
  }
  change(key, value) {
    const values = this.read();
    if (value === null) {
      if (typeof key !== 'string' || !Object.hasOwn(values, key)) throw new Error('Choose a detail to remove.');
      delete values[key];
      if (!Object.keys(values).length) return this.clear();
    } else {
      const valid = checked(key, value);
      values[key] = valid;
    }
    if (!this.available()) throw new Error('Encryption is unavailable. I didn’t save your details.');
    try {
      const vault = new Vault(this);
      vault.all = [{ id: 'details', kind: 'paperwork', secret: vault.lock({ version: 1, values }) }];
      vault.clients = {};
      vault.save();
    } catch {
      throw new Error('I couldn’t encrypt and save My details. Check your Windows account and disk space.');
    } finally { this.clean(); }
    return values;
  }
}

module.exports = { Card };
