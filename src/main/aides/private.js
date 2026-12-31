'use strict';
// What of a text should not simply go to another company: keys and passwords never do, personal details only after a question.
// It works by patterns on this PC and does not find everything; the user reads each prompt before it is sent in any case.
const { hide } = require('../code/hidden');
const { isCard, isIban } = require('../memory/secrets');

/** What stands behind a “=” in code that works with keys, and is none. */
const CODE = /^[a-z_$][\w$]*(?:\.[a-z_$][\w$]*)+$|[()[\]{}<>]|^(?:process\.|os\.|env\.|config\.|req\.|this\.|self\.|response\.)|^(?:null|none|true|false|undefined|string|str|await|new)\b/i;
// The blanks are counted, or thousands of them in a row would keep Bob busy for minutes.
const KEYS = [
  ['a key', /\b(?:sk|pk|rk)[-_](?:proj-|ant-|live_|test_)?[\w-]{16,}\b/g], ['a key', /\b(?:gh[opsur]|github_pat|glpat|npm|xox[abeprs]|hf|AIza|A[KS]IA|ya29)[-_.]?[\w-]{14,}\b/g], ['a key', /\bSG\.[\w-]{16,}\.[\w-]{16,}/g],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[^]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  ['a sign-in token', /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{5,}\b/g],
  ['a password', /(?<=\b(?:password|passwort|passwd|pwd|passcode|api[_ -]?key|secret|token)["']?\s{0,9}[:=]\s{0,9}["']?)(?!\s)[^\s"',;]{4,}/gi, (s) => !CODE.test(s)],
  ['a password', /(?<=\b[A-Z][A-Z0-9_]*(?:KEY|SECRET|TOKEN)["']?\s{0,9}[:=]\s{0,9}["']?)(?!\s)[^\s"',;]{8,}/g, (s) => !CODE.test(s) && (/\d/.test(s) || /[a-z][A-Z]{2}/.test(s)) && /[a-z]/i.test(s)],
  ['a password', /(?<=\b[A-Z][A-Z0-9_]*(?:PASSWORD|PASSWD|PWD)["']?\s{0,9}[:=]\s{0,9}["']?)(?!\s)[^\s"',;]{4,}/g, (s) => !CODE.test(s)],
  ['a PIN', /(?<=\bpin(?: code)?\s{0,9}(?:is|was|:|=)\s{0,9})\d{4,8}\b/gi],
  // “The password is rejected” names none; “the password is hunter22” does.
  ['a password', /(?<=\b(?:password|passwort|passwd|passcode|api[_ -]?key|secret|token)\s{1,9}(?:is|was|ist|lautet)\s{0,9}:?\s{0,9}["'“]?)[^\s"'”,;]{4,}/gi, (s) => !/^[a-z\d]+-[a-z]+$/.test(s.replace(/[.!?]+$/, '')) && /\d|[a-z][A-Z]|[!#$%&*@^]/.test(s.replace(/[.!?]+$/, ''))],
  ['a password in an address', /(?<=\b[a-z][\w+.-]*:\/\/[^\s:/@]+:)[^\s@/]+(?=@)/gi],
];
const luhn = (s) => { let sum = 0; [...s.replace(/\D/g, '')].reverse().forEach((c, i) => { let n = Number(c); if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2; sum += n; }); return sum % 10 === 0; };
const PERSONAL = [
  ['card', 'card numbers', /\b(?:\d[ -]?){12,18}\d\b/g, luhn],
  ['iban', 'bank account numbers', /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){3,7}(?: ?[A-Z\d]{1,3})?\b/g],
  ['ssn', 'social security numbers', /\b\d{3}-\d{2}-\d{4}\b/g],
  ['mail', 'email addresses', /(?<![\w.+-])[\w.+-]{1,80}@[\w-]{1,80}(?:\.[\w-]{1,80})+\b/g, (s) => !/@(?:example|test)\.|^(?:info|support|hello|contact|noreply|no-reply)@/i.test(s)],
  ['phone', 'phone numbers', /(?<![\w.,-])(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,5}\)|\d{2,5})(?:[ .-]\d{2,5}){2,4}(?![\w-]|[.,]\d)/g, (s) => { const n = s.replace(/\D/g, '').length; return n >= 9 && n <= 15 && !/^(?:19|20)\d\d[-. ]\d\d?[-. ]\d\d?/.test(s); }],
  ['address', 'a street address', /\b\d{1,5}[a-z]? (?:[A-Z][\w'’]+ ){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Way)\b\.?|\b[A-ZÄÖÜ][\wäöüß-]*(?:straße|strasse|weg|platz|gasse) \d{1,4}[a-z]?\b/g],
  ['birth', 'a date of birth', /\b(?:born(?: on)?|date of birth|dob|birthday)\b:?\s*(?:is |on )?\d{1,4}[-./ ]\w{1,9}[-./ ,]+\d{2,4}/gi],
  ['health', 'something about somebody’s health', /\b(?:diagnosed with|my (?:diagnosis|medication|therapist)|hiv|chemotherapy|antidepressants?|patient (?:name|id))\b/gi],
];
const all = (re, text, ok = () => true) => [...new Set([...String(text).matchAll(re)].map((m) => m[0]).filter(ok))];

/** @returns { text: without keys, keys: [kinds], personal: [{ key, name, found: [the words] }] } */
function look(text) {
  let out = String(text || '');
  const keys = [];
  for (const [name, re, ok = () => true] of KEYS) out = out.replace(re, (hit) => (/^\[removed\]?/.test(hit) || !ok(hit) ? hit : (keys.push(name), '[removed]')));
  const personal = PERSONAL.map(([key, name, re, ok]) => ({ key, name, found: all(re, out, ok) })).filter((p) => p.found.length);
  return { text: out, keys: [...new Set(keys)], personal };
}

// As cards are written, and not every long number: figures of a table and times in the name of a file are none.
const CARD = /(?<![\w.,])(?:[3-6]\d{3}|2[2-7]\d{2})(?:([ -]?)\d{4}\1\d{4}\1\d{4}|([ -]?)\d{6}\2\d{4,5})(?![\d]|[.,]\d)/g, ACCOUNT = /\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,3})?\b/g;
/**
 * What nobody has to know to work with a text, taken out without a question: keys, passwords, cards and accounts.
 * @param told what they have said themselves: a password that they want on a poster is meant to be read there
 */
function bare(text, told = '') {
  const was = String(text ?? ''), out = look(hide(was)).text.replace(CARD, (s) => (isCard(s) ? '[card number left out]' : s)).replace(ACCOUNT, (s) => (isIban(s) ? '[account number left out]' : s));
  if (out === was || !told) return out;
  const gone = was.split(/[\s"'`,;<>]+/).filter((w) => w.length > 3 && !out.includes(w));
  return gone.length && gone.every((w) => told.includes(w)) ? was : out;
}

/** Puts something general in the place of each personal detail, so that the text still makes sense. */
function mask(text, personal) {
  const WORD = { card: 'CARD NUMBER', iban: 'ACCOUNT NUMBER', ssn: 'ID NUMBER', mail: 'EMAIL', phone: 'PHONE', address: 'ADDRESS', birth: 'DATE OF BIRTH', health: 'HEALTH DETAIL' };
  let out = String(text);
  for (const p of personal) p.found.forEach((hit, i) => { out = out.split(hit).join(`<${WORD[p.key]}${p.found.length > 1 ? ` ${i + 1}` : ''}>`); });
  return out;
}

const list = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
/** The question before they go along; yes means that they may. */
const question = (personal, to) => `The text has ${list(personal.map((p) => p.name))} in it. May ${personal.length > 1 || personal[0]?.found.length > 1 ? 'they' : 'that'} go into the prompt for ${to}? If not, I leave ${personal.length > 1 || personal[0]?.found.length > 1 ? 'them' : 'it'} out.`;

module.exports = { look, bare, mask, question, list };
