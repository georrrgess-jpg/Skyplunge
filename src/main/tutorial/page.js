'use strict';
// A tutorial as one page that needs nothing else: the pictures are in it, it follows the light or dark of the reader,
// and prints well. All that came from the screen or was typed goes in as text; there is no script in it at all.
const esc = (s) => String(s ?? '').replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);
const pc = (n) => `${(Math.max(0, Math.min(1, Number(n) || 0)) * 100).toFixed(2)}%`;

const CSS = `:root{color-scheme:light dark;--ink:#f4f2ee;--sheet:#fff;--text:#1b1c20;--soft:#5c5f67;--line:rgba(20,21,26,.1);--glow:rgba(255,176,32,.2)}
@media(prefers-color-scheme:dark){:root{--ink:#0c0d11;--sheet:#15161c;--text:#f6f5f2;--soft:#a4a8b4;--line:rgba(255,255,255,.1);--glow:rgba(255,106,77,.13)}}
*{box-sizing:border-box;margin:0}
body{font:17px/1.55 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;color:var(--text);background:radial-gradient(900px 420px at 50% -120px,var(--glow),transparent),var(--ink);padding:72px 24px 96px}
main{max-width:920px;margin:0 auto}
header{margin-bottom:56px}
header p{color:var(--soft);margin-top:14px;max-width:62ch;font-size:19px}
h1{font-size:clamp(32px,5vw,50px);line-height:1.1;letter-spacing:-.025em;font-weight:680;text-wrap:balance}
.meta{font-size:14px;margin-top:18px}
ol{list-style:none;padding:0;counter-reset:n}
li{counter-increment:n;margin-bottom:60px;break-inside:avoid}
.say{display:grid;grid-template-columns:42px 1fr;gap:16px;align-items:start;margin-bottom:18px}
.say::before{content:counter(n);width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:700;color:#17090f;background:linear-gradient(135deg,#ffb020,#ff8a3a);print-color-adjust:exact;-webkit-print-color-adjust:exact}
h2{font-size:23px;line-height:1.3;font-weight:640;letter-spacing:-.012em;padding-top:5px;overflow-wrap:anywhere}
.say p{color:var(--soft);margin-top:5px;overflow-wrap:anywhere}
.shot{position:relative;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:var(--sheet);box-shadow:0 24px 60px -30px rgba(0,0,0,.45)}
.shot img{display:block;width:100%;height:auto}
.box{position:absolute;border-radius:7px;outline:3px solid #ff6a4d;outline-offset:4px;box-shadow:0 0 0 200vmax rgba(8,9,13,.17);print-color-adjust:exact;-webkit-print-color-adjust:exact}
.spot{position:absolute;width:52px;height:52px;margin:-26px;border-radius:50%;border:3px solid #ff6a4d;box-shadow:0 0 0 200vmax rgba(8,9,13,.14)}
.hand{position:absolute;width:26px;height:30px;margin:-2px 0 0 -3px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
footer{color:var(--soft);font-size:14px;border-top:1px solid var(--line);padding-top:22px}
li.end{counter-increment:none}.end .say{display:block}.end .say::before{content:none}
@media print{body{background:#fff;color:#111;padding:0}header{margin-bottom:30px}li{margin-bottom:26px}.shot{box-shadow:none;max-width:158mm}}`;

/** @param t the tutorial  @param pictures the picture of each step as a data address, or ''  */
function page(t, pictures) {
  const n = t.steps.filter((s) => !s.end).length;
  const step = (s, i) => {
    const said = s.say && s.say.replace(/[.!?]+$/, '') !== s.title.replace(/[.!?]+$/, '') ? `<p>${esc(s.say)}</p>` : '';
    const src = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(pictures[i] || '') ? pictures[i] : '', { box: b, spot: p } = s;
    const mark = b ? `<i class="box" style="left:${pc(b.x)};top:${pc(b.y)};width:${pc(b.w)};height:${pc(b.h)}"></i>` : p ? `<i class="spot" style="left:${pc(p.x)};top:${pc(p.y)}"></i>` : '';
    const hand = p ? `<svg class="hand" style="left:${pc(p.x)};top:${pc(p.y)}" viewBox="0 0 26 30" aria-hidden="true"><path d="M3 2l18 14.500-8.400 1.100 4.800 8.700-3.900 2-4.700-8.800L3 25z" fill="#fff" stroke="#17181d" stroke-width="1.800" stroke-linejoin="round"/></svg>` : '';
    return `<li${s.end ? ' class="end"' : ''}><div class="say"><div><h2>${esc(s.title)}</h2>${said}</div></div>${src ? `<div class="shot"><img src="${src}" alt="${esc(`The screen for: ${s.title}`)}">${mark}${hand}</div>` : ''}</li>`;
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${esc(t.title)}</title><style>${CSS}</style></head>
<body><main><header><h1>${esc(t.title)}</h1>${t.intro ? `<p>${esc(t.intro)}</p>` : ''}<p class="meta">${n} ${n === 1 ? 'step' : 'steps'}</p></header>
<ol>${t.steps.map(step).join('\n')}</ol><footer>Made with Bob</footer></main></body></html>`;
}

module.exports = { page, esc };
