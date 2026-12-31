'use strict';
// The words that forms, sheets and papers use for the same thing, in English, German, French, Spanish, Italian and Dutch.
//   fold(label) -> 'invoice no'        a label without accents, signs, currency and case, to compare it
//   roleOf(label) -> { role, type, weak }     role '' when it is not known; weak: "Amount" can be the total and something else
//   leading(text) -> { label, role, type, weak, end } | null     the known label at the beginning of a line without a colon
//   typeOfRole(role), vendorKey(name) for comparing firms, TITLES of persons
//   Roles beyond those of a Value in the design: 'ordered' 'delivery' 'birth' (days), 'customerno' 'reference' (numbers), 'unit' 'sum'
//   (price and total of one line), 'quantity' 'item' 'shipping' 'discount' 'tip' 'paid' 'open' 'sub' 'currency' 'category' 'note' 'fax' 'job' 'minutes'.
//   'from' and 'until' (the first and the last day of something),
//   They are kept apart so that a delivery day never lands in the column of the invoice date.
const { words } = require('../evidence/sensitive');
const { shortName } = require('../rules/papers');

const TYPE = { date: 'date', due: 'date', ordered: 'date', delivery: 'date', birth: 'date', from: 'date', until: 'date', start: 'time', end: 'time', total: 'amount', net: 'amount', tax: 'amount', rate: 'number', sub: 'amount', unit: 'amount', sum: 'amount', shipping: 'amount', discount: 'amount', tip: 'amount', paid: 'amount', open: 'amount',
  number: 'code', order: 'code', customerno: 'code', reference: 'code', vendor: 'name', customer: 'name', person: 'name', first: 'name', last: 'name', company: 'name', mail: 'mail', phone: 'phone', fax: 'phone', street: 'address', zip: 'code', town: 'address', country: 'address', address: 'address', region: 'address',
  place: 'text', title: 'text', item: 'text', category: 'text', note: 'text', currency: 'text', job: 'text', quantity: 'number', minutes: 'number', link: 'link' };

