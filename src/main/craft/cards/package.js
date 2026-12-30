'use strict';
// Writes a deck as Anki keeps it: a small database in a zip archive (.apkg, the form that every version since 2.1 reads), and the
// same cards as text for Anki's own text import and for Quizlet. Nothing of Anki is needed for it.
//
//   write(cards, { kept }) => { apkg: Buffer | null, kept, notes, count }      txt(cards), quizlet(cards) => text
//   inside(file) => { notes, decks }                                           what is in one of these packages
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { make } = require('../../rules/pages');
const { html, clozeHtml, plain, blanks } = require('./deck');

const SEP = '\x1f', MADE = 1767225600; // the kinds of cards never change, so that Anki sees the same ones in each package
const CSS = `.card { font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; font-size: 21px; line-height: 1.5; text-align: center; color: #1d2430; background: #fbfbfa; margin: 0; padding: 28px 18px; }
.q, .a { max-width: 34em; margin: 0 auto; overflow-wrap: anywhere; }
.q { font-weight: 600; }
.a { font-weight: 400; }
hr#answer { border: 0; border-top: 1px solid #d5d8de; max-width: 34em; margin: 22px auto; }
.e { max-width: 40em; margin: 20px auto 0; font-size: 17px; color: #4c5768; font-weight: 400; }
.s { margin-top: 22px; font-size: 13px; color: #6a7485; }
code { font-family: Consolas, Menlo, monospace; font-size: .92em; background: #eceef1; border-radius: 4px; padding: 1px 5px; }
.cloze { font-weight: 700; color: #1a5fb4; }
.nightMode.card, .nightMode .card, .night_mode .card { color: #e8eaee; background: #22252b; }
.nightMode hr#answer, .night_mode hr#answer { border-top-color: #464b55; }
.nightMode .e, .night_mode .e { color: #b6bdc9; }
.nightMode .s, .night_mode .s { color: #98a1b0; }
.nightMode code, .night_mode code { background: #343841; }
.nightMode .cloze, .night_mode .cloze { color: #8ab8ff; }`;
const MORE = '{{#Extra}}<div class="e">{{Extra}}</div>{{/Extra}}{{#Source}}<div class="s">{{Source}}</div>{{/Source}}';
const face = (front, back) => ({ qfmt: `<div class="q">{{${front}}}</div>`, afmt: `<div class="q">{{${front}}}</div><hr id="answer"><div class="a">{{${back}}}</div>${MORE}` });
const KINDS = {
  basic: { id: 1766100000001, name: 'Bob: question and answer', type: 0, fields: ['Front', 'Back', 'Extra', 'Source'], faces: [['Card 1', face('Front', 'Back')]], stock: 'Basic' },
  both: { id: 1766100000002, name: 'Bob: both ways', type: 0, fields: ['Front', 'Back', 'Extra', 'Source'], faces: [['Card 1', face('Front', 'Back')], ['Card 2', face('Back', 'Front')]], stock: 'Basic (and reversed card)' },
  cloze: { id: 1766100000003, name: 'Bob: fill the gap', type: 1, fields: ['Text', 'Extra', 'Source'], faces: [['Cloze', { qfmt: '<div class="q">{{cloze:Text}}</div>', afmt: `<div class="q">{{cloze:Text}}</div>${MORE}` }]], stock: 'Cloze' },
};

const sha = (s) => crypto.createHash('sha1').update(s).digest();
const flat = (s) => plain(s).toLowerCase().replace(/\{\{c\d+::|\}\}/g, '').replace(/\s+/g, ' ').trim();
const idOf = (name) => 1500000000000 + (sha(`deck ${name}`).readUIntBE(0, 5) % 200000000000);
const rootOf = (cards) => cards[0].deck.split('::')[0];
const keyOf = (card) => `${card.kind}|${flat(card.q)}`;
const guidOf = (root, key) => sha(`${root}|${key}`).toString('base64url').slice(0, 14);

/** The ids by which Anki knows a card again. A question that was only put in other words keeps the one it had.
 *  @param kept { root, ids: { key: [guid, answer] } } of the version before */
