'use strict';
// How many of the mistakes that were built into 50 workbooks does Bob find, and what does he point at that is none?
//   python3 test/doctor-make.py FOLDER && node test/doctor-bench.js FOLDER [--all]
const fs = require('node:fs'), path = require('node:path'), D = '../src/main/doctor/';
const { Session } = require(`${D}session`), { book } = require('../src/main/rules/pages'), { name, read: cellAt } = require(`${D}refs`), { walk } = require(`${D}formula`);
void walk;

/** Circles and links to other files go in afterwards, since LibreOffice would not leave them as they are. */
function late(bytes, truth) {
  const files = [];
  for (const t of truth) {
    if (!t.late) continue;
    const zip = book(bytes), wb = zip.get('xl/workbook.xml'), n = [...wb.matchAll(/<sheet [^>]*name="([^"]*)"/g)].findIndex((m) => m[1] === t.sheet) + 1, part = `xl/worksheets/sheet${n}.xml`, out = {};
    let f = t.late.f;
    if (t.late.link) {
      const i = files.push({ state: 'gone', name: t.late.link });
      f = `[${i}]Sheet1!$B$2`;
      out[`xl/externalLinks/externalLink${i}.xml`] = '<externalLink xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><externalBook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></externalLink>';
      out[`xl/externalLinks/_rels/externalLink${i}.xml.rels`] = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLinkPath" Target="${t.late.link}" TargetMode="External"/></Relationships>`;
      out['xl/_rels/workbook.xml.rels'] = zip.get('xl/_rels/workbook.xml.rels').replace('</Relationships>', `<Relationship Id="rIdx${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="externalLinks/externalLink${i}.xml"/></Relationships>`);
      out['xl/workbook.xml'] = wb.replace(/<\/sheets>/, `</sheets><externalReferences><externalReference xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdx${i}"/></externalReferences>`);
    }
    out[part] = zip.get(part).replace(new RegExp(`(<c r="${t.late.cell}"[^>]*?)(?: t="\\w+")?>([^]*?)</c>`), (_, head, inner) => `${head.replace(/ t="\w+"/, '')}><f>${f.replace(/&/g, '&amp;')}</f><v>${t.late.v ?? /<v>([^<]*)/.exec(inner)?.[1] ?? 0}</v></c>`);
    if (!out[part].includes(`<f>${f}</f>`)) throw new Error(`${t.late.cell} was not found`);
    bytes = zip.with(out);
  }
  return { bytes, files };
}
const range = (s) => s.split(',').flatMap((x) => { const m = /^\s*(\w+?):(\w+)/.exec(x), one = /^\s*([A-Z]+\d+)/.exec(x); if (!m) return one ? [one[1]] : []; const a = cellAt(m[1]), b = cellAt(m[2]), l = []; for (let r = a.r; r <= b.r; r++) for (let c = a.c; c <= b.c; c++) l.push(name(r, c)); return l; });
void range;

function run(dir, all) {
  const truth = JSON.parse(fs.readFileSync(path.join(dir, 'truth.json'), 'utf8')), halves = [{}, {}], other = [[], []], missed = [[], []], ranks = [[], []];
  let fixed = 0, tried = 0, worst = 0;
  for (const [i, [file, list]] of Object.entries(truth).entries()) {
    const h = i < 25 ? 0 : 1, { bytes, files } = late(fs.readFileSync(path.join(dir, 'done', `${file}.xlsx`)), list), t0 = performance.now(), s = new Session(bytes, 'xlsx', { links: files }), used = new Set();
    worst = Math.max(worst, performance.now() - t0);
    for (const t of list) {
      const n = s.model.sheets.findIndex((x) => x.name === t.sheet), row = (halves[h][t.kind] ||= { there: 0, found: 0 });
      row.there++;
      const hit = s.found.find((f) => (f.kind === t.kind || (t.kind === 'short' && f.kind === 'odd') || (t.kind === 'text' && f.kind === 'units')) && f.n === n && f.cells.some((c) => t.cells.includes(name(c.r, c.c))));
      if (hit) { row.found++; used.add(hit); ranks[h].push(s.found.indexOf(hit)); } else missed[h].push(`${file} ${t.kind} ${t.sheet}!${t.cells.slice(0, 3)}`);
    }
    for (const f of s.found) if (!used.has(f)) other[h].push(`${file} ${f.kind} ${s.model.sheets[f.n].name}!${name(f.cells[0].r, f.cells[0].c)} ${f.what}`);
    if (all) {
      for (const f of s.found) if (f.options.length) { tried++; try { s.accept(f.id); } catch (e) { if (!e.said) throw e; tried--; } }
      if (s.accepted.length) { const got = s.save(); fixed += got.findings; fs.mkdirSync(path.join(dir, 'fixed'), { recursive: true }); fs.writeFileSync(path.join(dir, 'fixed', `${file}.xlsx`), got.bytes); }
    }
  }
  return { halves, other, missed, ranks, worst, fixed, tried };
}
if (require.main === module) {
  const got = run(process.argv[2], process.argv.includes('--all'));
  for (const h of [0, 1]) {
    console.log(h ? '\nBooks 26 to 50, never used while building' : 'Books 1 to 25, used while building');
    let a = 0, b = 0;
    for (const [k, r] of Object.entries(got.halves[h]).sort()) { console.log(`  ${k.padEnd(9)} ${r.found} of ${r.there}`); a += r.found; b += r.there; }
    console.log(`  together  ${a} of ${b} found; ${got.other[h].length} other things pointed at; ${got.ranks[h].filter((x) => x < 5).length} of the found ones among the first five`);
    if (!h || process.argv.includes('--show')) console.log(got.missed[h].map((x) => `  missed: ${x}`).concat(got.other[h].map((x) => `  other: ${x.slice(0, 230)}`)).join('\n'));
  }
  console.log(`\nLongest look at a book: ${Math.round(got.worst)} ms${got.tried ? `; ${got.fixed} of ${got.tried} suggested changes went into copies` : ''}`);
}
module.exports = { late, run };
