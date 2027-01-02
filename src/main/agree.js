'use strict';
// Whether what the model says that it clicks and what Windows says is there can be one and the same thing. A label may be a
// name ("Save"), a sign ("gear icon"), a name with a place ("Delete in Invoice 3") or only a description ("first result").
// The first three can be held against the names on the screen, the last can not, and must not stop a click that is right.
const { meaning, alike } = require('./looks');
const { isCloser, plain, tidyName } = require('./outline');
const { labelRisk } = require('./risk');

const KIND = / (?:button|icon|link|tab|field|box|menu|item|option|check ?box|image|picture|logo|folder|entry|row|toggle|switch|radio(?: button)?|heading|label|input|drop ?down|text ?box)$/;
const bare = (s) => plain(s).replace(/^(?:the|a|an) (?=.)/, '').replace(KIND, '');
const CLOSES = /(?:^|\s)(?:close|dismiss|x)(?:\s|$)|[×✕✖]/i, TAB = /\btabs?\b/i;
/** Whether a label is about the X of something, and not of a tab. */
const wantsOut = (label) => !!label && !TAB.test(label) && (isCloser(label) || (CLOSES.test(plain(label)) && plain(label).split(' ').length <= 6));

// Words that change what a button does. "Save" is not "Don't save", and "Subscribe" not "Unsubscribe", which is another word anyway.
const TURNS = new Set(['not', 'no', 'dont', 'never', 'without', 'except', 'skip', 'cancel', 'stop', 'undo', 'cant', 'wont']);
const turned = (a, b) => [[a, b], [b, a]].some(([x, y]) => x.split(' ').some((w) => TURNS.has(w)) && !y.split(' ').some((w) => TURNS.has(w)));
// What waves off a box or a hint.
const WAVES = /^(?:no thanks|no thank you|not now|maybe later|later|dismiss|got it|i understand|understood|ok|skip(?: for now)?|remind me later|hide|close .+)$/;
const NAME = 40; // what is longer is content, such as the first lines of a mail
/** What a thing does that cannot be taken back, or closes, which a label would have said: "Delete Invoice 3" is not "Invoice 3". */
const dares = (label, name) => name.length <= NAME && ((!!labelRisk(name) && !labelRisk(label)) || (isCloser(name) && !CLOSES.test(plain(label))));

// The small buttons beside a number: whoever sees them says plus, more or "+ for the oat milk".
const MORE = /^(?:\+|(?:the )?(?:plus|increase|increment|add|raise|one more|more)(?![\p{L}]))/u, LESS = /^(?:[−–-](?= |$)|(?:the )?(?:minus|decrease|decrement|reduce|lower|one less|one fewer|less|fewer)(?![\p{L}]))/u;
const signed = (label, name) => (/^\+$/.test(name) ? MORE : /^[−–-]$/.test(name) ? LESS : null)?.test(plain(label));

/** Whether a thing has the name that the label gives: 2 when it is the same, 1 when one is in the other. */
function named(label, name) {
  const a = bare(label), b = bare(name);
  if (!a || !b) return 0;
  if (a === b || plain(label) === plain(name) || (wantsOut(label) && isCloser(name))) return 2;
  if (meaning(plain(label))?.test(b) || alike(a).includes(b) || abroad(a, b)) return 2;
  if (signed(label, b)) return 1;
  const inIt = (x, y) => x.length > 2 && ` ${y} `.includes(` ${x} `);
  return b.length < 60 && (inIt(a, b) || inIt(b, a)) && !turned(a, b) && !dares(label, name) ? 1 : 0;
}

