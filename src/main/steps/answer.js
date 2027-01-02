'use strict';
// What a program had to say to the last press, before Bob calls it done: it may still be at work on it, and he may have answered
// its question with "No" himself and say afterwards that the file was replaced. Costs no request.
const { short } = require('../outline');
const { sleep } = require('../input');
const { mnemonic } = require('../menus/labels');
const { claims, NOT_YET } = require('../long/truth');

const FRESH_MS = 40e3; // a press that is older has nothing to do with it any more
// “Saving…” on a line of its own. “Saving energy at home” is a headline.
const AT_WORK = /^(?:saving|sending|uploading|submitting|processing|publishing|posting|deleting|moving|copying|printing|placing|booking|updating|working on it|please wait|wird gespeichert|speichern|wird gesendet|senden|bitte warten|enregistrement|envoi|guardando|enviando|salvataggio|invio|opslaan|verzenden|salvando)\b.{0,30}(?:…|\.\.\.|\d ?%)$/iu;
const NO = /^(?:no|cancel|don't (?:save|send|replace|delete|overwrite)|skip|keep (?:the )?(?:original|existing|old|it)|nein|abbrechen|nicht \p{L}+|non|annuler|cancelar|annulla|nee|annuleren|não)$/iu;
const ASKED = /\b(?:replace|overwrite|already exists|delete|remove|erase|send|save|print|pay|order|buy|book|submit|publish|ersetzen|überschreiben|bereits vorhanden|existiert bereits|löschen|senden|speichern|remplacer|existe déjà|supprimer|enregistrer|reemplazar|ya existe|eliminar|guardar|sostituire|esiste già|vervangen|bestaat al|substituir|já existe)\b/iu;
const ENDED = /\b(?:replaced|overwritten|updated|renewed|refreshed|changed)\b/i;

/** "The manual is open": what is open is there to see. */
const saysOpen = (words) => /\b(?:is|are|have|has|'s|'ve|i)(?: been)?(?: now| also)? open(?:ed)?\b/i.test(words.replace(/[‘’]/g, "'")) && !NOT_YET.test(words);

const lines = (list) => [...(list?.notes || []), ...(list?.headings || [])].map((n) => (n.name || '').trim()).filter(Boolean);
const outline = (bob) => Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 500 })).catch(() => null);

/** The line that says it is still at work on the last press, or ''. Waits for it to go, as long as it may take. */
async function atWork(bob, signal, ms) {
  const p = bob.pressed;
  if (!p?.hit?.name || Date.now() - p.at > FRESH_MS) return '';
  const old = new Set(lines(p.list));
  for (const end = Date.now() + ms; ; await sleep(150)) {
    const line = lines(await outline(bob)).find((l) => AT_WORK.test(l) && !old.has(l)) || '';
    if (!line || signal.aborted || Date.now() > end) return line;
  }
}

/** He has answered a question with "No", and says that it was done. @returns what he did, as a sentence, or '' */
function turnedDown(bob, words) {
  const p = bob.pressed, name = mnemonic(p?.hit?.name || '').replace(/[‘’]/g, "'").trim();
  if (!p?.hit?.front || Date.now() - p.at > FRESH_MS || !NO.test(name) || !(claims(words) || (ENDED.test(words) && !NOT_YET.test(words)))) return '';
  const asked = (p.list?.notes || []).concat(p.list?.headings || []).filter((n) => n.front && n.name).map((n) => n.name.trim()).join(' ');
  return ASKED.test(asked) ? `“${short(asked, 120)}” was answered with “${short(p.hit.name, 30)}”` : '';
}

module.exports = { atWork, turnedDown, saysOpen };
