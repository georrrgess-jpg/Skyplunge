'use strict';
// Synthetic indexes, projects and review cards only. No outside files or model calls.
const own = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { EventEmitter } = require('node:events');
const { Index } = require('../src/main/library/index');
const { Library } = require('../src/main/library/library');
const { build, research } = require('../src/main/map/sources');
const { snapshot } = require('../src/main/map/worker');
const { Disk } = require('../src/main/undo/disk');
const { Where } = require('../src/main/undo/where');
const { Journal } = require('../src/main/undo/journal');
const { Back } = require('../src/main/undo/back');

// GitHub's temp folder has a short name (RUNNER~1). A folder that somebody picks in Windows comes with its long one.
const home = fs.realpathSync.native(own.home);

function fixture(t) {
  const root = fs.mkdtempSync(path.join(home, 'map-')), dir = path.join(root, '.lib');
  const library = new Library({ dir, roots: () => [root] }), db = library.file, index = new Index(db);
  library.update = async () => true;
  t.after(() => { index.close(); library.close(); });
  function put(name, text) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    const stat = fs.statSync(file);
    index.put({ file, root, mtime: Math.round(stat.mtimeMs), size: stat.size }, { passages: [{ text }] });
    return file;
  }
  return { library, root, put, spec: { root, mode: 'folder', db, roots: library.roots() } };
}

const topics = ['Giants stadium soccer penalty', 'Lease rent tenant contract', 'Banana pancake honey recipe', 'Moon rocket orbit spacecraft'];
for (const n of [20, 300, 2000]) test(n + ' indexed files form four known topics with repeatable positions', async (t) => {
  const { put, spec } = fixture(t);
  for (let i = 0; i < n; i++) put('Item ' + i + '.md', topics[i % 4] + ' — common text from the library ' + i);
  const begin = performance.now();
  const result = await snapshot(spec, new AbortController().signal);
  const took = performance.now() - begin;
  t.diagnostic('Worker startup, SQLite read, clustering and transfer in ' + Math.round(took) + ' ms');
  assert.ok(took < 10000);
  assert.equal(result.dots.length, n);
  assert.equal(result.groups.length, 4);
  for (const g of result.groups) {
    assert.equal(g.ids.length, n / 4);
    assert.equal(new Set(g.ids.map((i) => Number(result.dots[i].title.match(/\d+/)[0]) % 4)).size, 1);
  }
  const { layout } = await import('../src/renderer/home/map-board.js');
  const compute = (r) => layout(r.groups, r.dots).points;
  const started = performance.now(), points = compute(result);
  t.diagnostic('Board layout in ' + (performance.now() - started).toFixed(2) + ' ms');
  assert.ok(points.every((p) => Number.isFinite(p.x + p.y)));
  assert.deepEqual(points, compute(build(spec)));
});

test('local signals, isolated items, full-text matches, excluded roots, note types and chapter divisions', (t) => {
  const { put, root, spec } = fixture(t);
  put('A.txt', 'Mercury [[Crater]] [[Missing]]');
  put('Crater.md', 'Alpine walk');
  put('C.pdf', 'Signature');
  put('D.pdf', 'Signature');
  put('E.txt', 'Sapphire');
  put('F.md', 'See https://example.test/path');
  put('G.txt', 'Link https://example.test/path');
  put('H.txt', 'Begin 2026-01-10');
  put('J.txt', 'End 2026-01-10');
  put('skip/empty.txt', 'Excluded');
  put('passwords.md', 'Unavailable');
  spec.roots.push({ dir: path.join(root, 'skip'), on: false });
  const { dots } = build(spec);
  const dot = (s) => dots.find((d) => d.title === s);
  assert.equal(dots.length, 9);
  assert.deepEqual(dot('E.txt').links, []);
  assert.equal(dot('C.pdf').copy, dot('D.pdf').id);
  assert.deepEqual(dot('A.txt').missing, ['Missing']);
  for (const [a, b] of [['A.txt', 'Crater.md'], ['F.md', 'G.txt'], ['H.txt', 'J.txt']]) assert.ok(dot(a).links.includes(dot(b).id));
  assert.equal(build({ ...spec, mode: 'notes' }).dots.length, 7);
  const file = put('Book.txt', 'Chapter One\nAn opening.\nChapter Two\nA conclusion.');
  assert.deepEqual(build({ ...spec, root: file, mode: 'chapters' }).dots.map((d) => d.title), ['Chapter One', 'Chapter Two']);
});

