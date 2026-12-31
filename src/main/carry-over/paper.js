'use strict';
// What kind of paper it is, where that turns its amounts round or makes it no invoice, and which of two firms on it has sent it.
//   sortOf(lines) -> 'credit' | 'offer' | 'proforma' | 'reminder' | ''     told by its title; '' for an ordinary one
//   says(sort) -> { word, note, why }     how it is called, the note on the card, and what is said beside its total
//   wantedAs(sort, target) -> bool        the target is made for such papers: "Quotes.xlsx", a column "Refund"
//   senderOf(lines, taken) -> { names, sure }     the firms that may have sent it, the likeliest first; sure: something says which
//   parts(lines, heads) -> [[line]]       several invoices in one file, one behind the other
const { shortName } = require('../rules/papers');
const { amountsIn } = require('./numbers');
const { fold, vendorKey, leading } = require('./labels');

const COPY = '(?:(?:partial|full|tax|customer|copy|original|second|third|first|final|friendly|zweite|dritte|erste|letzte|kopie)\\s+)*', TAIL = "(?:\\s*(?:no|nr|number|n[°º]|#|:|id)\\b.*|\\s*[#:].*|\\s+[\\p{L}]{0,4}-?\\d\\S*(?:\\s.*)?|\\s*[-–|(]\\s*(?:copy|kopie|original).*|\\s+(?:from|for|to|vom|zu|zur|du|pour|f[üu]r)\\s.*)?";
const title = (words) => new RegExp(`^\\W*${COPY}(?:${words})${TAIL}\\W*$`, 'iu');
const SORTS = [
  ['credit', title('credit (?:note|memo|invoice)|refund(?: (?:receipt|note|confirmation|invoice))?|returns? receipt|gutschrift|storno(?:rechnung)?|stornobeleg|rechnungskorrektur|korrekturrechnung|avoir|facture d[’\' ]avoir|note de cr[ée]dit|factura rectificativa|nota de (?:cr[ée]dito|abono)|abono|nota di credito|credit ?nota|credit ?factuur')],
  ['proforma', title('pro[ -]?forma(?:[ -]?(?:invoice|rechnung|faktura))?|facture pro[ -]?forma|factura pro[ -]?forma|fattura pro[ -]?forma')],
  ['offer', title('quotation|quote|price quote|sales quote|estimate|cost estimate|angebot|kostenvoranschlag|devis|presupuesto|preventivo|offerte')],
  ['reminder', title('(?:payment )?reminder(?: of payment)?|overdue notice|past due notice|mahnung|zahlungserinnerung|erinnerung|rappel(?: de paiement)?|recordatorio de pago|sollecito(?: di pagamento)?|betalingsherinnering|aanmaning')],
];
/** Behind the sum it says the same: "Total credit 120.00", "Refund total" */
const GIVEN_BACK = /^\W*(?:total (?:credit|refund(?:ed)?)|(?:credit|refund) total|(?:amount|total amount) (?:refunded|credited)|refund(?:ed)? amount|gutschriftsbetrag|erstattungsbetrag)\b[^\p{L}]*(?:(?:EUR|USD|GBP|CHF)[^\p{L}]*)?$/iu;
const HEAD = 15; // lines in which a paper says what it is

const cut = (text) => text.split(/\t+|\s{2,}|\s[|¦·]\s/).map((s) => s.trim()).filter(Boolean);
function sortOf(lines) {
  // An invoice that says so in its title is one, whatever else it mentions; "pro forma invoice" is none.
  for (const { text } of lines.slice(0, HEAD)) for (const s of cut(text)) {
    if (s.length > 60) continue;
    const hit = SORTS.find(([, re]) => re.test(s));
    if (hit) return hit[0];
  }
  return lines.some((l) => GIVEN_BACK.test(l.text)) ? 'credit' : '';
}

const SAYS = {
  credit: { word: 'credit note', note: 'This is money back, so I put a minus in front of the amounts.', why: 'It is money back, so I put a minus in front.' },
  offer: { word: 'quotation', note: 'This is a quotation, not an invoice.', why: 'It is only a quotation, not an invoice.' },
  proforma: { word: 'pro forma invoice', note: 'This is a pro forma invoice, so the real one may still come.', why: 'It is only a pro forma invoice.' },
  reminder: { word: 'reminder', note: 'This is a reminder, so its invoice may be in there already.', why: 'It is a reminder, so the invoice may be there already.' },
};
const says = (sort) => SAYS[sort] || null;
const HOME = { credit: /credit|refund|gutschrift|erstattung|storno|avoir|rembours|abono|reembolso|rimbors|terugbeta/, offer: /quot|offer|estimate|angebot|voranschlag|devis|presupuest|preventiv/, proforma: /pro ?forma|quot|offer/, reminder: /remind|mahn|erinner|rappel|overdue/ };
function wantedAs(sort, target) {
  const re = HOME[sort];
  return !re || re.test(fold(target.name || '')) || (target.fields || []).some((f) => re.test(fold(f.label || '')));
}

