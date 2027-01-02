'use strict';
// What Bob must not keep, and must not send along when he quotes from a document.

const PASS = "(?:pass ?(?:words?|codes?|phrases?|keys?)(?! manager)|(?<!\\b(?:i|to|you) )pin(?: codes?| numbers?)?|cvv|cvc|security (?:codes?|answers?|numbers?)|secret (?:codes?|answers?|keys?)|(?:recovery|backup|login|log-in|access|verification|alarm|door|safe|garage|gate|entry|entrance|building|locker|lock|sim) (?:codes?|phrases?|keys?)|(?:lock|locker|safe) combination|seed phrases?|private keys?|api keys?|(?:access )?tokens?|codes? (?:for|to|of) (?:the |my |our )?(?:alarm|door|safe|garage|gate|entry|entrance|building|locker|lock|sim))";
const SAID = new RegExp(`\\b${PASS}\\b[^.\\n]{0,40}?(?:\\bis\\b|\\bare\\b|\\bwas\\b|[:=])\\s*\\S`, 'i');
const SAID_BACK = new RegExp(`\\bis (?:my|our|the) (?:\\w+ ){0,3}${PASS}(?:\\b|$)`, 'i');
// "Bank password sunflower441", "PIN 4471": said without an "is". Only what looks like one: a word with figures in it, or four to eight figures.
const SAID_BARE = /\b(?:pass ?(?:word|code|phrase)|pin(?: (?:code|number))?|cvv|cvc|(?:alarm|safe|security|sim) code)\s+(?!(?:19|20)\d\d\b)(?:\d{4,8}(?![\p{L}\d./-])(?! (?:times|people|photos|pictures|files|euros|dollars|pounds|minutes|hours|days|pages))|(?=[\p{L}\d!#$%&*@_-]*\d)(?=[\d!#$%&*@_-]*\p{L}{2})[\p{L}\d!#$%&*@_-]{6,}(?!\.\p{L}))/iu;
// A pass phrase has several words, so all of them go, up to the end of the clause.
const LINE = new RegExp(`(\\b${PASS}\\b[^.\\n]{0,30}?(?:\\bis\\b|[:=])\\s*)(\\S{3,}?(?:[ \\t]+[^\\s,;]+?)*?)(?=\\s*(?:[,;\\n]|\\.(?:\\s|$)|$))`, 'gi');
// The last one is a sign-in token as sites hand it out: three runs of letters with dots between.
// Keys that only last for a while (ASIA…, xoxe-…) open just as much while they do.
const KEYS = /\b(?:(?:(?:sk|pk|rk)[-_]|ghp|gho|github_pat|glpat|xox[abeprs](?:\.xox[bp])?|AKIA|AIza)[-_A-Za-z0-9]{14,}|ASIA[0-9A-Z]{16}|eyJ[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,})\b/g;
// A key in a file of its own. One that was cut off before its end is no less of a key.
const PEM = /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----[^]*?(?:-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g;
const SOCIAL = /\b\d{3}-\d{2}-\d{4}\b/g;
// Nine digits in a row can be anything, so they need a word in front that says what they are.
const NAMED = /((?:ssn|(?<![a-z\d])(?:s\.s\.n\.?|itin|ss ?(?:no|nr|num|number|#)|soc(?:ial)?\.? sec(?:urity)?|social insurance|sin(?= ?[:#])))(?![a-z])[^\d\n]{0,20}?)(?:\d{3}[ -]?\d{2}[ -]?\d{4}|\d{3}[ -]\d{3}[ -]\d{3})(?!\d)/gi;
const SPACED = /(?<![\d.,+()/×-])(?<!\d )\d{3}[ \u00a0]\d{2}[ \u00a0]\d{4}(?![ .,/-]?\d)/g;
const OTHER = /(?:\b(?:tel|phone|telephone|telefon|mobile?|cell|handy|fax|call|dial|ring|text|sms|whatsapp|order|invoice|ref|reference|tracking|parcel|item|part|sku|serial|model|article|size|dimensions)\b[^\d\n]{0,12}|[$€£×*]\s?)$/i;
const UNIT = /^\s?(?:[×*%$€£]|(?:x|mm|cm|m|km|kg|g|lbs?|oz|ml|l|px|pcs|usd|eur|gbp)\b)/i;
const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
const LABELLED = /\b(?:(?:credit|debit) card(?: (?:number|no|nr))?\b[^\d\n]{0,20}?(?:\d[ -]?){11,18}\d|iban\b[^.\n]{0,12}?\b[A-Z]{2}\d{2} ?[A-Z0-9]{4})/i;
const PAPERS = /\b(?:passport|social security|national insurance|driver'?s? licen[cs]e|tax|bank account|account|routing|sort code)(?: (?:number|no|id|code))?\b[^.\n]{0,20}?\d{5,}/i;

/** Whether the last digit fits the others, as on every payment card. */
function isCard(s) {
  const digits = s.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits.at(-1 - i));
    if (i % 2 && (d *= 2) > 9) d -= 9;
    sum += d;
  }
  return digits.length >= 13 && !/^(\d)\1+$/.test(digits) && sum % 10 === 0;
}
function isIban(s) {
  const t = s.replace(/ /g, '');
  if (t.length < 15 || t.length > 34) return false;
  let left = 0;
  for (const c of t.slice(4) + t.slice(0, 4)) for (const d of String(parseInt(c, 36))) left = (left * 10 + Number(d)) % 97;
  return left === 1;
}

/**
 * Whether "123 45 6789" with nothing said about it is a social security number, and not a phone number, a size or
 * three figures of a table: only as such numbers are given out, and without the ones that look like a year or a round sum.
 */
function isSocial(s, at, all) {
  const [a, b, c] = s.split(/[ \u00a0]/);
  if (/^(?:0|666|9)/.test(a) || b === '00' || /^(?:19|20)|00$/.test(c)) return false;
  return !OTHER.test(all.slice(Math.max(0, at - 30), at)) && !UNIT.test(all.slice(at + s.length, at + s.length + 6));
}

/**
 * Something that opens a door or an account. It is never kept, whoever asks.
 * @param how { joined } cells of a table were put behind one another, so that figures side by side say nothing
 */
function isSecret(text, how) {
  const t = text.replace(/[‘’]/g, "'");
  return SAID.test(t) || SAID_BARE.test(t) || SAID_BACK.test(t) || PAPERS.test(t) || LABELLED.test(t) || !!t.match(PEM) || !!t.match(KEYS) || !!t.match(SOCIAL) || !!t.match(NAMED) ||
    (!how?.joined && [...t.matchAll(SPACED)].some((m) => isSocial(m[0], m.index, t))) || (t.match(CARD) || []).some(isCard) || (t.match(IBAN) || []).some(isIban);
}

/** The same text with secrets blotted out. */
const blot = (text) => text
  .replace(PEM, '[key left out]')
  .replace(CARD, (s) => (isCard(s) ? '[card number left out]' : s))
  .replace(IBAN, (s) => (isIban(s) ? '[account number left out]' : s))
  .replace(SOCIAL, '[number left out]')
  .replace(NAMED, '$1[number left out]')
  .replace(SPACED, (s, at, all) => (isSocial(s, at, all) ? '[number left out]' : s))
  .replace(KEYS, '[key left out]')
  .replace(LINE, '$1[left out]')
  .replace(new RegExp(SAID_BARE, 'giu'), (s) => `${s.replace(/\s+\S+$/, '')} [left out]`);

// Health, belief, politics, love, money troubles: kept only when they ask for it in so many words.
const DELICATE = /\b(?:diagnos\w+|depress\w+|anxiety|medicat\w+|medicines?|prescri\w+|pills?|pregnan\w+|miscarr\w+|hiv|aids|cancer|tumou?rs?|diabet\w+|epilep\w+|asthma|allerg\w+|adhd|autis\w+|bipolar|therap(?:y|ist)|psych\w+|rehab|addict\w*|alcoholic|disab\w+|disease|illness|surgery|religio\w+|muslim|islam\w*|christian|catholic|protestant|jew(?:ish)?|hindu|buddhist|atheis\w+|pray(?:ers?)?|gay|lesbian|bisexual|queer|trans(?:gender|sexual)?|sexual\w*|vote[ds]?|republican|democrat|conservative|socialist|union member|ethnic\w*|immigration|asylum|criminal|convict\w+|arrested|debts?|bankrupt\w*|divorc\w+|affair)\b/i;
const isDelicate = (text) => DELICATE.test(text);

// Not the secret itself but something about it: "the wifi password is on the fridge", "my PIN is wrong".
const ABOUT_IT = /\b(?:is|was|are) (?:on|in|under|behind|at|with|wrong|too|expired|needed|gone|old|new|weak|strong|stored|written|missing|due|not|still|being|blocked|the same|required|changed|going to)\b/i;
// The code of the gate or the front door is given to every guest and courier, and a note or a reminder is where people keep it
// for them. They may; he only does not remember it by himself, see isSecret.
const FOR_GUESTS = /\b(?:gate|front door|door|entry|entrance|building|garage|locker|lock) codes?\b|\bcodes? (?:for|to|of) (?:the |my |our )?(?:gate|front door|door|entry|entrance|building|garage|locker|lock)\b/gi;
/** Whether they have just said one: a little narrower than isSecret, as he answers it instead of passing on it. */
const tellsSecret = (said) => ((text) => isSecret(text) && !(ABOUT_IT.test(text) && blot(text.replace(/[‘’]/g, "'").replace(ABOUT_IT, ' ')) === text.replace(/[‘’]/g, "'").replace(ABOUT_IT, ' ')))(String(said).replace(FOR_GUESTS, 'number'));
/** For whoever writes something down for them: the reason as a sentence, or nothing. */
function refuseSecret(...texts) {
  if (texts.flat().some((t) => t && tellsSecret(String(t)))) throw Object.assign(new Error(NO_SECRETS), { code: 'secret', spoken: true });
}
const NO_SECRETS = 'I don’t keep passwords, PINs or card numbers. A password manager is the safe place for those.';

module.exports = { tellsSecret, refuseSecret, NO_SECRETS, isSecret, isDelicate, isCard, isIban, blot };
