'use strict';
// The addresses of tabs that are not in front. Windows tells the titles of all tabs of a
// window, but only the address of the one that shows, and going through them one by one
// would flash the user's pages past. The browser's own history has the address for each
// title. It lies in a file on this PC that is locked while the browser runs, so a copy of
// it is read and thrown away. Private windows are never in it, which is as it should be.
// This is a worker as well: such a file can be large.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const MOST_BYTES = 400e6;
const PROFILES = 4;
const plain = (t) => String(t).replace(/\s+/g, ' ').trim();
/** "(3) Inbox" and "• Inbox" are "Inbox". */
const bare = (t) => plain(t).replace(/^(?:\(\d+\+?\)|[•●*])\s*/, '').replace(/\s*\(\d[\d,.]*\)(?=\s|$)/g, '').toLowerCase();

const QUERY = {
  chrome: 'SELECT url, title FROM urls WHERE hidden = 0 AND title <> \'\' ORDER BY last_visit_time DESC LIMIT 60000',
  firefox: 'SELECT url, title FROM moz_places WHERE hidden = 0 AND title <> \'\' ORDER BY last_visit_date DESC LIMIT 60000',
};

// When a page was opened last, in the ms of JavaScript. Worked out by the database, as the numbers are too large for one here.
const WHEN = { chrome: 'last_visit_time / 1000 - 11644473600000', firefox: 'last_visit_date / 1000' };

