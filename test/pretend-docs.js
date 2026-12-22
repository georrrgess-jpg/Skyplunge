'use strict';
// Small real documents, made here: what Word, Excel, PowerPoint and a PDF printer would save.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function zip(files) {
  const parts = [], list = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = zlib.deflateRawSync(raw), n = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(8, 8);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    for (const [b, o] of [[head, 14], [entry, 16]]) b.writeUInt32LE(zlib.crc32(raw), o), b.writeUInt32LE(data.length, o + 4), b.writeUInt32LE(raw.length, o + 8), b.writeUInt16LE(n.length, o + 12);
    entry.writeUInt32LE(at, 42);
    parts.push(head, n, data);
    list.push(entry, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length / 2, 8);
  end.writeUInt16LE(list.length / 2, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** Lines; one that starts with # is a heading. */
const docx = (...lines) => zip({ 'word/document.xml': `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${lines.map((l) => (l[0] === '#' ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>${x(l.slice(1))}</w:t></w:r></w:p>` : `<w:p><w:r><w:t xml:space="preserve">${x(l)}</w:t></w:r></w:p>`)).join('')}</w:body></w:document>` });

const xlsx = (sheet, rows) => {
  const words = [...new Set(rows.flat().filter((c) => typeof c === 'string'))];
  const cell = (c, r, i) => (typeof c === 'string' ? `<c r="${String.fromCharCode(65 + i)}${r + 1}" t="s"><v>${words.indexOf(c)}</v></c>` : `<c r="${String.fromCharCode(65 + i)}${r + 1}"><v>${c}</v></c>`);
  return zip({
    'xl/workbook.xml': `<workbook xmlns:r="r"><sheets><sheet name="${x(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/sharedStrings.xml': `<sst>${words.map((w) => `<si><t>${x(w)}</t></si>`).join('')}</sst>`,
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows.map((r, n) => `<row r="${n + 1}">${r.map((c, i) => cell(c, n, i)).join('')}</row>`).join('')}</sheetData></worksheet>`,
  });
};

const pptx = (...slides) => zip(Object.fromEntries([
  ['ppt/presentation.xml', `<p:presentation xmlns:r="r"><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldIdLst></p:presentation>`],
  ['ppt/_rels/presentation.xml.rels', `<Relationships>${slides.map((_, i) => `<Relationship Id="rId${i + 1}" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`],
  ...slides.map((lines, i) => [`ppt/slides/slide${i + 1}.xml`, `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree>${lines.map((l, k) => `<p:sp><p:nvSpPr><p:nvPr><p:ph type="${k ? 'body' : 'title'}"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${x(l)}</a:t></a:r></a:p></p:txBody></p:sp>`).join('')}</p:spTree></p:cSld></p:sld>`]),
]));

/** Pages of lines. */
function pdf(...pages) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const lines of pages) {
    const draw = `BT /F1 12 Tf 14 TL 60 740 Td ${lines.map((l) => `(${l.replace(/([()\\])/g, '\\$1')}) Tj T*`).join(' ')} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const here = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return here;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const PAPERS = {
  'Documents/Flat/Elm Street 14.pdf': pdf(['Tenancy agreement', 'The tenancy runs for 24 months and expires on 31 March 2027.', 'The monthly rent is $1,850, payable on the first day of each month.'], ['Security deposit', 'The Lessor returns the deposit within 21 days after the keys are handed over.', 'One small dog may be kept in the premises.']),
  'Documents/Flat/Letter November.docx': docx('#Letter from the property manager', 'We will deduct $180 from your security deposit unless you have the cracked window replaced.', 'The boiler will be serviced on 9 December.'),
  'Documents/Money/Budget.xlsx': xlsx('January', [['Category', 'Planned', 'Actual'], ['Groceries', 600, 642.5], ['Electricity', 90, 118]]),
  'Documents/Work/Harbour kickoff.pptx': pptx(['Goals', 'Sign-up in under two minutes'], ['Timeline', 'Public launch on 20 April']),
  'Documents/Home/washing machine.txt': 'Bosch Serie 6\nPrice: EUR 649.00\nWarranty: 5 years on the motor',
  'Documents/Recipes/lasagne.html': '<html><head><title>Lasagne</title><script>var secretScript = 1</script></head><body><p>Bake at 180&nbsp;degrees for 40 minutes.</p></body></html>',
  'Documents/vet.rtf': String.raw`{\rtf1\ansi{\fonttbl{\f0 Arial;}}\f0 Biscuit weighs 9.4 kg.\par Rabies vaccination due in October 2028.\par}`,
  'Documents/service.csv': 'Date,Work,Price\n2025-04-18,"Front brake pads, discs checked",412\n',
  'Documents/sync.md': '# Weekly sync\n\n## Decisions\nWe drop the mobile app for this quarter.\n',
  'Downloads/offer.eml': 'From: Karin <karin@example.com>\nSubject: =?utf-8?Q?Your_offer?=\nContent-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable\n\nYou would have 28 days of vacation and earn =E2=82=AC68,000.\n',
};
/** Writes them below `dir`. @returns the folders to look in */
function put(dir, files = PAPERS) {
  for (const [name, data] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), data);
  }
  return ['Documents', 'Downloads'].map((d) => path.join(dir, d));
}

module.exports = { docx, xlsx, pptx, pdf, zip, put, PAPERS };
