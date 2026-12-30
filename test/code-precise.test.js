'use strict';
require('./own-home');
// The checkers that look at a file before it is handed over: for each kind at least eight files as people really write
// them, which must pass without a word, and at least eight with one mistake, which must be named with its line.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../src/main/code/precise');

const good = (name, list, o) => test(`${name}: right files pass without a word`, () => list.forEach((x, i) => {
  const [file, text, files] = Array.isArray(x) ? x : [name, x];
  assert.deepEqual(P.check(file, text, { ...o, files }), [], `right file ${i + 1}`);
}));
const bad = (name, list, o) => test(`${name}: what is wrong is named with its line`, () => list.forEach(([text, line, re, files, file], i) => {
  const out = P.check(file || name, text, { ...o, files });
  assert.ok(out.some((s) => s.startsWith(`line ${line}: `) && re.test(s)), `wrong file ${i + 1}: ${JSON.stringify(out)}`);
}));

// ── JSON ──
good('a.json', ['{}', '[1, -2.5e3, "x\\u00e9\\n", null, true]', '"text"', '{"a": {"b": [{}, []]}}', '\ufeff{"a": 1}', '{"url": "http://x.y/*not a comment*/"}', ['tsconfig.json', '{\n  // notes\n  "compilerOptions": { "strict": true, /* yes */ },\n}'], ['.vscode/settings.json', '{ "editor.tabSize": 2, // two\n}'], ['x.jsonc', '// a\n[1,2,]'], '{"__proto__": 1, "constructor": 2}']);
bad('a.json', [
  ['{\n  "a": 1\n  "b": 2\n}', 3, /comma is missing before "b"|comma is missing/], ['{\n  "a": 1,\n}', 2, /one too many/], ['{\n  a: 1\n}', 2, /needs quotes: "a"/], ['{\n  \'a\': 1\n}', 2, /uses " and not '/],
  ['{\n // x\n "a": 1}', 2, /no comments/], ['{"a": 1,\n "a": 2}', 2, /there twice/], ['{"a": "x\n}', 1, /not closed/], ['{"a": [1, 2}', 1, /comma or \]/], ['{"a": True}', 1, /Write true/], ['{"a": 1', 1, /never closed/], ['{"p": "C:\\Users"}', 1, /\\\\/], ['{"a": 01}', 1, /leading zeros/], ['{}\n{}', 2, /over here/], ['', 1, /empty/], ['{"a" 1}', 1, /colon is missing/],
]);

// ── HTML ──
const page = (body, head = '') => `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>A page</title><meta name="viewport" content="width=device-width, initial-scale=1">${head}</head>\n<body>\n${body}\n</body>\n</html>`;
good('index.html', [
  page('<h1>Hi</h1><p>One<p>Two<br>three<ul><li>a<li>b</ul><img src="data:image/png;base64,AAAA" alt="">'),
  page('<table><thead><tr><th>a<th>b<tbody><tr><td>1<td>2<tr><td>3<td>4</table>'),
  page('<label for="q">Search</label><input id="q" list="l" required disabled><datalist id="l"><option value="a"><option value="b">b</datalist><a href="#q">up</a><a href="#top">top</a>'),
  page('<svg viewBox="0 0 10 10" role="img" aria-labelledby="t"><title id="t">Dot</title><circle cx="5" cy="5" r="4"/><path d="M0 0"/></svg>'),
  page('<script>if (1 < 2 && 3 > 2) document.body.innerHTML = "<div>" + "<\\/div>";</script><!-- <div> --><pre>a &lt; b</pre>'),
  page('<button onclick="go(event); return false">Go</button><script>function go() {}</script>'),
  page('<div id="app"></div><a href="#new">x</a><script>document.getElementById("app").innerHTML = \'<p id="new">\';</script>'),
  '<section><h2>Only a piece</h2><p>of a page</p></section>',
  page('<dl><dt>a<dd>b<dt>c<dd>d</dl><select><optgroup label="x"><option>1<option>2</select><video controls><source src="https://x.y/a.mp4"></video>'),
  [page('<a href="about.html#team">About</a><img src="./img/a%20b.png" alt="">', '<link rel="stylesheet" href="css/x.css?v=2">'), undefined].slice(0, 1)[0],
  ['index.html', page('<a href="about.html#team">About</a><img src="./img/a%20b.png" alt="">', '<link rel="stylesheet" href="css/x.css?v=2">'), ['about.html', 'img/a b.png', 'css/x.css']],
  page('<p>a <b>b <i>c</i></b></p><details><summary>s</summary>t</details><my-thing></my-thing><input type=text value=a/b>'),
  page('<template><div id="x"></div></template><h2 id="ü">Über</h2><a href="#%C3%BC">x</a><p>5 < 6 & 7</p>'),
]);
bad('index.html', [
  [page('<div><p>a</p>'), 5, /<div> is never closed/], [page('<p>a</div>'), 5, /<\/div> closes nothing/], [page('<b><i>x</b></i>'), 5, /<i> is never closed/], [page('<i id="a"></i>\n<b id="a"></b>'), 6, /there twice/],
  [page('<label for="name">N</label><input id="nam">'), 5, /for points at "name"/], [page('<a href="#kontakt">x</a>'), 5, /leads nowhere/], [page('<img class="a" class="b" src="data:," alt="">'), 5, /class twice/], ['<!doctype html><html lang="en"><head><meta name="viewport" content="x"></head><body></body></html>', 1, /no title/],
  ['<!doctype html>\n<html>\n<head><title>x</title></head></html>', 2, /language/], ['<!doctype html>\n<html lang=en>\n<head><title>x</title></head></html>', 3, /phone/], [page('<div />\n<p>x</p>'), 5, /does not close itself/], [page('<p>a<div>b</div></p>'), 5, /cannot hold <div>/],
  [page('<img src="cat.png" alt="">'), 5, /cat\.png is not there/, ['index.html']], [page('<script>\nlet a = ;\n</script>'), 6, /./], [page('<style>\n.a { color: red\n  margin: 0 }\n</style>'), 6, /semicolon/], [page('<a href="x>y</a>\n<p>z</p>'), 5, /quote or a >/], [page('<button aria-controls="menu">x</button>'), 5, /aria-controls/],
  [page('<button id="go">x</button><script>\ndocument.getElementById("start").onclick = go;</script>'), 6, /looks for the id "start"/], [page('<!-- x'), 5, /comment is never closed/],
]);
test('pieces and refs of a page', () => {
  const html = '<style>a{}</style>\n<script src="a.js"></script><script type="module">\nimport "./b.js"</script><script type="application/ld+json">{}</script><script type="text/x-tpl"><p></script><img src="c.png" srcset="d.png 2x, e.png 3x">';
  assert.deepEqual(P.html.pieces(html).map((p) => [p.kind, p.line]), [['css', 1], ['module', 2], ['json', 3]]);
  assert.deepEqual(P.html.refs(html).map((r) => `${r.how} ${r.ref} ${r.line}`), ['script a.js 2', 'image c.png 3', 'image d.png 3', 'image e.png 3']);
});

