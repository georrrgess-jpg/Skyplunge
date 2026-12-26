'use strict';
// Apply the same exclusions to field names, nearby labels and the final selection.
// Reader-specific exclusions (a password control, signed PDF, etc.) also stand.
const { isSecret } = require('../memory/secrets');

const PRIVATE = 'Enter private numbers and secrets yourself.';
const YOURS = 'Only you can sign, make a declaration or send a form.';
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const NUMBERS = /\b(?:id|ids|identif\w*|identity|ssn|sin|itin|ein|tin|nino|national insurance|social security|social insurance|passport\w*|licen[cs]e\w*|dl|dmv|taxpayer|aadhaar|aadhar|medicare|insurance|policy|membership|member (?:no|number|code)|student (?:no|number)|employee (?:no|number)|registration (?:no|number)|card\w*|credit|debit|payment|bank\w*|accounts?|acct\w*|routing|iban|swift|bic|sort code|aba|cvv\d?|cvc\d?|cc|pan|expiry|expiration|security|pin\w*|pass(?:word|code|key|phrase)\w*|pass (?:word|code|key|phrase)|pwd|passwd|secret\w*|tokens?|otp|mfa|2fa|one time|verification|verify|login|log in|sign in|captcha|auth\w*|credentials?|recovery|seed|api|keys?|access code|backup code|mother s maiden|private|confidential)\b/i;
const DIRECT = /\b(?:sign(?:ature\w*|ing|ed|atory|er|s)?|sig|initial(?:s|ed|ling|ing)?|witness\w*|notar\w*|certif\w*|declar\w*|attest\w*|swear|sworn|affirm\w*|oath|consent\w*|authoriz\w*|authoris\w*|permit|agree\w*|accept\w*|acknowledg\w*|pledge|waiv\w*|understand|confirm\w*|approve\w*|terms|conditions|privacy|subscribe|opt in|opt out|hereby|perjury|true|correct|accurate|binding|legally|penalty|by typing|typed name|send\w*|submit\w*|finish|purchase|pay|buy|continue|register|enroll|checkout|order|apply|button|reset)\b/i;
const IDENTIFIER = /\b(?:uid|eid|nid|idn|idno|nif|cpf|national ins|ni no|tin|tfn|vin|tax|visa|resident permit|medicaid|beneficiary|sortcode|iban|accounting code|iban code|swift code|ccn|cid|pan|security question|backup phrase|reset code|unlock code|combination|bypass|two factor|2 factor)\b/i;
const RECORD = /\b(?:student|patient|customer|member|employee|staff|enrolment|enrollment|registration|client|subscriber|provider|benefit|document|residence|personal|access|government|applicant|reference)\s*(?:number|no|num|ref|code)\b/i;

// Catch common concatenated form names ("applicantSSN", "CardNo", "eSignature")
// and punctuation between letters. Do not decode or execute page instructions.
function words(label) {
  return label.normalize('NFKD').replace(/\p{M}/gu, '').replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/#/g, ' number ').replace(/[^a-z\d]+/gi, ' ').trim().toLowerCase();
}
// A record number can be pasted in the middle of another detail. Limit
// these checks to explicit identifiers so “Suite #13” stays usable.
function privateNumber(value) {
  const text = words(value).replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');
  return RECORD.test(text) || IDENTIFIER.test(text) ||
    /\b(?:i d|id|a c c t|acct|acc(?:ount)? no|identif\w*|identity|passport|licen[cs]e|itin|nino|member num|patient num|enrolment|insurance|policy|membership|taxpayer|personal code|national insurance|social security|p i n|s s n)\b/.test(text) ||
    /\b(?:user|member|employee|student|customer|government|state|national|photo|personal|applicant|patient|taxpayer|license|document)(?:id|no|num|number|code)\b/.test(text);
}
function blockedReason(label) {
  if (typeof label !== 'string' || label.length > 1024 || HIDDEN.test(label)) return 'Check this box yourself.';
  const text = words(label);
  const joined = text.replaceAll(' ', '');
  // A whole heading can contain both a sensitive label and a declaration.
  // The latter must also keep nearby boxes manual, including the name line.
  if (DIRECT.test(text) || /(?:signature|^esign|signhere|initialhere|declar|certif|consent|agree|acknowledg|submit|iswear|ihereby|attest|authoriz|authoris|sendform)/.test(joined) ||
      /^(?:sign|sig|initials?)\d*$/.test(joined)) return YOURS;
  if (isSecret(label) || NUMBERS.test(text) || IDENTIFIER.test(text) || RECORD.test(text) ||
      /(?:password|passwd|passcode|passphrase|secret|onetimecode|securitycode|socialsecurity|nationalinsurance|account|routingnumber|cardnumber|creditcard|debitcard|cardno|cardnum|cardholder|passport|taxid|idnumber|idnum|identification|driverlicen|driverslicen|ssn(?:umber|\d|$)|iban|cvv|cvc|pincode|apikey|accesstoken|privatekey)/.test(joined) ||
      /(?:user|member|employee|student|customer|government|state|national|photo|personal|applicant|patient|taxpayer|license|document)id\d*$/.test(joined) ||
      /^(?:pin|id|ssn|sin|pwd|otp|itin|ein|tin|acct|cc|dl|pan)(?:no|num|number|code)?\d*$/.test(joined)) return PRIVATE;
  return '';
}

// Even an isolated "Yes" or an unlabelled check mark can sign a declaration.
// Offer only clear, ordinary contact-method choices, never preselect one.
function checkboxAllowed(label) {
  return typeof label === 'string' && !HIDDEN.test(label) &&
    /^(?:(?:preferred )?contact (?:method|by)\s*[:–-]?\s*)?(?:e-?mail|phone|telephone|mobile|postal mail|mail|post|text message|sms)\s*\*?$/i.test(label.trim());
}

module.exports = { blockedReason, checkboxAllowed, privateNumber, HIDDEN };
