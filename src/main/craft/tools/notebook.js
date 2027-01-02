'use strict';
// Notebooks and scripts for data and experiments: Jupyter (.ipynb), R (.Rmd, .R), MATLAB and Octave (.m). A Python notebook is
// really run when there is a Python on the PC: out of sight, without the internet, with a copy of the one file that was named.
// What it may do is a list in ../notebook/names.json, kept by ../notebook/runner.py. R and MATLAB files are read by the
// program there, if there is one, but not run.
const { late } = require('../../late');
const fs = require('fs');
const path = require('path');
const { split, styled, ipynb, rmd, plainR, html, told, codeOf } = require('../notebook/cells');
const { preview } = late(() => require('../notebook/data'));
const programs = require('../notebook/programs');
const given = require('../study/given');

const DATA = /\.(?:csv|tsv|xlsx|xlsm)$/i, BIG = 60 << 20, RUN_MS = 180000;
const mend = (text) => Object.assign(new Error(text), { mend: true });
const RUNNER = path.join(__dirname, '..', 'notebook', 'runner.py'), NAMES = path.join(__dirname, '..', 'notebook', 'names.json');

// --- what is meant ----------------------------------------------------------------------------------------------
const lead = /^(?:(?:hey |ok(?:ay)? )?bob[,!]? |(?:please|now|so|ok(?:ay)?|and|also|then)[, ]+|(?:can|could|would|will) you (?:please )?|i(?:'d| would) like (?:you )?to |i (?:want|need) (?:you to )?|help me (?:to )?|let(?:'s|’s| us) )*/i;
const MAKE = '(?:make|create|write|build|prepare|produce|generate|do|give me|set up|draft|put together|code|get me|a|an)';
const KIND = '(?:jupyter|ipython|python|colab|kaggle|data(?: analysis)?|analysis)';
const THING = new RegExp(`^${MAKE}\\b.{0,60}?\\b(?:${KIND} notebook|notebook (?:in|with|using) (?:python|jupyter|colab)|\\.?ipynb(?: file| notebook)?|r ?markdown(?: (?:file|report|document|notebook))?|\\.?rmd(?: file)?|r (?:script|notebook)|(?:matlab|octave)(?: (?:script|function|file|program|code|live script))|\\.?m file)\\b`, 'i');
const CODE_IN = new RegExp(`^(?:${MAKE}|plot|analy[sz]e|simulate|solve|compute|calculate|fit|run|test|compare|clean|explore|model|show)\\b.{2,}\\b(?:in|with|using) (?:a )?(?:jupyter(?: notebook)?|python notebook|pandas|matplotlib|scipy|statsmodels|seaborn|r(?:studio)?|r ?markdown|matlab|octave|(?:my )?(?:jupyter|python) notebook|a notebook)(?: (?:notebook|script|file|please|for me|and\\b.*))?[.!?]*$`, 'i');
const IN_CODE = /^(?:plot|analy[sz]e|simulate|solve|fit|test|compare|model) (?:it |this |them )?(?:in|with|using) (?:r|python|matlab|octave|pandas|jupyter)\b(?! (?:mode|class))/i;
const STATS = '(?:t[- ]?tests?|anova|ancova|chi[- ]?squared?(?: test)?|regressions?|correlations?|mann[- ]?whitney|wilcoxon|kruskal[- ]?wallis|fisher(?:\'s|’s)? exact|shapiro|(?:statistical|significance|hypothesis) (?:test|analysis)|statistics|exploratory (?:data )?analysis|eda|data analysis|k[- ]?means|clustering|principal component|pca|time[- ]series analysis|survival analysis|power analysis|logistic model|linear model|tukey|bootstrap)';
const ON_DATA = new RegExp(`\\b(?:do|run|perform|make|calculate|compute|give me|carry out|conduct|a|an)\\b.{0,40}\\b${STATS}\\b.{0,80}(?:\\.(?:csv|tsv|xlsx|xlsm)\\b|\\b(?:my|the|this|these|our) (?:[\\w-]+ ){0,3}(?:data(?: ?set)?|survey|measurements|experiment|results|samples?|csv|spreadsheet)\\b)`, 'i');
const FILE = /^(?:analy[sz]e|explore|clean(?: up)? and analy[sz]e|do (?:an|a|the|some) (?:[\w-]+ )?analysis (?:of|on|with)|run (?:an|a|the|some) (?:[\w-]+ )?analysis (?:of|on|with)|make sense of the data in)\b.{0,60}?[^\s\\/]+\.(?:csv|tsv|xlsx|xlsm)\b/i;
const NOT = /\b(?:one ?note|(?:write|note|jot) (?:that|this|it) down|notebook (?:pc|computer|laptop)|laptops?|buy|price|deliver|paper notebook|moleskine|in (?:excel|google sheets|power ?point|word|canva|the browser)|(?:open|close|launch|start|restart|install|uninstall|update|delete|remove|rename|find|where(?:'s| is)) (?:my |the |a |up )?(?:jupyter|notebook|r ?studio|matlab|octave|colab|kaggle|[\w.-]+\.(?:ipynb|rmd|m|r|csv|xlsx)))\b/i;
const ASKING = /^(?:what|who|when|where|why|how|which|is|are|does|do i|do you|did|explain|tell me|define|should|quiz|teach|remind|play|describe|summari[sz]e|translate|read)\b/i;

function wants(text) {
  const t = String(text).trim().replace(lead, '');
  if (t.length > 1500 || NOT.test(t) || ASKING.test(t)) return false;
  return THING.test(t) || CODE_IN.test(t) || IN_CODE.test(t) || FILE.test(t) || ON_DATA.test(t);
}
/** What is said of a notebook that is there already. */
const follows = (text) => /\b(?:notebooks?|cells?|charts?|plots?|graphs?|histograms?|box ?plots?|scatter|axis|axes|labels?|legends?|titles?|columns?|rows?|outliers?|missing|tests?|t-?test|anova|regression|correlations?|effect sizes?|confidence|p[- ]?values?|conclusions?|summary|groups?|colou?rs?|table|analysis|assumptions?|section|report|data|model|script|function|loop|comments?|explanations?|log(?:arithmic)? scale|bins?|sample|shorter|longer|simpler|clearer)\b/i.test(text)
  && !/\b(?:volume|window|screen|song|music|brightness|tab|browser|email|mail|desktop|wallpaper|alarm|timer|reminder)\b/i.test(text);

const languageOf = (text) => (/\b(?:matlab)\b|\.m\b|\bm file\b/i.test(text) ? 'matlab' : /\boctave\b/i.test(text) ? 'octave' : /\br ?(?:markdown|studio|script|notebook)\b|\brmd\b|\b(?:in|with|using) r\b|\bggplot|\btidyverse|\bdplyr/i.test(text) ? 'r' : 'python');
const NAME = { python: 'Python', r: 'R', octave: 'Octave', matlab: 'MATLAB' };
const kindOf = (options, ready, project) => { const l = String(options?.language || project?.options?.language || ready?.language || 'python').toLowerCase(); return /^r\b|rmd|rscript/.test(l) ? 'r' : /matlab/.test(l) ? 'matlab' : /octave/.test(l) ? 'octave' : 'python'; };

const brief = `
You are a statistician and teacher whose notebooks hold up in front of a supervisor. The source is one text of cells:

# %% [markdown]
# # Do the three penguin species differ in weight?
# What is asked, the data (what one row is, how many, where from) and how it is answered. Every line begins with "# ".
# %% shows: the first rows and the kinds of the columns
import pandas as pd
df = pd.read_csv("penguins.csv")
df.head()

A text cell begins with "# %% [markdown]", a code cell with "# %%" and, behind "shows:", what the reader will see. As in Jupyter the last expression of a cell is shown, and a chart by itself; plt.show() ends a chart. One step to a cell, at most about 25 lines. A text cell before each step says why it is done, in one to three plain sentences; do not retell the code. Only the steps that the question needs: short code does as well.
options: language=python makes a Jupyter notebook (the usual), language=r an R Markdown file, language=matlab or language=octave a .m script.

WHAT RUNS. Python code is run on their PC out of sight, without internet, in a folder that holds only a copy of their data file. Allowed: numpy, pandas, matplotlib, seaborn, scipy, statsmodels, sklearn, sympy and math, statistics, random, datetime, itertools, collections, re, textwrap, json, dataclasses, as far as you are told that they are there. Not allowed: os, sys, pathlib, open(), files outside the folder, downloads, pip, "!" and "%" lines, exec, eval, getattr, seaborn.load_dataset. Read a file by its bare name. Take columns as df["name"], not df.name. query() and formulas only with plain text; names with spaces in a formula as Q("name").

THE FIRST VERSION is written before you have seen any result. So where a sentence depends on the numbers, write only "(to be written)", above all under "## Conclusion". You then get all outputs and the charts, and write these sentences from them, with a change. Never write a number into a text cell that is not in an output: if you want to say “10 hp more”, let the code print the value for 10 hp. Two or three significant digits everywhere, p as p = 0.032 or p < 0.001, never p = 0.000.
Never invent data, results, sources or quotations.

CHARTS answer one question each; two to five are enough. The title says what is to be seen, with the number of cases there or on the axis ("Gentoo (n = 119)"); both axes have a name with the unit. Show the data themselves (points, box plot with points), not a bar of a mean alone; bars begin at zero; error bars say what they are (95% CI, SD, SE). No pie with more than four parts, no 3-D, no double axes, no rainbow. The look is set already, by a cell that Bob puts first: fonts, grid, line widths, colours that the colour-blind can tell apart (C0 to C5). So no rcParams, no style.use, no sns.set_theme and no despine; name a colour only to say something with it, the same group always in the same one, what does not matter in "0.75" grey. Direct labels or a legend, never both. fig, ax = plt.subplots(); fig.tight_layout(); long names of categories go on a horizontal chart.

THE END: "## Conclusion" with two to five sentences in everyday words: the answer to the question first, the size of the effect with its unit, how sure, then "## Limits": what the data cannot tell. A table of all results before it if there were several. Somebody who reads only the first cell, the charts and the conclusion must understand it.
Is it homework or a thesis: explain each choice so that they can defend it, and put questions that only they can answer (how was it measured?) under Limits.`;

const IN_R = /\br ?(?:markdown|studio|script|notebook|code|file)\b|\brmd\b|\b(?:in|with|using) r\b|\bggplot|\btidyverse|\bdplyr|\.rmd?\b/i, IN_M = /\b(?:matlab|octave|simulink)\b|\.m\b|\bm[- ]files?\b/i;
/** The chapters that only some wishes need, see `doing` in ../../parts/craft.js. One too many costs little, one missing costs quality. */
const more = [
  { // which test, and what belongs to its result
    when: /\b(?:analy[sz]\w*|statistic\w*|stats?|tests?|t-?tests?|anova|ancova|manova|chi|compar\w*|differ\w*|effects?|correlat\w*|regress\w*|relat\w*|associat\w*|depend\w*|influenc\w*|affect\w*|impact|predict\w*|signific\w*|hypothes\w*|p-?values?|confidence|groups?|treatment|control|placebo|patients?|experiment\w*|survey\w*|questionnaire|measurements?|samples?|studies|study|trials?|a\/b|data\w*|explor\w*|eda|results?|csv|tsv|xlsx?|spreadsheet|columns?|trend|season\w*|time[- ]series|forecast\w*|classif\w*|cluster\w*|machine learning|logistic|linear|kaggle|thesis|homework|grades|scores?|sales|make sense|find out|whether|better|matters?)\b/i,
    text: 'THE QUESTION DECIDES THE TEST. First say what one independent observation is, the groups and their sizes. Then:\n- a number in two independent groups: Welch\'s t-test (equal_var=False); clearly skewed and small: Mann-Whitney U (it compares ranks, not means). The same subjects twice: paired t-test or Wilcoxon on the differences.\n- three or more groups: ANOVA with Tukey HSD afterwards; unequal spread: Welch\'s ANOVA or Games-Howell if there, else Kruskal-Wallis with corrected pairs (Holm). The same subjects: repeated measures or a mixed model.\n- two categories: chi-squared if the expected counts are 5 or more, else Fisher\'s exact test. Show the table with percentages.\n- two numbers: Pearson for a straight relation, Spearman for a steady one, always with a scatter plot. An outcome from several numbers: linear regression (residuals against the fitted values, VIF); yes or no as outcome: logistic regression with odds ratios. Counts: Poisson or negative binomial.\n- over time: values of neighbouring days are not independent; say so, show the trend and the season, no plain t-test.\nCheck what the test needs with a chart (Q-Q, box plot, residuals); Shapiro or Levene only help, since with many rows they always object.\nBeside p always an effect size with its 95% confidence interval: difference of means, Cohen\'s d or Hedges\' g, eta or omega squared, r, Cramér\'s V, odds ratio. Several tests: correct (Holm). Not significant is "no clear difference was found", never "there is none". From what was only observed nothing is a cause: write "goes together with". A prediction model is judged on data that it has not seen, against a simple guess.',
  },
  {
    when: IN_R,
    text: 'R. The same cells with R in them; the option format=r makes a plain R script instead of R Markdown. Base R and stats always work; library(ggplot2), dplyr, readr only if asked for or usual, named in the first code cell. t.test, aov with TukeyHSD, chisq.test, lm, glm, cor.test; set.seed for chance. It is read for mistakes on the PC where R is there, but not run: write no results into the text, say what to look at instead.',
  },
  {
    when: IN_M,
    text: 'MATLAB and Octave. Here the source is the script itself, without "# %%": sections begin with "%% Title", explanations with "% ", local functions stand at the end. Clear names, preallocated arrays, vectors before loops, readtable, labels on every plot, no clear all; for Octave no toolbox functions, "pkg load statistics" only if needed. It is read for mistakes on the PC where the program is there, but not run: write no results into the text, say what to look at instead.',
  },
];
// Said where the data are described, or where it is said that there are none.
const CLEAN = 'Only this data. Clean before you count: kinds of columns, gaps (also "NA", "-", -99), doubled rows, the same group spelled in two ways, impossible values. Show how many rows each step takes away and why. Never drop an outlier only because it is one: say it, and show the result with and without it when it matters. Do not fill gaps with the mean without a word.';
const NONE = 'No data file was named or found. If the wish is about a method or a simulation, make example data in the code with a fixed seed (rng = np.random.default_rng(1)) and say "simulated example data, not measurements" in the first text cell, in the chart titles where it matters and in the conclusion. If they have data that is not here, write the notebook so that the name of the file is the only thing to change, and say so.';

// --- beforehand -------------------------------------------------------------------------------------------------
async function prepare({ ctx, request, project, after = [], step = () => {} }) {
  const got = await given.find({ ctx, request, ext: DATA, project, after, most: 3 });
  const data = [], language = project?.options?.language || languageOf(request), out = [];
  for (const file of got.files) {
    if (fs.statSync(file).size > BIG) throw new Error(`${path.basename(file)} is larger than 60 MB. That is too much for me.`);
    step(`Looking at ${path.basename(file)}`);
    data.push(preview(file));
  }
  const kind = kindOf({}, { language });
  const python = kind === 'python' ? programs.python(ctx.settings?.get?.('craftPlaces')?.python) : null, checker = kind === 'r' ? programs.r() : kind === 'python' ? '' : programs.octave();
  out.push(`Language: ${kind === 'python' ? 'Python (Jupyter)' : NAME[kind]}, unless they ask for another.`, ...data.map((d) => d.given));
  if (!data.length) out.push(NONE); else out.push(CLEAN);
  if (kind === 'python') out.push(python ? `In their Python there are: ${python.libs.join(', ') || 'only the standard library, so do it with csv, statistics and math, and without charts'}. Nothing else is there.` : 'There is no Python on this PC, so it cannot be run here. Write no results into the text; say under “(to be written)” places what to look at instead.');
  const runs = python && python.libs.includes('numpy');
  const names = data.map((d) => d.name).join(' and ');
  return {
    given: out.join('\n\n'), data, language: kind, python: runs ? python : null, bare: !!python && !runs, checker,
    asks: runs ? `May I run the notebook in your Python, out of sight? The code gets no internet and ${names ? `only a copy of ${names}` : 'no files of yours'}. From then on I do that without asking.` : checker ? `May I let ${kind === 'r' ? 'R' : 'Octave'} check the script for mistakes, out of sight? It isn’t run.` : '',
  };
}

// --- checking ---------------------------------------------------------------------------------------------------
// These files are not run by Bob, yet nothing is written into them that would touch more than the data when the user runs them.
const R_NEVER = /\b(?:system2?|shell(?:\.exec)?|eval(?:q)?|parse|source|sys\.source|download\.file|url|curl\w*|socketConnection|file\.(?:remove|rename|copy|create)|setwd|Sys\.(?:setenv|getenv)|reticulate|sink|get|mget|match\.fun|getExportedValue|getFromNamespace|getAnywhere|\.(?:C|Call|External2?|Internal|Primitive|Fortran)|write(?:Lines)?\s*\([^)]*[\\/])\s*(?:\(|::)|(?<![\w.$@])\.(?:C|Call|External2?|Internal|Primitive|Fortran)\s*\(|\b(?:processx|callr|sys|rJava|Rcpp|devtools|remotes)\s*::/;
// These do harm by their name alone, as a function may be handed on: f <- system.
const R_NAMES = /(?<![\w.$@])(?:system2?|shell(?:\.exec)?|pipe|unlink|download\.file|install\.packages|socketConnection|dyn\.load|library\.dynam)(?![\w.])(?!\s*=[^=])/;
const M_NEVER = /(?:^|[^\w.])(?:system|dos|unix|shell_cmd|popen2?|eval(?:in|c)?|feval|urlread|urlwrite|webread|websave|webwrite|delete|rmdir|movefile|copyfile|mex|java\w*|py\.\w+|unlink|exec|fork|cd|addpath|pkg\s+install)\s*(?:\(|'|"|-)/m;
const M_NAMES = /(?<![\w.])(?:system|dos|unix|shell_cmd|popen2?|evalin|evalc?|feval|str2func|builtin|assignin|urlread|urlwrite|webread|websave|webwrite|movefile|copyfile|rmdir|mex|perl|winopen|actxserver|dlopen|loadlibrary)(?!\w)(?!\s*=[^=])|(?<![\w.])(?:java|javax|py|NET|System|matlab\.(?:net|internal))\s*\.\s*\w+|^\s*!.*/m;

/**
 * A script without its comments, and with "" for each text in it. It goes letter by letter, as a # in a text begins no comment
 * and the ' of a transposed matrix no text: what stands behind them has to be looked at too.
 * @param slash whether \ guards a quote. Octave does it so, MATLAB does not  @returns { code, texts }
 */
function bare(source, { r = false, slash = r } = {}) {
  const s = r ? source : source.replace(/^[ \t]*%\{[ \t]*\n[^]*?^[ \t]*%\}[ \t]*$/gm, ''), texts = [];
  let code = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], raw = r && !/[\w.]$/.test(code) && /^[rR](["'])(-*)([([{])/.exec(s.slice(i, i + 40));
    if (raw) {
      const end = s.indexOf(`${{ '(': ')', '[': ']', '{': '}' }[raw[3]]}${raw[2]}${raw[1]}`, i + raw[0].length), to = end < 0 ? s.length : end;
      texts.push(s.slice(i + raw[0].length, to));
      code += '""';
      i = to + raw[2].length + 1;
    } else if (r ? c === '#' : c === '%' || c === '#' || s.startsWith('...', i)) {
      while (i < s.length && s[i] !== '\n') i++;
      if (c !== '.') code += '\n';
    } else if (r && c === '`') continue; // `system`("x") is system("x")
    else if (c === '"' || (c === "'" && (r || !/[\w)\]}.'"]$/.test(code)))) {
      let text = '';
      for (i++; i < s.length && (r || s[i] !== '\n'); i++) {
        if (s[i] === '\\' && slash && (r || c === '"')) { text += s[++i] || ''; continue; }
        if (s[i] === c && !(!r && s[i + 1] === c && ++i)) break;
        text += s[i];
      }
      texts.push(text);
      code += '""';
      if (s[i] === '\n') code += '\n';
    } else code += c;
  }
  return { code, texts };
}
/** What must not be in a script, or ''. A function can be called by its name in a text as well: do.call("system", …). */
function never(source, r) {
  for (const slash of r ? [true] : [true, false]) {
    const { code, texts } = bare(source, { r, slash }), m = (r ? R_NEVER : M_NEVER).exec(code) || (r ? R_NAMES : M_NAMES).exec(code) || (r && /\bdo\.call\s*\(\s*(?!""\s*,|[\w.:]+\s*,)/.exec(code));
    if (m) return m[0].trim().replace(/\W+$/, '').slice(0, 40) || m[0].trim().slice(0, 40);
    const said = texts.find((t) => (r ? R_NAMES : M_NAMES).exec(t)?.[0] === t);
    if (said) return said;
  }
  return '';
}

function check(source, { options = {}, ready = {}, project = null } = {}) {
  const language = kindOf(options, ready, project), bad = [];
  if (language === 'matlab' || language === 'octave') {
    if (!/^%%\s*\S/m.test(source)) bad.push('Begin each part of the script with a line “%% Title”.');
    if (/^#\s*%%/m.test(source)) bad.push('A .m file has “%%” for its sections and “%” for comments, not “#”.');
    const m = never(source, false);
    if (m) bad.push(`${m} is not allowed in a script from me.`);
    return bad;
  }
  const cells = split(source), code = codeOf(cells);
  if (!cells.some((c) => c.kind === 'code')) bad.push('There is no code cell. A cell of code begins with a line “# %%”.');
  if (!cells.some((c) => c.kind === 'text')) bad.push('There is no text cell. It begins with “# %% [markdown]”, and each of its lines with “# ”.');
  for (const c of cells) if (c.kind === 'text' && /^(?:import |from \w+ import |df\s*=|library\()/m.test(c.text)) bad.push(`Cell ${c.n} is a text cell, but there is code in it.`);
  if (language === 'r') {
    const m = never(code, true);
    if (m) bad.push(`${m} is not allowed in a script from me.`);
    // Knitting an .Rmd runs more than its code cells: `r …` in a sentence, a chunk of any language in a text, options that are code.
    for (const c of cells) {
      if (c.kind === 'text' && (/`r[\s#]|^\s*(?:>\s*)*(?:```+|~~~+)\s*\{/m.test(c.text) || /<\s*(?:script|iframe|object|embed)\b/i.test(c.text))) bad.push(`Cell ${c.n} is a text cell, so nothing in it may be run: no \`r …\`, no \`\`\`{r}, no script.`);
      if (c.kind === 'code' && (/^\s*(?:```+|~~~+)/m.test(c.text) || /^\s*#\|.*(?:!expr|!r\b|\()/m.test(c.text))) bad.push(`Cell ${c.n}: no \`\`\` in the code, and no code in the options behind #|.`);
    }
  } else for (const c of cells) if (c.kind === 'code') {
    const m = /^\s*(?:!|%(?!matplotlib inline|config InlineBackend))(.*)$/m.exec(c.text.replace(/("""|''')[^]*?\1/g, '""'));
    if (m) bad.push(`Cell ${c.n}: “${m[0].trim().slice(0, 40)}” is no Python. Lines with ! or % are not allowed.`);
  }
  return bad;
}

// --- making -----------------------------------------------------------------------------------------------------
const nameOf = (title) => title.replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Notebook';

async function runPython({ cells, dir, ready, run, step }) {
  const side = path.join(dir, '.run'), task = path.join(side, 'task.json'), out = path.join(side, 'told.json'), script = path.join(side, 'run.py'), { modules, names } = JSON.parse(fs.readFileSync(NAMES, 'utf8'));
  fs.mkdirSync(side, { recursive: true });
  fs.writeFileSync(script, fs.readFileSync(RUNNER)); // Python cannot look into Bob's own package
  fs.writeFileSync(task, JSON.stringify({ cells: cells.filter((c) => c.kind === 'code').map((c) => ({ n: c.n, code: c.text })), modules, names: names.split(' '), columns: ready.data.flatMap((d) => d.columns) }));
  step('Running the notebook');
  try {
    const r = await run(ready.python.file, ['-E', '-B', '-X', 'utf8', script, dir, task, out], { cwd: dir, ms: RUN_MS, env: { ...ready.python.env, OMP_NUM_THREADS: '2', OPENBLAS_NUM_THREADS: '2', MKL_NUM_THREADS: '2', LOKY_MAX_CPU_COUNT: '1' } }).catch((e) => { throw e.late ? mend('It ran for three minutes without an end. Make it smaller: fewer rounds, a sample of the rows.') : e; });
    if (!fs.existsSync(out)) throw mend(`Python ended by itself${r.code ? ` (${r.code})` : ''}: ${(r.err || r.out).trim().split('\n').slice(-3).join(' ').slice(0, 600)}`);
    return JSON.parse(fs.readFileSync(out, 'utf8'));
  } finally {
    fs.rmSync(side, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Lets R or Octave read the file, which finds what is not finished or misspelled. Nothing in it is carried out. */
async function readBy(language, file, ready, run, side) {
  if (!ready.checker) return false;
  if (language === 'r') {
    const { code, err } = await run(ready.checker, ['--vanilla', '-e', 'a <- commandArgs(TRUE); invisible(parse(a[1], encoding = "UTF-8"))', file], { cwd: side, ms: 60000 });
    if (code) throw mend(`R cannot read this: ${err.replace(/^Error in parse\([^\n]*\n?/m, '').replace(/^\s*Execution halted\s*$/m, '').split(file).join('').trim().slice(0, 700)}`);
    return true;
  }
  const { code, err } = await run(ready.checker, ['--norc', '--no-gui', '--quiet', '--eval', 'try; __parse_file__("bob_script.m"); catch e; fprintf(stderr, "%s\\n", e.message); exit(3); end'], { cwd: side, ms: 60000 });
  if (code) throw mend(`Octave cannot read this: ${err.split(file).join('the script').trim().slice(0, 700)}`);
  return true;
}

async function make({ source, title, options = {}, dir, ready = {}, run, step = () => {}, project }) {
  const language = kindOf(options, ready, project), name = nameOf(title), data = ready.data || [], files = [], tells = [], notes = [];
  for (const d of data) fs.copyFileSync(d.file, path.join(dir, d.name));
  const beside = () => data.map((d) => ({ path: path.join(dir, d.name), what: 'a copy of your data, which it reads' }));
  options.language = language; // so that going on with it next week stays in the same language
  if (language !== 'python') {
    const cells = language === 'r' ? split(source) : [], side = path.join(dir, '.run');
    fs.mkdirSync(side, { recursive: true });
    const probe = path.join(side, language === 'r' ? 'code.R' : 'bob_script.m'), own = language === 'r' ? codeOf(cells) : source;
    fs.writeFileSync(probe, `${own}\n`);
    let read = false;
    try { read = ready.language === language && (await readBy(language, probe, ready, run, side)); } finally { fs.rmSync(side, { recursive: true, force: true, maxRetries: 3 }); }
    const plain = /^r(?:script)?$/i.test(options.format || ''), ext = language !== 'r' ? 'm' : plain ? 'R' : 'Rmd';
    // The name of a .m file is what it is called by, so it may only have letters, digits and _.
    const file = path.join(dir, `${ext === 'm' ? name.replace(/\W+/g, '_').replace(/^[^A-Za-z]+/, '') || 'bob_script' : name}.${ext}`);
    fs.writeFileSync(file, language !== 'r' ? `${source}\n` : plain ? plainR(cells) : rmd(cells, { title: title.replace(/`/g, '’'), date: new Date().toISOString().slice(0, 10) }));
    files.push({ path: file, what: `the ${ext === 'Rmd' ? 'report for RStudio: press Knit' : `${NAME[language]} script`}` }, ...beside());
    tells.push(read ? `${language === 'r' ? 'R' : 'Octave'} has read it and found no mistake in the writing. I haven’t run it.` : `I haven’t run it, and there was no ${NAME[language]} here to check it with.`);
    return { files, pictures: [], facts: { lines: own.split('\n').length }, notes: ['It was not run, so there are no results to describe.'], tells, words: '', language, cells, ran: null, read, unseen: true };
  }
  const cells = split(source), all = styled(cells), needs = [...new Set([...codeOf(cells).matchAll(/^\s*(?:import|from)\s+(\w+)/gm)].map((m) => m[1]))].filter((m) => m in programs.LIBS);
  let ran = null;
  const missing = ready.python ? needs.filter((m) => !ready.python.libs.includes(m)) : [];
  if (missing.length) throw mend(`${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not installed in their Python. There are: ${ready.python.libs.join(', ')}.`);
  if (ready.python) {
    ran = await runPython({ cells: all, dir, ready, run, step });
    if (!ran.ok) throw mend(ran.error);
  } else tells.push(ready.bare ? 'Your Python has no numpy and pandas, so I couldn’t run it: the results aren’t in it yet. “pip install pandas matplotlib scipy statsmodels jupyter” gets them.' : 'There’s no Python here, so I couldn’t run it: the results aren’t in it yet. It works in Google Colab: File, Upload notebook, and upload the data there too.');
  const book = path.join(dir, `${name}.ipynb`), page = path.join(dir, `${name}.html`);
  fs.writeFileSync(book, ipynb(all, ran, { title }));
  files.push({ path: book, what: ran ? 'the notebook with all results, for Jupyter, VS Code or Colab' : 'the notebook, not run yet' });
  if (ran) {
    fs.writeFileSync(page, html(all, ran, { title, note: `Run with Python ${ran.python}${Object.entries(ran.versions).map(([k, v]) => `, ${k} ${v}`).join('')}.` }));
    files.push({ path: page, what: 'the same to read in the browser, and to print' });
  }
  const known = new Set([...files, ...beside()].map((f) => path.basename(f.path)));
  files.push(...beside(), ...fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && !known.has(f.name) && /\.(?:csv|xlsx|png|svg|pdf|txt|html|tex|md)$/i.test(f.name) && fs.statSync(path.join(dir, f.name)).size).slice(0, 12).map((f) => ({ path: path.join(dir, f.name), what: 'written by the notebook' })));
  const pictures = (ran ? (ran.sheets.length ? ran.sheets : ran.figures.map((f) => f.png)) : []).map((png, i) => { const f = path.join(dir, '.look', `${i + 1}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(png, 'base64')); return f; });
  // The charts as pictures of their own: for a paper, for slides, or to send.
  (ran?.figures || []).slice(0, 8).forEach((f, i) => {
    const file = path.join(dir, '.charts', `Chart ${i + 1}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(f.png, 'base64'));
    files.push({ path: file, folder: 'Charts', what: `chart ${i + 1} as a picture`, kind: 'picture' });
  });
  if (ran) notes.push('Write what depends on the results from the outputs below, and only from them.');
  return { files, pictures, facts: { cells: cells.length, charts: ran ? ran.figures.length : 'not run', ...(ran ? { 'run in': `${(ran.ms / 1000).toFixed(1)} s` } : {}) }, notes, tells, words: ran ? told(ran) : '', text: `${cells.filter((c) => c.kind === 'text').map((c) => c.text.trim()).join('\n\n').slice(0, 6000)}${ran ? `\n\nThe outputs:\n${told(ran)}` : ''}`, language, cells, ran, ...(!ran && { unseen: true }) };
}

module.exports = {
  key: 'notebook', finds: true, reads: true, name: 'Notebooks', makes: 'Jupyter notebooks, data analysis with statistics, R and MATLAB scripts',
  asks: 'May I run notebooks in the Python on this PC, out of sight? The code gets no internet and only a copy of the file you name.',
  wants, follows, brief, more, prepare, check, make, critic: 'notebook', words: true,
  open: (p) => (p.files.find((f) => /\.html$/i.test(f.path)) || p.files[0])?.path,
};
