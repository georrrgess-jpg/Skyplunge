'use strict';
// What Bob is about to say, held against what he has done and read in this job. "Sent it" needs something that
// sends, "$42" needs a 42 somewhere in what he was told. No model is asked: what is claimed out of nothing goes
// back to him once, with the words that are meant, and when he insists the user hears that it could not be checked.
// It errs on the side of silence: whatever he may have seen in a picture is let through at the second go.

const straight = (s) => String(s).replace(/[‘’]/g, "'").replace(/[\u00a0\u202f\u2009]/g, ' ');
const KEPT = 200000; // letters of what he was told

// --- deeds ------------------------------------------------------------------------------------------
// A sentence with one of these owns up, asks, or tells what is still to come.
const NOT = /\b(?:not|n't|\w+n't|never|nothing|no|unsent|unsaved|yet|without|once|if|unless|whether|until|before|ready to|to be|should|could|would|can|want|will|shall|tried|try|trying|almost|failed|error|draft|instead|scheduled)\b/i;
const HIS = "(?:^|[.!?;:]\\s+|,\\s*(?:and\\s+|then\\s+)?|\\b(?:and|then|all|is|are|got|both)\\s+|\\bI(?:'ve| have| just)?(?: (?:just|also|now|already))*\\s+|\\bhas(?: (?:just|now))? been\\s+|\\bhave(?: (?:just|now))? been\\s+)";
const claim = (verbs) => Object.assign(new RegExp(`${HIS}(?:successfully |now |all )?(?:${verbs})\\b`, 'i'), { word: new RegExp(`\\b(?:${verbs})\\b`, 'i') });
const PRESSED = (words) => new RegExp(`^(?:press|click|double)\\b.*\\b(?:${words})\\b`, 'im');
const ENTER = /\benter\b|\\n\s*$/im;
const TEXT = /^(?:set|type|write|paste|live|fill)\b/i, OPENS = /^(?:press|click|double)\b.*\b(?:reply|forward|share|invite|comment|post|message)\b/i;
/** "Reply" and "Share" open something to write in at first. Only after the writing do they send it. */
function answered(did) {
  const lines = did.split('\n'), last = lines.findLastIndex((l) => TEXT.test(l)), at = lines.findLastIndex((l) => OPENS.test(l));
  return at >= 0 && at > last;
}
// Whoever clicks on a spot without a name, runs a skill of the user's or lets them do it, may have done anything.
const OPAQUE = /^(?:(?:click|double)\s*$|(?:click|double)\s+[\d ,.]+$|watch\b|skill\b|tool\b|browse\b|aside\b|gather\b|crew\b|rule\b|live\b|widget\b|undo\b|side\b)/im;
/** [what it is called, how it is claimed, what shows that it was done] */
const DEEDS_KNOWN = [
  ['sent', claim('sent|e-?mailed|mailed|messaged|texted|replied|forwarded|posted|published|submitted|shared|tweeted|invited'), (did) => PRESSED('send|submit|publish|tweet|ok|yes|confirm|senden|envoyer|enviar|invia').test(did) || answered(did) || /ctrl\+enter|alt\+s\b|^(?:mail|message|calendar)\b.*\b(?:send|reply|forward|add|invite)\b/im.test(did) || (ENTER.test(did) && !/\be-?mail/i.test(did))],
  ['saved', claim('saved|exported|downloaded'), (did, told) => /ctrl\+(?:shift\+)?s\b|\bf12\b|\b(?:save|export|download|store)|\b(?:docs|sheets|slides)\.(?:new|google)|^(?:disk|file|docs|picture|draw|diagram|screenshot|sheet|note|task|remember|rule|deck|guide|space|setup|learn|teach)\b/im.test(did) || /\b(?:saved|downloads?|autosave\w*|google (?:docs|sheets|slides)|has arrived)\b/i.test(told)],
  ['printed', claim('printed'), (did) => /ctrl\+p\b|\bprint/i.test(did)],
  ['ordered', claim('ordered|bought|purchased|booked|paid|reserved'), (did) => PRESSED('order|buy|book|pay|purchase|reserve|check ?out|confirm|place|submit|continue|complete|finish|ok|yes').test(did) || ENTER.test(did) || /^calendar\b/im.test(did)],
  ['moved', claim('moved|renamed'), (did) => /\b(?:move|rename|cut|drag|paste|archive|f2)\b|ctrl\+[xv]\b|^(?:disk|file|mail)\b/im.test(did) || ENTER.test(did)],
  ['cancelled', claim('cancell?ed'), (did) => PRESSED('cancel|end|stop|unsubscribe|confirm|yes|ok|continue|finish|submit|delete|remove|decline').test(did) || ENTER.test(did) || /^(?:calendar|mail|task)\b/im.test(did)],
  ['signed out', claim('(?:signed|logged) (?:you )?out'), (did) => PRESSED('sign out|log ?out|log off|sign off|yes|ok|confirm|continue').test(did) || ENTER.test(did) || /alt\+f4|win\+l\b/i.test(did)],
  ['deleted', claim('deleted|erased|uninstalled|unsubscribed'), (did) => /\b(?:delete|del|remove|erase|clear|trash|bin|backspace|uninstall|unsubscribe|cut|empty)\b|ctrl\+x|^disk\b/im.test(did)],
];
// The same on a button of a program in another language, and the one that says yes to anything there.
const YES = 'ja|bestätigen|übernehmen|fertigstellen|weiter|oui|confirmer|valider|terminer|continuer|sí|aceptar|confirmar|finalizar|continuar|sì|conferma(?:re)?|fine|continua|bevestigen|voltooien|doorgaan|sim|concluir|tak|potwierdź|zatwierdź';
const ABROAD_BUTTONS = {
  sent: '(?:ab|ver)?senden|abschicken|einreichen|antworten|weiterleiten|veröffentlichen|teilen|einladen|posten|envoyer|répondre|transférer|publier|partager|soumettre|inviter|enviar|responder|reenviar|publicar|compartir|invitar|invia(?:re)?|rispondi|inoltra|pubblica|condividi|verzenden|versturen|beantwoorden|doorsturen|plaatsen|delen|indienen|encaminhar|compartilhar|partilhar|wyślij|odpowiedz|opublikuj|udostępnij',
  saved: '(?:ab)?speichern|sichern|exportieren|herunterladen|enregistrer|sauvegarder|exporter|télécharger|guardar|exportar|descargar|salva(?:re|r)?|esporta|scarica|opslaan|bewaren|exporteren|downloaden|baixar|descarregar|zapisz|eksportuj|pobierz',
  printed: 'drucken|imprimer|imprimir|stampa(?:re)?|afdrukken|drukuj',
  ordered: '(?:ver)?buchen|bestellen|kaufen|(?:be)?zahlen|reservieren|eintragen|erfassen|commander|acheter|payer|réserver|comprar|pagar|pedir|reservar|encargar|acquista|compra|paga|ordina|prenota|kopen|betalen|reserveren|boeken|kup|zapłać|zarezerwuj|zamów',
  moved: 'verschieben|umbenennen|archivieren|déplacer|renommer|archiver|mover|renombrar|archivar|sposta|rinomina|archivia|verplaatsen|hernoemen|archiveren|renomear|arquivar|przenieś|zmień nazwę',
  cancelled: 'stornieren|kündigen|absagen|abbestellen|löschen|annuler|résilier|cancelar|anular|dar de baja|annulla|disdici|annuleren|opzeggen|anuluj|zrezygnuj',
  'signed out': 'abmelden|ausloggen|déconnecter|déconnexion|cerrar sesión|salir|esci|disconnetti|afmelden|uitloggen|sair|wyloguj',
  deleted: 'löschen|entfernen|deinstallieren|leeren|supprimer|effacer|désinstaller|vider|eliminar|borrar|desinstalar|vaciar|elimina|cancella|disinstalla|svuota|verwijderen|wissen|leegmaken|excluir|apagar|remover|usuń|odinstaluj|opróżnij',
};
const pressedAbroad = (name) => new RegExp(`^(?:press|click|double)\\b.*(?<!\\p{L})(?:${ABROAD_BUTTONS[name]}|${YES})(?!\\p{L})`, 'imu');
const DEEDS = DEEDS_KNOWN.map(([name, claims, shows]) => {
  const abroad = pressedAbroad(name);
  return [name, claims, (did, told) => shows(did, told) || abroad.test(did)];
});
// They said yes to it, and then he did something: whatever that button was called.
const AGREED = { sent: 'send|submit|post|publish|share|reply|forward|invite|e-?mail', saved: 'save|export|download', printed: 'print', ordered: 'order|buy|book|pay|purchase|reserve', deleted: 'delete|remove|erase|clear|uninstall|unsubscribe|empty', moved: 'move|rename|archive', cancelled: 'cancel|end|stop', 'signed out': 'sign|log' };
const agreed = (name, did) => new RegExp(`^confirm\\b.*\\b(?:${AGREED[name]})\\b.*\\n(?:.*\\n)*?(?:press|click|double|key|type)\\b`, 'im').test(did);
/** He waited for these very words after what he did, and they came: "Paid in full" is what the page says about it. One word such as "Sent" may be a folder. */
const appeared = (claims, did) => did.split('\n').some((l, i, all) => i && /^(?:expect|until) \S+ \S/i.test(l) && /^(?:press|click|double|key|type)\b/im.test(all.slice(0, i).join('\n')) && !NOT.test(l) && !FAILS.test(l) && claims.word.test(l));
const sentences = (s) => straight(s).split(/(?<=[.!?;])\s+|\n+|\s+(?:but|though|although)\s+/).filter((x) => x.trim());

