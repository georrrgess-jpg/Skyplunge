'use strict';
// What kind of project this is, seen from its files alone: languages, where it begins, how it is started, built and tested,
// and what was done lately. It becomes one short text, which spares a model from looking through the folders itself.
const fs = require('fs');
const path = require('path');
const { hide } = require('./hidden');
const { hash, inside } = require('./files');

const LANGUAGES = { js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript (React)', ts: 'TypeScript', tsx: 'TypeScript (React)', py: 'Python', java: 'Java', kt: 'Kotlin', cs: 'C#', go: 'Go', rs: 'Rust', c: 'C', h: 'C', cc: 'C++', cpp: 'C++', hpp: 'C++', php: 'PHP', rb: 'Ruby', swift: 'Swift', dart: 'Dart', vue: 'Vue', svelte: 'Svelte', html: 'HTML', css: 'CSS', scss: 'CSS', sql: 'SQL', sh: 'Shell', ps1: 'PowerShell', r: 'R', ipynb: 'Jupyter', ino: 'Arduino', lua: 'Lua', gd: 'Godot' };
const MANIFEST = /^(?:package\.json|pyproject\.toml|setup\.py|requirements\.txt|Pipfile|Cargo\.toml|go\.mod|pom\.xml|build\.gradle(?:\.kts)?|composer\.json|Gemfile|Makefile|CMakeLists\.txt|pubspec\.yaml|platformio\.ini|.+\.(?:sln|slnx|csproj|fsproj))$/i;
const BEGINS = /^(?:(?:src|app|lib|server|cmd\/[\w-]+)\/)?(?:index|main|app|server|program|manage|__main__|lib|cli)\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|cs|c|cpp|php|rb)$|^src\/main\/java\/.*(?:Application|Main)\.java$|^index\.html$/i;
const text = (dir, f, most = 200000) => { try { const file = fs.realpathSync(path.join(dir, f)), s = fs.statSync(file); return s.isFile() && s.size <= most && inside(fs.realpathSync(dir), file) ? fs.readFileSync(file, 'utf8') : ''; } catch { return ''; } };
const json = (dir, f) => { try { return JSON.parse(text(dir, f).replace(/^\ufeff/, '')); } catch { return null; } };

/**
 * How it is run, built and tested, as { test, start, build, lint, … }, each { what: how a person would write it, does: what
 * that starts, stamp: which changes with it, kind, args }. ./commands.js makes a program with arguments of it.
 */
function commands(dir, files) {
  const has = (f) => files.includes(f), out = {}, put = (name, kind, args, what, does = '', of = '') => { out[name] ||= { name, kind, args, what, does, stamp: hash(`${what}\n${does}\n${of}`) }; };
  const pkg = json(dir, 'package.json'), scripts = pkg?.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
  for (const [name, does] of Object.entries(scripts)) {
    if (typeof does !== 'string' || !/^[\w:.-]{1,60}$/.test(name) || name.startsWith('-') || /^(?:pre|post)/.test(name) && scripts[name.replace(/^(?:pre|post)/, '')]) continue;
    if (/no test specified/.test(does)) continue;
    // npm runs these too, without being asked.
    put(name === 'dev' && !scripts.start ? 'start' : name, 'npm', ['run', name], `npm run ${name}`, [scripts[`pre${name}`], does, scripts[`post${name}`]].filter(Boolean).join(' && '));
  }
  if (!pkg?.scripts?.test && pkg && files.some((f) => /(?:^|\/)[^/]+\.test\.[cm]?js$|^test\/.*\.[cm]?js$/.test(f))) put('test', 'node', ['--test'], 'node --test');
  if (files.some((f) => /^(?:pyproject\.toml|setup\.py|requirements[\w-]*\.txt|Pipfile|manage\.py|pytest\.ini|tox\.ini)$/.test(f)) || (!pkg && files.some((f) => /^[^/]+\.py$/.test(f)))) {
    const project = text(dir, 'pyproject.toml'), tests = files.filter((f) => /(?:^|\/)(?:test_[^/]*|[^/]*_test)\.py$/.test(f));
    const pytest = /pytest/.test(project + text(dir, 'requirements.txt') + text(dir, 'requirements-dev.txt') + text(dir, 'setup.cfg') + text(dir, 'tox.ini')) || files.some((f) => /(?:^|\/)(?:conftest\.py|pytest\.ini)$/.test(f)) || tests.slice(0, 10).some((f) => /^\s*(?:import|from) pytest\b/m.test(text(dir, f)));
    if (has('manage.py')) put('test', 'python', ['manage.py', 'test'], 'python manage.py test'), put('start', 'python', ['manage.py', 'runserver'], 'python manage.py runserver');
    else if (tests.length) pytest ? put('test', 'python', ['-m', 'pytest', '-q'], 'python -m pytest') : put('test', 'python', ['-m', 'unittest', ...(tests.every((f) => f.includes('/')) && !has(`${tests[0].split('/')[0]}/__init__.py`) ? ['discover', '-s', tests[0].split('/')[0]] : [])], 'python -m unittest');
    const main = ['main.py', 'app.py', 'run.py'].find(has);
    if (main) put('start', 'python', [main], `python ${main}`);
  }
  if (has('Cargo.toml')) put('test', 'cargo', ['test'], 'cargo test'), put('build', 'cargo', ['build'], 'cargo build'), put('start', 'cargo', ['run'], 'cargo run');
  if (has('go.mod')) put('test', 'go', ['test', './...'], 'go test ./...'), put('build', 'go', ['build', './...'], 'go build ./...');
  if (files.some((f) => /\.(?:slnx?|csproj|fsproj)$/i.test(f) && f.split('/').length < 4)) put('test', 'dotnet', ['test'], 'dotnet test'), put('build', 'dotnet', ['build'], 'dotnet build');
  if (has('gradle/wrapper/gradle-wrapper.jar')) for (const n of ['test', 'build']) put(n, 'gradle', [n], `gradlew ${n}`);
  if (has('composer.json') && /phpunit/.test(text(dir, 'composer.json'))) put('test', 'php', ['vendor/bin/phpunit'], 'php vendor/bin/phpunit');
  const make = has('Makefile') ? text(dir, 'Makefile') : '';
  for (const n of ['test', 'build', 'lint']) if (new RegExp(`^${n}\\s*:(?!=)`, 'm').test(make)) put(n, 'make', [n], `make ${n}`, new RegExp(`^${n}\\s*:[^\\n]*\\n((?:\\t[^\\n]*\\n?)*)`, 'm').exec(make)?.[1].trim().replace(/\n\s*/g, '; ').slice(0, 300) || '', make);
  if (has('pom.xml')) put('test', 'mvn', ['-q', 'test'], 'mvn test');
  return out;
}

