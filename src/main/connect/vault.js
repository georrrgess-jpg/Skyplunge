'use strict';
// What is connected. Names and settings are kept in the open, passwords, tokens and private
// addresses only encrypted by Windows for this user account. Without that, nothing is kept.
const { randomUUID } = require('crypto');
const { read, writeSync, forget } = require('./../safe-file');
const { Trouble } = require('./net');

class Vault {
  /** @param safe Electron's safeStorage */
  constructor({ file, safe }) {
    Object.assign(this, { file, safe, all: [], clients: {} });
    const saved = read(file, { copy: true });
    if (Array.isArray(saved?.accounts)) this.all = saved.accounts.filter((a) => a && typeof a.id === 'string' && typeof a.kind === 'string');
    if (saved?.clients && typeof saved.clients === 'object') this.clients = saved.clients;
  }

  save() {
    writeSync(this.file, JSON.stringify({ accounts: this.all, clients: this.clients }, null, 2));
  }

  lock(value) {
    if (!this.safe.isEncryptionAvailable()) throw new Trouble('This computer cannot encrypt it, so I did not save it.', 'refused');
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
    this.all.push(a);
    this.save();
    return a;
  }

  /** @param secret a new one, or nothing to leave it */
  update(id, patch, secret) {
    const a = this.get(id);
    if (!a) return; // disconnected meanwhile
    if (secret) patch = { ...patch, secret: this.lock(secret) };
    Object.assign(a, patch);
    this.save();
  }

  remove(id) {
    this.all = this.all.filter((a) => a.id !== id);
    this.save();
    forget(this.file); // its password is in there as well
  }

  /** The user's own registration with Google or Microsoft: { id, secret }. */
  client(name) {
    return this.clients[name] ? this.open(this.clients[name]) : null;
  }

  setClient(name, client) {
    if (client) this.clients[name] = this.lock(client);
    else delete this.clients[name];
    this.save();
  }
}

module.exports = { Vault };
