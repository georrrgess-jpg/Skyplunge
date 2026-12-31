'use strict';
// A notebook as one text that is easy to write and to change, and what is made of it: .ipynb, .Rmd, .R, .m and a page to read.
//
//   # %% [markdown]           a cell of text, each line behind “# ”
//   # %%                      a cell of code
//   # %% shows: a table …     the same, with what it should show, for whoever reads it
//
// In MATLAB and Octave a cell begins with “%% Title”, as their own editors have it.
const HEAD = /^#\s*%%\s*(\[markdown\]|\[md\])?\s*(?:shows?:\s*)?(.*)$/i;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const trim = (s) => s.replace(/^(?:[ \t]*\n)+/, '').trimEnd(); // a pattern for the end takes seconds with a long gap
const bare = (s) => String(s).replace(/\u001b\[[\d;]*m/g, '');

/** @returns [{ n, kind: 'text' | 'code', text, shows }], n counted over all cells from 1 */
function split(source) {
  const out = [];
  let cell = null;
  for (const line of String(source).replace(/\r\n/g, '\n').split('\n')) {
    const m = HEAD.exec(line);
    if (m) out.push((cell = { kind: m[1] ? 'text' : 'code', shows: m[1] ? '' : m[2].trim(), lines: [] }));
    else if (cell || line.trim()) (cell || (out.push((cell = { kind: 'code', shows: '', lines: [] })), cell)).lines.push(line);
  }
  return out.map(({ kind, shows, lines }) => ({ kind, shows, text: trim((kind === 'text' ? lines.map((l) => l.replace(/^#(?: |$)/, '')) : lines).join('\n')) })).filter((c) => c.text).map((c, i) => ({ n: i + 1, ...c }));
}

/**
 * The look of the charts, as the first cell of code. It stands in the notebook itself, so that the charts look the same when the user runs it:
 * no box around them, the title on the left, a light grid behind, quiet outliers, and colours that the colour-blind can tell apart.
 */
const LOOK = `# The look of all charts in this notebook
import matplotlib.pyplot as plt
ink, soft, line = '#1f2733', '#566072', '#c9d0da'
plt.rcParams.update({
    'figure.figsize': (7, 4.2), 'figure.dpi': 160, 'figure.facecolor': 'white', 'savefig.dpi': 200, 'savefig.bbox': 'tight',
    'font.sans-serif': ['Segoe UI', 'Helvetica Neue', 'Arial', 'DejaVu Sans'], 'font.size': 10.5, 'text.color': ink,
    'axes.spines.top': False, 'axes.spines.right': False, 'axes.spines.left': False, 'axes.edgecolor': line, 'axes.axisbelow': True,
    'axes.grid': True, 'axes.grid.axis': 'y', 'grid.color': '#e8ebf0', 'grid.linewidth': 1,
    'axes.titlelocation': 'left', 'axes.titlesize': 13.5, 'axes.titleweight': 'bold', 'axes.titlepad': 14, 'axes.titlecolor': ink,
    'axes.labelcolor': soft, 'axes.labelpad': 8, 'xtick.color': soft, 'ytick.color': soft, 'xtick.major.size': 0, 'ytick.major.size': 0, 'xtick.major.pad': 6,
    'axes.prop_cycle': plt.cycler(color=['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9']), 'image.cmap': 'viridis',
    'lines.linewidth': 2.4, 'lines.markersize': 6.5, 'lines.solid_capstyle': 'round', 'scatter.edgecolors': 'white', 'patch.edgecolor': 'white', 'patch.force_edgecolor': True, 'patch.linewidth': 0.8, 'hist.bins': 'auto',
    'legend.frameon': False, 'legend.labelcolor': soft, 'errorbar.capsize': 3,
    'boxplot.patchartist': True, 'boxplot.boxprops.color': '#0072B2', 'boxplot.whiskerprops.color': '#8a93a3', 'boxplot.capprops.color': '#8a93a3', 'boxplot.medianprops.color': 'white',
    'boxplot.medianprops.linewidth': 2, 'boxplot.flierprops.marker': '.', 'boxplot.flierprops.markersize': 3, 'boxplot.flierprops.markeredgecolor': '#aab2bf',
})`;
/** Lines of a grid would run across a map of colours: behind each picture that is drawn into a chart the grid is taken away, unless they set it themselves. */
function calm(text) {
  if (!/\.(?:imshow|matshow|pcolormesh|pcolor|hist2d|contourf|heatmap)\(/.test(text) || /\.grid\(/.test(text)) return text;
  const call = /(?<![\w.])([A-Za-z_]\w*(?:\[[^\]\n]*\])*)\.(imshow|matshow|pcolormesh|pcolor|hist2d|contourf|heatmap)\(/g;
  let out = '', from = 0;
  for (let m; (m = call.exec(text));) {
    let i = call.lastIndex, deep = 1;
    for (let quote = ''; i < text.length && deep; i++) { const c = text[i]; if (quote) { if (c === '\\') i++; else if (c === quote || c === '\n') quote = ''; } else if (c === '"' || c === "'") quote = c; else if ('([{'.includes(c)) deep++; else if (')]}'.includes(c)) deep--; }
    if (deep || !/^[ \t]*(?:[;#\n]|$)/.test(text.slice(i))) continue; // in the middle of something longer
    const on = m[2] === 'heatmap' ? /\bax\s*=\s*([A-Za-z_]\w*(?:\[[^\]\n]*\])*)/.exec(text.slice(m.index, i))?.[1] || 'plt' : m[1];
    out += `${text.slice(from, i)}; ${on}.grid(False)`; from = i; call.lastIndex = i;
  }
  return out + text.slice(from);
}
/** The cells with that look in front of the first code, unless there are no charts or the notebook has a look of its own. Its number is 0, so that the others keep theirs. */
function styled(cells) {
  const code = codeOf(cells), at = cells.findIndex((c) => c.kind === 'code');
  if (at < 0 || !/\b(?:matplotlib|seaborn|plotnine)\b|\.(?:plot|hist|boxplot)\s*[.(]/.test(code) || /\brcParams\b|\bstyle\.(?:use|context)\b|\bset_(?:theme|style|context|palette)\b/.test(code)) return cells;
  return [...cells.slice(0, at), { n: 0, kind: 'code', shows: 'the look of the charts', text: LOOK }, ...cells.slice(at).map((c) => (c.kind === 'code' ? { ...c, text: calm(c.text) } : c))];
}

const lines = (s) => s.split(/(?<=\n)/);
const id = (n) => `bob-${String(n).padStart(4, '0')}`;
/** @param ran what ./runner.py wrote down, or null when nothing was run */
/** A chart has more points than the screen shows it with, so that it is sharp; Jupyter has to be told how large it is meant. */
const sized = (png) => { const w = png ? Buffer.from(png.slice(0, 40), 'base64').readUInt32BE(16) : 0; return w > 800 ? { 'image/png': { width: Math.round(w / 1.6) } } : {}; };

function ipynb(cells, ran = null, { title = '' } = {}) {
  const by = new Map((ran?.cells || []).map((c) => [c.n, c.outputs]));
  let count = 0;
  const out = cells.map((c) => {
    if (c.kind === 'text') return { cell_type: 'markdown', id: id(c.n), metadata: {}, source: lines(c.text) };
    const did = by.get(c.n);
    if (did) count++;
    return {
      cell_type: 'code', execution_count: did ? count : null, id: id(c.n), metadata: {}, source: lines(c.text),
      outputs: (did || []).map((o) => (o.type === 'stream' ? { output_type: 'stream', name: o.name, text: lines(o.text) }
        : { output_type: o.type === 'result' ? 'execute_result' : 'display_data', ...(o.type === 'result' ? { execution_count: count } : {}), metadata: sized(o.data?.['image/png']), data: Object.fromEntries(Object.entries(o.data).map(([k, v]) => [k, k === 'image/png' ? v : lines(v)])) })),
    };
  });
  return `${JSON.stringify({ cells: out, metadata: { kernelspec: { display_name: 'Python 3 (ipykernel)', language: 'python', name: 'python3' }, language_info: { name: 'python', ...(ran?.python ? { version: ran.python } : {}) }, ...(title ? { title } : {}) }, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`;
}

const yaml = (s) => JSON.stringify(String(s));
function rmd(cells, { title, date }) {
  const body = cells.map((c, i) => (c.kind === 'text' ? c.text.replace(i === 0 ? /^#\s+.*\n?/ : /$^/, '') : `\`\`\`{r}\n${c.text}\n\`\`\``)).filter((s) => s.trim());
  return `---\ntitle: ${yaml(title)}\ndate: ${yaml(date)}\noutput:\n  html_document:\n    toc: true\n    df_print: paged\n---\n\n\`\`\`{r setup, include=FALSE}\nknitr::opts_chunk$set(echo = TRUE, message = FALSE, fig.width = 7, fig.height = 4.5)\n\`\`\`\n\n${body.join('\n\n')}\n`;
}
const plainR = (cells) => `${cells.map((c) => (c.kind === 'text' ? c.text.split('\n').map((l) => `# ${l}`.trimEnd()).join('\n') : c.text)).join('\n\n')}\n`;
const codeOf = (cells) => cells.filter((c) => c.kind === 'code').map((c) => c.text).join('\n\n');
const wordsOf = (cells) => cells.filter((c) => c.kind === 'text').map((c) => c.text).join('\n\n');

// --- a page to read, for whoever has no Jupyter -----------------------------------------------------------------
function inline(s) {
  const kept = [], keep = (h) => `\u0000${kept.push(h) - 1}\u0000`;
  return esc(s.replace(/`([^`]+)`/g, (_, c) => keep(`<code>${esc(c)}</code>`)).replace(/\$([^$\n]+)\$/g, (_, c) => keep(`<span class="m">${maths(c)}</span>`)))
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<i>$2</i>').replace(/(^|\W)_([^_\s][^_]*?)_(?!\w)/g, '$1<i>$2</i>')
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[n]);
}
const SIGNS = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', chi: 'χ', omega: 'ω', Omega: 'Ω', times: '×', cdot: '·', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', sim: '~', infty: '∞', sum: '∑', int: '∫', sqrt: '√', to: '→', rightarrow: '→', degree: '°', circ: '°', ldots: '…', dots: '…' };
/** Simple formulas in the letters that every font has. The notebook itself shows them set properly. */
function maths(s) {
  let t = esc(s).replace(/\\(?:left|right|,|;|!|quad|displaystyle)/g, ' ').replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1').replace(/\\bar\{?([A-Za-z])\}?/g, '$1\u0304').replace(/\\hat\{?([A-Za-z]|\\\w+)\}?/g, '$1\u0302');
  for (let i = 0; i < 3; i++) t = t.replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)').replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
  return t.replace(/\\([A-Za-z]+)/g, (a, w) => SIGNS[w] || w).replace(/\^\{([^{}]*)\}|\^(\w)/g, (_, a, b) => `<sup>${a ?? b}</sup>`).replace(/_\{([^{}]*)\}|_(\w)/g, (_, a, b) => `<sub>${a ?? b}</sub>`).replace(/[{}]/g, '');
}
function markdown(text) {
  const out = [], rows = text.split('\n');
  for (let i = 0; i < rows.length; ) {
    const l = rows[i];
    let m;
    if (!l.trim()) { i++; continue; }
    if ((m = /^(#{1,5})\s+(.*)$/.exec(l))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^```/.test(l)) { const from = ++i; while (i < rows.length && !/^```/.test(rows[i])) i++; out.push(`<pre>${esc(rows.slice(from, i++).join('\n'))}</pre>`); continue; }
    if (/^\s*(?:---+|\*\*\*+)\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^\$\$/.test(l.trim())) { const from = i++; if (!/\$\$\s*$/.test(l.trim().slice(2))) while (i < rows.length && !/\$\$/.test(rows[i - 1 === from ? i : i - 1])) i++; out.push(`<p class="m d">${maths(rows.slice(from, i).join(' ').replace(/\$\$/g, ''))}</p>`); continue; }
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(rows[i + 1] || '')) {
      const cut = (r) => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|')));
      const head = cut(l), body = [];
      for (i += 2; i < rows.length && /^\s*\|/.test(rows[i]); i++) body.push(cut(rows[i]));
      out.push(`<table><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`);
      continue;
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(l)) {
      const tag = /^\s*\d/.test(l) ? 'ol' : 'ul', items = [];
      for (; i < rows.length && rows[i].trim(); i++) { const b = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/.exec(rows[i]); b ? items.push(b[1]) : (items[items.length - 1] += ` ${rows[i].trim()}`); }
      out.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (/^>\s?/.test(l)) { const q = []; while (i < rows.length && /^>\s?/.test(rows[i])) q.push(rows[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`); continue; }
    const p = [];
    while (i < rows.length && rows[i].trim() && !/^(?:#{1,5}\s|```|\s*\||\s*(?:[-*+]|\d+[.)])\s|>)/.test(rows[i])) p.push(rows[i++]);
    if (!p.length) p.push(rows[i++]);
    out.push(`<p>${inline(p.join(' '))}</p>`);
  }
  return out.join('\n');
}

const CSS = `body{font:16px/1.6 "Segoe UI",system-ui,sans-serif;color:#1c2330;background:#fff;max-width:820px;margin:40px auto;padding:0 24px}h1{font-size:30px;line-height:1.25}h2{font-size:22px;margin-top:36px;border-bottom:1px solid #e3e6ec;padding-bottom:4px}h3{font-size:18px}
code,pre{font:13px/1.5 Consolas,"Cascadia Mono",monospace}code{background:#f1f3f7;padding:1px 4px;border-radius:4px}pre{overflow:auto;margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}details{margin:8px 0}summary{cursor:pointer;color:#5b6577;font-size:13px}details pre{background:#f6f7fa;padding:10px 12px;border-radius:6px}
.out{margin:8px 0 18px;overflow-x:auto}.out img{max-width:100%}table{border-collapse:collapse;font-size:14px;margin:8px 0}th,td{padding:4px 10px;border-bottom:1px solid #e3e6ec;text-align:right}th:first-child,td:first-child{text-align:left}.m{font-family:Cambria,Georgia,serif;font-style:italic}.d{text-align:center}blockquote{border-left:3px solid #c9d2e3;margin:12px 0;padding:2px 14px;color:#465067}footer{margin-top:40px;color:#5b6577;font-size:13px}@media print{details:not([open]){display:none}body{margin:0 auto}}`;
/** Tables come from the libraries as HTML. Only their plain tags are kept, as a text in the data could hold a script. */
const safeTable = (h) => h.replace(/<style[^]*?<\/style>/gi, '').replace(/<script[^]*?<\/script>/gi, '').replace(/<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi, (_, end, tag, more) => (/^(?:table|thead|tbody|tfoot|tr|th|td|caption|b|i|em|strong|br|p|div|sup|sub|center)$/i.test(tag) ? `<${end}${tag.toLowerCase()}${end ? '' : [...more.matchAll(/\b(colspan|rowspan)="?(\d+)"?/gi)].map((m) => ` ${m[1]}="${m[2]}"`).join('')}>` : ''));

function html(cells, ran, { title, note = '' }) {
  const by = new Map((ran?.cells || []).map((c) => [c.n, c.outputs]));
  const show = (o) => (o.type === 'stream' ? `<pre>${esc(bare(o.text))}</pre>` : o.data['image/png'] ? `<img alt="Chart" src="data:image/png;base64,${o.data['image/png']}">` : o.data['text/html'] ? safeTable(o.data['text/html']) : `<pre>${esc(o.data['text/plain'] || '')}</pre>`);
  const body = cells.map((c) => (c.kind === 'text' ? markdown(c.text) : `<details><summary>${esc(c.shows ? `Code: ${c.shows}` : 'Code')}</summary><pre>${esc(c.text)}</pre></details>${by.get(c.n)?.length ? `<div class="out">${by.get(c.n).map(show).join('\n')}</div>` : ''}`)).join('\n');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>${CSS}</style><body>${body}${note ? `<footer>${esc(note)}</footer>` : ''}</body></html>`;
}

/** What the cells said, short, for the model and for the critic. */
function told(ran, most = 9000) {
  const each = (ran?.cells || []).map((c) => ({ n: c.n, text: c.outputs.map((o) => (o.type === 'stream' ? o.text : o.data['image/png'] ? '[a chart]' : o.data['text/plain'] || '')).join('\n').trim() })).filter((c) => c.text);
  const share = Math.max(500, Math.floor(most / Math.max(1, each.length)));
  return each.map((c) => `[cell ${c.n}]\n${bare(c.text.length > share ? `${c.text.slice(0, share * 0.7)}\n…\n${c.text.slice(-share * 0.3)}` : c.text)}`).join('\n');
}

module.exports = { split, styled, ipynb, rmd, plainR, html, markdown, told, codeOf, wordsOf, esc };