/** What the project is called and is for. */
function about(dir, files) {
  const pkg = json(dir, 'package.json'), py = text(dir, 'pyproject.toml'), readme = files.find((f) => /^readme(?:\.\w+)?$/i.test(f));
  const first = readme ? text(dir, readme).replace(/\r/g, '').split(/\n{2,}/).map((p) => p.trim()).find((p) => /^[\p{L}“"*_]/u.test(p) && !/^(?:\[!|<|```)/.test(p)) || '' : '';
  return { name: path.basename(dir), says: (pkg?.description || /^description\s*=\s*"([^"]+)"/m.exec(py)?.[1] || first).replace(/\s+/g, ' ').slice(0, 220), uses: Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies }).slice(0, 14) };
}

/** Folders with how many files are in them, two deep, the fullest named first. */
function tree(files) {
  const top = new Map(), loose = [];
  for (const f of files) {
    const p = f.split('/');
    if (p.length === 1) { loose.push(f); continue; }
    const t = top.get(p[0]) || { n: 0, in: new Map(), files: [] };
    t.n++;
    p.length > 2 ? t.in.set(p[1], (t.in.get(p[1]) || 0) + 1) : t.files.push(p[1]);
    top.set(p[0], t);
  }
  const rows = [...top].sort((a, b) => b[1].n - a[1].n).slice(0, 12).map(([name, t]) => `${name}/ (${t.n}): ${[...[...t.in].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, k]) => `${n}/ ${k}`), ...t.files.slice(0, Math.max(3, 9 - t.in.size))].join(', ')}${t.files.length > Math.max(3, 9 - t.in.size) ? ', …' : ''}`);
  return [...rows, loose.length ? `loose: ${loose.slice(0, 14).join(', ')}${loose.length > 14 ? ', …' : ''}` : ''].filter(Boolean);
}

/** @returns { name, says, languages: ['JavaScript'], begins: [], commands, files: how many, lately: [], digest } */
async function digest(dir, files, git = null) {
  const a = about(dir, files), count = {}, cmds = commands(dir, files), pkg = json(dir, 'package.json');
  for (const f of files) { const l = LANGUAGES[path.extname(f).slice(1).toLowerCase()]; if (l) count[l] = (count[l] || 0) + 1; }
  const languages = Object.entries(count).sort((x, y) => y[1] - x[1]).map(([l]) => l), told = Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([l, n]) => `${l} ${n}`);
  const named = [pkg?.main, ...(typeof pkg?.bin === 'string' ? [pkg.bin] : Object.values(pkg?.bin || {}))].filter((x) => typeof x === 'string').map((x) => x.replace(/^\.\//, ''));
  const begins = [...new Set([...named.filter((x) => files.includes(x)), ...files.filter((f) => BEGINS.test(f))])].slice(0, 5);
  let lately = [], branch = '', open = 0;
  if (git && fs.existsSync(path.join(dir, '.git'))) {
    [lately, branch, open] = await Promise.all([
      git.read(dir, ['log', '-6', '--no-color', '--date=short', '--format=%ad %h %s']).then((s) => s.split('\n').filter(Boolean), () => []),
      git.read(dir, ['symbolic-ref', '--short', '-q', 'HEAD'], { fine: [1] }).catch(() => ''),
      git.read(dir, ['status', '--porcelain']).then((s) => s.split('\n').filter(Boolean).length, () => 0),
    ]);
  }
  const lines = [
    `${a.name}${a.says ? `: ${a.says}` : ''}`,
    `${files.length} files: ${told.join(', ') || 'no code I know'}`,
    begins.length && `Begins in: ${begins.join(', ')}`,
    Object.keys(cmds).length && `Commands: ${Object.values(cmds).slice(0, 7).map((c) => `${c.name} = ${c.what}${c.does ? ` (${c.does.slice(0, 70)})` : ''}`).join('; ')}`,
    a.uses.length && `Uses: ${a.uses.join(', ')}`,
    ...tree(files),
    branch && `On branch ${branch}${open ? `, ${open} files not committed` : ', nothing open'}`,
    lately.length && `Lately:\n${lately.map((l) => `  ${l.slice(0, 90)}`).join('\n')}`,
  ].filter(Boolean);
  let whole = hide(lines.join('\n'));
  if (whole.length > 2600) whole = `${whole.slice(0, 2590)}\n…`; // about 700 tokens
  return { ...a, languages, begins, commands: cmds, files: files.length, lately, branch, open, digest: whole };
}

module.exports = { digest, commands, about, tree, MANIFEST, LANGUAGES };
