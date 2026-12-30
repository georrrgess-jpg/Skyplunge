'use strict';
// What "About me" holds: these kinds of details, and fields that the person has
// named (`own:Emergency contact`). The model always sees the same dictionary,
// regardless of which entries there are; it never learns of the named ones.
const { blockedReason, privateNumber, HIDDEN } = require('./security');
const { isSecret } = require('../memory/secrets');

const labels = Object.freeze({
  fullName: 'Full name', firstName: 'First name', middleName: 'Middle name', lastName: 'Last name',
  preferredName: 'Preferred name', email: 'Email', phone: 'Phone', mobile: 'Mobile phone',
  street: 'Street address', unit: 'Apartment or unit', city: 'City', region: 'State or province',
  postalCode: 'Postal code', country: 'Country', company: 'Company', jobTitle: 'Job title', birthDate: 'Date of birth',
});
const hints = {
  phone: 'With the area code and dashes or spaces, like 202-555-0112.',
  mobile: 'With the area code and dashes or spaces, like 202-555-0112.',
  street: 'Only the street. City and postal code have boxes of their own.',
  birthDate: 'Year, month and day, like 1990-04-23. I turn it round where a form asks for that.',
};
const maximum = 120;
const refusal = 'ID, card and account numbers and passwords don’t belong here. Type those into the form yourself.';
/** The key of a field that the person has named, or '' where a name asks for something that is never kept. */
const OWN = 'own:';
function own(name) {
  const s = typeof name === 'string' ? name.replace(/\s*[:*?]+\s*$/, '').replace(/\s+/g, ' ').trim().normalize('NFC') : '';
  if (!/^\p{L}[\p{L}\p{M} '’&/-]{0,38}[\p{L}\p{M}]$/u.test(s) || s.split(' ').length > 6 || blockedReason(s) || isSecret(s)) return '';
  return OWN + s;
}
const isOwn = (key) => typeof key === 'string' && key.startsWith(OWN) && own(key.slice(OWN.length)) === key;
/** A name of their own that was taken once and asks for something that is not kept any more. It must not lock up the rest. */
const retired = (key) => typeof key === 'string' && key.startsWith(OWN) && !!blockedReason(key.slice(OWN.length));
const titleOf = (key) => isOwn(key) ? key.slice(OWN.length) : labels[key] || '';
// A date as forms ask for it. Only for a box, or under a name of its own: a number that long is refused otherwise.
const DATE = /^(?:(?:0?[1-9]|[12]\d|3[01])([/.-])(?:0?[1-9]|[12]\d|3[01])\1(?:19|20)\d\d|(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))$/;
const PHONE = /^(?:(?:\+?1[ .-]?)?(?:\([2-9]\d\d\)[ .-]?|[2-9]\d\d[ .-])[2-9]\d\d[ .-]\d{4}|\+[1-9]\d{0,2}[ .-]\d{1,5}(?:[ .-]\d{2,5}){1,3})$/;
function checked(key, raw) {
  if (typeof key !== 'string' || !(Object.hasOwn(labels, key) || isOwn(key)) || typeof raw !== 'string' || raw.length > maximum ||
      HIDDEN.test(raw)) throw new Error(refusal);
  if (isOwn(key) && DATE.test(raw.trim())) return raw.trim();
  const s = raw.trim().normalize('NFC'), plain = s.normalize('NFKC'), digits = plain.replace(/\D/g, '');
  if (!s || plain.length > maximum || isSecret(plain) || /\p{N}/u.test(s.replace(/\d/g, '')) ||
      /\b(?:password\w*|passwd|pass[ -]?(?:code|phrase|key|word)|secret\w*|token|(?:api|access|private|recovery|backup|security|seed) (?:key|code|phrase|answer)|pin|ssn|passport|card|account|routing|iban|bank|tax id|social security|national insurance|cvv|cvc|otp|pwd|id (?:no|number)|bearer)\b/i.test(plain) ||
      /\b(?:gh[pousr]_|sk-|pk-|AKIA|AIza|xox[baprs]-|eyJ|bearer\s|[a-z]{1,4}[- ]?\d{6,}|[a-z]{2}\d{2} ?[a-z]{4} ?\d)/i.test(plain) ||
      /\b[A-Z]{2}(?:[ .-]*\d){6}[ .-]*[A-Z]\b/i.test(plain) || /^(?:id|acct|ssn|pin|pwd|pw|otp|api|cvv|cvc)[ #.-]*\d/i.test(plain) ||
      digits.length > 12 || /[^\p{L}\p{M}\d .,'‘’\-‐‑&+()#@_]/u.test(s)) throw new Error(refusal);
  let fits;
  switch (key) {
    case 'phone': case 'mobile':
      // A bare run of digits could be an account, an ID or a routing number.
      fits = PHONE.test(s) && digits.length >= 10;
      break;
    case 'postalCode':
      fits = /^(?:\d{5}(?:-\d{4})?|\d{6}|[A-Z]\d[A-Z] ?\d[A-Z]\d|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}|\d{4} ?[A-Z]{2})$/i.test(s);
      break;
    case 'email':
      fits = /^[\p{L}\d_+.-]+@(?:[\p{L}\d-]+\.)+\p{L}{2,}$/u.test(s) && !s.includes('..') && digits.length < 7;
      break;
    case 'birthDate': {
      const date = new Date(s + 'T00:00:00Z');
      fits = /^\d{4}-\d\d-\d\d$/.test(s) && date >= new Date('1900-01-01') && date <= new Date() && date.toISOString().slice(0, 10) === s;
      break;
    }
    case 'street': case 'unit': case 'company': case 'jobTitle':
      fits = !/[@_+]/.test(s) && digits.length <= (key === 'street' ? 6 : 4) && !(digits.length && privateNumber(plain)) &&
        (key === 'unit' ? /^[\p{L}\p{M}\d #.'’\-]+$/u.test(s) : /\p{L}/u.test(s)) &&
        !/(?:\p{L}\d|\d\p{L}){2}|\p{L}{3,}\d|\d{5,}\p{L}|^\p{L}{1,2}[.-]?\d{4,}$/u.test(s) &&
        !(digits.length && /^[\d.\- #]+$/.test(s) && !/^#?\d{1,4}$/.test(s));
      break;
    default:
      if (isOwn(key)) {
        // A name with a number to call is one answer: "Marta Vale, 202-555-0112".
        const call = /(?:^|[ ,]+)(\+?[\d(][\d() .-]{8,}\d)$/.exec(s), tail = call && PHONE.test(call[1]) && call[1].replace(/\D/g, '').length >= 10 ? call[0] : '';
        const rest = s.slice(0, s.length - tail.length), many = rest.replace(/\D/g, '').length;
        fits = tail && !rest ? true : /^[\p{L}\d_+.-]+@(?:[\p{L}\d-]+\.)+\p{L}{2,}$/u.test(rest) ? digits.length < 7 && !rest.includes('..') :
          /^[\p{L}\p{M}\d .,'‘’&()\-‐‑]+$/u.test(rest) && many <= 4 && !(many && privateNumber(rest)) && !/\p{L}{3,}\d/u.test(rest);
        break;
      }
      fits = /^[\p{L}\p{M} .,'‘’\-‐‑]+$/u.test(s) && /\p{L}/u.test(s);
  }
  if (!fits) throw new Error(hints[key] || 'I can’t use that as ' + titleOf(key).toLowerCase() + '. ' + refusal);
  return s;
}

// OCR can join a caption to an answer. Allow whole captions, with at most two
// familiar qualifiers. Never strip a suspect suffix and send what is left.
const qualifier = new Set(('your applicant personal primary main preferred legal registered given family first middle last full home work ' +
  'business office current permanent mailing postal correspondence delivery residential local daytime evening other alternate alternative best direct').split(' '));
const captions = new Set([
  'address', 'address for correspondence', 'address line', 'street', 'street address', 'building name', 'unit', 'apartment', 'suite',
  'locality', 'town', 'city', 'county', 'district', 'region', 'province', 'state', 'country', 'postcode', 'postal code', 'zip code',
  'residence', 'location', 'place of residence', 'place of employment', 'location of residence', 'name', 'names', 'surname', 'forename',
  'title', 'occupation', 'job', 'job title', 'employer', 'company', 'organization', 'organisation', 'position', 'role', 'department',
  'contact', 'contact person', 'contact number', 'contact details', 'contact information', 'means of contact', 'method of contact',
  'how can we reach you', 'how can we contact you', 'where can we reach you', 'number to reach you', 'email', 'email address',
  'mail', 'telephone', 'telephone number', 'phone', 'phone number', 'tel', 'cell', 'mobile', 'mobile number', 'date of birth',
]);
const normal = (s) => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function safeLabel(label, values = []) {
  if (typeof label !== 'string' || !/^[A-Za-z][A-Za-z -]{1,53}[A-Za-z](?:[:?*])?$/.test(label) ||
      blockedReason(label) || /[- ]{2}/.test(label)) return '';
  const text = normal(label), words = text.split(' ');
  for (let n = 0; !captions.has(words.join(' ')); n++) {
    if (n === 2 || !qualifier.has(words.shift())) return '';
  }
  if (values.some((value) => {
    const answer = normal(value);
    return answer && (' ' + text + ' ').includes(' ' + answer + ' ');
  })) return '';
  return text;
}

module.exports = { labels, hints, maximum, checked, safeLabel, own, isOwn, retired, titleOf };
