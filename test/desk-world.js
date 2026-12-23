'use strict';
// A pretend desk with three monitors for desk.test.js: a small laptop on the left, the main one in the
// middle and an upright one on the right, with a few programs open.
const { Apps, findWindow } = require('../src/main/apps');
const { plan } = require('../src/main/local');
const { opening } = require('../src/main/desk/opening');
const { understand } = require('../src/main/desk/phrases');

const APPS = ['Google Chrome', 'Microsoft Edge', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'Spotify', 'Notepad', 'Paint', 'Calculator', 'Discord', 'Slack', 'Steam', 'File Explorer', 'Visual Studio Code', 'Settings', 'Zoom', 'OneNote'];
const OPEN = [[1, 'Trip to Rome - Google Chrome', 'chrome'], [2, 'Report - Word', 'winword'], [3, 'Budget - Excel', 'excel'], [4, 'Spotify Premium', 'spotify'], [5, 'general - Discord', 'discord']];

function world({ names = [], moved = false, undoable = true } = {}) {
  const list = APPS.map((name) => ({ name, id: name })), apps = new Apps({});
  apps.list = list;
  const windows = OPEN.map(([id, title, exe], i) => ({ id, title, exe, front: !i, minimized: false }));
  const env = {
    findApp: (n) => apps.find(n, 80), findWindow: (n, exact) => findWindow(windows, n, exact), browsing: () => true, hasBrowser: (k) => k === 'chrome' || k === 'edge',
    inked: () => false, apps: () => list, windows: () => windows, front: () => windows[0], tabs: () => ['Trip to Rome'], last: () => null,
  };
  const c = { ...env, names, moved, undoable, opening: (t) => opening(t, env, plan) };
  return { c, env, windows, understand: (t) => understand(t, c) };
}

const ref = (r) => (r ? ` @${r.by === 'number' ? r.n : r.by === 'name' ? r.name : r.by}` : '');
const what = (w) => (w.here ? 'this' : w.open ? w.open.query || w.name : w.name || 'other').toLowerCase();
/** What was understood, in short words as in desk-sentences.js. */
function told(r) {
  if (!r) return '';
  if (r.act === 'put') return r.things.map((t) => `${t.open ? 'open' : 'put'} ${what(t)}${t.spot ? ` ${t.spot}` : ''}${ref(t.to)}`).join('; ');
  if (r.act === 'split' || r.act === 'swap') return `${r.act} ${r.things.map(what).join('|')}${ref(r.to)}`.trim().replace(/ +/, ' ');
  if (r.act === 'size') return `size ${r.way} ${what(r.what)}`;
  if (r.act === 'whereis') return `whereis ${what(r.what)}`;
  if (r.act === 'name') return `name ${r.name}${ref(r.to)}`;
  if (r.act === 'tabside') return `tabside ${r.a}|${r.b ?? ''}`;
  if (r.act === 'tabs') return `tabs ${r.how}${r.name ? ` ${r.name}` : ''}`;
  if (r.act === 'tabgo') return `tabgo ${r.name}`;
  return `${r.act}${r.name ? ` ${r.name}` : ''}${ref(r.to)}`;
}

module.exports = { world, told, what };
