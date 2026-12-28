'use strict';
// Whether a PDF is one of those that prove something: a receipt, a certificate, an ID, a paper of a bank. In these no word, name,
// date or amount is changed, whoever asks, since the changed one would say something that its writer never said. What is in
// the file decides, not what they call it. A letter that only mentions an invoice is none.
const heads = {
  receipt: /^(?:.{0,24}\b)?(?:(?:sales |cash |tax |payment |proforma |commercial )?(?:receipt|invoice)|bill|credit note|order confirmation|rechnung|quittung|kassenbon|kassenbeleg|zahlungsbeleg|gutschrift|facture|re[cç]u|factura|recibo|fattura|ricevuta)\b(?!\s+(?:template|process|policy|address))/i,
  certificate: /^(?:.{0,40}\b)?(?:certificate(?:s)?(?: of [\w ]+)?|diploma|(?:bachelor|master|doctor|associate) of (?:science|arts|laws?|philosophy|engineering|education|business administration|medicine|music)$|academic transcript|transcript of records|letter of recommendation|reference letter|medical (?:certificate|report)|doctor.?s (?:note|certificate)|sick note|zeugnis|urkunde|bescheinigung|attest|arbeitsunf[aä]higkeitsbescheinigung|dipl[oô]me|certificat|certificado|degree certificate)\b/i,
  id: /^(?:.{0,30}\b)?(?:passport|identity card|identification card|id card|driv(?:er.?s|ing) licen[cs]e|residence permit|birth certificate|marriage certificate|social security card|personalausweis|reisepass|f[uü]hrerschein|aufenthaltstitel|geburtsurkunde|carte d.identit[eé]|visa)\s*$/i,
  bank: /^(?:.{0,40}\b)?(?:(?:bank|account|credit card|loan|mortgage|brokerage) statement|statement of account|balance confirmation|bank (?:letter|reference)|proof of (?:funds|income|address|payment)|kontoauszug|[uü]berweisungsbeleg|relev[eé] de compte|extracto bancario|remittance advice|wire (?:transfer )?confirmation)\b/i,
  pay: /^(?:.{0,30}\b)?(?:pay ?slip|pay ?stub|earnings statement|salary (?:slip|statement|certificate)|employment (?:verification|certificate)|lohnabrechnung|gehaltsabrechnung|entgeltabrechnung|form w-?2|wage and tax statement|(?:form )?1099|bulletin de paie)\b/i,
  official: /^(?:.{0,40}\b)?(?:tax (?:assessment|return transcript)|notice of assessment|steuerbescheid|court order|judg(?:e)?ment|police report|insurance (?:card|certificate)|vaccination (?:record|card|certificate)|prescription|boarding pass|e-?ticket|lottery ticket|gift (?:card|certificate)|permit|title deed|power of attorney|last will and testament)\b/i,
};
const signs = {
  receipt: [/\b(?:invoice|receipt|rechnungs?|bill)[ -]?(?:no|nr|number|nummer|#|id|date|datum)\b/i, /\b(?:sub ?total|zwischensumme|sous-total)\b/i, /\b(?:amount (?:due|paid)|total (?:due|paid)|balance due|grand total|gesamtbetrag|rechnungsbetrag|zu zahlen|net à payer)\b/i, /\b(?:vat|sales tax|tax id|mwst|ust\.?|tva|gst)\b/i, /\b(?:bill(?:ed)? to|sold to|ship to|thank you for your (?:purchase|order|payment)|change due|cash tendered|card ending|vielen dank f[uü]r ihren einkauf)\b/i, /\b(?:payment (?:method|terms)|due date|f[aä]llig(?:keit)?|qty|quantity|menge|unit price|einzelpreis)\b/i],
  certificate: [/\b(?:has|have) conferred\b|\bconferr(?:ed|s) (?:up)?on\b/i, /\b(?:this is to certify|hereby (?:certif|confirm)|is (?:hereby )?awarded|this certifies that|hiermit wird bescheinigt)\w*/i, /\bhas (?:successfully )?(?:completed|passed|fulfilled)\b/i, /\b(?:degree of|bachelor of|master of|doctor of|gpa|credits earned|with (?:honou?rs|distinction))\b/i, /\b(?:registrar|principal|dean|rector|certificate (?:no|number|id))\b/i],
  id: [/[A-Z0-9<]{20,}<<[A-Z0-9<]+|[A-Z0-9]{2,}<{3,}/, /\b(?:date of (?:expiry|issue)|expir(?:y|es|ation date)|valid until|g[uü]ltig bis)\b/i, /\b(?:nationality|place of birth|staatsangeh[oö]rigkeit)\b/i, /\b(?:date of birth|dob|geburtsdatum)\b/i, /\b(?:passport|licen[cs]e|document|card) (?:no|number|nr)\b/i],
  bank: [/\b(?:opening|closing|beginning|ending|previous|new|available) balance\b|\b(?:alter|neuer) (?:konto)?(?:stand|saldo)\b/i, /\bstatement (?:period|date|of account)\b|\bkontoauszug\b/i, /\b(?:deposits?|withdrawals?|debits?|credits?)\b[^.]{0,40}\b(?:deposits?|withdrawals?|debits?|credits?|balance)\b/i, /\b(?:sort code|routing number|iban|bic|swift)\b/i, /\baccount (?:no|number|summary)\b|\bkontonummer\b/i],
  pay: [/\b(?:gross|net) (?:pay|earnings|salary|wages)\b/i, /\b(?:year to date|ytd)\b/i, /\b(?:pay (?:period|date)|deductions|withholding|federal (?:income )?tax|national insurance)\b/i, /\b(?:bruttolohn|nettolohn|auszahlungsbetrag|sozialversicherung)\b/i, /\bemployee (?:id|no|number)\b/i],
  official: [/\b(?:policy (?:no|number)|case (?:no|number)|docket|reference number|permit (?:no|number))\b/i, /\b(?:issued by|authority|ministry|department of|finanzamt|amtsgericht|court of)\b/i, /\b(?:seat|gate|boarding|barcode|admit one)\b/i],
};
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
  return best;
}
/** Whether somebody has signed it with a digital signature, which any change would break. */
function sealed(doc) {
  const { pdfLib } = require('./open'), { PDFDict, PDFName } = pdfLib(), N = (s) => PDFName.of(s);
  for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof PDFDict && ((o.lookup(N('FT')) === N('Sig') && o.lookup(N('V')) instanceof PDFDict) || (o.lookup(N('Type')) === N('Sig') && o.has(N('Contents')) && o.has(N('ByteRange'))))) return true;
  return false;
}
const REFUSED = (name) => `It looks like ${name}. I don’t change names, dates or amounts on papers that prove something. If it is your own, change it in the program you made it with.`;

module.exports = { proof, sealed, REFUSED };
