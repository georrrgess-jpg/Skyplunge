'use strict';
// What stands in a menu, compared as a person would: "Save As…\tCtrl+S" is Save as, "&File" and "Datei(F)" are File,
// and a program in German has a Datei where the model says File. Which of a menu's entries is meant by a name.
const { pick, plain, tidyName } = require('../outline');
const { closest } = require('../names');
const { labelRisk } = require('../risk');
const { reference, resolve } = require('../relative');
const { chord, label, mnemonic } = require('./labels');

/** A name as it is said: without the shortcut behind it, the letter that is underlined, dots and arrows. */
function bare(name) {
  const s = tidyName(label(String(name || '')).text);
  const short = s.replace(/^[✓✔☑●]\s*/u, '').replace(/\s*[(（]&?[A-Z0-9][)）](?=\s*(?:\.{3}|…)?$)/, '').replace(/\s*(?:\.{3}|…|[▸►▶›❯>])+$/, '');
  return mnemonic(short || s).trim() || s;
}

// The entries that nearly every program has, in the languages that Windows is most often in. The first is the English one.
const SAME = `file|datei|fichier|archivo|bestand|arquivo|ficheiro|plik
edit|bearbeiten|edition|modifier|editar|edicion|modifica|bewerken|edycja
view|ansicht|affichage|ver|vista|visualizza|beeld|exibir|widok
insert|einfugen|insertion|inserer|insertar|inserisci|invoegen|inserir
format|formato|opmaak
tools|extras|outils|herramientas|strumenti|extra|ferramentas|narzedzia
window|fenster|fenetre|ventana|finestra|venster|janela
help|hilfe|aide|ayuda|guida|aiuto|ajuda|pomoc|?
home|start|accueil|inicio|pagina inicial|strona glowna
new|neu|nouveau|nuevo|nuovo|nieuw|novo|nowy
open|offnen|ouvrir|abrir|apri|openen|otworz
open recent|recent files|recent documents|open recent files|open recent documents|zuletzt geoffnet|fichiers recents|archivos recientes
save|speichern|enregistrer|guardar|salva|opslaan|salvar|zapisz
save as|speichern unter|enregistrer sous|guardar como|salva con nome|opslaan als|salvar como|zapisz jako
save a copy|kopie speichern|enregistrer une copie|guardar una copia|salva una copia
export|exportieren|exporter|exportar|esporta|exporteren|eksportuj
import|importieren|importer|importar|importa|importeren
share|freigeben|teilen|partager|compartir|condividi|delen|compartilhar
print|drucken|imprimer|imprimir|stampa|afdrukken|drukuj
print preview|preview print|seitenansicht|apercu avant impression|vista previa de impresion
page setup|seite einrichten|mise en page|configurar pagina|imposta pagina|pagina instelling
close|schliessen|schließen|fermer|cerrar|chiudi|sluiten|fechar|zamknij
exit|quit|beenden|quitter|salir|esci|afsluiten|sair|zakoncz
undo|ruckgangig|annuler|deshacer|annulla|ongedaan maken|desfazer|cofnij
redo|wiederholen|wiederherstellen|retablir|rehacer|ripeti|ripristina|opnieuw|refazer
cut|ausschneiden|couper|cortar|taglia|knippen|recortar|wytnij
copy|kopieren|copier|copiar|copia|kopieren|kopiuj
paste|coller|pegar|incolla|plakken|colar|wklej
delete|loschen|supprimer|eliminar|elimina|verwijderen|excluir|usun
rename|umbenennen|renommer|cambiar nombre|rinomina|naam wijzigen|renomear|zmien nazwe
properties|eigenschaften|proprietes|propiedades|proprieta|eigenschappen|propriedades|wlasciwosci
select all|alles auswahlen|alles markieren|selectionner tout|tout selectionner|seleccionar todo|seleziona tutto|alles selecteren|selecionar tudo
find|suchen|rechercher|buscar|trova|zoeken|localizar|znajdz
replace|ersetzen|remplacer|reemplazar|sostituisci|vervangen|substituir|zamien
word wrap|wordwrap|wrap text|text wrapping|zeilenumbruch|retour automatique a la ligne|ajuste de linea|a capo automatico|automatische terugloop
status bar|statusleiste|barre detat|barre d etat|barra de estado|barra di stato|statusbalk
font|schriftart|police|fuente|carattere|tipo di carattere|lettertype|fonte
zoom|zoomen|zum
zoom in|vergroßern|vergrossern|zoom avant|acercar|zoom avanti|inzoomen
zoom out|verkleinern|zoom arriere|alejar|zoom indietro|uitzoomen
reset zoom|restore default zoom|actual size|zoom reset
full screen|fullscreen|enter full screen|enter fullscreen|vollbild|plein ecran|pantalla completa
pdf|p d f|pdf document|pdf file
developer tools|dev tools|devtools
file name extensions|filename extensions|file extensions
hidden items|hidden files
settings|preferences|options|einstellungen|optionen|parametres|preferences|configuracion|ajustes|opciones|preferencias|impostazioni|opzioni|preferenze|instellingen|opties|voorkeuren|configuracoes|ustawienia|opcje
about|info|uber|a propos|acerca de|informazioni|over
new folder|neuer ordner|nouveau dossier|nueva carpeta|nuova cartella|nieuwe map|nova pasta
new window|neues fenster|nouvelle fenetre|nueva ventana|nuova finestra|nieuw venster
sort by|sort|sortieren nach|sortieren|trier par|trier|ordenar por|ordina per|sorteren op
refresh|reload|aktualisieren|actualiser|actualizar|aggiorna|vernieuwen|atualizar
open with|offnen mit|ouvrir avec|abrir con|apri con|openen met|abrir com
send to|senden an|envoyer vers|enviar a|invia a|kopieren naar|enviar para
show more options|weitere optionen anzeigen|afficher plus doptions|afficher d autres options|mostrar mas opciones|mostra altre opzioni|meer opties weergeven|mostrar mais opcoes`.split('\n').map((l) => l.split('|'));
const FAMILY = new Map();
for (const line of SAME) for (const w of line) FAMILY.set(w, [...new Set([...(FAMILY.get(w) || []), ...line])]);

