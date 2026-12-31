'use strict';
// The pages of a small workbook, for the tests of closed Excel files. Texts are shared, as Excel keeps them; days, money
// and percentages have their looks: s 0 plain, 1 bold, 2 dd.mm.yyyy, 3 #,##0.00 "€", 4 hh:mm, 5 text.
const NS = 'http://schemas.openxmlformats.org/', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const letters = (n) => (n > 25 ? letters(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
const serial = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5) + 25569;

/** @param sheets { name: rows }  @param extra { merge, protect, table: 'A1:C4', front: number, styles: [[look by column]], tail } by sheet name or for the first */
function PagesOf(sheets, { merge = '', protect = false, table = '', front = 0, tail = '', from1904 = false } = {}) {
  const words = [], shared = (s) => { const i = words.indexOf(s); return i < 0 ? words.push(s) - 1 : i; }, names = Object.keys(sheets), out = {};
  names.forEach((name, k) => {
    const rows = sheets[name].map((r, i) => (r && r.length ? `<row r="${i + 1}">${r.map((v, j) => {
      const ref = `${letters(j)}${i + 1}`;
      if (v === null || v === undefined || v === '') return '';
      if (v.f) return `<c r="${ref}" s="3"><f>${esc(v.f)}</f><v>${v.v ?? 0}</v></c>`;
      if (v.date) return `<c r="${ref}" s="2"><v>${serial(v.date) - (from1904 ? 1462 : 0)}</v></c>`;
      if (v.time !== undefined) return `<c r="${ref}" s="4"><v>${v.time}</v></c>`;
      return typeof v === 'number' ? `<c r="${ref}"${Number.isInteger(v) ? '' : ' s="3"'}><v>${v}</v></c>` : `<c r="${ref}" t="s"><v>${shared(v)}</v></c>`;
    }).join('')}</row>` : '')).join('');
    out[`xl/worksheets/sheet${k + 1}.xml`] = `${XML}<worksheet xmlns="${NS}spreadsheetml/2006/main"><dimension ref="A1:${letters(Math.max(...sheets[name].map((r) => r?.length || 1)) - 1)}${sheets[name].length}"/><sheetData>${rows}</sheetData>${protect && !k ? '<sheetProtection sheet="1"/>' : ''}${merge && !k ? `<mergeCells count="1"><mergeCell ref="${merge}"/></mergeCells>` : ''}${!k ? tail : ''}${table && !k ? '<tableParts count="1"><tablePart r:id="r1"/></tableParts>' : ''}</worksheet>`;
  });
  return {
    '[Content_Types].xml': `${XML}<Types xmlns="${NS}package/2006/content-types"/>`,
    'xl/workbook.xml': `${XML}<workbook xmlns:r="x">${from1904 ? '<workbookPr date1904="1"/>' : ''}<bookViews><workbookView activeTab="${front}"/></bookViews><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet><numFmts count="3"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="166" formatCode="hh:mm"/></numFmts><cellXfs count="6"><xf numFmtId="0"/><xf numFmtId="0" fontId="1"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="166"/><xf numFmtId="49"/></cellXfs></styleSheet>`,
    'xl/sharedStrings.xml': `${XML}<sst>${words.map((w) => `<si><t xml:space="preserve">${esc(w)}</t></si>`).join('')}</sst>`,
    ...(table && { 'xl/worksheets/_rels/sheet1.xml.rels': `<Relationships><Relationship Id="r1" Type="${NS}officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>`, 'xl/tables/table1.xml': `<table id="1" ref="${table}"><autoFilter ref="${table}"/></table>` }),
    ...out,
  };
}
module.exports = { PagesOf };
