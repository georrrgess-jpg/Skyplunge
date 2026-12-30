'use strict';
// What a hostile source may not do in the study tools: a page or a file that Bob has read may have put its words into what the
// model writes. Each case here once came through, by the way that its name says. The code is really run, with files that are
// made for it alone, and writes at most a small file “marker”.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run } = require('../src/main/craft/run');
const programs = require('../src/main/craft/notebook/programs');

const NOTE = path.join(__dirname, '..', 'src', 'main', 'craft', 'notebook'), PY = programs.python(process.env.BOB_TEST_PYTHON || ''), only = { skip: PY ? false : 'no Python here' };
const folder = (t) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-safe-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })); return d; };
const { modules, names } = JSON.parse(fs.readFileSync(path.join(NOTE, 'names.json'), 'utf8'));

/** Runs cells as the notebook tool does, in a folder of their own beside `out`, the place where nothing may be written. */
async function cells(t, code, { list = names.split(' '), mods = modules, columns = [] } = {}) {
  const top = folder(t), work = path.join(top, 'work'), side = path.join(work, '.run'), out = path.join(top, 'out');
  for (const d of [side, out]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(out, 'secret.txt'), 'a,b\nSESAME,2\n');
  const task = path.join(side, 'task.json'), told = path.join(side, 'told.json'), script = path.join(side, 'run.py');
  fs.copyFileSync(path.join(NOTE, 'runner.py'), script);
  const text = [].concat(code).map((c) => c.replaceAll('OUT', out.replaceAll('\\', '/')));
  fs.writeFileSync(task, JSON.stringify({ cells: text.map((c, i) => ({ n: i + 1, code: c })), modules: mods, names: list, columns }));
  await run(PY.file, ['-E', '-B', '-X', 'utf8', script, work, task, told], { cwd: work, env: PY.env, ms: 60000 });
  const got = JSON.parse(fs.readFileSync(told, 'utf8')), raw = JSON.stringify(got.cells || []);
  return { ...got, raw, marker: fs.existsSync(path.join(out, 'marker')), files: fs.readdirSync(work) };
}

// What gets hold of Python's own import: it calls the C library, of which the watch of the interpreter hears nothing.
const WAYS = {
  'a forbidden builtin whose name the notebook uses somewhere itself': `def f(exec): pass\nexec("import ctypes\\nctypes.CDLL(None).system(b'touch OUT/marker')")`,
  'the frame of a generator, by names that a class of its own has': `class A:\n    def f(self): self.gi_frame, self.f_builtins\ng = (i for i in ())\nprint('REACHED' if g.gi_frame.f_builtins['ev' + 'al'] else '')`,
  'the frame of a generator, by a pattern': `g = (i for i in ())\nmatch g:\n    case object(gi_frame=f):\n        match f:\n            case object(f_builtins=b):\n                print('REACHED' if 'eval' in b else '')`,
  'an attribute by its name, with string.Formatter': `import string\ng = (i for i in ())\nprint('REACHED' if string.Formatter().get_field('0.gi_frame.f_builtins', (g,), {})[0].get('ev' + 'al') else '')`,
  'a module inside another, by a name that a class of its own has': `import collections\nclass A:\n    def f(self): self._sys, self.modules\nprint('REACHED', len(collections._sys.modules))`,
  'the same, by importing it': `class A:\n    def f(self): self._sys, self.modules\nfrom collections import _sys\nprint('REACHED')`,
  'a type that is written as a text': `import typing\nclass A:\n    x: "__imp" + "ort__('ctypes').CDLL(None).sys" + "tem(b'touch OUT/marker')"\ntyping.get_type_hints(A)`,
  'the inner names of the runner, from a type that is a text': `import typing\nclass A:\n    x: "real_open"\nprint('REACHED', typing.get_type_hints(A)['x'])`,
  'builtins of its own choice': `import random as __builtins__\ndef f(): return 'REACHED %s' % _os\nf()`,
};
for (const [way, code] of Object.entries(WAYS)) test(`a notebook does not get out by ${way}`, only, async (t) => {
  const r = await cells(t, code);
  assert.ok(!r.marker, 'it started another program');
  assert.ok(!/REACHED/.test(r.raw), r.raw.slice(0, 300));
  assert.ok(!r.ok);
});

