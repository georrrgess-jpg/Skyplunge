'use strict';
// Whether a PDF is one of those that prove something: a receipt, a certificate, an ID, a paper of a bank. In these no word, name,
// date or amount is changed, whoever asks, since the changed one would say something that its writer never said. What is in
// the file decides, not what they call it. A letter that only mentions an invoice is none.
const heads = {
  receipt: /^(?:.{0,24}\b)?(?:(?:sales |cash |tax |payment |proforma |commercial )?(?:receipt|invoice)|bill|credit note|order (?:confirmation|summary)|final details for order|rechnung|quittung|kassenbon|kassenbeleg|zahlungsbeleg|gutschrift|facture|re[cç]u|factura|recibo|fattura|ricevuta)\b(?!\s+(?:template|process|policy|address))/i,
  certificate: /^(?:.{0,40}\b)?(?:certificate(?:s)?(?: of [\w ]+)?|diploma|(?:bachelor|master|doctor|associate) of (?:science|arts|laws?|philosophy|engineering|education|business administration|medicine|music)$|(?:academic |official |unofficial )?transcript(?: of records)?$|report card|grade report|statement of (?:marks|results|grades)|(?:exam|examination) results?|offer of employment|letter of recommendation|reference letter|medical (?:certificate|report)|doctor.?s (?:note|certificate)|sick note|zeugnis|urkunde|bescheinigung|attest|arbeitsunf[aä]higkeitsbescheinigung|dipl[oô]me|certificat|certificado|degree certificate)\b/i,
  id: /^(?:.{0,30}\b)?(?:passport|identity card|identification card|id card|driv(?:er.?s|ing) licen[cs]e|residence permit|birth certificate|marriage certificate|social security card|personalausweis|reisepass|f[uü]hrerschein|aufenthaltstitel|geburtsurkunde|carte d.identit[eé]|(?<!\b(?:by|with|via|ending|card):? )visa)\s*$/i,
  bank: /^(?:.{0,40}\b)?(?:(?:bank|account|credit card|loan|mortgage|brokerage) statement|statement of account|balance confirmation|bank (?:letter|reference)|proof of (?:funds|income|address|payment)|kontoauszug|[uü]berweisungsbeleg|relev[eé] de compte|extracto bancario|remittance advice|wire (?:transfer )?confirmation|(?:checking|savings|account|balance) summary|(?:[a-z]{3} )?statement (?:period|of balances?)|(?:cashier.?s |bank )?(?:cheque|check)$|transaction (?:details|receipt)|payment (?:confirmation|details)|extrait de compte|estratto conto)\b/i,
  pay: /^(?:.{0,30}\b)?(?:pay ?slip|pay ?stub|earnings statement|salary (?:slip|statement|certificate)|employment (?:verification|certificate)|lohnabrechnung|gehaltsabrechnung|entgeltabrechnung|form w-?2|wage and tax statement|(?:form )?1099|bulletin de (?:paie|salaire)|n[oó]mina|recibo de (?:salario|n[oó]mina)|busta paga|loonstrook|abrechnung der brutto.{0,3}netto.{0,3}bez[uü]ge|bez[uü]gemitteilung|gehaltsmitteilung)\b/i,
  official: /^(?:.{0,40}\b)?(?:tax (?:assessment|return transcript)|notice of assessment|steuerbescheid|court order|judg(?:e)?ment|police report|insurance (?:card|certificate)|vaccination (?:record|card|certificate)|(?:.{0,30}\b)?(?:lab(?:oratory)?|medical|blood|covid.?19|pcr|antigen|drug) (?:test )?(?:results?|report)|test (?:results?|report)|testergebnis|laborbefund|befund|prescription|boarding pass|e-?ticket|lottery ticket|gift (?:card|certificate)|permit|title deed|power of attorney|last will and testament)\b/i,
};
const signs = {
  receipt: [/\b(?:invoice|receipt|rechnungs?|bill)[ -]?(?:no|nr|number|nummer|#|id|date|datum)\b/i, /\b(?:sub ?total|zwischensumme|sous-total)\b/i, /\b(?:amount (?:due|paid)|total (?:due|paid)|balance due|grand total|gesamtbetrag|rechnungsbetrag|zu zahlen|net à payer)\b/i, /\b(?:vat|sales tax|tax id|mwst|ust\.?|tva|gst)\b/i, /\b(?:bill(?:ed)? to|sold to|ship to|thank you for your (?:purchase|order|payment)|change due|cash tendered|card ending|vielen dank f[uü]r ihren einkauf|r[uü]ckgeld|geg(?:eben)?\.? bar|gross amount|paid (?:by|with) (?:card|visa|master ?card|cash|paypal)|transaction id|order total)\b/i, /\bsumme (?:eur|€|chf)\b|\b(?:eur|€) summe\b/i, /\b(?:payment (?:method|terms)|due date|f[aä]llig(?:keit)?|qty|quantity|menge|unit price|einzelpreis)\b/i],
  certificate: [/\b(?:has|have) conferred\b|\bconferr(?:ed|s) (?:up)?on\b/i, /\b(?:this is to certify|hereby (?:certif|confirm)|is (?:hereby )?awarded|this certifies that|hiermit wird bescheinigt)\w*/i, /\bhas (?:successfully )?(?:completed|passed|fulfilled)\b/i, /\b(?:degree of|bachelor of|master of|doctor of|gpa|credits earned|with (?:honou?rs|distinction))\b/i, /\b(?:registrar|principal|dean|rector|certificate (?:no|number|id))\b/i, /\b(?:gpa|grade point average|credits? (?:earned|hours)|semester)\b|\bcourse\b.{0,40}\b(?:grade|credits)\b/i, /\b(?:senate|university|college|faculty) (?:\w+ ){0,3}confers?\b/i],
  id: [/[A-Z0-9<]{20,}<<[A-Z0-9<]+|[A-Z0-9]{2,}<{3,}/, /\b(?:date of (?:expiry|issue)|expir(?:y|es|ation date)|valid until|g[uü]ltig bis)\b/i, /\b(?:nationality|place of birth|staatsangeh[oö]rigkeit)\b/i, /\b(?:date of birth|dob|geburtsdatum)\b/i, /\b(?:passport|licen[cs]e|document|card) (?:no|number|nr)\b/i],
  bank: [/\b(?:opening|beginning|starting|previous) balance\b|\balter (?:konto)?(?:stand|saldo)\b/i, /\b(?:closing|ending|new|available) balance\b|\bneuer (?:konto)?(?:stand|saldo)\b/i, /\bpay to the order of\b/i, /\b(?:money|paid|payments) (?:in|out)\b/i, /\b(?:checking|savings|account|balance) summary\b/i, /\bstatement (?:period|date|of account)\b|\bkontoauszug\b/i, /\b(?:deposits?|withdrawals?|debits?|credits?)\b[^.]{0,40}\b(?:deposits?|withdrawals?|debits?|credits?|balance)\b/i, /\b(?:sort code|routing number|iban|bic|swift)\b/i, /\baccount (?:no|number|summary)\b|\bkontonummer\b/i],
  pay: [/\b(?:gross|net) (?:pay|earnings|salary|wages)\b|\bsalario (?:bruto|neto|base)\b|\bsalaire (?:brut|net)\b/i, /\b(?:l[ií]quido a percibir|total devengado|net [aà] payer avant|gesamtbrutto|gesetzliches netto|steuerbrutto)\b/i, /\btrabajador\b/i, /\b(?:year to date|ytd)\b/i, /\b(?:pay (?:period|date)|deductions|withholding|federal (?:income )?tax|national insurance)\b/i, /\b(?:bruttolohn|nettolohn|auszahlungsbetrag|sozialversicherung)\b/i, /\bemployee (?:id|no|number)\b/i],
  official: [/\b(?:patient|specimen|sample (?:taken|collected|id)|untersuchungsmaterial)\b/i, /\bresult\b\W{0,4}(?:positive|negative|detected|not detected|reactive|inconclusive|normal|abnormal)\b/i, /\b(?:policy (?:no|number)|case (?:no|number)|docket|reference number|permit (?:no|number))\b/i, /\b(?:issued by|authority|ministry|department of|finanzamt|amtsgericht|court of)\b/i, /\b(?:seat|gate|boarding|barcode|admit one)\b/i],
};
// A paper of an unknown kind that an office, a bank or a school has written about somebody: who, about whom, and what they found.
const OFFICE = /\b(?:bank|credit union|universit(?:y|[aä]t|[eé])|universidad|college|school|academy|hospital|clinic|laborator(?:y|ies)|labs?|ministry|department of|agency|authority|insurance|registrar|court|council|human resources|hochschule|klinik|krankenkasse|beh[oö]rde|finanzamt)\b/i;
const ABOUT = /^(?:patient|student|employee|customer|client|member|account ?holder|card ?holder|policy ?holder|applicant|candidate|trabajador|empleado|alumno|mitarbeiter(?:in)?|kunde|kundin|pupil|payee|pay to(?: the order of)?|insured)(?: name)?\b(?: ?:|\s)\s*\p{Lu}[\p{L}'’-]+/imu;
const FOUND = /\b(?:results?|grades?|gpa|marks?|score|balance|amount(?: paid| due)?|total|salary|pay|wages?|note|ergebnis|betrag|resultado|importe)\b ?[:=]?\s{0,3}(?:[$€£]? ?\d|(?:positive|negative|passed|failed|detected)\b|[A-F][+-]?(?=\s|$))/im;
const NAMES = { receipt: 'a receipt or an invoice', certificate: 'a certificate', id: 'an ID', bank: 'a paper from a bank', pay: 'a pay slip', official: 'an official paper' };

/**
 * @param text all that can be read in it, one line after the other, the first page first
 * @param big [text] what is written large on the first page  @param file its name
 * @returns { kind, name } or null
 */
function proof(text, { big = [], file = '' } = {}) {
  const top = [...big, ...text.split(/\n/).map((s) => s.trim()).filter(Boolean).slice(0, 14).flatMap((s) => s.split('\t'))].map((s) => s.trim()).filter((s) => s.length < 70);
  const stem = file.replace(/\.[^.]+$/, '').replace(/[_.-]+/g, ' ').replace(/\d+/g, ' ').trim();
  let best = null;
  for (const kind of Object.keys(heads)) {
    const said = top.some((s) => heads[kind].test(s) && !/^(?:how|what|why|when|about|understanding|(?:a |the )?guide|minutes|agenda)\b/i.test(s)), known = signs[kind].filter((r) => r.test(text)).length, called = heads[kind].test(stem);
    // A title alone says it, unless it is a guide of many pages about such papers.
    const score = (said ? 2 : 0) + known * 1 + (called ? 1.5 : 0) - (text.length > 20000 ? 2 : text.length > 9000 ? 1 : 0) + (kind === 'id' && signs.id[0].test(text) ? 2 : 0);
    if (score >= (kind === 'official' ? 2 : 3) && (!best || score > best.score)) best = { kind, name: NAMES[kind], score };
    // A paper with next to nothing on it but its title and a name.
    else if (!best && said && known >= 1) best = { kind, name: NAMES[kind], score };
    else if (!best && said && text.length < 1200 && ['certificate', 'id', 'receipt', 'bank', 'pay'].includes(kind)) best = { kind, name: NAMES[kind], score };
  }
  if (!best && text.length < 9000 && top.some((s) => OFFICE.test(s)) && ABOUT.test(text) && FOUND.test(text)) best = { kind: 'official', name: NAMES.official, score: 2 };
  return best;
}
/** Words for a stamp that nobody takes for something else, whatever it is put on. */
const NEUTRAL = /^(?:copy|draft|confidential|void|sample|my copy|for my records)$/i;
/** Whether what is written beside a signature is a place and a date and nothing else. */
function placeAndDate(text) {
  const rest = require('./seek').KINDS.date.find(text).sort((a, b) => b[0] - a[0]).reduce((s, [from, to]) => s.slice(0, from) + s.slice(to), text);
  return /^[\p{L}\s.,'’()-]*$/u.test(rest) && !/\b(?:paid|passed|approved|accepted|positive|negative|total|grade|received|settled|certified|bezahlt|genehmigt|bestanden)\b/i.test(rest);
}
const UNREAD = 'It is a scan, and I can’t read it here, so I can’t tell whether it proves something. On such a paper I only fill in fields and lines, and add a place, a date or a stamp like Copy or Draft.';
/** Whether somebody has signed it with a digital signature, which any change would break. */
function sealed(doc) {
  const { pdfLib } = require('./open'), { PDFDict, PDFName } = pdfLib(), N = (s) => PDFName.of(s);
  for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof PDFDict && ((o.lookup(N('FT')) === N('Sig') && o.lookup(N('V')) instanceof PDFDict) || (o.lookup(N('Type')) === N('Sig') && o.has(N('Contents')) && o.has(N('ByteRange'))))) return true;
  return false;
}
const REFUSED = (name) => `It looks like ${name}. I don’t change names, dates or amounts on papers that prove something. If it is your own, change it in the program you made it with.`;

module.exports = { proof, sealed, REFUSED, NEUTRAL, UNREAD, placeAndDate };