// ── CSS ──
good('a.css', [
  'a { color: red } b { margin: 0 auto; }', ':root { --a: 1px; --b: { x: y }; }\n.x { padding: var(--a) var(--c, 2px); }', '@media (min-width: 40em) and (hover: hover) { .a:hover > b::after { content: "}"; } }', '@import url("https://x.y/z.css");\n@font-face { font-family: "X"; src: url(a.woff2) format("woff2"), local("X"); }',
  '.a { & .b { color: #fff; }\n  &:hover { color: #ffffff80 }\n  color: #abcd; }', '@keyframes k { from { opacity: 0 } 50.5% { opacity: .5 } to { opacity: 1 } }', '.a { background: url(data:image/svg+xml;utf8,<svg/>) no-repeat; width: calc(100% - (2 * 1rem)); }', '.a\\:b:not(.c, [data-x="{"]) { -webkit-line-clamp: 2; grid-template-areas: "a b"\n  "c d"; }',
  '@layer base, more;\n@supports (display: grid) { a { inset: 0; accent-color: auto; } }', '.a { transition: color .2s ease,\n    margin .3s; font: 12px/1.5 "A B", sans-serif !important }', '/* { */ .a { margin: 0 } /* } */', '@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }\n@container card (width > 30em) { .a { width: 10cqi } }',
  ['a.css', '.a { color: var(--ink); }', { 'a.css': '.a { color: var(--ink); }', 'b.css': ':root { --ink: #000 }' }],
]);
bad('a.css', [
  ['.a { color: red;\n.b { margin: 0; }', 1, /never closed/], ['.a { color: red }\n}', 2, /closes nothing/], ['.a {\n  color: red\n  margin: 0;\n}', 2, /semicolon is missing after “color: red”/], ['.a { colr: red }', 1, /Write color/], ['.a {\n  widht: 1px }', 2, /Write width/], ['.a { color: #12345 }', 1, /not a color/], ['.a { margin: 10 px }', 1, /Write 10px/],
  ['.a { content: "x; }\n.b { color: red }', 1, /not closed/], ['.a { color: red } /* x', 1, /comment/], ['.a { color: var(--ink) }', 1, /never set/, { 'a.css': '.a { color: var(--ink) }' }], [':root { --main: red }\n.a { color: var(--mian) }', 2, /Did you mean --main/, { 'a.css': '' }], ['.a { background: url("no.png") }', 1, /no\.png is not there/, ['a.css']], ['.a { width: calc(1px + 2px; color: red }', 1, /\) is missing/], ['.a { backgroundcolor: red }', 1, /background-color/], ['.a { color red; }', 1, /neither a rule/],
]);

// ── JavaScript ──
good('a.js', [
  '#!/usr/bin/env node\nconst a = 1; console.log(a);', 'const r = /[/\\]]+/g; const t = `a ${r.test("`") ? `b${1}` : "c"}`;', 'import a, { b as c, default as d } from "./x.js";\nimport * as e from "y";\nexport const f = a + c;\nexport { d, e as g };\nexport default class extends f {}', 'export * from "./a.js"; export { default } from "./b.js"; const x = await fetch(import.meta.url);',
  'if (!module.parent) return;\nmodule.exports = 1;', 'const f = async () => { for await (const x of y) z?.[x] ?? 1; };', 'class A { #p = 1; static { this.q = 2; } get p() { return this.#p; } }', 'const s = "import x from y"; // import z from "q"', 'export default (a, b) => a / b / 2;\nexport async function* g() {}', 'label: for (;;) { break label; }\nvar let1 = a++ / 2; var b = c / d;', ['a.mjs', 'import data from "./d.json" with { type: "json" };\nconst { default: x } = await import("./x.mjs");', ['d.json', 'x.mjs']], ['a.js', 'const u = require("./u"); const fs = require("node:fs"); // require("./gone")', ['u/index.js']],
]);
bad('a.js', [
  ['function f() {\n  if (a) {\n    b();\n}\n', 1, /never closed/], ['foo(1,\n  2;', 2, /./], ['const a = "x;\nlet b;', 1, /not closed/], ['const a = 1;\nconst a = 2;', 2, /declared twice/], ['let x = `abc\n${1}', 1, /not closed/], ['function f() { await x; }', 1, /async/], ['const a = { b: 1 c: 2 };', 1, /./], ['import { a } from "./gone.js";\na();', 1, /gone\.js is not there/, ['b.js']], ['const x = require("./gone");', 1, /not there/, ['b.js']],
  ['import a from "x";\nimport { a } from "y";', 2, /imported twice/], ['import a from "x";\nconst a = 1;', 2, /declared twice/], ['const h = require("htttp");', 1, /Did you mean http/, ['a.js']], ['const x;', 1, /value at once/], ['if (a) }', 1, /./], ['/* x', 1, /comment|./], ['export const a = 1;\nexport const b = ;', 2, /./], ['document.getElementById("go").onclick = f;', 1, /the id "go"/, { 'index.html': '<button id="start">' }],
]);

