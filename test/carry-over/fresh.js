'use strict';
// Papers that were written after the reader was finished, to see how it does on what it was not built with. The same kind
// of key as in sources.js. What was mended because of them is told in DESIGN-carry.md, with the count of the first run.
const FRESH = [];
const paper = (name, lang, text, key, more = {}) => FRESH.push({ name, lang, text: text.replace(/^\n|\n\s*$/g, ''), key, ...more });
paper('f-hotel', 'en', `
The Heron Inn
Guest folio 30418
Guest: Lee Heron
Arrival 11 May 2026
Departure 13 May 2026
Room 2 nights @ 95.00      190.00
Breakfast                   24.00
City tax                     4.00
Total incl. VAT            218.00
Paid by card               218.00
Outstanding                  0.00
Invoice date 13 May 2026`, { first: 'Lee', last: 'Heron', date: '2026-05-13', total: '218.00', net: '', tax: '' });
paper('f-freelance', 'en', `
INVOICE

From:
Mara Finch Design
5 Orchard Row, Northwick NW9 8YY

To:
Tallow Candles Ltd

Invoice #: 0027        Issued: Mar 9, 2026        Due: Mar 23, 2026

Logo redesign          12 h x 45.00      540.00
Total                                    $540.00`, { town: 'Northwick', zip: 'NW9 8YY', vendor: 'Mara Finch Design', customer: 'Tallow Candles Ltd', number: '0027', date: '2026-03-09', due: '2026-03-23', total: '540.00' });
paper('f-sub', 'en', `
Cloudpebble Inc.
Receipt for your subscription
Receipt number 2201-7754
Date paid February 18, 2026
Amount paid $12.00
Description Qty Amount
Pebble Plus Feb 18 – Mar 18, 2026 1 $12.00
Subtotal $12.00
Total $12.00
Amount paid $12.00`, { vendor: 'Cloudpebble Inc.', number: '2201-7754', date: '2026-02-18', total: '12.00' });
paper('f-discount', 'en', `
Copper Kettle Ltd
Tax invoice CK/2026/77
Invoice date: 02-Jun-2026
Goods 200.00
Discount 10% -20.00
Net 180.00
VAT 20% 36.00
Shipping 6.00
Total 222.00
E&OE`, { vendor: 'Copper Kettle Ltd', number: 'CK/2026/77', date: '2026-06-02', net: '180.00', tax: '36.00', total: '222.00' });
paper('f-handwerker', 'de', `
Tischlerei Holm e.K.
Rechnungs-Nr.: 2026/112        Datum: 07.04.26
Ihre Bestellung vom 12.03.2026
Material 220,50 EUR
Arbeitszeit 6 Std. à 52,00 EUR 312,00 EUR
Summe netto 532,50 EUR
MwSt 19 % 101,18 EUR
Gesamt brutto 633,68 EUR
Bitte zahlen Sie innerhalb von 14 Tagen.`, { vendor: 'Tischlerei Holm e.K.', number: '2026/112', date: '2026-04-07', net: '532.50', tax: '101.18', total: '633.68', due: '' });
paper('f-zwei-saetze', 'de', `
Markthalle Süd GmbH
Beleg 55120
09.02.2026 17:21
A 7% Netto 10,00 MwSt 0,70
B 19% Netto 20,00 MwSt 3,80
Summe 34,50 EUR
EC-Karte 34,50`, { vendor: 'Markthalle Süd GmbH', total: '34.50', number: '55120', date: '2026-02-09' });
paper('f-abo', 'fr', `
Fibre Lointaine SA
Votre facture du 3 juin 2026
N° de facture : 8 841 220
Abonnement mensuel 24,99 €
dont TVA 20 % 4,17 €
Total TTC 24,99 €
Prélèvement le 15 juin 2026`, { vendor: 'Fibre Lointaine SA', date: '2026-06-03', tax: '4.17', total: '24.99' });
paper('f-taller', 'es', `
Taller Mecánico Roble S.L.
C/ Mayor 9, 99999 Puerto Norte
FACTURA Nº T-0098
FECHA 25/02/2026
Mano de obra 90,00
Piezas 60,00
Base imponible 150,00
IVA (21 %) 31,50
TOTAL FACTURA 181,50 €`, { town: 'Puerto Norte', zip: '99999', vendor: 'Taller Mecánico Roble S.L.', number: 'T-0098', date: '2026-02-25', net: '150.00', tax: '31.50', total: '181.50' });
paper('f-albergo', 'it', `
Albergo Quercia S.a.s.
Ricevuta fiscale n. 214 del 08/03/2026
Camera doppia 80,00
Tassa di soggiorno 3,00
Totale € 83,00`, { vendor: 'Albergo Quercia S.a.s.', number: '214', date: ['2026-03-08', '2026-08-03'], total: '83.00' });
paper('f-scan-shift', 'en', `
Ashby Print Works Ltd
Invoice\t619
Date\t11 May 2026
Net
45.00
VAT
9.00
Total
54.00`, { vendor: 'Ashby Print Works Ltd', net: '45.00', tax: '9.00', total: '54.00', date: '2026-05-11' }, { scan: true });
paper('f-scan-seven', 'de', `
Gartenbau Weide GmbH
Rechnung Nr. 97/2026
21.05.2026
Netto\t170,00
MwSt. 19%\t32,30
Gesamt\t202,80`, { vendor: 'Gartenbau Weide GmbH', net: ['170.00'], tax: ['32.30'], total: ['202.80', '202.30'] }, { scan: true });
paper('f-statement', 'en', `
Statement of account
Grey Heron Tools Ltd
Statement date 31 March 2026
01 Mar 2026 Invoice 7001 12.40
14 Mar 2026 Invoice 7044 30.00
Balance due 42.40`, { vendor: 'Grey Heron Tools Ltd', date: '2026-03-31', number: '' });
// --- the second round, written after the first had been mended ------------------------------------------------
paper('g-parking', 'en', `
CITY PARKING NORTHWICK
Ticket 0042215
Entry 14/01/2026 09:02
Exit 14/01/2026 11:40
Parking fee 6.00
VAT incl. 1.00
TOTAL PAID 6.00`, { date: '2026-01-14', total: '6.00', tax: '1.00' });
paper('g-instalment', 'en', `
Northwick Roofing Ltd
Invoice 2026-021
Date 8 June 2026
Contract sum 9,000.00
Stage payment 2 of 3
Net due this invoice 3,000.00
VAT 20% 600.00
Total this invoice 3,600.00
Previously invoiced 3,600.00`, { vendor: 'Northwick Roofing Ltd', number: '2026-021', date: '2026-06-08', net: '3000.00', tax: '600.00', total: '3600.00' });
paper('g-quote', 'en', `
Willow Garden Services Ltd
Quotation Q-19
Date 4 May 2026
Valid until 4 June 2026
Total estimate 480.00 GBP`, { vendor: 'Willow Garden Services Ltd', date: '2026-05-04', total: '480.00', due: '', number: 'Q-19' });
paper('g-tank', 'de', `
Tankstelle Nordring
Säule 4  Super E10
38,02 l x 1,739 EUR/l
Betrag 66,12 EUR
inkl. 19% MwSt 10,56
12.06.2026 18:44
Beleg-Nr. 7731`, { date: '2026-06-12', number: '7731', tax: '10.56', total: '66.12' });
paper('g-mahnung', 'de', `
Papier Kraus GmbH
Mahnung vom 02.06.2026
Rechnung 1207 vom 11.05.2026
Rechnungsbetrag 238,00 EUR
Mahngebühr 5,00 EUR
Zu zahlen 243,00 EUR
bis 16.06.2026`, { vendor: 'Papier Kraus GmbH', number: '1207', date: '2026-05-11' });
paper('g-bahn', 'de', `
Nordbahn AG
Online-Ticket
Auftragsnummer X7YK2P
Hinfahrt 18.04.2026 ab 08:15
Rückfahrt 20.04.2026 ab 17:02
Gebucht am 02.04.2026
Gesamtpreis 74,80 EUR`, { vendor: 'Nordbahn AG', order: 'X7YK2P', total: '74.80', number: '' });
paper('g-devis', 'fr', `
Menuiserie Aubépine SAS
Devis n° D-55 du 14 avril 2026
Fourniture 400,00
Pose 200,00
Total HT 600,00
TVA 10 % 60,00
Total TTC 660,00
Acompte 30 % à la commande 198,00`, { vendor: 'Menuiserie Aubépine SAS', date: '2026-04-14', net: '600.00', tax: '60.00', total: '660.00', number: 'D-55' });
paper('g-irpf', 'es', `
Mara Pinzón
Factura 2026-07
Fecha: 19/05/2026
Base imponible 1.000,00 €
IVA 21% 210,00 €
Retención IRPF 15% -150,00 €
Total a percibir 1.060,00 €`, { number: '2026-07', date: '2026-05-19', net: '1000.00', tax: '210.00', total: '1060.00' });
paper('g-bollo', 'it', `
Studio Larice
Fattura n. 12 del 22/06/2026
Onorario 200,00
Bollo 2,00
Totale documento 202,00
Da pagare entro il 22/07/2026`, { number: '12', date: '2026-06-22', due: '2026-07-22', total: '202.00', tax: '' });
paper('g-nl', 'nl', `
Loodgieter Waterman B.V.
Factuurnr 2026-88  Datum 5 mei 2026
Arbeid 3 uur à 45,00  135,00
Materiaal  15,00
Subtotaal  150,00
21% BTW over 150,00  31,50
Totaal te voldoen  181,50`, { vendor: 'Loodgieter Waterman B.V.', number: '2026-88', date: '2026-05-05', net: '150.00', tax: '31.50', total: '181.50' });
paper('g-usd-eur', 'en', `
Cloudpebble Inc.
Invoice INV-0091
Issued 3 June 2026
Amount due USD 40.00
Charged EUR 36.80
Exchange rate 0.92`, { vendor: 'Cloudpebble Inc.', number: 'INV-0091', date: '2026-06-03', total: '40.00' });
paper('g-scan-date', 'en', `
Copper Kettle Ltd
Invoice\tCK/2026/80
Date\t31/02/2026
Net\t20.00
VAT\t4.00
Total\t24.00`, { vendor: 'Copper Kettle Ltd', net: '20.00', tax: '4.00', total: '24.00', date: '' }, { scan: true });
paper('g-letter', 'en', `
Brightwater Utilities
Dear Ms Finch,
from 1 August 2026 the price of your plan rises from £30.00 to £33.50 a month.
Your reference: BW-1188
You can cancel until 15 July 2026.
Yours sincerely`, { total: '', number: '', date: '' });
paper('g-refund', 'en', `
Orchard Lane Bakery
REFUND
Receipt 5512   21 June 2026
Croissant x4   -7.20
Total refund   -7.20`, { number: '5512', date: '2026-06-21', total: '-7.20' });
module.exports = { FRESH };
