'use strict';
// A board as a file of its own: a web page that plays by itself, and pages to print.
// Everything is inside the file, and it may load nothing, so it looks and behaves the
// same without a connection. What the model wrote only ever gets in as text or as a drawing.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
/** Code and looks without the lines that are only there for people who read the project: a saved page has no use for them. */
const lean = (code) => code.replace(/^[ \t]*(?:\/\/.*|\/\*[\s\S]*?\*\/[ \t]*)\r?\n/gm, '');
const safe = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** For inside a script element: nothing in it can end the element. A hologram is a drawing there, so its model stays here. */
const json = (v) => JSON.stringify(v, (k, x) => (k === 'holo' ? undefined : x)).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const MORE = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2C60-2C7F,U+A720-A7FF';
/** @param font a woff2 in base64, or two: the second has the rarer letters */
const face = (font) => [].concat(font || []).map((data, i) => `@font-face{font-family:Onest;src:url(data:font/woff2;base64,${data}) format('woff2');font-weight:100 900${i ? `;unicode-range:${MORE}` : ''}}`).join('');
const hashOf = (s) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;

/** The same code that plays it on the board, without its imports. What is not talked about needs no player. */
const player = (talks) => ['canvas-scene.js', 'canvas-motion.js', ...(talks ? ['canvas-player.js'] : []), 'canvas-page.js'].map((f) => {
  const code = lean(read('renderer', f)), names = [...code.matchAll(/^export (?:class|function) (\w+)/gm)].map((m) => m[1]);
  return `(() => {\n${code.replace(/^import .*$/gm, '').replace(/^export /gm, '')}\nObject.assign(window, { ${names.join(', ')} });\n})();`;
}).join('\n');

/** The code that draws, so that handles can still be pulled in the file. */
function drawer() {
  const dir = path.join(__dirname), files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !/^(?:takeaway|sketch|phrases)\.js$/.test(f));
  const own = files.map((f) => [`./${f.slice(0, -3)}`, lean(fs.readFileSync(path.join(dir, f), 'utf8'))]);
  // What they take from the folder above comes along by itself: one that is missing would leave the page blank.
  const above = [...new Set(own.flatMap(([, code]) => [...code.matchAll(/require\('\.\.\/([\w-]+)'\)/g)].map((m) => m[1])))].filter((n) => n !== 'voice');
  const mods = [...own, ...above.map((n) => [`../${n}`, lean(read('main', `${n}.js`))]), ['../voice', 'exports.speakable = (s) => String(s);']];
  return `window.drawing = (() => { const made = {}, mods = {\n${mods.map(([n, code]) => `${JSON.stringify(n)}: (module, exports, require) => {${code}\n},`).join('\n')}\n};
const need = (n) => made[n] || (mods[n](made[n] = { exports: {} }, made[n].exports, (x) => need(x).exports), made[n]);
return { story: need('./story').exports, index: need('./index').exports }; })();`;
}

/**
 * @param board { title, talks, pages: [{ scene, svg, text, marks, cues, title }], source, dark, accent }
 * @param font see face()  @returns the page as a string
 */
function webPage({ title, talks, pages, source, dark, accent }, font) {
  const live = pages.some((p) => p.scene?.items?.some((it) => it.knob)); // only then is it worth the size
  const data = { talks: !!talks, dark: !!dark, accent, source: live ? source : '', pages: pages.map(({ scene, text, marks, cues, title: t, terms }) => ({ scene, text, marks, cues, title: t, terms })) };
  const alone = (s) => s.replaceAll('Drag a handle, or say a value.', 'Drag a handle.'); // Bob is not there to hear it
  const code = `${live ? `${alone(drawer())}\n` : ''}${player(talks)}`.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const style = `${face(font)}\n${lean(read('renderer', 'canvas-more.css'))}\n${lean(read('renderer', 'canvas-page.css'))}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashOf(`\n${code}\n`)}; style-src 'unsafe-inline'; img-src data:; font-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)}</title>
<style>${style}</style>
</head>
<body class="${dark ? 'dark' : ''}">
<main><h1>${safe(title)}</h1><div id="stage"></div><section id="talk"${talks ? '' : ' hidden'}></section></main>
<script type="application/json" id="data">${alone(json(data))}</script>
<script>
${code}
</script>
</body>
</html>
`;
}

/** For the printer: one picture on each page, with what is said under it. The drawings are made by us, so they go in as they are. */
function printPage({ title, pages }, font) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><title>${safe(title)}</title><style>${face(font)}
@page{margin:0}*{margin:0;box-sizing:border-box}body{font-family:Onest,'Segoe UI',sans-serif;color:#1c1d26;print-color-adjust:exact}
section{width:100vw;height:100vh;padding:34px 40px 30px;display:flex;flex-direction:column;justify-content:center;gap:18px;break-after:page;overflow:hidden}section:last-child{break-after:auto}
svg{flex:0 1 auto;min-height:0;width:100%;max-height:100%}p{flex:none;font-size:17px;line-height:1.45;font-weight:520;text-align:center;max-width:46em;margin:0 auto}small{flex:none;text-align:center;font-size:11px;color:#777a88}
</style></head><body>${pages.map((p, i) => `<section>${p.svg}${p.text ? `<p>${safe(p.text)}</p><small>${safe(title)} · ${i + 1} of ${pages.length}</small>` : ''}</section>`).join('')}</body></html>`;
}

module.exports = { webPage, printPage, face };
