'use strict';
// What is connected. Names and settings are kept in the open, passwords, tokens and private
// addresses only encrypted by Windows for this user account. Without that, nothing is kept.
const { randomUUID } = require('crypto');
const { read, writeSync, keep, forget } = require('./../safe-file');
const { Trouble } = require('./net');

class Vault {
  /** @param safe Electron's safeStorage */
  constructor({ file, safe }) {
    Object.assign(this, { file, safe, all: [], clients: {} });
    const saved = read(file, { copy: true });
    if (Array.isArray(saved?.accounts)) this.all = saved.accounts.filter((a) => a && typeof a.id === 'string' && typeof a.kind === 'string');
    if (saved?.clients && typeof saved.clients === 'object') this.clients = saved.clients;
  }

  save(accounts = this.all, clients = this.clients) {
    const text = JSON.stringify({ accounts, clients }, null, 2);
    writeSync(this.file, text);
    return text;
  }

  checkEncryption() {
    if (!this.safe?.isEncryptionAvailable?.()) throw new Trouble('This computer cannot encrypt it, so I did not save it.', 'refused');
  }

  lock(value) {
    this.checkEncryption();
    return this.safe.encryptString(JSON.stringify(value)).toString('base64');
  }

  open(locked) {
    try {
      return JSON.parse(this.safe.decryptString(Buffer.from(locked, 'base64')));
    } catch {
      return null;
    }
  }

  list(kind) {
    return this.all.filter((a) => !kind || a.kind === kind);
  }

  get(id) {
    return this.all.find((a) => a.id === id) || null;
  }

  secret(id) {
    const a = this.get(id), s = a && this.open(a.secret);
    if (!s) throw new Trouble('I can no longer open what was saved for this connection. Disconnect it and connect it again.', 'auth');
    return s;
  }

  add(about, secret) {
    const a = { ...about, id: randomUUID(), added: Date.now(), secret: this.lock(secret) };
    // A failed write must not leave a working sign-in only in memory.
    this.save([...this.all, a]);
    this.all.push(a);
    return a;
  }

  /** @param secret a new one, or nothing to leave it */
  update(id, patch, secret) {
    const a = this.get(id);
    if (!a) return; // disconnected meanwhile
    if (secret) patch = { ...patch, secret: this.lock(secret) };
    const text = this.save(this.all.map((row) => row === a ? { ...a, ...patch } : row));
    Object.assign(a, patch);
    if (secret) keep(this.file, text); // the old password or token opens nothing any more, so the copy is not to hold it
  }

  remove(id) {
    const next = this.all.filter((a) => a.id !== id);
    this.save(next);
    this.all = next;
    forget(this.file); // its password is in there as well
  }

  /** The user's local desktop registration, including optional Google Picker settings. */
  client(name) {
    return this.clients[name] ? this.open(this.clients[name]) : null;
  }

  setClient(name, client) {
    const next = { ...this.clients }, replacing = !!next[name];
    if (client) next[name] = this.lock(client);
    else delete next[name];
    this.save(this.all, next);
    this.clients = next;
    if (replacing) forget(this.file);
  }
}

module.exports = { Vault };