test('only explicit projects read source, resolving local imports without visiting dependencies or guessing ambiguous names', (t) => {
  const { spec, root } = fixture(t);
  for (const [name, text] of [['index.js', "import './lib/tree'; require('./absent')"], ['lib/tree.js', 'export const branch = 1;'],
    ['tree.js', 'export const value = 2;'], ['node_modules/module.js', 'X'], ['.private/hidden.py', 'Y'], ['credentials.js', 'Z']]) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  assert.equal(build(spec).dots.length, 0);
  const { dots } = build({ ...spec, mode: 'code' });
  assert.equal(dots.length, 3);
  assert.deepEqual(dots.find((d) => d.title === 'index.js').missing, ['./absent']);
  // index.js is where it starts, so nobody imports it; tree.js in the root is the one that only shares its name.
  assert.deepEqual(dots.filter((d) => d.unused).map((d) => d.place), ['tree.js']);
});

/** The map of a project from { path: text }: which files no import was found for, and what is missing where. */
function project(t, files) {
  const { spec, root } = fixture(t);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), text);
  }
  const { dots, groups } = build({ ...spec, mode: 'code' }), at = (d) => d.place.replaceAll('\\', '/');
  return { dots, groups, unused: dots.filter((d) => d.unused).map(at).sort(), missing: Object.fromEntries(dots.filter((d) => d.missing.length).map((d) => [at(d), d.missing])),
    linked: (a, b) => dots.find((d) => at(d) === a).links.includes(dots.find((d) => at(d) === b).id) };
}
test('files that are used are not called unused: JavaScript and TypeScript', (t) => {
  const got = project(t, {
    'package.json': '{"main":"lib/entry","scripts":{"make":"node tasks/make.js"},"dependencies":{"react":"1"}}',
    'index.html': '<script type="module" src="./src/page.js"></script><link href="src/look.css" rel="stylesheet">',
    'lib/entry.js': 'x', 'tasks/make.js': 'x', 'src/look.css': '@import "./parts/ink.css";', 'src/parts/ink.css': 'a{}',
    'src/page.js': "// far down\n" + 'const filler = 1;\n'.repeat(3000) + "import { a } from './deep/late.js';\nexport * from './button';\nimport(`./views/${name}.js`);\nimport logo from './logo.png';\nimport x from '@/shared/kit';",
    'src/logo.png': 'x', 'src/deep/late.ts': "import type { T } from './types.d.ts'; import './view.jsx';", 'src/deep/types.d.ts': 'x', 'src/deep/view.tsx': 'x',
    'src/button.tsx': "import './button.css'; new Worker(new URL('./button-worker.ts', import.meta.url)); [['a', 'b']]", 'src/button.css': 'b{}', 'src/button-worker.ts': 'x',
    'src/views/one.js': "require('path').join(__dirname, '..', 'far', 'job.js')", 'src/far/job.js': 'x', 'src/shared/kit/index.ts': "import react from 'react'; import gone from './gone.js'", 'src/react.ts': 'x', 'src/button.test.ts': 'x', 'src/vite.config.ts': 'x',
  });
  assert.deepEqual(got.unused, ['src/react.ts'], 'which is not the package of that name');
  assert.deepEqual(got.missing, { 'src/shared/kit/index.ts': ['./gone.js'] }, 'a picture and a list in brackets are not missing');
  assert.ok(got.linked('src/page.js', 'src/deep/late.ts'));
});
test('files that are used are not called unused: other languages', (t) => {
  const c = project(t, { 'src/main.c': '#include "util/list.h"\n#include <stdio.h>\nint main(void) { return 0; }', 'src/util/list.h': 'x', 'src/util/list.c': '#include "list.h"', 'include/api/old.h': 'x', 'src/old.c': 'x', 'src/only.cpp': 'x', 'include/api/net.hpp': 'x', 'src/net.cpp': '#include <api/net.hpp>' });
  assert.deepEqual(c.unused, ['include/api/old.h', 'src/old.c']);
  const go = project(t, { 'go.mod': 'module example.com/shop\n', 'main.go': 'package main\nimport (\n  "errors"\n  st "example.com/shop/internal/store"\n)\nfunc main() {}', 'internal/store/a.go': 'package store', 'internal/store/b.go': 'package store', 'errors/e.go': 'package errors' });
  assert.deepEqual(go.unused, ['errors/e.go'], 'a package of Go itself is not the folder of that name');
  const rs = project(t, { 'src/main.rs': 'mod shop;\nfn main() {}', 'src/shop/mod.rs': 'pub mod price;\nuse crate::till::Till;', 'src/shop/price.rs': 'x', 'src/till.rs': 'x', 'src/dust.rs': 'x' });
  assert.deepEqual(rs.unused, ['src/dust.rs']);
  const java = project(t, { 'src/com/shop/App.java': 'package com.shop;\nimport com.shop.data.Row;\nclass App { public static void main(String[] a) { new Till(); } }', 'src/com/shop/Till.java': 'class Till {}', 'src/com/shop/data/Row.java': 'class Row {}', 'src/com/shop/Dust.java': 'class Dust {}' });
  assert.deepEqual(java.unused, ['src/com/shop/Dust.java']);
  const cs = project(t, { 'Program.cs': 'class Program { static void Main() { var w = new Window(); "x".Loud(); } }', 'Views/Window.cs': 'partial class Window {}', 'Views/Window.Look.cs': 'partial class Window {}', 'Dust.cs': 'class Dust {}' });
  assert.deepEqual(cs.unused, ['Dust.cs']);
  const py = project(t, { 'run.py': 'from shop import till\nfrom shop.data import (\n  rows,\n  Table,\n)\nimport helpers as h\nif __name__ == "__main__": pass', 'helpers.py': 'x', 'shop/__init__.py': '', 'shop/till.py': 'from . import coins\nfrom .gone import x', 'shop/coins.py': 'x', 'shop/data/__init__.py': '', 'shop/data/rows.py': 'x', 'shop/dust.py': 'x' });
  assert.deepEqual([py.unused, py.missing], [['shop/dust.py'], { 'shop/till.py': ['.gone'] }]);
});
test('what one finds in a group does not hang on the names of the files, and a chain of neighbours is no single heap', () => {
  const { graph } = require('../src/main/map/graph');
  const word = (n) => 'w' + [...String(n)].map((c) => 'bcdfghklmn'[c]).join('a') + 'x';
  // Each note shares words with the one before and the one after it. All of that used to become one group.
  for (const n of [20, 300, 2000]) {
    const rows = Array.from({ length: n }, (_, i) => ({ key: String(i).padStart(4, '0'), title: String(i), kind: 'Note', text: [0, 1, 2, 3].flatMap((k) => [word(i + k), word(7000 + i + k)]).join(' ') }));
    const at = performance.now(), { groups } = graph(rows), took = performance.now() - at;
    assert.ok(Math.max(...groups.map((g) => g.ids.length)) <= 12, `${n}: ${groups[0].ids.length}`);
    assert.ok(groups.filter((g) => !g.isolated).length >= n / 12);
    for (const g of groups) assert.ok(Math.max(...g.ids) - Math.min(...g.ids) < 12, 'and only neighbours are together');
    assert.ok(took < 8000, String(took));
    assert.deepEqual(graph(rows).groups, groups);
  }
  // One topic at the two ends of the alphabet, with a hundred others about something else between them.
  const mixed = Array.from({ length: 120 }, (_, i) => ({ key: String(i).padStart(3, '0'), title: String(i), kind: 'Note', text: (i < 5 || i > 114 ? 'magnolia garden seedling' : 'invoice payment ledger') + ' summary' }));
  const { dots, groups } = graph(mixed);
  assert.equal(groups.length, 2);
  assert.equal(dots[0].group, dots[119].group);
  assert.ok(dots[2].links.length === 8);
});

