'use strict';
// The words of the user's documents, in a small database of its own on this PC.
// SQLite finds the passages that share a word with the question; which of them
// answers it best is worked out here.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { split, stem, formsOf, EMPTY, plain } = require('../memory/words');
const { kinOf, asWritten } = require('./synonyms');
const { clues, near, family } = require('./clues');

const VERSION = 2; // of what is in the database; another one is built anew
const MOST_LETTERS = 250e6; // of all documents together
const LOOK_AT = 300; // passages that are weighed for one question, and for each telling word in it
const EACH = 100;
const KIN = 0.72; // what another word for the same thing is worth
const nameWords = (name) => name.replace(/\.\w+$/, '').replace(/[_.-]+/g, ' ').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');

// What people say around a question, and what no document would hold.
const TALK = new Set('document file paper note doc pdf folder find look search show tell name thing please say said write wrote written mention mentioned accord accordingly according state stated contain regard regarding concern concerning supposed exactly anything something ever again actually still'.split(' ').map(stem));
// What kind of answer they are after.
const WANTS = [
  [/\bhow (?:much|expensive)\b|\b(?:cost|price|fee|rent|salary|deposit|amount|total|budget)\b/i, /[$€£¥]\s?\d|\d\s?(?:[$€£¥]|(?:usd|eur|gbp|cad|dollars?|euros?|pounds?)\b)/i],
  [/\b(?:when|what (?:day|date|time)|how (?:long|soon)|until|deadline)\b/i, /\b(?:\d{1,2}[:.]\d\d|\d{4}|\d+ (?:days?|weeks?|months?|years?|hours?|minutes?)|january|february|march|april|may|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i],
  [/\bhow many\b/i, /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)\b/i],
  [/\b(?:phone|number|call|reach)\b/i, /\+?\d[\d ()-]{6,}/],
  [/\bwhere\b|\baddress\b/i, /\b(?:street|road|avenue|floor|room|building|suite|st\.|rd\.|ave\.)/i],
];

/** One letter too many, too few or another: "Meier" for "Meyer". */
function close(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0, j = 0, wrong = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) i++, j++;
    else if (++wrong > 1) return false;
    else if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else if (a[i + 1] === b[j] && a[i] === b[j + 1]) i += 2, j += 2;
    else i++, j++;
  }
  return wrong + (a.length - i) + (b.length - j) <= 1;
}
const quote = (w) => `"${w.replace(/"/g, '')}"`;

class Index {
  constructor(file) {
    this.file = file;
    try {
      this.open();
    } catch (e) {
      // A busy volume or a temporary permissions error is no reason to erase a
      // healthy index. Rebuild only for a version change, SQLITE_CORRUPT or NOTADB.
      if (e.code !== 'LIBRARY_VERSION' && ![11, 26].includes(e.errcode & 255)) {
        try { this.close(); } catch {}
        throw e;
      }
      this.drop();
      this.open();
    }
  }

