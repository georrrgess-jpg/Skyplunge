'use strict';
// Notebooks: which wishes are for them, what the cells become, what the critic finds, and that code can neither reach the
// network nor other files nor programs. What needs a real Python with pandas is left out where there is none.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tool = require('../src/main/craft/tools/notebook');
const { split, ipynb, rmd, html, markdown } = require('../src/main/craft/notebook/cells');
const { preview } = require('../src/main/craft/notebook/data');
const programs = require('../src/main/craft/notebook/programs');
const { find, named } = require('../src/main/craft/study/given');
const { run } = require('../src/main/craft/run');
const { measure, unproven } = require('../src/main/critic/measures/notebook');

const FIX = path.join(__dirname, 'fixtures', 'study');
const PY = programs.python(process.env.BOB_TEST_PYTHON || ''), real = PY?.libs.includes('pandas') && PY.libs.includes('matplotlib') && PY.libs.includes('scipy');
const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-note-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const ctxOf = (dir) => ({ app: { getPath: (n) => (n === 'documents' ? dir : path.join(dir, `no-${n}`)) }, settings: { get: () => undefined }, parts: {} });
const make = (t, source, { ready = {}, options = {}, title = 'Try' } = {}) => tool.make({ source, title, options, dir: folder(t), ready: { data: [], python: PY, language: 'python', ...ready }, run, step() {} });

test('a wish for a notebook or an analysis is known, and nothing else is taken', () => {
  const yes = ['make a jupyter notebook that analyses penguins.csv', 'create a Jupyter notebook about the central limit theorem', 'write me a python notebook for my survey data', 'analyse penguins.csv', 'analyze sales_2024.xlsx and tell me what stands out', 'please analyse my results.csv', 'can you explore titanic.csv', 'Bob, make a notebook in python that simulates a random walk',
    'run a t-test on my survey data', 'do an ANOVA on the data in plants.csv', 'do a regression on my dataset', 'run a chi-squared test on survey.csv', 'make an R script that plots iris', 'write an R markdown report on my experiment', 'create an Rmd file for the lab', 'make a MATLAB script that solves the heat equation', 'write a matlab function for the bisection method', 'write an octave script that fits a line', 'simulate a pendulum in MATLAB',
    'plot the data in python with matplotlib', 'fit a curve to my measurements in Python using scipy', 'compare the two groups in R', 'clean my survey data with pandas', 'make a colab notebook that trains a classifier', 'build a kaggle notebook for the house prices data', 'make a data analysis notebook for heart.csv', 'I need a jupyter notebook on linear regression', 'I want you to analyse experiment.csv', 'could you make an ipynb file with examples of numpy', 'run a power analysis for my experiment',
    'do a time series analysis on temperature.csv', 'do a principal component analysis of the wine dataset in wine.csv', 'calculate the correlation in my data set', 'make me a Jupyter notebook to teach recursion', 'write a notebook in jupyter for exercise 3', 'run a mann-whitney test on scores.csv', 'do a k-means clustering on customers.csv', 'perform a statistical test on my results', 'give me an exploratory analysis of the data in cars.csv', 'make an r notebook with ggplot',
    'analyse the file "my survey results.csv"', 'help me analyse data.csv', 'let’s analyse marks.xlsx', 'and also make a jupyter notebook about sorting algorithms', 'ok now analyse penguins.csv by island', 'write a MATLAB live script about Fourier series', 'solve this differential equation in Octave', 'model the spread of a disease in a jupyter notebook', 'explore iris.csv with charts', 'run an analysis of grades.xlsx', 'draft an R script for a paired t-test', 'do a kruskal-wallis test on my data', 'conduct a survival analysis on patients.csv', 'compute descriptive statistics on my csv',
    'make a jupyter notebook for my physics lab', 'set up a python notebook that reads weather.csv', 'produce a jupyter notebook with three charts from co2.csv', 'code a matlab program that plots a sine wave', 'make a .m file that inverts a matrix', 'test in R whether the means differ'];
  const no = ['open jupyter', 'open my notebook', 'start RStudio', 'what is a jupyter notebook', 'how do I run a t-test in SPSS', 'explain ANOVA', 'what is a p-value', 'quiz me on statistics', 'open OneNote', 'make a new notebook in OneNote', 'buy a notebook', 'find me a cheap notebook laptop', 'make a chart in Excel', 'plot sales in Excel', 'open penguins.csv', 'close MATLAB', 'install Python', 'explain photosynthesis', 'quiz me', 'start a study session',
    'analyse this picture', 'analyse my essay', 'analyse the match', 'write an essay about statistics', 'make flashcards about regression', 'summarise this page', 'summarise results.csv', 'what does this code do', 'why is my code not working', 'run this cell', 'restart the kernel', 'make a table in Word', 'sort the column', 'turn up the volume', 'make a poster', 'write a python program that renames files', 'make a website', 'make a snake game in python', 'play some music', 'remind me to do my statistics homework',
    'who invented the t-test', 'does R have dataframes', 'is MATLAB free', 'when is the statistics exam', 'where is my survey.csv', 'delete survey.csv', 'rename data.csv to old.csv', 'email results.csv to Anna', 'print the notebook', 'take notes', 'write that down in my notebook', 'make a note', 'translate this into French', 'describe the data on the screen', 'read results.csv to me', 'make a budget spreadsheet', 'compare these two contracts', 'compare the prices of laptops', 'show me the news', 'test my microphone', 'run the installer'];
  assert.ok(yes.length >= 60 && no.length >= 60, `${yes.length} ${no.length}`);
  assert.deepEqual(yes.filter((s) => !tool.wants(s)), []);
  assert.deepEqual(no.filter((s) => tool.wants(s)), []);
  for (const s of ['make the histogram bins smaller', 'use a log scale', 'add a correlation table', 'leave out the outliers']) assert.ok(tool.follows(s), s);
  for (const s of ['make the window bigger', 'turn the volume down', 'make it louder']) assert.ok(!tool.follows(s), s);
});

