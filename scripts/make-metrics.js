'use strict';
// Measures the letters of Bob's typeface once, so that diagrams can be laid out
// without a window. Run with `electron scripts/make-metrics.js` after changing the font.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const FONT = path.join(__dirname, '..', 'assets', 'nunito.woff2');
const OUT = path.join(__dirname, '..', 'src', 'main', 'drawing', 'metrics.js');
const WEIGHTS = [500, 700, 900];

const measure = async (data, weights) => {
  const face = new FontFace('Measured', `url(data:font/woff2;base64,${data})`, { weight: '200 1000' });
  document.fonts.add(await face.load());
  const ctx = document.createElement('canvas').getContext('2d');
  const width = (c, weight, other) => {
    ctx.font = `${weight} 1000px Measured, ${other}`;
    return ctx.measureText(c).width;
  };
  const chars = [];
  // The letters in the bundled font; others are estimated.
  const codes = [];
  for (const [from, to] of [[0x20, 0x7e], [0xa0, 0xff], [0x131, 0x131], [0x152, 0x153], [0x2010, 0x2044], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2191, 0x2193], [0x2212, 0x2212]]) for (let i = from; i <= to; i++) codes.push(i);
  for (const c of codes.map((i) => String.fromCharCode(i))) {
    if (/[\p{C}\p{M}]/u.test(c)) continue;
    // One that the font lacks takes the width of whatever stands in for it.
    if (width(c, 500, 'serif') === width(c, 500, 'monospace') && width(c, 500, 'serif') === width(c, 500, 'sans-serif')) chars.push(c);
  }
  return { chars: chars.join(''), widths: Object.fromEntries(weights.map((w) => [w, chars.map((c) => Math.round(width(c, w, 'serif')))])) };
};

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('about:blank');
  const { chars, widths } = await win.webContents.executeJavaScript(`(${measure})(${JSON.stringify(fs.readFileSync(FONT).toString('base64'))}, ${JSON.stringify(WEIGHTS)})`);
  const rows = Object.entries(widths).map(([w, list]) => `  ${w}: '${list.join(' ')}',`).join('\n');
  fs.writeFileSync(OUT, `'use strict';\n// Made by scripts/make-metrics.js: how wide each letter of Nunito is, in thousandths of its size.\nmodule.exports = {\n  chars: ${JSON.stringify(chars)},\n${rows}\n};\n`);
  console.log(`${[...chars].length} letters`);
  app.exit(0);
});
