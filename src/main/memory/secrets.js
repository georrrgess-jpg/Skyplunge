'use strict';
// What Bob must not keep, and must not send along when he quotes from a document.

const PASS = "(?:pass ?(?:words?|codes?|phrases?|keys?)(?! manager)|(?<!\\b(?:i|to|you) )pin(?: codes?| numbers?)?|cvv|cvc|security (?:codes?|answers?|numbers?)|secret (?:codes?|answers?|keys?)|(?:recovery|backup|login|log-in|access|verification|alarm|door|safe|garage|gate|entry|entrance|building|locker|lock|sim) (?:codes?|phrases?|keys?)|(?:lock|locker|safe) combination|seed phrases?|private keys?|api keys?|(?:access )?tokens?|codes? (?:for|to|of) (?:the |my |our )?(?:alarm|door|safe|garage|gate|entry|entrance|building|locker|lock|sim))";
const SAID = new RegExp(`\\b${PASS}\\b[^.\\n]{0,40}?(?:\\bis\\b|\\bare\\b|\\bwas\\b|[:=])\\s*\\S`, 'i');
const SAID_BACK = new RegExp(`\\bis (?:my|our|the) (?:\\w+ ){0,3}${PASS}(?:\\b|$)`, 'i');
// A pass phrase has several words, so all of them go, up to the end of the clause.
const LINE = new RegExp(`(\\b${PASS}\\b[^.\\n]{0,30}?(?:\\bis\\b|[:=])\\s*)(\\S{3,}?(?:[ \\t]+[^\\s,;]+?)*?)(?=\\s*(?:[,;\\n]|\\.(?:\\s|$)|$))`, 'gi');
// The last one is a sign-in token as sites hand it out: three runs of letters with dots between.
const KEYS = /\b(?:(?:sk|pk|rk|ghp|gho|github_pat|glpat|xox[abp]|AKIA|AIza)[-_A-Za-z0-9]{14,}|eyJ[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,}\.[-_A-Za-z0-9]{8,})\b/g;
const SOCIAL = /\b\d{3}-\d{2}-\d{4}\b/g;
const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;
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

/** Something that opens a door or an account. It is never kept, whoever asks. */
function isSecret(text) {
  const t = text.replace(/[‘’]/g, "'");
  return SAID.test(t) || SAID_BACK.test(t) || PAPERS.test(t) || !!t.match(KEYS) || !!t.match(SOCIAL) || (t.match(CARD) || []).some(isCard) || (t.match(IBAN) || []).some(isIban);
}

/** The same text with secrets blotted out. */
const blot = (text) => text
  .replace(CARD, (s) => (isCard(s) ? '[card number left out]' : s))
  .replace(IBAN, (s) => (isIban(s) ? '[account number left out]' : s))
  .replace(SOCIAL, '[number left out]')
  .replace(KEYS, '[key left out]')
  .replace(LINE, '$1[left out]');

// Health, belief, politics, love, money troubles: kept only when they ask for it in so many words.
const DELICATE = /\b(?:diagnos\w+|depress\w+|anxiety|medicat\w+|medicines?|prescri\w+|pills?|pregnan\w+|miscarr\w+|hiv|aids|cancer|tumou?rs?|diabet\w+|epilep\w+|asthma|allerg\w+|adhd|autis\w+|bipolar|therap(?:y|ist)|psych\w+|rehab|addict\w*|alcoholic|disab\w+|disease|illness|surgery|religio\w+|muslim|islam\w*|christian|catholic|protestant|jew(?:ish)?|hindu|buddhist|atheis\w+|pray(?:ers?)?|gay|lesbian|bisexual|queer|trans(?:gender|sexual)?|sexual\w*|vote[ds]?|republican|democrat|conservative|socialist|union member|ethnic\w*|immigration|asylum|criminal|convict\w+|arrested|debts?|bankrupt\w*|divorc\w+|affair)\b/i;
const isDelicate = (text) => DELICATE.test(text);

module.exports = { isSecret, isDelicate, isCard, isIban, blot };