const key = (name) => plain(bare(name));
/** What else an entry of this name may be called. */
const others = (name) => (FAMILY.get(key(name)) || []).filter((w) => w !== key(name));
/** Whether a name is one that programs have, and nobody's own: a file under "Open recent" is not. */
const common = (name) => FAMILY.has(key(name));

const MENU = 50011, TAB = 50019;
const OPENS = new Set([MENU, TAB, 50003, 50024, 50031]);
const rank = (r) => (r.type === MENU ? 0 : r.type === TAB || r.type === 50031 ? 1 : OPENS.has(r.type) || r.open !== undefined ? 2 : r.type === 50000 ? 3 : 4);

// Keep sign names out of the list of labels that may be saved by Lessons.
const DOTS = /^(?:(?:three|3) (?:vertical |horizontal )?dots?|ellipsis|kebab|meatballs?|overflow|more options)$/;
const HAMBURGER = /^(?:hamburger|burger|(?:three|3) (?:horizontal )?(?:lines|bars))$/;
const OVERFLOW = ['more', 'more options', 'more actions', 'more commands', 'see more', 'show more options', 'settings and more', 'customize and control google chrome', 'overflow', '...', '⋯', '⋮'];
const MAIN = ['menu', 'open menu', 'main menu', 'app menu', 'application menu', 'open application menu', 'navigation menu', '☰', '≡'];
function alternatives(said) {
  const signs = DOTS.test(said) ? OVERFLOW : HAMBURGER.test(said) ? MAIN : [];
  return [...signs, ...(FAMILY.get(said) || [])];
}

