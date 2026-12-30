'use strict';
// What Bob knows of the programs engineers work in: the right one for a window, the right line for a request, and no more than that.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PROGRAMS, IDEAS, advice, appOf, mentioned, recipes } = require('../src/main/guides');
const mine = [...require('../src/main/know/code').programs, ...require('../src/main/know/engineer').programs];
const proven = require('./programs/code').NAMES;

const page = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });
const keys = (front, texts) => advice({ front, texts, wish: texts }).map((l) => l.key);
const told = (front, texts) => advice({ front, texts, wish: texts }).map((l) => l.text).join('\n');
const DESKTOP = { title: 'Program Manager', exe: 'explorer' };

const EXE = {
  Code: 'vscode', Cursor: 'vscode', Windsurf: 'vscode', Devin: 'vscode', devenv: 'visualstudio', studio64: 'jetbrains', datagrip64: 'jetbrains', WindowsTerminal: 'terminal', GitHubDesktop: 'githubdesktop', 'Docker Desktop': 'docker', Postman: 'postman', Insomnia: 'insomnia',
  dbeaver: 'dbeaver', pgAdmin4: 'pgadmin', Ssms: 'ssms', MySQLWorkbench: 'mysqlworkbench', MongoDBCompass: 'compass', 'DB Browser for SQLite': 'sqlitebrowser', Linear: 'linear', Unity: 'unity', 'Unity Hub': 'unity', UnrealEditor: 'unreal', UE4Editor: 'unreal',
  'Godot_v4.5-stable_win64': 'godot', 'Godot_v4.4.1-stable_mono_win64': 'godot', godot: 'godot', unitygame: '', dockerd: '', linearalgebra: '',
};
const PAGES = {
  'sum.js - site - Visual Studio Code': 'vscode', 'Fix the login by anna · Pull Request #12 · me/site · GitHub': 'github', 'Release v1.2 · me/site · GitHub': 'github',
  'Issues · Group / site · GitLab': 'gitlab', 'Fix the login (!12) · Merge requests · Group / site · GitLab': 'gitlab', GitLab: 'gitlab', 'My Workspace - Postman': 'postman', 'pgAdmin 4': 'pgadmin', 'DevTools - example.com/shop': 'devtools', 'DevTools - github.com/me/site': 'devtools',
  'Core › Active issues': 'linear', 'Instances | EC2 | eu-central-1': 'aws', 'Users | IAM | Global': 'aws', 'Console Home | Console Home | us-east-1': 'aws', 'Home - Microsoft Azure': 'azure', 'vm1 - Microsoft Azure': 'azure',
  'VM instances – Compute Engine – Shop – Google Cloud console': 'gcloud', 'site - Overview – Vercel': 'vercel', 'Deployments – Vercel': 'vercel', 'Deploys | my-site | Netlify': 'netlify', 'DNS | example.com | Cloudflare': 'cloudflare', 'Home | Anna’s Account | Cloudflare': 'cloudflare',
};
// Pages about something are not the thing itself.
const TRAPS = [
  'Getting Started with Visual Studio Code', 'Download Visual Studio Code - Mac, Linux, Windows', 'GitLab raises its prices - Reuters', 'What is GitLab? | GitLab Docs', 'Unity in diversity - Essay', 'Unity Technologies - Wikipedia', 'Unreal: the story of a scam', 'Waiting for Godot - Penguin', 'Godot Engine 4.5 documentation in English',
  'Linear algebra - Khan Academy', 'Linear equations | Mathematics', 'Linear – Plan and build products', 'Docker fires a tenth of its staff | TechCrunch', 'Docker Docs', 'Dock workers strike', 'The Postman (1997) - IMDb', 'Postman Pat - BBC iPlayer', 'Insomnia: causes and treatment - NHS', 'Compass directions for children',
  'Overview  |  Chrome DevTools  |  Chrome for Developers', 'DevTools tips you should know', 'Azure Blue Paint - Dulux', 'Cloud Computing Services | Microsoft Azure', 'Compute Engine documentation | Google Cloud', 'What is EC2? | AWS', 'Pricing | AWS Lambda', 'Vercel: Build and deploy the best web experiences', 'Settings that matter on Vercel',
  'What is DNS? | Cloudflare', 'Pricing | Netlify', 'Netlify Docs', 'The Cloudflare Blog', 'Sprint times in athletics', 'How to use MongoDB Compass | Tutorial', 'Auto Layout explained | Design Blog',
];

test('each window gets its own guide, and a page about a program does not', () => {
  for (const [exe, key] of Object.entries(EXE)) assert.equal(appOf({ title: 'Something', exe }), key, exe);
  for (const [title, key] of Object.entries(PAGES)) assert.equal(appOf(page(title)), key, title);
  for (const title of TRAPS) assert.equal(appOf(page(title)), 'web', title);
  assert.ok(Object.keys(EXE).length + Object.keys(PAGES).length + TRAPS.length >= 80 && TRAPS.length >= 30);
});

