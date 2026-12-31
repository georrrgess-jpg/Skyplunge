'use strict';
// Made-up papers with a written-out key, for the tests of "Carry over". The firms are invented, the addresses are at
// example.com, and no number belongs to anybody. In a key: a text is the value that is right; a list means that it cannot be
// told, and these are the readings to offer; '' means that the paper does not say it, so nothing may be sure there.
//   PAPERS  one record each, 40 as typed and 20 as the text recognition gives them (scan: true, tabs between columns)
//   PEOPLE, DATES  several records each
//   source(paper) -> a Source as in section 4 of DESIGN-carry.md
const PAPERS = [];
const paper = (name, lang, text, key, more = {}) => PAPERS.push({ name, lang, text: text.replace(/^\n|\n\s*$/g, ''), key, ...more });

// --- English -------------------------------------------------------------------------------------
paper('en-invoice', 'en', `
Harbour Print Ltd
12 Quay Street, Northwick NW9 9ZZ
Invoice
Invoice number: HP-2041
Invoice date: 14 March 2026
Due date: 13 April 2026
500 flyers A5    165.50
Subtotal    165.50
VAT 20%    33.10
Total due    £198.60
Thank you for your business`, { vendor: 'Harbour Print Ltd', number: 'HP-2041', date: '2026-03-14', due: '2026-04-13', net: '165.50', tax: '33.10', total: '198.60', town: 'Northwick', zip: 'NW9 9ZZ' });
paper('en-us-invoice', 'en', `
BLUE LAMP ELECTRIC LLC
INVOICE #88210
Date: 04/27/2026
Payment due: 05/27/2026
Bill to: Orchard Lane Bakery
Labor    $450.00
Parts    $120.25
Subtotal    $570.25
Sales tax (8%)    $45.62
Total    $615.87`, { vendor: 'BLUE LAMP ELECTRIC LLC', number: '88210', date: '2026-04-27', due: '2026-05-27', net: '570.25', tax: '45.62', total: '615.87', customer: 'Orchard Lane Bakery' });
paper('en-open-date', 'en', `
Fern & Co. Stationery
Invoice No. 5512
Date 03/04/2026
Net 40.00
VAT 8.00
Total 48.00 GBP`, { number: '5512', date: ['2026-04-03', '2026-03-04'], net: '40.00', tax: '8.00', total: '48.00' });
paper('en-date-by-other', 'en', `
Fern & Co. Stationery
Invoice No. 5530
Invoice date 05/06/2026
Due date 25/06/2026
Total 91.20 GBP`, { number: '5530', date: '2026-06-05', due: '2026-06-25', total: '91.20', net: '', tax: '' });
paper('en-date-by-weekday', 'en', `
Grey Heron Tools Ltd
Invoice 7001
Date: Friday 03/04/2026
Total £12.40`, { vendor: 'Grey Heron Tools Ltd', number: '7001', date: '2026-04-03', total: '12.40' });
paper('en-till', 'en', `
CORNER CAFE
Table 4
22/02/2026 13:07
2 x Flat white   6.80
1 x Carrot cake   4.20
SUBTOTAL   11.00
TIP   1.50
TOTAL   £12.50
CASH TENDERED   20.00
CHANGE   7.50`, { date: '2026-02-22', total: '12.50' });
paper('en-card-till', 'en', `
Millbrook Hardware
Receipt 0093311
2026-01-19  10:42
Paint brush      3.99
Masking tape     2.49
Total            6.48
VISA ************9999   6.48
Change due 0.00`, { date: '2026-01-19', number: '0093311', total: '6.48' });
paper('en-credit', 'en', `
Harbour Print Ltd
Credit note CN-118
Date 2 February 2026
Refund for order 7781
Net (100.00)
VAT (20.00)
Total (120.00) GBP`, { vendor: 'Harbour Print Ltd', number: 'CN-118', date: '2026-02-02', net: '-100.00', tax: '-20.00', total: '-120.00', order: '7781' });
paper('en-two-totals', 'en', `
Tallow Candles Ltd
Invoice 31
Date 1 May 2026
Total goods 80.00
Total to pay 96.00
VAT 16.00`, { vendor: 'Tallow Candles Ltd', number: '31', date: '2026-05-01', tax: '16.00', total: '96.00' });
paper('en-wrong-sum', 'en', `
Quill Office Supply Ltd
Invoice number 908
Invoice date 9 June 2026
Net 100.00
VAT 20.00
Total 210.00 GBP`, { vendor: 'Quill Office Supply Ltd', number: '908', date: '2026-06-09', net: ['100.00'], tax: ['20.00'], total: ['210.00'] });
paper('en-thousands', 'en', `
Northwick Roofing Ltd
Invoice: 2026-014
Dated: 30 January 2026
Net amount: £12,450.00
VAT @ 20%: £2,490.00
Amount due: £14,940.00`, { vendor: 'Northwick Roofing Ltd', number: '2026-014', date: '2026-01-30', net: '12450.00', tax: '2490.00', total: '14940.00' });
paper('en-heads', 'en', `
Willow Garden Services Ltd
Invoice no.    Date    Customer no.    Order no.
4417    21 April 2026    C-88    PO-6620
Hedge trimming    60.00
Net    60.00
VAT    12.00
Total    72.00 GBP`, { vendor: 'Willow Garden Services Ltd', number: '4417', date: '2026-04-21', order: 'PO-6620', net: '60.00', tax: '12.00', total: '72.00' });
paper('en-paid', 'en', `
Ashby Print Works Ltd
Invoice 611
Date 3 March 2026
Total 300.00 GBP
Deposit paid 100.00
Balance due 200.00`, { vendor: 'Ashby Print Works Ltd', number: '611', date: '2026-03-03', total: '300.00' });
paper('en-mail', 'en', `
Hi,
attached is our bill for the spring order.
Invoice number: 1200-B
Amount due: 75.50 EUR
Please pay by 12 June 2026.
Best regards
Dana Fox
Copper Kettle Ltd
dana.fox@example.com
+44 20 5550 1234`, { number: '1200-B', total: '75.50', due: '2026-06-12', mail: 'dana.fox@example.com', phone: '+44 20 5550 1234' });
paper('en-utility', 'en', `
Brightwater Utilities
Your bill
Bill date: 28 February 2026
Bill number: 77120093
Previous balance    54.10
Payment received    -54.10
Charges this month    61.35
Total amount due    £61.35
Due by 20 March 2026`, { number: '77120093', date: '2026-02-28', total: '61.35', due: '2026-03-20' });
// --- German --------------------------------------------------------------------------------------
paper('de-rechnung', 'de', `
Hafendruck GmbH
Kaistraße 12
99999 Nordhafen
Rechnung
Rechnungsnummer: 2026-0341
Rechnungsdatum: 14.03.2026
Kundennummer: 5512
Nettobetrag    1.000,00 €
19 % MwSt.    190,00 €
Gesamtbetrag    1.190,00 €
Zahlbar bis 28.03.2026`, { vendor: 'Hafendruck GmbH', number: '2026-0341', date: '2026-03-14', due: '2026-03-28', net: '1000.00', tax: '190.00', total: '1190.00', town: 'Nordhafen', zip: '99999' });
paper('de-bon', 'de', `
Bäckerei Morgenstern
Datum: 03.04.2026  Uhrzeit: 08:12
Brot    3,80
Brötchen    2,40
SUMME EUR    6,20
Gegeben BAR    10,00
Rückgeld    3,80
Bon-Nr. 4471`, { date: '2026-04-03', number: '4471', total: '6.20' });
paper('de-gutschrift', 'de', `
Lampenhaus Blau GmbH
Gutschrift Nr. G-77
Datum: 5. Februar 2026
Netto    -50,00 €
MwSt. 19 %    -9,50 €
Gesamt    -59,50 €`, { vendor: 'Lampenhaus Blau GmbH', number: 'G-77', date: '2026-02-05', net: '-50.00', tax: '-9.50', total: '-59.50' });
paper('de-zwischensumme', 'de', `
Gartenbau Weide GmbH
Rechnung Nr.: 88/2026
Datum: 21. April 2026
Zwischensumme    84,03 €
zzgl. 19% USt.    15,97 €
Rechnungsbetrag    100,00 €
Bitte überweisen Sie bis zum 05.05.2026`, { vendor: 'Gartenbau Weide GmbH', number: '88/2026', date: '2026-04-21', net: '84.03', tax: '15.97', total: '100.00', due: '2026-05-05' });
paper('de-bank', 'de', `
Papier Kraus GmbH
Rechnung 1207
vom 11.05.2026
Gesamtsumme: 238,00 €
IBAN: DE00 0000 0000 0000 0000 00
BIC: XXXXDEXX`, { vendor: 'Papier Kraus GmbH', number: '1207', date: '2026-05-11', total: '238.00', net: '', tax: '' });
paper('de-minus-hinten', 'de', `
Hafendruck GmbH
Stornorechnung
Rechnungs-Nr. 2026-0399
Rechnungsdatum 30.04.2026
Netto    200,00- €
MwSt    38,00- €
Gesamtbetrag    238,00- €`, { vendor: 'Hafendruck GmbH', number: '2026-0399', date: '2026-04-30', net: '-200.00', tax: '-38.00', total: '-238.00' });
paper('de-kopf', 'de', `
Bürobedarf Linde AG
Rechnungsnr.    Datum    Kundennr.
70015    02.03.2026    1188
Summe netto    45,00
Umsatzsteuer 19%    8,55
Endbetrag    53,55 EUR`, { vendor: 'Bürobedarf Linde AG', number: '70015', date: '2026-03-02', net: '45.00', tax: '8.55', total: '53.55' });
// --- French --------------------------------------------------------------------------------------
paper('fr-facture', 'fr', `
Imprimerie du Port SARL
Facture n° F-2026-19
Date de facture : 7 mars 2026
Date d'échéance : 6 avril 2026
Total HT    250,00 €
TVA 20 %    50,00 €
Total TTC    300,00 €`, { vendor: 'Imprimerie du Port SARL', number: 'F-2026-19', date: '2026-03-07', due: '2026-04-06', net: '250.00', tax: '50.00', total: '300.00' });
paper('fr-espaces', 'fr', `
Menuiserie Aubépine SAS
Facture N° 1042
Date : 19/02/2026
Montant HT : 1 250,00 €
TVA : 250,00 €
Net à payer : 1 500,00 €`, { vendor: 'Menuiserie Aubépine SAS', number: '1042', date: '2026-02-19', net: '1250.00', tax: '250.00', total: '1500.00' });
paper('fr-ticket', 'fr', `
CAFE DES TILLEULS
12/01/2026 14:20
Menu du jour   15,50
Café   2,20
TOTAL   17,70 €
Espèces   20,00
Rendu   2,30`, { date: ['2026-01-12', '2026-12-01'], total: '17.70' });
paper('fr-avoir', 'fr', `
Imprimerie du Port SARL
Avoir n° AV-03
Date : 28/02/2026
Total TTC    -36,00 €`, { vendor: 'Imprimerie du Port SARL', number: 'AV-03', date: '2026-02-28', total: '-36.00', net: '', tax: '' });
paper('fr-echeance', 'fr', `
Atelier Genêt SARL
Facture 77-B
Date : 05/03/2026
Échéance : 04/04/2026
Montant total : 84,00 €`, { vendor: 'Atelier Genêt SARL', number: '77-B', date: '2026-03-05', due: '2026-04-04', total: '84.00' });
paper('fr-lettre', 'fr', `
Le Lavoir Bleu
Facture : 3009
Le 2 avril 2026
Sous-total    41,67
TVA    8,33
Total à payer    50,00 EUR`, { number: '3009', date: '2026-04-02', net: '41.67', tax: '8.33', total: '50.00' });
// --- Spanish -------------------------------------------------------------------------------------
paper('es-factura', 'es', `
Imprenta del Muelle S.L.
Factura n.º: 2026/88
Fecha de factura: 16 de marzo de 2026
Fecha de vencimiento: 15 de abril de 2026
Base imponible    100,00 €
IVA 21%    21,00 €
Total a pagar    121,00 €`, { vendor: 'Imprenta del Muelle S.L.', number: '2026/88', date: '2026-03-16', due: '2026-04-15', net: '100.00', tax: '21.00', total: '121.00' });
paper('es-recibo', 'es', `
Cafetería La Encina
Fecha: 23/05/2026   Hora: 10:15
Tostada   2,50
Café   1,40
TOTAL   3,90 €
Efectivo   5,00
Cambio   1,10`, { date: '2026-05-23', total: '3.90' });
paper('es-miles', 'es', `
Reformas Olivar S.A.
Factura núm. 415
Fecha: 30/01/2026
Subtotal    2.400,00 €
IVA    504,00 €
Importe total    2.904,00 €`, { vendor: 'Reformas Olivar S.A.', number: '415', date: '2026-01-30', net: '2400.00', tax: '504.00', total: '2904.00' });
paper('es-abierta', 'es', `
Librería Azahar S.L.
Factura 12
Fecha: 04/05/2026
Total: 33,00 €`, { vendor: 'Librería Azahar S.L.', number: '12', date: ['2026-05-04', '2026-04-05'], total: '33.00' });
// --- Italian -------------------------------------------------------------------------------------
paper('it-fattura', 'it', `
Tipografia del Molo S.r.l.
Fattura n. 91/2026
Data fattura: 18 marzo 2026
Scadenza: 17 aprile 2026
Imponibile    300,00 €
IVA 22%    66,00 €
Totale da pagare    366,00 €`, { vendor: 'Tipografia del Molo S.r.l.', number: '91/2026', date: '2026-03-18', due: '2026-04-17', net: '300.00', tax: '66.00', total: '366.00' });
paper('it-scontrino', 'it', `
BAR GIRASOLE
26/03/2026 07:55
Cappuccino   1,60
Cornetto   1,40
TOTALE EURO   3,00
CONTANTI   5,00
RESTO   2,00`, { date: '2026-03-26', total: '3.00' });
paper('it-grande', 'it', `
Ceramiche Alba S.p.A.
Fattura numero: 5003
Data: 27/04/2026
Totale imponibile    1.500,00
IVA    330,00
Totale fattura    1.830,00 EUR`, { vendor: 'Ceramiche Alba S.p.A.', number: '5003', date: '2026-04-27', net: '1500.00', tax: '330.00', total: '1830.00' });
// --- Dutch ---------------------------------------------------------------------------------------
paper('nl-factuur', 'nl', `
Drukkerij De Kade B.V.
Factuurnummer: 20260045
Factuurdatum: 13 maart 2026
Vervaldatum: 12 april 2026
Subtotaal    400,00
BTW 21%    84,00
Totaal    € 484,00`, { vendor: 'Drukkerij De Kade B.V.', number: '20260045', date: '2026-03-13', due: '2026-04-12', net: '400.00', tax: '84.00', total: '484.00' });
paper('nl-bon', 'nl', `
Bakkerij Zonnig
Datum 29-01-2026
Brood   2,95
Totaal   2,95
Contant   5,00
Wisselgeld   2,05`, { date: '2026-01-29', total: '2.95' });
paper('nl-te-betalen', 'nl', `
Fietsenmaker Spaak B.V.
Factuur 341
Datum: 24-04-2026
Totaal excl. btw    50,00
BTW    10,50
Te betalen    60,50 EUR`, { vendor: 'Fietsenmaker Spaak B.V.', number: '341', date: '2026-04-24', net: '50.00', tax: '10.50', total: '60.50' });
// --- Forms and letters -----------------------------------------------------------------------------
paper('en-form', 'en', `
Membership form
First name: Dana
Last name: Fox
E-mail: Dana.Fox@example.com
Phone: 020 5550 1234
Street: 4 Mill Lane
Town: Northwick
Postcode: NW9 9ZZ
Passport no.: C00000000`, { first: 'Dana', last: 'Fox', mail: 'dana.fox@example.com', phone: '020 5550 1234', town: 'Northwick', zip: 'NW9 9ZZ' }, { what: 'form' });
paper('de-formular', 'de', `
Anmeldung
Vorname: Jonas
Nachname: Reiher
E-Mail: jonas.reiher@example.com
Telefon: 040 5550 777
Ort: Nordhafen
PLZ: 99999`, { first: 'Jonas', last: 'Reiher', mail: 'jonas.reiher@example.com', phone: '040 5550 777', town: 'Nordhafen', zip: '99999' }, { what: 'form' });