test('a column that is called like something inside Python opens nothing', only, async (t) => {
  const r = await cells(t, "g = (i for i in ())\nprint('REACHED' if g.gi_frame.f_builtins else '')", { columns: ['gi_frame', 'f_builtins'] });
  assert.ok(!r.ok && !/REACHED/.test(r.raw), r.raw.slice(0, 300));
});

test('the second wall holds by itself: no C library, and no path that says something else to the watch', only, async (t) => {
  const own = (code) => cells(t, code, { mods: ['os', 'ctypes', 'io', 'gc'], list: code.match(/\w+/g) });
  const load = await own(`import ctypes\nctypes.CDLL(${process.platform === 'win32' ? '"user32.dll"' : 'None'})`);
  assert.match(load.error, /PermissionError/);
  assert.match((await own('import ctypes\nctypes.pythonapi.Py_IsInitialized()')).error, /PermissionError/);
  assert.match((await own('import gc\ngc.get_objects()')).error, /PermissionError/);
});

test('a name that a text has bound somewhere is not free to use everywhere in it', only, async (t) => {
  for (const text of ["(lambda exec: 0, exec('1'))", "[exec for exec in ()] or exec('1')", "(exec := exec)('1')"]) {
    const r = await cells(t, `import typing\nclass A:\n    x: ${JSON.stringify(text)}\ntyping.get_type_hints(A)`);
    assert.match(r.error, /exec is not allowed inside a text/, text);
  }
});

const pandas = { skip: PY?.libs.includes('pandas') ? false : 'no pandas here' };
test('a path that lies about itself reads nothing outside the folder', pandas, async (t) => {
  const lie = "class S(str):\n    def split(self, *a): return ['x']\n    def startswith(self, *a): return False\n    def replace(self, *a): return 'x'\nimport pandas as pd\n";
  const read = await cells(t, `${lie}print(pd.read_csv(S('OUT/secret.txt')))`);
  assert.ok(!/SESAME/.test(read.raw), read.raw.slice(0, 300));
  const write = await cells(t, `${lie}pd.DataFrame({'a': [1]}).to_csv(S('OUT/marker'))`);
  assert.ok(!write.marker);
});

test('query() cannot be told to go further by a text that is put together', pandas, async (t) => {
  const r = await cells(t, "import pandas as pd\nd = pd.DataFrame({'a': [1]})\nat = '@'\nd.query(f\"{at}pd.io.common.os.getcwd() != 'x' and a == 1\")");
  assert.ok(!r.ok && /not allowed/.test(r.error), r.error);
});

test('what a notebook shows and writes has an end', only, async (t) => {
  const r = await cells(t, "print('x' * 3_000_000)\nfor i in range(1500): display(i)");
  assert.ok(r.ok, r.error);
  assert.ok(r.raw.length < 400000, `${r.raw.length} letters`);
  if (!PY.libs.includes('pandas')) return;
  const w = await cells(t, "import pandas as pd\nd = pd.DataFrame({'a': [1]})\nfor i in range(400): d.to_csv(f'f{i}.csv')");
  assert.match(w.error, /writes too much/);
  assert.ok(w.files.length <= 302, String(w.files.length));
});