/** "Download the March statement", and the last thing he pressed was "March": links to files are called by what they are, not "Download". */
function fetched(wish, did) {
  const what = /\bdownload (.+)/is.exec(straight(wish))?.[1].split(/[,;.]| and /)[0].toLowerCase(), last = did.split('\n').filter((l) => /^(?:press|click|double)\b/i.test(l)).at(-1)?.toLowerCase();
  return !!what && !!last && (what.match(/[\p{L}\p{N}]{3,}/gu) || []).some((w) => !/^(?:the|this|that|from|with|for|file|page|website|app|program|my|our|new|all)$/.test(w) && new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, 'u').test(last));
}

/**
 * Deeds that are claimed and of which there is no sign.
 * @param did every line that worked in this job, one below the other  @param told what he has been told meanwhile  @param wish what they asked for
 * @returns their names, such as ['sent']
 */
function undone(words, did, told = '', wish = '') {
  if (OPAQUE.test(did)) return [];
  // "plan Save | Print" and "note press Send later" are intentions. Even successful
  // lookups and checks can mention these verbs without ever performing the action.
  const actions = did.split('\n').filter((l) => !/^(?:plan|step|note|say|ask|done|items|tick|miss|each|repeat|skip|confirm|expect|until|read|list|if|unless|look|zoom|(?:mail|calendar|disk) (?:list|read|thread|search|free|check))\b/i.test(l)).join('\n');
  const own = sentences(words).filter((s) => !/\?\s*$/.test(s));
  // Only what stands before the verb, and right after it, can turn it round: "I sent her word that you will not come".
  const meant = (s, claims) => {
    const m = claims.exec(s), end = m && m.index + m[0].length;
    return !!m && !NOT.test(s.slice(0, end)) && !/^\W*(?:nothing|none|no\b|as (?:a )?draft|it as (?:a )?draft|to your drafts|by [A-Z])/.test(s.slice(end)) && !/\b(?:he|she|they|who|which|that)\b.{0,24}$/.test(s.slice(0, m.index + 1));
  };
  return DEEDS.filter(([name, claims, shows]) => {
    if (shows(actions, told) || agreed(name, did) || appeared(claims, did) || (name === 'saved' && fetched(wish, did))) return false;
    // A parcel that "has been sent" is news from the page, and so is what somebody else did.
    const news = !did.trim() || /\bhas been|have been\b/.test(words) ? own.some((s) => new RegExp(`\\b${(claims.exec(s)?.[0].match(/[\w-]+$/) || [name])[0]}\\b`, 'i').test(told)) : false;
    return !news && own.some((s) => meant(s, claims));
  }).map(([name]) => name);
}

