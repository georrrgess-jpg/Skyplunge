'use strict';
// LaTeX: which wishes are for it, what is found before any TeX has seen it, that no source comes in that nobody has found,
// and the PDF itself where there is a TeX.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tool = require('../src/main/craft/tools/latex');
const { look, bib, files } = require('../src/main/craft/latex/project');
const build = require('../src/main/craft/latex/build');
const { run } = require('../src/main/craft/run');
const { open: unzip } = require('../src/main/library/zip');
const { measure } = require('../src/main/critic/measures/latex');

const TEX = build.engine(), folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tex-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const doc = (body, head = '') => `\\documentclass{article}\n${head}\n\\begin{document}\n${body}\n\\end{document}`;
const BIB = '@article{lee2020, author = {Lee, Ana and Roy, Tom}, title = {Sleep and {Memory} in Students}, journal = {Journal of Sleep}, year = {2020}, volume = 3, pages = {1--9}, doi = {10.1000/x_1}}\n@book{poe1999, author = "Poe, Kim", title = "On Rest", publisher = {Old Press}, year = 1999}\n';

test('a wish for LaTeX is known, and nothing else is taken', () => {
  const yes = ['write a lab report in LaTeX about the pendulum', 'make me a CV in LaTeX', 'create a beamer presentation on black holes', 'make beamer slides about sorting algorithms', 'write a paper on sleep and memory in LaTeX with sources', 'make an Overleaf project for my thesis', 'write my cover letter in latex', 'turn my notes.docx into a LaTeX document', 'convert essay.docx to LaTeX', 'make a LaTeX template for lab reports', 'write a maths exam in LaTeX with solutions', 'create a worksheet on fractions in LaTeX', 'prepare a LaTeX handout on derivatives', 'typeset my homework in LaTeX',
    'please make a LaTeX paper about bees', 'could you write a report in latex on wind energy', 'I need a LaTeX document with the proof of Pythagoras', 'make a latex table of the planets for my paper', 'draft a thesis chapter in LaTeX on neural networks', 'write a formal letter using LaTeX', 'make a two-column IEEE paper in LaTeX', 'build a LaTeX project for a literature review on microplastics', 'make a resume with LaTeX', 'write lecture notes in LaTeX about groups', 'make a problem set in LaTeX with ten integrals', 'create an exam in LaTeX for grade 9 physics', 'write the solutions to these exercises as a LaTeX document', 'make me an academic poster in LaTeX', 'generate a LaTeX article on photosynthesis', 'produce a LaTeX report from data.csv',
    'put together an Overleaf document for my group project', 'write an essay about Rome for Overleaf', 'make slides in beamer about the French Revolution', 'do a 10 slide beamer talk on CRISPR', 'set up a LaTeX thesis with chapters', 'make a scientific article in latex about coral reefs with at least 5 references', 'create a LaTeX cheat sheet document on trigonometry', 'write an abstract and introduction in LaTeX for my paper', 'write a proof in LaTeX that root two is irrational, as a document', 'format my essay as a LaTeX document', 'Bob, make a LaTeX letter to my landlord', 'help me write a paper in LaTeX', 'also make a LaTeX version of my report', 'now make a beamer deck from my notes.md', 'I want a LaTeX CV', 'write a chemistry lab report in LaTeX', 'draw a TikZ figure of a triangle in a LaTeX document', 'make a tikz diagram of a neural network', 'create a LaTeX project with a bibliography on climate policy', 'write a short LaTeX paper that explains Bayes',
    'make a quiz in LaTeX with ten questions', 'make a homework sheet in LaTeX', 'write a grant proposal in LaTeX', 'typeset this poem in LaTeX as a document', 'make a letter in LaTeX and one in Word', 'can you make me a LaTeX assignment template', 'write a LaTeX essay on Kant', 'prepare my dissertation chapter in Overleaf', 'make a LaTeX document with my timetable', 'create a LaTeX report about our survey'];
  const no = ['what is LaTeX', 'open Overleaf', 'how do I make a table in LaTeX', 'explain photosynthesis', 'quiz me', 'start a study session', 'write me an essay about Rome', 'make a presentation about bees', 'make a CV', 'write a letter to my landlord', 'compile this in Overleaf', 'recompile my project', 'fix the error in this LaTeX project', 'close TeXstudio', 'install MiKTeX', 'buy latex gloves', 'are latex mattresses good', 'do I have a latex allergy', 'the LaTeX code for the quadratic formula', 'give me the LaTeX for the integral of x squared', 'write the quadratic formula in LaTeX', 'convert this equation to LaTeX', 'cite this in APA', 'find papers about bees', 'summarise this paper', 'make slides about volcanoes in PowerPoint', 'make a poster in Canva', 'write a report in Word', 'make a Google doc', 'who made LaTeX',
    'is LaTeX better than Word', 'why does LaTeX move my figure', 'where is my thesis', 'find my LaTeX files', 'open thesis.tex', 'delete main.tex', 'translate this letter', 'read my essay to me', 'make flashcards about LaTeX', 'explain this proof', 'teach me LaTeX', 'print the report', 'make a to-do list', 'email my CV to Anna', 'when is the exam', 'set a timer', 'turn up the volume', 'make a website', 'take a screenshot', 'make a table in Excel', 'draw a triangle in Paint', 'plot x squared', 'graph y = x in Desmos', 'write a poem', 'make a birthday card', 'proofread my essay', 'how long is my essay', 'add a page in this Overleaf project', 'put a figure on the page in the open Overleaf project', 'go to Overleaf'];
  assert.ok(yes.length >= 60 && no.length >= 60, `${yes.length} ${no.length}`);
  assert.deepEqual(yes.filter((s) => !tool.wants(s)), []);
  assert.deepEqual(no.filter((s) => tool.wants(s)), []);
});