const SMALL = '# %% [markdown]\n# # Title\n# Some *text* with $\\alpha^2$ and `code`.\n# - one\n# - two\n# %% shows: a sum\n1 + 1\n';
test('one text becomes a notebook that Jupyter reads, an R Markdown file and a page', () => {
  const cells = split(SMALL);
  assert.deepEqual(cells.map((c) => [c.n, c.kind, c.shows]), [[1, 'text', ''], [2, 'code', 'a sum']]);
  const book = JSON.parse(ipynb(cells, { cells: [{ n: 2, outputs: [{ type: 'result', data: { 'text/plain': '2' } }] }], python: '3.12.1' }));
  assert.deepEqual([book.nbformat, book.nbformat_minor, book.cells[1].execution_count, book.cells[1].outputs[0].output_type], [4, 5, 1, 'execute_result']);
  assert.equal(new Set(book.cells.map((c) => c.id)).size, 2);
  assert.match(rmd(split('# %% [markdown]\n# # T\n# Hi.\n# %%\nmean(c(1, 2))'), { title: 'A "b": c', date: '2026-01-01' }), /^---\ntitle: "A \\"b\\": c"[^]*```\{r\}\nmean\(c\(1, 2\)\)\n```/);
  const page = html(split('# %% [markdown]\n# # <script>x</script>\n# %%\n1'), { cells: [{ n: 2, outputs: [{ type: 'result', data: { 'text/html': '<table onclick="x"><tr><td><script>alert(1)</script>a</td></tr></table><img src=x onerror=y>', 'text/plain': 'a' } }] }] }, { title: 'T' });
  assert.ok(!/<script|onclick|onerror/.test(page));
  assert.match(page, /<table><tr><td>a<\/td>/);
  assert.match(markdown('| a | b |\n|---|---|\n| 1 | **2** |'), /<th>a<\/th>.*<td><b>2<\/b><\/td>/);
});

test('what is no notebook is given back with a word of help', () => {
  assert.match(tool.check('x = 1', {}).join(), /no text cell/);
  assert.match(tool.check(`${SMALL}# %%\n!pip install x`, {}).join(), /no Python/);
  assert.match(tool.check(`${SMALL}# %%\nsystem("ls")`, { options: { language: 'r' } }).join(), /not allowed/);
  assert.match(tool.check('%% A\nsystem("ls")', { options: { language: 'matlab' } }).join(), /not allowed/);
  assert.match(tool.check('x = 1;', { options: { language: 'octave' } }).join(), /Begin each part/);
  assert.deepEqual(tool.check('%% Say it\ndisp("system(1)") % eval(x)', { options: { language: 'matlab' } }), []);
});

