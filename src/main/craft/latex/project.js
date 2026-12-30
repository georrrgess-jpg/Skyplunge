'use strict';
// A LaTeX project as one text, and what can be found wrong with it before any TeX has seen it: braces and environments that
// are not closed, commands that do not exist or whose package was forgotten, labels and sources that are not there.
//
//   %%% file: main.tex      a line like this begins each file; without one it is all main.tex
//   %%% file: refs.bib
//
// The commands are an allow-list (names.json, taken from the real packages by scripts/latex-names.py): what reads other files,
// writes, or starts programs is not in it. The PDF is made without shell escape besides, see ./build.js.
const fs = require('fs');
const path = require('path');

const N = JSON.parse(fs.readFileSync(path.join(__dirname, 'names.json'), 'utf8'));
const set = (s) => new Set((s || '').split(' ').filter(Boolean));
// These are only known inside an environment, so the list from the packages does not have them.
const MORE = {
  tikz: 'node draw fill path coordinate filldraw shade shadedraw clip foreach matrix graph pic begin scoped graph calc pattern useasboundingbox datavisualization spy breakforeach tikzmath pgfmathsetmacro usetikzlibrary',
  pgfplots: 'addplot addlegendentry legend closedcycle addlegendimage nextgroupplot pgfplotsset usepgfplotslibrary pgfplotstableread plotnum coordindex tick ticknum nextgroupplot path draw',
  pgfplotstable: 'pgfplotstabletypeset', circuitikz: 'ctikzset', 'tikz-cd': 'arrow ar', tcolorbox: 'tcbuselibrary tcbset newtcolorbox tcblower tcbox',
  biblatex: 'printbibliography', chemfig: 'chemfig chemrel schemestart schemestop arrow lewis Lewis', algorithm2e: 'If ElseIf Else For While Return KwIn KwOut KwData KwResult ForEach uIf eIf lIf uElseIf SetAlgoLined SetKwInOut SetKwFunction DontPrintSemicolon',
};
const MORE_CLASS = { exam: 'question part subpart subsubpart titledquestion choice CorrectChoice correctchoice half bonusquestion bonuspart uplevel fullwidth fillin answerline', letter: 'opening closing ps cc encl signature address location telephone', IEEEtran: 'IEEEPARstart IEEEauthorblockN IEEEauthorblockA IEEEauthorrefmark', beamer: 'setbeamerfont setbeamercolor setbeamertemplate usetheme usecolortheme usefonttheme useinnertheme useoutertheme insertframenumber inserttotalframenumber insertframetitle insertsectionhead insertshorttitle insertshortauthor insertnavigation usebeamerfont usebeamercolor usebeamertemplate beamertemplatenavigationsymbolsempty insertslidenumber inserttitle insertauthor insertdate insertsection insertsubsection AtBeginSection beamerbutton beamergotobutton titlegraphic institute' };
const ALWAYS = set('documentclass usepackage begin end input include includeonly bibliography bibliographystyle addbibresource includegraphics graphicspath DeclareMathOperator makeatother item newcommand renewcommand providecommand newenvironment renewenvironment DeclareRobustCommand newif or fi else ifx ifnum ifdim relax par space today def let hskip vskip kern hfill vfill hrule vrule null strut phantom hphantom vphantom smash limits nolimits displaystyle textstyle scriptstyle mathop mathbin mathrel mathopen mathclose mathord mathpunct mathinner over atop choose bgroup egroup penalty allowbreak break nobreak linebreak pagebreak nopagebreak nolinebreak newline tabularnewline cr arraystretch arraybackslash baselinestretch refname bibname contentsname figurename tablename abstractname appendixname chaptername indexname listfigurename listtablename number romannumeral the value arabic roman Roman alph Alph fnsymbol thesection thesubsection thepage theequation thefigure thetable thechapter thefootnote thequestion thepart S P dag ddag copyright pounds textunderscore pm L l O o AA aa AE ae OE oe ss i j H c d b t u v k r verb TeX LaTeX LaTeXe BibTeX leavevmode ignorespaces unskip AtBeginDocument AtEndDocument hyphenation');
const CLASSES = new Set(Object.keys(N.classes)), PACKAGES = new Set([...Object.keys(N.packages), 'fontenc', 'inputenc', 'babel', 'lmodern', 'helvet', 'charter', 'palatino', 'courier', 'newtxtext', 'newtxmath', 'times', 'mathpazo', 'xurl', 'fontawesome5', 'dsfont', 'bbm', 'mwe', 'textpos', 'eurosym', 'indentfirst', 'moresize', 'relsize', 'csvsimple', 'upgreek', 'tikzpeople', 'multibib', 'chngcntr', 'pgfgantt', 'fancyvrb', 'etoc', 'amscd']);
const BRINGS = { mathtools: ['amsmath'], physics: ['amsmath', 'amssymb'], amssymb: ['amsfonts'], pgfplots: ['tikz', 'graphicx'], pgfplotstable: ['pgfplots', 'tikz'], circuitikz: ['tikz', 'graphicx'], 'tikz-cd': ['tikz', 'amsmath'], todonotes: ['tikz', 'graphicx', 'xcolor'], tikz: ['graphicx', 'xcolor'], tcolorbox: ['tikz', 'xcolor', 'verbatim', 'graphicx'], subcaption: ['caption'], hyperref: ['url', 'nameref'], colortbl: ['array'], tabularx: ['array'], siunitx: ['amstext', 'array'], xcolor: ['color'], mdframed: ['framed', 'xcolor'], xurl: ['url'], 'unicode-math': ['fontspec', 'amsmath'], esint: ['amsmath'], adjustbox: ['graphicx'], bm: [], mhchem: ['amsmath', 'graphicx'] };
const CLASS_BRINGS = { beamer: ['amsmath', 'amssymb', 'amsthm', 'hyperref', 'graphicx', 'xcolor', 'url', 'geometry'], amsart: ['amsmath', 'amsthm', 'amsfonts'], amsbook: ['amsmath', 'amsthm', 'amsfonts'], acmart: ['amsmath', 'booktabs', 'graphicx', 'hyperref', 'natbib', 'xcolor', 'geometry', 'caption'], elsarticle: ['graphicx', 'natbib'], 'revtex4-2': ['natbib', 'url'], memoir: ['array', 'tabularx', 'booktabs'] };
// Letter by letter from the left, as TeX reads: \\ and \% begin nothing, and a comment can hold no \begin{verbatim}.
const VERB = /\\begin\{(verbatim\*?|lstlisting|Verbatim|minted|comment)\}[^]*?\\end\{\1\}|\\verb\*?([^A-Za-z\s*])[^\n]*?\2|\\lstinline(?:\[[^\]]*\])?([^A-Za-z\s{[])[^\n]*?\3|%[^\n]*|\\[^]/g;
// What reads, writes, starts something or builds the name of a command out of letters. It is not even let through inside a
// \verb or a listing, nor in the list of sources: TeX has often read these before it knows that they are only to be shown.
const NEVER = /\\(?:@@?input\w*|(?:openin|openout|closein|closeout|read|readline|write\w*|immediate\w*|special|directlua|latelua\w*|luaexec|luadirect\w*|luafunction|csname|endcsname|ifcsname|catcode|scantokens|scantextokens|uppercase|lowercase|makeatletter|ExplSyntax\w*|csuse|cs(?:g|e|x)?def|cslet|csletcs|letcs|csappto|cspreto|nameuse|namedef|UseName|NameUse|\w*ShellEscape\w*|pdfshellescape|InputIfFileExists|subfile|import|subimport|\w*verbatim(?:tab)?input|VerbatimInput|lstinputlisting|inputminted|includepdf\w*|includestandalone|includesvg|pgfplotstableread|pgfplotstabletypesetfile|pgf(?:util|keys)\w*|pdf(?:obj|literal|extension|file\w*|mdfivesum|primitive|catalog)|XeTeX\w+|everyjob|everyeof|primitive|embedfile|attachfile\w*|tikzexternal\w*|tcbinput\w*|tcbinclude\w*|tcbverbatimwrite|tcbwritetemp|filecontents|loadlocalcfg|DeclareSourcemap|addglobalbib|addsectionbib|newread|newwrite|newinputstream|openinputfile|openoutputfile|read(?:stream|aline|verbatim|boxedverbatim)|(?:do)?processMPtoPDFfile|DeclareGraphicsRule|includecomment|Acrobatmenu)(?![A-Za-z]))/;
// Texts that TeX or a viewer of PDFs would take for a place outside the project: another PC, a drive, the folder above.
const PLACE = /(?<![\w:./])(?:\/\/[\w.-]+\/|[A-Za-z]:\/[\w.]|\.\.\/|~\/)[^\s,\]}]*/, SHOWN = /\\(?:url|href|nolinkurl|path|texttt|enquote)\s*\{[^{}]*\}/g;
const ACTS = /\\(?:href|url|nolinkurl)\s*(?:\[[^\]]*\]\s*)?\{\s*(?:run|file|javascript|vbscript|data)\s*:|\b(?:pdfopenaction|onclick|onchange|onfocus|onblur|onenter|onexit|onmouse\w+)\s*=|\b(?:(?:keystroke|validate|calculate)\s*=\s*\{)\s*=?|\\use(?:tikz|pgfplots|pgf)library\s*\{[^}]*\bexternal|\\tcbuselibrary\s*\{[^}]*\b(?:external|minted)|\\addplot3?\b[^;{]*\b(?:shell|gnuplot)\b/i;
const blank = (s) => s.replace(/[^\n]/g, ' ');
const FILE = /^%{3,}\s*file:\s*(.+?)\s*$/i, NAME = /^(?:[\w-]{1,40}\/)?[\w-]{1,60}\.(?:tex|bib)$/;

// siunitx reads numbers and units, and stops or never ends at “\qty{[[size]]}{[[unit]]}”: there the words stand as they are.
const HOLE = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}', open = (t) => t.replace(new RegExp(`\\\\(?:qty|SI|numrange|num|unit|si|ang)(?:\\[[^\\]]*\\])?${HOLE}(?:${HOLE})?`, 'g'), (x, a, b) => {
  const two = /^\\(?:qty|SI)\b/.test(x), out = (s) => s.replace(/^\{([^]*)\}$/, '$1');
  if (!/\[\[/.test(two ? `${a}${b || ''}` : a)) return x;
  const unit = two && b !== undefined && (/\[\[/.test(b) ? out(b) : `\\unit{${b}}`);
  return `\\mbox{${out(a)}${unit ? `\\,${unit}` : ''}}${!two && b !== undefined ? `{${b}}` : ''}`;
});
// After \item, \\ and the lines of a table a bracket begins an option (TeX never ends at “\midrule [[site]]”), so that “\item [[your task]]” would lose its place on the page.
// In a formula the words would run together: “[[measured value]]” is set as text there.
const MATH = /\\begin\{((?:equation|align|gather|multline)\*?)\}[^]*?\\end\{\1\}|\\\[[^]*?\\\]|(?<!\\)\$[^$\n]+\$/g;
const worded = (t) => t.replace(MATH, (x) => x.replace(/(\\(?:text|mbox|textrm|mathrm)\{[^{}]*)?\[\[([^\]]*)\]\]/g, (y, inside) => (inside ? y : `\\mbox{${y}}`)));
const guard = (t) => worded(open(t)).replace(/(\\item|\\\\\*?|\\(?:top|mid|bottom)rule|\\(?:line|page)break)([ \t]*\n?[ \t]*)(?=\[\[)/g, '$1$2{}');

/** @returns { 'main.tex': text, … } */
function files(source) {
  const out = Object.create(null);
  let at = 'main.tex';
  for (const line of String(source).replace(/\r\n/g, '\n').split('\n')) {
    const m = FILE.exec(line);
    if (m) { at = m[1].replace(/^[`"“]|[`"”]$/g, ''); out[at] ??= []; } else (out[at] ??= []).push(line);
  }
  return Object.fromEntries(Object.entries(out).map(([n, l]) => [n, guard(`${l.join('\n').trim()}\n`)]).filter(([, t]) => t.trim()));
}

/** Without what is a comment or stands there word for word; every letter stays at its place. */
const plain = (text) => text.replace(VERB, (x) => (/^\\[^](?!.)/s.test(x) ? x : blank(x)));
/** The same, but what stands there word for word stays. */
const bare = (text) => text.replace(VERB, (x) => (x[0] === '%' ? blank(x) : x));
const lineOf = (text, i) => text.slice(0, i).split('\n').length;
/** What stands in the braces that open at i. */
function group(text, i) {
  if (text[i] !== '{') return null;
  for (let n = 0, k = i; k < text.length; k++) {
    if (text[k] === '\\') { k++; continue; }
    if (text[k] === '{') n++;
    else if (text[k] === '}' && !--n) return { body: text.slice(i + 1, k), end: k + 1 };
  }
  return null;
}
/** All uses of a command with its first argument in braces. */
const args = (text, name) => [...text.matchAll(new RegExp(`\\\\(?:${name})\\*?\\s*(?:\\[[^\\]]*\\]\\s*){0,2}(?=\\{)`, 'g'))].map((m) => ({ ...group(text, m.index + m[0].length), at: m.index })).filter((a) => a.body !== undefined);
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

// --- the sources ------------------------------------------------------------------------------------------------
const NEEDS = { article: ['author', 'title', ['journal', 'journaltitle'], ['year', 'date']], book: [['author', 'editor'], 'title', 'publisher', ['year', 'date']], inproceedings: ['author', 'title', 'booktitle', ['year', 'date']], incollection: ['author', 'title', 'booktitle', ['year', 'date']], phdthesis: ['author', 'title', ['school', 'institution'], ['year', 'date']], mastersthesis: ['author', 'title', ['school', 'institution'], ['year', 'date']], online: ['title', 'url'], misc: ['title'], techreport: ['author', 'title', ['institution'], ['year', 'date']], inbook: ['author', 'title', ['year', 'date']], thesis: ['author', 'title', ['institution', 'school'], ['year', 'date']], report: ['title', ['institution', 'author'], ['year', 'date']], unpublished: ['title'], manual: ['title'], proceedings: ['title', ['year', 'date']], dataset: ['title'], software: ['title'] };
function bib(text) {
  const out = [], bad = [];
  for (const m of text.matchAll(/@(\w+)\s*\{/g)) {
    const kind = m[1].toLowerCase(), g = group(text, m.index + m[0].length - 1);
    if (!g) { bad.push(`the entry @${m[1]} in line ${lineOf(text, m.index)} is not closed`); break; }
    if (/^(?:comment|string|preamble)$/.test(kind)) continue;
    const cut = g.body.indexOf(','), key = (cut < 0 ? g.body : g.body.slice(0, cut)).trim(), fields = {}, rest = cut < 0 ? '' : g.body.slice(cut + 1);
    for (let i = 0; i < rest.length; ) {
      const f = /\s*,?\s*([\w-]+)\s*=\s*/y;
      f.lastIndex = i;
      const h = f.exec(rest);
      if (!h) break;
      i = f.lastIndex;
      let value = '';
      if (rest[i] === '{') { const v = group(rest, i); if (!v) break; value = v.body; i = v.end; }
      else if (rest[i] === '"') { let n = 0, k = i + 1; for (; k < rest.length && (rest[k] !== '"' || n); k++) { if (rest[k] === '\\') k++; else if (rest[k] === '{') n++; else if (rest[k] === '}') n--; } value = rest.slice(i + 1, k); i = k + 1; }
      else { const v = /[^,\s}]*/y; v.lastIndex = i; value = v.exec(rest)[0]; i = v.lastIndex; }
      fields[h[1].toLowerCase()] = value.replace(/\s+/g, ' ').trim();
      const end = /\s*(?:,|$)/y;
      end.lastIndex = i;
      if (!end.test(rest)) { bad.push(`in the entry ${key} a comma or a brace is missing after “${h[1]}”`); break; }
    }
    if (!key || /[\s{}#%~\\]/.test(key)) bad.push(`“${key.slice(0, 40)}” is no key for a source`);
    if (!Object.keys(fields).length) bad.push(`the entry ${key} has no fields`);
    out.push({ kind, key, fields, line: lineOf(text, m.index) });
  }
  return { entries: out, bad };
}
const letters = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\\[a-z]+\b|[^a-z0-9]+/g, '');
const lacks = (e) => (NEEDS[e.kind] || ['title']).filter((f) => ![].concat(f).some((x) => e.fields[x])).map((f) => [].concat(f)[0]);

// --- the whole --------------------------------------------------------------------------------------------------
/**
 * @param o { pictures: names of files that lie beside it }
 * @returns { files, main, bad: [what is wrong and what to do], class, packages, cites, entries, labels, refs, words, math }
 */
function look(source, { pictures = [] } = {}) {
  const all = files(source), bad = [], add = (s) => bad.push(s);
  for (const n of Object.keys(all)) if (!NAME.test(n)) add(`“${n}” cannot be the name of a file here. Only .tex and .bib, with letters, digits, - and _.`);
  const main = all['main.tex'] ? 'main.tex' : Object.keys(all).find((n) => /\\documentclass/.test(all[n]));
  if (!main) return { files: all, bad: [...bad, 'There is no main.tex. It begins with \\documentclass.'], packages: [], cites: [], entries: [], labels: [], refs: [], words: 0 };
  if (main !== 'main.tex') { all['main.tex'] = all[main]; delete all[main]; }
  const tex = Object.entries(all).filter(([n]) => n.endsWith('.tex')), text = Object.fromEntries(tex.map(([n, t]) => [n, plain(t)])), whole = [text['main.tex'], ...tex.filter(([n]) => n !== 'main.tex').map(([n]) => text[n])].join('\n');
  const cls = args(whole, 'documentclass')[0]?.body.trim() || '';
  if (!cls) add('\\documentclass is missing.');
  else if (!CLASSES.has(cls)) add(`The class ${cls} is not known here. Use article, report, book, scrartcl, letter, beamer, exam, IEEEtran, amsart, memoir or elsarticle.`);
  const packages = [...new Set(args(whole, 'usepackage|RequirePackage').flatMap((a) => list(a.body)))];
  for (const p of packages) if (!PACKAGES.has(p)) add(`The package ${p} is not on the list of what is used here. Do without it, or use a common one.`);
  const got = new Set(packages), spread = (p) => { for (const q of BRINGS[p] || []) if (!got.has(q)) got.add(q), spread(q); };
  for (const p of CLASS_BRINGS[cls] || []) got.add(p);
  for (const p of [...got]) spread(p);
  if (!/\\begin\s*\{document\}/.test(text['main.tex'])) add('\\begin{document} is missing in main.tex.');
  if (!/\\end\s*\{document\}/.test(text['main.tex'])) add('\\end{document} is missing at the end of main.tex.');

  // Ways out, whatever is defined and wherever it stands
  for (const [n, t] of Object.entries(all)) {
    const at = n === 'main.tex' ? '' : `${n}, `, own = n.endsWith('.tex') ? bare(t) : t, no = (i, what) => add(`${at}line ${lineOf(own, i)}: ${what}`);
    const out = NEVER.exec(own), env = /\\(?:begin|(?:re)?newenvironment\*?|(?:New|Renew|Provide|Declare)DocumentEnvironment)\s*\{\s*([A-Za-z]+)/g;
    if (out) no(out.index, `${out[0]} is not allowed, not even to show it.`);
    for (const m of own.matchAll(env)) if (/^(?:input|include)$/.test(m[1]) || m[1] !== 'filecontents' && NEVER.test(`\\${m[1]} `)) no(m.index, `${m[0]}} is not allowed.`);
    for (const m of own.matchAll(/\\(?:(?:re)?newenvironment\*?|(?:New|Renew|Provide|Declare)DocumentEnvironment)\s*\{\s*(?:verbatim|Verbatim|lstlisting|minted|comment)\b|\\(?:def|let|(?:re|provide)?newcommand\*?|(?:New|Renew|Provide|Declare)DocumentCommand|DeclareRobustCommand)\s*\{?\s*\\(?:verb|lstinline|verbatim|Verbatim|lstlisting|comment)(?![A-Za-z])/g)) no(m.index, `${m[0].trim()} has to stay as it is.`);
    for (const m of own.matchAll(/\\begin\s*\{filecontents\*?\}(?:\s*\[[^\]]*\])?(?:\s*\{([^}]*)\})?/g)) if (!/^[\w-]{1,60}\.(?:txt|dat|csv|tsv)$/.test(m[1] || '')) no(m.index, 'filecontents may only write a .txt, .dat or .csv; begin another file of the project with “%%% file: name.tex”.');
    if (n.endsWith('.bib')) { const m = /\\(?:input|include)(?![A-Za-z])|\^\^/.exec(own); if (m) no(m.index, `${m[0]} is not allowed in a source.`); }
    else {
      const shown = /\\(?:input|include)(?![A-Za-z])/g, hid = own.replace(/[^]/g, (c, i) => (c === text[n][i] ? ' ' : c)), m = shown.exec(hid) || /\^\^/.exec(hid);
      if (m) no(m.index, `${m[0]} is not allowed, not even to show it.`);
      const place = PLACE.exec(text[n].replace(SHOWN, blank)), acts = ACTS.exec(text[n]);
      if (place) no(place.index, `“${place[0].slice(0, 40)}” is a place outside of this project. Only the files that lie beside it can be used.`);
      if (acts) no(acts.index, `“${acts[0].slice(0, 40)}” would start something and is not allowed.`);
    }
  }
  // The names of these environments mean “only to be shown” to the check above as long as their package is there.
  for (const [name, p] of [['lstlisting', ['listings']], ['Verbatim', ['fancyvrb']], ['comment', ['comment', 'verbatim']]]) if (!p.some((x) => got.has(x)) && !(cls === 'memoir' && name === 'comment') && new RegExp(`\\\\begin\\{${name}\\}`).test(Object.values(all).map(bare).join('\n'))) add(`The environment ${name} needs \\usepackage{${p[0]}}.`);

  // Own commands and environments
  const own = new Set([...whole.matchAll(/\\(?:re|provide)?newcommand\*?\s*\{?\s*\\([A-Za-z]+)|\\DeclareMathOperator\*?\s*\{?\s*\\([A-Za-z]+)|\\(?:def|let|newif|newlength|newcounter|newsavebox|newdimen|newcount|newtoks|newbox|DeclareRobustCommand|DeclarePairedDelimiterX?|NewDocumentCommand|RenewDocumentCommand|newlist|sisetup|providecommand|renewcommand|DeclareSIUnit|foreach|pgfmathsetmacro|pgfmathtruncatemacro|SetKwFunction|SetKwInOut|SetKwInput|SetKw)\*?\s*\{?\s*\\?([A-Za-z]+)/g)].flatMap((m) => m.slice(1).filter(Boolean)));
  for (const a of args(whole, 'pgfplotstableread')) add(`\\pgfplotstableread{${a.body.slice(0, 20)}} is not allowed; write the numbers into the document.`);
  for (const m of whole.matchAll(/\\foreach\s*((?:\\[A-Za-z]+\s*\/?\s*)+)/g)) for (const x of m[1].matchAll(/\\([A-Za-z]+)/g)) own.add(x[1]);
  for (const m of whole.matchAll(/\\newcounter\s*\{(\w+)\}|\\newtheorem\*?\s*\{(\w+)\}|\\(?:newlist)\s*\{(\w+)\}/g)) own.add(`the${m[1] || m[2] || m[3]}`);
  const envs = new Set([...whole.matchAll(/\\(?:re)?newenvironment\*?\s*\{([^}]+)\}|\\newtheorem\*?\s*\{([^}]+)\}|\\newlist\s*\{([^}]+)\}|\\newtcolorbox(?:\[[^\]]*\])?\s*\{([^}]+)\}|\\(?:New|Renew)DocumentEnvironment\s*\{([^}]+)\}/g)].flatMap((m) => m.slice(1).filter(Boolean)));
  const known = new Set([...set(N.kernel), ...ALWAYS, ...own, ...set(N.classes[cls]), ...set(MORE_CLASS[cls]), ...(cls === 'beamer' ? [] : set(N.classes.article)), ...[...got].flatMap((p) => [...set(N.packages[p]), ...set(MORE[p])])]);
  const envKnown = new Set([...envs, ...set('document math displaymath equation eqnarray array tabular tabular* itemize enumerate description center flushleft flushright quote quotation verse figure table figure* table* minipage picture tabbing list trivlist titlepage abstract thebibliography filecontents letter questions parts subparts choices checkboxes oneparchoices oneparcheckboxes solution solutionorbox solutionorlines frame block alertblock exampleblock columns column axis semilogxaxis semilogyaxis loglogaxis groupplot polaraxis tikzpicture scope pgfonlayer tikzcd circuitikz verbatim verbatim* lstlisting Verbatim comment appendices spacing samepage sloppypar small footnotesize scriptsize large Large tiny normalsize subequations theindex landscape'), ...set(N.environments[cls]), ...set(N.environments.article), ...[...got].flatMap((p) => [...set(N.environments[p])])]);
  const HOME = (name, of) => Object.keys(N.packages).filter((p) => (of === 'environments' ? set(N.environments[p]) : new Set([...set(N.packages[p]), ...set(MORE[p])])).has(name)).sort((a, b) => N.packages[a].length - N.packages[b].length)[0];
  const told = new Set();
  for (const [file, t] of Object.entries(text)) {
    const where = (i) => `${file === 'main.tex' ? '' : `${file}, `}line ${lineOf(t, i)}`;
    const loose = /\\(?:input|include)(?![A-Za-z{])/.exec(t);
    if (loose) add(`${where(loose.index)}: \\input needs the name of a file of this project in braces.`);
    if (/\^\^/.test(t)) add(`${where(t.indexOf('^^'))}: ^^ is not allowed.`);
    // Braces
    const open = [];
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '\\') { i++; continue; }
      if (t[i] === '{') open.push(i);
      else if (t[i] === '}' && open.pop() === undefined) { add(`${where(i)}: a } too many.`); break; }
    }
    if (open.length) add(`${where(open.at(-1))}: a { that is never closed${open.length > 1 ? ` (${open.length} in all)` : ''}.`);
    // Environments
    const line = [];
    for (const m of t.matchAll(/\\(begin|end)\s*\{([^}]*)\}/g)) {
      const name = m[2].trim();
      if (m[1] === 'begin') {
        line.push([name, m.index]);
        if (!envKnown.has(name) && !envKnown.has(name.replace(/\*$/, '')) && !told.has(name)) {
          told.add(name);
          const home = HOME(name.replace(/\*$/, ''), 'environments');
          add(`${where(m.index)}: the environment ${name} ${home ? `needs \\usepackage{${home}}.` : 'does not exist.'}`);
        }
      } else {
        const [was, at] = line.pop() || [];
        if (was !== name) { add(was === undefined ? `${where(m.index)}: \\end{${name}} without its \\begin.` : `${where(m.index)}: \\end{${name}}, but \\begin{${was}} from line ${lineOf(t, at)} is still open.`); line.length = 0; break; }
      }
    }
    if (line.length) add(`${where(line.at(-1)[1])}: \\begin{${line.at(-1)[0]}} is never ended.`);
    // Commands
    for (const m of t.matchAll(/(?<!\\)(?:\\\\)*\\([A-Za-z]+)/g)) {
      const name = m[1];
      if (known.has(name) || told.has(`\\${name}`)) continue;
      told.add(`\\${name}`);
      const home = HOME(name, 'packages');
      add(`${where(m.index)}: \\${name} ${home ? `needs \\usepackage{${home}}.` : 'is not a command that may be used here. Define it, or write it otherwise.'}`);
    }
    // A single $ turns the rest of a paragraph upside down.
    let from = 0;
    for (const para of t.split(/\n\s*\n/)) {
      if ((para.replace(/\\[$\\]/g, '  ').replace(/\$\$/g, '  ').match(/\$/g) || []).length % 2) { add(`${where(t.indexOf(para.trim().slice(0, 60), from))}: a $ in this paragraph has no partner. Money is written \\$.`); break; }
      from += para.length;
    }
    const prose = t.replace(/\$\$[^]*?\$\$|(?<!\\)\$[^$]*\$|\\\([^]*?\\\)|\\\[[^]*?\\\]/g, blank).replace(/\\begin\{(equation|align|gather|multline|math|displaymath|eqnarray|alignat|flalign|tikzpicture|axis|circuitikz|tikzcd|IEEEeqnarray|subequations|dmath|algorithmic|algorithm)(\*?)\}[^]*?\\end\{\1\2\}/g, blank)
      .replace(/\\(?:label|\w*ref|[cC]ref|\w*cite\w*|url|href|input|include|includegraphics|bibliography|addbibresource|begin|end|usepackage|documentclass|ce|qty|SI|unit|num|si|usetikzlibrary|tikzset|pgfplotsset|hypersetup|definecolor|lstset|newcommand|renewcommand|DeclareMathOperator|ensuremath|cellcolor|textcolor|sisetup|bibliographystyle|graphicspath|setbeamertemplate|setlist|geometry|captionsetup)\*?\s*(?:\[[^\]]*\]\s*)*(?:\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})+/g, blank);
    const sub = /(?<![\\\w])[A-Za-z][\w-]*(?<!\\)[_^](?=[\w{])/.exec(prose.slice(Math.max(0, prose.indexOf('\\begin{document}'))));
    if (sub && file === 'main.tex' && /\\begin\{document\}/.test(t)) { const i = Math.max(0, prose.indexOf('\\begin{document}')) + sub.index; add(`${where(i)}: “${t.slice(i, i + 24).split('\n')[0]}” has a _ or ^ outside of a formula. Write \\_ or put it between $ and $.`); }
  }
  // Files that are meant
  for (const a of args(whole, 'input|include')) { const n = a.body.trim(), file = /\.\w+$/.test(n) ? n : `${n}.tex`; if (!all[file]) add(`\\input{${n}}, but there is no file ${file}. Add it behind “%%% file: ${file}”.`); }
  const drawn = whole.replace(/(\\includegraphics\*?)(\s*<[^<>\n]*>)/g, '$1'), shown = args(drawn, 'includegraphics').map((a) => a.body.trim());
  if ((drawn.match(/\\includegraphics(?![A-Za-z])/g) || []).length > shown.length) add('\\includegraphics needs the name of a picture in braces.');
  // Numbers and pictures of a plot: written out there, or in a file that lies beside it
  const data = [...whole.matchAll(/\\addplot[^;]*?\b(?:table|file|graphics)\b\s*(?:\[(?:[^\]{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\]\s*)?(?=\{)|\bplot\s*(?:\[[^\]]*\]\s*)?file\s*(?=\{)|\\pgfplotstabletypeset\s*(?:\[(?:[^\]{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\]\s*)?(?=\{)/g)].map((m) => group(whole, m.index + m[0].length)?.body.trim() || '');
  const kept = [...pictures, ...[...whole.matchAll(/\\begin\s*\{filecontents\*?\}(?:\s*\[[^\]]*\])?\s*\{([^}]*)\}/g)].map((m) => m[1])];
  for (const d of data) if (!/\n|\\\\/.test(d) && !kept.includes(d)) add(`There is no file “${d.slice(0, 60)}” with numbers for a plot. Write the numbers into the table, a line for each.`);
  for (const n of shown) if (!/^example-(?:image|grid)[\w.-]*$/.test(n) && !pictures.some((p) => p === n || p.replace(/\.\w+$/, '') === n)) add(`There is no picture “${n}”.${pictures.length ? ` There are: ${pictures.join(', ')}.` : ' Draw it with TikZ or pgfplots, or leave it out.'}`);
  // Sources
  const bibs = Object.entries(all).filter(([n]) => n.endsWith('.bib')), entries = [];
  for (const [n, t] of bibs) { const b = bib(t); entries.push(...b.entries); for (const x of b.bad) add(`${n}: ${x}.`); }
  const keys = entries.map((e) => e.key), twice = keys.filter((k, i) => keys.indexOf(k) !== i);
  if (twice.length) add(`The source ${[...new Set(twice)].join(', ')} is there twice.`);
  const inside = [...whole.matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}/g)].map((m) => m[1].trim()), cites = [...new Set(args(whole, '(?:no|full|foot|paren|text|auto|smart|super)?[cC]ite(?:t|p|alt|alp|author|year|yearpar|title|num)?s?').flatMap((a) => list(a.body)))].filter((k) => k !== '*');
  const no = cites.filter((k) => !keys.includes(k) && !inside.includes(k));
  if (no.length) add(`These sources are cited but not in the list: ${no.join(', ')}.`);
  for (const a of args(whole, 'bibliography|addbibresource')) for (const n of list(a.body)) if (!all[/\.bib$/.test(n) ? n : `${n}.bib`]) add(`${n}.bib is named, but it is not there. Add it behind “%%% file: ${n.replace(/\.bib$/, '')}.bib”.`);
  if (cites.length && !inside.length && !/\\(?:printbibliography|bibliography)\b/.test(whole)) add('Sources are cited, but no list of them is printed. Add \\printbibliography or \\bibliography{refs}.');
  if (got.has('natbib') && got.has('biblatex')) add('natbib and biblatex cannot be used together.');
  const link = entries.find((e) => cites.includes(e.key) && /[_%#&]/.test(`${e.fields.doi || ''}${e.fields.url || ''}`));
  if (link && !got.has('url') && !got.has('biblatex')) add(`The address of the source ${link.key} needs \\usepackage[hidelinks]{hyperref}.`);
  // Labels
  const labels = args(whole, 'label').map((a) => a.body.trim()), refs = [...new Set([...args(whole, '(?:eq|auto|page|name|[cC]|v|V|full)?ref|[cC]refrange').flatMap((a) => list(a.body))])], lost = refs.filter((r) => !labels.includes(r));
  if (lost.length) add(`There is no \\label for: ${lost.join(', ')}.`);
  const double = labels.filter((l, i) => labels.indexOf(l) !== i);
  if (double.length) add(`The label ${[...new Set(double)].join(', ')} is there twice.`);
  const body = whole.slice(Math.max(0, whole.indexOf('\\begin{document}'))).replace(/\$[^$]*\$|\\(?:label|\w*ref|\w*cite\w*|begin|end|url|includegraphics|input|bibliography)\*?(?:\[[^\]]*\])*\{[^}]*\}|\\[A-Za-z]+\*?|[{}[\]&~\\]/g, ' ');
  return { files: all, bad, class: cls, packages: [...got], cites, entries, labels, refs, uncited: keys.filter((k) => !cites.includes(k)), pictures: shown, words: (body.match(/\p{L}{2,}/gu) || []).length, body, whole };
}

module.exports = { files, look, bib, lacks, letters, plain, args, PACKAGES, CLASSES };