function idsOf(cards, kept = null) {
  const root = kept?.root || rootOf(cards), had = kept?.ids || {}, out = new Map(), used = new Set(), count = new Map();
  const keys = cards.map((c) => { const k = keyOf(c), n = (count.get(k) || 0) + 1; count.set(k, n); return n > 1 ? `${k}|${n}` : k; });
  keys.forEach((k) => { if (had[k]) { out.set(k, had[k][0]); used.add(had[k][0]); } });
  const free = Object.entries(had).filter(([k]) => !keys.includes(k));
  const words = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []);
  const near = (a, b) => { const x = words(a), y = words(b), n = [...x].filter((w) => y.has(w)).length; return n / Math.max(1, Math.min(x.size, y.size)); };
  cards.forEach((c, i) => {
    if (out.has(keys[i])) return;
    const same = free.filter(([k, [id]]) => !used.has(id) && k.startsWith(`${c.kind}|`)).map(([k, [id, a]]) => ({ id, w: near(k.slice(c.kind.length + 1), flat(c.q)) + (c.kind === 'cloze' ? 0.5 : near(a, flat(c.a)) || (a === flat(c.a) ? 1 : 0)) })).sort((a, b) => b.w - a.w)[0];
    const id = same && same.w >= 1.1 ? same.id : guidOf(root, keys[i]);
    out.set(keys[i], id);
    used.add(id);
  });
  return { guids: keys.map((k) => out.get(k)), kept: { root, ids: Object.fromEntries(cards.map((c, i) => [keys[i], [out.get(keys[i]), flat(c.a).slice(0, 80)]])) } };
}

const fieldsOf = (c) => (c.kind === 'cloze' ? [clozeHtml(c.q), html(c.e), html(c.s)] : [html(c.q), html(c.a), html(c.e), html(c.s)]);
const facesOf = (c) => (c.kind === 'both' ? [0, 1] : c.kind === 'cloze' ? [...new Set([...c.q.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1]) - 1))].sort((a, b) => a - b) : [0]);

const TABLES = `CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn); CREATE INDEX ix_cards_usn on cards (usn); CREATE INDEX ix_revlog_usn on revlog (usn); CREATE INDEX ix_cards_nid on cards (nid); CREATE INDEX ix_cards_sched on cards (did, queue, due); CREATE INDEX ix_revlog_cid on revlog (cid); CREATE INDEX ix_notes_csum on notes (csum);`;

const modelOf = (k) => ({
  id: k.id, name: k.name, type: k.type, mod: MADE, usn: 0, sortf: 0, did: null, css: CSS, tags: [], vers: [],
  latexPre: '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n', latexPost: '\\end{document}', latexsvg: false,
  flds: k.fields.map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: 'Segoe UI', size: 20, media: [] })),
  tmpls: k.faces.map(([name, f], ord) => ({ name, ord, ...f, bqfmt: '', bafmt: '', did: null })),
  req: k.faces.map((_, ord) => [ord, 'any', [k.type ? 0 : ord]]),
});
const deckOf = (id, name, now) => ({ id, name, mod: now, usn: 0, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false, browserCollapsed: false, desc: '', dyn: 0, conf: 1, extendNew: 0, extendRev: 0 });
const DCONF = { 1: { id: 1, mod: 0, name: 'Default', usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20 }, rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 }, lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 }, dyn: false } };

/** Whether this Bob can write a database. */
function database() { try { return require('node:sqlite').DatabaseSync; } catch { return null; } }

