'use strict';
// What Bob knows of the programs of students and researchers: the right guide for each window, the right line for each request, and nothing taken from others.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PROGRAMS, advice, appOf, mentioned, recipes } = require('../src/main/guides');

const KNOW = path.join(__dirname, '..', 'src/main/know');
const FILES = fs.readdirSync(KNOW).filter((f) => /^science.*\.js$/.test(f)).map((f) => require(path.join(KNOW, f)));
const MINE = FILES.flatMap((f) => f.programs), ADDS = FILES.flatMap((f) => Object.entries(f.adds || {}));
const chrome = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' }), exe = (name, title = 'Something') => ({ title, exe: name });
const told = (front, texts) => advice({ front, texts, wish: texts });

test('each is short, has its three ideas, and shares neither key nor program with another', () => {
  assert.ok(MINE.length >= 26, `${MINE.length}`);
  for (const p of MINE) {
    assert.ok(p.guide.length <= 460, `${p.key}: ${p.guide.length}`);
    assert.match(p.guide, /^[\w ]+\. /, p.key);
    assert.equal(p.ideas.length, 3, p.key);
    for (const i of p.ideas) assert.ok(i.length <= 30, i);
    for (const [when, text] of p.more || []) assert.ok(when instanceof RegExp && text.length < 300, `${p.key}: ${text.length} ${text}`);
    for (const [when, text] of p.jobs || []) assert.ok(when instanceof RegExp && text.length < 300, `${p.key}: ${text.length} ${text}`);
  }
  for (const [key, lines] of ADDS) {
    assert.ok(PROGRAMS.some((p) => p.key === key), key);
    for (const [when, text] of lines) assert.ok(when instanceof RegExp && text.length < 300, `${key}: ${text.length} ${text}`);
  }
  const exes = PROGRAMS.flatMap((p) => p.exe || []);
  assert.equal(new Set(exes).size, exes.length, `twice: ${exes.filter((e, i) => exes.indexOf(e) !== i)}`);
  assert.ok(exes.every((e) => e === e.toLowerCase()));
});

test('what cannot be taken back is asked for, and sources are never made up', () => {
  for (const p of MINE) if (!['molview', 'chemdraw', 'wolfram', 'ltspice', 'scholar', 'pubmed', 'quizlet', 'geogebra'].includes(p.key)) assert.match(p.guide, /confirm/i, p.key);
  for (const key of ['jupyter', 'colab']) assert.match(recipes(key, 'run all of it, run everything')[0].text, /\(confirm\)/, key);
  assert.match(recipes('kaggle', 'submit it')[0].text, /\(confirm\)/);
  for (const key of ['zotero', 'mendeley', 'endnote', 'scholar']) assert.match(PROGRAMS.find((p) => p.key === key).guide, /never (?:make up|invent)/i, key);
  assert.match(recipes('gdocs', 'add a citation in APA', 1, chrome('Essay - Google Docs'))[0].text, /never one from memory/);
});

test('windows are recognised', () => {
  for (const [title, key] of [
    ['Untitled0.ipynb - Colab', 'colab'], ['Welcome To Colab - Colab', 'colab'], ['Model.ipynb - Colaboratory', 'colab'], ['analysis.ipynb - JupyterLab', 'jupyter'], ['JupyterLab', 'jupyter'], ['Untitled - Jupyter Notebook', 'jupyter'],
    ['Titanic - Machine Learning from Disaster | Kaggle', 'kaggle'], ['notebook8c1 | Kaggle', 'kaggle'], ['RStudio', 'rstudio'], ['MATLAB Online R2026a', 'matlab'],
    ['My thesis - Overleaf, Online LaTeX Editor', 'overleaf'], ['Your Projects - Overleaf, Online LaTeX Editor', 'overleaf'], ['Desmos | Graphing Calculator', 'desmos'], ['My graph | Desmos', 'desmos'], ['Graphing Calculator - GeoGebra', 'geogebra'], ['GeoGebra Classic', 'geogebra'],
    ['x^2 - Wolfram|Alpha', 'wolfram'], ['Wolfram|Alpha: Computational Intelligence', 'wolfram'], ['MolView', 'molview'], ['crispr - Google Scholar', 'scholar'], ['Google Scholar', 'scholar'], ['asthma - Search Results - PubMed', 'pubmed'], ['PubMed', 'pubmed'],
    ['Cell biology Flashcards | Quizlet', 'quizlet'], ['Decks - AnkiWeb', 'anki'], ['Biology - OneNote', 'onenote'], ['My Library | Zotero', 'zotero'],
  ]) assert.equal(appOf(chrome(title)), key, title);
  for (const [name, key] of [['rstudio', 'rstudio'], ['matlab', 'matlab'], ['octave-gui', 'octave'], ['stats', 'spss'], ['statamp-64', 'stata'], ['origin64', 'origin'], ['prism', 'prism'], ['zotero', 'zotero'], ['endnote', 'endnote'], ['chemdraw', 'chemdraw'], ['ltspice', 'ltspice'], ['logisim-evolution', 'logisim'], ['anki', 'anki'], ['onenote', 'onenote'], ['geogebra', 'geogebra']]) assert.equal(appOf(exe(name)), key, name);
  assert.equal(appOf(exe('origin')), '', 'that is a shop for games');
});