// One line for each role. What stands behind "~" is weak: it says the same in most papers, but not in all.
const FAMILIES = `
date: date, invoice date, date of invoice, bill date, billing date, receipt date, issue date, date of issue, date issued, issued, issued on, issued at, document date, purchase date, date of purchase, purchased on, transaction date, statement date, dated, inv date, rechnungsdatum, datum, belegdatum, ausstellungsdatum, quittungsdatum, kaufdatum, datum der rechnung, rechnung vom, belegtag, date de facture, date facture, date de la facture, date de facturation, date d emission, date d achat, emise le, emis le, facture du, le, fecha, fecha de factura, fecha factura, fecha de la factura, fecha de emision, fecha de expedicion, fecha de compra, data, data fattura, data della fattura, data documento, data di emissione, data emissione, data scontrino, data ricevuta, factuurdatum, datum factuur, bondatum, aankoopdatum ~ day, when, tag, jour, dia, giorno, dag
due: due, due date, payment due, payment due date, due by, due on, pay by, please pay by, pay before, payable by, bis zum, bis spatestens, uberweisen bis zum, avant le, antes del, entro il, payment date due, fallig, faellig, fallig am, faellig am, falligkeit, faelligkeit, falligkeitsdatum, faelligkeitsdatum, zahlbar bis, zahlbar bis zum, zu zahlen bis, zahlungsziel, echeance, date d echeance, date echeance, date limite de paiement, a payer avant le, a regler avant le, vencimiento, fecha de vencimiento, fecha vencimiento, vence, vence el, scadenza, data scadenza, data di scadenza, scadenza pagamento, da pagare entro il, vervaldatum, vervaldag, uiterste betaaldatum, te betalen voor, betalen voor
ordered: order date, date of order, ordered on, bestelldatum, auftragsdatum, date de commande, fecha de pedido, fecha del pedido, data ordine, data dell ordine, besteldatum, orderdatum
delivery: delivery date, date of delivery, delivered on, ship date, shipping date, service date, date of service, period, billing period, service period, lieferdatum, leistungsdatum, leistungszeitraum, liefertag, date de livraison, periode, fecha de entrega, periodo, data di consegna, data consegna, leverdatum
birth: date of birth, birth date, dob, birthday, geburtsdatum, geburtstag, date de naissance, fecha de nacimiento, data di nascita, geboortedatum
from: start date, starting date, begin date, beginning date, date from, from date, first day, commencement date, valid from, startdatum, anfangsdatum, beginndatum, gultig ab, gueltig ab, date de debut, date debut, valable a partir du, valable du, fecha de inicio, fecha inicio, valido desde, data di inizio, data inizio, valido dal, begindatum, ingangsdatum, geldig vanaf
until: end date, ending date, finish date, date to, to date, last day, expiry date, expiration date, expires, expires on, expiry, valid until, valid till, valid to, valid through, offer valid until, quote valid until, enddatum, ablaufdatum, gultig bis, gueltig bis, angebot gultig bis, date de fin, date fin, date d expiration, valable jusqu au, valable jusqu a, fecha de fin, fecha fin, valido hasta, fecha de caducidad, data di fine, data fine, data di scadenza offerta, valido fino al, einddatum, geldig tot, geldig tot en met
start: start, start time, begins, begin, beginning, starts, starts at, starting, time, beginn, anfang, uhrzeit, zeit, debut, heure, heure de debut, inicio, hora, hora de inicio, inizio, ora, orario, ora di inizio, aanvang, begintijd, tijd, van ~ from
end: end, end time, ends, ends at, ende, uhrzeit ende, fin, heure de fin, hora de fin, fine, ora di fine, einde, eindtijd ~ until, till, bis, to
total: total, grand total, total paid, total refund, refund total, total credit, credit total, total credited, amount credited, total refunded, refund amount, refunded amount, amount refunded, gutschriftsbetrag, erstattungsbetrag, total estimate, estimated total, total this invoice, invoice total due, total now due, total charged today, total te voldoen, totaal te voldoen, te voldoen, total a percibir, total a cobrar, totale dovuto, gesamt zu zahlen, gesamtbetrag inkl mwst, summe inkl mwst, gesamt inkl mwst, total tva comprise, montant regle, total due, total amount due, amount due, total amount, amount payable, amount to pay, total to pay, total payable, total price, total cost, total charge, total charged, invoice total, order total, total invoice, invoice amount, gross, gross total, total gross, gross amount, total incl vat, total including vat, total inc vat, total incl tax, total including tax, total inc tax, total incl gst, please pay, to pay, gesamt, gesamtbetrag, gesamtsumme, summe, endbetrag, endsumme, rechnungsbetrag, bruttobetrag, brutto, summe brutto, gesamt brutto, gesamtbetrag brutto, zu zahlen, zu zahlender betrag, zahlbetrag, gesamtpreis, summe eur, betrag brutto, total ttc, montant ttc, montant total, montant total ttc, total a payer, net a payer, montant du, montant a payer, ttc, importe total, total factura, total a pagar, total con iva, total iva incluido, total eur, totale, totale fattura, totale documento, totale da pagare, totale complessivo, totale ivato, importo totale, totale eur, totaal, totaalbedrag, totaal te betalen, te betalen, totaal incl btw, totaal inclusief btw, totaal eur, factuurbedrag ~ amount, sum, betrag, montant, importe, importo, bedrag, value, cost, price, preis, prix, precio, prezzo, prijs, paid amount, kosten, ausgabe, ausgaben, expense, fee, fees, parking fee, fare, charge, charges, toll
net: net, net amount, net due this invoice, net this invoice, total net amount, nettobetrag gesamt, summe ohne mwst, gesamt ohne mwst, net total, total net, amount net, net price, total excl vat, total excluding vat, total ex vat, total before tax, total excl tax, total excluding tax, amount before tax, excl vat, exkl mwst, exkl ust, ohne mwst, ohne ust, netto, nettobetrag, summe netto, gesamt netto, netto gesamt, betrag netto, nettosumme, zwischensumme netto, warenwert netto, total ht, montant ht, total hors taxes, montant hors taxes, hors taxes, ht, total net ht, base imponible, base, importe neto, neto, total sin iva, imponibile, totale imponibile, totale netto, netto totale, importo netto, totaal excl btw, totaal exclusief btw, netto bedrag, totaal netto, subtotaal excl btw ~ taxable amount
sub: subtotal, sub total, zwischensumme, sous total, sous total ht, subtotale, subtotaal, taxable
tax: tax, vat, sales tax, gst, hst, vat amount, tax amount, total vat, total tax, vat total, amount of vat, includes vat, including vat, incl vat, inc vat, of which vat, vat included, plus vat, mwst, ust, mehrwertsteuer, umsatzsteuer, mwst betrag, ust betrag, steuerbetrag, steuer, zzgl mwst, zzgl ust, enthaltene mwst, enth mwst, inkl mwst, davon mwst, darin enthaltene mwst, summe mwst, gesamt mwst, tva, montant tva, total tva, dont tva, iva, cuota iva, cuota, importe iva, total iva, imposta, importo iva, totale iva, di cui iva, btw, btw bedrag, totaal btw, bedrag btw, waarvan btw
rate: vat rate, tax rate, rate of vat, mwst satz, ust satz, steuersatz, mehrwertsteuersatz, taux tva, taux de tva, taux, tipo iva, tipo de iva, tipo impositivo, aliquota, aliquota iva, btw tarief, btw percentage, vat percent, tax percent
number: quotation, quotation no, quote no, quote number, estimate no, estimate number, angebotsnummer, angebot nr, devis n, devis no, presupuesto n, presupuesto no, preventivo n, offertenummer, offerte nr, credit note, credit note no, credit note number, credit memo, gutschrift nr, gutschriftsnummer, gutschrift, stornorechnung nr, facture d avoir n, avoir n, avoir no, avoir, factura rectificativa, abono n, nota de credito, nota di credito n, nota di credito, creditnota, creditfactuur, invoice number, invoice no, invoice num, invoice nr, invoice id, invoice, inv no, inv number, inv, receipt number, receipt no, receipt id, receipt, bill number, bill no, document number, document no, voucher no, voucher number, tax invoice, tax invoice no, rechnungsnummer, rechnungsnr, rechnungs nr, rechnung nr, rechnung nummer, rechnung no, rechnung, belegnummer, belegnr, beleg nr, beleg nummer, bon nr, bonnummer, quittungsnummer, quittung nr, re nr, numero de facture, numero facture, facture n, facture no, facture numero, n de facture, n facture, no facture, facture, numero de factura, numero factura, n de factura, n factura, no factura, factura n, factura no, factura numero, factura num, factura, numero fattura, n fattura, nr fattura, fattura n, fattura no, fattura nr, fattura numero, fattura, numero documento, ricevuta fiscale n, ricevuta n, ricevuta, scontrino n, recibo n, recibo no, ticket n, recu n, quittung, factuurnummer, factuurnr, factuur nr, factuur nummer, factuur no, factuur, bon nummer ~ number, no, nr, document, beleg, numero
order: order number, order no, order nr, order id, order, purchase order, po number, po no, po, bestellnummer, bestellnr, bestell nr, bestellung nr, auftragsnummer, auftragsnr, auftrags nr, auftrag nr, numero de commande, commande n, commande no, n de commande, commande, numero de pedido, pedido n, pedido no, n de pedido, pedido, numero ordine, ordine n, ordine nr, n ordine, ordine, bestelnummer, ordernummer, bestelling nr
customerno: customer number, customer no, customer id, customer nr, client number, client no, client id, kundennummer, kundennr, kunden nr, kunde nr, numero client, n client, no client, client n, numero de cliente, n cliente, cliente n, codice cliente, numero cliente, klantnummer, klantnr, debiteurnummer
reference: reference, reference no, reference number, your reference, our reference, ref, ref no, referenz, referenznummer, ihr zeichen, unser zeichen, zeichen, reference client, referencia, riferimento, referentie, kenmerk, uw referentie
vendor: vendor, vendor name, supplier, supplier name, seller, sold by, merchant, merchant name, payee, issued by, shop, store, paid to, provider, lieferant, lieferantenname, verkaufer, verkaeufer, handler, haendler, rechnungssteller, aussteller, zahlungsempfanger, zahlungsempfaenger, geschaft, geschaeft, laden, fournisseur, vendeur, emetteur, commercant, proveedor, vendedor, emisor, comercio, fornitore, venditore, emittente, negozio, leverancier, verkoper, winkel ~ company, firm, firma, from, who, von, de, da, sender, societe, empresa, ditta, azienda, bedrijf
customer: customer, customer name, client, client name, buyer, bill to, billed to, billing name, invoice to, invoiced to, sold to, ship to, kunde, kundenname, kunden name, rechnungsempfanger, rechnungsempfaenger, rechnung an, empfanger, empfaenger, kaufer, kaeufer, nom du client, destinataire, facture a, acheteur, cliente, nombre del cliente, destinatario, nome cliente, intestatario, comprador, facturar a, klant, klantnaam, factuur aan, aan
person: name, full name, your name, contact, contact name, contact person, person, guest, guest name, participant, attendee, member, applicant, applicant name, vollstandiger name, vor und nachname, vorname und nachname, vorname nachname, ansprechpartner, gast, teilnehmer, nom complet, nom et prenom, prenom et nom, contact client, invite, nombre completo, nombre y apellidos, persona de contacto, invitado, nome completo, nome e cognome, cognome e nome, ospite, partecipante, volledige naam, naam, contactpersoon, deelnemer
first: first name, firstname, given name, given names, forename, first, vorname, vornamen, rufname, prenom, prenoms, nombre, nombres, nome, voornaam, voornamen
last: last name, lastname, surname, family name, last, nachname, familienname, zuname, nom, nom de famille, apellido, apellidos, cognome, achternaam, familienaam
company: company name, employer, organisation, organization, organisation name, organization name, business name, business, unternehmen, firmenname, arbeitgeber, organisme, entreprise, nom de l entreprise, raison sociale, nombre de la empresa, razon social, organizacion, ragione sociale, nome azienda, organizzazione, bedrijfsnaam, organisatie, werkgever ~ company, firma, firm, societe, empresa, ditta, azienda, bedrijf
mail: email, e mail, mail, email address, e mail address, mail address, contact email, your email, email id, e mail adresse, email adresse, mailadresse, mail adresse, adresse mail, adresse email, adresse e mail, courriel, adresse courriel, correo, correo electronico, direccion de correo, direccion de correo electronico, indirizzo email, indirizzo e mail, posta elettronica, e mailadres, emailadres, mailadres
phone: phone, phone number, phone no, telephone, telephone number, telephone no, tel, tel no, mobile, mobile number, mobile phone, cell, cell phone, contact number, your phone, telefon, telefonnummer, telefonnr, telefon nr, tel nr, handy, handynummer, mobil, mobilnummer, mobiltelefon, rufnummer, numero de telephone, tel portable, portable, mobile portable, telefono, numero de telefono, telefono movil, movil, numero di telefono, cellulare, numero cellulare, telefoon, telefoonnummer, telefoonnr, mobiel, mobiel nummer
fax: fax, fax no, fax number, telefax, faxnummer
street: street, street address, address line 1, address 1, street and number, street name, strasse, str, strasse und hausnummer, strasse hausnummer, strasse nr, rue, numero et rue, adresse ligne 1, calle, calle y numero, domicilio, via, via e numero, straat, straat en huisnummer, straatnaam
address: address, postal address, mailing address, home address, full address, billing address, delivery address, shipping address, anschrift, adresse, postanschrift, rechnungsadresse, lieferadresse, adresse postale, adresse complete, direccion, direccion postal, indirizzo, adres, postadres
zip: zip, zip code, postcode, post code, postal code, plz, postleitzahl, code postal, cp, codigo postal, cap, codice postale
town: city, town, town city, city town, ort, stadt, wohnort, ville, localite, commune, ciudad, localidad, poblacion, municipio, citta, comune, localita, plaats, woonplaats, stad
region: state, province, region, county, bundesland, departement, provincia, provincie
country: country, land, pays, pais, paese, nazione
place: place, location, venue, where, room, veranstaltungsort, treffpunkt, raum, lieu, salle, endroit, lugar, sala, luogo, sede, locatie, zaal
title: title, event, subject, topic, appointment, what, occasion, summary, titel, termin, betreff, veranstaltung, anlass, thema, titre, evenement, objet, sujet, titulo, evento, asunto, titolo, oggetto, gebeurtenis, onderwerp, afspraak
item: item, description, article, product, service, details, bezeichnung, beschreibung, artikel, leistung, produkt, position, verwendungszweck, designation, article produit, produit, prestation, descripcion, concepto, articulo, producto, descrizione, articolo, prodotto, omschrijving
quantity: quantity, qty, count, units, pieces, menge, anzahl, stuck, stueck, stk, quantite, qte, cantidad, cant, quantita, qta, aantal
unit: unit price, price per unit, price each, each, rate per unit, einzelpreis, stuckpreis, stueckpreis, e preis, prix unitaire, pu, p u, pu ht, prix unitaire ht, precio unitario, prezzo unitario, stukprijs, eenheidsprijs, prijs per stuk
sum: line total, item total, extended, gesamtpreis position, positionssumme, montant ligne, importe linea, totale riga, regeltotaal
shipping: shipping, postage, delivery, freight, delivery charge, shipping cost, shipping costs, shipping and handling, postage and packing, versand, versandkosten, porto, lieferkosten, fracht, frais de port, livraison, frais de livraison, port, gastos de envio, envio, portes, spedizione, spese di spedizione, trasporto, verzendkosten, verzending, bezorgkosten
discount: discount, rebate, voucher, coupon, less discount, rabatt, skonto, nachlass, gutschein, remise, rabais, reduction, descuento, sconto, korting
tip: tip, gratuity, service charge, trinkgeld, pourboire, propina, mancia, coperto, fooi
paid: paid, amount paid, cash, card, tendered, cash tendered, amount tendered, change, change due, deposit, deposit paid, prepaid, payment, payment received, received, balance before, previous balance, balance brought forward, credit card, debit card, visa, mastercard, given, bar, gegeben, bar gegeben, ruckgeld, rueckgeld, wechselgeld, anzahlung, bereits bezahlt, bezahlt, ec karte, girocard, karte, kartenzahlung, zuruck, zurueck, especes, rendu, rendu monnaie, monnaie, acompte, carte bancaire, cb, regle, deja regle, efectivo, entregado, cambio, anticipo, tarjeta, pagado, contanti, resto, acconto, carta, bancomat, pagato, pagamento contante, contant, wisselgeld, terug, aanbetaling, betaald, pin, pinnen
open: balance due, balance, outstanding, outstanding balance, remaining balance, restbetrag, offener betrag, reste a payer, saldo, resto a pagar, resto da pagare, openstaand bedrag, resterend bedrag
currency: currency, wahrung, waehrung, devise, moneda, divisa, valuta
category: category, account, type, project, department, cost centre, cost center, tag name, kategorie, konto, kostenstelle, projekt, art, abteilung, rubrik, categorie, compte, projet, type de depense, categoria, proyecto, tipo, cuenta, progetto, conto, reparto, project code, afdeling, soort, rekening
note: note, notes, comment, comments, remark, remarks, notiz, notizen, bemerkung, bemerkungen, anmerkung, anmerkungen, kommentar, notes diverses, remarque, remarques, commentaire, nota, notas, observaciones, comentario, note varie, osservazioni, opmerking, opmerkingen, notitie, memo
job: job title, job, occupation, position title, role, beruf, funktion, fonction, poste, metier, cargo, puesto, profesion, ruolo, professione, qualifica, functie, beroep
minutes: minutes, duration, dauer, dauer minuten, duree, duracion, durata, duur
link: website, web, url, homepage, site, site web, link, internet, webseite, pagina web, sito, sito web`;

