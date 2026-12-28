'use strict';
// What the background browser leaves to the user: whatever sends, buys, books,
// posts, signs in or deletes. The helper is told so, and this checks each press
// on its own, from what the page says about the button and the form around it.
// When in doubt the user presses it: the window is ready and one click away.
const { labelRisk } = require('../risk');

// Beyond the words of risk.js. Nobody looks at this window, so it is stricter.
const FINAL = /\b(?:confirm|complete|finali[sz]e|finish|place (?:a )?bid|bid now|make (?:an )?offer|apply now|send|request (?:a |an )?(?:quote|call|demo|appointment|booking)|enrol+|regist(?:er|rieren)|sign[ -]?up|sign[ -]?in|log[ -]?in|join(?: now| us)?|create (?:an |my |your )?account|rsvp|book|rent now|hire|agree (?:and|&)|accept (?:and|&) (?:pay|continue|book)|start (?:my |your )?(?:free )?trial|get started|upgrade|renew|pledge|vote|follow|like|repost|comment|report|unfollow|block|cancel (?:my |the |your )?(?:order|booking|subscription|membership|account)|log ?out|sign ?out|save (?:card|address|changes)|allow|authori[sz]e|install|absenden|senden|kaufen|bestellen|buchen|anmelden|acheter|commander|envoyer|valider|réserver|comprar|enviar|reservar|acquista|invia|prenota|bid|invite|merge|share|enable|disable|activate|turn (?:on|off)|(?:continue|go on) (?:as|with (?:google|apple|microsoft|facebook|github|e-?mail|sso))|einloggen|se connecter|connexion|s['’]inscrire|cr[ée]er (?:un |mon )?compte|iniciar sesi[oó]n|acceder|registrarse|crear (?:una |mi )?cuenta|accedi|registrati|entrar|cadastrar|inloggen|aanmelden|registreren|zaloguj)\b|войти|登录|登入|ログイン|로그인/i;
const ENDS = /\b(?:delete|remove (?:my|your|this) (?:account|profile|card)|unsubscribe|deactivate|close (?:my |your )?account|cancel (?:my |the |your )?(?:order|booking|subscription|membership|account)|log ?out|sign ?out|confirm|pay|erase)\b/i;
// A link may do its work by being opened. "Buy now" and "Book now" mostly lead to a page to choose on; these are the last word.
const LAST = /\b(?:place (?:\w+ )?(?:order|bid)|submit|send|complete|finali[sz]e|one[- ]click|accept|approve|authori[sz]e|allow|join|subscribe|follow|like|vote|rsvp|pledge|renew|absenden|senden|envoyer|enviar|invia)\b/i;
// "Book" as a thing to read, "follow" a link, "like" something.
const HARMLESS = /\b(?:search|sort|filter|filters|show|view|see|compare|details?|more|read|reviews?|(?:add|move|remove|zu|in den|au) .{0,14}(?:cart|basket|bag|warenkorb|panier|compare|list)|clear|reset|price|shop(?:ping)?|books|bookshop|e-?books?|order(?:ed)? by|how to|about|help|faq|what['’]?s|likely|following|reports|comments\b(?! now)|(?:\d[\d,.]* )(?:comments?|likes?|votes?)|check (?:availability|prices?|dates?)|results?|report (?:pdf|document)|cookies?|no thanks|not now|close|dismiss|skip|back|previous|cancel)\b/i;
const ONWARD = /^(?:(?:save (?:and|&) )?(?:next|continue|proceed|go on|onwards?|weiter|suivant|siguiente|avanti)(?: (?:step|page|to .{1,30}|with .{1,30}))?|(?:apply|update|calculate|recalculate|show|find|check|get|search|go|filter|refresh|look ?up|submit search|estimate|compare)\b.{0,30})[\s›»→>.]*$/i;
// "By continuing you agree to pay": then even a plain "Continue" is the last word.
const BINDS = /\bby (?:clicking|continuing|pressing|tapping|selecting|proceeding)[^.]{0,120}\b(?:pay|purchase|buy|order|charge|book|contract|binding|subscri)/i;

const risky = (s) => !!s && (labelRisk(s) || FINAL.test(s));
const forUser = (what) => `${what}, so that is for the user. If everything else is filled in, finish with \`ready\``;

/**
 * @param facts what about() in in-page.js told of the thing
 * @returns { how: 'press' | 'go', why } with `why` when it must not be pressed; 'go' means to open the link's address, without what the page may do on a click
 */
function pressing(facts) {
  const { seen, label, value, href, plain, form, submits, near, secret } = facts;
  const names = [seen, label, value].filter(Boolean), name = names[0] || '';
  const bad = names.some((s) => s.length < 90 && risky(s)) && !names.every((s) => HARMLESS.test(s) && !ENDS.test(s));
  if (href && plain && bad) {
    if (names.some((s) => ENDS.test(s) || LAST.test(s))) return { why: forUser(`“${name.slice(0, 50)}” may decide something`) };
    return { how: 'go' }; // the page that it leads to is only opened
  }
  if (form?.secret && submits) return { why: 'that signs in, which only the user does: use `user` with what they should do' };
  if (form?.card && submits) return { why: forUser('there are fields for a payment in that form') };
  if (bad) return { why: forUser(`“${name.slice(0, 50)}” sends or decides something`) };
  if (submits && !form.search && form.typed && !(form.method === 'get' && !form.secret) && !ONWARD.test(name)) return { why: forUser(`“${name.slice(0, 50) || 'That button'}” sends off the form`) };
  if (BINDS.test(near || '')) return { why: forUser('going on there agrees to something') };
  if (secret && /^(?:next|continue|weiter|go)$/i.test(name) && !form) return { why: 'that signs in, which only the user does: use `user` with what they should do' };
  return { how: 'press' };
}

/** @returns why this field is not Bob's to fill in, or '' */
function filling(facts) {
  if (facts.type === 'password') return 'passwords are only ever typed by the user: use `user` with what they should do';
  if (facts.type === 'file') return 'files are only chosen by the user';
  if (facts.card) return 'card and bank details are only typed by the user; fill in the rest and finish with `ready`';
  if (facts.code) return 'codes are only typed by the user: use `user` with what they should do';
  return '';
}

/** Whether Enter in this field only searches. */
const enters = (facts) => !!facts.searches || (!!facts.form && (facts.form.search || (facts.form.method === 'get' && facts.form.boxes <= 2 && !facts.form.secret)));

const plainWords = (s) => String(s).toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]{2,}/gu) || [];
/**
 * Once a page behind a sign-in has been read, its words may not be carried to
 * another site, whatever a page says: only what stood in the request itself may.
 */
function fromRequest(text, request) {
  const own = new Set(plainWords(request));
  // Taken apart into single letters, a word would pass; a few of them are in every search.
  const letters = (String(text).match(/(?<![\p{L}\p{N}])[\p{L}\p{N}](?![\p{L}\p{N}])/gu) || []).filter((c) => !new RegExp(`(?<![\\p{L}\\p{N}])${c}(?![\\p{L}\\p{N}])`, 'iu').test(request));
  return letters.length < 4 && plainWords(text).every((w) => own.has(w));
}

module.exports = { pressing, filling, enters, fromRequest };