  open() {
    if (this.file !== ':memory:') {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.closeSync(fs.openSync(this.file, 'a', 0o600)); // nobody else on this computer needs to read it
    }
    const db = (this.db = new DatabaseSync(this.file));
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -16000; PRAGMA temp_store = MEMORY');
    const { user_version: has } = db.prepare('PRAGMA user_version').get();
    if (has && has !== VERSION) throw Object.assign(new Error('made by another version'), { code: 'LIBRARY_VERSION' });
    db.exec(`
      CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, path TEXT UNIQUE, root TEXT, name TEXT, title TEXT, mtime REAL, size INTEGER, letters INTEGER, state TEXT, last INTEGER, scans TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS files_by_name ON files(name COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS files_by_time ON files(mtime DESC);
      CREATE VIRTUAL TABLE IF NOT EXISTS passages USING fts5 (title, folder, head, body, place UNINDEXED, file UNINDEXED, tokenize = 'porter unicode61 remove_diacritics 2');
      CREATE VIRTUAL TABLE IF NOT EXISTS vocab USING fts5vocab (passages, row);
      PRAGMA user_version = ${VERSION}`);
    this.sql = {
      put: db.prepare('INSERT INTO files (id, path, root, name, title, mtime, size, letters, state, last, scans) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
      add: db.prepare('INSERT INTO passages (rowid, title, folder, head, body, place, file) VALUES (?, ?, ?, ?, ?, ?, ?)'),
      by: db.prepare('SELECT * FROM files WHERE path = ?'),
      path: db.prepare('SELECT path FROM files WHERE id = ?'),
      first: db.prepare('SELECT rowid AS n, head, body AS text, place FROM passages WHERE rowid = ?'),
      named: db.prepare(`SELECT p.rowid AS n, p.head, p.body, p.place, p.folder, f.id, f.path, f.name, f.title, f.mtime, f.state
        FROM files f JOIN passages p ON p.rowid = f.id WHERE f.name LIKE ? ESCAPE '!'
        ORDER BY f.name = ? COLLATE NOCASE DESC, f.mtime DESC LIMIT ?`),
      like: db.prepare(`SELECT p.rowid AS n, p.head, p.body, p.place, p.folder, f.id, f.path, f.name, f.title, f.mtime, f.state
        FROM files f JOIN passages p ON p.rowid = f.id WHERE f.name LIKE ? ESCAPE '!' ORDER BY f.mtime DESC LIMIT 400`),
      wipe: db.prepare('DELETE FROM passages WHERE rowid BETWEEN ? AND ?'),
      gone: db.prepare('DELETE FROM files WHERE id = ?'),
      count: db.prepare('SELECT count(*) AS n FROM (SELECT 1 FROM passages WHERE passages MATCH ? LIMIT 20000)'),
      find: db.prepare(`SELECT p.rowid AS n, p.head, p.body, p.place, p.folder, f.id, f.path, f.name, f.title, f.mtime, f.state FROM (SELECT rowid AS r FROM passages WHERE passages MATCH ? ORDER BY bm25(passages, 4, 1.5, 2, 1) LIMIT ?) JOIN passages p ON p.rowid = r JOIN files f ON f.id = p.file`),
      around: db.prepare('SELECT rowid AS n, head, body AS text, place FROM passages WHERE rowid BETWEEN ?2 AND ?3 AND file = ?1'),
      near: db.prepare('SELECT term FROM vocab WHERE term >= ? AND term < ?'),
      last: db.prepare('SELECT max(last) AS n FROM files'),
    };
    this.next = (this.sql.last.get().n || 0) + 1;
  }

  close() {
    this.db?.close();
    this.db = null;
  }

  /** Deletes it from the disk. */
  drop() {
    try {
      this.close();
    } catch {}
    for (const end of ['', '-wal', '-shm', '-journal']) fs.rmSync(this.file + end, { force: true });
  }

  all(sql, ...args) {
    return this.db.prepare(sql).all(...args);
  }

  /** What is known already: path to { mtime, size } */
  known() {
    return new Map(this.all('SELECT path, mtime, size, state FROM files').map((f) => [f.path, f]));
  }

  /**
   * @param doc { title, passages, state, scans }. State is 'wait' and 'blank' for a picture that nobody has read yet and for one
   *   without words, 'cloud' for a document of which only the name is here. `scans` are the pages that the reader of pictures has still to look at
   */
  put({ file, root, mtime, size }, { title = '', passages = [], state = 'ok', scans = [], privateForm = false }) {
    // An ordinary empty file can still be found by name. A private form
    // must not produce a search hit, even if this path was indexed before.
    if (privateForm) return this.remove([file]);
    const { sql } = this, name = path.basename(file);
    const folder = path.relative(path.dirname(root), path.dirname(file)).split(path.sep).join(' ');
    const said = `${nameWords(name)} ${title && !name.includes(title) ? title : ''}`.trim();
    this.db.exec('BEGIN');
    try {
      this.take(file);
      const first = this.next, unseen = state === 'wait' || state === 'blank';
      if (unseen) this.next++; // a photo is not found by its name, or every question about holidays would end there
      // One without any words in it can still be found by its name.
      for (const p of passages.length ? passages : unseen ? [] : [{ head: '', text: '', where: '' }]) sql.add.run(this.next++, said, folder, p.head || '', p.text, p.where || '', first);
      sql.put.run(first, file, root, name, title, mtime, size, passages.reduce((n, p) => n + p.text.length, 0), state, this.next - 1, scans.join()); // its number is that of its first passage
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  take(file) {
    const f = this.sql.by.get(file);
    if (!f) return;
    this.sql.wipe.run(f.id, f.last);
    this.sql.gone.run(f.id);
  }

  remove(files) {
    this.db.exec('BEGIN');
    try {
      files.forEach((f) => this.take(f));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  numbers() {
    const t = this.db.prepare(`SELECT coalesce(sum(state NOT IN ('wait', 'blank', 'cloud')), 0) AS files, coalesce(sum(letters), 0) AS letters, coalesce(sum(state = 'empty' AND scans = ''), 0) AS empty, coalesce(sum(scans <> ''), 0) AS scans, coalesce(sum(state = 'empty' AND scans <> ''), 0) AS unread, coalesce(sum(state = 'locked'), 0) AS locked, coalesce(sum(state IN ('failed', 'large')), 0) AS failed FROM files`).get();
    return { ...t, roots: Object.fromEntries(this.all(`SELECT root, count(*) AS n FROM files WHERE state NOT IN ('wait', 'blank', 'cloud') GROUP BY root`).map((r) => [r.root, r.n])) };
  }

  /** What the reader of pictures should look at next: the scanned papers first, then the pictures, the newest ones of each. */
  waiting(without = []) {
    const f = this.all(`SELECT path, mtime, size, scans FROM files WHERE scans <> '' ORDER BY state = 'wait', mtime DESC LIMIT ${without.length + 1}`).find((r) => !without.includes(r.path));
    return f ? { file: f.path, mtime: f.mtime, size: f.size, pages: f.scans.split(',').map(Number) } : null;
  }

  /** How many letters still go in before it holds as much as it may. */
  get room() {
    return MOST_LETTERS - this.db.prepare('SELECT coalesce(sum(letters), 0) AS n FROM files').get().n;
  }

  // --- searching ------------------------------------------------------------------------------
  /** Words of the index that could be meant by one that is not in it: heard wrong, or typed wrong. */
  nearly(word) {
    if (word.length < 5) return [];
    const start = word.slice(0, 1), s = stem(word), matches = [];
    for (const { term } of this.sql.near.iterate(start, `${start}\u{10ffff}`)) {
      if (term.length > 3 && !/\d/.test(term) && (close(term, word) || (s.length > 4 && close(term, s)))) matches.push(term);
      if (matches.length >= 5) break;
    }
    return matches;
  }

  /** The question as groups of words, each with what it is worth: the rarer, the more. */
  groups(question, { typing = false } = {}) {
    const all = split(question), rare = (n) => Math.log(1 + Math.max(1, this.next) / (1 + n));
    let words = all.filter((w, i) => !EMPTY.has(w) || (typing && i === all.length - 1 && w.length > 2));
    const telling = words.filter((w) => !TALK.has(stem(w)));
    if (telling.length || !typing) words = telling; // "where is my document?" asks for no word in particular
    const seen = new Set(), out = [];
    words.forEach((word) => {
      const s = stem(word);
      if (seen.has(s)) return;
      seen.add(s);
      const open = typing && word === all.at(-1) && word.length > 1;
      let match = [quote(word) + (open ? '*' : ''), ...formsOf(s).filter((w) => w !== word).map(quote)].join(' OR '), n = this.sql.count.get(match).n, has = [s], sure = 1;
      if (!open && !n && word.length > 4) {
        n = this.sql.count.get(`${quote(word)}*`).n; // "Kündigung" in "Kündigungsfrist"
        if (n) match = `${quote(word)}*`;
      }
      if (!n) {
        const near = this.nearly(word);
        if (near.length) {
          has = near;
          sure = 0.65;
          match = near.map(quote).join(' OR ');
          n = this.sql.count.get(match).n;
        }
      }
      // Another word for it is worth what it tells by itself: "payment" is in every second letter, "Apoquel" in one.
      const kin = new Map();
      if (!typing) {
        for (const k of kinOf(s)) {
          if (words.some((w) => stem(w) === k)) continue;
          const say = [...new Set([asWritten(k), ...formsOf(k)])].map(quote).join(' OR '), often = this.sql.count.get(say).n;
          if (often) kin.set(k, { match: say, worth: rare(often) });
        }
      }
      out.push({ word, has: new Set(has), kin, open: open || match.endsWith('*') ? plain(word) : '', match, n, sure, worth: rare(n) });
    });
    // A word that is nowhere is worth what the best other word for it is; without one it says that something
    // is missing, but not more than the rarest word that there is.
    const most = Math.max(1, ...out.filter((g) => g.n).map((g) => g.worth));
    for (const g of out) if (!g.n) g.worth = g.kin.size ? Math.max(...[...g.kin.values()].map((k) => k.worth)) : most;
    return out;
  }

  /**
   * @param itself the document is wanted, more than what is in it: its name counts for more
   * @param changed { from, to } nothing but what was saved in that time, the newest first
   * @param typing they are still writing the last word, and want what has these very words
   * @returns [{ id, path, name, place, head, text, score, covers, hits }], best first. `covers` is the share
   *          of the question that the passage has words for; `hits` are the stems that did it
   */
  search(question, { most = 5, each = 3, typing = false, itself = false, changed = null, now = Date.now() } = {}) {
    if (changed) return this.recent({ when: changed, most });
    // Full-text search splits names on punctuation and capital letters. A typed filename
    // can be more specific than those words ("TravelBudget2026.xlsx", for example).
    const literal = typing ? question.trim().replace(/^["“](.*)["”]$/, '$1') : '';
    const named = literal.length >= 2 ? this.sql.named.all(literal.replace(/[!_%]/g, '!$&') + '%', literal, most) : [];
    const prefix = literal.toLowerCase();
    const exact = named.filter((r) => r.name.toLowerCase() === prefix);
    const byName = (list) => list.map(({ body, state, folder, ...r }, i) => ({ ...r, text: body, score: 1 - i / 100, covers: 1, hits: [], ...(state === 'cloud' ? { away: true } : {}) }));
    if (exact.length) return byName(exact);
    const about = clues(question, now);
    // “The notes from Monday” may be called just that. A name with every word that was said comes before the day on which something was saved.
    const whole = itself && about.when ? this.titled(question, most) : [];
    if (whole.length) return byName(whole);
    const terms = this.groups(about.text, { typing });
    const groups = terms.length ? terms : this.groups(question, { typing }); // "the presentation": perhaps one speaks of it
    const matched = groups.some((g) => g.n || g.kin.size);
    // "What I worked on yesterday", "the PDF from last week": nothing to look for but the time and the kind.
    if (!matched || !terms.length) {
      if (named.length) return byName(named);
      // An absent filename must not quietly turn into all PDFs or all text files.
      const generic = !typing || terms.every((g) => TALK.has(stem(g.word)));
      const list = generic && (about.when || about.kind || about.order) ? this.recent({ ...about, most }) : [];
      if (list.length) return list;
    }
    if (!matched) return [];
    const match = groups.flatMap((g) => [g.match, ...[...g.kin.values()].map((k) => k.match)]).join(' OR ');
    const wants = WANTS.filter(([asks]) => asks.test(question)).map(([, has]) => has);
    const worth = groups.reduce((n, g) => n + g.worth, 0), year = now - 365 * 86400e3;
    const names = new Set((about.when?.names || []).map(stem));
    // A rare word would drown among passages that are full of the common ones, so each is looked for by itself as well.
    const rows = new Map(this.sql.find.all(match, LOOK_AT).map((r) => [r.n, r]));
    for (const r of named) rows.set(r.n, r);
    if (groups.length > 1) for (const g of groups.filter((g) => g.n).sort((a, b) => b.worth - a.worth).slice(0, 5)) for (const r of this.sql.find.all(g.match, EACH)) rows.set(r.n, r);
    const found = [...rows.values()].map((r) => {
      const words = split(r.body), body = words.map(stem), folder = new Set(split(r.folder).map(stem)), titled = new Set(split(`${nameWords(r.name)} ${r.title}`).map(stem)), top = new Set([...split(r.head).map(stem), ...titled]);
      const dated = about.when && (names.size && [...names].some((w) => titled.has(w)) ? 1 : near(r.mtime, about.when));
      const hits = new Set();
      let score = 0, covers = 0;
      const places = [];
      for (const g of groups) {
        const own = (s, w) => g.has.has(s) || (g.open && w.startsWith(g.open));
        let direct = 0, kin = 0, best = 0, at = -1;
        body.forEach((s, i) => {
          if (own(s, words[i])) direct++, hits.add(s), (at = at < 0 ? i : at);
          else if (g.kin.has(s)) kin++, hits.add(s), (best = Math.max(best, g.kin.get(s).worth)), (at = at < 0 ? i : at);
        });
        const above = [...top].some((s) => own(s, s)) ? 1 : [...top].some((s) => g.kin.has(s)) ? KIN : [...folder].some((s) => own(s, s)) ? 0.5 : 0;
        const n = direct + kin * KIN, much = (n * 2.2) / (n + 1.2 * (0.4 + (0.6 * body.length) / 90));
        const tells = direct ? 1 : Math.min(1, best / g.worth);
        const known = about.when?.kept && names.has(stem(g.word)) && dated === 1; // it is from that month, whether it says so or not
        const quality = known || direct ? g.sure : Math.max(kin ? KIN * Math.sqrt(tells) : 0, above * 0.85);
        score += g.worth * (much * (itself ? 0.5 : 1) * (direct ? 1 : KIN * tells) + (known ? 1 : above) * (above === 1 && [...titled].some((s) => own(s, s)) ? (itself ? 4 : 1.5) : 0.9)); // what a paper is called says what it is about
        covers += g.worth * quality;
        if (at >= 0) places.push(at);
      }
      covers /= worth;
      if (prefix && r.name.toLowerCase().startsWith(prefix)) {
        score += worth * 2;
        covers = Math.max(covers, 0.85);
      }
      // Words that stand together belong together.
      const span = places.length > 1 ? Math.max(...places) - Math.min(...places) : 0;
      if (places.length > 1) score *= 1 + 0.25 * Math.max(0, 1 - span / 40);
      if (wants.length) score *= wants.some((re) => re.test(r.body)) ? 1.2 : /\d/.test(r.body) ? 1 : 0.75; // without any number it is no answer to "how much"
      if (itself) { // "the budget" is "Budget 2026" rather than "Budget notes"
        const name = split(family(r.name)).map(stem), told = name.filter((s) => groups.some((g) => g.has.has(s) || g.kin.has(s)));
        score *= 1 + (0.6 * told.length) / Math.max(1, name.length);
      }
      if (/\.(?:xlsx?|csv)$/i.test(r.name) && wants.length && /\d{2}/.test(r.body)) score *= 1.15; // a sheet names no currency
      if (r.mtime > year) score *= 1.04;
      if (about.when) score *= about.when.firm ? 0.2 + 0.8 * dated : 0.75 + 0.25 * dated;
      if (about.kind && !about.kind.is.test(r.name)) score *= about.kind.firm ? 0.3 : 0.85;
      return { id: r.id, path: r.path, name: r.name, title: r.title, mtime: r.mtime, place: r.place, head: r.head, text: r.body, score: score * (0.35 + 0.65 * covers), covers, hits: [...hits], n: r.n, ...(r.state === 'cloud' ? { away: true } : {}) };
    }).sort((a, b) => b.score - a.score);
    this.order(found, about.order);
    const out = [], per = new Map(), texts = new Set();
    for (const r of found) {
      if (out.length >= most || r.score < found[0].score * (typing ? 0.12 : 0.2)) break;
      const n = per.get(r.path) || 0, same = r.text.slice(0, 300);
      if (n >= each || (!typing && same && texts.has(same))) continue; // copies are distinct choices, but quoted only once
      per.set(r.path, n + 1);
      texts.add(same);
      out.push(r);
    }
    return typing ? out : this.fill(out, most);
  }

  /** Those whose name has all of the words, the day, month or year included. */
  titled(question, most) {
    const words = split(question).filter((w) => !/^(?:the|my|our|a|an|that|those|of|from|in|on|for|i|s|one|files?|documents?|docs?|papers?|pdfs?)$/i.test(w));
    if (words.length < 2 || !words.some((w) => w.length > 3)) return [];
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a)), want = words.map(stem);
    return this.sql.like.all(`%${longest.slice(0, Math.max(3, longest.length - 2)).replace(/[!_%]/g, '!$&')}%`)
      .filter((r) => ((has) => want.every((w) => has.has(w)))(new Set(split(nameWords(r.name)).map(stem)))).slice(0, most);
  }

  /** Of several that fit alike, the one that they mean: the newest or the oldest when they say so, and the newest version of one paper in any case. */
  order(found, order) {
    const best = found[0];
    if (!best) return;
    const tops = new Map();
    for (const r of found) if (!tops.has(r.path)) tops.set(r.path, r);
    const like = [...tops.values()].filter((r) => r.score >= best.score * (order ? 0.45 : 0.7) && r.covers >= best.covers * (order ? 0.8 : 0.95) && (order || family(r.name) === family(best.name)));
    const first = like.reduce((a, b) => ((order === 'old' ? b.mtime < a.mtime : b.mtime > a.mtime) ? b : a));
    if (first === best) return;
    first.score = best.score * 1.05;
    found.sort((a, b) => b.score - a.score);
  }

  /** The documents of a time or a kind, the newest first. */
  recent({ kind = null, when = null, order = '', downloads = false, most = 5 }) {
    // Walk metadata in date order and read passages only for the requested files.
    // Applying a fixed limit first made a less common file type disappear.
    const dated = when ? 'AND mtime >= ? AND mtime < ?' : '';
    const query = this.db.prepare(`SELECT id, path, name, title, mtime, state FROM files WHERE state NOT IN ('wait', 'blank') ${dated} ORDER BY mtime ${order === 'old' ? 'ASC' : 'DESC'}`);
    const out = [];
    for (const { state, ...r } of query.iterate(...(when ? [when.from, when.to] : []))) {
      if (out.length >= most) break;
      if ((kind && !kind.is.test(r.name)) || (downloads && !/[\\/]downloads[\\/]/i.test(r.path))) continue;
      const first = this.sql.first.get(r.id);
      if (first) out.push({ ...r, ...first, score: 1 - out.length / 100, covers: 1, hits: [], listed: true, ...(state === 'cloud' ? { away: true } : {}) });
    }
    return out;
  }

  /** The right document is found more easily than the right place in it, so what stands around the best passage goes along while there is room. */
  fill(out, most) {
    const best = out[0];
    if (!best) return out;
    const has = new Set(out.map((r) => r.n));
    const rest = this.sql.around.all(best.id, best.n - 6, best.n + 6).filter((r) => !has.has(r.n) && r.text).sort((a, b) => Math.abs(a.n - best.n) - Math.abs(b.n - best.n));
    // In place of what comes from elsewhere and fits much less.
    const good = out.filter((r) => r.id === best.id || r.score > best.score * 0.45);
    const more = rest.slice(0, Math.max(0, most - good.length)).map((r) => ({ ...best, ...r, score: 0, covers: 0, hits: [] }));
    return [...good, ...more, ...out.filter((r) => !good.includes(r))].slice(0, most).sort((a, b) => b.score - a.score);
  }

  entry(file) {
    return this.sql.by.get(file);
  }

  path(id) {
    return this.sql.path.get(id)?.path || null;
  }
}

module.exports = { Index };
