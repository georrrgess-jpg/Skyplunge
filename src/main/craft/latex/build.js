'use strict';
// Makes the PDF with the TeX of the user, if there is one. Never with shell escape, never with a latexmkrc, and new packages
// are only fetched, by MiKTeX itself, when the user has said yes to that: a document may only use the files that lie beside it.
const fs = require('fs');
const path = require('path');
const { matching, onPath } = require('../find');

const isWin = process.platform === 'win32';
const BIN = isWin ? ['%LocalAppData%\\Programs\\MiKTeX\\miktex\\bin\\x64', '%ProgramFiles%\\MiKTeX\\miktex\\bin\\x64', 'C:\\texlive\\20*\\bin\\windows', 'C:\\texlive\\20*\\bin\\win32', '%AppData%\\TinyTeX\\bin\\windows'] : [];
const TECTONIC = isWin ? ['%LocalAppData%\\Programs\\tectonic\\tectonic.exe', '%UserProfile%\\scoop\\shims\\tectonic.exe', '%UserProfile%\\.cargo\\bin\\tectonic.exe'] : [];
const one = (name) => (isWin ? BIN.flatMap((d) => matching(`${d}\\${name}.exe`))[0] : '') || onPath(name) || '';
const mend = (text) => Object.assign(new Error(text), { mend: true });

/** @returns { kind: 'tex' | 'tectonic', pdflatex, xelatex, bibtex, biber, pdftoppm, miktex } or null */
function engine() {
  const pdflatex = one('pdflatex');
  if (pdflatex) return { kind: 'tex', pdflatex, xelatex: one('xelatex'), bibtex: one('bibtex'), biber: one('biber'), pdftoppm: one('pdftoppm'), miktex: /miktex/i.test(pdflatex) };
  const tectonic = TECTONIC.flatMap(matching)[0] || onPath('tectonic');
  return tectonic ? { kind: 'tectonic', tectonic, pdftoppm: one('pdftoppm') } : null;
}

/** The log of TeX in words that help: what is wrong, where, and with which line. */
function read(log, texts = {}) {
  const flat = log.replace(/\r\n/g, '\n'), errors = [], warnings = [];
  for (const m of flat.matchAll(/^(?:(?:\.\/)?([\w./-]+\.\w+):(\d+): |! )(.*(?:\n(?!l\.\d|\s*$).{1,120}){0,2})/gm)) {
    const after = flat.slice(m.index, m.index + 1200), at = /^l\.(\d+) (.*)/m.exec(after), line = Number(m[2] || at?.[1] || 0), text = m[3].replace(/\n\s*/g, ' ').replace(/^LaTeX Error: /, '').replace(/See the .* manual.*$/, '').trim(), own = texts[m[1] || 'main.tex']?.split('\n')[line - 1]?.trim() || at?.[2] || '';
    if (/^(?:Emergency stop|==> Fatal error|\s*$)/.test(text)) continue;
    errors.push(`${line ? `${m[1] && m[1] !== 'main.tex' ? `${m[1]}, ` : ''}line ${line}: ` : ''}${text.slice(0, 240)}${own ? `\n    ${own.slice(0, 160)}` : ''}`);
  }
  for (const m of flat.matchAll(/^Overfull \\hbox \(([\d.]+)pt too wide\) (?:in paragraph|in alignment|detected)?[^\n]*?(?:at lines? (\d+)(?:--(\d+))?)?/gm)) if (Number(m[1]) > 8) warnings.push({ kind: 'wide', by: Number(m[1]), line: Number(m[2] || /at lines? (\d+)/.exec(flat.slice(m.index, m.index + 200))?.[1] || 0) });
  for (const m of flat.matchAll(/^Overfull \\vbox \(([\d.]+)pt too high\)/gm)) if (Number(m[1]) > 8) warnings.push({ kind: 'high', by: Number(m[1]), line: 0 });
  for (const m of flat.matchAll(/(?:Reference|Citation) [`'“]([^'”]+)['”][^]{0,40}?undefined/g)) warnings.push({ kind: 'lost', what: m[1] });
  return { errors: [...new Set(errors)], warnings, missing: [...new Set([...flat.matchAll(/File [`'“]([\w.-]+\.(?:sty|cls|def|tfm|fd))['”] not found/g)].map((m) => m[1]))], pages: Number(/Output written on [^(]*\((\d+) pages?/.exec(flat.replace(/\n/g, ''))?.[1] || 0) };
}

/**
 * @param o { dir with main.tex in it, tool: of engine(), look: of ./project.js, run, step, fetching() => whether MiKTeX may get what it lacks }
 * @returns { pdf, pages, warnings }
 */