// The commonest buttons in the languages that Windows and programs here are most often in: the model says "Save" whatever stands there.
const ABROAD = [
  ['save', 'speichern|enregistrer|guardar|salva|opslaan|salvar|zapisz'], ['cancel', 'abbrechen|annuler|cancelar|annulla|annuleren|anuluj'], ['settings', 'einstellungen|parametres|configuracion|ajustes|impostazioni|instellingen|configuracoes|ustawienia'],
  ['search', 'suchen|suche|rechercher|buscar|cerca|zoeken|pesquisar|szukaj'], ['open', 'offnen|ouvrir|abrir|apri|openen|otworz'], ['close', 'schließen|schliessen|fermer|cerrar|chiudi|sluiten|fechar|zamknij'], ['next', 'weiter|nachste|suivant|siguiente|avanti|volgende|seguinte|dalej'],
  ['continue', 'weiter|fortfahren|continuer|continuar|continua|doorgaan'], ['back', 'zuruck|retour|precedent|atras|volver|indietro|terug|voltar|wstecz'], ['new', 'neu|nouveau|nuevo|nuovo|nieuw|novo|nowy'], ['edit', 'bearbeiten|modifier|editar|modifica|bewerken|edytuj'], ['print', 'drucken|imprimer|imprimir|stampa|afdrukken|drukuj'],
  ['file', 'datei|fichier|archivo|bestand|arquivo|ficheiro|plik'], ['delete', 'loschen|supprimer|eliminar|elimina|verwijderen|excluir|usun'], ['send', 'senden|envoyer|enviar|invia|verzenden|wyslij'], ['add', 'hinzufugen|ajouter|anadir|agregar|aggiungi|toevoegen|adicionar|dodaj'], ['log in', 'anmelden|se connecter|connexion|iniciar sesion|accedi|inloggen|entrar|zaloguj'],
  ['download', 'herunterladen|telecharger|descargar|scarica|downloaden|baixar|pobierz'], ['apply', 'ubernehmen|appliquer|aplicar|applica|toepassen|zastosuj'], ['home', 'startseite|start|accueil|inicio'], ['help', 'hilfe|aide|ayuda|aiuto|help|ajuda|pomoc'], ['yes', 'ja|oui|si|sim|tak'], ['no', 'nein|non|nee|nao|nie'], ['accept', 'akzeptieren|accepter|aceptar|accetta|accepteren|aceitar'],
  ['copy', 'kopieren|copier|copiar|copia|kopieren|kopiuj'], ['paste', 'einfugen|coller|pegar|incolla|plakken|colar|wklej'], ['insert', 'einfugen|insertion|inserer|insertar|inserisci|invoegen|inserir|wstaw'], ['share', 'teilen|freigeben|partager|compartir|condividi|delen|compartilhar|udostepnij'],
  ['upload', 'hochladen|televerser|importer|subir|carica|uploaden|przeslij'], ['more', 'mehr|plus|mas|altro|meer|mais|wiecej'], ['today', 'heute|aujourd hui|hoy|oggi|vandaag|hoje|dzisiaj'], ['view', 'ansicht|affichage|vista|visualizza|beeld|exibir|widok'], ['rename', 'umbenennen|renommer|renombrar|rinomina|hernoemen|renomear'],
  ['save as', 'speichern unter|enregistrer sous|guardar como|salva con nome|opslaan als|salvar como|zapisz jako'], ['select all', 'alles auswahlen|alles markieren|tout selectionner|seleccionar todo|seleziona tutto|alles selecteren|selecionar tudo'], ['log out|sign out', 'abmelden|se deconnecter|cerrar sesion|esci|afmelden|sair|wyloguj'],
  ['new folder', 'neuer ordner|nouveau dossier|nueva carpeta|nuova cartella|nieuwe map|nova pasta'], ['finish|done', 'fertig|fertigstellen|terminer|finalizar|fine|gereed|concluir|gotowe'], ['previous', 'zuruck|vorherige|precedent|anterior|precedente|vorige|poprzedni'], ['refresh', 'aktualisieren|actualiser|actualizar|aggiorna|vernieuwen|atualizar|odswiez'], ['filter', 'filtern|filtrer|filtrar|filtra|filteren|filtruj'], ['sort', 'sortieren|trier|ordenar|ordina|sorteren|sortuj'],
].map(([en, more]) => [en.split('|'), more.split('|')]);
const abroad = (a, b) => ABROAD.some(([en, more]) => (en.includes(a) && more.includes(b)) || (en.includes(b) && more.includes(a)));

// What describes a thing without naming it, so that nothing about its name follows from it.
const LOOSE = new Set(`the a an of in on at for to my your this that these and or with from by it its is are here there now one ones thing part side
  first second third fourth fifth last next previous other another same only main big large small little long top bottom left right middle center centre upper lower corner edge above below under near
  red blue green yellow orange purple pink black white grey gray dark light round square
  button icon link tab field box menu item option checkbox check tick untick image picture logo folder entry row line column cell heading label input dropdown list card tile section panel area bar toolbar sidebar page window screen dialog popup app program
  result results video videos photo photos thumbnail post article story message messages email mail mails file files document product products song track episode comment profile avatar person user contact number day date time name title text word words
  empty blank space background outside anywhere canvas desktop spot place start end beginning body content selected current open opens click press select choose go goto show view see use launch play focus focuses activate cursor put into bring front`.split(/\s+/));
