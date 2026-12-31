'use strict';
// Does a skill stage by stage: the straight way first, then the way it was shown, then with his eyes. After each stage he
// looks whether it came out as it did in the demonstration. What is in the way or has another name now he settles himself;
// only what is left of that goes to the model, with the one stage that it is about, and he takes over again after it.
const path = require('path');
const { sleep, Aborted } = require('../input');
const { opOf, fill, explain, gaps: gapsOf } = require('../teach/lines');
const { pressLine } = require('../video/follow');
const { labelRisk } = require('../risk');
const { gapWords, boxOf, presses } = require('./understand');
const proof = require('./proof');
const heal = require('./heal');
const { follows } = require('./relate');
const { ACTS } = require('./straight');

const WAIT_MS = 4500, LONG_MS = 20000; // for a stage to show that it worked; for one that makes a file
const PRESS = new Set(['press', 'set']), BLIND = new Set(['key', 'type', 'write', 'cell']), BOXED = new Set([50002, 50013]);
const stopped = (e) => e instanceof Aborted;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The folder of the file that it is about. */
const homeOf = (skill, item) => { const p = skill.params.find((x) => x.source), f = p && item.paths?.[p.key]; return f ? path.dirname(f) : ''; };

class Play {
  /** @param deps { agent, straight, places, now } */
  constructor(deps) {
    Object.assign(this, { now: () => Date.now(), look: heal.look }, deps);
    this.run = null;
  }

  /**
   * @param skill with skill.master  @param items [{ values, paths, name }], one for each time that it is done
   * @param how { trial: stop before anything that sends, buys, deletes or overwrites; first: it has never run }
   */
  begin(skill, items, { trial = false, first = false } = {}) {
    const run = (this.run = { skill, items, trial, first, helped: [], since: this.now(), lost: null, done: [], fails: 0, unsure: [], stopped: '', learned: [] });
    for (const [n, it] of items.entries()) Object.assign(it, { n, was: {}, ok: null, why: '', home: homeOf(skill, it) }); // where it lay before anything moved it
    return run;
  }

  stages() { return this.run.skill.master.stages; }

  /** One line for each stage and each time, for agent.follow(). */
  lines() { return this.run.items.flatMap((_, n) => this.stages().filter((s) => !s.skip).map((s) => `stage ${n + 1}.${s.id}`)); }

  /** The steps of a stage with the values in them. */
  own(stage, item) { return this.run.skill.lines.slice(stage.from, stage.to).map((l) => fill(l, item.values)); }
  told(item = this.run.items[0]) { return this.stages().filter((s) => !s.skip).flatMap((s) => this.own(s, item)); }

  source() { const p = this.run.skill.params.find((x) => x.source); return p ? { key: p.key, dir: p.dir || '' } : null; }
  words(text, item) { return fill(`say ${text}`, item.values).slice(4); }

  /** The proofs of a stage as files on this PC; one whose name cannot be a file here is left out. */
  proofs(stage, item) {
    const { pathOf } = require('./straight');
    return stage.proof.flatMap((p) => {
      try {
        return [p.is === 'word' || p.is === 'title' ? { is: p.is, text: this.words(p.text, item) } : { is: p.is, text: this.words(p.text, item), file: p.is === 'any' ? path.join(pathOf(p.text.split('/').slice(0, -1).join('/'), item, this.places), path.basename(p.text)) : pathOf(p.text, item, this.places, this.source()) }];
      } catch { return []; }
    });
  }

