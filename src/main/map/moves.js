'use strict';
// A drag proposes a group number. Paths and folder names are derived entirely
// from the local snapshot, never from the page or an optional model label.
const path = require('node:path');
const fs = require('node:fs/promises');
const { look, clean } = require('../undo/pick');
const { same, within } = require('../undo/where');
const { PRIVATE } = require('../library/scope');

const folder = (g) => 'Map ' + (g.id + 1) + ' - ' + clean(g.label.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/ +/g, ' ').trim().slice(0, 45) || 'Group');
const changed = () => Error('A file or folder changed. Refresh the map before moving anything.');

const PROJECT = /^(?:package\.json|tsconfig\.json|pyproject\.toml|setup\.py|requirements\.txt|cargo\.toml|go\.mod|pom\.xml|build\.gradle(?:\.kts)?|cmakelists\.txt|makefile|gemfile|composer\.json|pubspec\.yaml|.+\.(?:sln|csproj|vcxproj|xcodeproj|uproject))$/i;
/** The folder of the software project that a folder is a part of, up to the one that is mapped, or ''. */
async function projectOf(dir, root, known) {
  if (known.has(dir)) return known.get(dir);
  const here = (await fs.readdir(dir).catch(() => [])).some((n) => PROJECT.test(n)), up = path.dirname(dir);
  const found = here ? dir : same(dir, root) || up === dir ? '' : await projectOf(up, root, known);
  known.set(dir, found);
  return found;
}

async function move(ctx, board, selected, signal, check) {
  const undo = ctx.parts.undo?.inside, review = ctx.parts.review;
  if (board.mode === 'code') throw Error('Source files stay where they are. They find each other by their place, so moving them would break the project.');
  if (!undo || !review?.disk || !board.movable) throw Error('Only files in a mapped folder can move.');
  if (!Array.isArray(selected) || !selected.length || selected.length > board.refs.length) throw Error('Drag an item or choose a group first.');
  const whole = new Map(), sources = [], targets = [], seen = new Set(), disk = undo.diskOf();
  const valid = async (file, to) => {
    signal.throwIfAborted();
    if (!within(file, board.root) || !within(to, board.root) || !board.allows(file) || !board.allows(to) ||
        PRIVATE.test(path.basename(to)) || /\p{Cf}/u.test(file + to)) throw changed();
    await disk.where.check(file);
    await disk.where.check(to);
    if (!same(await fs.realpath(file), file) || !same(await fs.realpath(board.root), board.root)) throw changed();
    const dir = path.dirname(to), found = await look(dir);
    if (found && (!found.dir || found.link || !same(await fs.realpath(dir), dir))) throw changed();
  };
  for (const { id, group } of selected) {
    const ref = board.refs[id], g = board.groups[group];
    if (!Number.isInteger(id) || !Number.isInteger(group) || !ref?.file || !g || seen.has(id)) throw changed();
    seen.add(id);
    const file = ref.file, name = path.basename(file), to = path.join(board.root, folder(g), name);
    await valid(file, to);
    const f = await look(file);
    if (!f || f.dir || f.link || f.size !== ref.size || Math.abs(f.time - ref.time) > 1 ||
        !/^[^\p{C}]+$/u.test(name) || name !== clean(name) || !(await fs.lstat(file)).isFile()) throw changed();
    if (!same(file, to)) {
      const project = await projectOf(path.dirname(file), board.root, whole);
      if (project) throw Error(`“${name}” belongs to the project in “${path.basename(project)}”, where files find each other by their place. Leave it out, and I’ll move the others.`);
      sources.push({ ...f, name });
      targets.push(to);
    }
  }
  disk.loose(sources);
  const plan = await disk.shift(sources, targets, 'move');
  if (!plan.count) throw Error('Those files are already there.');
  check(true);
  signal.throwIfAborted();
  // Opening the shared review replaces the map page. Only this frozen plan
  // survives, and the review's checklist still owns selection and cancellation.
  const choose = plan.choose;
  let picked;
  plan.choose = function (ids) {
    const subset = choose.call(this, ids);
    picked = ids;
    return subset;
  };
  await review.disk(plan, signal, { force: true, beside: true });
  signal.throwIfAborted();
  if (!picked?.length || ctx.agent.approval) throw Error('I couldn’t confirm the selected moves.');
  const mode = ctx.settings.get('approval');
  if (mode !== 'never' && (plan.question || mode === 'always')) {
    const reply = await ctx.agent.askApproval(plan.question || plan.short, { local: true, about: 'map' });
    if (!reply.yes) throw Object.assign(Error('I left those files in place.'), { cancelled: true });
  }
  for (const i of picked) await valid(sources[i].file, targets[i]);
  signal.throwIfAborted();
  const entry = undo.beside('Organize files from Maps');
  let result;
  try {
    const message = await entry.run(() => plan.run(signal));
    const steps = entry.job.steps.filter((s) => s.op === 'move' && !s.failed);
    for (const step of steps) {
      const after = await look(step.to);
      if (!after || after.size !== step.was.size || await look(step.from)) throw Error('I couldn’t verify every move. Check History.');
    }
    result = message;
    return result;
  } finally {
    entry.over({ outcome: result ? 'done' : 'failed', said: result || 'Check the changes in History.' });
    ctx.parts.library?.library.update({ changed: true });
  }
}

module.exports = { move, folder };
