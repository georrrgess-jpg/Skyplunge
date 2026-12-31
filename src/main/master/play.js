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
const { ACTS, there } = require('./straight');
const account = require('./account');

const WAIT_MS = 4500, LONG_MS = 20000; // for a stage to show that it worked; for one that makes a file
const PRESS = new Set(['press', 'set']), BLIND = new Set(['key', 'type', 'write', 'cell']), BOXED = new Set([50002, 50013]);
const stopped = (e) => e instanceof Aborted;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const SENDS = /^(?:click|press|send|submit|post|share|publish|buy|order|pay|delete|remove|i do this for the first time)\b/i;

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
    const run = (this.run = { skill, items, trial, first, helped: [], since: this.now(), lost: null, done: [], fails: 0, unsure: [], stopped: '', learned: [], looked: new Set(), saw: false, text: '' });
    this.telling();
    for (const [n, it] of items.entries()) Object.assign(it, { n, was: {}, old: null, ok: null, why: '', home: homeOf(skill, it) }); // where it lay before anything moved it
    return run;
  }

  /** The question before something goes out shows what goes out: "Click “Send”? To: kim@example.com · Subject: …" */
  telling() {
    const { agent } = this, self = this;
    if (!agent || agent.beforeAsking?.taught) return;
    const was = agent.beforeAsking, tell = (question) => [was?.(question), SENDS.test(question) ? agent.trail?.unseen ? 'I can’t see anything in the boxes.' : this.run?.text : ''].filter(Boolean).join(' ');
    agent.beforeAsking = Object.assign(tell, { taught: true });
    // The model does the rest of a stage with its own steps. Nothing that belongs in one box goes out standing in another.
    const consent = agent.consent;
    if (consent) agent.consent = async function (question, ...more) { await self.fit(question); return consent.call(this, question, ...more); };
  }

  /** Throws when the boxes do not hold what they should, before the model may send them off. */
  async fit(question) {
    const { run } = this, lost = run?.following && run.items.length === 1 && run.lost;
    if (!SENDS.test(question)) return;
    if (!lost) return this.empty();
    const stage = this.stages().find((s) => s.id === lost.stage), item = run.items[0], from = stage.from + (lost.i ?? 0), { lines } = run.skill;
    // The model may go on beyond the stage: which of the steps that send something is it at?
    const sends = lines.flatMap((l, i) => (i >= from && opOf(l) === 'press' && labelRisk(presses(l)[0] || '') && !run.sent?.has(i) ? [i] : [])), at = sends.find((i) => heal.plain(question).includes(heal.plain(presses(fill(lines[i], item.values))[0]))) ?? sends[0];
    const wants = this.wants(lines.slice(0, at ?? stage.to), item), scene = wants.length ? await this.look(this.agent) : null;
    if (!scene || scene.bare) return;
    const { wrong: [w], seen } = account.inBoxes(wants, scene.items), cut = (s) => s.replace(/\s+/g, ' ').slice(0, 120);
    const boxes = scene.items.filter((x) => (x.value !== undefined || x.type === 50004) && wants.some((y) => heal.plain(y.box) === heal.plain(x.name)));
    if (!w && boxes.length > 1 && boxes.every((x) => !x.value?.trim()) && !run.bare) { run.bare = true; throw new Error('Not pressed: there is nothing in the boxes yet. Something may have been in the way when it was typed. Fill them in first'); }
    run.held = w ? `“${w.box}” held “${cut(w.holds)}”` : '';
    if (w) throw new Error(`Not pressed: “${w.box}” holds “${cut(w.holds)}”, and only “${cut(w.value)}” belongs there. Put each box right first`);
    for (const b of seen) run.looked.add(b);
    if (at !== undefined) (run.sent ||= new Map()).set(at, seen.length > 0);
    if (seen.length) run.text = this.sum(wants);
  }

  /** What was just typed is in no box: something was in the way and swallowed it. An empty mail is nothing anybody wants sent. */
  async empty() {
    const { agent } = this, { entries = [] } = agent.trail || {}, from = entries.findLastIndex((e) => e.op === 'press');
    if (this.run?.following && !this.run.model) return; // his own steps have looked already
    const typed = entries.slice(from + 1).filter((e) => ['type', 'write', 'paste'].includes(e.op)).map((e) => String(e.line || '').slice(e.op.length + 1));
    if (!typed.some((t) => t.length > 15)) return;
    const scene = await this.look(agent), boxes = scene?.items.filter((x) => x.type === 50004) || []; // an empty box comes without a value
    if (boxes.length < 2) return;
    if (boxes.some((x) => x.value?.trim())) {
      // Typed from box to box with Tab: one box too far, and everything stands in the wrong one. The text below is no box here.
      const lost = typed.flatMap((t) => t.split('\\t').slice(0, -1)).find((t) => t.trim() && !boxes.some((x) => account.stands(t, x.value || '')));
      if (lost) throw new Error(`Not pressed: “${lost.slice(0, 80)}” is in none of the boxes. ${boxes.slice(0, 4).map((x) => `“${x.name}” holds “${(x.value || '').slice(0, 60)}”`).join(', ')}. Put each right with \`set\` first`);
      const all = [...new Set(typed.flatMap((t) => t.split('\\t')).map(heal.plain).filter((t) => t.length > 4))], two = boxes.find((x) => all.filter((t) => heal.plain(x.value || '').includes(t) && !all.some((o) => o !== t && o.includes(t))).length > 1);
      if (two) throw new Error(`Not pressed: “${two.name}” holds two things in one: “${two.value.slice(0, 100)}”. Put each box right with \`set\` first`);
      return;
    }
    // There are programs that never say what is in a box: the third time it goes on, and he says what he could not see.
    const { trail } = agent, times = (trail.emptied = (trail.emptied || 0) + 1);
    trail.unseen = times > 2;
    if (times < 3) throw new Error(`Not pressed: there is nothing in the boxes yet. Something may have been in the way when it was typed${times > 1 ? ', and the cursor may be in none of them: use `set` for each box' : ''}. Fill them in first`);
  }

  /** The files that the stages are to bring or change, as they are before anything is done. */
  async base(item) {
    const stages = this.stages().filter((s) => !s.skip);
    const files = stages.map((s) => this.proofs(s, item).filter((p) => p.file));
    return Promise.all(stages.map(async (s, k) => {
      const proofs = files[k].filter((p) => {
        const same = (x) => x.file === p.file;
        if (files.slice(k + 1).some((group) => group.some(same))) return false;
        // Temporary files created and moved inside the job had no initial state.
        return p.is !== 'nofile' || !files.slice(0, k).some((group) => group.some(same));
      });
      return { id: s.id, proofs, was: await proof.before(proofs) };
    }));
  }

  /** The stages that the model did after one had stopped. @returns { lost: what is not so, blind: what nobody could see } */
  async after(item, signal) {
    const { run } = this;
    let blind = '';
    for (const s of this.stages()) {
      if (s.skip || run.passed?.has(s.id)) continue;
      const { proofs = [], was } = run.base?.find((b) => b.id === s.id) || {};
      if (proofs.length) {
        const seen = await proof.shown(proofs, was, { ms: 1200, signal });
        if (!seen.ok) return { lost: proof.words(seen.missing[0]) };
        const lacks = await this.inside(s, item, proofs);
        if (lacks) return { lost: `everything is in it: ${lacks}` };
      } else if (s.risky) {
        const words = this.proofs(s, item).filter((p) => p.is === 'word' || p.is === 'title');
        if (!(words.length && (await proof.shown(words, [], { ms: 400, signal, uia: this.agent.uia, input: this.agent.input })).ok)) blind ||= `whether “${this.words(gapWords(s.name, run.skill.params), item)}” worked`;
      } else if (s === this.stages().findLast((x) => !x.skip)) {
        const words = this.proofs(s, item).filter((p) => !p.file);
        const actions = this.own(s, item);
        if (!words.length && actions.filter(l => /^set /.test(l)).length === 1 && await this.settingRead(actions.at(-1))) continue;
        // A successful explicit wait after the replacement action is usable
        // evidence for a non-risky stage with no recorded end marker.
        const recovery = this.agent.trail?.entries?.slice(run.gaveUp?.ran ?? 0) || [];
        const last = recovery.at(-1);
        if (!words.length && last?.op === 'expect' && last.sure && recovery.some((e) => e.sure && e.op === 'press')) continue;
        if (!words.length || !(await proof.shown(words, [], { ms: 500, signal, uia: this.agent.uia, input: this.agent.input })).ok) blind ||= 'the final result';
      }
    }
    return { lost: '', blind: item.unchecked || blind };
  }

  /** What is about to go out, for the question about it. */
  sum(wants) { return wants.map((w) => `${w.box}: ${w.value.replace(/\s+/g, ' ').slice(0, 160)}`).join(' · ').slice(0, 420); }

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
    const { whole } = this.run.skill.master;
    const goals = await this.base(item);
    // Verify every surviving output, including earlier copies. A name that
    // another step moves away is intentionally absent from base().
    const proofs = goals.flatMap((g) => g.proofs), was = goals.flatMap((g) => g.was);
    let file = '', did = 0;
    try {
      for (const l of whole.lines) { file = (await this.straight.run(l, item, this.source(), { signal })) || file; did++; }
    } catch (e) {
      if (stopped(e) || signal?.aborted) throw e instanceof Aborted ? e : new Aborted();
      return { ok: false, did, why: e.message, gone: !!e.gone };
    }
    const seen = await proof.shown(proofs, was, { ms: 1500, signal });
    if (seen.ok && proofs.length) this.run.saw = true;
    if (!proofs.length) {
      item.unchecked = 'the final file';
      return { ok: false, file, did, why: 'I couldn’t check the final file' };
    }
    return seen.ok ? { ok: true, file, did } : { ok: false, did, why: `${cap(proof.words(seen.missing[0]))}: that is not so`, file };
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
  /**
   * On a slow PC a file is noticed late while he is shown a job, and is put down to the stage after the one that made it. What was not
   * there when the job began is new all the same, or he would wait for a second one. Unless a stage before has shown it already.
   */
  async early(stage, item, proofs, was) {
    const all = this.stages(), made = (s) => this.proofs(s, item).filter((p) => p.is === 'file' && p.file);
    item.old ||= new Set((await Promise.all(all.flatMap(made).map(async (p) => ((await there(p.file)) ? p.file : '')))).filter(Boolean));
    const shown = new Set(all.slice(0, all.indexOf(stage)).flatMap(made).map((p) => p.file));
    proofs.forEach((p, i) => { if (p.is === 'file' && was[i] && !item.old.has(p.file) && !shown.has(p.file)) was[i] = null; });
  }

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
    if (free) (item.free ||= {})[id] = free;
    const proofs = this.proofs(stage, item), was = await proof.before(proofs), began = this.now(), lost = run.lost;
    await this.early(stage, item, proofs, was);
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
    (run.passed ||= new Set()).add(id);
    const last = stage === this.stages().findLast((s) => !s.skip);
    if ((stage.risky || last) && !item.verified?.has(id)) item.unchecked ||= 'whether “' + this.words(gapWords(stage.name, run.skill.params), item) + '” worked';
    if (last) {
      item.ok = !item.unchecked;
      item.why = item.unchecked ? 'I couldn’t check ' + item.unchecked : '';
    }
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
      let fine = true, did = 0, settingsChecked = true;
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
        if (w.by === 'settings' && /^set /.test(line) && !(await this.settingRead(line))) settingsChecked = false;
        did++;
      }
      if (fine && w.by === 'settings' && settingsChecked && /^set /.test(w.lines.at(-1))) (item.verified ||= new Set()).add(stage.id);
      if (fine) return true;
      if (did) return false;
    }
    return false;
  }

  /** A Settings page opening is not the goal. Read back the selected
   * option or switch in that window, before leaving for another page. */
  async settingRead(line) {
    const set = /^set (?:"([^"]+)"|([^:]+)): (.+)$/.exec(line || '');
    if (!set) return false;
    const view = await this.look(this.agent);
    if (!view || !/^systemsettings(?:\.exe)?$/i.test(view.exe) || view.id !== this.agent.input.foreground()) return false;
    const name = set[1] || set[2], value = set[3], key = heal.plain(name);
    const found = this.run.learned.findLast(l => heal.plain(l.name) === key)?.now || this.run.skill.master.marks?.[name]?.now;
    const matches = view.items.filter(x => (heal.plain(x.name) === key || (found && x.name === found)) &&
      (x.on !== undefined || x.value !== undefined));
    if (matches.length !== 1) return false;
    const [control] = matches;
    if (/^(on|off)$/.test(value)) return control.on === (value === 'on');
    return account.inBoxes([{ box: control.name, value }], matches).seen.length === 1;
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
    let looked = false, settingsChecked = true;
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
      if (!way) return this.toModel(stage, item, batch, 'a notice is still in the way', i, n);
      // It may have come up while he was going to the cell, and then he is not there.
      const cell = way === 'closed' && opOf(lines[i - 1] || '') === 'cell' && fill(lines[i - 1], item.values);
      if (cell) { await this.line('key esc', batch); await this.line(stage.below ? await this.free(cell, stage) : cell, batch); }
      // A dismissed notice can leave focus on a vanished button. Reacquire
      // the one editable document only for a demonstrated full replacement.
      if ((line === 'key ctrl+a' && (way === 'closed' || lines.slice(0, i).some((l) => opOf(l) === 'file'))) ||
          (way === 'closed' && /^(?:type|write) /.test(line) && lines[i - 1] === 'key ctrl+a')) {
        const target = this.proofs(stage, item).find((p) => p.is === 'changed');
        if (target && /\.(?:txt|md|docx)$/i.test(target.file)) {
          const name = path.basename(target.file), win = this.agent.input.front();
          const right = () => {
            const w = this.agent.input.front();
            const title = (w?.title || '').replace(/^\*/, '').toLowerCase();
            return !!w && w.id === win?.id && (title === name.toLowerCase() || title.startsWith(name.toLowerCase() + ' - '));
          };
          if (!right()) return this.toModel(stage, item, batch, 'the document changed after a notice', i, n);
          const focus = await this.agent.uia.focused({ patience: 450 }).catch(() => null);
          if (focus?.password) return this.toModel(stage, item, batch, 'the password field needs your attention', i, n);
          if (focus?.type !== 50030) {
            const list = await this.agent.uia.outline(win.id, { max: 100, patience: 500, words: true }).catch(() => null);
            const docs = list?.items?.filter((x) => x.type === 50030 && !x.password && x.name && !/[|\r\n]/.test(x.name));
            if (!right() || docs?.length !== 1 || !(await this.line('press ' + docs[0].name, batch)).fine)
              return this.toModel(stage, item, batch, 'the document lost focus', i, n);
          }
          const now = focus?.type === 50030 ? focus : await this.agent.uia.focused({ patience: 450 }).catch(() => null);
          if (!right() || now?.type !== 50030 || now.password || (line !== 'key ctrl+a' && !(await this.line('key ctrl+a', batch)).fine))
            return this.toModel(stage, item, batch, 'I couldn’t verify the editor after a notice', i, n);
          if (way === 'closed' || focus?.type !== 50030) this.run.helped.push('returned to the document after the notice');
        }
      }
      looked = blind;
      const turn = /^set (?:"([^"]+)"|([^:]+)): (on|off)$/.exec(line);
      if (turn) {
        const t = await this.turn(turn[1] || turn[2], turn[3] === 'on', batch);
        if (t === 'no') return false;
        if (t) {
          if (settingsChecked && i === lines.length - 1) (item.verified ||= new Set()).add(stage.id);
          continue;
        }
      }
      const goes = op === 'press' && (labelRisk(presses(line)[0] || '') || !lines.slice(i + 1).some((l) => PRESS.has(opOf(l)) || BLIND.has(opOf(l))));
      if (goes) { const bad = await this.boxes(skill.lines.slice(0, stage.from + i), item, batch); if (bad === 'no') return false; if (bad) return this.toModel(stage, item, batch, bad, i, n); }
      if (goes && stage.risky) {
        const words = this.proofs(stage, item).filter((p) => !p.file);
        if (words.length && (await proof.shown(words, [], { ms: 0, signal: batch.signal, input: this.agent.input, uia: this.agent.uia })).ok)
          item.unchecked ||= 'whether the confirmation is new';
      }
      const r = await this.line(this.known(line), batch);
      if (goes) this.run.text = '';
      if (r.fine && op === 'set' && !stage.risky && !stage.proof.length && /^systemsettings(?:\.exe)?$/i.test(this.agent.input?.front?.()?.exe || '')) {
        if (!(await this.settingRead(line))) settingsChecked = false;
        if (settingsChecked && i === lines.length - 1) (item.verified ||= new Set()).add(stage.id);
      }
      if (r.fine) continue;
      if (r.no) return false;
      if (goes && stage.risky && r.hard) {
        item.unchecked ||= 'whether the action went through';
        item.ok = false;
        item.why = r.why;
        return false;
      }
      const did = await this.mend(line, raw, stage, item, batch, r);
      if (did === 'no') return false;
      if (did) continue;
      return this.toModel(stage, item, batch, r.why, i, n);
    }
    return true;
  }

  /** What the steps fill in, box by box, since the last thing that went out. @returns [{ box, value, line, op }] */
  wants(lines, item) {
    const wants = [];
    for (const [i, raw] of lines.entries()) {
      const line = fill(raw, item.values), op = opOf(line);
      if (op === 'press' && !['write', 'type'].includes(opOf(lines[i + 1] || ''))) { wants.length = labelRisk(presses(line)[0] || '') ? 0 : wants.length; continue; }
      const box = op === 'set' ? boxOf(line) : ['write', 'type'].includes(op) && opOf(lines[i - 1] || '') === 'press' ? presses(fill(lines[i - 1], item.values))[0] : '';
      const value = op === 'set' ? line.slice(line.indexOf(':', line.indexOf(box) + box.length) + 1).trim() : line.slice(op.length + 1);
      if (!box || !value || /^(?:on|off)$/.test(value)) continue;
      // Filled in a second time: the last one counts.
      const twice = wants.findIndex((w) => w.box === box);
      if (twice >= 0) wants.splice(twice, 1);
      wants.push({ box, value: value.replace(/\\n/g, '\n').replace(/\\t/g, '\t').trim(), line, op });
    }
    return wants;
  }

  /**
   * Before a page or a mail is sent off: whether each value stands in its box, and only there. One that does not is put in once more.
   * @returns '' when all is well, 'no' after a no, or what is wrong in words for the model
   */
  async boxes(lines, item, batch) {
    const { run, agent } = this, wants = this.wants(lines, item);
    if (!wants.length) return '';
    for (let round = 0; ; round++) {
      const scene = await this.look(agent);
      this.halt(batch);
      if (!scene || scene.bare) return '';
      const { wrong, seen } = account.inBoxes(wants, scene.items);
      if (!wrong.length) {
        for (const b of seen) run.looked.add(b);
        run.text = this.sum(wants);
        return '';
      }
      const [w] = wrong;
      if (round > 1) return `“${w.box}” holds “${w.holds.replace(/\s+/g, ' ').slice(0, 120)}”, and “${w.value.replace(/\s+/g, ' ').slice(0, 120)}” belongs there. Put that right before anything is sent`;
      const way = await this.clear(batch);
      if (way === 'no') return 'no';
      if (!way) return 'a notice is still in the way';
      for (const x of wrong) {
        const again = x.line || wants.find((y) => y.box === x.box);
        if (again.op !== 'set') {
          if (!(await this.line(`press ${x.box.replace(/\|/g, ' ')}`, batch)).fine ||
              !(await this.line('key ctrl+a', batch)).fine) return 'the cursor did not return to “' + x.box + '”';
        }
        const reset = await this.line(again.line, batch);
        if (reset.no) return 'no';
        if (!reset.fine) return 'I couldn’t restore “' + x.box + '”';
      }
    }
  }

  /** Whether what was written into a file is in it now that it is saved. @returns what is missing, in words for the model, or '' */
  async inside(stage, item, proofs) {
    const { run } = this, all = this.stages(), k = all.indexOf(stage), before = all.slice(0, k).findLast((s) => s.proof.some((p) => p.is !== 'word' && p.is !== 'title')), lines = run.skill.lines.slice(before?.to ?? 0, stage.to);
    // What was typed to look for something or to go somewhere stands in no file.
    const wrote = lines.filter((l, i) => !/^key (?:.* )?(?:ctrl\+[fgh]|f2|f5)\b/.test(lines[i - 1] || '')), wants = account.written(wrote, item.values);
    const table = proofs.filter((p) => p.file && p.is !== 'nofile' && require('./rows').LIST.test(p.file));
    if (table.length === 1) {
      const expected = account.cells(lines, item.values, item.free?.[stage.id]);
      if (expected.length) {
        const mismatch = await account.checkCells(table[0].file, expected);
        if (mismatch === null) {
          item.unchecked ||= 'the saved cells in “' + path.basename(table[0].file) + '”';
          return '';
        }
        if (mismatch) return mismatch;
        run.looked.add(path.basename(table[0].file));
        if (wrote.every((l, i) => !/^(?:type|write|paste) /.test(l) || /^cell /i.test(wrote[i - 1] || ''))) return '';
      }
    }
    if (!wants.length) return '';
    // A stage may write into two files, and not everything into both.
    let lack = null, name = '';
    for (const p of proofs.filter((x) => x.file && (x.is === 'changed' || x.is === 'file'))) {
      const { missing, seen } = await account.inFile(p.file, wants);
      if (!seen) {
        if (/\.(?:docx|txt|md|csv|tsv|xlsx|xlsm|html?|json|rtf)$/i.test(p.file)) item.unchecked ||= 'the contents of “' + path.basename(p.file) + '”';
        continue;
      }
      lack = lack ? lack.filter((m) => missing.includes(m)) : missing;
      name ||= path.basename(p.file);
      run.looked.add(path.basename(p.file));
    }
    if (lack?.length) return `the file “${name}” was saved, but ${lack.slice(0, 3).map((m) => `“${m.replace(/\s+/g, ' ').slice(0, 80)}”`).join(' and ')} ${lack.length > 1 ? 'are' : 'is'} not in it`;
    return '';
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
    if (!c.fine) return false;
    run.helped.push(`closed “${away.slice(0, 40)}”, which was in the way`);
    await agent.settle({ quiet: 120, max: 900, expectChange: true }, batch.signal);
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

  /** A notice can swallow Enter after a filter. Reapply only the
   * demonstrated search, then require one result. Never choose by position. */
  async download(stage, item, scene, batch) {
    const expected = this.proofs(stage, item).filter((p) => p.is === 'any' || p.is === 'file');
    if (expected.length !== 1 || stage.risky) return false;
    const ext = path.extname(expected[0].file).slice(1).toLowerCase();
    const matches = (view) => view.items.filter((x) => [50000, 50005].includes(x.type) &&
      ['download', 'download ' + ext, 'get ' + ext].includes(heal.plain(x.name)) && !labelRisk(x.name));
    let hits = matches(scene);
    if (hits.length > 1) {
      const lines = this.own(stage, item);
      const query = lines.findLast((l) => /^set "?search[^:]*: .+\\n$/i.test(l));
      const button = scene.items.filter(x => x.type === 50000 && /^(?:search|find)$/i.test(x.name));
      if (!query || button.length !== 1 || !(await this.line(query.slice(0, -2), batch)).fine) return false;
      if (!(await this.line('press ' + button[0].name, batch)).fine) return false;
      await this.agent.settle({ quiet: 180, max: 1500, expectChange: true }, batch.signal);
      const next = await this.look(this.agent);
      if (!next || next.id !== scene.id) return false;
      const want = this.wants([query], item);
      if (want.length !== 1 || !account.inBoxes(want, next.items).seen.length) return false;
      hits = matches(next);
    }
    if (hits.length !== 1 || this.agent.input.foreground() !== scene.id || !/^[a-z0-9 ]+$/i.test(hits[0].name)) return false;
    const r = await this.line('press ' + hits[0].name, batch);
    if (r.no) return 'no';
    if (r.fine) this.run.helped.push('found the download after checking the search results');
    return r.fine;
  }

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
      if (op === 'press' && /^download$/i.test(name) && round === 0 && /things fit|nothing called|not find|no such|isn.t|not see|no .*named/i.test(r.why)) {
        const got = await this.download(stage, item, scene, batch);
        // Neither an unresolved list nor a failed download is a cue to
        // press a different button based on its old position.
        return got;
      }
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
    if (seen.ok) run.saw = true;
    if (seen.ok || seen.sure) {
      const lacks = files ? await this.inside(stage, item, proofs) : '';
      if (lacks) return this.toModel(stage, item, batch, lacks, null, n);
      if (seen.ok || (seen.sure && !stage.risky)) (item.verified ||= new Set()).add(stage.id);
      if (last || files) batch.acts.length = 0; // it has been seen: whether the picture is another one no longer matters
      return true;
    }
    const lost = seen.missing.find((p) => p.file) || seen.missing[0], words = proof.words(lost);
    if (!lost.file) {
      // Something in the way may hide it; words alone are no reason to do anything a second time.
      const scene = await this.look(this.agent), away = scene && heal.inTheWay(scene, skill.master.known);
      if (away && (await this.line(`press ${away}`, batch)).fine) {
        run.helped.push(`closed “${away.slice(0, 40)}”, which was in the way`);
        if ((await proof.shown(proofs, was, { ms: 1500, signal: batch.signal, uia: this.agent.uia, input: this.agent.input })).ok) {
          (item.verified ||= new Set()).add(stage.id);
          if (last) batch.acts.length = 0;
          return true;
        }
      }
      if (!last && !stage.risky) { run.unsure.push(words); return true; }
    }
    // A missing receipt is not permission to submit the same action again.
    if (stage.risky && !lost.file) {
      item.unchecked ||= words;
      return true;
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
