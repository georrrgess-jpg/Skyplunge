'use strict';
// "press Save, done It is saved": all in one reply, so nobody has looked at what came of it. Before that is said,
// the words in the window are held against the ones with which programs and sites own up to a failure, and a box
// with a question on top means that it is not over yet. Costs no request, and only speaks up when it finds something.
const { plain } = require('./outline');
const { appOf } = require('./guides');
const { isBrowser } = require('./apps');

// What only these begin can fail in a way that has to be read. "The blue button" goes without.
const COMMITS = /\b(?:save|submit|send|sign|register|pay|buy|book|reserve|order|apply|confirm|continue|next|finish|done|ok|yes|publish|post|add|create|upload|download|export|import|update|install|join|check ?out|rename|delete|remove|move|copy to|print|log ?in|place|request|transfer|share|unsubscribe|renew|extend|archive|approve|reply|speichern|senden|absenden|weiter|anmelden|bestellen|enregistrer|envoyer|continuer|valider|guardar|enviar|continuar|salva|invia|avanti|opslaan|verzenden|verder|salvar)\b/i;

// Of these the ones that save, send or make something: done a second time, there are two. "Next" and "OK" only lead on.
const LASTS = /\b(?:save|submit|send|register|pay|buy|book|reserve|order|apply|confirm|publish|post|add|create|upload|download|export|import|update|delete|remove|print|place|request|transfer|share|unsubscribe|renew|extend|archive|approve|speichern|senden|bestellen|enregistrer|envoyer|guardar|enviar|salva|invia|opslaan|verzenden|salvar)\b/i;

const FAILED = new RegExp([
  "something (?:went|has gone) wrong", "(?:an?|this|unexpected|unknown|server|network) error (?:has )?(?:occurred|happened)", "^error\\b", "(?:could ?n[o']t|could not|cannot|can't|unable to|failed to|was(?: not|n't)|were(?: not|n't)|has(?: not|n't) been) (?:be )?(?:sav|sen[dt]|submit|upload|download|process|complet|creat|connect|load|open|deliver|add|print|cop|mov|renam|delet|install|updat|export|publish|post)\\w*",
  "(?:upload|payment|download|sign.?in|log.?in|sending|saving|printing|request|installation|update|export|transaction) (?:has )?failed", "failed to \\w+", "(?:please )?try again(?: later)?[.!]?$", "(?:session|page|link) (?:has )?(?:expired|timed out)", "access denied|permission denied", "not enough (?:space|storage)|out of stock|sold out",
  "(?:is|are) (?:invalid|not valid|already (?:taken|in use|registered)|too (?:short|long|weak))", "^[\\p{L}' -]{2,40} is required\\.?$", "^this field is required", "(?:please )?(?:enter|provide|use|choose) a valid\\b", "please (?:fill|complete|correct|fix)\\b", "^invalid\\b", "do(?: not|n't) match\\b", "\\bmust (?:be|have|contain) (?:at least|between|a|an)\\b",
  // Somebody else was faster.
  "(?<!\\byour )\\b(?:times?|slots?|seats?|tables?|rooms?|dates?|appointments?|items?|tickets?|places?|spots?|offers?|fares?|names?|products?) (?:is|are|has|have|was|were) (?:now |just |already |unfortunately )*(?:been )?(?:taken|gone|sold|snapped up)\\b", "(?:is|are|has|have|was|were) (?:already|unfortunately|sadly) (?:been )?(?:booked|reserved)\\b", "^(?:sorry|unfortunately)\\b.*\\b(?:no longer|not|isn't|aren't|un)\\s?(?:available|free|possible|valid)\\b", "(?:this|that|your|the (?:selected|chosen)) [\\p{L} ]{2,40} (?:is|are) (?:no longer|not) (?:available|free|on sale)\\b", "fully booked\\b",
  "(?:card|payment|transaction) (?:was |has been |is )?(?:declined|refused|rejected)", "(?:ist|sind|wurde) (?:\\p{L}+ ){0,3}?(?:bereits|schon|gerade|nicht mehr|soeben) (?:vergeben|belegt|gebucht|verfügbar|frei)", "n.est plus disponible|vient d.être (?:pris|réservé)", "ya no está disponible|acaba de ser reservad[oa]", "non è più disponibile", "niet meer beschikbaar|al bezet", "já não está disponível|não está mais disponível",
  "etwas ist schief", "ein fehler ist|ist ein fehler", "ist (?:ungültig|erforderlich)", "konnte nicht", "une erreur (?:est survenue|s.est produite)", "n.est pas valide", "ha ocurrido un error|algo (?:ha salido|salió) mal", "no es válid[oa]", "si è verificato un errore|qualcosa è andato storto", "non è valid[oa]", "er (?:ging|is) iets (?:mis|fout)", "is ongeldig", "ocorreu um erro|algo deu errado", "não é válid[oa]",
].join('|'), 'iu');
const LONGEST = 140; // a line longer than that is text about something, not a message

