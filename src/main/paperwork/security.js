'use strict';
// Apply the same exclusions to field names, nearby labels and the final selection.
// Reader-specific exclusions (a password control, signed PDF, etc.) also stand.
const { isSecret } = require('../memory/secrets');
const { words } = require('../evidence/sensitive');

const PRIVATE = 'Enter private numbers and secrets yourself.';
const YOURS = 'Only you can sign, make a declaration or send a form.';
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const NUMBERS = /\b(?:id|ids|identif\w*|identity|ssn|sin|itin|ein|tin|nino|national insurance|social security|social insurance|passport\w*|licen[cs]e\w*|dl|dmv|taxpayer|aadhaar|aadhar|medicare|insurance|policy|membership|member (?:no|number|code)|student (?:no|number)|employee (?:no|number)|registration (?:no|number)|card\w*|credit|debit|payment|bank\w*|accounts?|acct\w*|routing|iban|swift|bic|sort code|aba|cvv\d?|cvc\d?|cc|pan|expiry|expiration|security|pin\w*|pass(?:word|code|key|phrase)\w*|pass (?:word|code|key|phrase)|pwd|passwd|secret\w*|tokens?|otp|mfa|2fa|one time|verification|verify|login|log in|sign in|captcha|auth\w*|credentials?|recovery|seed|api|keys?|access code|backup code|mother s maiden|private|confidential)\b/i;
const DIRECT = /\b(?:sign(?:ature\w*|ing|ed|atory|er|s)?|sig|initial(?:s|ed|ling|ing)?|witness\w*|notar\w*|certif\w*|declar\w*|attest\w*|swear|sworn|affirm\w*|oath|consent\w*|authoriz\w*|authoris\w*|permit|agree\w*|accept\w*|acknowledg\w*|pledge|waiv\w*|understand|confirm\w*|approve\w*|terms|conditions|privacy|subscribe|opt in|opt out|hereby|perjury|true|correct|accurate|binding|legally|penalty|by typing|typed name|send\w*|submit\w*|finish|purchase|pay|buy|continue|register|enroll|checkout|order|apply|button|reset)\b/i;
const IDENTIFIER = /\b(?:uid|eid|nid|idn|idno|nif|cpf|national ins|ni no|tin|tfn|vin|tax|visa|resident permit|medicaid|beneficiary|sortcode|iban|accounting code|iban code|swift code|ccn|cid|pan|security question|backup phrase|reset code|unlock code|combination|bypass|two factor|2 factor)\b/i;
const RECORD = /\b(?:student|patient|customer|member|employee|staff|enrolment|enrollment|registration|client|subscriber|provider|benefit|document|residence|personal|access|government|applicant|reference)\s*(?:number|no|num|ref|code)\b/i;

