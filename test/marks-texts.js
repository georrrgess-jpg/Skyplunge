'use strict';
// The thirty texts of the bench for "mark the sentences that matter": ten articles (18F, United States government work,
// public domain), ten contracts (Common Paper and Bonterms, CC BY 4.0) and ten papers (Journal of Open Source Software,
// CC BY 4.0). They are not in this repository: node test/marks-texts.js <folder> fetches each at the commit it was marked
// at. Of a long text a stretch of whole paragraphs is taken.
const fs = require('node:fs');
const path = require('node:path');
const { wordsIn } = require('../src/main/marker/sentences');

const F18 = ['18F/18f.gsa.gov', '292605ab095af8e70e2087aca63c2319ce892a4c'];
const post = (id, name) => ({ id, kind: 'article', repo: F18, file: `content/posts/${name}.md` });
const TEXTS = [
  post('kanban', '2016-08-31-kanban-for-government'),
  post('purchase', '2016-02-19-how-and-why-we-built-the-micro-purchase-platform'),
  post('child', '2016-09-20-mississippi-agile-modular-techniques-child-welfare-system'),
  post('court', '2023-04-25-18f-checks-in-with-the-dawson-project-at-the-us-tax-court'),
  post('compliance', '2016-04-15-compliance-masonry-buildling-a-risk-management-platform'),
  post('mobile', '2018-02-13-why-your-agency-doesnt-need-a-mobile-app'),
  post('login', '2017-08-23-government-launches-login-gov'),
  post('https', '2017-05-25-from-launch-to-landing-how-nasa-took-control-of-its-https-mission'),
  post('small', '2017-01-11-the-best-way-to-build-big-is-to-start-small'),
  post('crime', '2017-09-07-opening-the-nations-crime-data'),
  { id: 'cloud', kind: 'contract', repo: ['CommonPaper/CSA', '3efceb01e3c8bfb7b302a5f34975aa2b084026a3'], file: 'CSA.md', from: 'Payment & Taxes' },
  { id: 'uptime', kind: 'contract', repo: ['CommonPaper/SLA', '5b0e6336f058a66c4976d70ecabf1f5fb9ef3af4'], file: 'sla.md' },
  { id: 'nda', kind: 'contract', repo: ['CommonPaper/Mutual-NDA', '0669ba422880cb20e6ff370a771c00137ffb08e0'], file: 'Mutual-NDA.md' },
  { id: 'data', kind: 'contract', repo: ['CommonPaper/DPA', '8cf2c3fb2455cd5e205f1c5dfc3e9f5bd7b057de'], file: 'DPA.md', from: 'Security Incident Response' },
  { id: 'design', kind: 'contract', repo: ['CommonPaper/Design-Partner-Agreement', 'ea1129ec3599f33e90c32f0f03ee6d016d46ec55'], file: 'design-partner-agreement.md' },
  { id: 'partner', kind: 'contract', repo: ['CommonPaper/Partnership-Agreement', '3640c2e4e259ed88e992fe80217376ef7b42c911'], file: 'Partnership-Agreement.md', from: 'Term & Termination' },
  { id: 'license', kind: 'contract', repo: ['CommonPaper/software-license-agreement', '8ea7de38148a8a0c235b7aaf31487028c2e519ca'], file: 'Software-License-Agreement.md', from: 'Restrictions & Obligations' },
  { id: 'services', kind: 'contract', repo: ['CommonPaper/PSA', '3fb650a72d229f6d6e6d64abebae5e83c6699535'], file: 'psa.md', from: 'Services' },
  { id: 'terms', kind: 'contract', repo: ['Bonterms/Cloud-Terms', 'df13f512c3bd923cc09cc2dae918812f876ea6e9'], file: 'Cloud-Terms.md', from: '8. Warranties' },
  { id: 'personal', kind: 'contract', repo: ['Bonterms/Data-Protection-Addendum', '68edf622cc850488492d74df62764ee943ef444a'], file: 'Data-Protection-Addendum.md', from: '4. Subprocessors' },
  { id: 'ripser', kind: 'paper', repo: ['scikit-tda/ripser.py', '3f6602571d7d69c4cfa723fc73d3d8787b8b0661'], file: 'paper.md' },
  { id: 'yellowbrick', kind: 'paper', repo: ['DistrictDataLabs/yellowbrick', 'f7a8e950bd31452ea2f5d402a1c5d519cd163fd5'], file: 'paper/paper.md' },
  { id: 'arviz', kind: 'paper', repo: ['arviz-devs/arviz', '9afc1f20bd9a856ea7d3d7b6832b7ce863033c23'], file: 'paper/paper.md' },
  { id: 'momepy', kind: 'paper', repo: ['pysal/momepy', '3da2ec382e6d556696e0ff35649e27fc2bc4d07c'], file: 'paper/paper.md' },
  { id: 'pooch', kind: 'paper', repo: ['fatiando/pooch', 'a3cc96c7b3b24f42471f2932c1f9ec27fd763c83'], file: 'paper/paper.md' },
  { id: 'bids', kind: 'paper', repo: ['mne-tools/mne-bids', 'b5903efaf8255aa57bcebc29b6bd5205244a08e2'], file: 'paper/paper.md' },
  { id: 'mlr', kind: 'paper', repo: ['mlr-org/mlr3', '2457d1a9bd600dcc178d8f26f54a8e53c0321c63'], file: 'paper/paper.md' },
  { id: 'correlation', kind: 'paper', repo: ['easystats/correlation', '56e5c0add900c27f03a18bd15c8f403a46f41693'], file: 'paper/paper.md' },
  { id: 'altair', kind: 'paper', repo: ['altair-viz/altair', '0808580a6143b533a8358df701f9663ece6f4153'], file: 'paper/paper.md' },
  { id: 'pyvista', kind: 'paper', repo: ['pyvista/pyvista', 'a5858e984ebdfad105b0116463144478b5e2569e'], file: 'joss/paper.md' },
];
const MOST = 700; // words of each

