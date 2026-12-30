'use strict';
const { readFile } = require('node:fs/promises');
const { dirname, join } = require('node:path');

// Resolve independent, local styles at once. Do not change the CSP,
// cascade order, script loading or the paths of unrelated pages.
const kept = new Map(); // an installed Bob does not change while he runs, so the second time nothing is read
module.exports = async (file) => {
  const installed = /\.asar[\\/]/.test(file);
  const page = (installed && kept.get(file)) || (await whole(file));
  if (installed) kept.set(file, page);
  return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
};
async function whole(file) {
  const links = /<link rel="stylesheet" href="((?:home\/)?[\w-]+\.css)">/g;
  const html = await readFile(file, 'utf8');
  const styles = await Promise.all([...html.matchAll(links)].map(async ([tag, name]) => {
    const css = await readFile(join(dirname(file), name), 'utf8');
    if (/<\/style\b/i.test(css)) return tag;
    // An imported sheet with paths relative to a subfolder keeps its own URL.
    if (name.includes('/') && /(?:url\(\s*|@import\s+)['"]?(?!['"]|\/|\.\.\/|data:|#)/i.test(css)) return tag;
    return '<style>' + css + '</style>';
  }));
  let index = 0;
  return html.replace(links, () => styles[index++]);
}
