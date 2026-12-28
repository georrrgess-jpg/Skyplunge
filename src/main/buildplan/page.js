'use strict';
// A build plan on paper: what it will be, what to buy, how to saw it, and each step with a drawing. Two steps stand next to
// each other, and nothing is torn apart by the end of a page. It is printed and saved the way worksheets are, see ../sheets/paper.js.
const fs = require('fs');
const path = require('path');
const { picture, board, esc } = require('./draw');
const { lines } = require('./words');

const asset = (name) => fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', name)).toString('base64');
const CSS = `
*{box-sizing:border-box}html{print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0;font:400 10.5pt/1.45 Onest,'Segoe UI',sans-serif;color:#23262d}
h1{margin:0;font-size:27pt;font-weight:700;letter-spacing:-.03em;line-height:1.1}h2{margin:22pt 0 8pt;font-size:14pt;font-weight:680;letter-spacing:-.015em;break-after:avoid}
p{margin:0 0 6pt}.sub{color:#5d6678;font-size:11pt}.big{text-align:center;margin:10pt 0 2pt}.big svg{width:100%;max-height:330pt}
table{width:100%;border-collapse:collapse}th{padding:0 8pt 4pt 0;font-size:8.5pt;font-weight:600;color:#5d6678;text-align:left}td{padding:4.5pt 8pt 4.5pt 0;border-top:.6pt solid #dcdee3;vertical-align:top}tr{break-inside:avoid}td.n,th.n{text-align:right}
.letter{display:inline-block;width:16pt;height:16pt;border:.9pt solid #23262d;border-radius:50%;text-align:center;font-size:8.5pt;font-weight:650;line-height:14.6pt}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 22pt}ul{margin:0;padding:0;list-style:none}li{position:relative;padding:0 0 5pt 17pt;break-inside:avoid}li::before{content:'';position:absolute;left:0;top:2.6pt;width:8pt;height:8pt;border:.9pt solid #7b8190;border-radius:2pt}ul.say li::before{top:5.6pt;width:4pt;height:4pt;border:0;border-radius:50%;background:#e0962a}
.board{margin:0 0 10pt;break-inside:avoid}.board p{margin:0 0 3pt;font-size:9.5pt}.board svg{display:block}
.steps{display:grid;grid-template-columns:1fr 1fr;gap:16pt 22pt}.step{break-inside:avoid}.step svg{width:100%;border:.6pt solid #dcdee3;border-radius:6pt}.step h3{margin:7pt 0 2pt;font-size:11.5pt;font-weight:680}.step h3 b{display:inline-block;min-width:15pt;color:#b36d0c}.step p{font-size:10pt;margin:0 0 3pt}.step .how{color:#5d6678;font-size:9pt}
.next{break-before:page}.next h2{margin-top:0}`;

const amount = (h) => /each/.test(h.unit) ? `${h.name}, ${h.n} ${h.unit}` : `${h.n > 1 || h.unit ? `${h.n} ` : ''}${h.unit ? `${h.unit} of ` : h.n > 1 ? '× ' : ''}${h.unit === 'bottle' ? h.name.toLowerCase() : h.name}`;

/** @param plan see bench.js  @param o { fonts: false for a test }  @returns the page as HTML */
function page(plan, { fonts = true } = {}) {
  const { u } = plan, long = Math.max(1, ...plan.buy.map((b) => b.size[0])), face = fonts ? `@font-face{font-family:Onest;src:url(data:font/woff2;base64,${asset('onest.woff2')}) format('woff2');font-weight:100 900}` : '';
  const same = [];
  for (const b of plan.buy) { const key = JSON.stringify([b.name, b.size, b.placed]), was = same.find((s) => s.key === key); was ? was.n++ : same.push({ key, b, n: 1 }); }
  const html = `
<h1>${esc(plan.title)}</h1><p class="sub">${esc(u.size(plan.size.map((v) => u.round(v))))} (wide × high × deep), ${esc(plan.wood.name)}. ${esc(plan.about)}</p>
<div class="big">${picture(plan, { dims: true, width: 640, height: 430 })}</div>
<h2>Pieces</h2><table><tr><th></th><th>Piece</th><th class="n">How many</th><th>Length × width × thickness</th><th></th></tr>${plan.pieces.map((p) => `<tr><td><span class="letter">${esc(p.letter)}</span></td><td>${esc(p.name)}</td><td class="n">${p.n}</td><td>${esc([p.l, p.w, p.t].map((v) => u.len(v)).join(' × '))}</td><td class="sub">${esc(p.note)}</td></tr>`).join('')}</table>
<div class="next two"><div><h2>To buy</h2><ul>${plan.buy.length ? same.map(({ b, n }) => `<li>${n > 1 ? `${n} × ` : ''}${esc(lines.board(b, u))}</li>`).join('') : ''}${plan.hardware.map((h) => `<li>${esc(amount(h))}</li>`).join('')}</ul></div>
<div><h2>Tools</h2><ul>${plan.tools.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><h2>Safety</h2><ul class="say">${[...plan.safety, ...plan.notes].map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div></div>
<h2>How to saw it</h2><p class="sub">${esc(lines.waste(plan))}</p>
${same.map(({ b, n }) => `<div class="board"><p>${n > 1 ? `<b>${n} ×</b> ` : ''}${esc(lines.board(b, u))}</p>${board(b, plan, { long, width: 640 })}</div>`).join('')}
<div class="next"><h2>Step by step</h2><div class="steps">${plan.steps.map((s, i) => `<div class="step">${picture(plan, { upTo: i, width: 330, height: 212 })}<h3><b>${s.n}</b>${esc(s.title)}</h3><p>${esc(s.text)}</p><p class="how">${esc(lines.joint(plan, i))}</p></div>`).join('')}</div></div>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:"><title>${esc(plan.title)}</title><style>${face}${CSS}</style>${html}</html>`;
}

module.exports = { page, amount };
