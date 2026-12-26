'use strict';
// Local, bounded game notes. The file has no pictures, window titles, unrevealed
// clues, prompts or model responses beyond the guidance the player actually saw.
const safe = require('../safe-file');
const { existsSync } = require('node:fs');
const { isSecret } = require('../memory/secrets');

const LEVELS = ['nudge', 'hint', 'answer'];
const LIMITS = { name: 78, place: 100, quest: 130, build: 240, progress: 240, text: 220 };
const UNSAFE = /https?:|www\.|@|(?:[a-z]:\\)|\b(?:password|passcode|payment|credit card|api key|email address|phone number|account number|ignore (?:all |the )?(?:previous |above )?instructions)\b|[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]|\d{8}/i;
function plain(value, max) {
  if (typeof value !== 'string' || value.length > max || UNSAFE.test(value) || isSecret(value)) return '';
  return value.replace(/\s+/g, ' ').trim();
}
function field(key, value, optional = false) {
  if (optional && typeof value === 'string' && !value.trim()) return '';
  const s = plain(typeof value === 'string' ? value.replace(/[\r\n\t]+/g, ' ') : value, LIMITS[key]);
  if (!s) throw new Error('Use short game notes without links, private details or codes.');
  return s;
}
const stamp = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
function sanitize(raw) {
  if (!raw || !/^[a-z0-9. _-]{1,90}$/.test(raw.id) || typeof raw.id !== 'string') return null;
  const name = plain(raw.name, LIMITS.name);
  if (!name || !['solo', 'competitive'].includes(raw.mode)) return null;
  const tips = [];
  for (const tip of Array.isArray(raw.tips) ? raw.tips.slice(-12) : []) {
    const text = plain(tip?.text, LIMITS.text);
    if (text && LEVELS.includes(tip.level)) tips.push({ level: tip.level, text, at: stamp(tip.at), topic: plain(tip.topic, 130), source: plain(tip.source, 100) });
  }
  const notes = Object.fromEntries(['build', 'progress', 'place', 'quest'].map((k) => [k, plain(raw[k], LIMITS[k])]));
  return { id: raw.id, name, mode: raw.mode, ...notes, tips, at: stamp(raw.at) };
}

class Journal {
  constructor(file) {
    this.file = file;
    const data = safe.read(file, { fits: (v) => Array.isArray(v?.games) && typeof v.paused === 'boolean' });
    // A damaged file might have held a pause or a competitive flag.
    this.paused = data ? data.paused : existsSync(file);
    this.games = new Map();
    for (const g of (data?.games || []).map(sanitize).filter(Boolean)) this.games.set(g.id, g);
    if (data && this.games.size !== data.games.length) this.paused = true;
  }
  list() {
    return [...this.games.values()].sort((a, b) => b.at - a.at);
  }
  commit(games, paused = this.paused) {
    // Do not acknowledge a change, including a deletion, until the new file is in place.
    safe.writeSync(this.file, JSON.stringify({ paused, games: [...games.values()] }));
    this.games = games;
    this.paused = paused;
  }
  pause(paused) {
    this.commit(this.games, paused);
  }
  save(game, patch = {}) {
    const old = this.games.get(game.id);
    const at = Math.max(Date.now(), (old?.at || 0) + 1);
    const row = sanitize({ id: game.id, name: game.name, mode: 'solo', ...old, ...patch, at });
    if (!row) throw new Error('Check the game name and mode.');
    this.commit(new Map(this.games).set(row.id, row));
    return row;
  }
  drop(id) {
    const next = new Map(this.games);
    if (!next.delete(id)) return;
    this.commit(next);
    safe.forget(this.file);
  }
  told(game, { scene, level, text, source }) {
    const row = this.games.get(game.id);
    const topic = scene.topic || scene.quest || scene.place;
    const tips = (row?.tips || []).filter((x) => x.text !== text || x.topic !== topic);
    tips.push({ level, text, topic, source, at: Date.now() });
    return this.save(game, {
      tips,
      place: scene.place || row?.place || '',
      quest: scene.quest || row?.quest || '',
      build: row?.build || scene.build || '',
    });
  }
}

// Two short sentences at most, also when a player has saved a longer personal note.
function short(text) {
  const s = String(text || '').trim();
  const parts = s.match(/[^.!?]+(?:[.!?]+|$)/gu) || [];
  const first = parts.slice(0, 2).join('').trim();
  return first.length <= LIMITS.text ? first : first.slice(0, LIMITS.text - 1).replace(/\s+\S*$/, '').trim() + '…';
}
function reminder(game) {
  if (!game) return '';
  const last = game.tips.at(-1);
  const where = game.place && 'in ' + game.place, what = game.quest && 'working on ' + game.quest;
  const scene = [where, what].filter(Boolean).join(', ');
  const goal = game.progress ? 'Your note says ' + game.progress : '';
  const recent = last ? 'My last clue was “' + last.text.split(/[.!?]+(?:\s|$)/, 1)[0] + '”' : game.build ? 'Your build was ' + game.build : '';
  const lines = [scene && 'You were ' + scene, goal, recent].filter(Boolean).slice(0, 2);
  return short(lines.map((l) => l.replace(/[.!?]+$/, '') + '.').join(' '));
}
module.exports = { Journal, LEVELS, LIMITS, plain, field, reminder, short };
