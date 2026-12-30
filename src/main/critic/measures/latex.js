'use strict';
// What a supervisor would strike out in a LaTeX document, as far as it can be counted: lines that stick out, figures nobody
// names, slides that are full, sources without their details, numbers and quotations that nobody gave.
const { args, lacks, letters } = require('../../craft/latex/project');

const cut = (s, n = 70) => (s.length > n ? `${s.slice(0, n)}…` : s);
const count = (s) => (s.match(/\p{L}{2,}/gu) || []).length;
const bare = (s) => s.replace(/\$[^$]*\$|\\(?:label|\w*ref|\w*cite\w*|begin|end|url|includegraphics|vspace|hspace|column|node|draw|addplot|setbeamer\w+|usebeamer\w+)\*?(?:\[[^\]]*\])*(?:\{[^}]*\})?|\\[A-Za-z]+\*?(?:\[[^\]]*\])?|[{}&~\\]/g, ' ');

// The points of an exam, as the exam class adds them up.
function points(body) {
  const each = body.split(/\\(?:title|bonus)?question\b/).slice(1).map((q) => ({ own: Number(/^\s*\[(\d+)/.exec(q)?.[1] || 0), parts: [...q.matchAll(/\\(?:sub)*part\s*\[(\d+)/g)].reduce((n, m) => n + Number(m[1]), 0) }));
  return { sum: each.reduce((n, q) => n + q.own + q.parts, 0), twice: each.filter((q) => q.own && q.parts).length };
}

function measure({ request = '', made, ready = {} }) {
  const out = [], { look: p, warnings = [], pages, kind } = made, add = (what, fix = '', grave = false) => out.push({ what, fix, grave });
  if (!p?.whole) return out;
  const body = p.whole.slice(Math.max(0, p.whole.indexOf('\\begin{document}'))), known = `${request}\n${ready.given || ''}\n${ready.notes || ''}`;
  const wide = warnings.filter((w) => w.kind === 'wide').sort((a, b) => b.by - a.by), high = warnings.filter((w) => w.kind === 'high');
  if (wide.length) add(`${wide.length === 1 ? 'A line sticks' : `${wide.length} lines stick`} out into the margin: ${wide.slice(0, 3).map((w) => `${Math.round(w.by * 0.3515)} mm${w.line ? ` near line ${w.line}` : ''}`).join(', ')}`, 'Break the formula, make the table narrower (tabularx, \\small), or let long words and addresses break (\\url)', wide[0].by > 20);
  if (high.length) add(kind === 'slides' || p.class === 'beamer' ? `${high.length} slide${high.length > 1 ? 's are' : ' is'} too full: text runs out at the bottom` : 'Something is higher than the page', 'Take something out, or split it', true);
  for (const w of warnings.filter((x) => x.kind === 'lost').slice(0, 3)) add(`“${w.what}” points to nothing; the page shows ??`, 'Put the \\label or the source there', true);

  // Figures and tables
  for (const m of body.matchAll(/\\begin\{(figure|table)\*?\}([^]*?)\\end\{\1\*?\}/g)) {
    const label = args(m[2], 'label')[0]?.body, caption = args(m[2], 'caption')[0]?.body || '';
    if (!caption) add(`A ${m[1]} has no caption`, 'Say what is to be seen, so that it can be understood alone');
    else if (count(caption) < 3) add(`The caption “${cut(caption, 40)}” says too little`, 'Say what is to be seen');
    if (label ? !p.refs.includes(label) : caption) add(`The ${m[1]} “${cut(bare(caption).trim(), 40)}” is never named in the text`, 'Name it with \\cref where the text needs it');
    if (m[1] === 'table' && caption && m[2].indexOf('\\caption') > m[2].indexOf('\\begin{tab')) add('The caption of a table stands below it', 'Put it above');
  }
  if (/\\begin\{tabular[x*]?\}(?:\{[^}]*\}|\[[^\]]*\])*\{[^}]*\|/.test(body)) add('A table has vertical lines', 'Leave them out, and use \\toprule, \\midrule, \\bottomrule');
  if (/\\hline/.test(body) && kind !== 'exam') add('A table is drawn with \\hline', 'Use the lines of booktabs');
  // Sources
  for (const e of p.entries.filter((x) => p.cites.includes(x.key))) { const l = lacks(e); if (l.length) add(`The source ${e.key} has no ${l.join(' and ')}`, 'Cite another one, as this cannot be made up'); }
  const wanted = /\b(\d+|two|three|four|five|six|eight|ten) (?:real |scientific |peer[- ]reviewed |academic )*(?:sources|references|citations)\b/i.exec(request), n = wanted && (Number(wanted[1]) || { two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10 }[wanted[1].toLowerCase()]);
  if (n && p.cites.length < n && (ready.sources?.length || 0) >= n) add(`${p.cites.length} of the sources are cited, ${n} were asked for`, 'Use more of the list where they fit', true);
  else if (ready.sources?.length >= 4 && ready.works?.length && p.cites.length < 3) add(`Only ${p.cites.length} of the ${ready.sources.length} sources are used`, 'Cite what others have found where you speak of it');
  // What nobody gave
  const all = letters(known);
  for (const m of body.matchAll(/(?:\\enquote\{([^}]{40,})\}|``([^'`]{40,})''|“([^”]{40,})”)/g)) { const said = m[1] || m[2] || m[3]; if (!all.includes(letters(said).slice(0, 60))) add(`Nobody has seen this quotation: “${cut(said)}”`, 'Say it in own words without quotation marks, or leave it out', true); }
  if (!/\b(?:example|simulat\w+|made[- ]up|invented|fictitious|hypothetical)\b/i.test(body) && !/^(?:exam|cv|letter)$/.test(kind)) {
    const facts = [...body.matchAll(/(?:\bn\s*=\s*\d+|\bp\s*[<=]\s*0?\.\d+|\d+(?:\.\d+)?\s*(?:\\pm|±)\s*\d+(?:\.\d+)?|\b\d{2,} (?:participants|patients|students|subjects|samples|respondents)\b|\\(?:qty|num|SI)\{\d+\.\d+\(\d+\))/gi)].map((m) => m[0]).filter((x) => !(x.match(/\d+(?:\.\d+)?/g) || []).every((d) => known.includes(d)));
    if (facts.length) add(`Results that nobody measured: ${[...new Set(facts)].slice(0, 4).join(', ')}`, 'Put [[measured value]] there, or call it an example', true);
  }
  // Each kind on its own
  if (p.class === 'beamer') {
    const frames = [...body.matchAll(/\\begin\{frame\}(?:<[^>]*>)?(?:\[[^\]]*\])?(?:\{((?:[^{}]|\{[^{}]*\})*)\})?([^]*?)\\end\{frame\}/g)].map((m) => ({ title: m[1] || args(m[2], 'frametitle')[0]?.body || '', items: (m[2].match(/\\item\b/g) || []).length, words: count(bare(m[2].replace(/\\begin\{(tikzpicture|tabular)\}[^]*?\\end\{\1\}/g, ' '))), plain: /\\(?:titlepage|maketitle|tableofcontents|printbibliography|bibliography)\b/.test(m[2]) }));
    const full = frames.filter((f) => !f.plain && (f.words > 65 || f.items > 7));
    if (full.length) add(`${full.length} slide${full.length > 1 ? 's hold' : ' holds'} too much: ${full.slice(0, 3).map((f) => `“${cut(f.title, 36)}” with ${f.words} words${f.items > 7 ? ` and ${f.items} points` : ''}`).join(', ')}`, 'Under 40 words and 5 points; the rest is for speaking', full.length > 2);
    const nameless = frames.filter((f) => !f.title && !f.plain);
    if (nameless.length) add(`${nameless.length} slides have no title`, 'Say the message of the slide');
    const vague = frames.filter((f) => /^(?:introduction|overview|results?|methods?|background|conclusions?|discussion|motivation|summary)$/i.test(f.title.trim()));
    if (vague.length > 2) add(`Titles such as “${vague[0].title}” say nothing`, 'Make each title a sentence with what is to be remembered');
    if (frames.length > 4 && !/tikzpicture|\\includegraphics|\\begin\{(?:axis|tabular|figure|align|equation)|\\\[/.test(body)) add('There is nothing to look at: no figure, table or formula', 'Turn the most important point into a drawing', true);
  } else {
    const heads = args(body, 'section|chapter').map((a) => a.body), parts = body.split(/\\(?:section|chapter)\*?\s*(?:\[[^\]]*\])?\{/).slice(1);
    const thin = parts.map((s, i) => [heads[i], count(bare(s))]).filter(([h, w]) => w < 25 && h && !/reference|bibliograph|appendix|acknowledg|solution|contact|skill|language|education|interest/i.test(h));
    if (thin.length && !/^(?:exam|cv)$/.test(kind)) add(`The section “${cut(thin[0][0], 40)}” has only ${thin[0][1]} words`, 'Fill it, or join it with another');
    if (/^(?:paper|thesis)$/.test(kind) && p.words > 700 && !/\\begin\{abstract\}/.test(body) && p.class !== 'report') add('There is no abstract', 'Add one of 120 to 200 words');
    if (/^(?:letter)$/.test(kind) && pages > 1) add(`The letter has ${pages} pages`, 'Bring it onto one', true);
    if (kind === 'cv' && pages > 2) add(`The CV has ${pages} pages`, 'Two at most', true);
    const marks = points(body);
    if (marks.twice) add(`Points are counted twice in ${marks.twice} question${marks.twice > 1 ? 's' : ''}: at the question and at its parts`, 'Give points to the parts only; \\question without […]', true);
    const asked = /\b(\d{1,3})[- ](?:points?|marks)\b/i.exec(request);
    if (!marks.twice && asked && marks.sum && marks.sum !== Number(asked[1])) add(`The points add up to ${marks.sum}, ${asked[1]} were asked for`, 'Share them out again', true);
    if (/\\begin\{questions\}/.test(body) && !/\\begin\{solution|\\printanswers/.test(p.whole)) add('The exam has no solutions', 'Put a solution to each question; they are hidden until \\printanswers');
  }
  const long = /\b(\d{1,2})(?:[- ]to[- ](\d{1,2})|\s*[-–]\s*(\d{1,2}))?[- ]pages?\b/i.exec(request);
  if (long && pages) { const low = Number(long[1]), up = Number(long[2] || long[3] || long[1]) + (/\b(?:about|around|roughly|some|at least)\s*$/i.test(request.slice(0, long.index)) ? 1 : 0); if (pages < low || pages > up + (up > 4 ? 1 : 0)) add(`It has ${pages} pages, ${long[0]} were asked for`, 'Bring it to that length', Math.abs(pages - up) > 1); }
  const said = /\b(\d{3,5})[- ]words?\b/i.exec(request);
  if (said && Math.abs(p.words - said[1]) > said[1] * 0.2) add(`It has about ${p.words} words, ${said[1]} were asked for`, 'Bring it to that length', Math.abs(p.words - said[1]) > said[1] * 0.4);
  if (/\b(?:delve|it is important to note|in today[’']s (?:fast-paced )?world|plays a (?:crucial|vital|pivotal) role|rich tapestry)\b/i.test(body)) add('There are empty phrases in it', 'Say the thing itself');
  if (/\blorem ipsum\b|\\(?:lipsum|blindtext)\b/i.test(p.whole)) add('There is filler text in it', 'Write the real one', true);
  return out;
}

const rubric = `Read it as the supervisor or examiner who grades it, and look at every page. Is the question or purpose clear on the first page and answered at the end? Does each paragraph make one point, does each claim have a source from the list, an argument or a mark [[…]]? Are the formulas right, every symbol explained, units there? Is anything claimed as measured, found or quoted that nobody gave? On the page: does something stick out, is a figure or table far from its text, too small, cut off or never named; is a heading alone at the bottom, a page nearly empty; are the spaces even? For slides: can each be grasped in five seconds, is there something to look at? For an exam: is each question clear in one reading, solvable with what is given, the room for the answer beside it and not on the next page, the solution right?`;

module.exports = { measure, rubric };