const letters = (w) => /^\p{L}{4,}$/u.test(w);
/** Whether two words are the same but for a slip of the pen, or one in another form: "Contiune", "recipes". */
function near(a, b) {
  if (a === b) return true;
  if (!letters(a) || !letters(b)) return false;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (l.startsWith(s) && l.length - s.length <= 3) return true;
  if (s.length < 5 || l.length - s.length > 1 || s[0] !== l[0]) return false;
  let i = 0, k = 0;
  while (i < s.length && s[i] === l[i]) i++;
  while (k < s.length - i && s.at(-1 - k) === l.at(-1 - k)) k++;
  const [x, y] = [s.slice(i, s.length - k), l.slice(i, l.length - k)];
  return x.length <= 1 && y.length <= 1 ? true : x.length === y.length && x.length <= 3 && [...x].sort().join('') === [...y].sort().join('');
}
/** The words of a label that say something about a name. */
const telling = (s) => plain(s).split(' ').filter((w) => w && !LOOSE.has(w) && (w.length > 1 || /\d/.test(w)));

// Words that programs use for one another. That does not make them the same name, but it is no reason to hold a click back.
const KIN = [
  'compose|write|new mail|new message|new email|neue e mail', 'ok|yes|confirm|done|apply|continue|got it|agree|accept|allow|allow all|accept all', 'no|cancel|decline|reject|deny|refuse|not now|no thanks', 'next|arrow|right|forward|continue|weiter', 'previous|arrow|left|back',
  'download|install|get|update', 'fullscreen|full screen|maximise|maximize', 'like|favourite|favourites|favorite|favorites|heart|wishlist', 'volume|sound|speaker|speakers', 'wifi|wi fi|network|internet', 'refresh|reload', 'send|submit|post|reply', 'expand|show more|see more|more|read more',
  'collapse|show less|see less|less', 'remove|delete|bin|trash', 'rename|edit', 'date|clock|calendar', 'post|share|publish', 'sign|log|login|account', 'search|ask|find', 'taskbar|running', 'copy|duplicate|clone',
].map((k) => k.split('|'));
const AGAINST = [['next|forward', 'back|previous'], ['yes|ok|accept|agree|allow', 'no|cancel|decline|reject|deny'], ['zoom in', 'zoom out'], ['up', 'down'], ['increase', 'decrease'], ['play|start|resume', 'pause|stop'], ['mute', 'unmute'], ['undo', 'redo']].map((p) => p.map((k) => k.split('|')));
const has = (text, w) => ` ${text} `.includes(` ${w} `);
const kin = (a, b) => KIN.some((g) => g.some((w) => has(a, w)) && g.some((w) => has(b, w)));
const opposite = (a, b) => AGAINST.some(([x, y]) => (x.some((w) => has(a, w)) && y.some((w) => has(b, w)) && !y.some((w) => has(a, w))) || (y.some((w) => has(a, w)) && x.some((w) => has(b, w)) && !x.some((w) => has(a, w))));
// What shows its value and not its name: "Country" says Germany, "Sort" says Best match.
const VALUED = /\b(?:drop ?down|selector|picker|country|language|size|quantity|amount|sort|order by|filter|font|colou?r|zoom|currency|month|year|region|location|category)\b/;

/**
 * How a label stands to what is there.
 * @param name of the thing, and what else is known to be written on it
 * @returns 'same', 'part', 'open' when nothing can be said, or 'other'
 */
function stands(label, name) {
  if (!label || !tidyName(name || '')) return 'open';
  const fit = named(label, name);
  if (fit) return fit === 2 ? 'same' : 'part';
  const a = plain(label), b = plain(name), short = b.length <= NAME;
  if (short && (turned(a, b) || (b.split(' ').length <= 3 && opposite(a, b)) || (dares(label, name) && telling(label).length))) return 'other';
  if (kin(a, b) && !labelRisk(name)) return 'open';
  if (meaning(a)) return short ? 'other' : 'open'; // it says what sign it shows, and that is not how such a thing is called
  if (CLOSES.test(a) && WAVES.test(b)) return 'part'; // "dismiss" for Got it
  if (VALUED.test(a) && !labelRisk(name) && !isCloser(name)) return 'open';
  const said = telling(label);
  if (!said.length) return 'open';
  const words = b.split(' ');
  return said.some((w) => words.some((n) => near(w, n))) ? 'part' : 'other';
}

module.exports = { WAVES, named, wantsOut, stands, telling, bare, turned, dares, near, abroad, opposite };
