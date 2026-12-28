'use strict';
// A lease that nobody has written, to try "Work on a PDF" on: two pages with a line to sign on, an address and an account
// number. All in it is invented.
const { pdfLib, save } = require('./open');

async function example() {
  const { PDFDocument, StandardFonts, rgb } = pdfLib(), doc = await PDFDocument.create({ updateMetadata: false }), sans = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), dark = rgb(0.13, 0.14, 0.17), soft = rgb(0.42, 0.44, 0.48);
  doc.setTitle('Garden lease');
  doc.setAuthor('Mira Fensworth');
  const pages = [0, 1].map(() => doc.addPage([612, 792])), put = (n, t, x, y, size = 11, font = sans, color = dark) => pages[n].drawText(t, { x, y: 792 - y, size, font, color }), line = (n, x, y, w) => pages[n].drawLine({ start: { x, y: 792 - y }, end: { x: x + w, y: 792 - y }, thickness: 0.7, color: dark });
  for (const n of [0, 1]) put(n, 'Harbor Garden Club', 72, 48, 9, bold, soft), put(n, 'Fees go to account 5519 0042 7718', 72, 752, 8, sans, soft);
  put(0, 'Garden Lease Agreement', 72, 104, 21, bold);
  ['This agreement is made between the Harbor Garden Club and', 'Rowan Ellery, 48 Juniper Lane, Portsend, ME 04111.'].forEach((t, i) => put(0, t, 72, 142 + i * 17));
  const part = (n, y, title, lines) => { put(n, title, 72, y, 12.5, bold); lines.forEach((t, i) => put(n, t, 72, y + 20 + i * 17)); };
  part(0, 206, '1. The plot', ['Plot 14 lies on the south side, between the shed and the old pear tree. It has 40 square', 'meters. Water is included from April to October.']);
  part(0, 286, '2. The fee', ['The yearly fee is $180.00 and is due on Monday, March 2. Please pay it to account', '5519 0042 7718. Questions go to rowan.ellery@example.com or 207-555-0148.']);
  part(0, 366, '3. What we ask of you', ['Keep the paths free, and close the gate when you leave. Tools go back to the shed.', 'Whoever is away for longer than four weeks finds somebody to water the plot.']);
  part(0, 446, '4. How it ends', ['Either side can end this lease with a notice of three months to the end of a year.']);
  part(1, 104, '5. Signatures', ['With their signatures both sides agree to all of the above.']);
  line(1, 72, 222, 190), put(1, 'Place, date', 72, 236, 9, sans, soft), line(1, 330, 222, 210), put(1, 'Signature of the tenant (Rowan Ellery)', 330, 236, 9, sans, soft);
  line(1, 72, 312, 190), put(1, 'Place, date', 72, 326, 9, sans, soft), line(1, 330, 312, 210), put(1, 'Signature of the Harbor Garden Club', 330, 326, 9, sans, soft);
  return save(doc);
}
module.exports = { example };
