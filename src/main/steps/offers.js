'use strict';
// More boxes that anybody would wave off, for way.js: a tour of what is new, something that could be turned on, news from time
// to time. Turning them down leaves everything as it was. They are told by the two buttons and by what the box says, and a box
// that has to do with what the user is after, or with anything that they may miss later, is left to the model.
const LATER = '(?:no thanks|no thank you|not now|maybe later|later|remind me later|nicht jetzt|spater|plus tard|pas maintenant|ahora no|mas tarde|non ora|niet nu|agora nao)';
// Saying "not now" to these may cost them something or stop the job.
const WEIGHTY = /\b(?:sav(?:e|es|ed|ing)|back(?:ed)? ?up|encrypt\w*|protect\w*|secur\w*|recover\w*|password\w*|verif\w*|two.?(?:step|factor)|2.?step|location|camera|microphone|permissions?|required?|needs?|needed|must|to continue|los[et]|lost|expir\w*|pay\w*|trial|delet\w*|licen[sc]e\w*|terms)\b/i;
// Safety, access and money are theirs to turn down in every language whose buttons are known here. Beginnings of words, without accents.
const THEIRS = new RegExp(`(?:^|[^a-z])(?:${[
  'risk|at stake|firewall|virus|anti-?virus|malware|spyware|threat|attack|hack|phish|defender|safe|prevent|pass-?keys?|pin(?![a-z])|fingerprint|face id|biometr|authent|auth(?![a-z])|find my|parent|child|emergency|renew|subscri|billing|charge|warn|critical|privacy|sign-?ins?|log-?ins?',
  'sicher|schutz|geschutz|gefahr|risiko|bedroh|kennwort|passwor|bestatig|zwei|standort|kamera|mikrofon|berechtig|abo(?![a-z])|abonn|kosten|verlier|verlor|verlust|losch|gelosch|konto|zahl|fingerabdruck|warn|notfall|kinder',
  'secur|proteg|protec|sauvegard|mot de passe|mots de passe|double|deux|verif|position|localis|appareil photo|autoris|abonn|paie|payer|perd|supprim|compte|menace|risque|empreinte|urgence|enfant',
  'segur|contrasen|dos pasos|autent|ubicac|microfon|permis|suscri|pago|pagar|elimin|cuenta|amenaza|riesgo|copia|huella|menor|perder',
  'sicurez|protez|autoriz|abbonam|due passaggi|due fattori|posizion|fotocamera|impront|minacc|rischi|salvat',
  'veilig|beveilig|bescherm|back-?up|wachtwoord|twee(?!t)|locatie|toestem|betal|verlie|verwijder|bedreig|vingerafdruk|risico',
  'senha|duas etapas|dois fatores|localiza|camera|permiss|assinat|excluir|conta(?!ct)|ameac|risco|impressao|perca',
].join('|')})`);
const weighty = (text) => WEIGHTY.test(text) || THEIRS.test(text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
const COMMON = new Set(['with', 'from', 'this', 'that', 'your', 'have', 'here', 'more', 'take', 'time', 'then', 'them', 'they', 'what', 'when', 'will', 'into', 'about', 'every', 'show', 'open', 'make', 'some', 'want', 'like', 'short', 'please', 'would', 'should', 'could']);

const wordsOf = (text) => new Set((text.toLowerCase().match(/\p{L}{4,}/gu) || []).filter((w) => !COMMON.has(w)).map((w) => w.replace(/(?:ing|ed|es|s)$/, '')));

/** What the box itself says, or '' when nothing lies on top of the window. */
function boxSays(list) {
  if (!(list?.items || []).some((r) => r.front)) return '';
  return [...(list.headings || []), ...(list.notes || [])].filter((n) => n.front && n.name).map((n) => n.name).join(' ').trim();
}

/**
 * Whether it is a small box of its own that has nothing to do with the request.
 * @param title of the window: that both name the program they are in says nothing  @param about what it has to be about, if that matters
 */
function apart(list, wish, title = '', about = null) {
  const says = boxSays(list), here = (list?.items || []).filter((r) => r.front && r.name);
  if (!says || says.length > 300 || here.length > 5 || weighty(says) || (about && !about.test(says))) return false;
  const wanted = wordsOf(wish || ''), known = wordsOf(title);
  return ![...wordsOf(says)].some((w) => wanted.has(w) && !known.has(w));
}

module.exports = [
  {
    what: 'the offer of a tour',
    no: new RegExp(`^(?:${LATER}|(?:skip|dismiss)(?: (?:the )?(?:tour|introduction|intro|tutorial))?(?: for now)?|uberspringen|passer|omitir|saltar|salta|overslaan|pular)$`),
    beside: /^(?:(?:start|take|begin|see|watch) (?:the |a |our )?(?:quick |short |guided |product )?(?:tour|tutorial|introduction|intro|demo)|show me(?: around| how| more)?|give me a tour|(?:tour|rundgang) starten|commencer la visite|iniciar (?:el )?(?:tour|recorrido)|inizia il tour|rondleiding starten)$/,
    asked: /\btours?\b|\btutorials?\b|\bintro(?:duction)?\b|\bdemos?\b|\bwhat.?s new\b|\bshow me (?:how|around)\b/i,
    fits: apart,
  },
  {
    what: 'the offer to turn something on',
    no: new RegExp(`^${LATER}$`),
    beside: /^(?:turn (?:it |this )?on(?: now)?|try it(?: now| out)?|enable|activate|einschalten|aktivieren|activer|activar|attiva|inschakelen|ativar)$/,
    asked: /\bturn(?:s|ed|ing)?\b|\bswitch|\benabl|\bactivat|\bset(?:ting)?s?.?up\b|\ballow|\btry\b/i,
    fits: apart,
  },
  {
    what: 'the offer to keep an eye on it',
    no: new RegExp(`^${LATER}$`),
    beside: /^(?:track (?:the |these )?(?:prices?|flights?|this)|(?:get|turn on|set up) (?:price |e?mail )?alerts?|notify me|watch (?:the )?prices?)$/,
    asked: /\btrack|\balert|\bwatch|\bnotif|\btell me when\b|\bfalls?\b|\bdrops?\b/i,
    fits: (list) => boxSays(list).length < 300 && !weighty(boxSays(list)),
  },
  {
    what: 'the offer of news',
    no: new RegExp(`^${LATER}$`),
    beside: /^(?:allow|yes(?: please)?|enable|turn on|keep me posted|sign me up|ok(?:ay)?)$/,
    asked: /\bnews|\bnotif|\bsubscri|\bupdates?\b/i,
    fits: (list, wish, title) => apart(list, wish, title, /\bstay (?:up to date|informed|in the loop)\b|\b(?:news|offers|updates|tips) from time to time\b|\b(?:latest|our) (?:news|offers|deals)\b|\bnewsletter\b/i),
  },
];
