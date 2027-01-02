'use strict';
// What of a paper stays on this PC. Two circles: what opens a door, an account or a person's papers is never carried and
// never kept (isPrivate); what is only about the person, such as a birthday or an illness, can go from their own paper
// into their own form, and is not sent to a model (isPersonal).
//   isPrivate(text) -> boolean      isPersonal(text) -> boolean
//   follows(before, text) -> boolean      the number that goes on from the private line above it
// A number is known by the shape and the check digits it is given out with, so that a sum, a day or an order number stays one.
const { secretText, codeColumn, heldBack } = require('../evidence/sensitive');
const { isCard, isIban, isDelicate } = require('../memory/secrets');
const dates = require('./dates');

// Beyond passwords, cards and identity numbers: whatever a bank line is made of, in the languages of the papers.
const BANK = /(?<![\p{L}\d])(?:iban|bic|swift(?:[ -]code)?|sort code|routing(?: (?:no|number))?|account (?:no|number|holder)|acc(?:oun)?t\.? no|bank(?: ?(?:account|details|verbindung|leitzahl))|blz|konto-? ?(?:nr|nummer|inhaber)|n[°º]? ?(?:de )?compte|rib|n[úu]mero de cuenta|cuenta bancaria|conto corrente|c\/c|rekening ?(?:nr|nummer)|(?:credit|debit|bank|payment) ?card|card (?:no|number)|cardholder|karten ?(?:nr|nummer)|kreditkarte|carte bancaire n|tarjeta (?:n|de cr)|carta di credito|cvv|cvc|passport|reisepass|\p{L}*ausweis(?:nr|nummer)?|passeport|pasaporte|passaporto|paspoort|social security|national insurance|sozialversicherung\p{L}*|versicherungsnummer|(?:steuer-?)?id(?:entifikationsnummer|-?nr)|steuer-?id|codice fiscale|dni|nie|bsn|aadhaa?r|pesel|cpf|curp|nhs|(?:ni|n\.i\.) (?:no|number))(?![\p{L}])/iu;
// Words for what lets somebody in. They need no colon and no "is" before what they stand for.
const DOOR = /(?<![\p{L}\d])(?:(?:initial |new |old |your |my |temporary )*(?:password|passwort|passphrase)(?! ?(?:manager|reset|protect|polic))|kenn-?wort|losungswort|geheim(?:zahl|nummer|code|wort)|zugangs(?:daten|code|kennung)|anmelde-?daten|mot de passe|mdp|code secret|contrase[ñn]a|clave (?:de acceso|secreta)|codice segreto|senha|wachtwoord|pincode|(?:security|secret|recovery|backup|verification|activation|door|gate|alarm|sicherheits|pr[üu]f) ?-?(?:code|nummer|ziffer|key)|(?:wi-?fi|wlan) ?-?(?:code|key|pass\p{L}*|kennwort|schl[üu]ssel)|(?:login|log-in|sign-?in) (?:data|details|name|id))(?![\p{L}])/iu;
const DOOR_WITH = /(?<![\p{L}\d])(?:(?:pw|pwd)\s*(?:is|ist|lautet|[:=])\s*\S|pin(?: ?(?:code|nr|no|number))?\.?\s*(?:is|ist|lautet|[:=])?\s*\d{4,8}(?!\d)|(?:login|log-in|user(?:name)?|benutzer(?:name)?)\s*[:=]?\s*\S+\s*(?:\/|\|)\s*\S)/iu;
// A code that lets somebody in once, and then the next one. "One-time fee" and "booking code" are none.
const ONCE = /(?<![\p{L}\d])(?:(?:one[ -]?time|single[ -]use|einmal|eenmalige?) ?-?(?:pass ?)?(?:codes?|pins?|passwor[dt]\p{L}*|kennw\p{L}*|tans?|login|wachtwoord)|otp|2fa|mfa|totp|(?:two|2|multi)[ -]?factor|(?:zwei|mehr)-?faktor\p{L}*|(?:verification|authentication|authenticator|log-?in|sign-?in) (?:number|nr|no|pin|code)|(?:verifizierungs|best[äa]tigungs|authentifizierungs|anmelde|verificatie|inlog)-?(?:code|nummer|pin)|code (?:[àa] usage unique|de v[ée]rification|d[’']authentification|de connexion)|c[óo]digo (?:de un solo uso|de uso [úu]nico|de verifica\p{L}*|de acceso|de acesso|de autentica\p{L}*)|codice (?:monouso|usa e getta|di verifica|di accesso|otp))(?![\p{L}])/iu;
const TAN = /(?<![\p{L}\d])(?:(?:sms|mobile|push|photo|chip|m|i|e)-?)?(?:TAN|tan(?=\s*[:=#]))s?\b[\s:=#]*(?:(?:is|ist|lautet|no|nr|number)\.?\s*)*[A-Z\d]{4,}/u;
const WALLET = /(?<![A-Za-z\d])(?:bc1[a-z\d]{25,60}|0x[a-fA-F\d]{40})(?![A-Za-z\d])|\b(?:bitcoin|btc|ethereum|eth|crypto|krypto)\b[^\n]{0,24}\b(?:wallet|address|adresse|key)\b[^\n]{0,12}[A-Za-z\d]{20,}/i;
const INSURED = /(?<![\p{L}\d])(?:\p{L}*versicher(?:ungs|ten)-? ?(?:nummer|nr)|(?:health|medical) insurance (?:no|nr|number|id)|medicare(?: (?:no|number|id))?|medicaid(?: (?:no|number|id))?|(?:carte vitale|tarjeta sanitaria|tessera sanitaria|zorgverzekering\p{L}*))\.?\s*[:#]?\s*(?=[A-Z\d-]*\d)[A-Z\d]/iu;
// "Sommer2026!" standing by itself: small and large letters, a figure and a sign.
const LIKE_ONE = /(?<!\S)(?=\S*\p{Ll})(?=\S*\p{Lu})(?=\S*\d)(?=\S*[!$^&*?#~%])[^\s/:@]{8,40}(?!\S)/u;
const MASKED = /(?:\bcard|\bvisa|master ?card|\bamex|\bkarte)\b[^\n]{0,20}?\b(?:ending|ends|endet|endend|endung)\b|\bending (?:in|with) \d{3,4}\b|(?:[*•·xX]{4}[ -]?){1,4}\d{3,4}(?!\d)/i;
const ACCOUNT = /(?<![\p{L}\d])(?:acct?|account|a\/c|konto|compte|cuenta|conto|rekening)\.?\s*[:#]?\s*\d{6,}/iu;
// The tax number of a firm stands on every invoice. It is not carried, and there is nothing to tell about it either.
const FIRM_TAX = /(?<![\p{L}\d])(?:vat (?:reg(?:istration)?\.? ?)?(?:id|no|nr|number|reg)|tax (?:id|no|number|reg)|ein|ust-? ?id(?:-? ?nr)?|umsatzsteuer-? ?id\p{L}*|steuer-? ?(?:nr|nummer)|uid|hrb|siret|siren|rcs|ape|n[°º]? ?(?:de )?tva(?: intra\p{L}*)?|tva intra\p{L}*|cif|nif|p\.? ?iva|partita iva|btw-? ?(?:nr|nummer|id)|kvk(?:-? ?(?:nr|nummer))?|company (?:no|reg(?:istration)?)[^:]*|registered (?:no|in)[^:]*|gstin|abn)(?![\p{L}])\.?\s*[:#]?\s*[A-Z\d]/iu;
const CENTS = /(?<![\d.,])\d{1,3}(?:[.,' ]?\d{3})*[.,]\d\d(?![\d.,])/g;

// --- numbers that say themselves what they are ------------------------------------------------------
const digits = (s) => s.replace(/\D/g, '');
const mod = (s, weights, n) => weights.reduce((a, w, i) => a + w * Number(s[i]), 0) % n;
const birthday = (dd, mm) => Number(dd) >= 1 && Number(dd) <= 31 && Number(mm) >= 1 && Number(mm) <= 12;
const VD = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210'];
const VP = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258'];
const verhoeff = (s) => [...s].reverse().reduce((c, d, i) => Number(VD[c][Number(VP[i % 8][Number(d)])]), 0) === 0;
function taxId(s) {
  let p = 10;
  for (const d of s.slice(0, 10)) { p = (Number(d) + p) % 10 || 10; p = (p * 2) % 11; }
  return !/^0/.test(s) && (11 - p) % 10 === Number(s[10]);
}
const G = '[ .\\u2010-\\u2015·-]';
const NUMBERS = [
  [new RegExp(`(?<![\\d.,])\\d{4}(?:${G}\\d{4}){2,3}(?:${G}?\\d{1,4})?(?![\\d])|(?<![\\d.,])\\d{4}${G}\\d{6}${G}\\d{4,5}(?!\\d)`, 'g'), (s) => isCard(s)],
  [new RegExp(`(?<![A-Z\\d])[A-Z]{2}\\d{2}(?:${G}?[A-Z\\d]{4}){2,7}(?:${G}?[A-Z\\d]{1,3})?(?![A-Z\\d])`, 'g'), (s) => isIban(s.replace(/[^A-Z\d]/g, ''))],
  [/(?<![\d-])\d\d-\d\d-\d\d(?:\s+|\s*[,/]\s*)\d{8}(?!\d)|(?<!\d)\d{8}\s+\d\d-\d\d-\d\d(?![\d-])/g, (s, t) => !dates.all(/\d\d-\d\d-\d\d/.exec(s)[0]).length || /\b(?:pay|sort|account|acct|bank|transfer)\b/i.test(t)],
  [/\bsocial\b[^\d\n]{0,20}\d{3}[ -]?\d{2}[ -]?\d{4}(?!\d)/gi, () => true],
  [/(?<![A-Z\d])[A-CEGHJ-PQR-TW-Z][A-CEGHJ-NPQR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D](?![A-Z\d])/g, () => true],
  [/(?<![\d.,-])[2-9]\d{3} \d{4} \d{4}(?! ?\d)/g, (s) => verhoeff(digits(s))],
  [/(?<![A-Z\d])\d{2} ?\d{6} ?[A-Z] ?\d{3}(?![A-Z\d])/g, (s) => { const d = s.replace(/ /g, ''); return birthday(d.slice(2, 4), d.slice(4, 6)); }],
  [/(?<![\d.,])\d{2} \d{3} \d{3} \d{3}(?! ?\d)/g, (s) => taxId(digits(s))],
  [/(?<!\d)\d{11}(?!\d)/g, (s) => birthday(s.slice(4, 6), String(Number(s.slice(2, 4)) % 20)) && (10 - mod(s, [1, 3, 7, 9, 1, 3, 7, 9, 1, 3], 10)) % 10 === Number(s[10])],
  [/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, () => true],
  [/(?<!\d)[12] ?\d{2} ?(?:0[1-9]|1[0-2]) ?\d{2} ?\d{3} ?\d{3} ?\d{2}(?!\d)/g, (s) => { const d = digits(s); return 97 - Number(BigInt(d.slice(0, 13)) % 97n) === Number(d.slice(13)); }],
  [/(?<![A-Z\d])(?:\d{8}|[XYZ]-?\d{7})-?[A-Z](?![A-Z\d])/g, (s) => { const d = s.replace(/-/g, ''); return 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(d.slice(0, -1).replace(/^[XYZ]/, (c) => 'XYZ'.indexOf(c))) % 23] === d.at(-1); }],
  [/(?<![A-Z\d])[A-Z]{6}\d{2}[A-EHLMPRST]\d{2}[A-Z]\d{3}[A-Z](?![A-Z\d])/g, () => true],
];
// "Invoice no. AB123456C": what the paper calls its own number is no number of a person.
const OWN = /(?:invoice|receipt|order|rechnung\p{L}*|beleg\p{L}*|bestell\p{L}*|auftrag\p{L}*|facture|commande|factura|pedido|fattura|ordine|factuur|sku|article|artikel\p{L}*|tracking|parcel)\s*(?:no|nr|number|nummer|n[°º]|id|ref)?\.?\s*[:#]?\s*$/iu;
const numbered = (t) => NUMBERS.some(([re, fits], i) => [...t.matchAll(re)].some((m) => fits(m[0], t) && (i < 4 || !OWN.test(t.slice(0, m.index)))));

function isPrivate(text) {
  const t = String(text).replace(CENTS, '1.00'); // "Sales tax 12500.00" holds no tax number
  if (BANK.test(t) && (/\d/.test(t) || t.length < 40)) return true;
  if (DOOR.test(t) || DOOR_WITH.test(t) || ONCE.test(t) || TAN.test(t) || WALLET.test(t) || INSURED.test(t) || LIKE_ONE.test(t) || MASKED.test(t) || ACCOUNT.test(t) || numbered(text) || secretText(t)) return true;
  const label = /^[^:]{2,60}(?=:)/.exec(t)?.[0] || '';
  return !!label && !FIRM_TAX.test(t) && codeColumn(label.trim());
}

const PERSON = /(?<!\p{L})(?:dob|d\.o\.b\.?|(?:date|place|year) of birth|birth ?(?:date|day|place)|born|maiden name|geburts\p{L}+|geboren|geb\.|n[ée]e? le|(?:date|lieu) de naissance|fecha de nacimiento|nacid[oa]|data di nascita|nat[oa] il|geboortedatum|patient\p{L}*|blood (?:type|group)|test result|symptom\p{L}*|krank\p{L}*|diagnos\p{L}*|religion|konfession|nationality|staatsangeh\p{L}*|marital status|salary|gehalt)(?!\p{L})/iu;
// Health, belief, party and family, as they stand on receipts, letters and statements. "Union Street" and "a party of six" are none of it.
const CLOSE = /(?<!\p{L})(?:anti-?depress\p{L}*|pregnan\p{L}*|schwanger\p{L}*|enceinte|embaraz\p{L}*|incinta|gravid\p{L}*|zwanger\p{L}*|miscarriage|blood (?:pressure|sugar|glucose)|blutdruck\p{L}*|blutzucker\p{L}*|tension art[ée]rielle|presi[óo]n arterial|bloeddruk|chemo(?:-?therap\p{L}*)?|quimioterapia|chimioth[ée]rapie|insulin\p{L}*|dialys[ei]\p{L}*|psychiat\p{L}*|psychother\p{L}*|antipsychotic\p{L}*|contracepti\p{L}*|verh[üu]tung\p{L}*|schwerbehind\p{L}*|disability (?:benefit|allowance|pension|rating)|hiv|aids test|tumou?rs?|krebs\p{L}*|(?:\d+ ?(?:mg|mcg|µg)\b[^\n]{0,30}\b(?:daily|nightly|twice|once a|per day|a day|t[äa]glich|par jour|al d[íi]a|al giorno|per dag))|trade unions?|labou?r unions?|(?:members?(?:hip)?|mitglied\p{L}*) (?:of|in|der|einer) (?:the |a |my )?(?:union\b|gewerkschaft\p{L}*)|union (?:dues|member\p{L}*|fees?)|gewerkschaft\p{L}*|syndicat|sindicato|sindacato|vakbond\p{L}*|party member\p{L}*|member\p{L}* (?:of|in) the [\p{L} ]{2,30}party|(?:party|partei)-?(?:mitglied\p{L}*|buch|beitr\p{L}*|donation)|child (?:support|maintenance)|alimony|(?:kindes|ehegatten)unterhalt\p{L}*|unterhaltszahlung\p{L}*|pension alimentaire|pensi[óo]n alimenticia|church tax|kirchensteuer|asylum|asyl\p{L}*)(?!\p{L})/iu;
const isPersonal = (text) => PERSON.test(text) || CLOSE.test(text) || isDelicate(text) || !!heldBack((/^[^:]{2,60}(?=:)/.exec(text)?.[0] || text).trim().slice(0, 80));

/** "IBAN: DE89 3704 0044" and "0532 0130 00" in the next line. */
const follows = (before, text) => /\d\s*$/.test(before) && /^[\d][\d .-]{3,24}$/.test(text.trim()) && !dates.all(text).length && !text.match(CENTS);

module.exports = { isPrivate, isPersonal, follows, FIRM_TAX };
