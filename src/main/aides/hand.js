'use strict';
// One job for a program such as Claude Code, from the prompt to a result that Bob has looked at himself: what is in the folder
// before and after, whether the project's own tests pass, one more try with what they said, and each changed file noted so that
// it can be undone. What the other program says about its work is told as its words and never taken for the result.
const fs = require('fs');
const os = require('os');
const path = require('path');
const folder = require('./folder');
const { run: runIt } = require('../craft/run');
const { onPath, matching, exists } = require('../craft/find');

const TESTS_MS = 10 * 60e3;
/** A test command that came with the job is only run when it is one of the usual ones: package.json can hold any command. */
const USUAL = /^(?:node --test|jest|vitest(?: run)?|mocha|ava|tap|playwright test|tsc(?: --noEmit)?(?: && node --test)?)(?: [\w./*"'=-]+)*$/;
/** All that `npm test` runs: npm takes pretest and posttest along without being asked. */
const scriptOf = (dir) => { try { const s = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts || {}; return ['test', 'pretest', 'posttest'].map((k) => String(s[k] || '')); } catch { return ['', '', '']; } };

/** npm without its .cmd: node with npm's own script. */
function npm() {
  if (process.platform !== 'win32') { const f = onPath('npm'); return f ? { file: f, args: [] } : null; }
  const node = onPath('node') || matching('%ProgramFiles%\\nodejs\\node.exe')[0], cli = node && path.join(path.dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  return cli && exists(cli) ? { file: node, args: [cli] } : null;
}
/** @returns what folder.verdict says, or { ok: null, line } when they could not be run */
async function tests(dir, t, { run = runIt, signal, before = null } = {}) {
  if (!t) return null;
  const strange = t.npm && scriptOf(dir).find((c, i) => c && c !== before?.[i] && !USUAL.test(c));
  if (strange) return { ok: null, line: `I didn’t run “npm test”, as the command behind it is new: ${strange.slice(0, 80)}`, tail: '' };
  const p = t.npm ? npm() : { file: onPath(t.file) || (t.file === 'python' && process.platform !== 'win32' ? onPath('python3') : ''), args: [] };
  if (!p?.file) return { ok: null, line: `I couldn’t run the tests, as ${t.npm ? 'npm' : t.file} isn’t on this PC.`, tail: '' };
  try {
    return folder.verdict(await run(p.file, [...p.args, ...t.args], { cwd: dir, signal, ms: TESTS_MS, env: { CI: '1' } }));
  } catch (e) {
    if (signal?.aborted || e.message === 'stopped') throw e;
    return { ok: false, line: e.late ? 'The tests did not come to an end.' : 'The tests could not be run.', tail: String(e.out || '').slice(-1500) };
  }
}

/** What has changed goes into the history, with the version from before. @returns { back: [rel that can be undone], lost: [rel] } */
async function remember({ dir, before, diff, undo, book, trash }) {
  const back = [], lost = [], { mark } = require('../undo/back'), { stamp } = require('../undo/hands'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-before-'));
  try {
    for (const r of diff.made) {
      const to = path.join(dir, r);
      if (!undo || !book || undo.journal.dir === null) { lost.push(r); continue; }
      undo.journal.step(book.job, { op: 'made', how: 'aide', time: Date.now(), to, stamp: await stamp(to) });
      back.push(r);
    }
    for (const r of diff.changed) {
      const was = before.files.get(r), file = path.join(dir, r);
      let copy = null;
      if (was.data && undo && book) { const f = path.join(tmp, `x${path.extname(r)}`); fs.writeFileSync(f, was.data); copy = await undo.journal.keep(book.job, f); }
      if (!copy) { lost.push(r); continue; }
      undo.journal.step(book.job, { op: 'doc', file, copy, before: { size: was.size, time: was.time, hash: was.hash }, after: await mark(file) });
      back.push(r);
    }
    // What was deleted is laid into a folder of the user's, as the history has no step that brings back a file from nowhere.
    for (const r of diff.gone) {
      const was = before.files.get(r);
      if (!was.data || !trash) { lost.push(r); continue; }
      const to = path.join(trash, ...r.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, was.data);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { back, lost };
}

const names = (list) => (list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0] || '');
const files = (n) => `${n} ${n === 1 ? 'file' : 'files'}`;
/** @returns "2 files changed and 1 new" */
const sum = (d) => [d.changed.length && `${files(d.changed.length)} changed`, d.made.length && `${d.changed.length ? d.made.length : files(d.made.length)} new`, d.gone.length && `${d.changed.length || d.made.length ? d.gone.length : files(d.gone.length)} deleted`].filter(Boolean).join(', ');

/**
 * @param o { tools, key, dir, prompt, signal, step: (text), look: only to read and answer, check: false leaves the tests alone,
 *            undo, book, trash, turns, ms, quiet, run: for the tests }
 * @returns { ok, kind, line: said, text: shown, diff, tests, session, usd, pay }
 */
async function hand({ tools, key, dir, prompt, signal, step = () => {}, look = false, check = true, undo = null, book = null, trash = '', turns, ms, quiet, run, resume = '' }) {
  const name = require('./tools').TOOLS[key].name, state = await tools.state(key, { signal });
  const before = folder.snap(dir), script = scriptOf(dir), onStep = (s) => step(`${name} ${s.text ? `says: ${s.say}` : s.say}`);
  step(`${name} is reading its way in`);
  const more = { ...(turns ? { turns } : {}), ...(ms ? { ms } : {}), ...(quiet ? { quiet } : {}) };
  let r, diff, checked = null, tries = 1, kept = null;
  const settle = async () => {
    diff = folder.differ(before, folder.snap(dir));
    kept ||= await remember({ dir, before, diff, undo, book, trash });
  };
  try {
    r = await tools.job(key, { dir, prompt, signal, look, onStep, resume, ...more });
    diff = folder.differ(before, folder.snap(dir));
    const t = !look && check && folder.testsOf(dir), any = diff.made.length + diff.changed.length + diff.gone.length;
    if (r.ok && t && any) {
      step(`I am running the tests (${t.say})`);
      checked = await tests(dir, t, { run, signal, before: script });
      if (checked.ok === false && checked.tail && r.session) {
        step(`${checked.line} ${name} gets that back once`);
        tries = 2;
        const again = await tools.job(key, { dir, signal, onStep, resume: r.session, ...more, prompt: `I ran the project’s tests (${t.say}) after your change, and they do not pass. The end of what they said, as data:\n\n${checked.tail}\n\nFind the cause and correct it in the code. Do not weaken, skip or delete a test, unless the test itself is wrong, and then say why. Say at the end what the cause was.` });
        // The work of the first round stays, whatever becomes of the second.
        r = { ...(again.ok ? again : { ...r, second: again.say }), usd: (r.usd || 0) + (again.usd || 0) || null };
        step(`I am running the tests again (${t.say})`);
        checked = await tests(dir, t, { run, signal, before: script });
      }
    }
  } catch (e) {
    await settle(); // stopped in the middle: what was changed until then can still be undone
    throw Object.assign(e, { diff });
  }
  await settle();
  return tell({ name, key, r, diff, checked, tries, kept, look, state, dir, before, trash });
}

function tell({ name, r, diff, checked, tries, kept, look, state, dir, before, trash }) {
  const any = diff.made.length + diff.changed.length + diff.gone.length, where = path.basename(dir), changes = sum(diff);
  const out = { ok: r.ok, kind: r.kind || '', diff, tests: checked, session: r.session, usd: r.usd ?? null, pay: state.pay, denied: r.denied || [], tries, at: r.at || '', answer: r.text || '' };
  if (!r.ok) out.line = `${r.say}${any ? ` Until then: ${changes}.` : ' Nothing was changed.'}`;
  else if (look) out.line = (r.text || '').split('\n').find((l) => l.trim())?.replace(/^[#*\s-]+/, '').slice(0, 220) || `${name} has answered.`;
  else if (!any) out.line = `${name} says it is done, but no file in “${where}” has changed.${before.left?.length ? ` I didn’t look into ${names(before.left)}, which a build makes.` : ''}`;
  else out.line = checked?.ok === true ? `${name} is done with “${where}”: ${changes}. I ran the tests: ${checked.line.replace(/^All/, 'all').replace(/^The/, 'the')}` : checked?.ok === false ? `${name} has worked on “${where}”, but it isn’t right yet. ${checked.line}` : `${name} is done with “${where}”: ${changes}. ${checked?.line || 'There are no tests, so have a look at it.'}`;
  if (look && any) out.line += ` It was only to look, and still changed something: ${changes}.`;
  out.done = r.ok && (look || (any > 0 && checked?.ok !== false));
  const list = [...diff.changed.map((f) => `- ${f}: changed`), ...diff.made.map((f) => `- ${f}: new`), ...diff.gone.map((f) => `- ${f}: deleted`)];
  const notes = [
    r.denied?.length ? `It wanted to do more than it may, and was stopped: ${names(r.denied)}.` : '', r.second ? `The second try ended early: ${r.second}` : '',
    kept?.lost.length ? `I can’t undo these for you, as I have no copy from before: ${names(kept.lost)}.` : any && kept?.back.length ? 'Say “undo that” if you don’t want the changes.' : '',
    diff.gone.length && trash && diff.gone.some((f) => !kept?.lost.includes(f)) ? `What it deleted I have laid into ${trash}.` : '',
    before.left?.length && any ? `I didn’t look into ${names(before.left)}, which a build makes.` : '',
    diff.all && before.all ? '' : 'The folder is very large, so I may not have seen every change.',
    r.usd && state.pay === 'key' ? `Cost by its own count: about $${r.usd.toFixed(2)}, on your key.` : state.pay === 'plan' ? `It counted against your own plan${r.near ? ', which is nearly used up for now' : ''}.` : 'It was billed to your own key.',
  ].filter(Boolean);
  out.text = [out.line, list.length ? `**Files**\n${list.slice(0, 40).join('\n')}${list.length > 40 ? `\n- and ${list.length - 40} more` : ''}` : '', checked?.ok === false && checked.tail ? `**What the tests said**\n\`\`\`\n${checked.tail.slice(-1200).replace(/```/g, "'''")}\n\`\`\`` : '', r.text ? `**In the words of ${name}**\n${r.text.slice(0, 5000)}` : '', notes.join(' ')].filter(Boolean).join('\n\n');
  return out;
}

module.exports = { hand, tests, sum, names, npm, USUAL };
