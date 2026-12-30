'use strict';
// The files VS Code keeps in .vscode. It passes over what it does not understand, and the user presses F5 and nothing
// happens; so names, kinds and variables are looked at here, as its schema has them.
const { at, near, filesOf, target, there } = require('./common');
const json = require('./json');

const VARS = 'workspaceFolder workspaceFolderBasename workspaceRoot userHome file fileWorkspaceFolder relativeFile relativeFileDirname fileBasename fileBasenameNoExtension fileExtname fileDirname fileDirnameBasename cwd lineNumber columnNumber selectedText execPath defaultBuildTask pathSeparator extensionInstallFolder'.split(' ');
const NEW = { python: 'debugpy', 'pwa-node': 'node', 'pwa-chrome': 'chrome', 'pwa-msedge': 'msedge', 'pwa-extensionHost': 'extensionHost', firefox: null };
const TYPES = 'node chrome msedge extensionHost node-terminal debugpy cppdbg cppvsdbg coreclr clr go java lldb php PowerShell bashdb rust gdb dart mock firefox blazorwasm Ruby rdbg'.split(' ');
const MATCHERS = '$tsc $tsc-watch $eslint-stylish $eslint-compact $jshint $jshint-stylish $msCompile $lessCompile $lessc $node-sass $go $gcc $python $rustc $rustc-watch $rustc-json $gulp-tsc $csc $mstest $ts-webpack $ts-webpack-watch $ts-checker-webpack $ts-checker-webpack-watch $ts-checker-eslint-webpack $dotnet'.split(' ');
const GROUPS = ['build', 'test', 'none', 'clean', 'rebuild'];
const LAUNCH = 'version configurations compounds inputs'.split(' '), TASKS = 'version tasks inputs command args type windows linux osx options presentation group problemMatcher runOptions isBackground echoCommand showOutput suppressTaskName isShellCommand promptOnClose'.split(' ');
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const many = (x) => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);

function check(text, { name = '', files = null } = {}) {
  const read = json.read(text, { loose: true }), out = [...read.problems], all = filesOf(files), doc = read.value;
  if (doc === undefined) return out;
  const base = /([\w-]+)\.json$/i.exec(name)?.[1].toLowerCase(), tell = (o, k, what) => out.push(at(read.where.get(o)?.[k] || 1, what));
  if (!obj(doc)) return [...out, at(1, `${base}.json has to be one { … }.`)];
  const inputs = new Set(many(doc.inputs).map((i) => i?.id));
  const walk = (o) => { // every ${…} in every text
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === 'string') for (const m of v.matchAll(/\$\{([^}]*)(\}?)/g)) {
        const [head, ...rest] = m[1].split(':');
        if (!m[2]) tell(o, k, `“${v.slice(0, 50)}” has a \${ that is not closed.`);
        else if (head === 'input') { if (!inputs.has(rest.join(':'))) tell(o, k, `\${input:${rest.join(':')}} is asked for, but “inputs” has no such id.`); } else if (/^(env|config|command)$/.test(head)) { if (!rest.join('')) tell(o, k, `\${${head}:…} needs a name after the colon.`); } else if (!VARS.includes(head) && (base === 'launch' || base === 'tasks')) { const meant = near(head, VARS); tell(o, k, `VS Code has no \${${m[1]}}.${meant ? ` Write \${${meant}}.` : /^[A-Z_]+$/.test(head) ? ` For a variable of the system write \${env:${head}}.` : ''}`); }
      } else if (v && typeof v === 'object') walk(v);
    }
  };
  if (base === 'launch') launch(doc, { tell, all, name }); else if (base === 'tasks') tasks(doc, { tell }); else if (base === 'extensions') extensions(doc, { tell });
  if (base === 'launch' || base === 'tasks') walk(doc);
  return out;
}

