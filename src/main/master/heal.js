'use strict';
// A button that is not there under its name: it may have moved, be called something else since the last update, or in
// another language. What Bob has seen in the demonstration tells which one it is now: the kind, the place, what is
// around it, and which names were already there then. Only one that is clearly it is taken, never a risky one for a
// harmless one, and what came of the stage still has to be right. No model is asked.
const { alike } = require('../video/follow');
const { others, key: keyOf } = require('../menus/names');
const { labelRisk } = require('../risk');
const { look } = require('./scene');

const T = { edit: 50004, drop: 50003, spin: 50016, item: 50007, tree: 50024, row: 50029, button: 50000, split: 50031, menu: 50011, link: 50005, tab: 50019, bar: 50037 };
const BOXES = new Set([T.edit, T.drop, T.spin, 50002, 50013, 50015]), ROWS = new Set([T.item, T.tree, T.row]);
const PRESSED = [T.button, T.split, T.link];
const ENOUGH = 0.62, AHEAD = 0.12;
// Words that programs use for one and the same thing. Sending and submitting are both asked about, so they may stand for each other.
const SAME = [
  ['export', 'save picture', 'save image', 'save as', 'save a copy', 'save copy', 'download', 'export as', 'exportieren', 'speichern unter', 'exporter', 'exportar'],
  ['save', 'save changes', 'apply', 'done', 'finish', 'ok', 'keep', 'speichern', 'fertig', 'übernehmen', 'enregistrer', 'guardar', 'store', 'update'],
  ['submit', 'send', 'send form', 'submit form', 'absenden', 'senden', 'envoyer', 'enviar', 'send request', 'submit request', 'send now'],
  ['create', 'add', 'new', 'make', 'insert', 'erstellen', 'hinzufügen', 'neu', 'ajouter', 'créer', 'crear', 'añadir'],
  ['search', 'find', 'go', 'look up', 'suchen', 'rechercher', 'buscar'],
  ['next', 'continue', 'go on', 'weiter', 'suivant', 'siguiente', 'proceed'],
  ['open', 'choose', 'select', 'browse', 'öffnen', 'auswählen', 'ouvrir', 'abrir'],
  ['name', 'full name', 'your name', 'file name', 'dateiname', 'nom', 'nombre', 'title'],
  ['email', 'e mail', 'email address', 'mail address', 'e mail address', 'your email'],
  ['phone', 'phone number', 'telephone', 'mobile', 'telefon'], ['filter', 'filters', 'refine'], ['print', 'drucken', 'imprimer', 'imprimir'],
  ['date', 'day', 'when', 'datum', 'fecha'], ['amount', 'total', 'sum', 'price', 'betrag', 'montant'], ['customer', 'client', 'account', 'kunde'],
  ['quantity', 'how many', 'qty', 'number of items', 'count', 'menge', 'anzahl', 'quantité', 'cantidad'],
  ['format', 'file type', 'type', 'save as type', 'dateityp', 'kind'], ['settings', 'options', 'preferences', 'einstellungen'],
];
const DOING = 7; // the first of them say what is done, the others what something is
const plain = (s) => String(s).toLowerCase().replace(/&/g, '').replace(/(?:…|\.{3})$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const bare = (s) => plain(s).replace(/ as$/, ''), group = (name) => SAME.filter((g) => g.includes(plain(name)) || g.includes(bare(name)));

/** How alike two names are in meaning: 1 the same, 0.85 what other programs call it. */
function named(a, b) {
  if (plain(a) === plain(b) || keyOf(a) === keyOf(b) || others(a).includes(keyOf(b))) return 1;
  if (group(a).some((g) => g.includes(plain(b)) || g.includes(bare(b)))) return 0.85;
  // "New event" and "Create", "Submit order" and "Send form": the same thing is done, only said another way.
  const [x, y] = [a, b].map((s) => plain(s).split(' ')[0]);
  return Math.max(alike(a, b), x !== y && SAME.slice(0, DOING).some((g) => g.includes(x) && g.includes(y)) ? 0.72 : 0);
}
const sameKind = (a, b) => (a === b ? 1 : (PRESSED.includes(a) && PRESSED.includes(b)) || (BOXES.has(a) && BOXES.has(b)) ? 0.7 : 0);

/**
 * @param want the name in the line  @param mark what was seen of it  @param known the names that were there in the demonstration
 * @returns { name, score, why } or null when nothing is clearly it
 */
function closest(items, want, { mark = null, known = [], box = false } = {}) {
  const had = new Set(known.map(plain)), risky = !!labelRisk(want), near = (mark?.near || []).map(plain);
  const all = items.filter((it) => it.name && it.type !== T.bar && (box ? BOXES.has(it.type) : !BOXES.has(it.type) || [50002, 50013].includes(it.type)) && (!ROWS.has(it.type) || ROWS.has(mark?.type)));
  const scored = all.map((it) => {
    const like = Math.max(0, ...want.split('|').map((w) => named(w.trim(), it.name))), fresh = !had.has(plain(it.name));
    // One that was there under this name when it was shown is another button.
    if (like < 1 && !fresh) return null;
    if (labelRisk(it.name) && !risky) return null;
    const kind = mark ? sameKind(mark.type, it.type) : 0.5, off = mark ? Math.hypot(mark.rx - it.rx, mark.ry - it.ry) : 1;
    const place = Math.max(0, 1 - off * 3);
    const around = all.filter((o) => o !== it).map((o) => ({ n: plain(o.name), d: Math.hypot(o.rx - it.rx, o.ry - it.ry) })).sort((a, b) => a.d - b.d).slice(0, 5).map((o) => o.n);
    const with_ = near.length ? near.filter((n) => around.includes(n)).length / Math.min(near.length, 3) : 0;
    return { it, like, by: near.filter((n) => all.some((o) => o !== it && plain(o.name) === n)).length, score: like >= 1 ? 1 + place / 10 : like * 0.55 + kind * 0.15 + place * 0.15 + Math.min(1, with_) * 0.15 + (known.length ? 0.1 : 0) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const [one, two] = scored;
  if (!one || one.score < ENOUGH) {
    // It has a name that says nothing to him, but it is the only new one of its kind, where the old one was, among the same neighbours.
    const fresh = scored.filter((s) => mark && sameKind(mark.type, s.it.type) === 1 && (Math.hypot(mark.rx - s.it.rx, mark.ry - s.it.ry) < 0.08 || !near.length || s.by * 2 >= Math.min(near.length, 3)));
    const gone = !all.some((it) => plain(it.name) === plain(want));
    if (known.length > 3 && gone && fresh.length === 1 && scored.filter((s) => sameKind(mark.type, s.it.type) === 1).length === 1 && !!labelRisk(fresh[0].it.name) === risky) return { name: fresh[0].it.name, score: fresh[0].score, by: 'place' };
    return null;
  }
  if (two && one.score - two.score < AHEAD && plain(two.it.name) !== plain(one.it.name)) return null;
  return { name: one.it.name, score: one.score, by: one.like >= 0.85 ? 'name' : 'place' };
}

// What may be waved away without asking when it lies in the way, and what must not be.
const AWAY = /^(?:not now|later|maybe later|remind me later|no,? thanks|no thank you|skip(?: tour| for now)?|got it|dismiss|close|x|×|schließen|später|nein danke|nicht jetzt|überspringen|verstanden|plus tard|non merci|ignorer|fermer|ahora no|más tarde|cerrar|only necessary|reject all|necessary only|nur notwendige|alle ablehnen)$/i;
const GRAVE = /\b(?:unsaved|save (?:your |the )?changes|discard|delete|lose|lost|overwrite|replace|payment|pay|sign|password|licen[sc]e|agree|error|fail\w*|could not|couldn[’']t|cannot|can[’']t)\b/i;

/** The button that closes something unexpected on top, or null. @param known names of the demonstration */
function inTheWay(scene, known = []) {
  const had = new Set(known.map(plain)), hits = scene.items.filter((it) => AWAY.test(it.name) && PRESSED.includes(it.type) && !had.has(plain(it.name)));
  if (!hits.length || GRAVE.test(scene.words.join(' ')) || scene.items.some((it) => it.front && GRAVE.test(it.name))) return null;
  // "Close" stands on many things. Alone it only counts on something that lies on top.
  const sure = hits.find((it) => !/^(?:close|x|×|schließen|fermer|cerrar)$/i.test(it.name)) || hits.find((it) => it.front);
  return sure ? sure.name : null;
}

module.exports = { closest, named, inTheWay, look, plain };