// A box with one of these is waiting for an answer.
const ANSWERS = /^(?:cancel|no|dont save|retry|abort|replace|skip|abbrechen|nein|nicht speichern|annuler|non|cancelar|annulla|annuleren|nee)$/;
const OWNS_UP = /\b(?:error|wrong|fail\w*|could(?: not|n't)|couldn't|did(?: not|n't)|not (?:saved|sent|yet)|asks?|asking|question|invalid|but|dialog|box)\b/i;

/** Whether a command begins something that may be turned down. */
function commits(cmd) {
  if (cmd.op === 'key') return cmd.combos.some((c) => /^(?:ctrl\+)?enter$|^alt\+s$/.test(c.join('+')));
  if (cmd.op === 'type') return /\n$/.test(cmd.text);
  return ['click', 'double', 'press', 'menu'].includes(cmd.op) && COMMITS.test(cmd.label || cmd.names?.join(' ') || '');
}

/** What it is called when it saves or sends something, or ''. */
function lasts(cmd) {
  const name = ['click', 'double', 'press'].includes(cmd.op) ? cmd.label || cmd.names?.[0] || '' : '';
  return LASTS.test(name) ? name : '';
}

/** The first line in which a page or program says that it did not work, or ''. @param own what was typed there, which is no message */
function complaint(text, own = '') {
  const mine = own.toLowerCase();
  return (text || '').split('\n').map((l) => l.trim()).find((l) => l && l.length <= LONGEST && FAILED.test(l.replace(/[‘’]/g, "'")) && !mine.includes(l.toLowerCase())) || '';
}

/** The buttons of a box that waits for an answer, or []. @param another a window that was not in front before: a small one is a box itself */
function asking(items, another = false) {
  const top = items.filter((r) => r.front && r.name), box = top.length ? top : another && items.length <= 12 ? items.filter((r) => r.name) : [];
  return box.some((r) => ANSWERS.test(plain(r.name))) ? box.filter((r) => r.type === 50000).slice(0, 5).map((r) => r.name) : [];
}

const CLOSES_MS = 2000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (ms, promise) => {
  let timer;
  return Promise.race([Promise.resolve(promise).catch(() => null), new Promise((r) => (timer = setTimeout(r, ms, null)))]).finally(() => clearTimeout(timer));
};

/** Whether he says himself that something is not as they wanted. */
const ownsUp = (words) => OWNS_UP.test(words.replace(/[‘’]/g, "'"));

/** @returns what speaks against saying `words`, as a sentence, or '' */
async function look(agent, words, { was = '', gone = false } = {}) {
  if (ownsUp(words)) return '';
  const id = agent.input.foreground(), w = agent.front() || {};
  if (!id || appOf(w) === 'terminal') return '';
  const read = () => Promise.all([within(900, agent.uia.outline?.(id, { patience: 700 })), within(900, agent.uia.text?.(id, { page: isBrowser(w) }))]);
  const open = (l) => asking(l?.items || [], !!was && String(id) !== was);
  let [list, text] = await read(), buttons = open(list);
  // A print or save box stays there for a moment after its button was pressed. Only one that will not go waits for an answer.
  for (const p = agent.pressed; buttons.length && p?.hit?.name && buttons.includes(p.hit.name) && Date.now() - p.at < CLOSES_MS && agent.input.foreground() === id; buttons = open(list)) {
    await sleep(150);
    [list, text] = await read();
  }
  if (buttons.length && agent.input.foreground() !== id) return gone ? '' : look(agent, words, { was, gone: true }); // it has closed, and something else is in front
  const said = (list?.notes || []).filter((n) => n.front || !text).map((n) => n.name).join('\n');
  if (buttons.length) return `a box is still open and waits for an answer (${[said.split('\n').find(Boolean), ...buttons].filter(Boolean).join(' | ').slice(0, 200)})`;
  const line = complaint(`${said}\n${typeof text === 'string' ? text : ''}`, agent.typed + (agent.lastTyped || ''));
  return line && `the window says “${line}”`;
}

module.exports = { lasts, ownsUp, look, complaint, asking, commits };