test('research only uses the selected saved sources and associated local excerpts', () => {
  const page = { title: 'Coast', url: 'https://example.test/coast' };
  const jobs = research({ web: { results: () => [{ id: 'a', at: 2, sources: [page, page], result: 'Bays ' + page.url + '\nOther information' }] },
    crew: { past: [{ id: 'b', over: 1, show: { sources: [{ title: 'Space', url: 'https://example.test/space' }] } }] } });
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].rows.length, 1);
  assert.match(jobs[0].rows[0].text, /Bays/);
  assert.doesNotMatch(jobs[0].rows[0].text, /Other|Space/);
});

function session(t) {
  const { library, root, put } = fixture(t);
  const pages = {}, events = [], requests = [], entries = [], journal = new Journal(null, { days: () => 0 });
  const win = Object.assign(new EventEmitter(), { isFocused: () => true, isVisible: () => true });
  const talk = Object.assign(new EventEmitter(), { use() {}, addCost() {}, jobs: {} });
  const ctx = {
    home: { window: () => win, page: (name, api) => { pages[name] = api; }, tell: (name, e) => events.push([name, e]), open() {} },
    electron: { dialog: { showOpenDialog: async () => ({ filePaths: [root] }) } }, parts: { library: { library } },
    settings: { key: () => 'synthetic', get: () => true }, talk,
    agent: { limit: 1, spent: 0, thrift: { pick: () => ({}), cost: () => 0 }, socket: { once: async (body) => {
      requests.push(body);
      return { output: [{ type: 'message', content: [{ text: '{"names":["My group"]}' }] }] };
    } } },
  };
  ctx.parts.undo = { inside: {
    diskOf: () => new Disk({ where: new Where({ home }), note: (s) => journal.step(entries.at(-1), s), mark: (s, m) => journal.mark(entries.at(-1), s, m) }),
    beside: (text) => { const j = journal.begin({ text }); entries.push(j); return { job: j, run: (fn) => fn(), over: () => journal.close(j) }; },
  } };
  ctx.parts.review = require('../src/main/parts/review')(ctx);
  require('../src/main/parts/map')(ctx);
  const id = pages.map.enter(), ask = (name, data) => pages.map[name]({ id, data });
  t.after(() => pages.map.leave(id));
  return { ask, ctx, pages, journal, root, put, entries, events, requests, library };
}