/** Goes through one file of a browser. @returns { found: [title as asked, address], seen: [address as asked, whole address], visits: [address as asked, when] }, the newest of each */
function read(file, kind, titles, urls, dir) {
  const { DatabaseSync } = require('node:sqlite');
  if (fs.statSync(file).size > MOST_BYTES) return { found: [], seen: [], visits: [] };
  const copy = path.join(dir, `${kind}-${path.basename(path.dirname(file)).replace(/\W+/g, '')}.db`);
  fs.copyFileSync(file, copy);
  if (fs.existsSync(`${file}-wal`)) fs.copyFileSync(`${file}-wal`, `${copy}-wal`);
  const db = new DatabaseSync(copy);
  try {
    const exact = new Map(titles.map((t) => [plain(t), t])), near = new Map(titles.map((t) => [bare(t), t]));
    const found = new Map(), almost = new Map();
    for (const row of db.prepare(QUERY[kind]).iterate()) {
      const t = exact.get(plain(row.title)), n = near.get(bare(row.title));
      if (t !== undefined && !found.has(t)) found.set(t, row.url);
      else if (n !== undefined && !almost.has(n)) almost.set(n, row.url);
      if (found.size === titles.length) break;
    }
    for (const [t, url] of almost) if (!found.has(t)) found.set(t, url);
    // An address that shows without its "https://" is looked up as well: what is not here may be a private page.
    const has = db.prepare(`SELECT url, ${WHEN[kind]} AS at FROM ${kind === 'chrome' ? 'urls' : 'moz_places'} WHERE url IN (?, ?, ?, ?) ORDER BY at DESC LIMIT 1`);
    const rows = urls.map((u) => [u, has.get(...forms(u))]).filter(([, row]) => row?.url);
    return { found: [...found], seen: rows.map(([u, row]) => [u, row.url]), visits: rows.map(([u, row]) => [u, Number(row.at) || 0]) };
  } finally {
    db.close();
  }
}
/** What the bar shows as "example.com/a" can be any of these. */
function forms(url) {
  const rest = url.replace(/^https?:\/\//, '');
  const all = /^https?:/.test(url) ? [url] : [`https://${rest}`, `https://www.${rest}`, `http://${rest}`];
  if (!/[/?#]/.test(rest)) return [...all.map((u) => `${u}/`), url, url].slice(0, 4).concat(['', '', '']).slice(0, 4);
  return [...all, '', '', ''].slice(0, 4);
}

function work({ files, titles, urls, visits: all = false }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tabs-')), found = new Map(), seen = new Map(), visits = new Map(), by = {};
  try {
    for (const { file, kind, profile } of files) {
      const left = titles.filter((t) => !found.has(t)), rest = all ? urls : urls.filter((u) => !seen.has(u));
      if (!left.length && !rest.length) break;
      try {
        const r = read(file, kind, left, rest, dir);
        for (const [t, url] of r.found) found.set(t, url);
        for (const [u, url] of r.seen) if (!seen.has(u)) seen.set(u, url);
        for (const [u, at] of r.visits) visits.set(u, Math.max(at, visits.get(u) || 0));
        by[profile] = r.found.length + r.seen.length;
        by.read = (by.read || 0) + 1;
      } catch {} // held by the browser, or of another make: then it is not known
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  const { read: files_, ...counts } = by;
  return { found: [...found], seen: [...seen], visits: [...visits], profile: Object.keys(counts).sort((a, b) => counts[b] - counts[a]).find((p) => counts[p]) || '', read: files_ || 0 };
}

if (!isMainThread && workerData?.bobTabs) parentPort.postMessage(work(workerData.bobTabs));

// Those that Bob does not start himself. Opera keeps all it knows in one folder, and of late in "Default" inside of it.
const OTHERS = {
  opera: (env) => ['Opera Stable', 'Opera GX Stable'].map((d) => path.join(env.APPDATA || '', 'Opera Software', d)),
  arc: (env) => [path.join(env.LOCALAPPDATA || '', 'Packages', 'TheBrowserCompany.Arc_ttt1ap7aakyb4', 'LocalCache', 'Local', 'Arc', 'User Data')],
};

/** Where a browser keeps its history: the profile that was used last first. */
function filesOf(key, env = process.env) {
  const { BROWSERS, lastProfile } = require('../browsers');
  if (key === 'firefox') {
    const root = path.join(env.APPDATA || '', 'Mozilla', 'Firefox', 'Profiles');
    const at = (d) => fs.statSync(path.join(root, d, 'places.sqlite'), { throwIfNoEntry: false })?.mtimeMs || 0;
    try {
      return fs.readdirSync(root).filter(at).sort((a, b) => at(b) - at(a)).slice(0, PROFILES).map((profile) => ({ profile, kind: 'firefox', file: path.join(root, profile, 'places.sqlite') }));
    } catch {
      return [];
    }
  }
  if (Object.hasOwn(OTHERS, key)) {
    const file = (dir, profile) => ({ profile, kind: 'chrome', file: path.join(dir, profile, 'History') });
    return OTHERS[key](env).flatMap((dir) => [lastProfile(dir), 'Default', 'Profile 1', ''].filter((p, i, all) => p !== null && all.indexOf(p) === i).map((p) => file(dir, p)))
      .filter((f) => fs.existsSync(f.file)).slice(0, PROFILES);
  }
  const data = BROWSERS[key]?.data && path.join(env.LOCALAPPDATA || '', BROWSERS[key].data);
  if (!data) return [];
  let known = [];
  try {
    known = Object.keys(JSON.parse(fs.readFileSync(path.join(data, 'Local State'), 'utf8')).profile?.info_cache || {});
  } catch {}
  return [...new Set([lastProfile(data), 'Default', ...known])].filter((p) => p && fs.existsSync(path.join(data, p, 'History'))).slice(0, PROFILES).map((profile) => ({ profile, kind: 'chrome', file: path.join(data, profile, 'History') }));
}

/**
 * @param ask { files, titles, urls, visits }: `urls` are asked whether they are in it, with `visits` in every file, to know when they were opened last
 * @returns { found: Map title → address, seen: Map address → whole address, visits: Map address → when, profile, read: how many files could be read }
 */
function lookUp(ask, { ms = 5000 } = {}) {
  const none = { found: new Map(), seen: new Map(), visits: new Map(), profile: '', read: 0 };
  if (!ask.files.length || !(ask.titles.length + ask.urls.length)) return Promise.resolve(none);
  return new Promise((resolve) => {
    const worker = new Worker(__filename, { workerData: { bobTabs: ask } });
    const end = (r) => (clearTimeout(timer), resolve(r), worker.terminate());
    const timer = setTimeout(() => end(none), ms);
    worker.once('message', (r) => end({ ...r, found: new Map(r.found), seen: new Map(r.seen), visits: new Map(r.visits) }));
    worker.once('error', (e) => (console.error('Addresses of tabs:', e.message), end(none)));
  });
}

module.exports = { lookUp, filesOf, work, bare, forms };