/** Of several of one name the likeliest: what lies on top, is not greyed out, and is of the kind that menus are made of. */
function best(hits, more) {
  for (const better of [(r) => r.front, (r) => !r.off, (r) => !r.away, ...(more ? [(r) => r.open !== undefined, ...[0, 1, 2, 3].map((n) => (r) => rank(r) <= n)] : [(r) => r.type === MENU])]) {
    const some = hits.filter(better);
    if (some.length) hits = some;
    if (hits.length === 1) break;
  }
  return hits.filter((r, i) => !hits.slice(0, i).some((o) => onePlace(o, r) && o.off === r.off));
}

/** A menu can be several windows, one in the other, that each tell of the same entry. In one place on top there is only one to press. */
function onePlace(o, r) {
  return key(o.name) === key(r.name) && (o.layer === r.layer ? o.automationId === r.automationId : o.front && r.front) &&
    (!o.keys || !r.keys || o.keys === r.keys) && Math.abs(o.x - r.x) <= Math.max(o.w, r.w) / 2 && Math.abs(o.y - r.y) <= Math.max(o.h, r.h) / 2;
}

/**
 * Which of these things is meant.
 * @param names what it may be called, the best first  @param more whether something has to open behind it
 * @param loose also what only comes close, once it is certain that nothing better is on its way
 * @returns { item, near, wanted }, { many }, or null
 */
function match(things, names, { more = false, loose = true } = {}) {
  const known = things.map((r) => ({ r, name: key(r.name) })).filter((t) => t.name);
  const give = (hits, wanted, near = false) => {
    const some = best(hits, more);
    return some.length === 1 ? { item: some[0], wanted, near } : { many: some, wanted };
  };
  // An explicit shortcut disambiguates duplicate labels. If it disagrees
  // with the current binding, don't fall back to the name alone.
  const unkeyed = [];
  for (const n of names) {
    const hint = label(n), only = chord(n), keys = only || chord(hint.keys);
    if (!keys) {
      unkeyed.push(n);
      const wanted = key(n), hits = known.filter((t) => t.name === wanted);
      if (hits.length) return give(hits.map((t) => t.r), n);
      continue;
    }
    const wanted = key(hint.text);
    const hits = known.filter((t) => (t.r.type === MENU || t.r.open !== undefined) &&
      (only || t.name === wanted) && (chord(t.r.keys || label(t.r.name).keys) === keys || chord(t.r.key || '') === keys));
    if (only && hits.some((t) => labelRisk(bare(t.r.name)))) return null;
    if (hits.length) return give(hits.map((t) => t.r), n);
  }
  names = unkeyed;
  if (!names.length) return null;
  for (const n of names) {
    const said = key(n).replace(/^the /, '').replace(/ (?:menu item|sub ?menu|menu|button|tab|option)$/, '');
    const literal = known.filter((t) => t.name === said);
    if (literal.length) return give(literal.map((t) => t.r), n);
    const like = alternatives(said), hits = known.filter((t) => like.includes(t.name) ||
      (t.r.open !== undefined && (t.name === said + ' tab' || t.name === said + ' menu')));
    if (hits.length) return give(hits.map((t) => t.r), n);
  }
  if (!loose) return null;
  const able = known.filter((t) => !t.r.off), as = able.map((t) => ({ ...t.r, name: bare(t.r.name), was: t.r }));
  for (const wanted of names) {
    const ref = reference(wanted);
    if (!ref) continue;
    const choice = resolve(ref, { items: as, notes: [], headings: [] });
    if (choice.item) return { item: { ...choice.item.was, mark: choice.mark, by: choice.by?.was, check: choice.check }, wanted, near: choice.near };
    if (choice.many.length) return choice.many.length > 1 ? { many: choice.many.map((r) => r.was), wanted } : null;
  }
  const hit = pick(as, names);
  if (hit) return give((hit.many || [hit.item]).map((r) => r.was), hit.wanted, true);
  for (const n of names) {
    const one = closest(n, able, { nameOf: (t) => bare(t.r.name) });
    if (one && !one.rival && one.score >= 0.85 && !labelRisk(bare(one.item.r.name)) && !labelRisk(n)) return { item: one.item.r, wanted: n, near: true };
  }
  return null;
}

module.exports = { bare, key, others, common, match, rank, onePlace };
