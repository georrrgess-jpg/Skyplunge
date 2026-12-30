'use strict';
// Puts a deck straight into an Anki that is open, through the add-on AnkiConnect (http://127.0.0.1:8765, version 6). It changes
// the user's own collection, so whoever calls this has asked them before. Without the add-on they open the .apkg themselves.
//
//   there() => { ok, why }        importInto(file) => { ok, notes, fresh, decks, said }
const path = require('path');
const { inside } = require('./package');

const PLACE = 'http://127.0.0.1:8765', VERSION = 6, SOON = 1500, LONG = 60e3;
const HOW = 'Open the .apkg file and Anki takes it in itself.';

async function ask(action, params = {}, { place = PLACE, key = '', ms = SOON, signal } = {}) {
  const ctl = AbortSignal.timeout(ms), res = await fetch(place, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, version: VERSION, params, ...(key && { key }) }), signal: signal ? AbortSignal.any([ctl, signal]) : ctl });
  const got = await res.json();
  if (!got || typeof got !== 'object' || !('result' in got) || !('error' in got)) throw new Error('that was not AnkiConnect');
  if (got.error) throw Object.assign(new Error(String(got.error).slice(0, 200)), { anki: true });
  return got.result;
}

/** Whether Anki is open and lets itself be spoken to. */
async function there(how = {}) {
  try {
    const v = await ask('version', {}, how);
    return Number(v) >= VERSION ? { ok: true, why: '' } : { ok: false, why: 'The AnkiConnect add-on is too old.' };
  } catch (e) {
    if (e.anki && /api key/i.test(e.message)) return { ok: false, why: `AnkiConnect wants a key of its own. ${HOW}` };
    return { ok: false, why: `I can’t reach Anki. It has to be open, with the AnkiConnect add-on. ${HOW}` };
  }
}

const quoted = (deck) => `deck:"${deck.replace(/[\\"*_]/g, '\\$&')}"`;

/** Imports a package that Bob wrote, and looks afterwards whether its cards are really there. */
async function importInto(file, how = {}) {
  const own = inside(file);
  if (!own) return { ok: false, said: `I couldn’t read ${path.basename(file)}.` };
  const can = await there(how);
  if (!can.ok) return { ok: false, said: can.why };
  const search = own.decks.map(quoted).join(' OR ');
  try {
    const before = new Set(await ask('findNotes', { query: search }, how));
    const done = await ask('importPackage', { path: path.resolve(file) }, { ...how, ms: LONG });
    if (done !== true) return { ok: false, said: `Anki didn’t take it. ${HOW}` };
    const after = await ask('findNotes', { query: search }, how), fresh = after.filter((id) => !before.has(id)).length;
    // Cards that they moved elsewhere are updated where they are, so fewer than expected is no failure, only not certain.
    if (after.length < own.notes) return { ok: after.length > 0, sure: false, notes: after.length, fresh, decks: own.decks, said: `Anki took it, but I find only ${after.length} of the ${own.notes} notes in the deck. Have a look at it.` };
    const old = own.notes - fresh;
    return { ok: true, sure: true, notes: own.notes, fresh, decks: own.decks, said: `${fresh ? `${fresh} new ${fresh === 1 ? 'note is' : 'notes are'}` : 'No new notes are'} in Anki${old > 0 ? `, and ${old} ${old === 1 ? 'was' : 'were'} there already` : ''}.` };
  } catch (e) {
    return { ok: false, said: `Anki didn’t take it: ${e.anki ? e.message : 'it stopped answering'}. ${HOW}` };
  }
}

module.exports = { there, importInto, PLACE };