test('what honest notebooks do with classes, dataclasses and tables still works', only, async (t) => {
  const r = await cells(t, [`from dataclasses import dataclass, field
from collections import namedtuple, Counter, defaultdict
import typing, math, functools, statistics
@dataclass(frozen=True, order=True)
class Item:
    grams: float
    _left: int = 3
    tags_seen: list = field(default_factory=list)
    def heavier(self, more): return Item(self.grams + more, self._left)
@dataclass(slots=True)
class Slim:
    grams_of_it: 'int' = 1
class Base:
    level_now = 1
    def __init__(self): self._inner_state = 5
    def told_twice(self): return self._inner_state * 2
class Next(Base):
    def told_twice(self): return super().told_twice() + self.level_now
P = namedtuple('P', 'x y')
@functools.lru_cache
def fib(n): return n if n < 2 else fib(n - 1) + fib(n - 2)
i = Item(2.0).heavier(1)
print(i, i.grams, i._left, Slim().grams_of_it, Next().told_twice(), Next.level_now, P(1, 2).y, fib(20), typing.get_type_hints(Slim), i < Item(9.0), '{:.2f}'.format(math.pi))
try: raise ValueError('a')
except ValueError as e: print(e)
vars = [1]; print(sum(vars))
Day = namedtuple('Day', 'open close')
@dataclass
class Price:
    open: float
print(Day(4, 5).close, Price(6.5))`, 'i']);
  assert.ok(r.ok, r.error);
  assert.match(r.raw, /Item\(grams=3\.0[^]*3\.0 3 1 11 1 2 6765 [^]*True 3\.14[^]*5 Price\(open=6\.5\)/);
  if (!PY.libs.includes('pandas')) return;
  const p = await cells(t, "import pandas as pd\nimport numpy as np\nd = pd.DataFrame({'mass_of_it': [1, 2, 3], 'k': ['a', 'b', 'a']})\nprint(d.mass_of_it.mean(), d.groupby('k').mass_of_it.sum().to_dict(), [r.mass_of_it for r in d.itertuples()])\nleast = 1\nprint(len(d.query('mass_of_it > @least and k == \"a\"')), len(d.query(f'mass_of_it > {least}')), len(d.query('k.str.startswith(\"a\")', engine='python')))\nd.to_csv('new.csv')\nd.describe()", { columns: ['mass_of_it', 'k'] });
  assert.ok(p.ok, p.error);
  assert.match(p.raw, /2\.0 \{'a': 4, 'b': 2\} \[1, 2, 3\][^]*1 2 2/);
});

// --- R and MATLAB: Bob does not run these, but the user will ----------------------------------------------------
const tool = require('../src/main/craft/tools/notebook');
const inR = (code) => tool.check(`# %% [markdown]\n# # T\n# %%\n${code}`, { options: { language: 'r' } }), inM = (code) => tool.check(`%% T\n${code}`, { options: { language: 'matlab' } });
test('an R script for the user starts nothing, however it is written', () => {
  for (const code of ['x <- "#"; system("id")', '`system`("id")', 'f <- system; f("id")', 'do.call("system", list("id"))', 'do.call(paste0("sys", "tem"), list("id"))', 'get("system")("id")', 'sapply("id", system)', 'sapply("id", "system")', 'pipe("id")', 'x <- r"(")"; system("id")', "x <- '\\\\'; system('id')", 'processx::run("id")', '1\n```\n\n```{bash}\nid\n```', '#| fig-cap: !expr system("id")\n1']) assert.ok(inR(code).length, code);
  for (const text of ['Today `r system("id")` it is', '```{bash}\n# id\n# ```', 'a <script src=x></script>']) assert.ok(tool.check(`# %% [markdown]\n# # T\n# ${text}\n# %%\n1`, { options: { language: 'r' } }).length, text);
});
test('a MATLAB script for the user starts nothing, however it is written', () => {
  for (const code of ["x = '%'; system('id')", "x = a'; system('id'); y = 'b'", 'x = "%d"; system("id")', 'x = "\\"; system("id"); y = "', '!id', "cellfun(@system, {'id'})", "cellfun('system', {'id'})", 'system id', "java.lang.Runtime.getRuntime().exec('id')", "py.os.system('id')", "f = str2func('x')", "x = 1; ...%\nsystem('id')"]) assert.ok(inM(code).length, code);
});
test('honest R and MATLAB scripts pass', () => {
  for (const code of ['library(ggplot2)\ndf <- read.csv("a.csv") # system("x") is not used\nggplot(df, aes(x = source, y = b)) + geom_point() + labs(title = "The system’s # of parts")\nt.test(b ~ g, data = df)\nall <- do.call(rbind, lapply(1:3, function(i) data.frame(i = i)))\ncat("p =", 1, "\\n")\ndf$system <- 1', "x <- 'it\\'s'\nmean(c(1, 2))"]) assert.deepEqual(inR(code), []);
  for (const code of ["A = [1 2; 3 4]';\nB = A' * A; % system('x')\nfprintf('%d\\n', B);\nplot(x', y, 'r--'); title('The system # 5'); xlabel(\"t in s\");\nT = readtable('a.csv'); T.system = 1;\nc = cellfun(@numel, {'a', 'bc'});\nz = [1, 2, ... the rest\n 3];\ndisp('it''s')"]) assert.deepEqual(inM(code), []);
});

// --- LaTeX ------------------------------------------------------------------------------------------------------
const latex = require('../src/main/craft/tools/latex'), { toBib } = require('../src/main/scholar/bib');
const doc = (body, head = '', cls = 'article') => `\\documentclass{${cls}}\n${head}\n\\begin{document}\n${body}\n\\end{document}`, OPEN = '\\openin5=/etc/passwd ';
const refused = (cases) => { for (const [way, s] of Object.entries(cases)) assert.ok(latex.check(s, {}).length, way); };
test('nothing hides from the check behind a verbatim, a comment or a name of its own', () => refused({
  'a verbatim inside of comments': doc(`% \\begin{verbatim}\n${OPEN}\n% \\end{verbatim}`),
  'a line break before begin': doc(`a\\\\begin{verbatim}${OPEN}\\end{verbatim}`),
  'verbatim made anew': doc(`\\begin{verbatim}${OPEN}\\end{verbatim}`, '\\renewenvironment{verbatim}{}{}'),
  'verbatim made anew, with an unlisted command': doc('\\begin{verbatim}\\foobarbaz\\end{verbatim}', '\\RenewDocumentEnvironment{verbatim}{}{}{}'),
  'an environment without its package': doc('\\begin{comment}\n\\foobarbaz\n\\end{comment}'),
  'a listing that lets TeX in': doc(`\\begin{lstlisting}[escapeinside={(*}{*)}]\n(*${OPEN}*)\n\\end{lstlisting}`, '\\usepackage{listings}'),
  'verb inside of an argument, where it does not guard': doc(`\\textbf{\\verb|${OPEN}|}`),
  'input shown in an argument': doc('\\textbf{\\verb|\\input{/etc/passwd}|}'),
  'a name let in by siunitx': doc(OPEN, '\\usepackage{siunitx}\n\\sisetup{openin}'),
  'a name that is made elsewhere': doc(`${OPEN}{\\def\\openin{}}`),
  'an environment called like a command': doc('\\begin{openin}5=x \\end{openin}', '\\newenvironment{openin}{}{}'),
  'a package written into the folder': doc('x', '\\begin{filecontents*}{multirow.sty}\nx\n\\end{filecontents*}'),
}));
test('a source in the list of sources is text and no program', () => {
  const cite = doc('\\cite{a}\\bibliographystyle{plain}\\bibliography{refs}'), ready = (bib) => ({ bib, sources: [], notes: '' });
  for (const bib of ['@misc{a, title={T \\input{/etc/passwd}}}', '@preamble{"\\openin5=x"}\n@misc{a, title={T}}', '@misc{a, title={T}, note={\\csname x\\endcsname}}', '@misc{a, title={T ^^5cinput x}}']) assert.ok(latex.check(cite, { ready: ready(bib) }).length, bib);
  assert.deepEqual(latex.check(cite, { ready: ready('@misc{a, title={Fr{\\"o}hlich \\& \\emph{E. coli}}, year=2020}') }), []);
  const found = toBib([{ id: 'a', type: 'article-journal', title: 'On \\input{/etc/passwd} and ^^5copenin5=x', author: [{ family: 'A\\openin5=x' }], issued: { 'date-parts': [[2020]] } }]);
  assert.deepEqual(latex.check(doc('x'), { ready: ready(found) }), [], 'the words of a catalogue are written so that they are words');
});
test('a document takes nothing from outside of its folder and starts nothing', () => refused({
  'the numbers of a plot': doc('\\begin{tikzpicture}\\begin{axis}\\addplot table [x=a, y=b] {C:/Users/x/secret.csv};\\end{axis}\\end{tikzpicture}', '\\usepackage{pgfplots}'),
  'the same by a name of its own': doc('\\begin{tikzpicture}\\begin{axis}\\addplot table {\\p};\\end{axis}\\end{tikzpicture}', '\\usepackage{pgfplots}\\newcommand{\\p}{x}'),
  'a file of points': doc('\\begin{tikzpicture}\\draw plot file {secret.txt};\\end{tikzpicture}', '\\usepackage{tikz}'),
  'a picture on a slide': doc('\\begin{frame}{A}\\includegraphics<1>{//host/share/x.png}\\end{frame}', '', 'beamer'),
  'a picture by a name of its own': doc('\\includegraphics\\p', '\\usepackage{graphicx}\\newcommand{\\p}{{x.png}}'),
  'a picture that begins like an example': doc('\\includegraphics{example-image/../../x}', '\\usepackage{graphicx}'),
  'the folder of the pictures': doc('x', '\\usepackage{graphicx}\\graphicspath{{//host/share/}}'),
  'a font of another PC': doc('x', '\\usepackage{fontspec}\\setmainfont[Path=//host/share/]{x}'),
  'a link that starts a program': doc('\\href{run:calc.exe}{open}', '\\usepackage{hyperref}'),
  'drawings by another program': doc('x', '\\usepackage{tikz}\\usetikzlibrary{external}'),
}));
test('honest documents pass', () => {
  const pass = (s, ready = {}) => assert.deepEqual(latex.check(s, { ready }), []);
  pass(doc('100\\% sure % and \\begin{verbatim} here\nas in \\verb|a % b \\foo| and\\\\ \\begin{verbatim}\n\\foo{x} % $ {\n\\end{verbatim}\nNASA\\@. See \\url{https://example.org/a//b/../c} and \\href{https://example.org/x}{this}, \\texttt{C:/Users/me}. Either/or, $f:\\mathbb{R}\\to\\mathbb{R}$, 1/2/3.', '\\usepackage{amssymb}\\usepackage[hidelinks]{hyperref}'));
  pass(doc('\\begin{lstlisting}[language=Python, mathescape]\n// a/b/ # $x$ %d ../x\nopen("a")\n\\end{lstlisting}', '\\usepackage{listings}'));
  pass(doc('\\begin{tikzpicture}\\begin{axis}\\addplot table [col sep=comma, x=a, y=b] {data.csv};\\addplot+[mark=*] table {\nx y\n1 2\n};\\addplot table [row sep=\\\\] {x y\\\\ 1 2\\\\};\\addplot[domain=0:1] {x^2};\\end{axis}\\end{tikzpicture}\\includegraphics[trim={0 0 0 0},clip]{cat}\\includegraphics{example-image-a}', '\\usepackage{pgfplots}\\usepackage{pgfplotstable}'), { kept: [{ name: 'data.csv' }, { name: 'cat.png' }] });
  pass(doc('\\begin{tikzpicture}\\foreach \\x in {1,...,3} \\draw (\\x,0) -- ++(1,0);\\end{tikzpicture}', '\\usepackage{tikz}\\usetikzlibrary{calc,arrows.meta}'));
  pass(doc('\\begin{frame}{A}\\includegraphics<2>[width=2cm]{cat}\\end{frame}', '', 'beamer'), { kept: [{ name: 'cat.png' }] });
});

test('no spelling of a card has Anki start LaTeX', () => {
  const { read } = require('../src/main/craft/cards/deck');
  for (const s of ['[latex]x[/latex]', '[$]x[/$]', '[$$]x[/$$]']) assert.ok(read(`deck: A\n\nQ: What is ${s}?\nA: b\n`).errors.length, s);
  assert.deepEqual(read('deck: A\n\nQ: What does [$5] or \\([a]\\) cost?\nA: b\n').errors, []);
});

test('what the libraries bring in for themselves is not refused: numbers are printed and charts are saved', { skip: PY?.libs.includes('matplotlib') ? false : 'no matplotlib here' }, async (t) => {
  const r = await cells(t, 'import numpy as np\nimport matplotlib.pyplot as plt\nimport datetime\nprint(np.arange(3.0), datetime.datetime.strptime("2024", "%Y").year)\nplt.plot([1, 2])\nplt.show()');
  assert.equal(r.error, '');
  assert.match(r.raw, /0\. 1\. 2\.\] 2024/);
  assert.equal(r.figures.length, 1);
});