test('what is wrong is found before any TeX has seen it', () => {
  const bad = (s, o) => look(s, o).bad.join('\n');
  assert.equal(bad(doc('Hello, $x_1$ costs 5\\,\\% and \\verb|a_b $|. % } { $')), '');
  assert.match(bad(doc('\\textbf{a')), /line 4: a \{ that is never closed/);
  assert.match(bad(doc('a}')), /a \} too many/);
  assert.match(bad(doc('\\begin{itemize}\\item a')), /\\end\{document\}, but \\begin\{itemize\} from line 4 is still open/);
  assert.match(bad(doc('\\begin{tabular}{l}\\toprule a\\end{tabular}')), /\\toprule needs \\usepackage\{booktabs\}/);
  assert.match(bad(doc('\\citep{lee2020}', '')), /\\citep needs \\usepackage\{natbib\}/);
  assert.match(bad(doc('\\foobarbaz')), /\\foobarbaz is not a command/);
  assert.equal(bad(doc('\\foo{x}', '\\newcommand{\\foo}[1]{\\emph{#1}}')), '');
  assert.match(bad(doc('It costs $5.')), /a \$ in this paragraph has no partner/);
  assert.match(bad(doc('the file my_data is')), /has a _ or \^ outside of a formula/);
  assert.match(bad(doc('see \\ref{fig:a}')), /no \\label for: fig:a/);
  assert.match(bad(doc('\\includegraphics{cat.png}', '\\usepackage{graphicx}')), /There is no picture “cat.png”/);
  assert.equal(bad(doc('\\includegraphics{cat}', '\\usepackage{graphicx}'), { pictures: ['cat.png'] }), '');
  assert.match(bad(doc('\\begin{align}a&=b\\end{align}')), /align needs \\usepackage\{amsmath\}/);
  assert.match(bad('hello'), /documentclass is missing/);
  assert.match(bad(doc('x', '\\usepackage{shellesc}')), /shellesc is not on the list/);
  assert.match(bad(`${doc('\\input{sections/one}')}\n%%% file: sections/two.tex\nx`), /no file sections\/one\.tex/);
  assert.equal(bad(`${doc('\\input{sections/one}')}\n%%% file: sections/one.tex\nx`), '');
  // In TikZ, plots, exams, chemistry and slides
  assert.equal(bad(doc('\\begin{tikzpicture}\\draw[->] (0,0) -- (1,1) node[above] {a};\\foreach \\x in {1,2} \\fill (\\x,0) circle (2pt);\\end{tikzpicture}\\begin{tikzpicture}\\begin{axis}\\addplot {x^2};\\end{axis}\\end{tikzpicture}\\ce{H2O}', '\\usepackage{pgfplots,mhchem}')), '');
  assert.equal(bad('\\documentclass{exam}\\begin{document}\\begin{questions}\\question[2] Why?\\begin{solution}a\\end{solution}\\end{questions}\\end{document}'), '');
  assert.equal(bad('\\documentclass{beamer}\\usetheme{default}\\setbeamertemplate{navigation symbols}{}\\begin{document}\\begin{frame}{A}\\pause\\alert{b}\\end{frame}\\end{document}'), '');
});