  // --- without any window ------------------------------------------------------------------------------------------
  /** All of it straight on the files. @returns { ok, why, file } and never throws, except for a stop */
  async besides(item, signal) {
    const { whole } = this.run.skill.master, last = this.stages().findLast((s) => s.proof.some((p) => p.is !== 'word'));
    const proofs = last ? this.proofs(last, item).filter((p) => p.file) : [], was = await proof.before(proofs);
    let file = '', did = 0;
    try {
      for (const l of whole.lines) { file = (await this.straight.run(l, item, this.source(), { signal })) || file; did++; }
    } catch (e) {
      if (stopped(e) || signal?.aborted) throw e instanceof Aborted ? e : new Aborted();
      return { ok: false, did, why: e.message, gone: !!e.gone };
    }
    const seen = await proof.shown(proofs, was, { ms: 1500, signal });
    return seen.ok || !proofs.length ? { ok: true, file, did } : { ok: false, did, why: `${cap(proof.words(seen.missing[0]))}: that is not so`, file };
  }

  // --- one stage in the job of the mouse ---------------------------------------------------------------------------
  /** A line of the command language, with all its checks and questions, that may go wrong without ending the job. */
  async line(text, batch) {
    const { agent } = this;
    this.halt(batch);
    const fine = await batch.tryLine(text), missed = !!batch.failing, why = batch.failing?.note || '';
    batch.failing = null;
    this.halt(batch);
    if (agent.refused) return { no: true };
    // The box could not be reached, so nothing was typed yet: that can be mended.
    if (batch.stopped && /the cursor did not go into/.test(batch.notes.at(-1) || '')) { batch.stopped = false; return { fine: false, missed: true, why: batch.notes.pop() }; }
    // Something may have gone through, or they took the mouse: that is nothing to try again.
    if (batch.stopped) return { fine: false, missed: true, why: batch.notes.at(-1) || 'it did not work', hard: true };
    return { fine: fine && !missed, missed, why };
  }
  halt(batch) { if (batch.signal.aborted || this.agent.halted) throw new Aborted(); }

  /** @param n which time, @param id of the stage  */
  async stage(batch, n, id) {
    const { run, agent } = this, item = run?.items[n], stage = run && this.stages().find((s) => s.id === id);
    if (!item || !stage) throw new Error('that stage is not part of a job that is going on');
    if (item.ok === false || stage.skip || run.stopped) return;
    const risky = stage.risky && !stage.ways.some((w) => ['disk', 'kit'].includes(w.by));
    // A try-out writes over nothing that is the user's: a save into a file that is no copy of his counts like sending.
    const saves = stage.proof.some((p) => p.is === 'changed') || this.own(stage, item).some((l) => /^key (?:.* )?ctrl\+s\b/.test(l));
    if (run.trial && (risky || (saves && !item.copy) || stage.ways.some((w) => w.lines.some((l) => /^disk bin /.test(l))))) { run.stopped = this.words(gapWords(stage.name, run.skill.params), item); return; }
    const mode = agent.settings.get('approval');
    // The step itself asks before it sends or buys. Only who has switched that off is still asked the first time.
    if (stage.ask || (risky && run.first && n === 0 && mode === 'never')) {
      const { yes, why } = await agent.askApproval(`${run.first && !stage.ask ? 'I do this for the first time. ' : ''}${gapWords(stage.name, run.skill.params).replace(/\[([^\]]+)\]/g, (a, l) => { const p = run.skill.params.find((x) => x.label === l); return p ? item.values[p.key] || l : a; })}?`);
      this.halt(batch);
      if (!yes) { run.refused = true; return void batch.deny(stage.name, why); }
    }
    const free = stage.below ? await this.freeRow(stage) : 0;
    const proofs = this.proofs(stage, item), was = await proof.before(proofs), began = this.now(), lost = run.lost;
    (item.owes ||= {})[id] = { proofs, was };
    run.lost = null;
    if (lost) this.mended(lost); // the model got past the one before
    const straight = await this.short(stage, item, batch);
    if (straight === 'no') return;
    let how = straight;
    if (!how) {
      if (stage.only && !this.asShown(item)) return this.toModel(stage, item, batch, 'this one is another file than the one that was shown', 0, n);
      how = await this.shown(stage, item, batch, n);
      if (!how) return;
      how = 'shown';
    }
    if (stage.below && !(await this.written(stage, item, batch, { free, how, n }))) return;
    if (proofs.length && !(await this.check(stage, item, batch, { proofs, was, began, n }))) return;
    // A page that has just been sent off is on its way: going somewhere else at once would stop it.
    if (how === 'shown' && stage.risky && !proofs.length && n < run.items.length - 1) await agent.settle({ quiet: 500, max: 4000, expectChange: true }, batch.signal);
    run.done.push(`${n}.${id}`);
    if (stage === this.stages().filter((s) => !s.skip).at(-1)) item.ok = true;
  }

