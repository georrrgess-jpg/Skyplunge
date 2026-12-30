'use strict';
// The straight way of a stage: a line such as "disk rename Downloads/a.pdf => b.pdf" or "make Pictures/a.jpg => Pictures/a.png
// | 800 x 600", with its values in it, done on the files themselves. It writes over nothing, everything can be taken back
// with "undo that", and it leaves the user's folders alone that ../undo/where.js keeps out of reach.
const fs = require('fs');
const path = require('path');
const { flat } = require('../teach/lines');
const { RUNS } = require('./places');
const { sizeOf } = require('./picture-size');
const { sameKind, extOf } = require('./relate');

const ACTS = /^disk (?:rename|move|copy|zip|folder|text|bin) .+|^make .+ => .+$|^excel (?:row .+|save)$|^settings [a-z-]+$/s;
const GAP = /\{([a-z][a-z0-9_]*)\}/g;
const nameIn = (v) => flat(String(v)).replace(/[\\/:*?"<>|]+/g, '-').trim();

/** Another format is chosen than when it was shown: what was called .png then is a .jpg now. @param ends { from, to } */
const ended = (text, { from, to }) => text.replace(/\.([a-z0-9]{2,5})(?=$| => | \| )/gi, (a, e) => (sameKind(e, from) ? `.${to}` : a));

/**
 * A name of a file with the values in it, as a path on this PC.
 * @param item { values, paths: { key: where that file really is } }  @param source { key, dir } the file that the skill is about, and the folder where it was shown
 */
function pathOf(text, { values, paths = {}, ends = null, home = '' }, places, source = null) {
  if (ends) text = ended(text, ends);
  const own = /^(.*\/)?\{([a-z][a-z0-9_]*)\}$/.exec(text);
  if (own && paths[own[2]] && (!source?.dir || (own[1] || '') === `${source.dir}/`)) return paths[own[2]];
  const at = text.split('/'), into = (s) => s.replace(GAP, (a, k) => (values[k] === undefined ? a : nameIn(values[k])));
  // What came to lie beside the file goes beside it again, wherever that is today.
  if (source?.dir && paths[source.key] && at.slice(0, -1).join('/') === source.dir) return path.join(home || path.dirname(paths[source.key]), into(at.at(-1)));
  return places.full(at.map(into).join('/'));
}

const halves = (s) => { const i = s.lastIndexOf(' => '); return [s.slice(0, i), s.slice(i + 4)]; };
const there = (f) => fs.promises.access(f).then(() => true, () => false);
const missing = (f) => Object.assign(new Error(`I can’t find “${path.basename(f)}” in ${path.basename(path.dirname(f))}.`), { gone: true });

class Straight {
  /** @param deps { places, plan: (cmd) => see ../undo/disk.js, tools: (wish, files, { signal, ask }) => from ../parts/toolkit.js, ask: async (question) => bool } */
  constructor(deps) { Object.assign(this, deps); }

  /** Whether all of these lines can be done here. */
  can(lines) { return lines.every((l) => (/^disk /.test(l) ? !!this.plan?.() : /^make /.test(l) ? !!this.tools?.() && !!this.plan?.() : false)); }

  async disk(cmd, signal) {
    const plan = await this.plan()(cmd);
    if (plan.count) await plan.run(signal);
    return plan;
  }

  /** Does one line. @returns the file that came of it, or ''  Throws in words for the user */
  async run(line, item, source, { signal } = {}) {
    const at = (t) => pathOf(t.trim(), item, this.places, source);
    if (/^make /.test(line)) return this.make(line, at, item, signal);
    const [, act, rest] = /^disk (\w+) ([^]+)$/.exec(line);
    if (act === 'folder') { const to = at(rest); await this.disk({ act, to }, signal); return to; }
    if (act === 'text') {
      const i = rest.indexOf(': '), to = at(rest.slice(0, i)), text = rest.slice(i + 2).replace(/\\(\\|n|t)/g, (_, c) => ({ n: '\n', t: '\t' })[c] || '\\').replace(GAP, (a, k) => item.values[k] ?? a);
      if (RUNS.test(to)) throw new Error('That would be a program, and I don’t make one.');
      await this.disk({ act, to, text }, signal);
      return to;
    }
    if (act === 'bin') { const f = at(rest); if (!(await there(f))) throw missing(f); await this.disk({ act, files: f }, signal); return ''; }
    const [from, to] = halves(rest), f = at(from);
    if (!(await there(f))) throw missing(f);
    if (act === 'zip') {
      const goal = at(to);
      if (await there(goal)) throw new Error(`“${path.basename(goal)}” is there already.`);
      await this.disk({ act, files: f, to: goal }, signal);
      return goal;
    }
    if (act === 'rename') {
      const name = nameIn(to.trim().replace(GAP, (a, k) => item.values[k] ?? a)), ending = path.extname(f), next = path.join(path.dirname(f), ending && name.toLowerCase().endsWith(ending.toLowerCase()) ? name : `${name}${path.extname(name) && sameKind(extOf(name), extOf(f)) ? '' : ending}`);
      if (next === f) return f;
      // {curly} words mean something to the disk; a name is only a name here.
      if (/[{}*+]/.test(path.basename(next))) throw new Error('I can’t give a file a name with {, }, * or + in it.');
      await this.disk({ act, files: f, to: path.basename(next, path.extname(next)) }, signal);
      if (item.paths) for (const k of Object.keys(item.paths)) if (item.paths[k] === f) item.paths[k] = next; // it is the same file under another name
      return next;
    }
    const dir = pathOf(`${to.trim()}/x`, item, this.places, null), goal = path.join(path.dirname(dir), path.basename(f));
    await this.disk({ act, files: f, to: path.dirname(dir) }, signal);
    if (act === 'move' && item.paths) for (const k of Object.keys(item.paths)) if (item.paths[k] === f) item.paths[k] = goal;
    return goal;
  }

  /** Another format or size of a picture, or a PDF of a document. The tools name what they make themselves, so it gets its name after that. */
  async make(line, at, item, signal) {
    const [from, more] = halves(line.slice(5)), [to, size = ''] = more.split(' | '), src = at(from), goal = at(to), dir = path.dirname(src);
    if (!(await there(src))) throw missing(src);
    if (await there(goal)) throw new Error(`“${path.basename(goal)}” is there already.`);
    if (RUNS.test(goal)) throw new Error('That would be a program, and I don’t make one.');
    const files = async () => new Map((await Promise.all((await fs.promises.readdir(dir)).map(async (n) => [n, (await fs.promises.stat(path.join(dir, n)).catch(() => null))?.mtimeMs]))));
    const one = async (wish, file) => {
      const was = await files();
      await this.tools()({ ...wish }, file, { signal, ask: this.ask });
      const now = [...(await files())].filter(([n, t]) => was.get(n) !== t);
      if (now.length !== 1) throw new Error('the tool did not make exactly one file');
      return path.join(dir, now[0][0]);
    };
    const wh = /^(\{[a-z0-9_]+\}|\d+) x (\{[a-z0-9_]+\}|\d+)$/.exec(size.trim())?.slice(1).map((v) => Number(v.replace(GAP, (a, k) => item.values[k] ?? a)));
    const made = [];
    let now = src;
    if (wh && wh.every((n) => n >= 1 && n <= 20000)) made.push((now = await one({ do: 'resize', width: wh[0], height: wh[1] }, now)));
    else if (item.scale && item.scale !== 1) { const s = await sizeOf(src); if (s) made.push((now = await one({ do: 'resize', width: Math.round(s.w * item.scale), height: Math.round(s.h * item.scale) }, now))); }
    const want = extOf(goal).toLowerCase(), have = extOf(now).toLowerCase();
    if (!sameKind(want, have)) made.push((now = await one({ do: want === 'pdf' ? 'topdf' : 'convert', to: want === 'jpeg' ? 'jpg' : want }, now)));
    if (!made.length) { // the same picture under another name
      const tmp = path.dirname(goal);
      if (tmp === dir) { throw new Error('that is the same picture'); }
      await this.disk({ act: 'copy', files: src, to: tmp }, signal);
      now = path.join(tmp, path.basename(src));
    }
    for (const f of made.slice(0, -1)) if (f !== now) await fs.promises.unlink(f).catch(() => {}); // the one in between was only his
    if (path.basename(now, path.extname(now)) !== path.basename(goal, path.extname(goal))) { await this.disk({ act: 'rename', files: now, to: path.basename(goal, path.extname(goal)) }, signal); now = path.join(path.dirname(now), `${path.basename(goal, path.extname(goal))}${path.extname(now)}`); }
    if (path.dirname(now) !== path.dirname(goal)) { await this.disk({ act: 'move', files: now, to: path.dirname(goal) }, signal); now = path.join(path.dirname(goal), path.basename(now)); }
    return now;
  }
}

module.exports = { Straight, pathOf, nameIn, ACTS, there };