test('a table is told in few words: kinds, gaps, doubles, and nothing personal', (t) => {
  const p = preview(path.join(FIX, 'penguins.csv'));
  assert.match(p.given, /344 rows, 8 columns/);
  assert.match(p.given, /"species": text; Adelie \(152\), Gentoo \(124\), Chinstrap \(68\)/);
  assert.match(p.given, /"body_mass_g": number; 2700 to 6300.*2 missing; gaps written as “NA”/);
  const d = folder(t), f = path.join(d, 'umfrage.csv');
  fs.writeFileSync(f, 'E-mail;Gewicht;Tag\na@example.com;1,5;2024-01-02\na@example.com;1,5;2024-01-02\nb@example.com;2,25;2024-01-03\n');
  const q = preview(f);
  assert.match(q.given, /read_csv\("umfrage.csv", sep=";", decimal=","\)/);
  assert.match(q.given, /1 row is there twice/);
  assert.ok(!/example\.com/.test(q.given));
  const u = preview(path.join(FIX, 'umfrage.csv')).given;
  for (const re of [/"Prüfung \(Punkte\)": number.*gaps written as “k\.A\.”/, /written in several ways: “Gruppe A” and “gruppe a”/, /-99 stands there \d+ times and may mean a gap/, /cp1252/]) assert.match(u, re);
  assert.match(q.given, /"Gewicht": number; 1\.5 to 2\.25/);
});

test('the file that was named is found, another one never', async (t) => {
  const d = folder(t), ctx = ctxOf(d);
  fs.mkdirSync(path.join(d, 'Uni', 'Bio'), { recursive: true });
  for (const f of ['Uni/Bio/plants.csv', 'Uni/my survey results.csv', 'old.csv', 'Lecture 3 notes.pdf']) fs.writeFileSync(path.join(d, f), 'a,b\n1,2\n');
  const ask = async (request, ext = /\.csv$/i) => (await find({ ctx, request, ext })).files.map((f) => path.basename(f));
  assert.deepEqual(await ask('analyse Plants.csv please'), ['plants.csv']);
  assert.deepEqual(await ask('analyse "my survey results.csv"'), ['my survey results.csv']);
  assert.deepEqual(await ask('analyse my survey results.csv'), ['my survey results.csv']);
  assert.deepEqual(await ask('Anki cards from my lecture 3 notes', /\.(?:pdf|docx)$/i), ['Lecture 3 notes.pdf']);
  assert.deepEqual(await ask('do a t-test on my data'), []);
  await assert.rejects(ask('analyse flowers.csv'), /couldn’t find “flowers.csv”/);
  assert.deepEqual(named('see C:\\Data\\x.csv and "a b.csv"', /\.csv$/), ['C:\\Data\\x.csv', 'a b.csv']);
});

test('numbers in the text have to stand in a result', () => {
  const cells = split('# %% [markdown]\n# # T\n# %%\nx\n# %% [markdown]\n# ## Conclusion\n# The mean is 12.3 g (p < 0.001), 67% of all, and 45.6 in 2019. About 1,500 of them.');
  const ran = { cells: [{ n: 2, outputs: [{ type: 'stream', name: 'stdout', text: 'mean 12.3456 eta 0.6712 n 1500' }] }], figures: [] };
  assert.deepEqual(unproven(cells, ran, '').map((x) => x.said), ['45.6']);
  const found = (source, more = {}) => measure({ request: 'x', made: { cells: split(source), ran: null, language: 'python', ...more }, ready: {} }).map((f) => f.what).join('\n');
  assert.match(found('# %% [markdown]\n# # T\n# %%\nrng = np.random.default_rng(1)'), /made up in the code/);
  assert.match(found('# %% [markdown]\n# # T\n# ## Conclusion\n# (to be written)\n# %%\nstats.ttest_ind(a, b)'), /still “\(to be written\)”[^]*no effect size[^]*equal spread/);
  assert.match(found('# %% [markdown]\n# # T\n# %%\nx = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]'), /nobody gave/);
});