  /** Whether the straight way of a stage went through. @returns true, false, or 'no' after a no */
  async short(stage, item, batch) {
    for (const w of stage.ways) {
      if (!w.lines.every((l) => ACTS.test(l) || ['disk', 'kit'].every((b) => b !== w.by))) continue;
      if (['disk', 'kit'].includes(w.by)) {
        if (!this.straight.can(w.lines)) continue;
        let did = 0;
        try {
          for (const l of w.lines) { await this.straight.run(l, item, this.source(), { signal: batch.signal }); did++; }
          return true;
        } catch (e) {
          if (stopped(e)) throw e;
          this.halt(batch);
          item.why = e.message;
          if (did) return false;
          continue;
        }
      }
      // Excel and the pages of Windows Settings: with the lines that he has for them.
      let fine = true, did = 0;
      for (const l of w.lines) {
        const line = fill(l, item.values);
        if (/^settings /.test(line)) { fine = await this.settings(line.slice(9), batch); }
        else {
          const r = await this.line(line, batch);
          if (r.no) return 'no';
          fine = r.fine;
          if (!fine && did && !/^excel /.test(line)) fine = await this.mend(line, l, stage, item, batch, r);
          if (fine === 'no') return 'no';
        }
        if (!fine) break;
        did++;
      }
      if (fine) return true;
      if (did) return false;
    }
    return false;
  }

  async settings(page, batch) {
    const { byAddress } = require('../pc/destinations'), known = byAddress.get(`ms-settings:${page}`);
    if (!known) return false;
    try {
      await this.agent.apps.launch({ name: 'Settings', cmd: known.cmd });
    } catch { return false; }
    Object.assign(batch, { touched: true, settled: false, moves: (batch.moves || 0) + 1 });
    await this.agent.settle({ quiet: 200, max: 2500, expectChange: true }, batch.signal);
    this.halt(batch);
    return true;
  }

  /** Whether the file is the very one of the demonstration, so that steps that name none do the right thing. */
  asShown(item) {
    return this.run.skill.params.filter((p) => p.source).every((p) => (item.values[p.key] || '') === p.value);
  }