/** Markdown to blocks: headings, paragraphs and points. Pictures, code, tables and the head of the file are left out. */
function blocksOf(md) {
  const text = md.replace(/^\uFEFF?---\r?\n[\s\S]*?\n---\r?\n/, '').replace(/```[\s\S]*?```/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|\{:[^}]*\}/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)(?:\{[^}]*\})?/g, '').replace(/<(?:style|script)[\s\S]*?<\/(?:style|script)>/gi, '').replace(/<[^>]+>/g, '');
  const plain = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1').replace(/\[-?@[^\]]*\]/g, '').replace(/\\([^\w\s])/g, '$1').replace(/\*\*|__|(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])|`/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,;])/g, '$1').trim();
  const out = [];
  for (const part of text.split(/\r?\n\s*\r?\n/)) {
    if (/^\s*[|$]|^\s*\[[^\]]+\]:\s/.test(part)) continue;
    for (const piece of part.split(/\r?\n(?=\s*(?:[-*+]|\d+\.|[a-z]\.|#+)\s)|(?<=^#+ [^\n]*)\r?\n/m)) {
      const head = /^\s*#+\s/.test(piece), said = plain(piece.replace(/^\s*(?:#+|[-*+]|\d+(?:\.\d+)*\.|[a-z]\.)\s+/, ''));
      if (said) out.push({ kind: head || /^[^.!?;:]{2,60}$/.test(said) && said.split(' ').length < 8 ? 'h' : 'p', text: said });
    }
  }
  return out;
}

/** The stretch of a text that was marked. */
function stretch(md, { from }) {
  const all = blocksOf(md), at = from ? all.findIndex((b) => b.text.startsWith(from)) : 0, out = [];
  if (at < 0) throw Error(`No paragraph begins with “${from}”.`);
  for (let i = at, n = 0; i < all.length && n < MOST && !/^(?:acknowledge?ments?|references)$/i.test(all[i].text); i++) out.push(all[i]), (n += wordsIn(all[i].text));
  while (out.at(-1)?.kind === 'h') out.pop();
  return out;
}

async function fetchAll(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const t of TEXTS) {
    const file = path.join(dir, `${t.id}.md`);
    if (fs.existsSync(file)) continue;
    const url = `https://raw.githubusercontent.com/${t.repo[0]}/${t.repo[1]}/${t.file}`, r = await fetch(url);
    if (!r.ok) throw Error(`${r.status} for ${url}`);
    fs.writeFileSync(file, await r.text());
  }
}
const read = (dir) => TEXTS.map((t) => ({ ...t, blocks: stretch(fs.readFileSync(path.join(dir, `${t.id}.md`), 'utf8'), t) }));

if (require.main === module) fetchAll(process.argv[2] || '.').then(() => console.log(`${TEXTS.length} texts are there.`));
module.exports = { TEXTS, read, fetchAll, blocksOf };
