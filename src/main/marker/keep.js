'use strict';
// The marks of a text are kept until the text changes, so that coming back costs nothing. Kept are numbers and short
// fingerprints of the sentences, in the encrypted store of this account. The text itself is never written down.
const { createHash } = require('node:crypto');
const { KINDS } = require('./choose');

const MOST = 150; // texts
const DRIFT = 0.04; // of the words may be new before it is another text: a counter, the time, an advert
const hash = (s, n = 8) => createHash('sha256').update(s).digest('base64url').slice(0, n);
const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** @param db { read, put } of ../daily/common  @param owner what tells the accounts apart */
function keeper(db, { owner = () => '', now = Date.now } = {}) {
  const all = () => (db.read().texts || []).filter((t) => t.owner === hash(owner()));
  const others = () => (db.read().texts || []).filter((t) => t.owner !== hash(owner()));
  const save = (list) => (list.length + others().length ? db.put({ texts: [...list, ...others()].slice(0, MOST) }) : db.put({}));
  const place = (where, purpose) => hash(where + '\n' + plain(purpose), 20);
  return {
    /** The marks of before, if this is still the same text. */
    find(where, purpose, { list, words }) {
      const it = all().find((t) => t.id === place(where, purpose));
      if (!it) return null;
      const at = new Map(), was = new Set(it.prints);
      let fresh = 0;
      for (const s of list) { const p = hash(plain(s.text), 6); if (!at.has(p)) at.set(p, s.n); if (!was.has(p)) fresh += s.words; }
      const ranked = it.marks.map(([i, kind]) => ({ n: at.get(it.prints[i]), kind: KINDS[kind] })).filter((m) => m.n);
      if (fresh > words * DRIFT || ranked.length < it.marks.length * 0.9 || Math.abs(it.words - words) > words * DRIFT * 2) return null;
      return { ranked, by: it.by, sent: list.length, at: it.at };
    },
    add(where, purpose, { list, words }, { ranked, by }, about) {
      const id = place(where, purpose), item = { id, owner: hash(owner()), at: now(), name: String(about.name || 'A text').slice(0, 120), sort: about.sort || 'page', by, words,
        prints: list.map((s) => hash(plain(s.text), 6)), marks: ranked.slice(0, 600).map((m) => [m.n - 1, KINDS.indexOf(m.kind)]) };
      save([item, ...all().filter((t) => t.id !== id)]);
      return id;
    },
    list: () => all().map(({ id, at, name, sort, marks, by }) => ({ id, at, name, sort, count: marks.length, by })),
    drop: (id) => save(id === undefined ? [] : all().filter((t) => t.id !== id)),
  };
}

module.exports = { keeper };