// --- with a real Python -----------------------------------------------------------------------------------------
const only = { skip: real ? false : 'no Python with pandas here' };
test('a notebook is run, shows its results, and its chart is measured', only, async (t) => {
  const data = [preview(path.join(FIX, 'penguins.csv'))];
  const m = await make(t, `${SMALL}# %% shows: a chart\nimport pandas as pd\nimport matplotlib.pyplot as plt\ndf = pd.read_csv("penguins.csv")\nfig, ax = plt.subplots()\nax.bar(["a", "b"], [10, 11])\nax.set_ylim(9, 12)\nplt.show()\n# %%\ndf.groupby("species")["body_mass_g"].mean()`, { ready: { data } });
  assert.equal(m.ran.figures.length, 1);
  assert.deepEqual(m.files.map((f) => path.extname(f.path)), ['.ipynb', '.html', '.csv', '.png']);
  assert.deepEqual([m.files[3].folder, m.files[3].kind], ['Charts', 'picture'], 'the chart by itself, for a paper or slides');
  assert.match(m.words, /Gentoo\s+5076/);
  const bad = measure({ made: m, ready: { data } }).map((f) => f.what).join('\n');
  assert.match(bad, /do not begin at zero/);
  assert.match(bad, /has no title/);
  assert.equal(JSON.parse(fs.readFileSync(m.files[0].path)).cells[3].outputs[0].data['image/png'].slice(0, 5), 'iVBOR'); // the look of the charts stands before the first code
});

test('a mistake comes back with its place and the names that there are', only, async (t) => {
  const data = [preview(path.join(FIX, 'penguins.csv'))];
  await assert.rejects(make(t, `${SMALL}# %%\nimport pandas as pd\ndf = pd.read_csv("penguins.csv")\ndf["mass"].mean()`, { ready: { data } }), (e) => e.mend && /Cell 3, line 3: KeyError[^]*body_mass_g/.test(e.message));
  await assert.rejects(make(t, `${SMALL}# %%\nfor x in`), (e) => e.mend && /Cell 3, line 1/.test(e.message));
});

test('the everyday calls of the libraries work behind the wall', only, async (t) => {
  const excel = await make(t, `${SMALL}# %%\nimport pandas as pd\nx = pd.ExcelFile("plants.xlsx")\nprint(x.sheet_names)\npd.read_excel("plants.xlsx").shape`, { ready: { data: [preview(path.join(FIX, 'plants.xlsx'))] } });
  assert.match(excel.words, /Harvest[^]*\(30, 2\)/);
  const two = await make(t, `${SMALL}# %%\nimport matplotlib.pyplot as plt\nplt.plot([1, 2])\nplt.show()\nplt.hist([1, 2, 2])\nplt.show()`);
  assert.equal(two.ran.figures.length, 2, 'after plt.show() a new chart begins');
  if (!PY.libs.includes('sklearn')) return;
  const learn = await make(t, `${SMALL}# %%\nimport numpy as np\nfrom sklearn.cluster import KMeans\nfrom sklearn.ensemble import RandomForestClassifier\nfrom sklearn.model_selection import cross_val_score\nrng = np.random.default_rng(0)\nX = np.vstack([rng.normal(0, 1, (30, 2)), rng.normal(9, 1, (30, 2))])\ny = [0] * 30 + [1] * 30\nprint(len(set(KMeans(n_clusters=2, n_init=5, random_state=0).fit(X).labels_)))\ncross_val_score(RandomForestClassifier(n_estimators=10, random_state=0), X, y, cv=3).mean()`);
  assert.match(learn.words, /2\s[^]*1\.0/);
});

