'use strict';
// Git in plain words. Each deed says what it is about to do, asks where something could be lost or seen by others, does it,
// looks whether it is really so, and tells it in one sentence. What would throw work away puts it aside first, so that it can be had back.
const fs = require('fs');
const path = require('path');
const { hide, secretFile, GONE } = require('./hidden');
const { read: conflicts, hunks } = require('./conflict');

const said = (text) => Object.assign(new Error(text), { said: true });
const NAMES = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const number = (n) => NAMES[n] || String(n);
const many = (n, one, more = `${one}s`) => `${number(n)} ${n === 1 ? one : more}`;
const list = (a, most = 4) => { const s = a.length > most ? [...a.slice(0, most - 1), `${a.length - most + 1} more`] : a; return s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s[0] || ''; };
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const base = (f) => f.split('/').at(-1);
const MAIN = /^(?:main|master|trunk|develop|production|release)$/;
const KEEP = 'refs/bob/', KEPT = 20; // where older states are kept, so that nothing is lost
const WRITES = ['pre-commit', 'prepare-commit-msg', 'commit-msg', 'post-commit'], JOINS = ['pre-merge-commit', 'prepare-commit-msg', 'commit-msg', 'post-merge'], ALWAYS = ['post-index-change', 'reference-transaction', 'pre-auto-gc']; // a project's own programs that git starts at a commit, at a merge, and at nearly everything
const DIFF = 9000; // letters of a diff for the model
const NAME = /^(?![-/.])(?!.*(?:\.\.|\/\/|@\{|\.lock(?:\/|$)))[^\s~^:?*[\\\x00-\x1f\x7f]{1,120}(?<![/.])$/;

/** Whether nothing is left in a file of what git writes into a conflict. A picture has no such marks and is never settled by that. */
function unmarked(file) {
  try { const t = fs.readFileSync(file, 'latin1'); return !t.includes('\0') && !/^(?:<{7}|>{7})(?: |\r?$)/m.test(t); } catch { return false; }
}

/** A name for a branch out of what was said: "fix the login" to fix-the-login. */
const branchName = (s) => { const t = s.trim().slice(0, 400).replace(/^["“'`]|["”'`.]$/g, ''); return NAME.test(t) ? t : t.toLowerCase().replace(/[^\p{L}\p{N}/._-]+/gu, '-').replace(/^[-/.]+|[-/.]+$/g, '').slice(0, 80); };
const url = (s) => s.replace(/^(\w+:\/\/)[^@/]*@/, '$1').replace(/\.git$/, '').replace(/^git@([^:]+):/, '$1/').replace(/^\w+:\/\//, '');

class Deeds {
  /** @param o { git, now } */
  constructor({ git, now = Date.now }) { Object.assign(this, { git, now }); }

  /** Everything about how it stands: { branch, upstream, ahead, behind, staged, changed, fresh, gone, clash, doing, empty } */
  async state(dir) {
    if (!fs.existsSync(path.join(dir, '.git'))) throw said(`${path.basename(dir)} isn’t kept with git yet. Say “start using git here” if you want that`);
    const out = await this.git.read(dir, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']), s = { branch: '', upstream: '', ahead: 0, behind: 0, staged: [], changed: [], fresh: [], gone: [], clash: [], settled: [], doing: '', empty: false }, parts = out.split('\0');
    for (let i = 0; i < parts.length; i++) {
      const l = parts[i], f = l.split(' ');
      if (l.startsWith('# branch.head ')) s.branch = l.slice(14) === '(detached)' ? '' : l.slice(14);
      else if (l.startsWith('# branch.oid ')) s.empty = /initial/.test(l), s.head = l.slice(13);
      else if (l.startsWith('# branch.upstream ')) s.upstream = l.slice(18);
      else if (l.startsWith('# branch.ab ')) [s.ahead, s.behind] = l.slice(12).split(' ').map((n) => Math.abs(Number(n)));
      else if (f[0] === '?') s.fresh.push(l.slice(2));
      else if (f[0] === 'u') { const file = f.slice(10).join(' '); (/^(?:UU|AA)$/.test(f[1]) && unmarked(path.join(dir, file)) ? s.settled : s.clash).push(file); }
      else if (f[0] === '1' || f[0] === '2') {
        const file = f.slice(f[0] === '1' ? 8 : 9).join(' ');
        if (f[0] === '2') i++; // its old name
        if (f[1][0] !== '.') s.staged.push(file);
        if (f[1][1] === 'D') s.gone.push(file);
        else if (f[1][1] !== '.') s.changed.push(file);
      }
    }
    const own = path.join(dir, '.git'), at = fs.statSync(own).isFile() ? path.resolve(dir, /^gitdir: (.+)$/m.exec(fs.readFileSync(own, 'utf8'))?.[1].trim() || '.git') : own; // a second folder of the same project has only a note there
    const has = (n) => fs.existsSync(path.join(at, n));
    s.doing = has('MERGE_HEAD') ? 'merge' : has('rebase-merge') || has('rebase-apply') ? 'rebase' : has('CHERRY_PICK_HEAD') ? 'cherry-pick' : has('REVERT_HEAD') ? 'revert' : '';
    s.open = [...new Set([...s.staged, ...s.changed, ...s.gone, ...s.fresh, ...s.clash, ...s.settled])];
    return s;
  }

  async status(dir) {
    const s = await this.state(dir), on = s.branch ? `You’re on ${s.branch}` : 'You’re not on any branch right now';
    if (s.clash.length) return { said: `${on}, in the middle of a ${s.doing || 'merge'}. ${upper(many(s.clash.length, 'file'))} ${s.clash.length === 1 ? 'has' : 'have'} a conflict: ${list(s.clash.map(base))}.`, state: s };
    if (s.settled.length) return { said: `${on}, in the middle of a ${s.doing || 'merge'}. The conflicts are settled, so say “finish the ${s.doing || 'merge'}”.`, state: s };
    const bits = [s.changed.length && `${many(s.changed.length, 'changed file')}`, s.fresh.length && `${many(s.fresh.length, 'new file')}`, s.gone.length && `${many(s.gone.length, 'deleted file')}`].filter(Boolean), only = s.staged.length && !bits.length ? `${many(s.staged.length, 'file')} ready to commit` : '';
    const sync = s.upstream ? [s.ahead && `${many(s.ahead, 'commit')} to push`, s.behind && `${many(s.behind, 'commit')} to pull`].filter(Boolean).join(' and ') : s.empty ? '' : 'not on a server yet';
    return { said: `${on}. ${only ? upper(only) : bits.length ? `${upper(list(bits))}${s.staged.length ? `, ${number(s.staged.length)} of them ready to commit` : ''}` : 'Everything is committed'}${sync ? `, ${sync}` : ''}.`, detail: s.open.slice(0, 20).map((f) => `- ${f}`).join('\n'), known: s.open.length ? `Not committed: ${s.open.slice(0, 40).join(', ')}` : '', state: s };
  }

  async branches(dir) {
    const out = await this.git.read(dir, ['for-each-ref', 'refs/heads', '--sort=-committerdate', '--format=%(refname:short)%09%(committerdate:relative)%09%(subject)']), rows = out.split('\n').filter(Boolean).map((l) => l.split('\t')), { branch } = await this.state(dir);
    if (!rows.length) return { said: 'There are no branches yet; the first commit makes one.' };
    return { said: `You’re on ${branch || 'no branch'}. ${rows.length === 1 ? 'It’s the only one.' : `The others are ${list(rows.map((r) => r[0]).filter((n) => n !== branch), 5)}.`}`, known: rows.slice(0, 30).map((r) => `${r[0]}: ${r[1]}, “${r[2]}”`).join('\n'), detail: rows.slice(0, 20).map((r) => `- **${r[0]}**, ${r[1]}: ${hide(r[2])}`).join('\n') };
  }

  async commits(dir, args) {
    const out = await this.git.read(dir, ['log', '--no-color', '-z', '--format=%h%x09%an%x09%ar%x09%s', ...args]).catch((e) => { if (/does not have any commits|bad default revision/.test(e.git || '')) return ''; throw e; });
    return out.split('\0').filter(Boolean).map((l) => { const [id, who, when, ...s] = l.split('\t'); return { id, who, when, what: hide(s.join(' ')).replace(/\s+/g, ' ') }; });
  }

  async log(dir, { n = 8, file = '' } = {}) {
    const all = await this.commits(dir, [`-${n}`, ...(file ? ['--follow', '--', file] : [])]);
    if (!all.length) return { said: file ? `Nothing about ${file} has been committed.` : 'Nothing has been committed there yet.' };
    return { said: `The last ${all.length === 1 ? 'one is' : `${number(all.length)} go back to ${all.at(-1).when}`}. Newest: “${all[0].what}”, ${all[0].when}.`, known: all.map((c) => `${c.id} ${c.when}, ${c.who}: ${c.what}`).join('\n'), detail: all.map((c) => `- \`${c.id}\` ${c.what} (${c.who}, ${c.when})`).join('\n') };
  }

  /** What the user did since midnight, or since yesterday's or a week ago: their own commits on all branches, and what is still open. */
  async today(dir, { days = 0 } = {}) {
    const s = await this.state(dir), at = new Date(this.now());
    at.setHours(0, 0, 0, 0);
    at.setDate(at.getDate() - days);
    const me = await this.git.read(dir, ['config', 'user.email'], { fine: [1] }).catch(() => ''), mine = s.empty ? [] : await this.commits(dir, ['--branches', `--since=${Math.floor(at / 1000)}`, ...(me ? ['--fixed-strings', `--author=<${me}>`] : []), '-40']);
    const when = days ? (days === 1 ? 'Since yesterday' : 'This week') : 'Today', open = s.open.length ? `${many(s.open.length, 'file')} ${s.open.length === 1 ? 'isn’t' : 'aren’t'} committed yet: ${list(s.open.map(base))}` : '';
    const stat = s.empty ? '' : await this.git.read(dir, ['diff', 'HEAD', '--shortstat', '--no-ext-diff', '--no-textconv']).catch(() => '');
    if (!mine.length && !open) return { said: `Nothing in ${path.basename(dir)}${days ? (days === 1 ? ' since yesterday' : ' this week') : ' today'}, and everything is committed.` };
    return { said: mine.length ? `${when} you made ${many(mine.length, 'commit')}: ${list(mine.map((c) => `“${c.what}”`), 3)}.${open ? ` ${upper(open)}.` : ''}` : `${upper(open)}.`, detail: [mine.length && mine.map((c) => `- \`${c.id}\` ${c.what}`).join('\n'), s.open.length && `Not committed (${stat.trim() || 'new files'}):\n${s.open.slice(0, 20).map((f) => `- ${f}`).join('\n')}`].filter(Boolean).join('\n\n'), known: [mine.map((c) => `${c.id} ${c.what}`).join('\n'), s.open.join(', ')].filter(Boolean).join('\nnot committed: ') };
  }

  /** A diff for the model: no files of keys, no lock files, no keys in the text, and the long ones cut. */
  async trimmed(dir, args = ['HEAD'], files = [], most = DIFF) {
    const ok = files.filter((f) => !secretFile(f)), quiet = /(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.lock|go\.sum|\.min\.\w+|\.map|\.snap|\.svg)$/;
    if (files.length && !ok.length) return '';
    const out = await this.git.read(dir, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '-U2', '-M', ...args, '--', ...ok]), parts = out.split(/^(?=diff --git )/m).filter(Boolean).filter((p) => !secretFile(/^diff --git a\/(.+?) b\//.exec(p)?.[1] || ''));
    const share = Math.max(400, Math.floor(most / Math.max(1, parts.length)));
    return hide(parts.map((p) => {
      const name = /^diff --git a\/(.+?) b\//.exec(p)?.[1] || '', text = p.replace(/^diff --git .*\n(?:(?:index|old mode|new mode|similarity|---) .*\n)*/, '').replace(/^\+\+\+ .*\n/m, '');
      if (quiet.test(name)) return `# ${name}: made by a tool\n`;
      return `# ${name}\n${text.length > share ? `${text.slice(0, share)}\n… ${text.split('\n').length} lines in all\n` : text}`;
    }).join('')).slice(0, most * 1.2);
  }

  // --- what changes something ---------------------------------------------------------------------------------------
  /** Remembers where a branch stood under a name of Bob's own, where git never clears it away. @returns the short id */
  async backup(dir, ref = 'HEAD', what = 'state') {
    const id = await this.git.read(dir, ['rev-parse', '--verify', `${ref}^{commit}`]);
    await this.git.write(dir, ['update-ref', `${KEEP}${this.now().toString(36)}-${what.replace(/[^\w-]+/g, '-').slice(0, 40)}`, id]);
    const old = (await this.git.read(dir, ['for-each-ref', KEEP, '--sort=-refname', '--format=%(refname)'])).split('\n').filter(Boolean).slice(KEPT);
    for (const r of old) await this.git.write(dir, ['update-ref', '-d', r]);
    return id.slice(0, 7);
  }

  /** In a question about something that starts the project's own programs, which ones. */
  async aware(dir, hooks) {
    const { hooks: there, programs } = await this.git.starts(dir, [...new Set([...hooks, ...ALWAYS])]);
    return `${there.length ? ` Its own check (${list(there)}) runs with it.` : ''}${programs.length ? ` Careful: this project also starts a program of its own (${list(programs)}).` : ''}`;
  }

  /** What a commit would take: what is staged if there is any, or else everything but files of keys. */
  async ready(dir, { only = [] } = {}) {
    const s = await this.state(dir);
    if (s.clash.length) throw said(`there ${s.clash.length === 1 ? 'is still a conflict' : 'are still conflicts'} in ${list(s.clash.map(base))}; settle that first`);
    if (s.settled.length) throw said(`the conflicts are settled; say “finish the ${s.doing || 'merge'}”`);
    const wanted = (f) => !only.length || only.some((o) => f === o || f.startsWith(`${o.replace(/\/$/, '')}/`)), all = s.staged.length && !only.length ? s.staged : s.open.filter(wanted), keys = all.filter(secretFile), files = all.filter((f) => !secretFile(f));
    if (!files.length) throw said(keys.length ? `only ${list(keys)} has changed, which holds keys, so I don’t commit it` : only.length ? 'nothing has changed in those files' : s.doing === 'merge' ? 'everything is settled; say “finish the merge”' : 'there’s nothing to commit, everything is saved already');
    // Keys in the middle of the code are found before they are on a server, where they would have to be made anew.
    const risky = [];
    for (const f of files.slice(0, 200)) { try { const file = path.join(dir, f), st = fs.lstatSync(file); if (st.isFile() && st.size < 400000 && !/(?:^|\/)(?:tests?|fixtures|__tests__)\/|\.(?:md|lock)$|lock\.json$/i.test(f)) { const t = fs.readFileSync(file, 'utf8'); if (!t.includes(GONE) && !t.includes('\0') && hide(t).includes(GONE)) risky.push(f); } } catch {} }
    return { state: s, files, keys, risky, staged: s.staged.length > 0 && !only.length, rest: s.staged.length && !only.length ? s.open.length - s.staged.length : 0 };
  }

  async commit(dir, message, { ask, ready = null, signal, only = [] }) {
    const r = ready || await this.ready(dir, { only }), { state: s } = r, text = message.replace(/\r/g, '').trim();
    if (!text) throw said('it needs a few words about what changed');
    const title = text.split('\n')[0];
    const q = `Commit ${r.files.length === 1 ? base(r.files[0]) : `${number(r.files.length)} files (${list(r.files.map(base), 3)})`} ${s.branch ? `on ${s.branch} ` : ''}as “${title}”?${r.keys.length ? ` ${list(r.keys)} stays out, it holds keys.` : ''}${r.risky.length ? ` There seems to be a key or password written in ${list(r.risky)}.` : ''}${r.rest ? ` ${upper(many(r.rest, 'other changed file'))} ${r.rest === 1 ? 'stays' : 'stay'} open.` : ''}${await this.aware(dir, WRITES)}`;
    if (!(await ask(q, { always: r.risky.length > 0 }))) return null;
    const before = s.empty ? '' : s.head;
    // While the question was open they may have gone on working.
    const now = await this.state(dir);
    if (now.head !== s.head || now.branch !== s.branch) throw said('something else was committed meanwhile, so I didn’t');
    if (r.staged && now.staged.join('\n') !== s.staged.join('\n')) throw said('what is ready to commit has changed meanwhile, so I didn’t');
    if (!r.staged) await this.git.write(dir, ['add', '-A', '--', ...r.files.map((f) => `:(literal)${f}`)], { trusted: true, signal });
    // With keys among what was staged, only the others are taken.
    const args = r.staged && r.keys.length ? ['--', ...r.files.map((f) => `:(literal)${f}`)] : [];
    try {
      await this.git.write(dir, ['commit', '-F', '-', '--cleanup=strip', ...args], { trusted: true, signal, input: `${text}\n` });
    } catch (e) {
      if (!r.staged && !s.empty) await this.git.write(dir, ['reset', '-q', '--', ...r.files.map((f) => `:(literal)${f}`)]).catch(() => {}); // as it was
      const hook = e.code && !/^(?:fatal|error):/m.test(e.git || '') || /hook|husky|lint-staged/i.test(e.git || '');
      throw Object.assign(said(hook ? `its own check said no, so nothing was committed: ${hide((e.git || '').split('\n').find((l) => /error|fail|✖|problem/i.test(l)) || (e.git || '').trim().split('\n').at(-1) || '').trim().slice(0, 200)}` : e.message), { output: e.git });
    }
    const id = await this.git.read(dir, ['rev-parse', 'HEAD']);
    if (id === before) throw said('git said yes, but there is no new commit');
    return { said: `Committed ${many(r.files.length, 'file')} as “${title}”.`, id, undo: 'commit', head: id };
  }

  /** Whether a commit is on a server already, where others may have it. */
  async published(dir, ref = 'HEAD') { return !!(await this.git.read(dir, ['branch', '-r', '--contains', ref]).catch(() => '')).trim(); }

  async undoCommit(dir, { ask, n = 1 }) {
    const s = await this.state(dir);
    if (s.empty) throw said('there is no commit yet');
    if (s.doing) throw said(`you’re in the middle of a ${s.doing}; finish or stop that first`);
    const all = await this.commits(dir, [`-${n + 1}`]), gone = all.slice(0, n), what = list(gone.map((c) => `“${c.what}”`), 3);
    if (all.length <= n) throw said(n === 1 ? 'that is the very first commit, so there is nothing before it to go back to' : `there are only ${number(all.length)} commits`);
    if ((await this.git.read(dir, ['rev-list', '--parents', '-1', 'HEAD'])).split(' ').length > 2 && n === 1) {
      if (!(await ask(`The last commit, ${what}, brought two branches together. Shall I add one that takes it back?${await this.aware(dir, WRITES)}`))) return null;
      await this.git.write(dir, ['revert', '--no-edit', '-m', '1', 'HEAD'], { trusted: true });
      return { said: 'That merge is taken back by a new commit.' };
    }
    if (await this.published(dir)) {
      if (!(await ask(`${what} ${n === 1 ? 'is' : 'are'} on the server already, where others may have ${n === 1 ? 'it' : 'them'}. The safe way is a new commit that takes ${n === 1 ? 'it' : 'them'} back. Shall I do that?${await this.aware(dir, WRITES)}`))) return null;
      try { await this.git.write(dir, ['revert', '--no-edit', `HEAD~${n}..HEAD`], { trusted: true }); } catch (e) { await this.git.write(dir, ['revert', '--abort']).catch(() => {}); throw said(`that can’t be taken back cleanly, because later changes touch the same lines, so I left it (${e.message})`); }
      return { said: `Taken back with ${n === 1 ? 'a new commit' : 'new commits'}. It isn’t pushed yet.` };
    }
    if (!(await ask(`Undo ${n === 1 ? 'the last commit' : `the last ${number(n)} commits`}, ${what}? The changes themselves stay in your files.`))) return null;
    const id = await this.backup(dir, 'HEAD', 'before-undo');
    await this.git.write(dir, ['reset', '--soft', `HEAD~${n}`]);
    if ((await this.git.read(dir, ['rev-parse', '--short=7', 'HEAD'])).slice(0, 7) === id) throw said('git didn’t go back');
    return { said: `${n === 1 ? 'The commit is' : 'The commits are'} undone. The changes are still there, ready to be committed again.`, back: id };
  }

  async reword(dir, message, { ask }) {
    if (await this.published(dir)) throw said('that commit is on the server already; changing its words would make trouble for everybody who has it');
    const [last] = await this.commits(dir, ['-1']);
    if (!last) throw said('there is no commit yet');
    if (!(await ask(`Change the words of the last commit from “${last.what}” to “${message}”?${await this.aware(dir, [...WRITES, 'post-rewrite'])}`))) return null;
    await this.backup(dir, 'HEAD', 'before-reword');
    await this.git.write(dir, ['commit', '--amend', '--only', '-F', '-'], { trusted: true, input: `${message}\n` });
    return { said: `It’s called “${message}” now.` };
  }

  async create(dir, name, { from = '' } = {}) {
    const b = branchName(name);
    if (!NAME.test(b)) throw said('that can’t be a name of a branch');
    await this.git.write(dir, ['switch', '-c', b, ...(from ? [await this.ref(dir, from)] : [])]);
    return { said: `You’re on a new branch, ${b}.${(await this.state(dir)).open.length ? ' Your open changes came along.' : ''}`, undo: 'branch', branch: b };
  }

  /** The branch that somebody means: by its name, or "the login one". */
  async ref(dir, said_, { local = false } = {}) {
    const all = (await this.git.read(dir, ['for-each-ref', 'refs/heads', ...(local ? [] : ['refs/remotes', 'refs/tags']), '--format=%(refname:short)'])).split('\n').filter((n) => n && !/\/HEAD$|^origin$|^(?:origin\/)?-/.test(n)), t = said_.trim().replace(/^["“'`]|["”'`.]$/g, ''), low = branchName(t).toLowerCase();
    const near = [(n) => n === t, (n) => n.toLowerCase() === low, (n) => n.toLowerCase().replace(/^origin\//, '') === low, (n) => n.toLowerCase().split('/').at(-1) === low, (n) => n.toLowerCase().includes(low)].map((f) => all.filter(f)).find((x) => x.length);
    if (near?.length === 1 || near?.[0] === t) return near[0];
    if (near) throw said(`several branches could be meant: ${list(near)}`);
    if (!local && /^[\da-f]{7,40}$|^HEAD(?:[~^]\d*)*$/i.test(t)) return (await this.git.read(dir, ['rev-parse', '--verify', `${t}^{commit}`]));
    throw said(`there’s no branch called ${t}${all.length ? `; there is ${list(all.filter((n) => !n.startsWith('origin/')), 5)}` : ''}`);
  }

  async switch(dir, name, { ask }) {
    const s = await this.state(dir), b = await this.ref(dir, name), short = b.replace(/^origin\//, '');
    if (short === s.branch) return { said: `You’re on ${short} already.` };
    const args = b === short ? ['switch', short] : ['switch', '--track', '-c', short, b], { programs } = await this.git.starts(dir);
    if (programs.length && !(await ask(`Switch to ${short}?${await this.aware(dir, ['post-checkout'])}`))) return null;
    try {
      await this.git.write(dir, args, { trusted: programs.length > 0 });
    } catch (e) {
      if (!/write over/.test(e.message)) throw e;
      if (!(await ask(`Your open changes are in the way of ${short}. Shall I put them aside and switch? They come back when you say “bring my changes back”.`))) return null;
      await this.stash(dir, `on ${s.branch}, before switching to ${short}`);
      await this.git.write(dir, args, { trusted: programs.length > 0 });
    }
    return { said: `You’re on ${short} now.`, undo: 'switch', from: s.branch };
  }

  async deleteBranch(dir, name, { ask }) {
    const s = await this.state(dir), b = await this.ref(dir, name, { local: true });
    if (b === s.branch) throw said(`you’re on ${b} right now; switch to another one first`);
    if (MAIN.test(b) && !(await ask(`${b} is the main branch of this project. Do you really want to delete it?`, { always: true }))) return null;
    const only = await this.commits(dir, [b, '--not', '--exclude', b, '--branches', '--remotes', '-50']);
    if (!(await ask(`Delete the branch ${b}?${only.length ? ` ${upper(many(only.length, 'commit'))} on it ${only.length === 1 ? 'is' : 'are'} nowhere else: ${list(only.map((c) => `“${c.what}”`), 3)}. I keep a hidden copy.` : ' All that is on it is in other branches too.'}`, { always: true }))) return null;
    const id = await this.backup(dir, `refs/heads/${b}`, `branch-${b}`);
    await this.git.write(dir, ['branch', '-D', '--', b]);
    return { said: `${b} is gone. If you want it back, say “bring back the branch ${b}”.`, undo: 'deleted', branch: b, id };
  }

  async stash(dir, why = 'put aside') {
    const s = await this.state(dir);
    if (!s.open.length) return { said: 'There’s nothing open that could be put aside.' };
    if (s.clash.length || s.settled.length) throw said(`you’re in the middle of a ${s.doing || 'merge'}; finish or stop that first`);
    await this.git.write(dir, ['stash', 'push', '--include-untracked', '-m', `Bob: ${why}`]);
    const left = await this.state(dir);
    if (left.open.length) throw said(`${list(left.open.map(base))} could not be put aside`);
    return { said: `Your changes in ${many(s.open.length, 'file')} are put aside. Say “bring my changes back” to have them again.`, undo: 'stash', files: s.open };
  }

  async unstash(dir) {
    const all = (await this.git.read(dir, ['stash', 'list', '--format=%gd%x09%s'])).split('\n').filter(Boolean);
    if (!all.length) return { said: 'Nothing is put aside there.' };
    const was = (await this.state(dir)).open;
    try {
      await this.git.write(dir, ['stash', 'pop', '--index'], {});
    } catch {
      try { await this.git.write(dir, ['stash', 'pop']); } catch (e) {
        const { clash } = await this.state(dir);
        throw said(clash.length ? `they’re back, but ${list(clash.map(base))} has a conflict with what is there now. Say “explain the conflicts”; the copy that was put aside is kept too` : `they don’t fit over what is there now (${e.message}); they stay put aside`);
      }
    }
    const open = (await this.state(dir)).open.filter((f) => !was.includes(f));
    return { said: `Your changes are back${open.length ? `: ${list(open.map(base))}` : ''}.${all.length > 1 ? ` ${upper(many(all.length - 1, 'other one'))} ${all.length === 2 ? 'is' : 'are'} still put aside.` : ''}` };
  }

  async unstage(dir, files = []) {
    const s = await this.state(dir), which = files.length ? s.staged.filter((f) => files.includes(f)) : s.staged;
    if (!which.length) return { said: files.length ? `${list(files)} isn’t marked for the next commit.` : 'Nothing is marked for the next commit.' };
    await this.git.write(dir, s.empty ? ['rm', '-q', '--cached', '--', ...which.map((f) => `:(literal)${f}`)] : ['reset', '-q', '--', ...which.map((f) => `:(literal)${f}`)]);
    return { said: `${list(which.map(base))} ${which.length === 1 ? 'is' : 'are'} out of the next commit. The changes stay in the file${which.length === 1 ? '' : 's'}.` };
  }

  /** Brings back a file that was deleted: a moment ago, or in some commit. Nothing that is there is written over. */
  async restore(dir, name, { ask }) {
    const s = await this.state(dir), here = new Set(s.gone);
    for (const f of (s.empty ? '' : await this.git.read(dir, ['diff', '--cached', '--name-only', '--diff-filter=D', '--no-ext-diff'])).split('\n').filter(Boolean)) here.add(f);
    const low = (name || '').toLowerCase().replace(/\\/g, '/').replace(/^the /, ''), fits = (f) => !low || f.toLowerCase() === low || base(f).toLowerCase() === low || base(f).toLowerCase().replace(/\.\w+$/, '') === low;
    let found = [...here].filter(fits), from = 'HEAD';
    if (!found.length && low) {
      const out = await this.git.read(dir, ['log', '--diff-filter=D', '--name-only', '--no-renames', '--format=%x01%H', '-400']);
      for (const part of out.split('\u0001').filter(Boolean)) { const [id, ...files] = part.split('\n').filter(Boolean), hit = files.filter((f) => fits(f) && !fs.existsSync(path.join(dir, f))); if (hit.length) { found = hit; from = `${id}^`; break; } }
    }
    if (!found.length) throw said(low ? `I find no deleted file called ${name}` : 'no file that git knows is missing');
    if (found.length > 1 && !(await ask(`Bring back ${number(found.length)} deleted files: ${list(found.map(base))}?`))) return null;
    await this.git.write(dir, ['restore', `--source=${from}`, '--staged', '--worktree', '--', ...found.map((f) => `:(literal)${f}`)]);
    const missing = found.filter((f) => !fs.existsSync(path.join(dir, f)));
    if (missing.length) throw said(`${list(missing)} didn’t come back`);
    return { said: `${list(found.map(base))} ${found.length === 1 ? 'is' : 'are'} back${from === 'HEAD' ? ', as it was in the last commit' : ', as it was before it was deleted'}.`, files: found };
  }

  /** The last commit was meant for another branch: it goes there, and leaves this one. */
  async moveCommit(dir, name, { ask }) {
    const s = await this.state(dir), [last] = await this.commits(dir, ['-1']);
    if (!last || !s.branch) throw said('there is no commit on a branch here');
    if (await this.published(dir)) throw said(`“${last.what}” is on the server already, so I leave ${s.branch} as it is. I can copy it to the other branch, if you say “copy the last commit to ${name}”`);
    if ((await this.commits(dir, ['-2'])).length < 2) throw said('that is the very first commit');
    const b = await this.ref(dir, name, { local: true }).catch(() => ''), to = b || branchName(name);
    if (to === s.branch) throw said(`it is on ${to} already`);
    if (!(await ask(`Move “${last.what}” from ${s.branch} to ${b ? to : `a new branch, ${to}`}?${s.open.length ? ' Your open changes stay with you.' : ''}`))) return null;
    const id = await this.git.read(dir, ['rev-parse', 'HEAD']);
    await this.backup(dir, 'HEAD', 'before-move');
    if (!b) {
      // The new branch begins right there, and only the old one goes back a step.
      await this.git.write(dir, ['switch', '-c', to]);
      await this.git.write(dir, ['update-ref', `refs/heads/${s.branch}`, `${id}~1`, id]);
      return { said: `“${last.what}” is on ${to} now, and you too. ${s.branch} is as it was before.` };
    }
    const aside = s.open.length > 0;
    if (aside) await this.stash(dir, 'while a commit moved');
    try {
      await this.git.write(dir, ['switch', b]);
      await this.git.write(dir, ['cherry-pick', id]);
    } catch (e) {
      await this.git.write(dir, ['cherry-pick', '--abort']).catch(() => {});
      await this.git.write(dir, ['switch', s.branch]).catch(() => {});
      if (aside) await this.git.write(dir, ['stash', 'pop']).catch(() => {});
      throw said(`it doesn’t fit onto ${b}, as the same lines are different there. Everything is as it was (${e.message})`);
    }
    await this.git.write(dir, ['update-ref', `refs/heads/${s.branch}`, `${id}~1`, id]);
    const back = aside ? await this.unstash(dir).then(() => '', (e) => ` One thing: ${e.message}.`) : '';
    return { said: `“${last.what}” is on ${b} now, and you too. ${s.branch} is as it was before.${back}` };
  }

  /** Throws away what is not committed. In truth it is put aside, so that a second thought is no disaster. */
  async discard(dir, { ask, files = [] }) {
    const s = await this.state(dir), which = files.length ? s.open.filter((f) => files.includes(f)) : s.open;
    if (!which.length) return { said: files.length ? `${list(files)} has no open changes.` : 'There are no open changes.' };
    if (s.doing) throw said(`you’re in the middle of a ${s.doing}; say “stop the ${s.doing}” to go back`);
    if (!(await ask(`Throw away your open changes in ${list(which.map(base))}${which.some((f) => s.fresh.includes(f)) ? `, with ${many(which.filter((f) => s.fresh.includes(f)).length, 'new file')} that ${which.filter((f) => s.fresh.includes(f)).length === 1 ? 'was' : 'were'} never committed` : ''}? I keep a copy aside, just in case.`, { always: true }))) return null;
    await this.git.write(dir, ['stash', 'push', '--include-untracked', '-m', 'Bob: thrown away', ...(files.length ? ['--', ...which.map((f) => `:(literal)${f}`)] : [])]);
    return { said: `${files.length ? list(which.map(base)) : 'Everything'} is back to the last commit. A copy is put aside: say “bring my changes back” if you miss something.`, undo: 'stash' };
  }

  /** `reset --hard` to an earlier state. */
  async goBack(dir, to, { ask }) {
    const s = await this.state(dir), id = await this.ref(dir, to), lost = await this.commits(dir, [`${id}..HEAD`, '-60']), shared = lost.length && (await this.published(dir));
    if (!(await ask(`Set ${s.branch || 'the project'} back to ${/^[\da-f]{40}$/.test(id) ? `“${(await this.commits(dir, ['-1', id]))[0].what}”` : id}?${lost.length ? ` ${upper(many(lost.length, 'commit'))} would be gone from it: ${list(lost.map((c) => `“${c.what}”`), 3)}.` : ''}${s.open.length ? ` Your open changes in ${many(s.open.length, 'file')} go too.` : ''}${shared ? ' Some of that is on the server, where it stays.' : ''} I keep a copy of all of it.`, { always: true }))) return null;
    const had = s.open.length ? await this.stash(dir, 'before going back') : null, was = await this.backup(dir, 'HEAD', 'before-reset');
    await this.git.write(dir, ['reset', '--hard', id]);
    return { said: `Done, ${s.branch || 'it'} is back there. The state before is kept as ${was}${had ? ', and your open changes are put aside' : ''}.`, undo: 'reset', id: was };
  }

  async fetch(dir) { await this.git.write(dir, ['fetch', '--quiet', '--no-recurse-submodules'], { cloud: true }); }

  async pull(dir, { ask }) {
    let s = await this.state(dir);
    if (!s.upstream) throw said(`${s.branch || 'this'} isn’t connected to a branch on a server`);
    if ((await this.git.starts(dir)).programs.length && !(await ask(`Get the newest from ${s.upstream}?${await this.aware(dir, [])}`))) return null;
    await this.fetch(dir);
    s = await this.state(dir);
    if (!s.behind) return { said: `You have the newest already.${s.ahead ? ` ${upper(many(s.ahead, 'commit'))} of yours ${s.ahead === 1 ? 'is' : 'are'} not pushed yet.` : ''}` };
    const news = await this.commits(dir, ['HEAD..@{upstream}', '-30']);
    if (!s.ahead) { await this.git.write(dir, ['merge', '--ff-only', '@{upstream}']); return { said: `Got ${many(news.length, 'new commit')}: ${list(news.map((c) => `“${c.what}”`), 3)}.` }; }
    if (!(await ask(`You have ${many(s.ahead, 'commit')} that the server doesn’t, and it has ${many(s.behind, 'commit')} that you don’t. Shall I bring the two together?${await this.aware(dir, JOINS)}`))) return null;
    return this.join(dir, '@{upstream}', 'what is on the server');
  }

  async merge(dir, name, { ask }) {
    const s = await this.state(dir), b = await this.ref(dir, name), news = await this.commits(dir, [`HEAD..${b}`, '-60']);
    if (!news.length) return { said: `All of ${b} is in ${s.branch} already.` };
    if (s.changed.length || s.staged.length) throw said('commit or put aside your open changes first, then I can bring the two together');
    if (!(await ask(`Bring ${b} into ${s.branch}? That is ${many(news.length, 'commit')}.${await this.aware(dir, JOINS)}`))) return null;
    return this.join(dir, b, b);
  }
  async join(dir, ref, name) {
    const was = await this.backup(dir, 'HEAD', 'before-merge');
    try { await this.git.write(dir, ['merge', '--no-edit', ref], { trusted: true }); } catch (e) {
      const { clash } = await this.state(dir);
      if (!clash.length) throw e;
      return { said: `${upper(name)} and yours changed the same lines in ${list(clash.map(base))}. Say “explain the conflicts”, “solve the conflicts”, or “stop the merge”.`, clash };
    }
    return { said: `Done, ${name} is in.`, undo: 'reset', id: was };
  }

  /** Stops a merge, rebase or the like in the middle, and goes back to before. */
  async stop(dir, { ask }) {
    const { doing } = await this.state(dir);
    if (!doing) return { said: 'Nothing is under way there that I could stop.' };
    if (!(await ask(`Stop the ${doing} and go back to before it? What you have settled in it so far is lost.`, { always: true }))) return null;
    await this.git.write(dir, [doing, '--abort']);
    return { said: `The ${doing} is off, and everything is as it was before.` };
  }

  /** The commit that a merge ends with, once every conflict is settled. */
  async finish(dir, { ask }) {
    const s = await this.state(dir);
    if (!s.doing) return { said: 'There’s no merge under way.' };
    if (s.clash.length) throw said(`there ${s.clash.length === 1 ? 'is still a conflict' : 'are still conflicts'} in ${list(s.clash.map(base))}`);
    if (!(await ask(`Finish the ${s.doing} on ${s.branch || 'this branch'} now?${await this.aware(dir, [...WRITES, s.doing === 'merge' ? 'post-merge' : 'post-rewrite'])}`))) return null;
    // Only now does git hear that they are settled, so that "undo that" can bring a conflict back until then.
    if (s.settled.length) await this.git.write(dir, ['add', '--', ...s.settled.map((f) => `:(literal)${f}`)], { trusted: true });
    await this.git.write(dir, s.doing === 'merge' ? ['commit', '--no-edit'] : [s.doing, '--continue'], { trusted: true });
    const now = await this.state(dir);
    return { said: now.doing ? `That part is done, and the next one ${now.clash.length ? `has a conflict in ${list(now.clash.map(base))}` : 'is under way'}.` : `The ${s.doing} is finished.` };
  }

  /** The files with conflicts, each { file, doc: see ./conflict.js }, and what the sides are called. */
  async clashes(dir) {
    const s = await this.state(dir), name = async (ref) => (await this.git.read(dir, ['name-rev', '--name-only', '--refs=refs/heads/*', '--refs=refs/remotes/*', ref]).catch(() => '')).replace(/[~^].*$/, '').replace(/^(?:remotes\/)?origin\//, ''), other = { merge: 'MERGE_HEAD', 'cherry-pick': 'CHERRY_PICK_HEAD', rebase: 'REBASE_HEAD', revert: 'REVERT_HEAD' }[s.doing];
    const marked = s.clash.map((file) => { try { const doc = conflicts(fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')); return { file, doc, n: hunks(doc).length }; } catch { return { file, doc: null, n: 0 }; } });
    const theirs = other ? await name(other) : '', mine = s.branch || (s.doing === 'rebase' ? 'the branch below' : 'yours');
    return { state: s, files: marked, names: { ours: mine, theirs: theirs && theirs !== 'undefined' ? theirs : 'the other side' } };
  }

  async push(dir, { ask, force = false }) {
    const s = await this.state(dir), remote = (await this.git.read(dir, ['config', `branch.${s.branch}.remote`], { fine: [1] }).catch(() => '')) || (await this.git.read(dir, ['remote'])).split('\n').filter(Boolean).sort((a, b) => (b === 'origin') - (a === 'origin'))[0];
    if (!s.branch) throw said('you’re not on a branch');
    if (s.empty) throw said('there is no commit yet that could be pushed');
    if (!remote || remote === '.') throw said('this project has no server yet; make an empty repository on GitHub and tell me its address');
    const at = list([...new Set((await this.git.read(dir, ['remote', 'get-url', '--push', '--all', remote])).split('\n').filter(Boolean).map(url))], 99), to = s.upstream ? s.upstream.slice(remote.length + 1) : s.branch, target = `${remote}/${to}`;
    const news = await this.commits(dir, s.upstream ? ['@{upstream}..HEAD', '-100'] : ['HEAD', '--not', `--remotes=${remote}`, '-100']);
    if (s.upstream && !news.length && !s.behind) return { said: 'Everything is on the server already.' };
    const what = `${many(news.length, 'commit')}${news.length ? ` (${list(news.map((c) => `“${c.what}”`), 3)})` : ''}`, aware = await this.aware(dir, ['pre-push']);
    const args = ['push', ...(s.upstream ? [] : ['--set-upstream'])];
    if (force) {
      await this.fetch(dir).catch(() => {});
      const there = await this.git.read(dir, ['rev-parse', '--verify', '-q', `refs/remotes/${target}`], { fine: [1] }).catch(() => '');
      if (!there) throw said('that branch isn’t on the server yet, so a normal push is enough');
      const lost = await this.commits(dir, [`HEAD..refs/remotes/${target}`, '-60']);
      if (!lost.length) return this.push(dir, { ask });
      if (!(await ask(`Overwrite ${to} on ${at}? ${upper(many(lost.length, 'commit'))} there would be gone for everybody: ${list(lost.map((c) => `“${c.what}” by ${c.who}`), 3)}.${aware}`, { always: true }))) return null;
      if (MAIN.test(to) && !(await ask(`${to} is the branch that everybody builds on. Overwriting it can cost others their work. Are you completely sure?`, { always: true }))) return null;
      await this.backup(dir, `refs/remotes/${target}`, `server-${to}`);
      args.push(`--force-with-lease=refs/heads/${to}:${there}`); // refused when somebody has pushed since
    } else {
      if (s.behind) throw said(`the server has ${many(s.behind, 'commit')} that you don’t have yet; pull first`);
      if (!(await ask(`Push ${what} to ${to === s.branch ? to : `${to}`} on ${at}? Others who have access will see ${news.length === 1 ? 'it' : 'them'}.${aware}`, { always: true }))) return null;
    }
    await this.git.write(dir, [...args, remote, `refs/heads/${s.branch}:refs/heads/${to}`], { trusted: true, cloud: true });
    const left = await this.commits(dir, [`refs/remotes/${target}..HEAD`, '-5']);
    if (left.length) throw said('git said yes, but the server doesn’t have it all');
    return { said: `Pushed ${many(news.length, 'commit')} to ${to}.` };
  }

  async tag(dir, name, { ask, drop = false }) {
    const t = branchName(name);
    if (drop) {
      const id = await this.git.read(dir, ['rev-parse', '--verify', `refs/tags/${t}^{commit}`]).catch(() => { throw said(`there is no tag called ${t}`); });
      if (!(await ask(`Delete the tag ${t} here? It marks “${(await this.commits(dir, ['-1', id]))[0]?.what}”. On the server it stays.`, { always: true }))) return null;
      await this.backup(dir, id, `tag-${t}`);
      await this.git.write(dir, ['tag', '-d', '--', t]);
      return { said: `The tag ${t} is gone here.` };
    }
    await this.git.write(dir, ['tag', '-a', '-m', t, '--', t]);
    return { said: `“${(await this.commits(dir, ['-1']))[0].what}” is marked as ${t}. It isn’t pushed.` };
  }

  async rebase(dir, name, { ask }) {
    const s = await this.state(dir), b = await this.ref(dir, name), mine = await this.commits(dir, [`${b}..HEAD`, '-60']);
    if (s.open.length) throw said('commit or put aside your open changes first');
    if (!mine.length) return { said: `${s.branch} has nothing of its own on top of ${b}.` };
    if (!(await ask(`Move ${many(mine.length, 'commit')} of ${s.branch} on top of ${b}? They get new numbers.${(await this.published(dir, 'HEAD')) ? ' They’re on the server already: whoever has them gets into trouble, and you’d have to overwrite the branch there.' : ''} I keep a copy of how it is now.${await this.aware(dir, ['pre-rebase', 'post-checkout', ...WRITES, 'post-rewrite'])}`, { always: true }))) return null;
    const was = await this.backup(dir, 'HEAD', 'before-rebase');
    try { await this.git.write(dir, ['rebase', b], { trusted: true }); } catch (e) {
      const { clash } = await this.state(dir);
      await this.git.write(dir, ['rebase', '--abort']).catch(() => {});
      throw said(clash.length ? `both changed the same lines in ${list(clash.map(base))}, so I stopped, and all is as it was. Merging is easier here: say “merge ${b}”` : e.message);
    }
    return { said: `${s.branch} sits on top of ${b} now. The state before is kept as ${was}.`, undo: 'reset', id: was };
  }

  /** Commits that are on no branch any more: after a reset, a deleted branch, or work on none. */
  async lost(dir, { ask, branch = '' }) {
    const out = await this.git.read(dir, ['log', '-g', '-300', '--format=%H%x09%ar%x09%s']).catch(() => ''), kept = (await this.git.read(dir, ['for-each-ref', KEEP, '--sort=-refname', '--format=%(refname)%09%(objectname)'])).split('\n').filter(Boolean).map((l) => l.split('\t'));
    const byName = branch && kept.find(([r]) => r.endsWith(`-branch-${branchName(branch).replace(/[^\w-]+/g, '-')}`)), rows = byName ? [[byName[1]]] : [...out.split('\n').filter(Boolean).map((l) => l.split('\t')), ...kept.map(([, id]) => [id])];
    const seen = new Set(), tips = [];
    for (const [id] of rows) {
      if (seen.has(id) || tips.length >= 3) continue;
      const own = await this.commits(dir, [id, '--not', '--branches', '--remotes', '--tags', '-60']);
      for (const c of await this.git.read(dir, ['rev-list', '-60', id]).then((s) => s.split('\n'))) seen.add(c);
      if (own.length) tips.push({ id, own });
    }
    if (!tips.length) return { said: 'I looked through all that git remembers, and every commit is on a branch. Nothing is lost.' };
    const t = tips[0], b = byName ? branchName(branch) : `rescued-${new Date(this.now()).toISOString().slice(0, 10)}`, name = (await this.git.read(dir, ['rev-parse', '--verify', '-q', `refs/heads/${b}`], { fine: [1] })) ? `${b}-${t.id.slice(0, 5)}` : b;
    if (!(await ask(`I found ${many(t.own.length, 'commit')} that ${t.own.length === 1 ? 'is' : 'are'} on no branch any more: ${list(t.own.map((c) => `“${c.what}”, ${c.when}`), 3)}. Shall I put ${t.own.length === 1 ? 'it' : 'them'} on a branch called ${name}?`))) return null;
    await this.git.write(dir, ['branch', '--', name, t.id]);
    return { said: `${upper(many(t.own.length, 'commit'))} ${t.own.length === 1 ? 'is' : 'are'} back, on the branch ${name}. Where you are now has not changed.${tips.length > 1 ? ' There is more that was lost earlier; ask me again if this wasn’t it.' : ''}`, branch: name };
  }

  async begin(dir, { ask }) {
    if (fs.existsSync(path.join(dir, '.git'))) return { said: 'It’s kept with git already.' };
    if (!(await ask(`Start keeping ${path.basename(dir)} with git? It only adds a hidden folder there.`))) return null;
    await this.git.write(dir, ['init', '-b', 'main']);
    return { said: `${path.basename(dir)} is kept with git now. Say “commit this” for the first state.` };
  }

  /** What was just done, taken back. @param last what a deed gave as { undo, … } */
  async takeBack(dir, last, { ask }) {
    if (last.undo === 'commit') { if ((await this.state(dir)).head !== last.head) throw said('something else was committed since'); return this.undoCommit(dir, { ask }); }
    if (last.undo === 'switch' && last.from) return this.switch(dir, last.from, { ask });
    if (last.undo === 'stash') return this.unstash(dir);
    if (last.undo === 'deleted') { await this.git.write(dir, ['branch', '--', last.branch, last.id]); return { said: `The branch ${last.branch} is back.` }; }
    if (last.undo === 'reset') return this.goBack(dir, await this.git.read(dir, ['rev-parse', last.id]), { ask });
    return null;
  }
}

module.exports = { Deeds, branchName, list, many, number, upper };