const strong = new Map(), weak = new Map();
for (const l of FAMILIES.trim().split('\n')) {
  const [, role, sure, less = ''] = /^(\w+): ([^~]*)(?:~(.*))?$/.exec(l);
  const put = (map, list) => list.split(',').map((w) => w.trim()).filter(Boolean).forEach((w) => { if (!strong.has(w) && !map.has(w)) map.set(w, role); });
  put(strong, sure);
  put(weak, less);
}

const COINS = /\b(?:eur|euros?|usd|gbp|chf|sek|nok|dkk|pln|czk|aud|cad|dollars?|pounds?)\b/g;
/** "Invoice No.:", "invoiceNo" and "Facture N° " as plain small words. */
function fold(label) {
  let s = String(label).replace(/MwSt/g, 'Mwst').replace(/USt/g, 'Ust').replace(/[°º]/g, ' ').replace(/([\p{L}])\(s\)/gu, '$1');
  if (!/[\s.:_-]/.test(s.trim())) s = s.replace(/([a-z])([A-Z])/g, '$1 $2'); // the names of boxes: invoiceDate
  else s = s.replace(/(\p{Lu})\p{Lu}*(?=\p{Ll})/gu, (x) => x.charAt(0) + x.slice(1).toLowerCase());
  return words(s.toLowerCase()).replace(/\s+/g, ' ').trim();
}
const FILLER = /\b(?:please enter|enter|required|optional|the|your|our|ihre?|votre|su|suo|uw|in|en|excl shipping|zzgl|plus|zuzuglich|zuzueglich)\b/g;
/** The same without what does not change its sense: a currency, a rate, "please enter". */
const core = (f) => f.replace(COINS, ' ').replace(FILLER, ' ').replace(/\b\d+(?: \d+)?\b/g, ' ').replace(/\s+/g, ' ').trim();

