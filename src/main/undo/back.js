'use strict';
// Takes the steps of a job back, the last one first, or does them again. Each step is
// looked at before anything is touched: what the user has changed since stays as it is.
// The same look, on a pretend copy of how things will be by then, gives the preview.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { look } = require('./pick');
const { key, within } = require('./where');
const hands = require('./hands');
const bin = require('./bin');
const { base, title } = require('./tell');

/** The files as they are, or as they will be after what was pretended. */
class View {
  constructor() {
    this.moves = []; // { from, to }
    this.gone = [];
    this.came = new Set();
  }

  /** Where this really is now, or null when it will not be there. */
  real(p) {
    for (const m of [...this.moves].reverse()) {
      if (within(p, m.to)) p = m.from + p.slice(m.to.length);
      else if (within(p, m.from)) return null;
    }
    return p;
  }

  async look(p) {
    if (this.came.has(key(p))) return { file: p };
    const real = this.real(p);
    return real && !this.gone.some((g) => within(real, g)) ? look(real) : null;
  }

  /** What will be in a folder. */
  async inside(dir) {
    const real = this.real(dir);
    const names = real ? await fs.promises.readdir(real).catch(() => []) : [];
    const there = await Promise.all(names.filter((n) => !/^(?:desktop\.ini|thumbs\.db|\.ds_store)$/i.test(n)).map((n) => this.look(path.join(dir, n))));
    return there.filter(Boolean).length;
  }
}

const hash = async (file) => crypto.createHash('sha1').update(await fs.promises.readFile(file)).digest('hex');
/** How a document is now, by what is in it: saving it once more without a change makes no difference. */
async function mark(file) {
  const s = await hands.stamp(file);
  return s && !s.dir ? { ...s, hash: s.size < 200 << 20 ? await hash(file) : '' } : s;
}
/** The same file as then, whatever it is called by now. One that went to another drive has a new number, so there size and time have to do. */
const kin = (now, was) => !!now && (!was || (!!was.id && now.id === was.id) || ((was.far || !was.id || !now.id) && !!was.dir === !!now.dir && (now.dir || (now.size === was.size && Math.abs(now.time - was.time) < 2))));

const no = (why) => ({ why });
const already = { skip: true };

/** A file that was renamed or moved goes from `at` to `back`. */
async function shift(s, view, at, back) {
  const there = await view.look(back), now = await view.look(at), mid = s.via ? await view.look(s.via) : null;
  const found = now && kin(now, s.was) ? now : mid && kin(mid, s.was) ? mid : null;
  if (!found) return there && kin(there, s.was) ? already : no(now ? `“${base(at)}” has been replaced since, so I left it` : `“${base(at)}” is not where it was any more`);
  const from = found === now ? at : s.via;
  if (there && key(at) !== key(back) && !(there.id && there.id === found.id)) return { ...no(`there is another “${base(back)}” now, so “${base(at)}” keeps its name and place`), ...(from === s.via ? { stray: at } : {}) };
  return { act: () => hands.move(from, back), pretend: () => view.moves.push({ from, to: back }) };
}

