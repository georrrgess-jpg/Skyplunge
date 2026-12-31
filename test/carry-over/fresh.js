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
Invoice date 13 May 2026`, { date: '2026-05-13', total: '218.00', net: '', tax: '' });
paper('f-freelance', 'en', `
INVOICE

From:
Mara Finch Design
5 Orchard Row, Northwick NW9 8YY

To:
Tallow Candles Ltd

Invoice #: 0027        Issued: Mar 9, 2026        Due: Mar 23, 2026

Logo redesign          12 h x 45.00      540.00
Total                                    $540.00`, { vendor: 'Mara Finch Design', customer: 'Tallow Candles Ltd', number: '0027', date: '2026-03-09', due: '2026-03-23', total: '540.00' });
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
Bitte zahlen Sie innerhalb von 14 Tagen.`, { number: '2026/112', date: '2026-04-07', net: '532.50', tax: '101.18', total: '633.68', due: '' });
paper('f-zwei-saetze', 'de', `
Markthalle Süd GmbH
Beleg 55120
09.02.2026 17:21
A 7% Netto 10,00 MwSt 0,70
B 19% Netto 20,00 MwSt 3,80
Summe 34,50 EUR
EC-Karte 34,50`, { total: '34.50', number: '55120', date: '2026-02-09' });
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
TOTAL FACTURA 181,50 €`, { vendor: 'Taller Mecánico Roble S.L.', number: 'T-0098', date: '2026-02-25', net: '150.00', tax: '31.50', total: '181.50' });
paper('f-albergo', 'it', `
Albergo Quercia S.a.s.
Ricevuta fiscale n. 214 del 08/03/2026
Camera doppia 80,00
Tassa di soggiorno 3,00
Totale € 83,00`, { number: '214', date: ['2026-03-08', '2026-08-03'], total: '83.00' });
paper('f-scan-shift', 'en', `
Ashby Print Works Ltd
Invoice\t619
Date\t11 May 2026
Net
45.00
VAT
9.00
Total
54.00`, { net: '45.00', tax: '9.00', total: '54.00' }, { scan: true });
paper('f-scan-seven', 'de', `
Gartenbau Weide GmbH
Rechnung Nr. 97/2026
21.05.2026
Netto\t170,00
MwSt. 19%\t32,30
Gesamt\t202,80`, { net: ['170.00'], tax: ['32.30'], total: ['202.80', '202.30'] }, { scan: true });
paper('f-statement', 'en', `
Statement of account
Grey Heron Tools Ltd
Statement date 31 March 2026
01 Mar 2026 Invoice 7001 12.40
14 Mar 2026 Invoice 7044 30.00
Balance due 42.40`, { vendor: 'Grey Heron Tools Ltd', date: '2026-03-31', number: '' });
module.exports = { FRESH };
