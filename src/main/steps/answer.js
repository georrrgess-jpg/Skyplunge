'use strict';
// What a program had to say to the last press, before Bob calls it done: it may still be at work on it, and he may have answered
// its question with "No" himself and say afterwards that the file was replaced. Costs no request.
const { short } = require('../outline');
const { sleep } = require('../input');
const { mnemonic } = require('../menus/labels');
const { claims, NOT_YET } = require('../long/truth');

const FRESH_MS = 40e3; // a press that is older has nothing to do with it any more
// “Saving…” on a line of its own. “Saving energy at home” is a headline.
const AT_WORK = /^(?:saving|sending|uploading|submitting|processing|publishing|posting|deleting|moving|copying|printing|placing|booking|updating|exporting|importing|rendering|converting|encoding|compressing|downloading|installing|uninstalling|syncing|synchroni[sz]ing|burning|generating|backing up|restoring|transferring|working on it|please wait|wird gespeichert|speichern|wird gesendet|senden|bitte warten|wird \p{L}+|exportiere\p{L}*|exportation|enregistrement|envoi|guardando|enviando|salvataggio|invio|opslaan|verzenden|salvando)\b.{0,30}(?:…|\.\.\.|\d ?%)$/iu;
const NO = /^(?:no|cancel|don't (?:save|send|replace|delete|overwrite)|skip|keep (?:the )?(?:original|existing|old|it)|nein|abbrechen|nicht \p{L}+|non|annuler|cancelar|annulla|nee|annuleren|não)$/iu;
const ASKED = /\b(?:replace|overwrite|already exists|delete|remove|erase|send|save|print|pay|order|buy|book|submit|publish|ersetzen|überschreiben|bereits vorhanden|existiert bereits|löschen|senden|speichern|remplacer|existe déjà|supprimer|enregistrer|reemplazar|ya existe|eliminar|guardar|sostituire|esiste già|vervangen|bestaat al|substituir|já existe)\b/iu;
// “Cancel” in a box that asks whether to cancel something only shuts the box, when another button there says yes to it.
const TO_CANCEL = /\bcancel\b|\b(?:stornieren|kündigen|absagen|annuler|cancelar|anular|annullare|annuleren)\b/iu, GOES_ON = /^(?:yes|ok(?:ay)?|confirm|continue|ja|oui|sí|si|sì|(?:cancel|end|stop) .+|.+ (?:stornieren|kündigen|absagen)|annuler .+|cancelar .+)$/iu;
// “Later” to a box that wants a restart: until then nothing has changed.
const LATER = /^(?:later|not now|maybe later|(?:remind me|restart|do it|reboot) later|skip|no|später|nicht jetzt|plus tard|más tarde|più tardi|later herstarten)$/iu, RESTART = /\b(?:restart|reboot|re-?open|relaunch|sign out|log out|neu ?start|neu zu starten|redémarr|reinici|riavvi|herstart)/iu;
const ENDED = /\b(?:replaced|overwritten|updated|renewed|refreshed|changed)\b/i;

/** "The manual is open": what is open is there to see. */
const saysOpen = (words) => /\b(?:is|are|have|has|'s|'ve|i)(?: been)?(?: now| also)? open(?:ed)?\b/i.test(words.replace(/[‘’]/g, "'")) && !NOT_YET.test(words);

const lines = (list) => [...(list?.notes || []), ...(list?.headings || [])].map((n) => (n.name || '').trim()).filter(Boolean);
const outline = (bob) => Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 500 })).catch(() => null);

/** The line that says it is still at work on the last press, or ''. Waits for it to go, as long as it may take. What went without a word is kept for believed.js. */
async function atWork(bob, signal, ms) {
  const p = bob.pressed;
  if (!p?.hit?.name || Date.now() - p.at > FRESH_MS) return '';
  const old = new Set(lines(p.list));
  for (let end = Date.now() + ms, was = ''; ; await sleep(150)) {
    const list = await outline(bob), line = lines(list).find((l) => AT_WORK.test(l) && !old.has(l)) || '';
    if (line) was = line;
    if (!line && was && !signal.aborted) await bob.believed?.gone(bob, was, list);
    if (!line || signal.aborted || Date.now() > end) return line;
  }
}

/** He has answered a question with "No", and says that it was done. @returns what he did, as a sentence, or '' */
function turnedDown(bob, words) {
  const p = bob.pressed, name = mnemonic(p?.hit?.name || '').replace(/[‘’]/g, "'").trim();
  if (!p?.hit?.front || Date.now() - p.at > FRESH_MS || !NO.test(name) || !(claims(words) || (ENDED.test(words) && !NOT_YET.test(words)))) return '';
  const asked = question(p);
  if (TO_CANCEL.test(asked) && !(/^(?:no|nein|non|nee|não)$/i.test(name) || other(p, name))) return '';
  return ASKED.test(asked) || TO_CANCEL.test(asked) ? `“${short(asked, 120)}” was answered with “${short(p.hit.name, 30)}”` : '';
}
/** Whether another button of that box is the one that says yes to it. */
const other = (p, name) => (p.list?.items || []).some((r) => r.front && r.type === 50000 && r.name && mnemonic(r.name).trim() !== name && GOES_ON.test(mnemonic(r.name).replace(/[‘’]/g, "'").trim()));
const question = (p) => (p.list?.notes || []).concat(p.list?.headings || []).filter((n) => n.front && n.name).map((n) => n.name.trim()).join(' ');

/** The program wants a restart for it, he has pressed “Later”, and says nothing about it. @returns what he did, as a sentence, or '' */
function putOff(bob, words) {
  const p = bob.postponed;
  return p && !RESTART.test(words) && !/\b(?:later|after|next time|not yet|until)\b/i.test(words) ? p : '';
}
/** To be kept after each press, as others follow: “Later”, and then “Close”. @param p the press  @param was what was kept so far */
function postpones(p, was = '') {
  const name = mnemonic(p?.hit?.name || '').replace(/[‘’]/g, "'").trim();
  if (/^(?!.*\blater\b).*\b(?:restart|reboot|relaunch)\b/i.test(name)) return '';
  const asked = p?.hit?.front && LATER.test(name) ? question(p) : '';
  return RESTART.test(asked) ? `“${short(asked, 120)}” was answered with “${short(name, 30)}”` : was;
}

module.exports = { atWork, turnedDown, putOff, postpones, saysOpen };