test('direct voice is scoped to the open map, new highlights expire, and naming sends only disclosed keywords once', async (t) => {
  const { ask, ctx, put, events, requests, library } = session(t);
  const match = (text, direct = 'spoken') => ctx.talk.daily.map.match(text, { direct });
  assert.equal(match('where is the lease?'), undefined);
  put('First.txt', 'Magnolia garden plant');
  put('Second.txt', 'Magnolia plant garden');
  const a = await ask('build', { mode: 'folder' });
  put('Third.txt', 'Magnolia garden seed');
  const b = await ask('build', { again: a.id });
  assert.deepEqual(b.dots.filter((d) => d.fresh).map((d) => d.title), ['Third.txt']);
  for (const s of ['Only this year', 'Where is the lease?', 'Color by age', 'What is missing next to this?', 'Do it for real']) match(s).run();
  assert.deepEqual(events.map(([, e]) => e.intent), [{ year: true }, { query: 'lease' }, { age: true }, { missing: true }, { review: true }]);
  match('Do it for real', null).run();
  assert.equal(events.length, 5);
  const { ticket, keywords } = ask('preview', { map: b.id });
  assert.equal(requests.length, 0);
  await assert.rejects(ask('name', { map: b.id, ticket: 'wrong' }));
  const labels = await ask('name', { map: b.id, ticket });
  assert.equal(labels[0].label, 'My group');
  assert.deepEqual(JSON.parse(requests[0].input[0].content[0].text), keywords);
  await assert.rejects(ask('name', { map: b.id, ticket }));
  assert.equal(requests.length, 1);
  library.invalidate();
  assert.throws(() => ask('view'));
});