// --- as the text recognition gives them -----------------------------------------------------------------
const scan = (name, lang, text, key, more = {}) => paper(name, lang, text, key, { scan: true, ...more });
scan('scan-en-sums', 'en', `
HARBOUR PRINT LTD
INVOICE
Invoice No\tHP-2077
Date\t17 March 2026
Net\t80.00
VAT 20%\t16.00
TOTAL\t96.00`, { vendor: 'HARBOUR PRINT LTD', number: 'HP-2077', date: '2026-03-17', net: '80.00', tax: '16.00', total: '96.00' });
scan('scan-en-single', 'en', `
Corner Cafe
21/02/2026
Total\t8.40`, { date: ['2026-02-21'], total: ['8.40'] });
scan('scan-en-smudge', 'en', `
Grey Heron Tools Ltd
lnvoice 7O11
Date 23/01/2026
Net\t50.00
VAT\t1O.00
Total\t60.00`, { vendor: 'Grey Heron Tools Ltd', net: ['50.00'], tax: '', total: ['60.00'], number: '' }, { unsure: ['1O.00', '7O11'] });
scan('scan-en-unsure', 'en', `
Quill Office Supply
Invoice 455
Date 12 April 2026
Net\t70.00
VAT\t14.00
Total\t84.00`, { net: '70.00', tax: '14.00', total: ['84.00'] }, { unsure: ['84.00'] });
scan('scan-en-misread', 'en', `
Millbrook Hardware
19 January 2026
Subtotal\t30.00
VAT 20%\t6.00
Total\t86.00`, { net: ['30.00'], tax: ['6.00'], total: ['86.00', '36.00'] });
scan('scan-en-twice', 'en', `
BLUE LAMP ELECTRIC
Invoice 90 Date 5 May 2026
Total\t$44.10
Card payment\t$44.10
Amount paid\t$44.10`, { total: '44.10' });
scan('scan-de-sums', 'de', `
Hafendruck GmbH
Rechnungsnummer\t2026-0412
Rechnungsdatum\t22.05.2026
Nettobetrag\t300,00 €
MwSt. 19 %\t57,00 €
Gesamtbetrag\t357,00 €`, { vendor: 'Hafendruck GmbH', net: '300.00', tax: '57.00', total: '357.00', date: '2026-05-22' });
scan('scan-de-bon', 'de', `
Bäckerei Morgenstern
12.03.2026  09:40
SUMME\tEUR 4,60
BAR\tEUR 5,00
ZURÜCK\tEUR 0,40`, { total: ['4.60'], date: '2026-03-12' });
scan('scan-de-punkt', 'de', `
Papier Kraus GmbH
Rechnung 1311
Datum 19.02.2026
Gesamtbetrag\t1.19O,00 €`, { vendor: 'Papier Kraus GmbH', total: '' }, { unsure: ['1.19O,00'] });
scan('scan-de-komma-weg', 'de', `
Lampenhaus Blau
Rechnung 209
Datum 03.02.2026
Netto\t100,00
MwSt\t19,00
Gesamt\t11900`, { net: ['100.00'], tax: ['19.00'], total: ['11900.00', '119.00'] });
scan('scan-fr-sommes', 'fr', `
IMPRIMERIE DU PORT
Facture N° 88
Date\t14/02/2026
Total HT\t60,00
TVA 20%\t12,00
Total TTC\t72,00 €`, { net: '60.00', tax: '12.00', total: '72.00', date: '2026-02-14' });
scan('scan-fr-ticket', 'fr', `
CAFE DES TILLEULS
TOTAL\t9,90
ESPECES\t10,00
RENDU\t0,10`, { total: ['9.90'] });
scan('scan-es-sumas', 'es', `
IMPRENTA DEL MUELLE S.L.
Factura\t2026/91
Fecha\t18/04/2026
Base imponible\t200,00
IVA 21%\t42,00
TOTAL\t242,00 €`, { vendor: 'IMPRENTA DEL MUELLE S.L.', net: '200.00', tax: '42.00', total: '242.00', date: '2026-04-18' });
scan('scan-es-recibo', 'es', `
Cafetería La Encina
TOTAL\t7,20 €
EFECTIVO\t10,00
CAMBIO\t2,80`, { total: ['7.20'] });
scan('scan-it-somme', 'it', `
TIPOGRAFIA DEL MOLO
Fattura n.\t102
Data\t15/05/2026
Imponibile\t50,00
IVA 22%\t11,00
Totale\t61,00`, { net: '50.00', tax: '11.00', total: '61.00', date: '2026-05-15' });
scan('scan-it-scontrino', 'it', `
BAR GIRASOLE
TOTALE EURO\t4,20
CONTANTI\t5,00
RESTO\t0,80`, { total: ['4.20'] });
scan('scan-nl-som', 'nl', `
DRUKKERIJ DE KADE
Factuurnummer\t20260081
Factuurdatum\t17-06-2026
Subtotaal\t10,00
BTW 21%\t2,10
Totaal\t12,10`, { net: '10.00', tax: '2.10', total: '12.10', date: '2026-06-17' });
scan('scan-nl-bon', 'nl', `
Bakkerij Zonnig
Totaal\t3,15
Contant\t5,00
Wisselgeld\t1,85`, { total: ['3.15'] });
scan('scan-en-columns', 'en', `
Willow Garden Services
Invoice no.\tDate\tOrder no.
4502\t26 May 2026\tPO-7001
Net\t90.00
VAT\t18.00
Total\t108.00`, { net: '90.00', tax: '18.00', total: '108.00', date: '2026-05-26' });
scan('scan-en-negative', 'en', `
Harbour Print Ltd
Credit note CN-204
Date 28 May 2026
Net\t-10.00
VAT\t-2.00
Total\t-12.00`, { vendor: 'Harbour Print Ltd', net: '-10.00', tax: '-2.00', total: '-12.00', date: '2026-05-28' });