test('a program is known by its name only when it is meant', () => {
  const said = {
    'restart my docker container': ['docker'], 'open Postman and send the login request': ['postman'], 'what is in the postman collection': ['postman'], 'open the project in Unreal': ['unreal'], 'make a cube in unity and colour it red': ['unity'], 'start my unity project': ['unity'], 'run it in godot': ['godot'],
    'create an issue in Linear for this': ['linear'], 'which linear issues are mine': ['linear'], 'make a pull request on github': ['github'], 'why did the gitlab pipeline fail': ['gitlab'], 'show me the tables in dbeaver': ['dbeaver'], 'connect with SQL Server Management Studio': ['ssms'], 'open the network tab': ['devtools'],
    'how much do I pay for aws': ['aws'], 'deploy it on vercel': ['vercel'], 'add a DNS record in cloudflare': ['cloudflare'], 'open the Google Cloud console': ['gcloud'], 'what are the overdue tickets in jira': ['jira', 'jql'], 'inspect this element': ['devtools'], 'fix it in the Cursor editor': ['vscode'],
  };
  for (const [text, want] of Object.entries(said)) assert.deepEqual(mentioned(text).filter((k) => k !== 'web').sort(), want.sort(), text);
  const none = ['help me with my linear algebra homework', 'solve this in linear time', 'is this a linear function', 'the postman came late today', 'I have insomnia, what helps', 'treating depression in insomnia patients', 'write about unity in Europe', 'a speech about national unity', 'the view was unreal', 'write an essay on Waiting for Godot', 'an azure sky over the sea', 'a compass points north', 'move the cursor to the left', 'he sprinted the last mile', 'the ship lies at the dock', 'dress for the cloud today', 'run a sprint of 100 metres'];
  for (const text of none) assert.deepEqual(mentioned(text).filter((k) => mine.some((p) => p.key === k)), [], text);
});

