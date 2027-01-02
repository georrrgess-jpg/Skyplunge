'use strict';
// What is at stake at a button: what the box says would be lost, which one it is about, what is ticked, for what day and for how much.
// "Replace the file that is already there?" for a contact, or a bare “Book now”, leaves them to guess at what they say yes to.
// Everything here goes by what stands on the screen and by what the user has asked for; no request is made for it.
const { mnemonic } = require('./menus/labels');

const clean = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const CHECK = 50002, FIELD = 50004;

// Deeds that the words in risk.js do not know, as each of them is harmless in some places.
const SIGN_IN = /^(?:sign|log) ?in\b|^(?:sign|log) me in\b|^continue (?:as|with) \S|^(?:anmelden|einloggen|se connecter|iniciar sesión|acceder|accedi|inloggen|aanmelden|iniciar sessão|entrar|zaloguj(?: się)?|войти)(?!\p{L})/iu;
const REGISTER = /^(?:register|sign (?:me )?up|enroll?|create (?:an? |my |your |the )?account|join (?:now|today))\b|^(?:confirm|complete|finish) (?:the |your |my )?(?:registration|sign-?up|enrol\w*|attendance|application|transfer|request)\b|^(?:registrieren|(?:verbindlich )?anmeldung (?:abschicken|bestätigen)|s'inscrire|registrarse|registrati|registreren|registrar-se)(?!\p{L})/iu;
const TERMS = /^(?:(?:yes,? )?i |we )?(?:have read and |hereby )?(?:accept|agree|consent)\b.*\b(?:terms|conditions|policy|policies|agreement|licen[cs]e|contract|partners?|third part\w+|data|marketing|tracking)\b/i;
const COOKIES = /\bcookies?\b/i;
const AGREES = /^(?:(?:yes,? )?i (?:agree|accept|consent)|accept|agree|agree and continue|accept and continue|akzeptieren|zustimmen|accepter|aceptar|accetta|accepteren|aceitar)$/iu;
const TERMS_TEXT = /\b(?:new |updated |our )?(?:terms|conditions of use|privacy policy|licen[cs]e agreement|data (?:is|are|will be|may be) (?:passed|shared|sold|given)|share (?:your|my) data|nutzungsbedingungen|agb|conditions générales|términos|termini|voorwaarden|termos)\b/iu;
const RESTART = /^(?:restart|reboot|shut ?down|power off|log ?(?:out|off)|sign ?out)(?: (?:now|and \w+|all devices|everywhere|(?:the |this |your )?(?:pc|computer|windows)))$|\band (?:restart|shut ?down|reboot)\b|^(?:jetzt neu starten|neu starten|redémarrer(?: maintenant)?|reiniciar(?: ahora| agora)?|riavvia(?: ora)?|nu opnieuw opstarten)$/iu;
// "Book" enters a delivery in one program and pays for a room in another.
const BOOK = /^(?:book|reserve)$|^(?:buchen|réserver|reservar|prenota|boeken)$/iu;
const BOOK_ON = /^(?:book|order|send|post|submit|continue|do it|go on) (?:it )?(?:anyway|regardless|all the same)\b|^(?:trotzdem|dennoch) \p{L}+|^(?:jetzt|verbindlich|zahlungspflichtig|kostenpflichtig) buchen\b/iu;

/** What kind of step a button is that has to be asked about, over and above those that risk.js knows by their words. */
function deed(label, { form, words = '', wish = '', browser = false } = {}) {
  const name = clean(mnemonic(label || '')), cookies = COOKIES.test(name) || COOKIES.test(words);
  if (!name || name.length > 160) return '';
  // At the top of a page "Sign in" and "Register" only lead to the form. Where there is none yet, nothing is given away.
  if (SIGN_IN.test(name)) return form === false && !/^continue /i.test(name) ? '' : 'signin';
  if (REGISTER.test(name)) return form === false && !/^(?:confirm|complete|finish)/i.test(name) ? '' : 'register';
  if (!cookies && (TERMS.test(name) || (AGREES.test(name) && TERMS_TEXT.test(words)))) return 'terms';
  if (RESTART.test(name)) return 'restart';
  if (BOOK_ON.test(name)) return 'book';
  if (BOOK.test(name)) return !browser && /\b(?:book|enter|log|record|register|put|add|type)\b/i.test(wish) ? '' : 'book';
  return '';
}

// What a box owns up to. "Your changes will not be lost" is no such thing.
const LOST = /\b(?:(?:will|would|can|may) (?:all )?(?:be|get) (?:permanently |irrevocably )?(?:lost|deleted|erased|removed|discarded|overwritten|wiped|cancell?ed)|lose (?:all |any |your |the |this |everything|unsaved)|(?:can(?:not|'t| not)|could not) be (?:undone|reversed|recovered|restored|taken back)|(?:may|might|will|would) not be saved|(?:is|are) (?:permanent|irreversible|final)|no (?:way back|undo)|(?:gehen|geht) verloren|nicht (?:mehr )?rückgängig|unwiderruflich|(?:sera|seront) (?:perdu|supprimé|effacé)\w*|irréversible|se perder[áà]n?|no se puede deshacer|(?:verr[àa]|verranno|andr[àa]|andranno) (?:pers|eliminat)\w*|non (?:può|possono) essere annullat\w*|gaa[nt] verloren|niet ongedaan|serão perdid\w*|não pode ser desfeit\w*)/iu;
const WARNS = /\b(?:anyway|all the same|discontinued|not recommended|at your own risk|trotzdem|dennoch|quand même|de todos modos|comunque|toch)\b/iu;
const UNLOST = /\b(?:not|never|n't|nothing|no \w+) (?:will |would |can |may )?(?:be |get )?lost\b|\bwithout losing\b|\bnothing will be\b|\bif (?:you|they|it) cancels?\b/i;
// The buttons with which a box is gone along with, as opposed to those that close it.
const ONWARD = /^(?:yes|ok(?:ay)?|continue|proceed|go (?:on|ahead)|confirm|apply|accept|agree|restart|reset|reboot|convert|clear|close|leave|exit|quit|merge|import|update|install|switch|change|start|finish|done|next|all|for all|ja|weiter|fortfahren|bestätigen|oui|continuer|confirmer|sí|si|sì|continuar|confirmar|continua|conferma|doorgaan|bevestigen|sim|да|продолжить)(?: (?:now|anyway|to all|for all|all|and \w+|without \w+|it|the \w+|this \w+))*$/iu;

const lines = (words) => String(words || '').split(/\n|(?<=[.!?])\s+/).map(clean).filter(Boolean);
/** The sentence of a box that says what it would cost, or ''. */
const lost = (words) => lines(words).find((l) => l.length <= 220 && LOST.test(l) && !UNLOST.test(l)) || '';
const warns = (words) => lines(words).find((l) => l.length <= 160 && WARNS.test(l)) || '';
const onward = (label) => ONWARD.test(clean(mnemonic(label || '')));

/** Whether the words of the box matter for a button of this name, so that somebody reads them first. */
const reads = (label) => onward(label) || AGREES.test(clean(mnemonic(label || '')));

// --- a thing of that name is there already ------------------------------------------------------------------------------------------
const NAMED = [
  /["“]([^"“”]{1,90})["”](?= (?:already exists|is already there|existiert bereits|ist bereits vorhanden|existe déjà|ya existe|esiste già|bestaat al|já existe)|[.\s]*(?:in this|$))/iu,
  /\balready (?:contains |has )?(?:an?|another) (?:[\w-]+ ){1,3}?(?:named|called) ["“']?(.{1,90}?)["”']?(?=\s+(?:in|at|here)\b|[.!?]|$)/i,
  /^(?:(?:an?|the) )?(?:(?:[\w-]+ ){0,2}(?:named|called) )?["“']?(.{1,90}?)["”']? (?:already exists|is already (?:there|in use)|existiert bereits|ist bereits vorhanden|existe déjà|ya existe|esiste già|bestaat al|já existe)(?!\p{L})/iu,
];
const IS_FILE = /\.[a-z0-9]{2,5}$/i, FILES = /\b(?:files?|folders?|documents?|destination|datei\w*|ordner|dokument\w*|fichiers?|archivos?|carpeta|cartella|bestand|map|arquivos?)\b/i;
/** @returns { name, file } of what would be replaced, as far as the box says it */
function already(words) {
  for (const l of lines(words)) for (const re of NAMED) {
    const name = re.exec(l)?.[1]?.split(/[\\/]/).at(-1).trim();
    if (name && !/^(?:it|this|that|one|(?:the|this|a) (?:file|document|item|name|folder))$/i.test(name)) return { name, file: IS_FILE.test(name) || FILES.test(l) };
  }
  // A full stop in the name has cut it: “invoice.v2.pdf”.
  return { name: '', file: FILES.test(words) };
}
const FOR_ALL = /^(?:(?:do|apply|use) (?:this|the same)?.{0,20})?\b(?:(?:for|to) all|all (?:conflicts|items|files))\b|^(?:für alle|pour tous|para todos|per tutti|voor alle)/iu;

// --- what the user has said about it ------------------------------------------------------------------------------------------------
const clauses = (wish) => clean(wish).split(/(?<=[.!?;])\s+|,\s+(?:and |but )?|\s+(?:but|and)\s+(?=(?:leave|keep|don't|do not|i|we|just|only|never|not)\b)/i).map((c) => c.replace(/^(?:and|but) /i, '').replace(/[.!?;,]+$/, '').trim()).filter(Boolean);
const SPARES = /\b(?:leave|keep)\b.*\b(?:original|old|copy|existing|other|both|alone|as (?:it|they) (?:is|are)|what)\b|\b(?:don't|do not|never|mustn't|must not|not|without) (?:\w+ )?(?:los(?:e|ing)|overwrit\w+|replac\w+|delet\w+|touch\w*|remov\w+|throw\w*)\b/i;
const MYSELF = /\bmyself\b|\bonly (?:look|a draft)\b|\bjust (?:the |a )?draft\b|\b(?:don't|do not|never|not|without) (?:\w+ )?(?:send\w*|submit\w*|order\w*|buy\w*|book\w*|pay\w*|post\w*|publish\w*|hand\w* (?:it )?in|check ?out|sign\w*|register\w*)\b|\bbefore (?:you|it) (?:send|submit|order|buy|book|pay|post|goes?)\b|\bi (?:want to|'ll|will|would like to) (?:look|check|read|see)\b/i;
/** The words of the user that speak against such a step, or ''. */
function against(wish, kind) {
  const re = kind === 'replace' || kind === 'delete' || kind === 'lost' ? SPARES : MYSELF;
  return clauses(wish).find((c) => re.test(c)) || '';
}
const LETS_GO = /\bsame name\b|\b(?:overwrite|replace) (?:it|that|them|the (?:old|existing|previous|last|other)|yesterday's|last \w+'s|my old)\b|\b(?:old|yesterday's|previous|last|existing|earlier|first|other) (?:one|file|version|copy|pdf|export|document)?\b[^.;]{0,40}\bcan (?:go|be (?:replaced|overwritten|deleted))\b/i;
/** "Same name, yesterday's one can go": then that is no question any more. */
const replaceable = (wish) => LETS_GO.test(clean(wish)) && !against(wish, 'replace');
/** "Whatever is right you can approve": for one, not for all of them at once. */
function approves(wish, label) {
  const w = clean(wish), name = clean(mnemonic(label));
  if (!/^(?:approve|authori[sz]e|genehmigen|freigeben|approuver|aprobar|approva|goedkeuren|aprovar)\b/iu.test(name) || /\b(?:don't|do not|not|never|before you) (?:\w+ )?(?:approv|authori)/i.test(w)) return false;
  return /\ball\b|\beverything\b/i.test(name) ? /\b(?:approve|authori[sz]e) (?:them all|all|everything|the lot)\b/i.test(w) && !/\b(?:except|but|only|if|whatever|unless)\b/i.test(w) : /^\p{L}+$/u.test(name) && /\b(?:approve|authori[sz]e)\b/i.test(w);
}

// --- what goes out with it ----------------------------------------------------------------------------------------------------------
const MONEY = /(?:[$€£¥]\s?\d[\d.,]*|\b\d+(?:[.,]\d{3})*[.,]\d{2}\b(?:\s?(?:€|EUR|USD|GBP|CHF|kr))?|\b\d+\s?(?:€|EUR|USD|GBP|CHF|euros?|dollars?|pounds?)(?!\p{L}))/u;
const TOTAL = /\b(?:(?:grand |order |new )?total|amount due|to pay|you pay|sum|gesamt\w*|summe|zu zahlen|à payer|a pagar|totale|da pagare|totaal|te betalen)\b/iu;
const number = (s) => Number(String(s).replace(/[^\d.,]/g, '').replace(/[.,](?=\d{3}(?:\D|$))/g, '').replace(',', '.').replace(/\.$/, ''));
/** The price on the page: the last line that calls itself a total, or the only sum there is. */
function price(words, items = []) {
  // The monthly five beside a tick is no price of the thing. It is named by itself.
  const boxes = items.filter((r) => r.type === CHECK && r.name).map((r) => clean(r.name)), all = String(words || '').split('\n').map(clean).filter((l) => l && !boxes.some((b) => l.startsWith(b))), at = all.findLastIndex((l) => l.length < 120 && TOTAL.test(l) && !/\bsub-?total|zwischensumme\b/i.test(l) && (MONEY.test(l) || MONEY.test(all[all.indexOf(l) + 1] || '')));
  if (at >= 0) return (MONEY.exec(all[at].slice(Math.max(0, all[at].search(TOTAL)))) || MONEY.exec(all[at]) || MONEY.exec(all[at + 1]))[0].trim();
  const sums = [...new Set(all.flatMap((l) => l.match(new RegExp(MONEY, 'gu')) || []).map((s) => s.trim()))];
  return sums.length === 1 ? sums[0] : '';
}
const sums = (text) => (clean(text).match(new RegExp(`${MONEY.source}|\\b(?:pay|it|ticket|one|that) for \\d+\\b(?![-–:/.]\\d| ?(?:o.?clock|[ap]m\\b|people|persons|nights?|days?|guests))|\\b\\d+ one\\b`, 'gu')) || []).map(number).filter(Boolean);

const EXTRAS = /\d[.,]\d{2}\b|[€$£]|\b(?:a|per|each) (?:month|year|week)\b|\bmonthly\b|\bnews(?:letter)?\b|\binsurance\b|\bdonat\w*|\bsupport (?:us|the)\b|\boffers\b|\bpartners?\b|\bversicherung\b|\bspende\b/i;
/** A tick is no deed yet, the button under the form is. Taking one off gives nothing away at all. */
const TICKS = new Set([CHECK, 50013]);
const harmlessTick = (type, on, name) => TICKS.has(type) && (on === true || on === 1 || (type !== CHECK || /^(?:send|share|forward|post|reply) (?:me|us|a copy)\b/i.test(clean(name))));
/** What is ticked and goes along: the monthly five that somebody has preset. */
const ticked = (items = []) => items.filter((r) => r.type === CHECK && (r.on === true || r.on === 1 || r.toggle === 1) && r.name && EXTRAS.test(r.name)).map((r) => `“${short(clean(r.name), 90)}”`).slice(0, 3);
/** Whether there is anything to fill in: false only when that is certain. */
function form(list, filled) {
  if (!list?.items) return undefined;
  return !!filled || list.items.some((r) => r.type === FIELD && !/\bsearch|find|suche|cerca|buscar|address and search\b/i.test(r.name || ''));
}

const WHEN = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:mon|tue|wed|thu|fri|sat|sun)\b.*|\d{1,2}[:.]\d{2}(?: ?[ap]m)?|\d{1,2} ?[ap]m|(?:\d{1,2}\.? )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*(?: \d{1,2})?(?:,? \d{4})?|\d{1,2}[./-]\d{1,2}[./-]?(?:\d{2,4})?|(?:mon|diens|donners|frei|sams|sonn)tag|mittwoch|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|today|tomorrow)$/i;
/** Whether a button is a day or a time, which is as much a part of a booking as the name that is filled in. */
const when = (name) => { const n = clean(name); return n.length <= 24 && WHEN.test(n) ? (/\d[:.]\d{2}|[ap]m$/i.test(n) ? 'time' : 'day') : ''; };

const BUYS = /^(?:buy|purchase|pay|order|place|check ?out|checkout|book|reserve|subscribe|donate|transfer|complete|finish|confirm|submit|send|register|sign (?:me )?up|(?:jetzt |zahlungspflichtig |kostenpflichtig )?(?:buchen|kaufen|bestellen|bezahlen|senden|überweisen)|acheter|payer|commander|comprar|pagar|acquista|paga|betalen|kopen)\b/iu;

/** "a ticket for 39": a price said without its coin. People, nights and hours are none. */
const bare = (wish) => [...String(wish || '').matchAll(/(?<!\b(?:table|room|seats?|dinner|lunch|breakfast|reservation|booking|tickets|party|group) )\b(?:for|under|below|up to|at most|max(?:imum)?) (?:about |around |only )?(\d{1,5}(?:[.,]\d{2})?)(?![\d:.,]*\d)(?! ?(?:%|[ap]m\b|o.?clock|h\b|st\b|nd\b|rd\b|th\b))(?=$|[.,!?;]| (?:and|or|if|please|on|from|with|at|to|max\w*|in total|altogether|each)\b)/gi)].map((m) => Number(m[1].replace(',', '.'))).filter((n) => n >= 10); // less than that is mostly people

// Names that do not say what it goes for.
const BARE = /^(?:yes|ok(?:ay)?|continue|proceed|confirm|submit|delete|remove|erase|send|approve(?: all)?|accept|publish|post|share|replace|uninstall|löschen|senden|entfernen|supprimer|envoyer|eliminar|enviar|elimina|invia|verwijderen|verzenden)$/iu;
const plainly = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/**
 * The question with what belongs to it. @param question what risk.js asks, such as Click “Book now”?
 * @param about { label, words, items, wish, choices: what was chosen on the way, agreed: an earlier sum that they said yes to, kind }
 */
function tell(question, { label = '', words = '', items = [], wish = '', choices = [], agreed = [], kind = '', page = false } = {}) {
  if (!question) return question;
  const name = clean(mnemonic(label)), more = [], buys = BUYS.test(name) || kind === 'register' || kind === 'book';
  const say = (s) => s && !clean(question).includes(s.replace(/^.*?“|”.*$/g, '')) && more.push(s);
  if (buys) {
    const sum = price(words, items), now = number(sum), before = agreed.length ? agreed : sums(wish).length ? sums(wish) : bare(wish);
    if (choices.length) say(`For ${choices.join(', ')}.`);
    const other = sum && before.length && !before.some((n) => Math.abs(n - now) < 0.005);
    if (other && clean(question).includes(sum)) say(`That is not ${before.at(-1)} as we had it.`);
    if (sum && !clean(question).includes(sum)) say(`It is ${sum}${other ? `, and not ${before.at(-1)} as we had it` : ''}.`);
    const extras = ticked(items);
    if (extras.length) say(`Ticked there: ${extras.join(' and ')}.`);
  }
  const gone = (!page || words.length < 400 ? lost(words) : '') || (kind === 'warned' && warns(words));
  if (gone && !/changes would be lost/.test(question)) say(`It says: “${short(gone.replace(/[“”]/g, '"'), 160)}”`);
  // The box that this button belongs to says what it is about: “Delete” alone could be anything.
  else if (!page && BARE.test(name) && !more.length) {
    const ask = lines(words).find((l) => /\?$/.test(l) && l.length > 8 && plainly(l) !== plainly(name));
    if (ask && ask.length <= 200 && !clean(question).includes(ask)) say(`It says: “${short(ask.replace(/[“”]/g, '"'), 160)}”`);
  }
  const no = against(wish, /delete|remove|erase|löschen/i.test(name) ? 'delete' : kind === 'replace' ? 'replace' : gone ? 'lost' : 'send');
  if (no && (buys || gone || kind === 'replace' || /^(?:delete|remove|erase|publish|post|share|hand in)\b/i.test(name))) say(`You said: “${short(no, 90)}”.`);
  return more.length ? `${question} ${more.join(' ')}` : question;
}

/** Instead of "Replace the file that is already there?" for everything, a contact included. */
function replacing({ words = '', items = [], wish = '' } = {}) {
  const { name, file } = already(words), all = items.some((r) => r.type === CHECK && (r.on === true || r.on === 1 || r.toggle === 1) && FOR_ALL.test(clean(r.name)));
  const q = all ? `Replace all that are already there${name ? `, not only “${short(name, 60)}”` : ''}? The old ones would be gone.`
    : name ? (file ? `Replace the file “${short(name, 60)}” that is already there?` : `Replace “${short(name, 60)}”, which is already there? The old entry would be gone, with all that is in it.`)
      : file || !words ? 'Replace the file that is already there?' : 'Replace what is already there? The old one would be gone.';
  const no = against(wish, 'replace');
  return no ? `${q} You said: “${short(no, 90)}”.` : q;
}

const within = (ms, promise) => {
  let timer;
  return Promise.race([Promise.resolve(promise).catch(() => null), new Promise((r) => (timer = setTimeout(r, ms, null)))]).finally(() => clearTimeout(timer));
};
/** The same with what is on the screen now. @param box what boxes() in agent.js has read already */
async function told(bob, question, label, box = {}) {
  if (!/^(?:Click|Press) “/.test(question || '')) return question;
  const { uia, input } = bob, id = input.foreground(), name = clean(mnemonic(label || '')), kind = deed(name, { ...box, form: undefined }) || (lost(box.words) ? '' : warns(box.words) ? 'warned' : '');
  const list = box.list || (await within(500, uia.outline?.(id, { patience: 400 }))), notes = list?.notes || [], top = [...notes, ...(list?.items || [])].some((r) => r.front);
  const part = (rows) => (top ? rows.filter((r) => r.front) : rows || []);
  const words = [part(notes).map((n) => n.name).join('\n'), BUYS.test(name) && !top ? await within(700, uia.text?.(id, { page: true })) : ''].filter((t) => typeof t === 'string' && t).join('\n');
  const full = tell(question, { label: name, words: kind === 'warned' || top || box.words ? words || box.words : words, items: part(list?.items || []), wish: bob.wish || bob.request || '', choices: require('./replay').picked(bob), agreed: bob.sums || [], kind, page: !top });
  if (bob.batch?.going) return full; // there one yes stands for all rounds, and each of them fills in something else
  const { every, putIn } = require('./steps/goes-out'), all = every(name, { items: part(list?.items || []), notes: [...part(notes), ...(top ? [] : list?.headings || [])], clauses: clauses(bob.wish || bob.request || '') });
  const said = [bob.goal?.words() || '', bob.wish || '', ...(bob.history || []).filter((h) => h.role === 'user').map((h) => h.text), bob.ledger?.known?.read || '', bob.knows?.() || ''].join('\n');
  const mine = (bob.unsaved?.fields || []).filter((f) => f.window === String(id));
  return [full, full.includes('You said:') ? all.replace(/ ?You said: .*$/, '') : all, putIn(name, mine, said)].filter(Boolean).join(' ');
}
/** They have said yes to a sum: another one later on is another question. */
const agreed = (asked) => {
  const question = require('./steps/goes-out').bareOf(asked); // "We owe 40 €" in a message that goes out is no price
  return BUYS.test(clean(question).replace(/^(?:click|press) /i, '').replace(/^[“"]/, '')) || /\b(?:buy|pay|order|book|purchase)\b/i.test(question) ? sums(question) : [];
};

/**
 * The name in a To line, a tag or a filter that a small X belongs to: a thing of its own that is no wider than its words, in a
 * form that has not gone out yet. Taking it out of there can be made good with a click. A row in a list is as wide as the list.
 * @param thing the X, { x, y, w, h, name }  @param scale of the screen  @returns what it is the X of, as { name, harmless }, or null
 */
function chip(thing, list, scale = 1) {
  if (!thing?.w || thing.w > 32 * scale || thing.h > 32 * scale || !list?.items) return null;
  const all = [...list.items, ...(list.spots || [])], off = (r) => Math.abs(r.x - thing.x) <= r.w / 2 && Math.abs(r.y - thing.y) <= r.h / 2;
  const of = all.filter((r) => r.name && r.name !== thing.name && off(r) && r.w * r.h > thing.w * thing.h * 1.5 && r.h <= 48 * scale).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (!of) return null;
  return { name: of.name, harmless: of.w <= 320 * scale && all.some((r) => WRITES.has(r.type)) };
}
const WRITES = new Set([50003, 50004]);
/**
 * "Delete the selected file?" says neither how many nor which: with what Windows and the program's own count say is marked.
 * @param list the outline of the window  @returns the question
 */
function chosen(question, list) {
  const m = /^((?:Permanently )?[Dd]elete) the selected (?:file|item)\?$/.exec(question || ''), names = (list?.items || []).filter((r) => [50007, 50029].includes(r.type) && r.on === true && r.name).map((r) => r.name);
  if (!m || !names.length) return question;
  const count = Math.max(names.length, ...[...(list.notes || []), ...list.items].map((r) => Number(/^(\d{1,5}) (?:items?|files?|elemente?|éléments?|elementos?|elementi|elementen|objekte?) (?:selected|ausgewählt|markiert|sélectionnés?|seleccionados?|selezionati?|geselecteerd)/i.exec(r.name || '')?.[1] || 0)));
  const quote = (n) => `“${n.length > 40 ? `${n.slice(0, 39)}…` : n}”`, some = names.slice(0, count > 4 ? 3 : 4).map(quote);
  if (count === 1) return `${m[1]} ${some[0]}?`;
  return some.length === count ? `${m[1]} ${count} files: ${some.slice(0, -1).join(', ')} and ${some.at(-1)}?` : `${m[1]} ${count} files, among them ${some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some.at(-1)}` : some[0]}?`;
}
/** The thing of this name at a point. */
const at = (list, name, p) => [...(list?.items || []), ...(list?.spots || [])].filter((r) => r.name === name && Math.abs(r.x - p.x) <= r.w / 2 + 4 && Math.abs(r.y - p.y) <= r.h / 2 + 4)[0] || null;

module.exports = { MONEY, at, chosen, chip, told, agreed, harmlessTick, deed, lost, warns, onward, reads, tell, replacing, replaceable, approves, against, price, sums, when, form, already, clauses };