function write(cards, { kept: before = null, now = Date.now(), DB = database() } = {}) {
  const { guids, kept } = idsOf(cards, before), count = cards.reduce((n, c) => n + facesOf(c).length, 0);
  if (!DB) return { apkg: null, kept, notes: cards.length, cards: count };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-deck-')), file = path.join(dir, 'c.anki2'), secs = Math.floor(now / 1000);
  let db = null;
  try {
    db = new DB(file);
    db.exec('PRAGMA journal_mode = DELETE');
    db.exec(TABLES);
    db.exec('BEGIN');
    const names = new Set(cards.flatMap((c) => c.deck.split('::').map((_, i, all) => all.slice(0, i + 1).join('::'))));
    const decks = { 1: deckOf(1, 'Default', secs), ...Object.fromEntries([...names].map((n) => [idOf(n), deckOf(idOf(n), n, secs)])) };
    const used = [...new Set(cards.map((c) => c.kind))];
    const conf = { nextPos: cards.length + 1, estTimes: true, activeDecks: [1], sortType: 'noteFld', timeLim: 0, sortBackwards: false, addToCur: true, curDeck: 1, newBury: true, newSpread: 0, dueCounts: true, curModel: String(KINDS[used[0]].id), collapseTime: 1200 };
    db.prepare('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)').run(secs - (secs % 86400), now, now, JSON.stringify(conf), JSON.stringify(Object.fromEntries(used.map((k) => [KINDS[k].id, modelOf(KINDS[k])]))), JSON.stringify(decks), JSON.stringify(DCONF), '{}');
    const note = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, -1, ?, ?, ?, ?, 0, \'\')'), one = db.prepare('INSERT INTO cards VALUES (?, ?, ?, ?, ?, -1, 0, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, \'\')');
    let id = now;
    cards.forEach((c, i) => {
      const flds = fieldsOf(c), bare = flds[0].replace(/<[^>]*>/g, ''), nid = now + i;
      note.run(nid, guids[i], KINDS[c.kind].id, secs, c.tags.length ? ` ${c.tags.join(' ')} ` : '', flds.join(SEP), bare, parseInt(sha(bare).toString('hex').slice(0, 8), 16));
      for (const ord of facesOf(c)) one.run(id++, nid, idOf(c.deck), ord, secs, i + 1);
    });
    db.exec('COMMIT');
    db.close();
    db = null;
    return { apkg: make({ 'collection.anki2': fs.readFileSync(file), media: '{}' }), kept, notes: cards.length, cards: count };
  } finally {
    try { db?.close(); } catch {}
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

const cell = (s) => (/["\t\n]|^#/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** For Anki's File > Import, see docs.ankiweb.net/importing/text-files.html. It uses the card types that Anki brings along. */
function txt(cards) {
  // Anki's own card for both ways shows all of the back as a question, and an example there gives the word away: so two plain cards.
  const rows = cards.flatMap((c) => (c.kind === 'both' ? [{ ...c, kind: 'basic' }, { ...c, kind: 'basic', q: c.a, a: c.q }] : [c])).map((c) => {
    const more = [html(c.e), c.s && `<small>${html(c.s)}</small>`].filter(Boolean).join('<br><br>');
    return [KINDS[c.kind].stock, c.deck, c.kind === 'cloze' ? clozeHtml(c.q) : html(c.q), c.kind === 'cloze' ? more : [html(c.a), more].filter(Boolean).join('<br><br>'), c.tags.join(' ')].map(cell).join('\t');
  });
  return `${['#separator:Tab', '#html:true', '#notetype column:1', '#deck column:2', '#tags column:5', ...rows].join('\n')}\n`;
}

/** For Quizlet's Import: a term, a tab, its definition, one on each line. */
function quizlet(cards) {
  const line = (q, a) => `${q}\t${a}`;
  return `${cards.flatMap((c) => (c.kind === 'cloze' ? blanks(c).map(([q, a]) => line(q, a)) : [line(plain(c.q), plain(c.a))])).join('\n')}\n`;
}

/** What is in a package that was written here: for comparing after an import. */
function inside(file) {
  const DB = database(), buf = fs.readFileSync(file), at = buf.indexOf('collection.anki2') - 30;
  if (!DB || at < 0 || buf.readUInt32LE(at) !== 0x04034b50) return null;
  const from = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-deck-')), tmp = path.join(dir, 'c.anki2');
  let db = null;
  try {
    fs.writeFileSync(tmp, zlib.inflateRawSync(buf.subarray(from, from + buf.readUInt32LE(at + 18))));
    db = new DB(tmp, { readOnly: true });
    const all = Object.values(JSON.parse(db.prepare('SELECT decks FROM col').get().decks)), used = db.prepare('SELECT DISTINCT did FROM cards').all().map((r) => r.did);
    return { notes: db.prepare('SELECT count(*) AS n FROM notes').get().n, cards: db.prepare('SELECT count(*) AS n FROM cards').get().n, decks: all.filter((d) => used.includes(d.id)).map((d) => d.name) };
  } finally {
    try { db?.close(); } catch {}
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

module.exports = { write, txt, quizlet, inside, idsOf, database, KINDS, CSS, facesOf };