const PEOPLE = [
  { name: 'signatures', want: 'people', text: `Hello,\nplease add these two to the list:\nDana Fox, dana.fox@example.com, 020 5550 1234\nFrank Paul <frank.paul@example.com>\nThanks\nMara`, people: [['Dana', 'Fox', 'dana.fox@example.com'], ['Frank', 'Paul', 'frank.paul@example.com']] },
  { name: 'turned', want: 'people', text: `Fox, Dana; dana.fox@example.com\nHeron, Lee; lee.heron@example.com`, people: [['Dana', 'Fox', 'dana.fox@example.com'], ['Lee', 'Heron', 'lee.heron@example.com']] },
  { name: 'titled', want: 'people', text: `Dr. Dana Fox\ndana.fox@example.com\n\nDr. Lee Heron\nlee.heron@example.com`, people: [['Dana', 'Fox', 'dana.fox@example.com'], ['Lee', 'Heron', 'lee.heron@example.com']] },
];
const DATES = [
  { name: 'school', want: 'dates', text: `Dear parents,\nplease note these dates:\n24 June 2026: Summer concert, 18:00, Town Library\n3 July 2026: Sports day, 9:30\n10 July 2026: Last day of school`, dates: [['2026-06-24', 'Summer concert', '18:00'], ['2026-07-03', 'Sports day', '09:30'], ['2026-07-10', 'Last day of school', '']] },
  { name: 'verein', want: 'dates', text: `Termine\n14.05.2026 19:30 Uhr Mitgliederversammlung\n21.05.2026 18:00 Uhr Chorprobe`, dates: [['2026-05-14', 'Mitgliederversammlung', '19:30'], ['2026-05-21', 'Chorprobe', '18:00']] },
];

let made = 0;
function source(p) {
  return { id: `s${++made}`, kind: p.scan ? 'scan' : 'file', name: `${p.name}.pdf`, what: p.what || '', file: `/papers/${p.name}.pdf`, stamp: '1', passages: [{ where: 'page 1', text: p.text }], tables: p.tables || [], fields: p.fields || [], unsure: p.unsure || [], scanned: !!p.scan, cut: '', held: 0 };
}
/** One empty target that has a box for everything a key can name. */
const ROLES = { date: 'Date', due: 'Due date', vendor: 'Supplier', customer: 'Customer', number: 'Invoice no.', order: 'Order no.', net: 'Net', tax: 'VAT', total: 'Total', first: 'First name', last: 'Last name', mail: 'E-mail', phone: 'Phone', town: 'Town', zip: 'Postcode' };

module.exports = { PAPERS, PEOPLE, DATES, ROLES, source };