/** What it takes to undo each kind of step: { act, pretend } or { why } or { skip } when there is nothing left to do. */
const UNDO = {
  move: (s, view) => shift(s, view, s.to, s.from),
  async made(s, view, job) {
    const now = await view.look(s.to);
    if (!now) return already;
    // Without a stamp Bob was cut off while he was making it.
    if (s.stamp ? !hands.unchanged(now, s.stamp) : !(job.cut && now.time < s.time + 60e3)) return no(`“${base(s.to)}” has been changed since, so I left it`);
    return { act: async () => ({ at: await bin.put(s.to) }), pretend: () => view.gone.push(view.real(s.to)) };
  },
  async folder(s, view) {
    if (!(await view.look(s.to))) return already;
    if (await view.inside(s.to)) return no(`the folder “${base(s.to)}” has other things in it now, so it stays`);
    return { act: () => hands.patiently(() => fs.promises.rmdir(s.to), base(s.to)), pretend: () => view.gone.push(view.real(s.to)) };
  },
  async bin(s, view) {
    const at = (await bin.has(s.at)) ? s.at : s.at ? null : await bin.find(s.from);
    const there = await view.look(s.from);
    if (!at) return there ? already : no(`“${base(s.from)}” is not in the Recycle Bin any more`);
    if (there) return no(`there is another “${base(s.from)}” now, so the old one stays in the Recycle Bin`);
    return { act: async () => (await bin.out(at, s.from), { at }), pretend: () => view.came.add(key(s.from)) };
  },
  async doc(s, view, job, { journal }) {
    const now = await view.look(s.file);
    if (!now) return no(`“${base(s.file)}” is not there any more`);
    if (!(await look(s.copy))) return no(`I no longer have the copy of “${base(s.file)}” from before`);
    if (now.size === s.before.size && (await hash(now.file)) === s.before.hash) return already;
    const same = hands.unchanged(now, s.after) || (!!s.after?.hash && now.size === s.after.size && (await hash(now.file)) === s.after.hash);
    if (!same) {
      // The newer work stays, and the old one is laid beside it.
      const { dir, name, ext } = path.parse(s.file);
      return { act: async () => {
        const beside = await hands.free(path.join(dir, `${name} (before Bob)${ext}`));
        await hands.copy(s.copy, beside);
        return { beside };
      }, note: `you have changed “${base(s.file)}” since, so it stays, and the version from before is beside it`, pretend() {} };
    }
    return { act: async () => {
      const later = await journal.keep(job, s.file);
      await replace(s.file, s.copy);
      return { later, reset: await mark(s.file) };
    }, pretend() {} };
  },
  out: async (s) => no(`this cannot be taken back: ${s.what}`),
  acts: async (s) => no(`what I pressed in ${title(s.title)} stays as it is`),
  page: async (s) => no(`${s.name} stays open`),
};

/** The same in the other direction, for steps that were undone. */
const REDO = {
  move: (s, view) => shift(s, view, s.from, s.to),
  async made(s, view) {
    if (await view.look(s.to)) return no(`there is a “${base(s.to)}” now`);
    const pretend = () => view.came.add(key(s.to));
    if (await bin.has(s.at)) return { act: async () => (await bin.out(s.at, s.to), { stamp: await hands.stamp(s.to) }), pretend };
    if (s.how !== 'copy' || !(await view.look(s.from))) return no(`“${base(s.to)}” is not in the Recycle Bin any more`);
    return { act: async () => (await hands.copy(s.from, s.to), { stamp: await hands.stamp(s.to) }), pretend };
  },
  async folder(s, view) {
    if (await view.look(s.to)) return already;
    return { act: async () => void (await hands.folder(s.to)), pretend: () => view.came.add(key(s.to)) };
  },
  async bin(s, view) {
    const now = await view.look(s.from);
    if (!now) return already;
    return { act: async () => ({ at: await bin.put(s.from) }), pretend: () => view.gone.push(view.real(s.from)) };
  },
  async doc(s, view) {
    const now = await view.look(s.file);
    if (s.beside) return already;
    if (!now || !s.later || !(await look(s.later))) return no(`I no longer have my version of “${base(s.file)}”`);
    if (!hands.unchanged(now, s.reset)) return no(`“${base(s.file)}” has been changed since, so I left it`);
    return { act: async () => (await replace(s.file, s.later), { after: await mark(s.file) }), pretend() {} };
  },
};

/** Puts one version of a document in the place of another. It is never half written. */
async function replace(file, by) {
  const tmp = path.join(path.dirname(file), `~bob-${process.pid}-${path.basename(file)}`);
  try {
    await fs.promises.copyFile(by, tmp);
    await hands.patiently(() => fs.promises.rename(tmp, file), path.basename(file));
  } catch (e) {
    await fs.promises.unlink(tmp).catch(() => {});
    if (hands.HELD.has(e.code)) throw new Error(`“${path.basename(file)}” is still open in its program; close it there and undo this once more`);
    throw e;
  }
}

const REVERSIBLE = new Set(['move', 'made', 'folder', 'bin', 'doc', 'typed', 'setting', 'tasks', 'window', 'office', 'field', 'pc', 'windows', 'own', 'self', 'calendar', 'added']);
/** Whether there is anything in a job to undo, or to redo. */
const some = (job, redo = false) => job.steps.some((s) => REVERSIBLE.has(s.op) && !(redo && ['window', 'calendar', 'added'].includes(s.op)) && !s.failed && !!s.undone === redo && !(redo && s.beside));
/** Whether all of a job can come back, as far as one can tell without looking: what has gone out, such as a mail, stays out. */
const whole = (job) => some(job) && !job.steps.some((s) => s.op === 'out' && !s.failed);

