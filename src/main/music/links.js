'use strict';
// Playlists by the names they go by. A program opens one at once when it gets the
// link, so Bob keeps which link belongs to which name: from one that was copied, or
// from the player's own window, the first time. All of it stays in a file on this PC.
const fs = require('fs');
const { write } = require('../safe-file');

const MOST = 200;
const SPOTIFY = /(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?(?:user\/[^/\s]+\/)?|xpui\.app\.spotify\.com\/|spotify:(?:user:[^:\s]+:)?|(?<![\w/])\/)(playlist|album|artist)[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/;
const LIKED = /(?:spotify:(?:user:[^:\s]+:)?|open\.spotify\.com\/)collection(?::tracks|\/tracks)?(?![\w:/])/;
const LIST = /[?&]list=([\w-]{10,60})/, FILM = /[?&]v=([\w-]{11})(?![\w-])|youtu\.be\/([\w-]{11})(?![\w-])/;
const APPLE = /music\.apple\.com\/([a-z]{2}\/)?(?:library\/)?(playlist|album)\/(?:([^/?\s#]+)\/)?((?:pl|p|l)\.[\w-]+|\d{6,12})/;

/** What an address leads to, if it is music that can be played by itself: { service, kind, id, link }, or null. */
function readLink(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 600 || /\s/.test(t)) return null; // a link by itself, not a page that has one in it
  let m = SPOTIFY.exec(t);
  if (m) return { service: 'Spotify', kind: m[1], id: m[2], link: `spotify:${m[1]}:${m[2]}` };
  if (LIKED.test(t)) return { service: 'Spotify', kind: 'liked', id: 'liked', link: 'spotify:collection' };
  if (/^(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be)\//.test(t)) {
    const list = LIST.exec(t)?.[1], film = FILM.exec(t);
    if (!list) return null;
    const site = /music\.youtube\.com/.test(t) ? 'music.youtube.com' : 'www.youtube.com', v = film && (film[1] || film[2]);
    return { service: /^music/.test(site) ? 'YouTube Music' : 'YouTube', kind: 'playlist', id: list, link: v ? `https://${site}/watch?v=${v}&list=${list}` : `https://${site}/playlist?list=${list}` };
  }
  m = APPLE.exec(t);
  return m ? { service: 'Apple Music', kind: m[2], id: m[4], link: `https://music.apple.com/${m[1] || ''}${/^p\./.test(m[4]) ? 'library/' : ''}${m[2]}/${m[3] ? `${m[3]}/` : ''}${m[4]}` } : null;
}

/** A link of Spotify's that only its site can follow. */
const isShort = (text) => /^(?:https?:\/\/)?(?:spotify\.link|spoti\.fi)\/\S+$/i.test(String(text || '').trim());

/** What of a name counts: "My Gym 💪 Playlist" is "gym". */
const plain = (name) => {
  const all = String(name).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return all.replace(/\b(?:(?:my|the|our) )?/, '').replace(/\b(?:play ?lists?)\b/g, ' ').replace(/\s+/g, ' ').trim() || all;
};
/** The same for names that sound alike, as "Jim" and "gym" do. */
const sound = (name) => plain(name).replace(/ph/g, 'f').replace(/[ckq]+/g, 'k').replace(/g(?=[eiy])/g, 'j').replace(/y/g, 'i').replace(/z/g, 's').replace(/(.)\1+/g, '$1').replace(/e\b/g, '').replace(/ /g, '');

/**
 * The one that a name is for. Said in full it is certain; otherwise it has to be the only one that could be meant.
 * @param list things with a `name`, and perhaps a `title`: what the player calls it
 * @returns { hit } or { many: [...] } when it could be several, or {}
 */
function choose(list, wanted) {
  const w = plain(wanted);
  if (!w) return {};
  const names = (x) => [x.name, x.title].filter(Boolean);
  const words = w.split(' ');
  for (const fits of [
    (n) => plain(n) === w,
    (n) => sound(n) === sound(w),
    (n) => words.every((k) => plain(n).split(' ').includes(k)),
  ]) {
    const found = list.filter((x) => names(x).some(fits)), kinds = new Set(found.map((x) => x.link));
    if (kinds.size === 1) return { hit: found[0] };
    if (kinds.size) return { many: found };
  }
  return {};
}

class Playlists {
  constructor(file = null) {
    this.items = [];
    this.file = file;
    if (!file) return;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      this.items = (Array.isArray(saved.items) ? saved.items : []).filter((x) => x && typeof x.name === 'string' && readLink(x.link)).slice(-MOST);
    } catch {}
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => write(this.file, JSON.stringify({ version: 1, items: this.items })).catch((e) => console.error('Could not save the playlists:', e.message)), 200);
    this.timer.unref?.();
  }

  /**
   * Keeps one. What had that name before makes way for it.
   * @param how 'copied' when they gave the link themselves, 'found' when it came from the player's window
   */
  keep({ name, title = '', link, how = 'found' }) {
    const read = readLink(link);
    if (!read || !plain(name)) return null;
    const old = this.items.find((x) => plain(x.name) === plain(name));
    if (old?.how === 'copied' && how !== 'copied') return old; // their own word counts for more
    const { service, kind } = read;
    const item = { id: 1 + Math.max(0, ...this.items.map((x) => x.id || 0)), name: name.trim().slice(0, 80), title: title.trim().slice(0, 120), service, kind, link: read.link, how, at: Date.now() };
    this.items = [...this.items.filter((x) => x !== old), item].slice(-MOST);
    this.save();
    return item;
  }

  find(name, service = '') {
    return choose(service ? this.items.filter((x) => x.service === service) : this.items, name);
  }

  remove(id) {
    const gone = this.items.find((x) => x.id === id);
    this.items = this.items.filter((x) => x !== gone);
    if (gone) this.save();
    return gone || null;
  }
}

module.exports = { readLink, isShort, plain, sound, choose, Playlists };