// ── YAML ──
good('a.yml', [
  'a: 1\nb:\n  - x\n  - y: 1\n    z: [1, "2", {q: r}]\n', 'text: |\n  # not a comment\n  a: b\n\n    more\nnext: >-\n  one\n  two\n', 'base: &b { x: 1 }\nuse:\n  <<: *b\n  y: 2\nlist: [*b]\n', '---\na: 1\n---\nb: 2\n...\n', 'url: http://a.b:80/c#d\ntime: 12:30\nwin: C:\\x\nstar: "*"\nask: what? yes\n', '# only a note\n', 'a: "x\n  y"\nb: \'it\'\'s\'\nc: plain text that\n  goes on\nd:\ne: ~\n', 'list:\n- a\n- - b\n  - c\n-\n  d: 1\n', '"quoted key": 1\n\'other\': 2\n? \n', 'x: {a: 1,\n  b: [1,\n  2]}\ny: !custom 1\nz: !!str 2\n', 'a: &x\n  b: 1\nc: *x\n', 'cmd: echo "a:b"\nq: a # note\nh: a#b\n', 'services:\n  - name: a   \n\n    # note\n    port: 80\n',
]);
bad('a.yml', [
  ['a:\n\tb: 1', 2, /tab/], ['a: 1\na: 2', 2, /there twice/], ['a: b: c', 1, /Write "b: c"/], ['cmd: echo "a: b"', 1, /Write 'echo/], ['a: "x', 1, /not closed/], ['a:1\nb: 2', 1, /space is missing/], ['a: [1, 2', 1, /never closed/], ['a:\n  b: 1\n   c: 2', 3, /too far in|stands/], ['a:\n  - x\n - y', 3, /./], ['a: *gone', 1, /no anchor/], ['a: @x', 1, /cannot begin/], ['a: {{ x }}: y', 1, /./], ['a: 1\nb\nc: 2', 2, /no “key: value”/], ['a: "x" y', 1, /follows/], ['a: x\n  b: 1', 2, /below a value/], ['a:\n    b: 1\n  c: 2', 3, /./], ['p: "C:\\dir"', 1, /means nothing/],
]);

// ── GitHub Actions and GitLab ──
const wf = '.github/workflows/ci.yml', gh = (job, on = 'push') => `name: CI\non: ${on}\njobs:\n  test:\n    runs-on: ubuntu-latest\n${job}`;
const steps = '    steps:\n      - uses: actions/checkout@v4\n';
good(wf, [
  gh(steps), gh(`${steps}      - name: Test\n        id: t\n        run: |\n          npm ci\n          npm test\n      - run: echo "\${{ steps.t.outputs.x }}" # ok\n`, '[push, pull_request]'), gh(`    strategy:\n      matrix:\n        node: [20, 22]\n${steps}      - uses: actions/setup-node@v4\n        with:\n          node-version: \${{ matrix.node }}\n`), gh(steps, '\n  schedule:\n    - cron: "17 3 * * 1-5"\n  workflow_dispatch:'),
  gh(`${steps}  deploy:\n    needs: [test]\n    if: github.ref == 'refs/heads/main' && !cancelled()\n    runs-on: [self-hosted, linux]\n    permissions:\n      contents: read\n      id-token: write\n    environment: prod\n    steps:\n      - run: ./go.sh\n        env:\n          T: \${{ secrets.TOKEN || format('{0}', github.sha) }}\n`), 'on:\n  workflow_call:\n    inputs:\n      x: { type: string }\npermissions: read-all\njobs:\n  a:\n    uses: o/r/.github/workflows/x.yml@main\n    secrets: inherit\n', gh('    container: node:22\n    services:\n      db: { image: "postgres:17" }\n    steps:\n      - uses: ./.github/actions/x\n      - uses: docker://alpine:3.20\n'), gh(`${steps}      - run: echo \${{ hashFiles('**/package-lock.json') }} \${{ toJSON(github.event.pull_request.labels.*.name) }} \${{ runner.os == 'Linux' && 'a' || 'b' }}\n`),
  ['.gitlab-ci.yml', 'stages: [build, test]\ndefault:\n  image: node:22\n.base:\n  before_script: [npm ci]\nbuild:\n  stage: build\n  extends: .base\n  script: npm run build\n  artifacts: { paths: [dist/] }\nunit:\n  stage: test\n  needs: [build]\n  script:\n    - npm test\n  rules:\n    - if: $CI_COMMIT_BRANCH\n'], ['.gitlab-ci.yml', 'test:\n  script: [make test]\npages:\n  script: [make]\n  artifacts:\n    paths: [public]\n'],
]);
bad(wf, [
  ['name: x\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: x', 1, /when this runs/], [gh(steps, 'pusch'), 2, /Write push/], ['on: push\njobs:\n  a:\n    steps:\n      - run: x', 3, /on what it runs/], [gh('    steps:\n      - uses: actions/checkout'), 7, /version/], [gh('    steps:\n      - uses: a/b@v1\n        run: x'), 8, /either/], [gh(`    needs: biuld\n${steps}`), 6, /does not exist/], [gh(`${steps}      - run: echo \${{ github.sha }`), 8, /never closed/],
  [gh(`${steps}      - run: echo \${{ secret.X }}`), 8, /secrets/], [gh(steps, '\n  schedule:\n    - cron: "61 * * * *"'), 4, /61/], [gh(`    permissions:\n      content: read\n${steps}`), 7, /contents/], [gh(`${steps}      - name: nothing`), 8, /does nothing/], [`on: push\njobs:\n  a:\n    needs: b\n    runs-on: ubuntu-latest\n${steps}  b:\n    needs: a\n    runs-on: ubuntu-latest\n${steps}`, 4, /wait for each other/], [gh(`${steps}      - runs: x`), 8, /Write run/], [gh(`    runs_on: x\n${steps}`), 6, /runs-on/], [gh(`${steps}      - run: echo \${{ steps.gone.outputs.x }}`), 6, /no step has/],
  ['stages: [build]\na:\n  stage: test\n  script: x', 3, /no stage/, undefined, '.gitlab-ci.yml'], ['a:\n  stage: test', 1, /no script/, undefined, '.gitlab-ci.yml'], ['a:\n  script: x\n  needs: [b]', 3, /does not exist/, undefined, '.gitlab-ci.yml'],
]);

// ── Compose ──
good('docker-compose.yml', [
  'services:\n  web:\n    build: .\n    ports: ["8080:80"]\n', 'services:\n  db:\n    image: postgres:17\n    volumes: [data:/var/lib/postgresql/data, ./init:/docker-entrypoint-initdb.d:ro]\n    environment:\n      POSTGRES_PASSWORD: ${PW:?}\nvolumes:\n  data:\n', 'name: x\nservices:\n  a: { image: x, depends_on: [b] }\n  b: { image: y, restart: unless-stopped }\n', 'x-common: &c\n  restart: always\nservices:\n  a:\n    <<: *c\n    image: nginx:1.27\n    networks: [front]\nnetworks:\n  front:\n',
  'services:\n  a:\n    image: x\n    ports:\n      - "127.0.0.1:5432:5432"\n      - 53:53/udp\n      - 53:53/tcp\n      - "3000-3005:3000-3005"\n      - target: 80\n        published: 81\n', 'services:\n  a:\n    image: x\n    depends_on:\n      db:\n        condition: service_healthy\n  db:\n    image: postgres:17\n    healthcheck:\n      test: ["CMD", "pg_isready"]\n', 'include: [other.yml]\nservices:\n  a:\n    image: x\n    depends_on: [elsewhere]\n', 'services:\n  a:\n    image: x\n    secrets: [s]\n    volumes: [/a:/b, ~/c:/d, "C:\\\\x:/y"]\nsecrets:\n  s:\n    file: ./s.txt\n', ['docker-compose.override.yml', 'services:\n  web:\n    environment: [DEBUG=1]\n'],
]);
bad('docker-compose.yml', [
  ['version: "3"\nservices:\n  a: { image: x }', 1, /no longer used/], ['services:\n  a:\n    ports: ["80"]', 2, /neither an image/], ['services:\n  a:\n    image: x\n    ports: ["80:80"]\n  b:\n    image: x\n    ports:\n      - "80:81"', 8, /taken/], ['services:\n  a:\n    image: x\n    depends_on: [bd]\n  db:\n    image: y', 4, /does not exist/], ['services:\n  a:\n    image: x\n    volumes:\n      - data:/x', 5, /not declared/], ['services:\n  a:\n    image: x\n    ports: ["eighty:80"]', 4, /no port/], ['services:\n  a:\n    image: x\n    port: ["80:80"]', 4, /Write ports/], ['services:\n  a: { image: x, depends_on: [b] }\n  b: { image: x, depends_on: [a] }', 2, /wait for each other/],
  ['web:\n  image: x', 1, /no services/], ['services:\n  a:\n    image: x\n    networks: [n]', 4, /not declared/], ['services:\n  a:\n    image: x\n    ports: ["70000:80"]', 4, /65535/], ['services:\n  a:\n    image: x\n    restart: allways', 4, /restart can be/], ['services:\n  a:\n    image: x\n\tports: []', 4, /tab/],
]);

// ── Dockerfile ──
good('Dockerfile', [
  'FROM node:22-slim\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nUSER node\nCMD ["node", "index.js"]\n', 'ARG V=1.27\nFROM golang:$V AS build\nWORKDIR /src\nCOPY . .\nRUN go build -o /x .\nFROM scratch\nCOPY --from=build /x /x\nENTRYPOINT ["/x"]\n', '# syntax=docker/dockerfile:1\nFROM debian:12\nRUN apt-get update \\\n  # note\n  && apt-get install -y --no-install-recommends \\\n    curl \\\n    git \\\n  && rm -rf /var/lib/apt/lists/*\n', 'FROM python:3.13\nRUN <<EOF\npip install x\necho [a, b]\nEOF\nENV A=1 B=2\nEXPOSE 80 443/tcp\n', 'FROM nginx:1.27\nCOPY --from=node:22 /a /b\nHEALTHCHECK --interval=5s CMD curl -f http://localhost/ || exit 1\n', 'from alpine:3.20\nrun apk add --no-cache git\nLABEL a="b c" \\\n      d="e"\n', 'FROM --platform=linux/amd64 alpine:3.20 AS a\nFROM a\nCOPY --from=0 /x /y\nSHELL ["/bin/sh", "-c"]\nSTOPSIGNAL SIGTERM\nVOLUME /data\n', 'FROM alpine@sha256:0123\nCMD echo hi\nUSER 1000\n', ['Dockerfile', 'FROM node:22\nCOPY src/ ./src/\nCOPY index.js .\n', ['src/a.js', 'index.js']],
]);
bad('Dockerfile', [
  ['RUN x\nFROM a:1', 1, /before FROM/], ['FROM a:1\nCOPPY . .', 2, /Write COPY/], ['FROM a:1\nCOPY --from=biuld /a /b', 2, /no stage/], ['FROM a:1 AS build\nFROM b:1\nCOPY --from=biuld /a /b', 3, /Did you mean build/], ['FROM a:1\nRUN apt-get install -y x', 2, /fresh list/], ['FROM a:1\nRUN apt-get update && apt-get install curl', 2, /-y/], ['FROM a:1\nCMD [\'node\', \'x\']\nUSER x', 2, /JSON/], ['FROM a:1\nCMD a\nCMD b', 2, /Only the last/], ['FROM node', 1, /Better: name a version/], ['FROM node:latest', 1, /Better/], ['FROM a:1\nRUN a && \\\nCOPY . .', 2, /draws/], ['FROM a:1\nCOPY gone.js .', 2, /not there/, ['x.js']], ['FROM a:1\nEXPOSE 8080:80', 2, /no port/], ['FROM a:1\nRUN cd /app', 2, /WORKDIR/], ['FROM a:1\nCMD ["x"]', 2, /runs as root/], ['FROM a:1\nCOPY ../x .', 2, /outside/], ['# x', 1, /no FROM/],
]);

// ── cron ──
good('crontab', ['* * * * * x', '*/5 0-6 1,15 * MON-FRI /a/b.sh', '@daily x', '# note\nMAILTO=a\n0 9 * jan-mar 0,7 x', '0 0 29 2 * x', '0 22-23,0-4 * * * x', '0 0 31 * * x', '10-50/10 * * * * date +\\%F', '@reboot /x']);
bad('crontab', [['60 * * * * x', 1, /0 to 59/], ['* 24 * * * x', 1, /hour/], ['* * 0 * * x', 1, /day of the month/], ['0 0 31 2 * x', 1, /no February 31/], ['* * * x', 1, /five fields|weekday|cannot/], ['0 9 ? * MON x', 1, /Quartz/], ['0 9 * * MOON x', 1, /cannot be the weekday/], ['*/0 * * * * x', 1, /never comes/], ['0 22-4 * * * x', 1, /backwards/], ['a\n', 1, /five fields/], ['@dayly x', 1, /no @dayly/], ['0 9 * * 1', 1, /command is missing/], ['0 9 * * 5L x', 1, /Quartz/]]);
test('cron in plain words, and when it comes next', () => {
  const { say, next, wrong } = P.cron;
  for (const [l, s] of [['0 9 * * 1-5', 'At 09:00, Monday to Friday.'], ['*/15 * * * *', 'Every 15 minutes.'], ['30 6 1,15 * *', 'At 06:30, on the 1st and 15th.'], ['0 0 13 * 5', 'At 00:00, on the 13th and also on Friday.'], ['0 */6 * * *', 'Every 6 hours.'], ['5 * * * *', 'Every hour at minute 5.'], ['0 0 1 1 *', 'At 00:00, on the 1st, in January.'], ['0 9 * * *', 'At 09:00, every day.'], ['@reboot', 'Once, each time the computer starts.']]) assert.equal(say(l), s);
  const from = new Date(2026, 0, 30, 10, 0, 0), at = (l, n) => next(l, from, n).map((d) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].join(' '));
  assert.deepEqual(at('0 9 * * 1-5', 2), ['2026 2 2 9 0', '2026 2 3 9 0']);
  assert.deepEqual(at('0 0 29 2 *', 1), ['2028 2 29 0 0']);
  assert.deepEqual(at('0 10 * * *', 1), ['2026 1 31 10 0']);
  assert.deepEqual(at('0 0 31 * 0', 3), ['2026 1 31 0 0', '2026 2 1 0 0', '2026 2 8 0 0']);
  assert.match(wrong('0 0 12 * * ? *'), /Quartz/);
  assert.match(wrong('0 12 * * ? *'), /AWS/);
  assert.match(wrong('cron(0 12 * * ? *)'), /AWS/);
});