test('nothing in a document reaches files or programs', () => {
  for (const s of ['\\input{/etc/passwd}', '\\input ../x', '\\immediate\\write18{ls}', '\\openin5=x', '\\csname input\\endcsname x', '\\begin{input}{x}\\end{input}', '\\catcode`\\@=11', '\\directlua{os.execute("ls")}', '^^5cinput x', '\\lstinputlisting{x}', '\\verbatiminput{x}', '\\ShellEscape{ls}', '\\includepdf{x}', '\\pgfplotstableread{/etc/passwd}\\t', '\\makeatletter\\@input{x}', '\\scantokens{x}', '\\newwrite\\f', '\\UseName{input}', '\\expandafter\\x', '\\special{x}'])
    assert.ok(tool.check(doc(s, '\\usepackage{listings,verbatim,pdfpages,pgfplotstable,etoolbox}'), {}).length, s);
});

test('a source that nobody has found does not get in', () => {
  const entries = bib(BIB);
  assert.deepEqual([entries.bad, entries.entries.map((e) => [e.key, e.kind, e.fields.year])], [[], [['lee2020', 'article', '2020'], ['poe1999', 'book', '1999']]]);
  assert.match(bib('@article{a, title = {x} year = 2}').bad.join(), /comma or a brace is missing/);
  const ready = { bib: BIB, sources: entries.entries, notes: '' }, text = doc('As \\citet{lee2020} say.\\bibliographystyle{plainnat}\\bibliography{refs}', '\\usepackage{natbib}\\usepackage{hyperref}');
  assert.deepEqual(tool.check(text, { ready }), []);
  assert.match(tool.check(text.replace('lee2020', 'foo2021'), { ready }).join(), /cited but not in the list: foo2021/);
  assert.match(tool.check(`${text}\n%%% file: refs.bib\n@article{lee2020, author={Lee}, title={Another thing altogether}, journal={J}, year=2020}`, { ready }).join(), /Nobody has found these sources[^]*lee2020/);
  assert.match(tool.check(`${text}\n%%% file: refs.bib\n@article{lee2020, author={Lee}, title={Invented}, journal={J}, year=2020}`, {}).join(), /source for/);
});

test('without a TeX there is a project that Overleaf takes, with the cited sources only', async (t) => {
  const dir = folder(t), pic = path.join(dir, 'My cat.png');
  fs.writeFileSync(pic, Buffer.from('iVBORw0KGgo=', 'base64'));
  const source = doc('By [[your name]]. \\cite{lee2020} \\includegraphics{My-cat.png}\\bibliographystyle{plain}\\bibliography{refs}', '\\usepackage{graphicx}');
  const m = await tool.make({ source, title: 'My: paper', options: {}, dir: path.join(folder(t)), ready: { bib: BIB, kept: [{ file: pic, name: 'My-cat.png' }], tool: null, kind: 'paper' }, run });
  const zip = unzip(fs.readFileSync(m.files[0].path));
  assert.deepEqual(zip.names.sort(), ['My-cat.png', 'README.txt', 'main.tex', 'refs.bib']);
  assert.ok(/lee2020/.test(zip.text('refs.bib')) && !/poe1999/.test(zip.text('refs.bib')));
  assert.match(m.tells.join(' '), /New project, Upload project.*Only you can fill in: your name/);
  assert.deepEqual(Object.keys(files('%%% file: a/b.tex\nx\n%%% file: refs.bib\ny')), ['a/b.tex', 'refs.bib']);
});

