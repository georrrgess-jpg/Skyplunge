'use strict';
// Notes for whoever goes on with a project: a coding agent that opens the folder, or another chat that knows nothing of it.
// In a code project they stand in CLAUDE.md or AGENTS.md, which such programs read by themselves. What the user has written
// there is theirs: Bob only ever changes the part between his own two marks.
const fs = require('fs');
const path = require('path');
const safe = require('../safe-file');
const { next, over, nameOf } = require('./projects');
const folder = require('./folder');

const FROM = '<!-- Bob: from here on kept up to date by Bob -->', TO = '<!-- Bob: up to here -->';
/** Claude Code reads CLAUDE.md, Codex and others AGENTS.md, Gemini CLI GEMINI.md. */
const FILE = { 'claude-code': 'CLAUDE.md', codex: 'AGENTS.md', 'gemini-cli': 'GEMINI.md' };
const day = (at) => new Date(at).toISOString().slice(0, 10);

/** What the folder itself says: how to start it and how to test it. Nothing here is guessed. */
function facts(dir) {
  const out = [];
  let pkg = null;
  try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch {}
  for (const [k, say] of [['start', 'Start'], ['dev', 'Start while developing'], ['build', 'Build'], ['lint', 'Check the style']]) if (pkg?.scripts?.[k]) out.push(`- ${say}: \`npm ${k === 'start' ? '' : 'run '}${k}\``);
  const t = folder.testsOf(dir);
  if (t) out.push(`- Tests: \`${t.npm ? 'npm test' : [t.file, ...t.args].join(' ')}\``);
  return out;
}

/**
 * What other AIs have reported stands in the notes too, and those who open the folder take the notes for the user's word. So nothing
 * in there can end Bob's part early, nor call for another file, as “@~/some/file” does in CLAUDE.md.
 */
const tame = (s) => s.replace(/<!--/g, '< !--').replace(/-->/g, '-- >').replace(/(^|[\s(])@(?=[~./\\]|[a-z]:|\S*\.\.)/gim, '$1@ ');

/**
 * The notes. Short on purpose: what stands in such a file is read anew with every request.
 * @param o { dir: '' for a project without code, now }
 */
function handover(p, { dir = '', now = Date.now() } = {}) {
  const n = next(p), f = dir ? facts(dir) : [], open = p.questions.filter((q) => !q.answer), done = p.steps.filter((s) => s.state === 'done'), rest = p.steps.filter((s) => !over(s));
  const part = (title, lines) => (lines.length ? `## ${title}\n${lines.join('\n')}` : '');
  return tame([
    `# ${p.title}`, p.goal,
    part('How to run it', f),
    part('Decided, please keep to it', p.decisions.map((d) => `- ${d.text}`)),
    part('Done, as it was reported', done.map((s) => `- ${s.title}${s.result ? `: ${s.result.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`)),
    part('Next', n.step ? [`${n.step.title}, by ${n.step.who === 'you' ? 'the user' : n.step.who === 'bob' ? 'Bob' : nameOf(n.step.who).replace(/^me, with /, 'Bob with ')}.`, n.step.what, n.step.check && `It is right when: ${n.step.check}`].filter(Boolean) : ['Nothing. All steps are done.']),
    part('After that', rest.filter((s) => s !== n.step).map((s) => `- ${s.title}`)),
    part('Open questions, not to be decided alone', open.map((q) => `- ${q.text}`)),
    dir ? part('Ways of working', ['- Make the smallest change that does the job, and leave the rest as it is.', f.some((x) => /Tests/.test(x)) ? '- Run the tests before you say that it is done. Do not weaken or skip one to make it pass.' : '- Add a test for what you change, if that is possible without new dependencies.', '- Never write passwords or keys into files.']) : '',
    `State of ${day(now)}.`,
  ].filter(Boolean).join('\n\n'));
}

/** The text of the file with Bob's part put in or renewed; everything else stays as it is, letter for letter. */
function merge(was, mine) {
  const block = `${FROM}\n${mine.trim()}\n${TO}`, from = was.indexOf(FROM), to = was.indexOf(TO);
  if (from >= 0 && to > from) return was.slice(0, from) + block + was.slice(to + TO.length);
  if (from >= 0 || to >= 0) return null; // somebody has taken one of the marks out, so it is no longer clear what is Bob's
  return was.trim() ? `${was.replace(/\s*$/, '')}\n\n${block}\n` : `${block}\n`;
}
const clean = (f) => { try { return !fs.lstatSync(f).isSymbolicLink(); } catch { return true; } };

/**
 * Writes them into the folder of a code project.
 * @param who the program that they are for  @param note (file, before: text or null) is called first, for the undo
 * @returns { file, how: 'made' | 'renewed' | 'kept' }
 */
async function write(p, { dir, who = 'claude-code', note = async () => {}, now }) {
  const file = path.join(dir, FILE[who] || 'AGENTS.md');
  if (!clean(file)) return { file, how: 'kept' };
  const was = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, text = merge(was ?? '', handover(p, { dir, now }));
  if (text === null || text === was) return { file, how: 'kept' };
  await note(file, was);
  await safe.write(file, text);
  return { file, how: was === null ? 'made' : 'renewed' };
}

/** The same for a chat that knows nothing: to be pasted. */
const forChat = (p, wish = '') => `${handover(p)}\n\nThat is the state of a project that you now help with.${wish ? ` ${wish}` : ' First say in two sentences what you have understood, then do what stands under “Next”.'}`;

module.exports = { handover, merge, write, forChat, facts, FILE, FROM, TO };
