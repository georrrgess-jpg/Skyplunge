'use strict';
// Pipelines of GitHub Actions and GitLab. Both only say after a push, and minutes later, that a word was wrong.
const { at, near } = require('./common');
const yaml = require('./yaml');
const cron = require('./cron');

const words = (s) => s.split(' ');
const EVENTS = words('branch_protection_rule check_run check_suite create delete deployment deployment_status discussion discussion_comment fork gollum image_version issue_comment issues label merge_group milestone page_build public pull_request pull_request_comment pull_request_review pull_request_review_comment pull_request_target push registry_package release repository_dispatch schedule status watch workflow_call workflow_dispatch workflow_run');
const TOP = words('name run-name on permissions env defaults concurrency jobs');
const JOB = words('name permissions needs if runs-on environment concurrency outputs env defaults steps timeout-minutes strategy continue-on-error container services uses with secrets snapshot');
const STEP = words('id if name uses run working-directory shell with env continue-on-error timeout-minutes');
const CONTEXTS = words('github env vars job jobs steps runner secrets strategy matrix needs inputs');
const FUNCTIONS = words('contains startswith endswith format join tojson fromjson hashfiles success always cancelled failure case');
const RIGHTS = words('actions artifact-metadata attestations checks contents deployments discussions id-token issues models packages pages pull-requests repository-projects security-events statuses');
const RUNNERS = /^(ubuntu-(latest|slim|2[024]\.04(-arm)?)|windows-(latest|20(19|22|25)(-vs2026)?|11-arm)|macos-(latest|1[3-6])(-(x?large|intel))?)$/;
const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const many = (x) => (Array.isArray(x) ? x : x === null || x === undefined ? [] : [x]);

function unknown(tell, o, list, what) {
  for (const k of Object.keys(o)) if (!list.includes(k)) { const m = near(k, list) || list.find((x) => x.replace(/-/g, '') === k.toLowerCase().replace(/[-_]/g, '')); tell(o, k, `“${k}” is not known ${what}.${m ? ` Write ${m}.` : ` There are ${list.slice(0, 14).join(', ')}.`}`); }
}