async function pdf({ dir, tool, look, run, step = () => {}, fetching = async () => false }) {
  const env = { openin_any: 'p', openout_any: 'p', shell_escape: 'f', max_print_line: '1000', TEXMFHOME: path.join(dir, '.none'), LC_ALL: 'C' }, out = path.join(dir, 'main.pdf');
  if (tool.kind === 'tectonic') {
    step('Making the PDF');
    const r = await run(tool.tectonic, ['-X', 'compile', '--untrusted', '--keep-logs', '--outdir', dir, 'main.tex'], { cwd: dir, ms: 300000, env });
    const log = fs.existsSync(path.join(dir, 'main.log')) ? fs.readFileSync(path.join(dir, 'main.log'), 'latin1') : r.err, got = read(log, look.files);
    if (r.code || !fs.existsSync(out)) throw mend(`TeX could not finish:\n${(got.errors.length ? got.errors.slice(0, 5) : [r.err.trim().split('\n').slice(-5).join('\n')]).join('\n')}`);
    return { pdf: out, ...got };
  }
  const xe = /\\usepackage(?:\[[^\]]*\])?\{[^}]*\b(?:fontspec|unicode-math|polyglossia)\b/.test(look.whole), tex = xe ? tool.xelatex : tool.pdflatex;
  if (!tex) throw mend('There is no XeLaTeX here. Do without fontspec and unicode-math.');
  // A fresh MiKTeX brings the basics only and is meant to get the rest as it is needed.
  let fetch = false;
  const args = () => ['-interaction=nonstopmode', '-file-line-error', '-no-shell-escape', ...(tool.miktex ? [fetch ? '-enable-installer' : '-disable-installer'] : []), 'main.tex'];
  const once = async () => {
    const r = await run(tex, args(), { cwd: dir, ms: fetch ? 900000 : 180000, env }).catch((e) => { throw e.late ? mend('TeX did not come to an end. Look for a loop, or an \\end that is missing.') : e; });
    return { ...read(fs.existsSync(path.join(dir, 'main.log')) ? fs.readFileSync(path.join(dir, 'main.log'), 'latin1') : r.out, look.files), code: r.code };
  };
  const failed = (got) => {
    const sty = got.missing.filter((f) => /\.(?:sty|cls)$/.test(f));
    if (sty.length) return Object.assign(mend(`${sty.join(', ')} is not installed in their TeX. Do without it.`), { lacks: sty });
    return mend(`TeX found mistakes:\n${got.errors.slice(0, 6).join('\n')}`);
  };
  step('Making the PDF');
  let got = await once();
  if (tool.miktex && got.missing.length && (await fetching())) {
    fetch = true;
    step('MiKTeX is getting the packages it needs');
    got = await once();
  }
  if (got.errors.length || got.missing.some((f) => /\.(?:sty|cls)$/.test(f)) || !fs.existsSync(out)) throw failed(got);
  if (look.entries.length && look.cites.length) {
    const biber = look.packages.includes('biblatex') && !/backend\s*=\s*bibtex/.test(look.whole), prog = biber ? tool.biber : tool.bibtex;
    if (!prog) throw mend(`${biber ? 'Biber' : 'BibTeX'} is not here. Use ${biber ? 'natbib with \\bibliographystyle and \\bibliography' : 'biblatex'}.`);
    step('Setting the sources');
    const r = await run(prog, ['main'], { cwd: dir, ms: 120000, env }), told = `${r.out}\n${r.err}`, wrong = [...told.matchAll(/^(?:ERROR - (.*)|(I couldn't open.*|.*---line \d+ of file.*|I was expecting.*))$/gm)].map((m) => (m[1] || m[2]).trim());
    if (wrong.length || r.code > 1) throw mend(`The list of sources has mistakes:\n${wrong.slice(0, 5).join('\n') || told.trim().slice(-600)}`);
  }
  for (let i = 0; i < 3; i++) {
    const log = fs.readFileSync(path.join(dir, 'main.log'), 'latin1');
    if (i && !/Rerun to get|Rerun LaTeX|rerun LaTeX|Label\(s\) may have changed|Please \(?re\)?run/i.test(log)) break;
    got = await once();
    if (got.errors.length) throw failed(got);
  }
  return { pdf: out, ...got };
}

/**
 * Pictures of the pages: one or two as they are, more of them side by side on sheets that TeX itself puts together.
 * @param o { pdf, pages, wide: they are slides, tool, run, dir, render(file, page, dpi) => png file, when no pdftoppm is there }
 */
async function pictures({ pdf: file, pages, wide, tool, run, dir, render = null }) {
  const into = path.join(dir, '.look');
  fs.mkdirSync(into, { recursive: true });
  let from = file, count = Math.min(2, pages), dpi = wide ? 170 : 110;
  if (pages > 2 && tool.kind === 'tex') {
    const [across, down] = wide ? [2, 4] : [2, 2], sheet = path.join(into, 'sheet.tex');
    fs.copyFileSync(file, path.join(into, 'in.pdf'));
    fs.writeFileSync(sheet, `\\documentclass{article}\\usepackage[paperwidth=${wide ? 32 : 42}cm,paperheight=${wide ? 38 : 58}cm,margin=0cm]{geometry}\\usepackage{pdfpages}\\begin{document}\\includepdf[pages=1-${Math.min(pages, across * down * 2)},nup=${across}x${down},frame=true,delta=4mm 4mm]{in.pdf}\\end{document}`);
    await run(tool.pdflatex, ['-interaction=nonstopmode', '-no-shell-escape', ...(tool.miktex ? ['-disable-installer'] : []), 'sheet.tex'], { cwd: into, ms: 60000 }).catch(() => {});
    if (fs.existsSync(path.join(into, 'sheet.pdf'))) (from = path.join(into, 'sheet.pdf')), (count = Math.min(2, Math.ceil(pages / (across * down)))), (dpi = 96);
  }
  const out = [];
  for (let n = 1; n <= count; n++) {
    const base = path.join(into, `page${n}`);
    if (tool.pdftoppm) await run(tool.pdftoppm, ['-png', '-r', String(dpi), '-f', String(n), '-l', String(n), '-singlefile', from, base], { cwd: into, ms: 60000 }).catch(() => {});
    if (!fs.existsSync(`${base}.png`) && render) await render(from, n, dpi).then((png) => fs.writeFileSync(`${base}.png`, png)).catch(() => {});
    if (fs.existsSync(`${base}.png`)) out.push(`${base}.png`);
  }
  return out;
}

module.exports = { engine, pdf, pictures, read };
