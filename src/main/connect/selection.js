'use strict';
// A spoken account choice lasts for one request, even when a widget reads in parallel.
const { AsyncLocalStorage } = require('node:async_hooks');
const { Trouble } = require('./net');

const request = new AsyncLocalStorage();
const label = (a) => a.address || a.name;

function choose(accounts, name, kind) {
  if (!accounts.length) throw new Trouble(`No ${kind} is connected.`, 'none');
  if (!name) return accounts;
  const key = name.trim().toLowerCase();
  const provider = ({ outlook: 'microsoft', 'outlook.com': 'microsoft', gmail: 'google' })[key] || key;
  const exact = accounts.filter((a) => a.address?.toLowerCase() === key);
  const named = accounts.filter((a) => a.kind === provider || a.provider === provider || a.name?.toLowerCase() === key);
  const hits = exact.length || key.includes('@') ? exact : named.length ? named : accounts.filter((a) => [a.address, a.name].some((s) => s?.toLowerCase().includes(key)));
  if (!hits.length) throw new Trouble(`No connected ${kind} account matches “${name}”. Choose ${accounts.map(label).join(' or ')}.`, 'gone');
  return hits;
}

function one(accounts, kind) {
  if (accounts.length !== 1) throw new Trouble(`Which ${kind} account should I use? Choose ${accounts.map(label).join(' or ')}.`, 'many');
  return accounts[0];
}

// Never open consent from a background refresh, or prompt for multiple accounts at once.
function readable(accounts, kind, interactive) {
  if (interactive && accounts.length === 1) return { ready: accounts, skipped: [] };
  const ready = accounts.filter((a) => {
    const pass = (kind === 'mail' ? a.box : a.cal).pass;
    const right = interactive && kind === 'mail' && a.box.listRight || kind + 'Read';
    return !pass?.has || pass.has(right);
  });
  if (!ready.length) {
    if (interactive) one(accounts, kind);
    throw new Trouble(`I don’t have permission to read your ${kind} yet.`, 'refused');
  }
  return { ready, skipped: accounts.filter((a) => !ready.includes(a)).map((a) => `I don’t have permission to read ${label(a)}.`) };
}

module.exports = { choose, one, label, readable, request };
