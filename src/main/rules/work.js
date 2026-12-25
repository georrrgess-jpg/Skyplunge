'use strict';
// Does what a rule says with one file or mail: first it works out everything that will happen, which is also
// what the test run shows, and only then does it. Nothing is ever written over, and each step notes how it
// is taken back.
const fs = require('fs');
const path = require('path');
const { move, copy, free, stamp, unchanged } = require('../undo/hands');
const { look } = require('../undo/pick');
const { key, RUNS } = require('../undo/where');
const bin = require('../undo/bin');
const { fill, forName, nameOf } = require('./fields');
const sheet = require('./sheet');

const forText = (v) => String(v).replace(/[\u0000-\u001f]+/g, ' ').trim();

class Work {
  /**
   * @param deps { where: ../undo/where.js, keep: folder for copies of sheets, open(target), tell(text), job(text, note) }
   */
  constructor(deps) {
    Object.assign(this, deps);
  }

  /** A folder of a template: each value stays one step of the way. */
  folder(template, values) {
    return this.where.path(fill(template, values, (v) => nameOf(v) || 'Unknown'));
  }

  /**
   * What will happen, without touching anything.
   * @param file its path, or '' for a mail or a program
   * @returns { file, to, copies: [paths], rows: [{ file, cells }], others: [steps with their text], label }
   */
  async plan(rule, file, values, used = new Set()) {
    const out = { file, to: file, copies: [], rows: [], others: [], label: file ? path.basename(file) : values.subject || values.name || rule.name };
    if (file) await this.where.check(file);
    let dir = file && path.dirname(file), name = file && path.basename(file);
    const ext = file && path.extname(file);
    for (const s of rule.steps) {
      if (s.act === 'rename') {
        const said = fill(s.to, values, forName), base = nameOf(said.toLowerCase().endsWith(ext.toLowerCase()) && ext ? said.slice(0, -ext.length) : said);
        if (!base) throw new Error('there would be nothing left of its name');
        name = base + ext;
      } else if (s.act === 'move') dir = this.folder(s.to, values);
      else if (s.act === 'row') out.rows.push({ file: this.where.path(fill(s.file, values, forName)), cells: s.cells.map((c) => ({ head: c.head, value: forText(fill(c.value, values, forText)) })) });
      else if (s.act !== 'copy') out.others.push({ act: s.act, text: s.act === 'open' ? s.what : fill(s.text, values, forText) });
    }
    if (file) {
      const to = path.join(dir, name);
      out.to = key(to) === key(file) ? to : await free(to, used);
      await this.where.check(out.to);
      used.add(key(out.to));
      for (const s of rule.steps.filter((x) => x.act === 'copy')) {
        const c = await free(path.join(this.folder(s.to, values), name), used);
        await this.where.check(c);
        used.add(key(c));
        out.copies.push(c);
      }
    }
    for (const r of out.rows) {
      if (!/\.(?:xlsx|xlsm|csv)$/i.test(r.file)) throw new Error('rows can only go into .xlsx and .csv sheets');
      await this.where.check(r.file);
    }
    return out;
  }

  /**
   * Does it. What has been done already stands in run.back, so that it can go on later or be taken back.
   * @param run { plan, back, did }  An error with `held` means that a sheet is open: call it again later
   */
  async go(run) {
    const { plan, back } = run, did = (run.did ||= {});
    if (plan.file && plan.to !== plan.file && !did.moved) {
      if (await look(plan.to)) plan.to = await free(plan.to); // it was still free when this was worked out
      await move(plan.file, plan.to);
      did.moved = true;
      back.push({ act: 'move', from: plan.file, to: plan.to, stamp: await stamp(plan.to) });
    }
    for (const [i, c] of plan.copies.entries()) {
      if (did[`copy${i}`]) continue;
      const to = (await look(c)) ? await free(c) : c;
      await copy(plan.to, to);
      plan.copies[i] = to;
      did[`copy${i}`] = true;
      back.push({ act: 'copy', to, stamp: await stamp(to) });
    }
    for (const [i, r] of plan.rows.entries()) {
      if (did[`row${i}`]) continue;
      const { row, n, made } = await sheet.add(r.file, r.cells, { keep: this.keep ? path.join(this.keep, `${path.basename(r.file, path.extname(r.file))} before${path.extname(r.file)}`) : '' });
      did[`row${i}`] = true;
      back.push({ act: 'row', file: r.file, row, n, ...(made && { made, stamp: await stamp(r.file) }) });
    }
    for (const [i, o] of plan.others.entries()) {
      if (did[`other${i}`]) continue;
      did[`other${i}`] = true; // whatever comes of it, it is not done twice
      if (o.act === 'open') {
        if (!o.text && RUNS.test(plan.to)) throw new Error('that is a program, which I do not start by myself');
        await this.open(o.text || plan.to, !o.text);
      } else if (o.act === 'tell') this.tell(o.text);
      else await this.job(o.text, plan.to);
    }
  }

  /** @returns what could not be taken back, in words; [] when all of it is as it was */
  async undo(run) {
    const left = [];
    for (const b of [...run.back].reverse()) {
      try {
        if (b.act === 'move') {
          if (await look(b.from)) throw new Error(`there is a “${path.basename(b.from)}” in the old place now`);
          await move(b.to, b.from);
        } else if (b.act === 'copy' || (b.made && unchanged(await stamp(b.file), b.stamp))) {
          const at = b.to || b.file, now = await stamp(at);
          if (now && !unchanged(now, b.stamp)) throw new Error(`“${path.basename(at)}” has been changed since`);
          if (now) await bin.put(at);
        } else if (!(await sheet.takeOut(b.file, b))) throw new Error(`the row in ${path.basename(b.file)} has been changed since`);
        run.back.splice(run.back.indexOf(b), 1);
      } catch (e) {
        left.push(e.message);
      }
    }
    return left;
  }

  /** The plan as the page and the test run show it. */
  shown(plan) {
    const { where } = this, dir = (p) => where.short(path.dirname(p)).split(path.sep).join(' › ');
    return {
      name: plan.label, to: plan.file ? path.basename(plan.to) : '', folder: plan.file && path.dirname(plan.to) !== path.dirname(plan.file) ? dir(plan.to) : '',
      copies: plan.copies.map(dir), rows: plan.rows.map((r) => ({ sheet: path.basename(r.file), there: fs.existsSync(r.file), cells: r.cells })),
      others: plan.others.map((o) => (o.act === 'open' ? `Open ${o.text || 'it'}` : o.act === 'tell' ? `Tell you: ${o.text}` : `Then: ${o.text}`)),
    };
  }
}

module.exports = { Work };
