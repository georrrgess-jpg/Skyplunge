'use strict';
// A literature table: one line for each work, as Excel, CSV and .bib beside each other. How something was done and what came out
// is taken word for word from the abstract, with nothing added; without an abstract the cell says so.
const fsp = require('fs/promises');
const path = require('path');
const { writeXlsx, writeCsv } = require('../toolkit/sheets');
const { bare, people, short, when } = require('./words');
const { toBib, keysOf } = require('./bib');

const HEADS = ['Key', 'Authors', 'Year', 'Title', 'Published in', 'How it was done (from the abstract)', 'What was found (from the abstract)', 'Abstract', 'Cited by', 'Note', 'Link'];
const FOUND = /\b(?:we|our (?:results|findings|study|data|analysis|experiments)|(?:the |these )?(?:results|findings|data|analys[ie]s)|this (?:study|paper|work|review)|evidence)\b.{0,40}\b(?:found|find|show(?:s|ed|n)?|demonstrat\w+|reveal\w*|suggest\w*|indicat\w+|conclud\w+|confirm\w*|support\w*|observ\w+|report\w*|achiev\w+|outperform\w*|provide)\b|\b(?:significant(?:ly)?|p\s*[<=]\s*0?\.\d+|was associated with|were associated with|outperform\w*|state-of-the-art|in conclusion|associated with)\b/i;
const DONE = /\b(?:we (?:propose|present|introduce|develop|describe|use|used|conduct\w*|analy[sz]ed?|measured?|trained?|compared?|survey\w*|recruited|examined?|investigated?|tested|evaluated?|review\w*)|(?:randomi[sz]ed|double-blind|placebo|cohort|cross-sectional|longitudinal|meta-analysis|systematic review|interviews?|questionnaires?|participants|patients (?:were|with)|sample of|dataset|data ?sets?|simulations?|regression|experiments?) )/i;
const LABEL = { done: /^(?:(?:materials? (?:and|&) )?methods?|methodology|design|study design|participants|setting|approach|data sources?|procedures?)\b[^:]{0,40}:/i, found: /^(?:results?|findings?|main results|conclusions?|interpretation|principal findings)\b[^:]{0,40}:/i, any: /(?<=[.?!]\s|^)(?=(?:[A-Z][A-Z /&-]{3,40}|Background|Objectives?|Aims?|Purpose|Introduction|Methods?|Results?|Findings|Conclusions?|Interpretation|Funding|Design|Setting|Participants|Materials and Methods):)/g };

const sentences = (s) => String(s || '').replace(/\b(e\.g|i\.e|et al|vs|cf|approx|Fig|Dr|No)\./g, '$1\u2024').split(/(?<=[.?!])\s+(?=[\p{Lu}\d“"(])/u).map((x) => x.replace(/\u2024/g, '.').trim()).filter(Boolean);
const cut = (list, most = 500) => { let out = ''; for (const s of list) { if (out && out.length + s.length > most) break; out += (out ? ' ' : '') + s; } return out.length > most + 300 ? `${out.slice(0, most)}…` : out; };
/** @returns { done, found }: sentences of the abstract itself, or '' where it does not say */
function evidence(abstract) {
  const text = bare(abstract), blocks = text.split(LABEL.any).map((x) => x.trim()).filter(Boolean);
  if (blocks.length > 2) {
    const of = (re) => cut(blocks.filter((b) => re.test(b)).map((b) => b.replace(/^[^:]{0,60}:\s*/, '')), 700), found = blocks.filter((b) => LABEL.found.test(b)), end = found.filter((b) => /^(?:conclu|interpret)/i.test(b));
    const got = { done: of(LABEL.done), found: cut((end.length ? end : found).map((b) => b.replace(/^[^:]{0,60}:\s*/, '')), 700) };
    if (got.done || got.found) return got;
  }
  const all = sentences(text), found = all.filter((s) => FOUND.test(s)), done = all.filter((s) => DONE.test(s) && !found.slice(-2).includes(s));
  return { done: cut(done.slice(0, 2)), found: cut(found.slice(-2)) };
}

const who = (w) => { const n = people(w.author).map(short); return n.length > 6 ? `${n.slice(0, 6).join(', ')} and ${n.length - 6} more` : n.join(', '); };
function rows(works, keys = keysOf(works)) {
  return works.map((w) => {
    const e = evidence(w.abstract), none = w.abstract ? 'The abstract doesn’t say' : 'No abstract found', y = when(w.issued).year;
    return [keys.get(w), who(w), y ? String(y) : '', bare(w.title), w['container-title'] || w.publisher || '', e.done || none, e.found || none, bare(w.abstract || '').slice(0, 5000), w.custom?.cited === undefined ? '' : String(w.custom.cited), w.custom?.retracted ? 'RETRACTED' : w.type === 'article' ? 'Preprint' : '', w.URL || (w.DOI ? `https://doi.org/${w.DOI}` : '')];
  });
}
const nameOf = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'papers';

/** @returns { folder, files: [paths], bib }, in a new folder; nothing that is there is written over */
async function save(works, { title, home, csv = true }) {
  const keys = keysOf(works), all = [HEADS, ...rows(works, keys)], bib = toBib(works, keys), base = `Literature on ${nameOf(title)}`;
  await fsp.mkdir(home, { recursive: true });
  let folder = '';
  for (let n = 1; !folder; n++) { const at = path.join(home, n === 1 ? base : `${base} ${n}`); try { await fsp.mkdir(at); folder = at; } catch (e) { if (e.code !== 'EEXIST') throw e; } }
  const files = [], put = async (name, data) => { const f = path.join(folder, name); await fsp.writeFile(f, data, { flag: 'wx' }); files.push(f); };
  await put(`${base}.xlsx`, writeXlsx([{ name: 'Literature', rows: all, comma: HEADS.map((h) => (h === 'Year' || h === 'Cited by' ? '.' : null)) }]));
  if (csv) await put(`${base}.csv`, `\ufeff${String(writeCsv(all)).replace(/^\ufeff/, '')}`);
  await put('references.bib', bib);
  return { folder, files, bib };
}
module.exports = { save, rows, evidence, HEADS };