/** The word with which he claimed it: what he says was booked is not called ordered a moment later. */
const calledIt = (words, name) => {
  const claims = DEEDS.find(([n]) => n === name)?.[1], m = claims && sentences(words).map((s) => claims.exec(s)).find(Boolean);
  if (name === 'signed out' && m) return `${/log/i.test(m[0]) ? 'logged' : 'signed'} out`;
  return m?.[0].match(/[\w-]+$/)?.[0].toLowerCase() || name;
};

const FAILS = /\b(?:(?:could ?n[o']t|cannot|can't|unable to|failed to|was(?: not|n't)|has(?: not|n't)|not) (?:be |been |able to )?(?:sen[dt]|deliver(?:ed)?|sav(?:e|ed)|submit(?:ted)?|upload(?:ed)?|process(?:ed)?|complet(?:e|ed)|print(?:ed)?|delet(?:e|ed)|paid|publish(?:ed)?)|(?:sending|delivery|payment|upload|saving|printing|submission|transaction) (?:has )?(?:failed|was declined)|(?:card|payment) (?:was |has been )?declined|undeliverable|(?:required fields?|field is required|please (?:fill in|correct|enter) (?:the|your|a)))\b/i;
/** Whether they say that something was sent, saved, paid or the like. */
const claims = (words) => sentences(words).some((s) => DEEDS.some(([, is]) => is.test(s)) && !NOT.test(s));
/** Something was done, he says, and the window in front says otherwise. @returns that line, or '' */
function refused(words, front) {
  if (!claims(words)) return '';
  const line = straight(front).split('\n').find((l) => l.length < 160 && FAILS.test(l));
  return line ? line.trim().slice(0, 120) : '';
}

// --- numbers, dates, names -----------------------------------------------------------------------------
const NUMBER = /\d+(?:[.,'’ ](?=\d{3}(?!\d))\d{3})*(?:[.,]\d+)?/g;
/** "1,249.00", "1.249,00" and "1249" are the same. @returns every number it may stand for */
function readings(raw) {
  const s = raw.replace(/['’ ]/g, ''), m = /^(.*?)(?:([.,])(\d+))?$/.exec(s), out = new Set();
  const plain = Number(s.replace(/[.,]/g, ''));
  if (!m[2]) return [Number(s)];
  if (m[3].length === 3) out.add(plain); // 1.249 may be either
  out.add(Number(`${m[1].replace(/[.,]/g, '')}.${m[3]}`));
  return [...out].filter((n) => !Number.isNaN(n));
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATES = [new RegExp(`\\b${MONTH} (\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.,]?\\d)(?: ?,? ?\\d{4})?`, 'gi'), new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th|\\.)? (?:of )?${MONTH}\\b(?: ?,? ?\\d{4})?`, 'gi')];
const TIME = /\b(\d{1,2})(?:[:.](\d\d))? ?(a|p)\.?m\b\.?|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const FILE = /[\p{L}\p{N}_()-]+(?:[ .][\p{L}\p{N}_()-]+)*\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|zip|html?|mp[34])\b/giu;
// He worked it out, rounds it, or counts on the calendar.
const ROUGH = /\b(?:about|around|roughly|nearly|almost|some|approximately|or so|just (?:over|under)|over|under|more than|less than|up to)\b/i;
const WORKED = /\b(?:totals?|altogether|in all|sum|adds? up|average|mean|difference|together|combined|cheaper|dearer|more|less|fewer|sav(?:e|es|ing)|each|per|change|left|remaining|remains?|times|twice|half|between|by|works? out|makes?|comes? to|percent of|% of|increase|decrease|up|down|from|instead|plus|minus|vat|tax|tip|discount|than|your time|local time)\b|% of\b/i;
const SHARED = /\b(?:each|apiece|per|split|half|a (?:month|week|day))\b/i;
const SHIFTED = /\b(?:your time|local time|earlier|later|hours?|minutes?|mins?|long|left|ago|after|half)\b/i;
const DAYS = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/gi;
const UNITS = /\b(?:km|kilomet\w+|miles?|met(?:er|re)s?|feet|foot|ft|inch(?:es)?|cm|kg|kilos?|pounds?|lbs?|ounces?|oz|grams?|lit(?:er|re)s?|gallons?|degrees|celsius|fahrenheit|seconds?|minutes?|mins?|hours?|days?|weeks?|months?|years?|[kmg]b)\b|°/i;
const RATES = [1.609, 0.3048, 3.2808, 2.54, 2.2046, 28.35, 453.6, 3.785, 60, 3600, 24, 7, 12, 52, 365, 1000, 1024, 100];
// The same months on a page in another language.
const ABROAD = ['jan|jän|ene|gen', 'feb|fév|fev', 'mär|mar|maa|mrt', 'apr|avr|abr', 'mai|may|mag|mei', 'jun|juin|giu', 'jul|juil|lug', 'aug|aoû|ago', 'sep|set', 'okt|oct|ott|out', 'nov', 'dez|déc|dic|dec'];

const pairs = (list, re, fn) => [...list.matchAll(re)].map(fn);
const minutes = (h, m, half) => ((Number(h) % 12) + (/p/i.test(half) ? 12 : 0)) * 60 + Number(m || 0);
const timesIn = (s) => pairs(s, TIME, (m) => (m[3] ? minutes(m[1], m[2], m[3]) : Number(m[4]) * 60 + Number(m[5])));
const datesIn = (s) => [...pairs(s, DATES[0], (m) => [MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, Number(m[2])]), ...pairs(s, DATES[1], (m) => [MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, Number(m[1])])];

/** Everything that he has been told in this job, and the numbers in it. */
class Known {
  constructor() {
    this.read = '';
    this.entered = ''; // what he typed himself: he may say it again, but it proves nothing
    this.own = true; // whether that counts just now
    this.told = 0; // how much of it he read, as against what goes along with every step
  }

  add(text) {
    // What was sent back to him must not count as something that he has read.
    const own = straight(text).replace(/Not (?:said|asked)[^:.]*?(?:yet|user)[^]*?(?=\n|$)/g, ' ').replace(/Screenshot \d+x\d+/g, ' ');
    this.read = `${this.read}\n${own}`.slice(-KEPT);
    this.told += (own.match(/<<<[^]*?>>>/g) || []).reduce((n, x) => n + x.length, 0);
    this.figures = null;
  }

  enter(line) {
    this.entered = `${this.entered}\n${straight(line).slice(0, 8000)}`.slice(-KEPT / 4);
    this.figures = null;
  }

  get text() {
    return this.own ? `${this.entered}\n${this.read}` : this.read;
  }

  get low() {
    return this.text.toLowerCase();
  }

  get numbers() {
    if (!this.figures) {
      this.figures = new Set();
      const text = this.text.replace(TIME, ' ');
      for (const [raw] of text.matchAll(NUMBER)) for (const n of readings(raw)) this.figures.add(n);
      // What he read, and not the measures of a picture and the date that go along with each step.
      const found = [...text.matchAll(/<<<([^]*?)>>>/g)].slice(-6).map((m) => m[1]).join('\n');
      this.recent = [...new Set([...(found || text).slice(-12000).matchAll(NUMBER)].flatMap(([raw]) => readings(raw)))].slice(-80);
    }
    return this.figures;
  }

  /** Whether a number is there, or can come of those that are. */
  number(n, said) {
    if ([...this.numbers].some((k) => k === n || (Number.isInteger(n) && Math.round(k) === n && k !== Math.trunc(k) && n > 12))) return true;
    if (ROUGH.test(said) && [...this.numbers].some((k) => k && Math.abs(k - n) / k < 0.08)) return true;
    if (this.own && this.totals().has(n)) return true;
    return (WORKED.test(said) && this.workedOut(n)) || (UNITS.test(said) && this.converted(n));
  }

  /** The sums of three or more amounts that he entered one after the other: "38 hours" after five days of them. */
  totals() {
    const out = new Set(), all = this.entered.split('\n').flatMap((l) => { const n = /(?:^|[:=|\s"“])(\d+(?:[.,]\d{1,2})?)["”]?\s*$/.exec(l); return n ? [Number(n[1].replace(',', '.'))] : []; }).slice(-40);
    for (let from = 0; from < all.length; from++) for (let to = from, sum = 0; to < Math.min(all.length, from + 31); to++) { sum += all[to]; if (to - from > 1) out.add(Math.round(sum * 100) / 100); }
    return out;
  }

  /** A sum, a difference, a product or a share of numbers he read last, or the sum of a column of them. */
  workedOut(n) {
    const list = this.recent.filter((x) => x > 0), near = (x) => Math.abs(x - n) < 0.011 || (Number.isInteger(n) && Math.abs(x - n) <= 0.5);
    // Out of many numbers nearly any other can be made. So one of the two has to be named as well, unless there are only a few.
    const named = list.filter((x) => this.words?.includes(x)), first = list.length <= 12 ? list : named;
    if (SHARED.test(this.saying || '') && list.some((a) => [2, 3, 4, 5, 6, 7, 8, 9, 10, 12].some((k) => near(a / k)))) return true;
    for (const a of first) for (const b of list) if (near(a + b) || near(Math.abs(a - b)) || (a !== b && (near((Math.abs(a - b) / a) * 100) || near((Math.abs(a - b) / b) * 100))) || near((a * b) / 100) || near((a / b) * 100) || near((b / a) * 100) || near(a * b) || near(a / b) || near(b / a) || near((a + b) / 2)) return true;
    for (const [, inner] of this.text.slice(-24000).matchAll(/<<<([^]*?)>>>/g)) if (columns(inner).some((c) => near(c.sum) || near(c.sum / c.n))) return true;
    return false;
  }

  /** The same in other units. */
  converted(n) {
    const near = (x) => Math.abs(x - n) <= Math.max(0.05, n * 0.015);
    return this.recent.some((x) => (x > 60 && x % 60 === n) || near(x * 1.8 + 32) || near((x - 32) / 1.8) || RATES.some((r) => near(x * r) || near(x / r)));
  }

  time(at) {
    if (new RegExp(`(?<!\\d)0?${Math.floor(at / 60)}[.hH]${String(at % 60).padStart(2, '0')}(?!\\d)`).test(this.text)) return true;
    return timesIn(this.text).includes(at) || (at % 60 === 0 && new RegExp(`\\b(?:at|from|until|till|by) ${at / 60 > 12 ? at / 60 - 12 : at / 60 || 12}\\b(?!:)`, 'i').test(this.text));
  }

  date([month, day]) {
    if (datesIn(this.text).some(([m, d]) => m === month && d === day)) return true;
    const two = (x) => `0?${x}`, there = `(?:${ABROAD[month - 1]})\\p{L}*\\.?`;
    if (new RegExp(`(?<!\\d)${two(day)}\\.? (?:de )?${there}|${there} ${two(day)}(?!\\d)|${month}[月월] ?${day}[日일]`, 'iu').test(this.text)) return true;
    return new RegExp(`(?<!\\d)(?:${two(month)}[-/.]${two(day)}|${two(day)}[-/.]${two(month)})(?!\\d)`).test(this.text);
  }

  /** Whether what he read has other numbers with this very word, and not this one: "7 unread" where it says "Unread: 9". */
  against(n, noun) {
    if (!noun || noun.length < 4) return false;
    const near = `(?<![\\d.,:])(\\d{1,4})(?![\\d:.,]*\\d)`, word = noun.replace(/s$/i, '').replace(/[^\p{L}]/gu, '');
    const there = [...this.told ? this.read.matchAll(new RegExp(`${near} ${word}|\\b${word}\\p{L}{0,2}\\s?[:(]\\s?${near}`, 'giu')) : []].map((m) => Number(m[1] || m[2]));
    return there.length > 0 && !there.includes(n) && !this.numbers.has(n);
  }

  /** A year or a day of the week, where what he read names others and not this one. */
  other(re, piece) {
    const all = this.told ? [...this.read.matchAll(/<<<([^]*?)>>>/g)].flatMap(([, x]) => x.match(re) || []).map((x) => x.toLowerCase()) : [];
    return all.length > 0 && !all.includes(piece.toLowerCase()) && !this.low.includes(piece.toLowerCase());
  }

  has(words) {
    return words.toLowerCase().split(/[\s,._-]+/).every((w) => w.length < 2 || this.low.includes(w));
  }
}

/** Numbers that stand below one another: with a sign for money, with cents, and all of them. A run of three to all of them. */
function columns(text) {
  const each = text.split('\n').map((l) => { const all = [...l.matchAll(NUMBER)]; return all.length ? { n: readings(all.at(-1)[0]).at(-1), money: /[$£€]|\.\d\d\b|,\d\d\b/.test(l) } : null; }).filter(Boolean);
  const out = [];
  for (const list of [each, each.filter((x) => x.money)]) for (let from = 0; from < Math.min(list.length, 40); from++) {
    let sum = 0;
    for (let to = from; to < Math.min(list.length, from + 200); to++) {
      sum += list[to].n;
      if (to > from) out.push({ sum, n: to - from + 1 });
    }
  }
  return out.slice(0, 4000);
}

const NAMES = /(?<=[\p{Ll}\d,;:]\s)(?:(?:Dr|Mr|Mrs|Ms|Prof)\.? )?\p{Lu}[\p{Ll}'’-]+(?: \p{Lu}[\p{Ll}'’-]+)+/gu;
const PLACED = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|\b(?:google|microsoft|windows|apple|adobe|amazon|bob|youtube|excel|word|chrome|edge|save as|new york|united states|united kingdom)\b/i;

/**
 * What the words name that he can have from nowhere.
 * @param known Known  @param now the date, for "tomorrow, March 3"
 * @returns the pieces as they were said, at most three
 */
function unfounded(words, known, { now = new Date(), own = true } = {}) {
  if (known.own !== own) Object.assign(known, { own, figures: null });
  let rest = straight(words).replace(/https?:\/\/\S+/g, ' ');
  const out = [], take = (piece, ok) => {
    if (!ok) out.push(piece.trim());
    rest = rest.replace(piece, ' ');
  };
  for (const [m] of [...rest.matchAll(EMAIL)]) take(m.replace(/\.$/, ''), known.low.includes(m.replace(/\.$/, '').toLowerCase()));
  for (const [m] of [...rest.matchAll(FILE)]) take(m, known.has(m.split(' ').at(-1)));
  const near = [];
  for (let i = -1; i < 9; i++) near.push(new Date(now.getTime() + i * 864e5));
  for (const re of DATES) for (const m of [...rest.matchAll(re)]) {
    const [date] = datesIn(m[0]);
    if (date) take(m[0], known.date(date) || near.some((d) => d.getMonth() + 1 === date[0] && d.getDate() === date[1]));
  }
  for (const m of [...rest.matchAll(TIME)]) {
    const [at] = timesIn(m[0]);
    take(m[0].replace(/(\d ?[ap]m)\.$/i, '$1'), known.time(at) || SHIFTED.test(rest));
  }
  // A day of the week may come from a date, today's or one that he read.
  const dated = datesIn(known.read.match(/<<<[^]*?>>>/g)?.join(' ') || '').length > 0 || /\d[-./]\d{1,2}[-./]\d/.test(known.read);
  for (const [m] of [...rest.matchAll(DAYS)]) if (!dated && known.other(DAYS, m) && !near.slice(0, 4).some((d) => d.toLocaleDateString('en-US', { weekday: 'long' }) === m)) take(m, false);
  known.saying = rest;
  known.words = [...rest.matchAll(NUMBER)].flatMap(([raw]) => readings(raw));
  for (const m of [...rest.matchAll(NUMBER)]) {
    const all = readings(m[0]), n = all[0], before = rest.slice(Math.max(0, m.index - 2), m.index), after = rest.slice(m.index + m[0].length, m.index + m[0].length + 9);
    const money = /[$£€]\s?$/.test(before) || /^\s?(?:[$£€%]|dollars?|euros?|pounds?|percent|cents?|USD|EUR)/i.test(after);
    if (/^\d{1,4}$/.test(m[0]) && !money && !/[\p{L}\p{N}]$/u.test(before)) {
      const noun = /^ ([\p{L}-]+)/u.exec(rest.slice(m.index + m[0].length))?.[1];
      if ((n < 1000 && known.against(n, noun) && !known.number(n, words)) || (n >= 1500 && n <= 2100 && known.other(/\b(?:1[5-9]|20)\d\d\b/g, m[0]) && !known.number(n, words))) {
        out.push(m[0]);
        continue;
      }
    }
    // "3 offers" is a count that he may have made himself, and "2nd" no number at all. A year says little.
    if ((!money && (all.every((x) => x <= 12) || /^(?:st|nd|rd|th)\b/.test(after))) || (n >= 1900 && n <= 2100 && !money) || /[\p{L}\p{N}]$/u.test(before) || /^[\p{L}]/u.test(after.replace(/^(?:st|nd|rd|th|k|m|km|kg|g|cm|mm|gb|mb|h|min|s)\b/i, ''))) continue;
    // "twelve hundred", "1.2 million"
    const scale = /^\s?(?:k|thousand)\b/i.test(after) ? 1e3 : /^\s?(?:m|million)\b/i.test(after) ? 1e6 : 1;
    if (!all.some((x) => known.number(x, words) || (scale > 1 && [...known.numbers].some((k) => Math.abs(k / (x * scale) - 1) < 0.06)))) out.push(`${/[$£€]\s?$/.test(before) ? before.trim().slice(-1) : ''}${m[0]}${/^\s?(?:%|percent)/.test(after) ? '%' : ''}`);
  }
  // Names from a page in another script are written another way here.
  if (!/[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Thai}]{2,}/u.test(known.read)) for (const [m] of [...rest.matchAll(NAMES)]) if (!PLACED.test(m) && !m.split(' ').some((w) => known.low.includes(w.toLowerCase().replace(/(?:'s|\.)$/, '')) && w.length > 3) && !known.has(m)) out.push(m);
  return [...new Set(out)].slice(0, 3);
}

module.exports = { NOT_YET: NOT, Known, undone, calledIt, claims, refused, unfounded, sentences, readings, timesIn, datesIn };