class Back {
  /**
   * @param others what is no file: { typed, setting, tasks, window, office, field, pc, windows, own, self, added }, each (step, { redo }) => like those above
   */
  constructor(journal, others = {}) {
    Object.assign(this, { journal, others });
  }

  /** The steps in the order in which they have to go. */
  due(job, redo) {
    const steps = job.steps.filter((s) => !s.failed && !!s.undone === redo);
    if (redo) return steps;
    // First what was done inside programs and what was typed, then the windows are closed, and with that their documents are free again.
    const rank = (s) => ({ office: 0, field: 0, typed: 0, windows: 0, window: 1 })[s.op] ?? 2;
    return steps.reverse().sort((a, b) => rank(a) - rank(b));
  }

  look(job, step, view, redo) {
    const own = this.others[step.op];
    if (own) return own(step, { redo });
    const way = (redo ? REDO : UNDO)[step.op];
    return way ? way(step, view, job, this) : no('that cannot be done again');
  }

  /** Files that swapped names stand in each other's way, so all of them step aside first, as they did before. */
  async aside(step, steps, view, redo, real) {
    for (const s of steps.filter((x) => x.swap === step.swap)) {
      const at = redo ? s.from : s.to, now = await view.look(at);
      if (!now || !kin(now, s.was)) continue;
      if (real) await hands.move(at, s.via).catch(() => {});
      else view.moves.push({ from: at, to: s.via });
    }
  }

  /** One that had stepped aside and could not go on gets a name again that its owner knows, and is found under it the next time. */
  async ashore(job, step, redo) {
    if (!step.via || !(await look(step.via).catch(() => null))) return;
    const side = redo ? 'from' : 'to';
    await hands.free(step[side]).then(async (p) => {
      await hands.move(step.via, p);
      if (p !== step[side]) this.journal.mark(job, step, { [side]: p });
    }).catch(() => {});
  }

  /** @returns { does: [steps], left: [{ step, why }], notes } as it would be, with nothing touched */
  async preview(job, { redo = false } = {}) {
    const view = new View(), out = { does: [], left: [], notes: [] }, steps = this.due(job, redo), seen = new Set();
    for (const step of steps) {
      if (step.swap && !seen.has(step.swap)) await this.aside(step, steps, view, redo, false);
      seen.add(step.swap);
      const way = await this.look(job, step, view, redo).catch((e) => no(e.message));
      if (way.why) out.left.push({ step, why: way.why });
      else if (!way.skip) {
        if (way.note) out.notes.push(way.note);
        else out.does.push(step);
        way.pretend?.();
      }
    }
    return out;
  }

  /** The same for real. What cannot be done now, such as with a file that is open, can be tried again later. */
  async run(job, { redo = false } = {}) {
    const view = new View(), out = { does: [], left: [], notes: [] }, steps = this.due(job, redo), seen = new Set();
    for (const step of steps) {
      if (step.swap && !seen.has(step.swap)) await this.aside(step, steps, view, redo, true);
      seen.add(step.swap);
      try {
        const way = await this.look(job, step, view, redo);
        if (way.why) {
          if (way.stray) await hands.free(way.stray).then((p) => hands.move(step.via, p));
          out.left.push({ step, why: way.why });
          continue;
        }
        const { stays, note, ...got } = (way.skip ? null : await way.act()) || {};
        if (stays) {
          // Some of it is back and some was changed since: both are told, and what stays can be tried again.
          this.journal.mark(job, step, got);
          out.left.push({ step, why: stays });
          if (note) out.notes.push(note);
          continue;
        }
        this.journal.mark(job, step, { ...got, undone: !redo });
        if (way.note) out.notes.push(way.note);
        else if (!way.skip) out.does.push(step);
      } catch (e) {
        out.left.push({ step, why: e.message });
        await this.ashore(job, step, redo);
      }
    }
    if (out.does.length || out.notes.length) this.journal.patch(job, { undone: redo ? 0 : Date.now() });
    this.journal.close(job);
    return out;
  }
}

module.exports = { Back, View, mark, kin, some, whole, REVERSIBLE };
