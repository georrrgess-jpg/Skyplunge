'use strict';
// Finds the commit that broke something, by running the project's own tests on earlier states: halfway each time, as
// `git bisect` does, but in a folder of its own, so that the user can go on working in theirs meanwhile.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FAR = [1, 3, 8, 20, 50, 120, 300]; // so far back he looks for a state that still worked
const said = (t) => Object.assign(new Error(t), { said: true });
const LENT = ['node_modules', '.venv', 'venv', 'vendor'];

/**
 * @param o { git, commands, dir, cmd, files, good: a commit that was fine, or '', signal, step(text) }
 * @returns { commit: { id, what, who, when }, runs, near: true when some states could not be tried }
 */
async function hunt({ git, commands, dir, cmd, files, good = '', signal, step = () => {} }) {
  const all = (await git.read(dir, ['rev-list', '--first-parent', '-600', 'HEAD'])).split('\n').filter(Boolean); // the newest first
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-hunt-')), at = path.join(top, path.basename(dir)), lent = [];
  let runs = 0, names = [];
  const giveBack = () => { for (const l of lent.splice(0)) { try { fs.unlinkSync(l); } catch { fs.rmdirSync(l); } } }; // the link only: what it leads to is the user's
  const tried = new Map();
  /** @returns true when it works there, false when it fails in the same way, null when that can't be told */
  const works = async (i) => {
    if (tried.has(i)) return tried.get(i);
    if (signal?.aborted) throw new Error('stopped');
    step(`Trying the version from ${await git.read(dir, ['log', '-1', '--format=%ar', all[i]])}`);
    await git.write(at, ['checkout', '--force', '--detach', '--quiet', all[i]]);
    const r = await commands.run(dir, cmd, { at, files, signal, ms: 5 * 60e3 });
    runs++;
    const ok = r.ok ? true : r.late ? null : !names.length ? (r.tests.length || r.message ? false : null) : r.tests.some((t) => names.includes(t)) ? false : r.tests.length ? true : null;
    if (i === 0 && !r.ok) names = r.tests;
    tried.set(i, ok);
    return ok;
  };
  try {
    await git.write(dir, ['worktree', 'add', '--detach', '--quiet', at, all[0]], { ms: 120e3 });
    for (const n of LENT) if (fs.existsSync(path.join(dir, n)) && !fs.existsSync(path.join(at, n))) { fs.symlinkSync(path.join(dir, n), path.join(at, n), 'junction'); lent.push(path.join(at, n)); }
    if (await works(0)) throw said('the last commit is fine. It’s something in the changes that you haven’t committed yet');
    let bad = 0, ok = good ? all.indexOf(all.find((id) => id.startsWith(good)) || '') : -1;
    if (good && ok < 0) throw said('that earlier version isn’t on this branch');
    if (ok > 0 && (await works(ok)) === false) throw said('it already failed in that earlier version');
    if (ok < 0) for (const f of [...FAR.filter((x) => x < all.length), all.length - 1]) {
      const w = await works(f);
      if (w) { ok = f; break; }
      if (w === false) bad = Math.max(bad, f);
    }
    if (ok < 0) throw said(`it fails in every version that I tried, back to ${await git.read(dir, ['log', '-1', '--format=%ar', all[bad]])}`);
    let near = false;
    while (ok - bad > 1) {
      let mid = (ok + bad) >> 1, w = await works(mid);
      for (let d = 1; w === null && (mid + d < ok || mid - d > bad); d++) for (const m of [mid + d, mid - d]) if (w === null && m < ok && m > bad) w = await works((mid = m));
      if (w === null) { near = true; break; }
      if (w) ok = mid; else bad = mid;
    }
    const [id, who, when, ...what] = (await git.read(dir, ['log', '-1', '--format=%h%x09%an%x09%ar%x09%s', all[bad]])).split('\t');
    return { commit: { id, who, when, what: what.join(' ') }, runs, near, tests: names };
  } finally {
    giveBack();
    if (!lent.length) {
      await git.write(dir, ['worktree', 'remove', '--force', at]).catch(() => {});
      fs.rmSync(top, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      await git.write(dir, ['worktree', 'prune']).catch(() => {});
    }
  }
}

module.exports = { hunt };