/** "Date of birth (MM/DD/YYYY)": how it wants the day is no part of what it asks for. */
const HOW = /[\s([]+(?:d{1,2}|t{1,2}|j{1,2}|m{1,4}|y{4}|j{4}|a{4})[./ -]+(?:d{1,2}|t{1,2}|m{1,4}|j{1,2})[./ ,-]+(?:y{2,4}|j{2,4}|a{2,4}|d{1,2}|t{1,2})[\])]?\s*[:*]?\s*$/i;
/** "Total inkl. MwSt" and "Betrag exkl. USt", in all the ways that nobody can list: with the tax it is the total, and without it the net amount. */
const SUMS = '(?:grand |sub ?|gesamt|rechnungs|end|zwischen)?(?:total|totale|totaal|summe|betrag|preis|amount|price|montant|prix|importe|importo|bedrag|gesamt)', TAXES = '(?:vat|tax|gst|mwst|mehrwertsteuer|ust|umsatzsteuer|steuer|tva|iva|btw)';
const WITH = new RegExp(`^${SUMS}(?: \\p{L}+)? (?:(?:incl|including|inkl|inklusive|inc|inclusief)(?: ${TAXES})?|(?:einschl|incluido|con|with|mit) ${TAXES})$`, 'u'), WITHOUT = new RegExp(`^${SUMS}(?: \\p{L}+)? (?:(?:excl|excluding|exkl|exklusive|exclusief)(?: ${TAXES})?|(?:ex|ohne|without|before|sin|senza|hors) ${TAXES})$`, 'u');
const cache = new Map();
function look(f) {
  for (const w of new Set([f, core(f), core(f).replace(/\b(?:of|der|die|das|des|de|del|della|di|la|le|van|von|zum)\b/g, ' ').replace(/\s+/g, ' ').trim()])) {
    if (!w) continue;
    if (strong.has(w)) return { role: strong.get(w), type: TYPE[strong.get(w)], weak: false };
    if (weak.has(w)) return { role: weak.get(w), type: TYPE[weak.get(w)], weak: true };
    if (WITH.test(w)) return { role: 'total', type: 'amount', weak: false };
    if (WITHOUT.test(w)) return { role: 'net', type: 'amount', weak: false };
  }
  return { role: '', type: '', weak: false };
}
function roleOf(label) {
  const key = String(label).slice(0, 80);
  if (cache.size > 2000) cache.clear();
  if (!cache.has(key)) cache.set(key, Object.freeze(look(fold(key.replace(HOW, '')))));
  return cache.get(key);
}
const typeOfRole = (role) => TYPE[role] || '';