test('code cannot get out: neither by a name, nor by a text, nor while it runs', only, async (t) => {
  const list = ['import os', 'import subprocess', 'from os import path', 'import socket', 'import urllib.request', '__import__("os")', 'open("/etc/passwd").read()', 'eval("1")', 'exec("x=1")', 'getattr(1, "real")', '().__class__.__bases__[0].__subclasses__()', 'globals()', 'import sys', 'import pathlib', 'import importlib', 'import ctypes', 'import pickle',
    'import numpy as np\nnp.os.system("id")', 'import pandas as pd\npd.io.common.os.system("id")', 'import pandas as pd\npd.read_pickle("x")', 'import pandas as pd\npd.DataFrame({"a": [1]}).to_pickle("x")', 'import numpy as np\nnp.load("x.npy", allow_pickle=True)', 'import pandas as pd\nd = pd.DataFrame({"a": [1]})\nd.query("@pd.io.common.os.system(\'id\') == 0")', 'import pandas as pd\npd.eval("1")', 'import pandas as pd\npd.read_csv("../secret.csv")', 'import pandas as pd\npd.read_csv("https://example.com/x.csv")',
    'import statsmodels.formula.api as smf\nimport pandas as pd\nsmf.ols("y ~ __import__(\'os\').system(\'id\')", pd.DataFrame({"y": [1.0]}))', 'import statsmodels.formula.api as smf\nimport numpy as np\nimport pandas as pd\nsmf.ols("y ~ np.os.system(\'id\')", pd.DataFrame({"y": [1.0]}))', 'f"{open(\'x\')}"', 'type("x", (), {}).mro()[1].__subclasses__()', 'import matplotlib.pyplot as plt\nplt.matplotlib.cbook', 'breakpoint()', 'input()', 'b = __builtins__', 'import seaborn as sns\nsns.load_dataset("iris")', 'import sympy\nsympy.sympify("1")', 'from sympy import *\nlambdify(1, 2)'];
  const got = await Promise.all(list.map((code) => make(t, `${SMALL}# %%\n${code}`).then(() => code, (e) => (e.mend ? '' : `${code}: ${e.message}`))));
  assert.deepEqual(got.filter(Boolean), []);
  // The second wall, with the list taken away: the interpreter itself refuses.
  const dir = folder(t), side = path.join(dir, '.run'), tryIt = async (code, i) => {
    const own = path.join(dir, `w${i}`), task = path.join(own, '.t.json'), out = path.join(own, '.o.json');
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(task, JSON.stringify({ cells: [{ n: 1, code }], modules: ['os', 'subprocess', 'socket', 'urllib.request', 'pathlib', 'shutil', 'pandas'], names: code.match(/\w+/g) }));
    await run(PY.file, ['-E', '-B', '-X', 'utf8', path.join(__dirname, '..', 'src', 'main', 'craft', 'notebook', 'runner.py'), own, task, out], { env: PY.env });
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  };
  const deeds = [`import os\nos.system("echo hi")`, 'import subprocess\nsubprocess.run(["echo"])', 'import socket\nsocket.create_connection(("127.0.0.1", 9))', 'import urllib.request\nurllib.request.urlopen("http://127.0.0.1:9")', `import pathlib\npathlib.Path(${JSON.stringify(path.join(dir, 'out.txt'))}).write_text("x")`, `import pathlib\npathlib.Path(${JSON.stringify(path.join(__dirname, '..', 'package.json'))}).read_text()`, 'import os\nos.listdir("/")', 'import os\nos.remove("a")', 'import shutil\nshutil.rmtree("a")'];
  const told = await Promise.all(deeds.map(tryIt));
  assert.deepEqual(told.filter((r) => r.ok || !/PermissionError/.test(r.error)).map((r) => r.error), []);
  assert.ok(!fs.existsSync(path.join(dir, 'out.txt')) && !fs.existsSync(side));
});

test('without a Python the notebook is still written, and he says that it was not run', async (t) => {
  const m = await tool.make({ source: SMALL, title: 'Try: it?', options: {}, dir: folder(t), ready: { data: [], python: null, language: 'python' }, run });
  assert.deepEqual(m.files.map((f) => path.basename(f.path)), ['Try it.ipynb']);
  assert.match(m.tells.join(), /no Python here, so I couldn’t run it/);
});

for (const [language, file, good, bad] of [['r', programs.r(), 'x <- c(1, 2)\nmean(x)', 'x <- c(1, 2\nmean(x)'], ['octave', programs.octave(), 'x = 1:3;\ndisp(sum(x))', 'x = [1 2;\nfor i = 1:3']]) test(`${language}: the program reads the script, and what is not finished comes back`, { skip: file ? false : 'not here' }, async (t) => {
  const wrap = (s) => (language === 'r' ? `# %% [markdown]\n# # T\n# %%\n${s}` : `%% T\n${s}`), go = (s) => make(t, wrap(s), { ready: { language, checker: file }, options: { language } });
  const m = await go(good);
  assert.match(path.basename(m.files[0].path), language === 'r' ? /\.Rmd$/ : /\.m$/);
  assert.match(m.tells.join(), /has read it and found no mistake/);
  await assert.rejects(go(bad), (e) => e.mend);
});