test('they take nothing from others', () => {
  for (const [title, key] of [
    ['Jupyter Notebook tutorial - YouTube', 'youtube'], ['How to use Desmos - YouTube', 'youtube'], ['overleaf table - Google Search', 'web'], ['Jupiter (planet) - Wikipedia', 'web'], ['Kaggle - Wikipedia', 'web'], ['jupyterlab/jupyterlab: JupyterLab computational environment. · GitHub', 'github'],
    ['Zotero notes - Google Docs', 'gdocs'], ['Anki plan - Notion', 'notion'], ['The origin of species', 'web'], ['Prism of Reality: a review', 'web'], ['Statistics - Google Sheets', 'gsheets'], ['desmos.pdf', 'pdf'],
  ]) assert.equal(appOf(chrome(title)), key, title);
  for (const text of ['make one note of that', 'what is the origin of this word', 'look at the stats', 'sing it an octave higher', 'buy latex gloves', 'write a paper about prisms', 'what does the stat sheet say', 'open my notebook', 'the prism in physics', 'put that into my notes', 'good notes help'])
    for (const k of mentioned(text)) assert.ok(!MINE.some((p) => p.key === k), `${text}: ${k}`);
});

const ASKED = [
  [chrome('a.ipynb - JupyterLab'), 'run everything from the top', /Restart Kernel and Run All/],
  [chrome('a.ipynb - JupyterLab'), 'export it as a PDF', /Save and Export Notebook As/],
  [chrome('a.ipynb - JupyterLab'), 'why does this give an error', /last line of the traceback/],
  [chrome('a.ipynb - JupyterLab'), 'it is stuck, stop it', /Interrupt/],
  [chrome('a.ipynb - JupyterLab'), 'delete this cell', /dd deletes a cell \(confirm\)/],
  [chrome('b.ipynb - Colab'), 'use a GPU', /Change runtime type/],
  [chrome('b.ipynb - Colab'), 'connect my drive', /drive\.mount/],
  [chrome('b.ipynb - Colab'), 'upload the csv file', /files\.upload/],
  [chrome('b.ipynb - Colab'), 'where do I put my API key', /Secrets/],
  [chrome('Titanic | Kaggle'), 'submit this to the leaderboard', /sample_submission/],
  [exe('rstudio'), 'compare the two groups with a t-test', /t\.test\(y ~ group/],
  [exe('rstudio'), 'make a box plot of the weights', /ggplot\(df/],
  [exe('rstudio'), 'knit the report', /ctrl\+shift\+k/],
  [exe('rstudio'), 'load the csv file', /read_csv/],
  [exe('matlab'), 'plot the voltage', /exportgraphics/],
  [exe('matlab'), 'fit a polynomial', /polyfit/],
  [exe('matlab'), 'matrix dimensions must agree, what now', /\.\* \.\//],
  [exe('octave-gui'), 'the statistics function is undefined', /pkg load/],
  [exe('stats'), 'compare the two groups with a t-test', /T-TEST GROUPS/],
  [exe('stats'), 'run an ANOVA with Tukey', /ONEWAY score BY group/],
  [exe('stats'), 'how reliable is the scale, Cronbach', /RELIABILITY/],
  [exe('stats'), 'which test do I need', /three or more ANOVA/],
  [exe('statase-64'), 'run a regression with robust errors', /vce\(robust\)/],
  [exe('statase-64'), 'import the excel file', /firstrow clear/],
  [exe('origin64'), 'fit a gauss curve', /Nonlinear Curve Fit/],
  [exe('origin64'), 'export the figure for the paper', /dpi/],
  [exe('prism'), 'find the IC50', /Variable slope/],
  [exe('prism'), 'put the stars on the graph', /bracket and stars/],
  [exe('excel', 'Lab.xlsx - Excel'), 'is the difference significant', /T\.TEST/],
  [exe('excel', 'Lab.xlsx - Excel'), 'add a trendline with its equation', /Display Equation/],
  [exe('excel', 'Lab.xlsx - Excel'), 'do an ANOVA', /Analysis ToolPak/],
  [chrome('Lab - Google Sheets'), 'give me the standard deviation', /STDEV\.S/],
  [chrome('Thesis - Overleaf, Online LaTeX Editor'), 'it does not compile', /Only the first|only the first/],
  [chrome('Thesis - Overleaf, Online LaTeX Editor'), 'put in a table with the results', /booktabs/],
  [chrome('Thesis - Overleaf, Online LaTeX Editor'), 'how many words is it', /Word Count/],
  [exe('zotero'), 'make a bibliography in APA', /Create Bibliography from Items/],
  [exe('zotero'), 'export it for Overleaf as bibtex', /Export Collection/],
  [exe('zotero'), 'merge the duplicates', /Merge 2 items/],
  [exe('endnote'), 'import the ris file', /RIS/],
  [chrome('sleep - Google Scholar'), 'find newer papers', /Cited by/],
  [chrome('sleep - Google Scholar'), 'cite this one in MLA', /press Cite/],
  [chrome('asthma - Search Results - PubMed'), 'only systematic reviews', /"systematic review"\[pt\]/],
  [exe('winword', 'Paper.docx - Word'), 'insert a citation with Zotero', /Zotero or EndNote tab/],
  [exe('winword', 'Paper.docx - Word'), 'write the equation for the energy', /alt\+=/],
  [chrome('Essay - Google Docs'), 'add the citations in MLA', /Tools > Citations/],
  [chrome('Desmos | Graphing Calculator'), 'add a slider for a', /add slider/],
  [chrome('Desmos | Graphing Calculator'), 'fit a line to these points', /y_1~mx_1\+b/],
  [chrome('Desmos | Graphing Calculator'), 'only from 0 to 3', /\{0<x<3\}/],
  [chrome('Graphing Calculator - GeoGebra'), 'show the tangent at one', /Tangent\(1, f\)/],
  [chrome('Graphing Calculator - GeoGebra'), 'where do they cross', /Intersect\(f, g\)/],
  [chrome('x - Wolfram|Alpha'), 'integrate x squared', /integrate x\^2/],
  [exe('chemdraw'), 'what is the molar mass and formula', /Show Analysis Window/],
  [exe('ltspice'), 'show the frequency response of the filter', /\.ac dec/],
  [exe('logisim'), 'start the clock', /ctrl\+k/],
  [exe('anki'), 'import the list of words', /one card a line/],
  [exe('anki'), 'I get too many reviews per day', /Maximum reviews/],
  [chrome('Biology Flashcards | Quizlet'), 'make a set from my notes', /one question, one short answer/],
  [exe('onenote', 'Biology - OneNote'), 'put the slides in so that I can write on them', /File Printout/],
  [exe('notion', 'Notion'), 'write the formula for the circle', /\/math/],
  [exe('obsidian', 'Obsidian'), 'embed page 3 of the pdf', /#page=3/],
  [exe('zoom', 'Zoom Meeting'), 'join the breakout room', /Ask for Help/],
  [exe('ms-teams', 'Biology | Microsoft Teams'), 'hand in my homework', /Turn in/],
];
test('each request gets the line that it needs, and not much more', () => {
  assert.ok(ASKED.length >= 40);
  for (const [front, text, way] of ASKED) {
    const lines = told(front, text);
    assert.match(lines.map((l) => l.text).join('\n'), way, `${front.title} | ${text} got ${lines.map((l) => l.key)}`);
    assert.ok(lines.length <= 6, `${text}: ${lines.length} lines`);
  }
});

test('what others ask in Excel, Word and Docs is answered as before', () => {
  for (const [key, text, way] of [['excel', 'make a chart', /^Chart/], ['excel', 'add up the prices', /^Total/], ['word', 'add page numbers', /^Page numbers/], ['word', 'add a bibliography', /^Sources: References/], ['gdocs', 'download it as a PDF', /^Copy as PDF/], ['zoom', 'share my screen', null], ['teams', 'join the meeting', /^Joining/]]) {
    const got = recipes(key, text)[0]?.text;
    if (way) assert.match(got, way, text); else assert.equal(got, undefined, text);
  }
});