// ── patterns ──
test('patterns: right ones pass, also those that only look dangerous', () => {
  for (const re of ['^\\d{4}-\\d{2}-\\d{2}$', '^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$', '(\\w+\\s)*', '(?:[^"\\\\]|\\\\.)*', '([a-z]+-)*[a-z]+', '(a|b)+', '/^(?<y>\\d+)\\k<y>$/u', '^(?=.*\\d)(?=.*[a-z]).{8,}$', '(?:\\d+,)*\\d+', '(?<!a)b', '\\p{L}+/', '(\\d{1,3}\\.){3}\\d{1,3}', '/a/gi', '[\\]a-]+', '(.+)', '(x+x+)?']) assert.deepEqual(P.regex.check(re), [], re);
});
test('patterns: what is wrong is said', () => {
  for (const [re, want, o] of [['(a+)+', /hang/], ['(a|a)*', /hang/], ['^(\\w+\\s?)*$', /hang/], ['([a-zA-Z]+)*$', /hang/], ['(.*,)*x', /hang/], ['(\\s|.)*x', /hang/], ['(a', /\) is missing/], ['a)', /closes nothing/], ['[a', /\] is missing/], ['*a', /nothing before/], ['[z-a]', /backwards/], ['/a/gg', /twice/], ['/a/x', /no flag/], ['(?P<x>a)', /Python/], ['(?i)a', /after the pattern/], ['\\Aabc\\Z', /\^ and \$/], ['(?<n>a)', /\?P</, { language: 'python' }], ['(?<=a+)b', /fixed length/, { language: 'python' }], ['(?=a)b', /no \(\?=/, { language: 'go' }], ['(a)\\1', /refer back/, { language: 'go' }], ['(?P<n>a)', /\.NET/, { language: 'dotnet' }]]) assert.ok(P.regex.check(re, o).some((s) => want.test(s)), `${re}: ${P.regex.check(re, o)}`);
  assert.match(P.regex.say('/^\\d{4}-(?<month>\\d\\d)$/i'), /^The whole text is exactly 4 digits, then a hyphen.*“month”.*same\.$/);
  assert.deepEqual(P.regex.proves(/^\d+$/, { yes: ['12'], no: ['a', ''] }), { ok: true, wrong: [] });
  assert.equal(P.regex.proves('^\\d+$', { yes: ['1a'], no: ['1'] }).wrong.length, 2);
  assert.match(P.regex.proves('^(a+)+$', { no: [`${'a'.repeat(40)}!`] }).wrong[0], /hangs/);
});