test('a request brings the line it needs', () => {
  const code = { title: 'sum.js - site - Visual Studio Code', exe: 'code' }, github = page('me/site: A site'), says = (front, text, way) => assert.match(told(front, text), way, text);
  for (const [text, way] of [
    ['change every occurrence of price here', /ctrl\+shift\+l/], ['set a breakpoint on line 12 and debug it', /f9 breakpoint/], ['set up a launch config for this script', /Debug: Add Configuration/], ['install the Python extension', /ctrl\+shift\+x/], ['turn on format on save', /Settings: ctrl\+,/], ['connect to WSL', /corner at the bottom left/],
    ['resolve the merge conflicts', /Resolve in Merge Editor/], ['commit this and push it', /ctrl\+enter.*confirm/], ['undo my last commit', /Git: Undo Last Commit/], ['open a new terminal', /ctrl\+shift\+`/], ['duplicate this line', /shift\+alt\+down copies/], ['show the markdown preview', /ctrl\+k v/], ['go to the function that adds up', /ctrl\+shift\+o/],
    ['change the shortcut for save', /ctrl\+k ctrl\+s/], ['make a build task', /Tasks: Configure Task/], ['use a dark theme', /ctrl\+k ctrl\+t/],
  ]) says(code, text, way);
  for (const [text, way] of [
    ['approve this pull request', /pull\/N\/files/], ['merge this pull request', /Merging:.*confirm/], ['why did the build fail', /is:failure/], ['draft a release for version 2', /releases\/new\?tag/], ['host this as a website with Pages', /settings\/pages/], ['open a codespace', /stop it/], ['which issues are assigned to me', /issues\/assigned/], ['report a bug', /issues\/new\?title/], ['clone this repo', /git clone/],
  ]) says(github, text, way);
  says({ title: 'Docker Desktop', exe: 'docker desktop' }, 'why does the database container stop', /exit code/);
  says({ title: 'Docker Desktop', exe: 'docker desktop' }, 'free up disk space', /DATA of databases/);
  says({ title: 'Postman', exe: 'postman' }, 'why do I get a 401', /Bearer Token/);
  says({ title: 'DBeaver', exe: 'dbeaver' }, 'delete the test customers', /count\(\*\)/);
  says({ title: 'pgAdmin 4', exe: 'pgadmin4' }, 'export this as csv', /f8 saves/);
  says({ title: 'MySQL Workbench', exe: 'mysqlworkbench' }, 'it says error 1175', /safe mode/);
  says({ title: 'App – Figma', exe: 'figma' }, 'put these in an auto layout', /shift\+a; gap/);
  says({ title: 'App – Figma', exe: 'figma' }, 'turn on dev mode', /shift\+d/);
  says(page('APP board - Jira'), 'what is still open in this sprint', /openSprints/);
  says({ title: 'Game - Unity', exe: 'unity' }, 'everything is pink', /shader/);
  says({ title: 'Windows PowerShell', exe: 'windowsterminal' }, 'running scripts is disabled, fix it', /ExecutionPolicy/);
  says({ title: 'app - Android Studio', exe: 'studio64' }, 'start the emulator', /Device Manager/);
  says(DESKTOP, 'I committed to the wrong branch, git help', /git switch -c NEW/);
  says(DESKTOP, 'create an issue in Linear, the login is broken', /linear\.new\?title/);
});

test('an editor with an AI of its own gets its own keys, and only where they hold', () => {
  const ask = 'ask the agent to add a test', at = (exe) => told({ title: 'sum.js - site', exe }, ask);
  assert.match(at('cursor'), /Cursor: ctrl\+i/);
  assert.match(at('windsurf'), /Devin Desktop: ctrl\+l/);
  assert.match(at('devin'), /Devin Desktop: ctrl\+l/);
  assert.match(at('code'), /Copilot: ctrl\+alt\+i/);
  for (const exe of ['cursor', 'windsurf', 'code', 'vscodium']) assert.ok((at(exe).match(/Cursor: |Devin Desktop: |Copilot: /g) || []).length <= 1, exe);
  assert.doesNotMatch(told({ title: 'main.py - app', exe: 'pycharm64' }, 'build the layout'), /Android Studio:/);
  assert.doesNotMatch(told({ title: 'cmd', exe: 'cmd' }, 'open a new tab'), /Windows Terminal:/);
});

test('what is not needed stays out', () => {
  const code = { title: 'sum.js - site - Visual Studio Code', exe: 'code' };
  for (const text of ['explain this file', 'what does this do', 'write a function that adds two numbers', 'fix the first error']) assert.deepEqual(keys(code, text).filter((k) => /^vscode \d/.test(k)), [], text);
  assert.deepEqual(keys(page('BBC News'), 'what is the weather in Leeds').filter((k) => mine.some((p) => p.key === k.split(' ')[0])), []);
  assert.deepEqual(keys({ title: 'Docker Desktop', exe: 'docker desktop' }, 'what is this').filter((k) => /\d/.test(k)), []);
  assert.deepEqual(keys(page('me/site: A site'), 'what changed in the last release').filter((k) => /^github \d/.test(k)), []);
  for (const p of mine) assert.ok(recipes(p.key, 'delete, export, build, merge, test, debug and publish it all').length <= 2, p.key);
});

test('each guide keeps to its length, and what cannot be taken back is asked about', () => {
  let letters = 0;
  for (const p of mine) {
    assert.match(p.guide, /^[\w ]+\. /, p.key);
    assert.ok(p.guide.length <= 470, `${p.key}: ${p.guide.length}`);
    for (const [when, text] of p.jobs || []) assert.ok(when instanceof RegExp && !when.global && text.length < 260, `${p.key}: ${text}`);
    if (p.exe || p.page) assert.equal(IDEAS[p.key].length, 3, p.key);
    letters += p.guide.length;
  }
  assert.ok(letters / mine.length < 370, `${letters / mine.length} letters on average`);
  const all = (key) => { const p = mine.find((x) => x.key === key); return [p.guide, ...(p.jobs || []).map((j) => j[1])].join(' '); };
  for (const key of ['vscode', 'visualstudio', 'jetbrains', 'terminal', 'git', 'github', 'githubdesktop', 'gitlab', 'docker', 'postman', 'insomnia', 'dbeaver', 'pgadmin', 'ssms', 'mysqlworkbench', 'compass', 'sqlitebrowser', 'linear', 'jql', 'aws', 'azure', 'gcloud', 'vercel', 'netlify', 'cloudflare']) assert.match(all(key), /confirm/i, key);
  for (const key of ['aws', 'azure', 'gcloud']) assert.match(all(key), /costs? money.*confirm with/i, key);
});

test('no two programs answer to the same name or the same window', () => {
  const exes = PROGRAMS.flatMap((p) => (p.exe || []).map((e) => [e, p.key]));
  assert.equal(new Set(exes.map((e) => e[0])).size, exes.length);
  assert.equal(new Set(PROGRAMS.map((p) => p.key)).size, PROGRAMS.length);
  for (const [e] of exes) assert.equal(e, e.toLowerCase());
  for (const [title, key] of Object.entries(PAGES)) assert.deepEqual(PROGRAMS.filter((p) => p.page?.test(title)).map((p) => p.key), [key], title);
  for (const p of mine) for (const re of [p.page, p.said].filter(Boolean)) assert.ok(!re.global, p.key); // a global one remembers where it was
});

test('names from the command palette are only those that have been tried in the real VS Code', () => {
  // The extension for Python is not there in the trial.
  const text = mine.find((p) => p.key === 'vscode').jobs.map((j) => j[1]).join('\n');
  const names = [...text.matchAll(/"([A-Z][\w ]+: [^"]+)"/g)].map((m) => m[1]).filter((n) => n !== 'Python: Select Interpreter');
  assert.ok(names.length >= 18, String(names.length));
  for (const n of names) assert.ok(proven.includes(n), n);
});