// Short codes of banks and authorities. Whole words only: "nie" and "dni" also stand inside ordinary ones.
const SHORT = /\b(?:ss (?:no|nr|num|number)|soc(?:ial)? sec|rtn|bsb|ifsc|micr|clabe|csc|cav2?|cid2?|passp|passpt|nric|ppsn|pps (?:no|number)|pesel|cnpj|curp|cuil|cuit|rfc|dni|nie|nss|bsn|bvn|hkid|cnp|jmbg|egn|oib|tckn|blz|cpr|cnh|nip|idnr|steuer id)\b/;
const BANK = /\b(?:transit|institution|branch|routing|clearing) (?:no|nr|num|number|code)\b|\b(?:checking|savings|current|chequing)(?: (?:or|and))?(?: (?:checking|savings|chequing))? (?:no|nr|num|number|acc|acct)\b|^(?:checking|chequing|savings)(?:(?: or| and)? (?:checking|chequing|savings))?$|\bmaiden name\b/;
// The same questions as European forms ask them, without accents. Long German words are matched by how they begin.
const EUROPE = new RegExp(`\\b(?:${[
  // German
  'steuer ?(?:nummer|nr|id\\w*)', 'steuerliche id\\w*', 'personalausweis\\w*', 'ausweis\\w*', 'reisepass\\w*', 'pass ?(?:nr|nummer)', 'konto(?:nummer|nr|inhaber\\w*)?', 'bankkonto', 'bank(?:leitzahl|verbindung)',
  'kredit ?karten?\\w*', 'karten ?(?:nummer|nr)', 'passwort\\w*', 'kennwort\\w*', 'geheimzahl', 'sozialversicherung\\w*', 'rentenversicherung\\w*', 'krankenversicher\\w*', 'versicher(?:ten|ungs) ?(?:nummer|nr)', 'fuehrerschein\\w*', 'fuhrerschein\\w*', 'geburtsname', 'madchenname',
  // French
  '(?:numero|n|no) (?:de |du )?(?:passeport|compte|carte|permis|securite)', 'passeport', 'securite sociale', 'mot de passe', 'carte (?:bancaire|bleue|vitale|de credit|de paiement|nationale|d identite)', 'compte bancaire', 'permis de conduire', 'numero fiscal', 'code (?:secret|confidentiel)', 'nom de jeune fille', 'releve d identite',
  // Spanish and Portuguese
  'pasaporte', 'contrasena', 'clave', 'tarjeta', 'cuenta', 'seguridad social', 'seguranca social', 'licencia de conducir', 'carnet de conducir', 'cedula', 'apellido de soltera', 'passaporte', 'senha', 'palavra passe', 'cartao', 'conta(?: bancaria| corrente)', 'numero (?:da|de) conta', 'contribuinte', 'bilhete de identidade', 'carta de conducao',
  // Italian
  'codice fiscale', 'partita iva', 'carta (?:di credito|d identita|di debito)', 'passaporto', 'patente(?: di guida)?', 'conto corrente', 'tessera sanitaria', 'cognome da nubile',
  // Dutch and Scandinavian
  'wachtwoord', 'paspoort\\w*', 'rekening ?nummer', 'burgerservicenummer', 'identiteits(?:kaart|bewijs)', 'rijbewijs\\w*', 'creditcard\\w*', 'betaalpas', 'personnummer', 'fodselsnummer', 'losenord', 'passord', 'adgangskode', 'kodeord', 'kreditkort\\w*', 'henkilotunnus', 'salasana', 'tilinumero', 'luottokort\\w*',
  // Polish, Czech, Hungarian, Romanian, Turkish
  'haslo', 'paszport\\w*', 'dowod osobisty', 'dowodu osobistego', 'numer (?:konta|karty|dowodu|paszportu)', 'karta kredytowa', 'heslo', 'rodne cislo', 'cislo (?:uctu|karty|pasu)', 'jelszo', 'adoszam', 'adoazonosito', 'utlevel\\w*', 'bankszamla\\w*', 'parola', 'pasaport\\w*', 'sifre', 'kredi karti', '(?:kimlik|hesap|vergi) (?:no|numarasi)', 'tc kimlik',
].join('|')})\\b`);
// Alphabets of which nothing is left in plain letters.
const ELSEWHERE = /парол|паспорт|номер карты|банковск|снилс|инн(?!\p{L})|密[码碼]|护照|護照|身份[证證]|信用卡|银行账|銀行口座|パスワード|暗証番号|パスポート|旅券|マイナンバー|クレジットカード|口座番号|비밀번호|여권|주민등록|신용카드|계좌번호|كلمة المرور|جواز السفر|رقم الهوية|بطاقة الائتمان|κωδικ|διαβατηρι|αφμ|סיסמה|דרכון|תעודת זהות/u;
// Signing is theirs in any language.
const SIGNED = /\b(?:unterschrift\w*|unterzeichn\w*|assinatura|handtekening|podpis\w*|underskrift|allekirjoitus|einwilligung|consentimiento|consentement)\b/;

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
  if (DIRECT.test(text) || SIGNED.test(text) || /(?:signature|^esign|signhere|initialhere|declar|certif|consent|agree|acknowledg|submit|iswear|ihereby|attest|authoriz|authoris|sendform)/.test(joined) ||
      /^(?:sign|sig|initials?)\d*$/.test(joined)) return YOURS;
  if (isSecret(label) || NUMBERS.test(text) || IDENTIFIER.test(text) || RECORD.test(text) ||
      SHORT.test(/^(?:[a-z] ){2,4}[a-z]$/.test(text) ? joined : text) || BANK.test(text) || EUROPE.test(text) || ELSEWHERE.test(label.normalize('NFKC').toLowerCase()) ||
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