// ── SQL ──
const schema = 'CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, born DATE);\nCREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), total REAL CHECK (total >= 0));\n';
good('q.sql', [
  'SELECT u.name, COUNT(*) AS n FROM users u LEFT JOIN orders o ON o.user_id = u.id WHERE u.born IS NOT NULL GROUP BY u.name HAVING COUNT(*) > 1 ORDER BY n DESC LIMIT 10;', `${schema}INSERT INTO users (name) VALUES ('It''s'), ('B; C');\nSELECT name FROM users WHERE id = 1;\nUPDATE users SET born = NULL WHERE id = 1;`, 'WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t WHERE n < 5) SELECT n FROM t;', 'SELECT TOP 5 [name], SUM(total) OVER (PARTITION BY user_id ORDER BY id) FROM dbo.orders;\nGO\nSELECT GETDATE();\nGO', 'SELECT id, name::text, data->>\'a\' FROM t WHERE tags @> ARRAY[\'x\'] AND name ILIKE \'%a%\' ORDER BY created_at DESC NULLS LAST;', 'CREATE TABLE `t` (`id` INT AUTO_INCREMENT PRIMARY KEY, `n` ENUM(\'a\',\'b\') DEFAULT \'a\') ENGINE=InnoDB;\nINSERT INTO t (n) VALUES (\'a\') ON DUPLICATE KEY UPDATE n = VALUES(n);',
  'CREATE FUNCTION f() RETURNS trigger AS $$ BEGIN DELETE FROM x; RETURN NEW; END; $$ LANGUAGE plpgsql;', 'SELECT d.name, (SELECT MAX(e.pay) FROM emp e WHERE e.dep = d.id) FROM dep d CROSS JOIN y;', 'BEGIN;\nDELETE FROM a WHERE id IN (SELECT id FROM b);\nCOMMIT;', 'SELECT CASE WHEN a = 1 THEN \'x\' ELSE \'y\' END AS k, COUNT(*) FROM t GROUP BY CASE WHEN a = 1 THEN \'x\' ELSE \'y\' END;', 'CREATE TRIGGER tr AFTER INSERT ON a BEGIN UPDATE b SET n = n + 1; DELETE FROM c; END;\nSELECT 1;', 'SELECT u.id, u.name, COUNT(o.id) FROM users u JOIN orders o USING (user_id) GROUP BY u.id;', 'INSERT INTO a (x, y) SELECT x, COALESCE(y, 0) FROM b UNION SELECT 1, 2;', 'SELECT s.a FROM public.stuff s, LATERAL (SELECT 1) l WHERE s.b BETWEEN 1 AND 2;\n-- it\'s fine\n/* ( */',
]);
bad('q.sql', [
  ['DELETE FROM users;', 1, /Careful: .*empties the whole table/], ['UPDATE users SET a = 1', 1, /Careful: .*every row/], ['SELECT a, b,\nFROM t', 1, /comma before FROM/], ['SELECT * FROM t WHERE a = NULL', 1, /IS NULL/], ['SELECT count(id FROM t', 1, /never closed/], ['SELECT * FROM t WHERE a = \'x', 1, /not closed/], ['SELECT name, COUNT(*) FROM t', 1, /GROUP BY name is missing/], ['SELECT x.a FROM users u', 1, /no table or alias/], ['SELECT * FROM t WHERE COUNT(*) > 1', 1, /HAVING/], ['SELECT a FROM t ORDER BY a WHERE a = 1', 1, /too late/], ['INSERT INTO t (a, b) VALUES (1)', 1, /2 columns, but 1/], ['SELCT 1', 1, /Write SELECT/], ['SELECT * FROM a JOIN b WHERE a.x = 1', 1, /no ON/], ['CREATE TABLE t (a INT,\nb INT,\n);', 2, /comma before \)/], ['SELECT id name mail FROM t', 1, /comma is missing/], [`${schema}SELECT nme FROM users;`, 3, /No such column: nme/], ['SELECT dep, title, COUNT(*) FROM t GROUP BY dep', 1, /neither in GROUP BY/],
]);
test('SQL knows which database it is for', () => {
  for (const [sql, dialect, re] of [['SELECT TOP 5 * FROM t', 'postgres', /LIMIT 5/], ['SELECT * FROM t LIMIT 5', 'mssql', /TOP 5/], ['SELECT * FROM t WHERE a ILIKE \'x\'', 'mysql', /LIKE/], ['SELECT `a` FROM t', 'postgres', /"a"/], ['CREATE TABLE t (id INT AUTO_INCREMENT)', 'sqlite', /MySQL/], ['SELECT NOW()', 'sqlite', /CURRENT_TIMESTAMP/]]) assert.ok(P.check('a.sql', sql, { dialect }).some((s) => re.test(s)), sql);
  assert.deepEqual(P.check('a.sql', 'SELECT * FROM t LIMIT 5', { dialect: 'postgres' }), []);
});
test('SQL is tried in memory, and nothing in it reaches a file', () => {
  const t = P.sql.tryOut(`${schema}INSERT INTO users (name) VALUES ('Ann'), ('Bo'); SELECT count(*) AS n FROM users;`);
  if (t.skipped) return; // no SQLite in this Node
  assert.equal(t.rows[0].n, 2);
  for (const s of ['ATTACH \'/tmp/x.db\' AS x', 'VACUUM INTO \'/tmp/y\'', 'SELECT load_extension(\'x\')']) assert.ok(P.sql.tryOut(s).skipped, s);
  assert.ok(!P.sql.tryOut('CREATE TABLE a (x);\nWITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t) SELECT count(*) FROM t;').error); // would never end
});