const LONGEST = 6; // words
/** The longest known label at the beginning, however it is written: "Invoice No. 1043" and "Total (EUR) 12.00". */
function leading(text) {
  const pieces = [...String(text).matchAll(/\S+/g)].slice(0, LONGEST);
  if (!pieces.length || !(/^[\p{L}(]/u.test(pieces[0][0]) || /^\d{1,2}(?:[.,]\d{1,2})?\s?%/.test(text))) return null;
  for (let n = pieces.length; n > 0; n--) {
    const end = pieces[n - 1].index + pieces[n - 1][0].length, label = text.slice(0, end), f = fold(label);
    if (!f || /\d|[$€£]/.test(label.replace(/\d{1,2}(?:[.,]\d{1,2})?\s?%/g, ''))) continue; // a figure belongs to the value, only a rate to the label
    const got = look(f);
    if (got.role) return { label: label.replace(/[\s:：.#–-]+$/u, ''), end, ...got };
  }
  return null;
}

const TITLES = /^(?:mrs?|ms|miss|mx|dr|prof|sir|dame|herrn?|frau|dipl ing|ing|med|m|mme|mlle|monsieur|madame|sr|sra|srta|don|dona|sig|sigra|sig ra|dott|dott ssa|ssa|avv|dhr|mevr|mevrouw|meneer)$/;
/** A firm without its legal form, for comparing: "Harbour Print GmbH" is "HARBOUR PRINT". */
const vendorKey = (name) => words(shortName(String(name))).replace(/ /g, '');

module.exports = { fold, core, roleOf, leading, typeOfRole, vendorKey, TITLES, TYPE };