function launch(doc, { tell, all, name }) {
  for (const k of Object.keys(doc)) if (!LAUNCH.includes(k)) { const m = near(k, LAUNCH); if (m) tell(doc, k, `“${k}” is not known here. Write ${m}.`); }
  if (doc.version === undefined) tell(doc, 'version', '“version”: "0.2.0" is missing.');
  if (!Array.isArray(doc.configurations)) { tell(doc, 'configurations', '“configurations”: [ … ] is missing.'); return; }
  const names = new Set(), beside = all && [...all].find(([n]) => /(^|\/)\.vscode\/tasks\.json$/.test(n))?.[1], tasksThere = beside ? json.read(beside, { loose: true }).value : null;
  const labels = tasksThere ? many(tasksThere.tasks).map((t) => t?.label || t?.taskName || (t?.type === 'npm' && t.script ? `npm: ${t.script}` : '')).filter(Boolean) : null;
  for (const [i, c] of doc.configurations.entries()) {
    if (!obj(c)) { tell(doc.configurations, i, 'A configuration is one { … }.'); continue; }
    for (const k of ['type', 'request', 'name']) if (typeof c[k] !== 'string' || !c[k]) tell(doc.configurations, i, `This configuration has no “${k}”.`);
    if (names.has(c.name)) tell(c, 'name', `Two configurations are called “${c.name}”.`);
    names.add(c.name);
    if (c.request && !/^(launch|attach)$/.test(c.request)) tell(c, 'request', `“request” is launch or attach, not “${c.request}”.`);
    if (NEW[c.type]) tell(c, 'type', `The type “${c.type}” is old. Write ${NEW[c.type]}.`);
    else if (c.type && !TYPES.includes(c.type)) { const m = near(c.type, TYPES); if (m) tell(c, 'type', `There is no type “${c.type}”. Write ${m}.`); }
    const start = c.request === 'launch', need = (ok, what) => { if (start && !ok) tell(doc.configurations, i, what); };
    if (c.type === 'node') need(c.program || c.runtimeExecutable || c.args || c.runtimeArgs, 'It does not say what is to be started. Write “program”: "${workspaceFolder}/index.js".');
    else if (/^(debugpy|python)$/.test(c.type)) { need(c.program || c.module || c.code, 'It does not say what is to be started. Write “program”: "${file}", or “module”.'); if (c.program && c.module) tell(c, 'module', '“program” and “module” cannot stand together.'); if (c.pythonPath) tell(c, 'pythonPath', '“pythonPath” is old. Write “python”.'); } else if (/^(chrome|msedge)$/.test(c.type)) { need(c.url || c.file, 'It does not say which page is to be opened. Write “url”: "http://localhost:3000", or “file”: "${workspaceFolder}/index.html".'); if (c.program) tell(c, 'program', 'A browser takes “url” or “file”, not “program”.'); } else if (/^(cppdbg|cppvsdbg|coreclr|go|lldb)$/.test(c.type)) need(c.program || c.cargo || c.targetCreateCommands, 'It does not say which program is to be started. Write “program”.');
    if (c.console && !/^(internalConsole|integratedTerminal|externalTerminal|internalTerminal|newExternalWindow|newLinuxTerminal)$/.test(c.console)) tell(c, 'console', `“console” is integratedTerminal, internalConsole or externalTerminal, not “${c.console}”.`);
    for (const k of ['preLaunchTask', 'postDebugTask']) if (typeof c[k] === 'string' && labels && !labels.includes(c[k]) && !/^\$\{|^(npm|tsc|gulp|grunt|shell)\s*:/.test(c[k])) { const m = near(c[k], labels); tell(c, k, `tasks.json has no task “${c[k]}”.${m ? ` Did you mean “${m}”?` : ' Its “label” has to be the same.'}`); }
    const local = typeof c.program === 'string' && /^\$\{workspaceFolder\}[/\\](.+)$/.exec(c.program)?.[1];
    if (local && all && !/\$\{/.test(local) && /\.(js|mjs|cjs|ts|py)$/.test(local) && !/(^|[/\\])(dist|out|build|bin|node_modules)[/\\]/.test(local)) { const t = target('', local); if (t && !there(all, t) && ![...all.keys()].some((n) => n.toLowerCase().endsWith(`/${t.toLowerCase()}`)) && /(^|\/)\.vscode\//.test(name)) tell(c, 'program', `${local} is not there.`); }
  }
  for (const c of many(doc.compounds)) for (const n of many(c?.configurations)) if (typeof n === 'string' && !names.has(n)) { const m = near(n, names); tell(c, 'configurations', `There is no configuration “${n}”.${m ? ` Did you mean “${m}”?` : ''}`); }
}

function tasks(doc, { tell }) {
  for (const k of Object.keys(doc)) if (!TASKS.includes(k)) { const m = near(k, TASKS); if (m) tell(doc, k, `“${k}” is not known here. Write ${m}.`); }
  if (doc.version === undefined) tell(doc, 'version', '“version”: "2.0.0" is missing.');
  else if (doc.version !== '2.0.0') tell(doc, 'version', `“version” is "2.0.0", not ${JSON.stringify(doc.version)}.`);
  if (!Array.isArray(doc.tasks)) { if (!doc.command) tell(doc, 'tasks', '“tasks”: [ … ] is missing.'); return; }
  const label = (t) => t.label || t.taskName || (t.type === 'npm' && t.script ? `npm: ${t.script}` : ''), labels = new Set();
  for (const [i, t] of doc.tasks.entries()) if (obj(t)) { const l = label(t); if (l && labels.has(l)) tell(doc.tasks, i, `Two tasks are called “${l}”.`); labels.add(l); }
  const own = new Set();
  let first = '';
  const matcher = (t, m) => { if (typeof m === 'string') { if (m[0] !== '$') tell(t, 'problemMatcher', `A problemMatcher begins with $: “$${m}”.`); else if (!MATCHERS.includes(m)) { const n = near(m, MATCHERS); if (n) tell(t, 'problemMatcher', `There is no problemMatcher ${m}. Write ${n}.`); } } };
  for (const [i, t] of doc.tasks.entries()) {
    if (!obj(t)) { tell(doc.tasks, i, 'A task is one { … }.'); continue; }
    if (!label(t)) { if (!t.type || /^(shell|process)$/.test(t.type)) tell(doc.tasks, i, 'This task has no “label”.'); } else if (t.taskName && !t.label) tell(t, 'taskName', '“taskName” is old. Write “label”.');
    if (own.has(t)) continue;
    own.add(t);
    if (!t.type && t.command) tell(doc.tasks, i, 'This task has no “type”. Write “type”: "shell" or "process".');
    if (/^(shell|process)$/.test(t.type || '') && !t.command && !t.dependsOn && !t.windows?.command && !t.linux?.command && !t.osx?.command) tell(doc.tasks, i, 'This task has no “command”.');
    if (t.type === 'npm' && !t.script) tell(doc.tasks, i, 'A task of the type npm needs a “script”.');
    if (t.args !== undefined && !Array.isArray(t.args)) tell(t, 'args', '“args” is a list: ["one", "two"].');
    const g = obj(t.group) ? t.group.kind : t.group;
    if (t.group !== undefined && !GROUPS.includes(g)) tell(t, 'group', `“group” is build or test, or { "kind": "build", "isDefault": true }${typeof g === 'string' ? `, not “${g}”` : ''}.`);
    if (obj(t.group) && t.group.isDefault === true && g === 'build') { if (first) tell(t, 'group', `“${first}” is the default build already; only one can be.`); first ||= label(t) || 'another task'; }
    for (const d of many(t.dependsOn)) if (typeof d === 'string' && !labels.has(d) && !/^(npm|tsc|gulp|grunt)\s*:|^\$\{/.test(d)) { const m = near(d, [...labels].filter(Boolean)); tell(t, 'dependsOn', `There is no task “${d}”.${m ? ` Did you mean “${m}”?` : ''}`); } else if (d === label(t)) tell(t, 'dependsOn', 'This task waits for itself.');
    if (t.dependsOrder && !/^(parallel|sequence)$/.test(t.dependsOrder)) tell(t, 'dependsOrder', '“dependsOrder” is parallel or sequence.');
    for (const m of many(t.problemMatcher)) matcher(t, m);
    if (t.isBackground && Array.isArray(t.problemMatcher) && t.problemMatcher.length && t.problemMatcher.every((m) => obj(m) && !m.background)) tell(t, 'problemMatcher', 'A task in the background needs “background” in its problemMatcher, or VS Code waits for ever.');
    const r = t.presentation?.reveal;
    if (r && !/^(always|silent|never)$/.test(r)) tell(t.presentation, 'reveal', '“reveal” is always, silent or never.');
  }
}

function extensions(doc, { tell }) {
  for (const k of Object.keys(doc)) if (!/^(recommendations|unwantedRecommendations)$/.test(k)) tell(doc, k, `“${k}” is not known here. There are recommendations and unwantedRecommendations.`);
  for (const k of ['recommendations', 'unwantedRecommendations']) if (doc[k] !== undefined) { if (!Array.isArray(doc[k])) tell(doc, k, `“${k}” is a list.`); else doc[k].forEach((x, i) => { if (typeof x !== 'string' || !/^[\w-]+\.[\w.-]+$/.test(x)) tell(doc[k], i, `“${x}” is no extension. It is written publisher.name, as in ms-python.python.`); }); }
}

module.exports = { check, VARS };