// ── VS Code ──
const L = '.vscode/launch.json', T = '.vscode/tasks.json', launch = (c, more = '') => `{\n  "version": "0.2.0",\n  "configurations": [\n    ${c}\n  ]${more}\n}`, tasks = (t) => `{\n  "version": "2.0.0",\n  "tasks": [\n    ${t}\n  ]\n}`;
good(L, [
  launch('{ "type": "node", "request": "launch", "name": "Run", "program": "${workspaceFolder}/index.js", "skipFiles": ["<node_internals>/**"] }'), launch('// note\n { "type": "debugpy", "request": "launch", "name": "File", "program": "${file}", "console": "integratedTerminal", "env": { "A": "${env:HOME}" }, }'), launch('{ "type": "chrome", "request": "launch", "name": "Page", "url": "http://localhost:3000", "webRoot": "${workspaceFolder}" }'), launch('{ "type": "node", "request": "attach", "name": "Attach", "port": 9229 }, { "type": "chrome", "request": "launch", "name": "C", "file": "${workspaceFolder}/index.html" }', ',\n  "compounds": [{ "name": "Both", "configurations": ["Attach", "C"] }]'), launch('{ "type": "node", "request": "launch", "name": "In", "program": "${input:which}" }', ', "inputs": [{ "id": "which", "type": "promptString", "description": "x" }]'),
  [L, launch('{ "type": "cppdbg", "request": "launch", "name": "G", "program": "${fileDirname}/${fileBasenameNoExtension}", "preLaunchTask": "make" }'), { [T]: tasks('{ "label": "make", "type": "shell", "command": "make" }') }], [T, tasks('{ "label": "build", "type": "shell", "command": "tsc -p .", "group": { "kind": "build", "isDefault": true }, "problemMatcher": ["$tsc"] }, { "type": "npm", "script": "test", "group": "test" }, { "label": "all", "dependsOn": ["build", "npm: test"], "dependsOrder": "sequence" }')], ['.vscode/extensions.json', '{ "recommendations": ["ms-python.python", "dbaeumer.vscode-eslint"] }'], ['.vscode/settings.json', '{ "editor.formatOnSave": true, "[python]": { "editor.tabSize": 4 }, }'],
]);
bad(L, [
  [launch('{ "type": "python", "request": "launch", "name": "x", "program": "${file}" }'), 4, /Write debugpy/], [launch('{ "type": "node", "request": "launch", "program": "a.js" }'), 4, /no “name”/], [launch('{ "type": "node", "request": "start", "name": "x", "program": "a.js" }'), 4, /launch or attach/], [launch('{ "type": "node", "request": "launch", "name": "x" }'), 4, /what is to be started/], [launch('{ "type": "node", "request": "launch", "name": "x", "program": "${workspaceDir}/a.js" }'), 4, /no \$\{workspaceDir\}/], [launch('{ "type": "node", "request": "launch", "name": "x", "program": "a.js", "preLaunchTask": "biuld" }'), 4, /Did you mean “build”/, { [T]: tasks('{ "label": "build", "type": "shell", "command": "x" }') }], [launch('{ "type": "chrome", "request": "launch", "name": "x" }'), 4, /which page/], ['{\n  "configurations": []\n}', 1, /version/],
  [tasks('{ "type": "shell", "command": "x" }'), 4, /no “label”/, undefined, T], [tasks('{ "label": "a", "type": "shell", "command": "x", "dependsOn": "b" }'), 4, /no task “b”/, undefined, T], [tasks('{ "label": "a", "type": "shell", "command": "x", "problemMatcher": "$tcs" }'), 4, /\$tsc/, undefined, T], [tasks('{ "label": "a", "type": "shell", "command": "x", "group": "compile" }'), 4, /build or test/, undefined, T], ['{ "version": "0.1.0", "tasks": [] }', 1, /2\.0\.0/, undefined, T], ['{ "recommendations": ["python"] }', 1, /publisher/, undefined, '.vscode/extensions.json'], [launch('{ "type": "node", "request": "launch", "name": "x", "program": "a.js" }', ', "compounds": [{ "name": "b", "configurations": ["y"] }]'), 5, /no configuration/],
]);

