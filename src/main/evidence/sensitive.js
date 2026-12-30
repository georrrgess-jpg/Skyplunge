'use strict';
// What stays on this PC when a table or a document goes to OpenAI or into a letter. A heading can say it
// before a single value does, so headings are judged by their whole wording and values by what they look like.
const { isSecret, blot } = require('../memory/secrets');

// Letters that do not come apart into a plain one and a mark.
const FOLD = { ß: 'ss', ł: 'l', ø: 'o', đ: 'd', æ: 'ae', œ: 'oe', ı: 'i', ð: 'd', þ: 'th' };
/** "applicantSSN", "Card #" and "Sécurité sociale" as plain small words. */
const words = (s) => s.replace(/[ßłøđæœıðþ]/giu, (c) => FOLD[c.toLowerCase()] || c).normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/#/g, ' number ')
  .replace(/[^a-z\d]+/gi, ' ').trim().toLowerCase();

// The heading has to be about this and nothing else: "Credit card fee" and "Patients per day" are ordinary figures.
const WHOSE = '(?:the|your|my|applicant|customer|client|employee|member|patient|person|personal|owner|holder|primary|secondary|main|current|full)(?: s)?';
const PART = '(?:of|number|no|nr|num|code|id|value|full|last|digits|1|2|4)';
const DETAIL = '(?:of|patient|name|date|code|number|no|id|notes?|details|description|list|history|yyyy|mm|dd|1|2)';
const heading = (whose, core, part) => new RegExp(`^(?:${whose} )*(?:${core.join('|')})(?: ${part})*$`);
const CODES = heading(WHOSE, [
  'ssn', 's s n', 'ss', 'itin', 'social (?:security|insurance)', 'soc(?:ial)? sec', '(?:credit|debit|bank|payment) card', 'card (?:number|no)', 'iban', 'clabe', 'bank account',
  'passport', 'nino', 'national (?:id|insurance|identity)', 'identity card', 'medicare', 'medical record (?:number|no)', 'mrn', 'aadhaa?r', 'nric', 'ppsn', 'pesel', 'curp', 'cpf', 'dni', 'nif',
  'steuer(?:nummer| id)', 'steueridentifikationsnummer', 'sozialversicherungsnummer', 'kreditkarten?(?:nummer)?', 'kontonummer', 'reisepass(?:nummer)?', 'personalausweis(?:nummer)?', 'passwort', 'kennwort',
  'mot de passe', '(?:numero de )?securite sociale', '(?:numero de )?passeport', '(?:numero de )?carte (?:bancaire|de credit)', 'contrasena', '(?:numero de )?tarjeta(?: de (?:credito|debito))?', '(?:numero de )?pasaporte',
  '(?:numero de )?seguridad social', 'codice fiscale', 'carta di credito', 'passaporto', 'cartao de credito', 'passaporte', 'senha', 'wachtwoord', 'burgerservicenummer', 'bsn', 'rekeningnummer', 'personnummer',
], PART);
const PERSON = heading(WHOSE, [
  'dob', 'd o b', 'date of birth', 'birth ?date', 'birth ?day', 'place of birth', 'birth ?place', 'patients? names?', 'patient(?: (?:id|number|no))?', '(?:home|residential|private) (?:address|street|phone|telephone)',
  '(?:mother s )?maiden name', 'geburts(?:datum|tag|ort)', 'date de naissance', 'fecha de nacimiento', 'data di nascita', 'data de nascimento', 'geboortedatum',
], DETAIL);
const HEALTH = heading(WHOSE, [
  '(?:(?:medical|clinical|health) )?diagnos(?:is|es|e|tico)', 'medical (?:condition|history|record|note)s?', 'health conditions?', 'medications?', 'prescriptions?', 'allerg(?:y|ies)', 'disabilit(?:y|ies)',
  'blood (?:type|group)', 'hiv(?: status)?', 'pregnan(?:t|cy)', 'mental health',
], DETAIL);
const BELIEF = heading(WHOSE, [
  'religion', 'religious affiliation', 'political (?:party|affiliation|views?)', 'race ethnicity', 'ethnicity', 'ethnic (?:origin|group)', 'sexual orientation', 'gender identity', 'immigration status',
  'criminal (?:record|history)', 'union membership',
], DETAIL);

// A label, a column separator and a line break can stand in for the colon
// in "PIN: …". Check both the original text and its table-shaped equivalents.
function secretText(s) {
  if (/[\p{Cf}\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s) || isSecret(s) || blot(s) !== s) return true;
  if (!/[\r\n\t|,;：]/.test(s)) return false;
  // 120, 45 and 1350 in three cells are no social security number, whatever they look like in a row.
  return isSecret(s.replace(/[\n\r\t|,;：]+/g, ': ')) || isSecret(s.replace(/[\s|,;：]+/g, ' '), { joined: true });
}
/** A heading over codes and numbers that open something. They are left out wherever a table is kept or read. */
function codeColumn(s) {
  // A tax amount can be five digits without being an ID.
  const sample = /\btax(?: amount| rate| total)?$/i.test(s) ? ': x' : ': 00000';
  return secretText(s) || isSecret(s + sample) || (s.length <= 80 && CODES.test(words(s)));
}
/** Why what stands under a heading does not leave this PC, for the user to read, or '' when it may. */
function heldBack(s) {
  if (codeColumn(s)) return 'a private number or code';
  const plain = s.length <= 80 ? words(s) : '';
  return PERSON.test(plain) ? 'personal details' : HEALTH.test(plain) ? 'health details' : BELIEF.test(plain) ? 'details about beliefs, origin or past' : '';
}
/** The same as yes or no. On this PC such a column can be read, sorted and counted like any other. */
const secretColumn = (s) => !!heldBack(s);
/** Whether a line such as "Date of birth: …" stands in a text. */
const secretLine = (s) => s.split(/[\r\n]+/).some((line) => {
  const label = /^[^:：]{2,60}(?=[:：]\s*\S)/.exec(line.slice(0, 80))?.[0];
  return !!label && secretColumn(label.trim());
});
module.exports = { secretText, secretColumn, codeColumn, heldBack, secretLine, words };