test('the critic strikes out what nobody measured, quoted or named', () => {
  const of = (source, more = {}) => measure({ request: 'a paper', made: { look: look(source), warnings: [], pages: 2, kind: 'paper', ...more }, ready: {} }).map((f) => f.what).join('\n');
  assert.match(of(doc('We asked $n = 120$ people ($p < 0.03$). \\enquote{This is a long sentence that nobody has ever said anywhere} \\begin{table}\\begin{tabular}{l|l}a\\end{tabular}\\caption{Some numbers here now}\\label{t}\\end{table}', '\\usepackage{csquotes}')), /never named in the text[^]*stands below[^]*vertical lines[^]*Nobody has seen this quotation[^]*Results that nobody measured/);
  assert.match(of(doc('x'), { warnings: [{ kind: 'wide', by: 50, line: 3 }] }), /18 mm near line 3/);
  assert.match(measure({ request: 'a 4 page paper', made: { look: look(doc('x')), warnings: [], pages: 1, kind: 'paper' } }).map((f) => f.what).join(), /1 pages, 4 page/);
});

const only = { skip: TEX?.kind === 'tex' ? false : 'no TeX here' };
test('points that are counted twice or do not add up are seen, and places to fill in keep their place', () => {
  assert.equal(files('\\midrule\n[[site]] & 1')['main.tex'], '\\midrule\n{}[[site]] & 1\n');
  assert.equal(files('\\item [[your task]]\n\\\\[[town]]\n\\item[a] b')['main.tex'], '\\item {}[[your task]]\n\\\\{}[[town]]\n\\item[a] b\n');
  const exam = (q) => measure({ request: 'an exam with 10 points', made: { kind: 'exam', pages: 1, look: look(`\\documentclass[addpoints]{exam}\\begin{document}\\begin{questions}${q}\\begin{solution}x\\end{solution}\\end{questions}\\end{document}`) } }).map((f) => f.what).join('\n');
  assert.match(exam('\\question[10] A \\begin{parts}\\part[4] b \\part[6] c\\end{parts}'), /counted twice in 1 question/);
  assert.match(exam('\\question[4] A \\question[5] B'), /add up to 9, 10 were asked for/);
  assert.doesNotMatch(exam('\\question A \\begin{parts}\\part[4] b \\part[6] c\\end{parts}'), /points/i);
});

test('the PDF is made, with its sources and its pages to look at', only, async (t) => {
  const source = doc('\\section{A}\\label{s}See \\ref{s} and \\citet{lee2020}.\\newpage b\\newpage c\\bibliographystyle{plainnat}\\bibliography{refs}', '\\usepackage{natbib}\\usepackage[hidelinks]{hyperref}');
  const m = await tool.make({ source, title: 'P', options: {}, dir: folder(t), ready: { bib: BIB, tool: TEX, kind: 'paper' }, run });
  assert.equal(m.pages, 3);
  assert.deepEqual(m.warnings.filter((w) => w.kind === 'lost'), []);
  assert.equal(fs.readFileSync(m.files[0].path).subarray(0, 5).toString(), '%PDF-');
  if (TEX.pdftoppm) assert.equal(m.pictures.length, 1); // three pages on one sheet
  await assert.rejects(tool.make({ source: doc('$a$ \\frac{1}{2}'), title: 'P', options: {}, dir: folder(t), ready: { tool: TEX }, run }), (e) => e.mend && /line 4: Missing \$ inserted/.test(e.message));
});
test('a small TeX without a package: once it is tried without, then the project goes out all the same', only, async (t) => {
  const ready = { tool: TEX }, source = doc('Hello, this is a short text.', '\\usepackage{amsmath}');
  // As if amsmath were not there: the run is answered with the log that such a TeX writes.
  const small = async (file, args, o) => { fs.writeFileSync(path.join(o.cwd, 'main.log'), "! LaTeX Error: File `amsmath.sty' not found.\n\nl.3 \\begin{document}\n"); return { code: 1, out: '', err: '' }; };
  await assert.rejects(tool.make({ source, title: 'Small', dir: folder(t), ready, run: small }), (e) => e.mend && /amsmath\.sty is not installed/.test(e.message));
  const m = await tool.make({ source, title: 'Small', dir: folder(t), ready, run: small });
  assert.deepEqual(m.files.map((f) => path.basename(f.path)), ['Small for Overleaf.zip', 'main.tex']);
  assert.match(m.tells.join(' '), /Your LaTeX lacks amsmath/);
});