// ── the small ones ──
good('others', [
  ['package.json', '{ "name": "@a/b-c", "version": "1.2.3-beta.1", "type": "module", "main": "index.js", "scripts": { "test": "node --test", "all": "npm run test && npm run test:x -- --y", "test:x": "x" }, "dependencies": { "a": "^1.2.3", "b": ">=1 <2", "c": "github:x/y", "d": "1.x || 2.x", "e": "workspace:*" } }', ['index.js']], ['package.json', '{ "private": true, "bin": { "x": "./bin/x.js" } }', ['bin/x.js']],
  ['.env', '# x\nA=1\nexport B="two words"\nC=\'x=y\'\nD=\nE="a\nb"\n'], ['.env.example', 'URL=postgres://u:p@h:5432/d?x=1#y\n'], ['setup.cfg', '[a]\nx = 1\n  y\n; n\n[b "c"]\n'], ['pyproject.toml', '[project]\nname = "x"\nrequires-python = ">=3.11"\ndependencies = [\n  "a>=1", # note ]\n  "b[c]",\n]\n[tool.x."y.z"]\nn = 1_000\nd = 2026-01-02\nt = """\na = [\n"""\ni = { a = 1, b = [1, 2] }\n[[tool.y]]\na.b = true\n[[tool.y]]\na.b = false\n'], ['requirements.txt', '# x\nflask>=3,<4\nrequests[socks]==2.32.3 ; python_version > "3.8"\n-r more.txt\nPillow\ngit+https://x.y/z.git\nnumpy ~= 2.0 # note\nx @ https://a.b/c.whl\n'], ['.gitignore', '# x\nnode_modules/\n*.log\n!keep.log\n/dist\n\\#a\n'],
  ['README.md', '# My App\n\n[Go](#my-app) [x](https://a.b) ![i](img/a.png "t")\n\n```js\n[a](gone.md)\n```\n\n`[b](gone.md)`\n\n## Über uns!\n[u](#über-uns)\n', ['img/a.png']], ['notes.xyz', '{{{'],
]);
bad('package.json', [
  ['{ "name": "My App" }', 1, /small letters/], ['{ "name": "a",\n "version": "1.0" }', 2, /three numbers/], ['{ "type": "esm" }', 1, /module/], ['{ "scripts": { "a": "npm run biuld", "build": "x" } }', 1, /Did you mean build/], ['{ "main": "gone.js" }', 1, /not there/, ['a.js']], ['{ "scripts": { "start": "node server.js" } }', 1, /server\.js is not there/, ['a.js']], ['{ "dependancies": {} }', 1, /dependencies/], ['{ "dependencies": { "a": "^^1" } }', 1, /no version/],
  ['A 1', 1, /NAME=value/, undefined, '.env'], ['A=1\nA=2', 2, /twice/, undefined, '.env'], ['A="x', 1, /not closed/, undefined, '.env'], ['1A=x', 1, /cannot be a name/, undefined, '.env'], ['A = x', 1, /spaces/, undefined, '.env'],
  ['a = x', 1, /quotes/, undefined, 'a.toml'], ['a = 1\na = 2', 2, /twice/, undefined, 'a.toml'], ['[a]\n[a]', 2, /twice/, undefined, 'a.toml'], ['a = True', 1, /true and false/, undefined, 'a.toml'], ['a = [1, 2\nb = 1', 1, /never closed/, undefined, 'a.toml'], ['[a\nb = 1', 1, /not closed/, undefined, 'a.toml'],
  ['flask=3.0', 1, /==|two equal/, undefined, 'requirements.txt'], ['pip install x', 1, /not commands/, undefined, 'requirements.txt'], ['os', 1, /comes with Python/, undefined, 'requirements.txt'], ['a==1\nA==2', 2, /twice/, undefined, 'requirements.txt'], ['./dist', 1, /\/dist/, undefined, '.gitignore'], ['dist # out', 1, /line of its own/, undefined, '.gitignore'], ['a\\b', 1, /Write \//, undefined, '.gitignore'], ['[a](gone.md)', 1, /not there/, ['b.md'], 'README.md'], ['# A\n[x](#b)', 2, /No heading/, undefined, 'README.md'], ['a\n```\nb', 2, /never closed/, undefined, 'README.md'], ['[a\nx', 1, /\] is missing/, undefined, 'a.ini'],
]);

test('it never throws, whatever it is given', () => {
  const names = ['a.json', 'a.html', 'a.css', 'a.js', 'a.mjs', 'a.yml', wf, '.gitlab-ci.yml', 'compose.yml', 'Dockerfile', 'crontab', 'a.sql', L, T, 'package.json', '.env', 'a.toml', 'a.ini', 'requirements.txt', '.gitignore', 'a.md'];
  const texts = ['', ' ', '\0\0', '{', '}', '[[[[', '((((', '<<<<', '"', '\'', '`${`${', 'null', '[]', '1', 'on:', 'jobs: 1', 'on: push\njobs:\n  a: 1', 'services: []', 'services:\n  a: [1]', '{"configurations":[null,1]}', '{"tasks":[null,{"dependsOn":[{}]}]}', '\ud800', 'a: &a [*a]', '-', '- - - -', '\\', '@', '$$', 'SELECT', 'CREATE TRIGGER', '<a', '<a b=\'', '</', '<!--', 'export', 'import', 'export default', 'import(', '/*', '/[', 'x'.repeat(100000), '('.repeat(20000), '<div>'.repeat(5000), '{"a":'.repeat(3000), '- '.repeat(3000), '[a]('.repeat(5000), '${{ '.repeat(3000), 'a{'.repeat(10000)];
  for (const n of names) for (const t of texts) { const from = performance.now(), r = P.check(n, t, { files: { [n]: t, 'b.js': 'x' } }); assert.ok(Array.isArray(r)); const ms = performance.now() - from; assert.ok(ms < 1500, `${n} took ${Math.round(ms)} ms for ${t.slice(0, 12)}…`); }
  assert.deepEqual(P.check(null, null), []);
  assert.deepEqual(P.check('a.html', undefined), []);
});

test('this repository passes too', () => {
  const root = path.join(__dirname, '..'), wrong = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); } else if (P.kindOf(p)) for (const s of P.check(p, fs.readFileSync(p, 'utf8'))) if (!/On a phone/.test(s)) wrong.push(`${path.relative(root, p)} ${s}`); } };
  for (const d of ['src', 'browser-extension', '.github']) walk(path.join(root, d));
  assert.deepEqual(wrong, []);
});