/** ${{ }}: closed, and only names that exist. */
function expressions(text, out) {
  String(text).split(/\r?\n/).forEach((l, i) => {
    if (/^\s*#/.test(l)) return;
    let from = 0;
    for (let a; (a = l.indexOf('${{', from)) >= 0;) {
      const b = l.indexOf('}}', a);
      if (b < 0) { if (!String(text).split(/\r?\n/).slice(i, i + 6).join('\n').slice(a).includes('}}')) out.push(at(i + 1, 'This ${{ is never closed. Write }} after it.')); return; }
      const e = l.slice(a + 3, b).replace(/'(?:[^']|'')*'/g, '\'\'');
      from = b + 2;
      if (!e.trim()) out.push(at(i + 1, 'There is nothing between ${{ and }}.'));
      if (e.includes('"')) out.push(at(i + 1, 'Inside ${{ }} a text stands between \' \', not between " ".'));
      for (const m of e.matchAll(/(?<![\w.\-*\]])([a-zA-Z_][\w-]*)(\s*\(|\s*[.[])?/g)) {
        const w = m[1].toLowerCase(), call = /\($/.test(m[2] || '');
        if (/^(true|false|null|nan|infinity)$/.test(w)) continue;
        if (call ? !FUNCTIONS.includes(w) : !CONTEXTS.includes(w)) { const n = near(w, call ? FUNCTIONS : CONTEXTS); out.push(at(i + 1, `“${m[1]}” is not known inside \${{ }}.${n ? ` Did you mean ${n}?` : call ? '' : ` There are ${CONTEXTS.join(', ')}; a text needs ' '.`}`)); }
      }
    }
  });
}

function loops(needs) {
  const seen = new Map();
  const walk = (n, way) => {
    if (seen.get(n) === 2) return null;
    if (way.includes(n)) return [...way.slice(way.indexOf(n)), n];
    for (const x of needs.get(n) || []) { const r = needs.has(x) && walk(x, [...way, n]); if (r) return r; }
    seen.set(n, 2);
    return null;
  };
  for (const n of needs.keys()) { const r = walk(n, []); if (r) return r; }
  return null;
}

function github(text) {
  const read = yaml.read(text), out = [...read.problems];
  if (read.unsure || read.broken) return out;
  const doc = read.docs[0], tell = (o, k, what) => out.push(at(read.where.get(o)?.[k] || 1, what));
  if (!obj(doc)) return [...out, at(1, 'A workflow begins with “on:” and “jobs:”.')];
  expressions(text, out);
  unknown(tell, doc, TOP, 'at the top of a workflow');
  const rights = (o) => { const p = o.permissions; if (typeof p === 'string' && !/^(read-all|write-all)$/.test(p)) tell(o, 'permissions', `permissions can be read-all, write-all or a list, not “${p}”.`); else if (obj(p)) for (const [k, v] of Object.entries(p)) { if (!RIGHTS.includes(k)) { const m = near(k, RIGHTS); tell(p, k, `There is no permission “${k}”.${m ? ` Write ${m}.` : ''}`); } else if (!/^(read|write|none)$/.test(v)) tell(p, k, `${k} can be read, write or none, not “${v}”.`); } };
  rights(doc);
  if (!Object.hasOwn(doc, 'on')) out.push(at(1, 'It is not said when this runs. Write for example “on: push”.'));
  else {
    const on = doc.on, list = obj(on) ? Object.keys(on) : many(on);
    if (!list.length) tell(doc, 'on', '“on” is empty. Write for example “on: push”.');
    for (const e of list) if (typeof e === 'string' && !EVENTS.includes(e)) { const m = near(e, EVENTS); tell(obj(on) ? on : doc, obj(on) ? e : 'on', `There is no event “${e}”.${m ? ` Write ${m}.` : ''}`); }
    if (obj(on)) {
      if (Object.hasOwn(on, 'schedule')) {
        const s = many(on.schedule);
        if (!s.length || !s.every((x) => obj(x) && typeof x.cron === 'string')) tell(on, 'schedule', 'schedule is a list: “- cron: \'0 6 * * 1\'”.');
        else for (const x of s) { const bad = x.cron.split(/\s+/).length === 6 ? 'GitHub takes five fields: minute, hour, day, month, weekday.' : x.cron[0] === '@' ? 'GitHub does not know @daily and the like. Write five fields.' : cron.wrong(x.cron); if (bad) tell(x, 'cron', bad); else if (/^(\*|\*\/[1-4]) /.test(x.cron)) tell(x, 'cron', 'GitHub starts a workflow every 5 minutes at the most.'); }
      }
      for (const e of ['push', 'pull_request']) if (obj(on[e])) for (const k of ['branches', 'tags', 'paths']) if (on[e][k] !== undefined && on[e][`${k}-ignore`] !== undefined) tell(on[e], k, `${k} and ${k}-ignore cannot stand together. Use ${k} with “!…”.`);
    }
  }
  if (!obj(doc.jobs) || !Object.keys(doc.jobs).length) { tell(doc, 'jobs', 'There are no jobs.'); return out; }
  const needs = new Map();
  for (const [id, job] of Object.entries(doc.jobs)) {
    if (!/^[A-Za-z_][\w-]*$/.test(id)) tell(doc.jobs, id, `A job cannot be called “${id}”: letters, digits, - and _ only, and a letter first.`);
    if (!obj(job)) { tell(doc.jobs, id, `The job “${id}” is empty.`); continue; }
    unknown(tell, job, JOB, 'in a job');
    rights(job);
    needs.set(id, many(job.needs).map(String));
    for (const n of needs.get(id)) if (!Object.hasOwn(doc.jobs, n) && !n.includes('${{')) { const m = near(n, Object.keys(doc.jobs)); tell(job, 'needs', `The job “${id}” needs “${n}”, which does not exist.${m ? ` Did you mean ${m}?` : ''}`); }
    if (job.uses) { if (job.steps) tell(job, 'steps', 'A job with “uses” cannot have steps of its own.'); if (!/^\.\/|@/.test(job.uses)) tell(job, 'uses', 'Say which version: owner/repo/.github/workflows/file.yml@v1.'); continue; }
    if (job['runs-on'] === undefined || job['runs-on'] === null) tell(doc.jobs, id, `The job “${id}” does not say on what it runs. Write “runs-on: ubuntu-latest”.`);
    else if (typeof job['runs-on'] === 'string' && /^(ubuntu|windows|macos)-/i.test(job['runs-on']) && !RUNNERS.test(job['runs-on'])) { const m = near(job['runs-on'].toLowerCase(), ['ubuntu-latest', 'windows-latest', 'macos-latest', 'ubuntu-24.04', 'ubuntu-22.04', 'windows-2022', 'windows-2025']); if (m && !/\d/.test(job['runs-on']) || /^(ubuntu-(1[0-8]|20)|windows-201[0-9]|macos-1[0-2])/.test(job['runs-on'])) tell(job, 'runs-on', `GitHub has no runner “${job['runs-on']}” (any more). Write ${m || 'ubuntu-latest'}.`); }
    if (!Array.isArray(job.steps) || !job.steps.length) { tell(doc.jobs, id, `The job “${id}” has no steps.`); continue; }
    const ids = new Map();
    job.steps.forEach((s, i) => {
      const say = (k, what) => tell(obj(s) && read.where.get(s)?.[k] ? s : job.steps, obj(s) && read.where.get(s)?.[k] ? k : i, what);
      if (!obj(s)) return say(i, 'A step is “- run: …” or “- uses: …”.');
      unknown(tell, s, STEP, 'in a step');
      if (Object.hasOwn(s, 'uses') && Object.hasOwn(s, 'run')) say('run', 'A step has either “uses” or “run”. Make two of it.');
      else if (!s.uses && !s.run) say(Object.keys(s)[0], 'This step does nothing. It needs “run” or “uses”.');
      if (s.uses && typeof s.uses === 'string' && !/^(\.{1,2}\/|docker:\/\/)/.test(s.uses) && !s.uses.includes('${{')) { if (!/^[\w.-]+\/[\w.-]+(\/[^@\s]+)?@\S+$/.test(s.uses)) say('uses', `Say which version: “${s.uses.split('@')[0]}@v4”, or whichever is right.`); }
      if (s.uses && typeof s.uses === 'string' && /^\.\.\//.test(s.uses)) say('uses', 'An action of this repository is written from its root: ./path.');
      if (s.with && !s.uses) say('with', '“with” only counts together with “uses”. For “run” write env.');
      if (s.id !== undefined) { if (ids.has(s.id)) say('id', `Two steps are called “${s.id}”.`); ids.set(s.id, i); }
      return null;
    });
    const steps = JSON.stringify(job.steps);
    for (const m of steps.matchAll(/\$\{\{[^}]*?(?<![\w.])steps\.([\w-]+)\./g)) if (!ids.has(m[1])) { tell(job, 'steps', `steps.${m[1]} is asked for, but no step has “id: ${m[1]}”.`); break; }
    for (const m of steps.matchAll(/\$\{\{[^}]*?(?<![\w.])needs\.([\w-]+)\./g)) if (!needs.get(id).includes(m[1])) { tell(job, 'steps', `needs.${m[1]} is asked for, but “${id}” does not have it under needs.`); break; }
    if (/\$\{\{[^}]*(?<![\w.])matrix\./.test(JSON.stringify(job)) && !job.strategy) tell(doc.jobs, id, `“${id}” uses matrix, but has no “strategy: matrix:”.`);
  }
  const loop = loops(needs);
  if (loop) tell(doc.jobs[loop[0]], 'needs', `These jobs wait for each other: ${loop.join(' → ')}.`);
  return out;
}

const GLOBAL = words('default include image services stages types variables cache before_script after_script workflow pages spec');
const GITLAB_JOB = words('after_script allow_failure artifacts before_script cache coverage dast_configuration dependencies environment extends hooks id_tokens identity image inherit interruptible manual_confirmation needs only except pages parallel release resource_group retry rules run script secrets services stage start_in tags timeout trigger variables when publish');
function gitlab(text) {
  const read = yaml.read(text), out = [...read.problems], doc = read.docs.at(-1);
  if (read.unsure || read.broken || /!reference/.test(text)) return read.broken ? out : [];
  if (!obj(doc)) return [...out, at(1, 'There is no job in this pipeline.')];
  const tell = (o, k, what) => out.push(at(read.where.get(o)?.[k] || 1, what)), open = Object.hasOwn(doc, 'include');
  const stages = many(doc.stages).length ? many(doc.stages).map(String) : ['build', 'test', 'deploy'], jobs = Object.keys(doc).filter((k) => !GLOBAL.includes(k) || (k === 'pages' && obj(doc[k])));
  if (!jobs.some((j) => j[0] !== '.') && !open) out.push(at(1, 'There is no job in this pipeline.'));
  const needs = new Map();
  for (const id of jobs) {
    const job = doc[id];
    if (!obj(job)) { const m = near(id, GLOBAL); if (id[0] !== '.') tell(doc, id, `“${id}” is neither a job nor a known setting.${m ? ` Write ${m}.` : ''}`); continue; }
    unknown((o, k, w) => { if (near(k, GITLAB_JOB)) tell(o, k, w); }, job, GITLAB_JOB, 'in a job');
    if (job.stage !== undefined && typeof job.stage === 'string' && ![...stages, '.pre', '.post'].includes(job.stage) && !open && !job.stage.includes('$')) { const m = near(job.stage, stages); tell(job, 'stage', `There is no stage “${job.stage}”.${m ? ` Did you mean ${m}?` : ` Add it to stages: ${stages.join(', ')}.`}`); }
    if (id[0] === '.') continue;
    if (!['script', 'trigger', 'extends', 'run'].some((k) => job[k] !== undefined) && !open) tell(doc, id, `The job “${id}” has no script.`);
    for (const e of many(job.extends)) if (!Object.hasOwn(doc, e) && !open) tell(job, 'extends', `“${id}” extends “${e}”, which does not exist.`);
    const wants = many(job.needs).map((n) => (obj(n) ? (n.pipeline || n.project || n.optional ? null : n.job) : n)).filter((n) => typeof n === 'string');
    needs.set(id, wants);
    for (const n of [...wants, ...many(job.dependencies).filter((x) => typeof x === 'string')]) if (!Object.hasOwn(doc, n.replace(/:? \[.*$/, '')) && !open) { const m = near(n, jobs); tell(job, wants.includes(n) ? 'needs' : 'dependencies', `“${id}” needs “${n}”, which does not exist.${m ? ` Did you mean ${m}?` : ''}`); }
    if (job.rules !== undefined && (job.only !== undefined || job.except !== undefined)) tell(job, 'rules', 'rules cannot stand together with only or except.');
  }
  const loop = loops(needs);
  if (loop) tell(doc[loop[0]], 'needs', `These jobs wait for each other: ${loop.join(' → ')}.`);
  return out;
}

const check = (text, { name = '' } = {}) => (/gitlab/i.test(name) ? gitlab(text) : github(text));
module.exports = { check, github, gitlab, loops };