  /** The way it was shown. @returns true, or false when the model has it now or they said no */
  async shown(stage, item, batch, n) {
    const { skill } = this.run, sure = skill.grade === 'mastered', lines = skill.lines.slice(stage.from, stage.to);
    let looked = false;
    for (const [i, raw] of lines.entries()) {
      let line = fill(raw, item.values);
      if (stage.below && /^cell A\d+$/i.test(line)) line = await this.free(line, stage);
      const op = opOf(line), key = /^file \{([a-z][a-z0-9_]*)\}$/.exec(raw)?.[1];
      if (key && item.paths?.[key] && (await this.openFile(item.paths[key], batch))) continue;
      // What he has done many times he need not wait to see the title of, where the next step waits for its button anyway.
      if (sure && op === 'expect' && lines[i + 1] && PRESS.has(opOf(lines[i + 1]))) continue;
      // Keys and text go to whatever is in front, and nothing says so when that is a tip that came up.
      const blind = BLIND.has(op);
      const way = blind && (!looked || !sure) ? await this.clear(batch) : true;
      if (way === 'no') return false;
      // It may have come up while he was going to the cell, and then he is not there.
      const cell = way === 'closed' && opOf(lines[i - 1] || '') === 'cell' && fill(lines[i - 1], item.values);
      if (cell) { await this.line('key esc', batch); await this.line(stage.below ? await this.free(cell, stage) : cell, batch); }
      looked = blind;
      const turn = /^set (?:"([^"]+)"|([^:]+)): (on|off)$/.exec(line);
      if (turn) {
        const t = await this.turn(turn[1] || turn[2], turn[3] === 'on', batch);
        if (t === 'no') return false;
        if (t) continue;
      }
      const r = await this.line(this.known(line), batch);
      if (r.fine) continue;
      if (r.no) return false;
      const did = await this.mend(line, raw, stage, item, batch, r);
      if (did === 'no') return false;
      if (did) continue;
      return this.toModel(stage, item, batch, r.why, i, n);
    }
    return true;
  }

  /** The first free row of the sheet, where the one of the demonstration was. */
  async free(line, stage) { const n = await this.freeRow(stage); return n > 1 ? `cell A${n}` : line; }
  async freeRow(stage) { try { return await require('./rows').next(this.places.full(stage.below)); } catch { return 0; } }

  /** Whether the row is in the sheet now, and not only a sheet that was saved. Once more, if nothing at all came of it. */
  async written(stage, item, batch, { free, how, n }) {
    if (!free) return true;
    for (let round = 0; ; round++) {
      for (const end = this.now() + 2500; (await this.freeRow(stage)) <= free && this.now() < end; await sleep(120)) this.halt(batch);
      if ((await this.freeRow(stage)) > free) return true;
      if (round || how !== 'shown') break;
      if (!(await this.shown(stage, item, batch, n))) return false;
    }
    return this.toModel(stage, item, batch, 'the steps went through, but there is no new row in the sheet. Look whether it is there before doing anything twice', null, n);
  }

  /** A switch that is no box to tick, such as those in Windows Settings: pressed only if it is not as it should be. @returns whether it is now, or 'no' */
  async turn(name, on, batch) {
    const { master } = this.run.skill, wants = master.marks[name]?.now || name;
    const find = async () => { const scene = await this.look(this.agent), it = scene?.items.find((x) => heal.plain(x.name) === heal.plain(wants) && x.on !== undefined); if (it || !scene) return it; const hit = heal.closest(scene.items, name, { mark: master.marks[name], known: master.known }); return scene.items.find((x) => x.name === hit?.name && x.on !== undefined); };
    let it = null;
    for (const end = this.now() + 1500; !(it = await find()) && this.now() < end; await sleep(150)) this.halt(batch);
    this.halt(batch);
    if (!it || BOXED.has(it.type)) return false; // `set` knows boxes to tick itself
    if (it.on === on) return true;
    const r = await this.line(`press ${it.name.replace(/\|/g, ' ')}`, batch);
    if (r.no) return 'no';
    if (!r.fine) return false;
    for (const end = this.now() + 2000; ; await sleep(120)) { const now = await find(); this.halt(batch); if (now?.on === on) break; if (this.now() > end) return false; }
    if (heal.plain(it.name) !== heal.plain(name)) { this.run.helped.push(`found “${it.name.slice(0, 40)}” instead of “${name.slice(0, 40)}”`); this.run.learned.push({ name, now: it.name }); }
    return true;
  }

  /** Closes what came up on top by itself. @returns 'no' after a no */
  async clear(batch) {
    const { run, agent } = this, scene = await this.look(agent), away = scene && heal.inTheWay(scene, run.skill.master.known);
    this.halt(batch);
    if (!away) return true;
    const c = await this.line(`press ${away}`, batch);
    if (c.no) return 'no';
    if (c.fine) { run.helped.push(`closed “${away.slice(0, 40)}”, which was in the way`); await agent.settle({ quiet: 120, max: 900, expectChange: true }, batch.signal); }
    return 'closed';
  }

  async openFile(file, batch) {
    const { agent } = this;
    if (!agent.files?.open || require('./places').RUNS.test(file)) return false;
    try { await agent.files.open(file); } catch { return false; }
    Object.assign(batch, { touched: true, settled: false, moves: (batch.moves || 0) + 1 });
    await agent.comesUp?.(batch, 5000);
    return true;
  }

  /** The name that a button has had since he found it again. */
  known(line) {
    const { marks = {} } = this.run.skill.master;
    if (opOf(line) === 'press') {
      const names = presses(line), now = marks[names[0]]?.now;
      return now && !names.includes(now) && this.fits(names[0], now) ? `press ${now} | ${names.join(' | ')}` : line;
    }
    return line;
  }
  fits(was, now) { return !labelRisk(now) || !!labelRisk(was); }

  /** A step found nothing: something may be in the way, or it is called something else now. @returns true, false or 'no' */
  async mend(line, raw, stage, item, batch, r) {
    const { run, agent } = this, { master } = run.skill, op = opOf(line);
    if (r.hard) return false;
    for (let round = 0; round < 2; round++) {
      const scene = await this.look(agent);
      this.halt(batch);
      if (!scene || scene.bare) return false;
      const away = heal.inTheWay(scene, master.known);
      if (away) {
        const c = await this.line(`press ${away}`, batch);
        if (c.no) return 'no';
        if (c.fine) {
          run.helped.push(`closed “${away.slice(0, 40)}”, which was in the way`);
          await agent.settle({ quiet: 120, max: 900, expectChange: true }, batch.signal);
          const again = await this.line(this.known(line), batch);
          if (again.no) return 'no';
          if (again.fine) return true;
          continue;
        }
      }
      if (op === 'expect' || op === 'until') {
        // The words of a title may be others today. What counts is whether the next step finds what it needs, and what comes of the stage.
        const next = run.skill.lines[run.skill.lines.indexOf(raw, stage.from) + 1];
        const wants = next && PRESS.has(opOf(next)) ? (opOf(next) === 'set' ? boxOf(next) : presses(next)[0]) : '';
        return !!wants && (scene.items.some((it) => heal.plain(it.name) === heal.plain(fill(`say ${wants}`, item.values).slice(4))) || !!heal.closest(scene.items, wants, { mark: master.marks[wants], known: master.known, box: opOf(next) === 'set' }));
      }
      if (!PRESS.has(op)) return false;
      const name = op === 'set' ? boxOf(line) : presses(line)[0];
      if (!name) return false;
      const all = op === 'set' ? name : presses(line).join('|');
      const hit = heal.closest(scene.items, all, { mark: master.marks[boxOf(raw) || presses(raw)[0]] || null, known: master.known, box: op === 'set' });
      if (!hit || heal.plain(hit.name) === heal.plain(name) || !this.fits(name, hit.name)) {
        // Perhaps it is on its way still.
        if (round) return false;
        await sleep(500);
        const again = await this.line(this.known(line), batch);
        if (again.no) return 'no';
        if (again.fine) return true;
        continue;
      }
      const c = await this.line(op === 'set' ? `set "${hit.name.replace(/"/g, '')}"${line.slice(line.indexOf(':', line.indexOf(name) + name.length))}` : `press ${hit.name.replace(/\|/g, ' ')}`, batch);
      if (c.no) return 'no';
      if (!c.fine) return false;
      run.helped.push(`found “${hit.name.slice(0, 40)}” instead of “${name.slice(0, 40)}”`);
      run.learned.push({ name, now: hit.name, stage: stage.id });
      return true;
    }
    return false;
  }

  /** @returns true when it looks as it did when it was shown; else the model has a look */
  async check(stage, item, batch, { proofs, was, began, n }) {
    const { run } = this, { skill } = run, sure = skill.grade === 'mastered', last = stage === this.stages().filter((s) => !s.skip).at(-1);
    const files = proofs.some((p) => p.file);
    // Once mastered, words in between need no look: files and the end always do.
    if (sure && !files && !last && !stage.risky) return true;
    const seen = await proof.shown(proofs, was, { ms: files ? LONG_MS : WAIT_MS, signal: batch.signal, uia: this.agent.uia, input: this.agent.input });
    this.halt(batch);
    if (seen.ok) for (const p of skill.params) {
      // What this stage has brought is what the next ones are about.
      const came = p.made === stage.id && proofs.find((x) => x.found)?.found;
      if (came) item.values = follows(skill.params, { ...item.given, ...Object.fromEntries(skill.params.filter((x) => !x.of).map((x) => [x.key, item.values[x.key]])), [p.key]: path.basename(came) });
    }
    if (seen.ok || seen.sure) {
      if (last || files) batch.acts.length = 0; // it has been seen: whether the picture is another one no longer matters
      return true;
    }
    const lost = seen.missing.find((p) => p.file) || seen.missing[0], words = proof.words(lost);
    if (!lost.file) {
      // Something in the way may hide it; words alone are no reason to do anything a second time.
      const scene = await this.look(this.agent), away = scene && heal.inTheWay(scene, skill.master.known);
      if (away && (await this.line(`press ${away}`, batch)).fine) { run.helped.push(`closed “${away.slice(0, 40)}”, which was in the way`); if ((await proof.shown([lost], [null], { ms: 1500, signal: batch.signal, uia: this.agent.uia, input: this.agent.input })).ok) { if (last) batch.acts.length = 0; return true; } }
      if (!last && !stage.risky) { run.unsure.push(words); return true; }
    }
    return this.toModel(stage, item, batch, `the steps went through, but it does not look as it should: ${words} was expected. Look whether it worked before doing anything twice`, null, n);
  }

  /** The rest of a stage is for the model. In a list the others go on without this one. @returns false, or throws to hand over */
  toModel(stage, item, batch, why, i, n) {
    const { run } = this, own = this.own(stage, item), left = i === null ? [] : own.slice(i);
    item.why = item.why && i === 0 && why.startsWith('this one') ? item.why : this.plainly(why, own[i ?? 0]);
    if (run.items.length > 1) {
      item.ok = false;
      if (batch.stopped) run.stopped = 'I was interrupted';
      if (++run.fails >= 2 && run.fails > run.items.filter((x) => x.ok).length) run.stopped = 'two in a row went wrong';
      return false;
    }
    run.model = true;
    run.lost = { stage: stage.id, i, own, ran: this.agent.trail.entries.length, line: i === null ? '' : run.skill.lines[stage.from + i] };
    run.gaveUp ||= run.lost;
    const rest = this.stages().filter((s) => !s.skip).slice(this.stages().filter((s) => !s.skip).indexOf(stage) + 1).map((s) => `stage ${n + 1}.${s.id}`);
    throw Object.assign(new Error(`The stage “${this.words(gapWords(stage.name, run.skill.params), item)}” stopped${left.length ? ` at \`${left[0].slice(0, 160)}\`` : ''}: ${String(why).slice(0, 300)}. ${left.length ? `Do only what is left of it, another way, with exactly these texts, names and values: ${left.join(' → ').slice(0, 700)}. ` : ''}${rest.length ? `Then write these lines as they are, they do the rest: ${rest.join(' → ')}` : 'That is the last of it.'}`), { pushedBack: true });
  }

  /** Why something did not work, for the user. */
  plainly(why, line) {
    const step = line ? explain(line).text : '';
    return /not find|no |nothing|isn.t|can.t|missing|there is/i.test(why) && step ? `I couldn’t do this step: ${step.charAt(0).toLowerCase()}${step.slice(1)}` : String(why).slice(0, 160);
  }

  /** The model got past a step. If it pressed one thing instead, he knows the new name from now on. */
  mended(lost) {
    const entries = this.agent.trail.entries.slice(lost.ran).filter((e) => e.op === 'press' && e.sure);
    if (lost.i !== null && opOf(lost.line) === 'press' && entries.length === 1) this.run.learned.push({ name: presses(lost.line)[0], now: presses(entries[0].line)[0], stage: lost.stage, model: true });
  }
}

module.exports = { Play, cap, gapsOf, pressLine };