// --- who has sent it --------------------------------------------------------------------------------
const MAKES = /(?:thank you|thanks|vielen dank|danke|merci|gracias|grazie|bedankt)\b|\b(?:(?:receipt|invoice|purchase|order) from|please (?:pay|transfer)|pay(?:able)? to|payment to|remit to|made out to|zahlbar an|[üu]berweis\p{L}* an|account holder|kontoinhaber|issued by|sold by|sent by|registered (?:in|office|no)|company (?:no|number|reg)|vat (?:reg|no|id|number)|tax (?:id|no)|ust-?id|steuernummer|steuer-nr|hrb|gesch[äa]ftsf[üu]hrer|managing director|directors?:|siret|siren|rcs|tva intra|c\.?i\.?f\b|n\.?i\.?f\b|p\.? ?iva|partita iva|kvk|btw-?(?:nr|id|nummer)|bank details|bankverbindung|sort code)/iu;
const FROM = /^\s*(?:from|seller|vendor|supplier|merchant|issuer|absender|lieferant|verk[äa]ufer|vendeur|[ée]metteur|vendedor|emisor|fornitore|verkoper)\b/i;
const SITE = /(?:www\.|https?:\/\/(?:www\.)?|@)((?:[\p{L}\p{N}-]+\.)+\p{L}{2,})/giu;
const MONEY_SERVICE = /\b(?:stripe|paypal|klarna|visa|mastercard|sumup|square|adyen|worldpay|bank|sparkasse|volksbank)\b/i;
/** A name with its legal form, such as "Quay Tools Ltd": the only names of firms that can be told from other words. */
const legal = (s) => { const t = s.replace(/[\s,;:.!-]+$/, ''), n = shortName(t); return /^[\p{Lu}\d]/u.test(t) && t.length <= 60 && n.length >= 2 && n.length < t.length && n.split(' ').length <= 6 && !/\d{3}|[:@]/.test(t); };
const inside = /(?<![\p{L}\d])((?:\p{Lu}[\p{L}\d'’&.-]*|&|und|and|of) ){1,5}(?:GmbH(?: & Co\.? ?KG)?|AG|KG|UG|OHG|Ltd|Limited|Inc|LLC|Corp|PLC|plc|LLP|SARL|SAS|S\.A\.S|S\.L|S\.r\.l|S\.p\.A|B\.V|BV|N\.V)(?![\p{L}])\.?/gu;

/** @param taken the names behind "Bill to": they are nobody's sender */
function senderOf(lines, taken = []) {
  const no = new Set(taken.map(vendorKey)), found = new Map(), text = lines.filter((l) => l.table === undefined || l.head);
  const last = lines.findLastIndex((l) => leading(l.text.trim())?.role === 'total');
  text.forEach((l, i) => {
    const at = lines.indexOf(l), pieces = l.text.split(/\s*[,;\t|·•]\s*|\s[–-]\s|\s{3,}/).map((s) => s.trim()).filter(Boolean), names = pieces.filter(legal);
    for (const m of l.text.matchAll(inside)) { const name = m[0].replace(/^(?:Please|Pay|To|From|The|and|of|und)\s+/gi, '').replace(/^(?:Pay|To)\s+/i, '').trim(); if (legal(name) && !names.some((n) => n.includes(name) || name.includes(n))) names.push(name); }
    // At the foot of a letter the firm stands with its address in one line, also without its legal form.
    if (!names.length && last >= 0 && at > last && pieces.length >= 3 && /\d/.test(l.text) && /^\p{Lu}[\p{L}'’& .-]{2,40}$/u.test(pieces[0]) && !leading(pieces[0]) && !MONEY_SERVICE.test(pieces[0])) names.push(pieces[0]);
    for (const name of names) {
      const key = vendorKey(name);
      if (!key || no.has(key) || MONEY_SERVICE.test(name)) continue;
      const one = found.get(key) || { name, at, line: l, points: 0 };
      if (MAKES.test(l.text) || FROM.test(l.text) || (i && FROM.test(text[i - 1].text) && /^\S+\s*:?\s*$/.test(text[i - 1].text.trim()))) one.points += 2;
      // Its numbers and its people stand below it.
      else for (const next of [text[i + 1], text[i + 2]]) if (next && !cut(next.text).some(legal) && MAKES.test(next.text) && last >= 0 && lines.indexOf(next) > last) { one.points += 1; break; }
      found.set(key, one);
    }
  });
  const sites = [...lines.map((l) => l.text).join('\n').matchAll(SITE)].map((m) => vendorKey(m[1].split('.').at(-2) || ''));
  for (const [key, one] of found) if (sites.some((s) => s.length > 2 && (s === key || (s.length > 4 && key.startsWith(s)) || (key.length > 4 && s.startsWith(key))))) one.points += 2;
  const names = [...found.values()].sort((a, b) => b.points - a.points || a.at - b.at);
  return { names, sure: names.length < 2 || (names[0].points > 0 && !names[1].points) };
}

// --- several in one file --------------------------------------------------------------------------------
/**
 * @param heads the lines on which a number of its own begins an invoice: [{ n, value }], in their order
 * @returns [[line]], or [] when it is one paper: a list of old invoices has their numbers too, but no total for each
 */
function parts(lines, heads) {
  const own = heads.filter((h, i) => heads.findIndex((x) => x.value === h.value) === i);
  if (own.length < 2) return [];
  const total = (l) => l.table === undefined && leading(l.text.trim())?.role === 'total' && amountsIn(l.text).length > 0, at = own.map((h) => lines.findIndex((l) => l.n === h.n)), out = [];
  let from = 0;
  at.forEach((here, k) => {
    let to = lines.length;
    if (k + 1 < at.length) {
      const until = at[k + 1], end = lines.findLastIndex((l, i) => i > here && i < until && total(l)) + 1 || here + 1;
      // The next one begins with its page, or with the name above its number; what stands before that is the foot of this one.
      const page = lines.findIndex((l, i) => i >= end && l.where === lines[until].where && l.where !== lines[here].where), head = lines.findIndex((l, i) => i >= end && i < until && !/\d|[:@]/.test(l.text) && /^\p{Lu}/u.test(l.text.trim()) && !MAKES.test(l.text));
      to = page >= 0 ? page : head >= 0 ? head : until;
    }
    out.push(lines.slice(from, to));
    from = to;
  });
  return out.every((p) => p.some(total)) ? out : [];
}

module.exports = { sortOf, says, wantedAs, senderOf, parts };
