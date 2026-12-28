'use strict';
// The ready example on the empty page: a small shop's quarter with five mistakes in it. It opens without a key and
// without a file.
const { make } = require('../rules/pages');
const { letters } = require('./refs');

const NAMES = ['Lamp', 'Desk', 'Chair', 'Shelf', 'Rug', 'Clock', 'Vase', 'Mirror', 'Stool', 'Bench', 'Kettle', 'Tray'];
const PRICES = [48, 310, 95, 120, 75, 32, 26, 88, 54, 140, 39, 18], PIECES = [14, 3, 22, 9, 6, 31, 17, 5, 12, 4, 20, 45], TAX = 0.2;
const cell = (r, c, v, s = 0, f) => `<c r="${letters(c)}${r}" s="${s}"${typeof v === 'string' ? ' t="str"' : ''}>${f ? `<f>${f}</f>` : ''}<v>${typeof v === 'string' ? v : Number(v.toPrecision(12))}</v></c>`;
const row = (r, cells, hidden) => `<row r="${r}"${hidden ? ' hidden="1"' : ''}>${cells.join('')}</row>`;

function example() {
  const lines = [row(1, [cell(1, 1, 'Orders in the first quarter', 3)]), row(3, ['Article', 'Price', 'Pieces', 'Net', 'Tax', 'Gross'].map((h, i) => cell(3, i + 1, h, 3)))], net = [], tax = [], gross = [];
  NAMES.forEach((name, i) => {
    const r = i + 4, typed = i === 4, text = i === 7;
    net[i] = typed ? 540 : text ? 0 : PRICES[i] * PIECES[i];
    if (text) net[i] = PRICES[i] * PIECES[i];
    tax[i] = net[i] * (i === 9 ? 0.02 : TAX);
    gross[i] = net[i] + tax[i];
    lines.push(row(r, [cell(r, 1, name), cell(r, 2, PRICES[i], 1), text ? cell(r, 3, `${PIECES[i]} `) : cell(r, 3, PIECES[i]), typed ? cell(r, 4, 540, 1) : cell(r, 4, net[i], 1, `B${r}*C${r}`), cell(r, 5, tax[i], 1, i === 9 ? `D${r}*0.02` : `D${r}*$I$3`), cell(r, 6, gross[i], 1, `D${r}+E${r}`)], i === 1));
  });
  const sum = (l, n = 12) => l.slice(0, n).reduce((a, b) => a + b, 0);
  lines.push(row(17, [cell(17, 1, 'Total', 3), cell(17, 3, sum(PIECES.map((p, i) => (i === 7 ? 0 : p))), 3, 'SUM(C4:C15)'), cell(17, 4, sum(net), 2, 'SUM(D4:D15)'), cell(17, 5, sum(tax), 2, 'SUM(E4:E15)'), cell(17, 6, sum(gross, 10), 2, 'SUM(F4:F13)')]));
  lines[1] = lines[1].replace('</row>', `${cell(3, 8, 'Tax rate')}${cell(3, 9, TAX, 4)}</row>`);
  const total = sum(gross, 10);
  const plan = [row(1, [cell(1, 1, 'Plan for the year', 3)]), row(3, [cell(3, 1, 'First quarter'), cell(3, 2, total, 1, 'Orders!F17')]), row(4, [cell(4, 1, 'Whole year at this pace'), cell(4, 2, total * 4, 1, 'B3*4')]), row(5, [cell(5, 1, 'Costs'), cell(5, 2, 28000, 1)]), row(6, [cell(6, 1, 'What is left', 3), cell(6, 2, total * 4 - 28000, 2, 'B4-B5')])];
  const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const sheet = (rows, w) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet ${main}><cols><col min="1" max="1" width="${w}" customWidth="1"/><col min="2" max="9" width="12" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData></worksheet>`;
  return { name: 'Orders, first quarter.xlsx', kind: 'xlsx', example: true, stamp: 'example', data: make({
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${type}.worksheet+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook ${main} xmlns:r="${rel}"><sheets><sheet name="Orders" sheetId="1" r:id="rId1"/><sheet name="Plan" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet ${main}><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': sheet(lines, 24), 'xl/worksheets/sheet2.xml': sheet(plan, 26),
  }) };
}
module.exports = { example };