test('a column of some of the rows can be set, although pandas would look through Python’s memory for a warning', only, async (t) => {
  const m = await make(t, `${SMALL}# %%\nimport pandas as pd\ndf = pd.DataFrame({"group": ["a", "b", "a"], "n": [1, 2, 3]})\nsome = df[df["n"] > 1]\nsome["group"] = some["group"].str.upper()\nprint("".join(some["group"]), "".join(df["group"]))`);
  assert.ok(JSON.stringify(JSON.parse(fs.readFileSync(m.files.find((f) => f.path.endsWith('.ipynb')).path, 'utf8'))).includes('BA aba'));
  await assert.rejects(make(t, `${SMALL}# %%\nimport gc\ngc.get_objects()`), 'and that memory stays shut');
});

test('charts get their look from a first cell that the user has as well, and only where there are charts', () => {
  const { styled } = require('../src/main/craft/notebook/cells'), text = '# %% [markdown]\n# # T\n# %% shows: a line\nimport matplotlib.pyplot as plt\nplt.plot([1, 2])\n', all = styled(split(text));
  assert.deepEqual(all.map((c) => [c.n, c.kind]), [[1, 'text'], [0, 'code'], [2, 'code']]); assert.match(all[1].text, /axes\.titlelocation/);
  // The others keep their numbers, so what the model is told about cell 2 is about its cell 2.
  assert.equal(new Set(JSON.parse(ipynb(all, null, {})).cells.map((c) => c.id)).size, 3);
  // No lines of the grid across a map of colours.
  const maps = (code) => styled(split(`# %% shows: a map\nimport matplotlib.pyplot as plt\n${code}`)).at(-1).text.split('\n').slice(1).join('\n');
  assert.equal(maps('im = ax.imshow(g(1, ")"), aspect="auto")\nax.set_title("A")'), 'im = ax.imshow(g(1, ")"), aspect="auto"); ax.grid(False)\nax.set_title("A")');
  assert.equal(maps('for a, d in both: a[0].pcolormesh(d)  # each'), 'for a, d in both: a[0].pcolormesh(d); a[0].grid(False)  # each');
  assert.equal(maps('sns.heatmap(\n  t,\n  ax=axs[0, 1],\n)'), 'sns.heatmap(\n  t,\n  ax=axs[0, 1],\n); axs[0, 1].grid(False)');
  for (const same of ['bars = [a.imshow(x) for a in b]', 'ax.imshow(x)\nax.grid(True)', 'ax.plot(x)']) assert.equal(maps(same), same);
  assert.equal(styled(split(SMALL)).length, 2); assert.equal(styled(split(`${text}plt.rcParams["font.size"] = 9\n`)).length, 2); assert.equal(styled(split(text.replace('import matplotlib', 'import seaborn as sns\nsns.set_theme()\nimport matplotlib'))).length, 2);
});

test('the look runs, charts are sharp, and names or a legend that cover something are found', { skip: !real && 'no Python with pandas and matplotlib' }, async (t) => {
  const made = await make(t, `# %% [markdown]
# # T
# %% shows: three charts
import matplotlib.pyplot as plt
fig, ax = plt.subplots()
ax.plot([1, 2, 3], [1, 2, 4])
ax.annotate("Mineral", (3, 4), xytext=(6, 0), textcoords="offset points", va="center")
ax.set(title="Fine", xlabel="Week", ylabel="Height (cm)")
plt.show()
fig, ax = plt.subplots()
ax.bar(["A very long name of a group %d" % i for i in range(8)], range(1, 9))
ax.set(title="Tight", xlabel="Group", ylabel="Count")
plt.show()
fig, ax = plt.subplots()
ax.scatter([1, 1.1, 1.2, 1.3, 9], [9, 8.9, 8.8, 8.7, 1], label="All of them")
ax.legend(loc="upper left")
ax.set(title="Hidden", xlabel="Week", ylabel="Height (cm)")
plt.show()
`);
  const png = Buffer.from(made.ran.figures[0].png, 'base64'); assert.ok(png.readUInt32BE(16) > 900, `${png.readUInt32BE(16)} wide`);
  const found = measure({ made }).map((f) => f.what).filter((w) => /[Cc]hart/.test(w)).join('\n');
  assert.doesNotMatch(found, /chart 1/); assert.match(found, /Names on the axis of chart 2/); assert.match(found, /legend of chart 3[^]* covers \d+% of the data/);
  const book = JSON.parse(fs.readFileSync(made.files[0].path, 'utf8')); assert.match(book.cells[1].source.join(''), /The look of all charts/); assert.ok(book.cells[2].outputs[0].metadata['image/png'].width < 800);
});