test('review is mandatory, cancellation and stale sources are safe, and an approved subset is one Undo', async (t) => {
  const { ask, ctx, pages, journal, entries, put, root } = session(t);
  const files = ['a', 'b', 'c'].map((s) => put(s + '.txt', 'Roofing repair estimate ' + s));
  const data = await ask('build', { mode: 'folder' });
  const changes = data.dots.map(({ id, group }) => ({ id, group }));
  const run = (phrase = 'do it for real') => ask('review', { map: data.id, changes, phrase });
  await assert.rejects(run('move'));
  async function decide(selected, change) {
    const action = run();
    const got = action.catch((e) => e);
    for (let i = 0; i < 100 && !pages.review.view().current; i++) await new Promise((resolve) => setTimeout(resolve, 10));
    const card = pages.review.view().current;
    if (!card) throw await got;
    assert.equal(card.items.length, 3);
    assert.ok(files.every((f) => fs.existsSync(f)));
    change?.();
    pages.review.decide({ id: card.id, selected });
    return action;
  }
  await assert.rejects(decide(null), /Cancel/);
  ctx.settings.get = (k) => k === 'approval' ? 'always' : true;
  ctx.agent.askApproval = async () => ({ yes: false });
  await assert.rejects(decide([0]), /left those files/);
  ctx.agent.askApproval = async () => ({ yes: true });
  assert.equal(entries.length, 0);
  assert.deepEqual(fs.readdirSync(root).sort(), ['.lib', 'a.txt', 'b.txt', 'c.txt']);
  await decide([0, 2]);
  assert.equal(entries.length, 1);
  assert.deepEqual(files.map((f) => fs.existsSync(f)), [false, true, false]);
  assert.equal(entries[0].steps.filter((s) => s.op === 'move').length, 2);
  const result = await new Back(journal).run(entries[0]);
  assert.deepEqual(result.left, []);
  assert.ok(files.every((f) => fs.existsSync(f)));
  await assert.rejects(decide([0], () => fs.appendFileSync(files[0], 'extra')), /changed/);
  assert.ok(files.every((f) => fs.existsSync(f)));
});

test('two files of one name both survive, and the files of a software project stay where they are', async (t) => {
  const { ask, ctx, pages, put, root } = session(t);
  const files = [put('one/List.txt', 'Roofing repair estimate one'), put('two/List.txt', 'Roofing repair estimate two'), put('app/docs/Plan.txt', 'Roofing repair estimate app')];
  fs.writeFileSync(path.join(root, 'app', 'package.json'), '{}');
  const data = await ask('build', { mode: 'folder' }), of = (s) => data.dots.find((d) => d.place.replaceAll('\\', '/') === s);
  const review = (list) => ask('review', { map: data.id, phrase: 'do it for real', changes: list.map((s) => ({ id: of(s).id, group: 0 })) });
  await assert.rejects(review(['one/List.txt', 'app/docs/Plan.txt']), /“Plan\.txt” belongs to the project in “app”/);
  ctx.settings.get = (k) => k === 'approval' ? 'never' : true;
  const action = review(['one/List.txt', 'two/List.txt']);
  action.catch(() => {});
  for (let i = 0; i < 100 && !pages.review.view().current; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  const card = pages.review.view().current;
  pages.review.decide({ id: card.id, selected: [0, 1] });
  await action;
  const dir = path.join(root, data.groups[0].destination), now = fs.readdirSync(dir).sort();
  assert.deepEqual(now, ['List (2).txt', 'List.txt']);
  assert.deepEqual(now.map((n) => fs.readFileSync(path.join(dir, n), 'utf8')).sort(), ['Roofing repair estimate one', 'Roofing repair estimate two']);
  assert.ok(fs.existsSync(files[2]));
  // A code project is only looked at.
  fs.writeFileSync(path.join(root, 'index.js'), "import './lib.js'");
  fs.writeFileSync(path.join(root, 'lib.js'), 'x');
  const code = await ask('build', { mode: 'code' });
  assert.equal(code.movable, false);
  await assert.rejects(ask('review', { map: code.id, phrase: 'do it for real', changes: [{ id: 0, group: 0 }] }), /would break the project/);
});

test('map requests take the private voice route with the other parts installed', async (t) => {
  const { route, opened } = await require('./all-parts').everyone(t);
  for (const text of ['open the map', 'open your maps', 'map a folder', 'map all my notes', 'map a code project', 'map my manuscript', 'map my research']) {
    const result = await route(text, { direct: 'spoken' });
    assert.deepEqual(result.all, ['map'], text);
    assert.equal(opened.at(-1), 'map');
  }
});

test('keywords about health or belief are not offered to OpenAI for naming a group', () => {
  const { graph } = require('../src/main/map/graph');
  const text = 'diagnosis medication diagnosis magnolia garden magnolia medication garden';
  const { groups } = graph(['One', 'Two', 'Three'].map((title) => ({ key: title, title, text, kind: 'Text' })));
  const words = groups.flatMap((g) => g.keywords);
  assert.deepEqual(words.sort(), ['garden', 'magnolia']);
});