test('TeX itself reads nothing outside the project and starts nothing', only, async (t) => {
  const dir = folder(t), secret = path.join(folder(t), 'secret.tex');
  fs.writeFileSync(secret, 'SECRET');
  fs.writeFileSync(path.join(dir, 'main.tex'), doc(`\\immediate\\write18{touch ran}\\IfFileExists{${secret}}{\\input{${secret}}}{}x`));
  await build.pdf({ dir, tool: TEX, look: { files: {}, entries: [], cites: [], packages: [], whole: '' }, run }).catch(() => {});
  assert.ok(!fs.existsSync(path.join(dir, 'ran')));
  assert.ok(!/\(.*secret\.tex/.test(fs.readFileSync(path.join(dir, 'main.log'), 'utf8').replace(/\\input\{[^}]*\}/g, '')) || /not writable|not allowed|openin_any/.test(fs.readFileSync(path.join(dir, 'main.log'), 'utf8')));
});

test('a MiKTeX with only the basics gets the packages by itself after a yes, and never without', async (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-miktex-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { TOOLS } = require('../src/main/craft'), source = '\\documentclass{scrartcl}\n\\begin{document}\nHello\n\\end{document}';
  const go = async (yes, name) => {
    const at = path.join(dir, name), asks = [], ran = [];
    fs.mkdirSync(at);
    const run = async (_file, args, { cwd }) => {
      if (args.at(-1) !== 'main.tex') return { code: 1, out: '', err: '' };
      ran.push(args.find((a) => /installer/.test(a)));
      const has = args.includes('-enable-installer');
      fs.writeFileSync(path.join(cwd, 'main.log'), has ? 'Output written on main.pdf (1 page, 9 bytes).' : "! LaTeX Error: File `scrartcl.cls' not found.\n\nl.1 x\n");
      if (has) fs.writeFileSync(path.join(cwd, 'main.pdf'), '%PDF-1.5');
      return { code: has ? 0 : 1, out: '', err: '' };
    };
    const ready = { tool: { kind: 'tex', pdflatex: 'pdflatex.exe', miktex: true }, kind: 'document' }, make = () => TOOLS.get('latex').make({ source, title: 'A', dir: at, ready, run, ask: async (q, { key }) => { asks.push(key); return yes; } });
    const made = await make().catch((e) => { if (!e.lacks) throw e; return make(); });
    return { asks, ran, ends: made.files.map((f) => path.extname(f.path)), tells: made.tells.join(' ') };
  };
  const yes = await go(true, 'yes'), no = await go(false, 'no');
  assert.deepEqual([yes.asks, yes.ran.slice(0, 2)], [['latex packages'], ['-disable-installer', '-enable-installer']]); assert.ok(yes.ends.includes('.pdf'));
  assert.deepEqual(no.asks, ['latex packages'], 'asked once'); assert.ok(!no.ran.includes('-enable-installer') && !no.ends.includes('.pdf') && no.ends.includes('.zip')); assert.match(no.tells, /lacks scrartcl/);
});
