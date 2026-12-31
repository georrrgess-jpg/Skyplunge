'use strict';
// From "do my export for all pictures in Downloads" to the job: which files or rows are meant, what follows from what,
// whether it can go straight on the files beside whatever the user is doing, or stage by stage with the mouse, and what
// is honestly to be said and kept of it afterwards.
const fs = require('fs');
const path = require('path');
const { ready, repaired } = require('../teach/run');
const { opOf, fill, valueOf } = require('../teach/lines');
const { guarded } = require('../teach/checkpoint');
const { labelRisk } = require('../risk');
const { follows, base, extOf, endingIn, sameKind } = require('./relate');
const { Aborted } = require('../input');
const { grade } = require('./grade');
const { shown, words: sayProof } = require('./proof');
const { Play } = require('./play');
const { pathOf, there } = require('./straight');
const { gapWords } = require('./understand');
const { PRIVATE } = require('../undo/where');
const wants = require('./wants');
const { fitted } = require('./offer');
const rows = require('./rows');
const { loose, places, changes } = require('./account');

const MOST = 300, MOST_BY_MOUSE = 60, QUICK = 6; // files in one go; with the mouse; so many are done before he has answered
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

/** “Projector does not turn on” is one, “Interview Dana Miller” is a name for something. */
const sentence = (s) => { const w = String(s || '').trim().split(/\s+/); return w.length > 3 && w.length < 16 && w.slice(1).filter((x) => /^\p{Ll}{2,}/u.test(x)).length > 2; };

class Master {
  /**
   * @param deps { store, agent, talk, places, straight, explorer: async () => [{ id, folder, files }],
   *   beside: (text) => { run(fn), over({ said, outcome }) } from ../parts/undo.js, aside: (text, options) => a job on the side }
   */
  constructor(deps) {
    Object.assign(this, { explorer: async () => [], beside_: null, aside: null }, deps);
    this.made = new Set(); // files that came of his runs
    this.over = new WeakMap(); // a wish => what was done for it, see within()
    this.play = new Play({ agent: this.agent, straight: this.straight, places: this.places });
    this.asks = async (question) => (await this.agent.askApproval(question, { local: true })).yes;
  }

  /** Whether more is known of a skill than its steps. Checkpoints and steps out of a video have ways of their own. */
  takes(skill) { return !!skill?.master && !skill.how && !guarded(skill.lines); }

  /** Whether all of it goes straight on the files, so that the user keeps the mouse. */
  whole(skill, how = {}) {
    const { whole, stages } = skill.master;
    return !!whole && !how.without && !stages.some((s) => s.skip || s.ask || (s.risky && !s.ways.length)) && this.straight.can(whole.lines) && !whole.lines.some((l) => /^disk bin /.test(l) && this.agent.settings.get('approval') !== 'never');
  }
  beside(hit) { return this.whole(hit.skill); }

  // --- which ones ---------------------------------------------------------------------------------------------------
  /** Files that are selected in File Explorer, the window in front first. */
  async selected() {
    const got = await this.explorer().catch(() => []), all = Array.isArray(got) ? got : got ? [got] : [], front = String(this.agent.input.foreground?.() ?? '');
    const own = all.find((w) => w.id === front && w.files.length) || all.find((w) => w.files.length);
    return { files: own?.files || [], folder: (all.find((w) => w.id === front) || all.find((w) => w.id !== 'desktop') || all[0])?.folder || '' };
  }

  async folder(said) {
    if (/^(?:this folder|the open folder|here)$/i.test(said)) { const { folder } = await this.selected(); return folder || null; }
    const known = { photos: 'Pictures' }[said.toLowerCase()] || said;
    try { const f = this.places.full(known); if ((await fs.promises.stat(f).catch(() => null))?.isDirectory()) return f; } catch {}
    // "The invoices folder": one of that name in the user's own folders.
    for (const dir of this.places.all()) {
      const hit = (await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])).find((e) => e.isDirectory() && e.name.toLowerCase() === said.toLowerCase());
      if (hit) return path.join(dir, hit.name);
    }
    return null;
  }

  /** The files in a folder that this skill is for: of the kind that was said, else of the kind that was shown. */
  async inFolder(dir, kind, skill) {
    const src = skill.params.find((p) => p.source) || skill.params.find((p) => p.kind === 'file'), shown = extOf(src?.value || '').toLowerCase();
    const mine = kind ? wants.KINDS[kind] : wants.KINDS.picture.includes(shown) ? wants.KINDS.picture : shown ? [shown] : null;
    const all = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && !PRIVATE.test(e.name)).map((e) => e.name).filter((n) => !mine || mine.includes(extOf(n).toLowerCase()));
    return all.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((n) => path.join(dir, n));
  }

  /** @returns { items, values, missing, wrong, answer } where `answer` is why it can't be done */
  async prepare(hit, about = {}) {
    const { skill } = hit, src = skill.params.find((p) => p.source) || skill.params.find((p) => p.kind === 'file' && !p.of && !p.made) || null;
    let given = { ...hit.values }, all = [{}];
    for (const p of skill.params) {
      if (p.of || !p.value || typeof given[p.key] !== 'string') continue;
      if (p.kind === 'text') given[p.key] = fitted(p.value, given[p.key]);
      // “For orders 1041 and 1043” can put the noun in the first slot.
      // Only strip a label the numeric field actually has. Keep leading zeros.
      if (p.kind === 'amount' && /^\d+$/.test(p.value)) {
        const m = /^([\p{L} ]+?)\s+(?:#\s*)?(\d+)$/u.exec(given[p.key].trim());
        const singular = (s) => s.toLowerCase().replace(/^search /, '').replace(/s$/, '');
        if (m && singular(m[1]) === singular(p.label || '')) given[p.key] = m[2];
      }
    }
    // A whole sentence stood there, “Projector does not turn on”, and now there is only “the coffee machine”: that is no sentence to send.
    const thin = !hit.told && !hit.list && skill.params.find((p) => p.kind === 'text' && !p.of && typeof given[p.key] === 'string' && sentence(p.value) && !/["“]/.test(given[p.key]) && given[p.key].replace(/^(?:the|a|an|my|our)\s+/i, '').split(/\s+/).length < 3);
    if (thin) return { missing: thin, values: { ...given, [thin.key]: undefined } };
    if (src && !hit.list && !hit.told) given = await this.meant(skill, src, given);
    const it = hit.list;
    if (it?.rows !== undefined) {
      const from = skill.params.find((p) => p.src)?.src?.file, file = (await this.places.find(it.rows)) || (await this.listed(it.rows)) || (from && /^(?:it|that|the (?:sheet|list|table))$|^(?:sheet|list|table|spreadsheet)$/i.test(it.rows) ? await this.places.find(from) : null);
      if (!file) return { answer: `I can’t find a list called “${it.rows}”.` };
      const t = await rows.table(file).catch((e) => ({ error: e.message }));
      if (!t || t.error) return { answer: t?.error || `I can’t read “${path.basename(file)}” as a list.` };
      try { all = rows.given(t, skill.params); } catch (e) { return { answer: e.message }; }
      if (it.from) all = all.slice(Math.max(0, it.from - 2), it.to - 1); // the row numbers of a sheet count its head
      all = all.map((v) => ({ values: v, name: Object.values(v)[0] }));
    } else if (it?.folder) {
      const dir = await this.folder(it.folder);
      if (!dir) return { answer: `I can’t find the folder “${it.folder}”.` };
      all = (await this.inFolder(dir, it.kind, skill)).map((f) => ({ file: f }));
      if (!all.length) return { answer: `There is nothing in ${path.basename(dir)} that this is for.` };
    } else if (it?.selected) {
      let { files } = await this.selected();
      if (it.kind) files = files.filter((f) => wants.KINDS[it.kind].includes(extOf(f).toLowerCase()));
      if (it.one || it.most) files = files.slice(0, it.one ? 1 : it.most);
      if (!files.length && it.one) { const f = await this.inWindow(); if (f) files = [f]; }
      if (!files.length) return { answer: it.one ? 'I can’t tell which file you mean. Select it in File Explorer, or say its name.' : 'Nothing is selected in File Explorer. Select the files, then say it again.' };
      all = files.map((f) => ({ file: f }));
    } else if (src && given[src.key] === undefined && src.ask) {
      // Nobody said which file. If one of the right kind is selected or open in front, it is that one.
      // What his last run has left selected in its folder is not what they mean now.
      const { files } = await this.selected(), fit = files.filter((f) => !this.made.has(f) && !this.shownResult(skill, f)).filter((f) => extOf(f).toLowerCase() === extOf(src.value).toLowerCase() || (wants.KINDS.picture.includes(extOf(f).toLowerCase()) && wants.KINDS.picture.includes(extOf(src.value).toLowerCase())));
      if (fit.length === 1) all = [{ file: fit[0] }];
      // What was moved or renamed away and is there again under the same name, such as “scan.pdf”, is the next one.
      else if (!fit.length && src.dir && src.value && skill.master.stages.some((s) => s.proof.some((p) => p.is === 'nofile' && p.text === `${src.dir}/{${src.key}}`))) {
        const f = path.join(this.places.full(src.dir), src.value);
        if (await there(f)) all = [{ file: f }];
      } else if (!fit.length) {
        // The picture that is open in front of them.
        const f = await this.inWindow();
        if (f && extOf(f).toLowerCase() === extOf(src.value).toLowerCase()) all = [{ file: f }];
      }
    }
    if (all.length === 1 && !all[0].values) given = await this.fromList(skill, given);
    if (all.length > MOST) return { answer: `Those are ${all.length}. I do ${MOST} at once at most.` };
    if (!src && all.some((x) => x.file)) return { answer: 'I don’t know what to do with a file in this one.' };
    // "Twice as large" of a size that was shown is a number; of a picture it depends on the picture.
    if (hit.as || hit.scale || hit.size) given = wants.apply(skill, given, hit);
    const items = [];
    for (const x of all) {
      let values = { ...given, ...(x.values || {}) };
      if (x.file && src) values[src.key] = path.basename(x.file);
      const told = values; // what follows from it follows anew the next time
      values = follows(skill.params, values);
      const got = ready(skill, values, about);
      if (got.missing) return { missing: got.missing, wrong: got.wrong, values: { ...given, ...(all.length === 1 ? values : {}) } };
      const paths = {};
      if (src) {
        const file = x.file || (await this.places.find(got.values[src.key], src.dir ? this.places.full(src.dir) : ''));
        if (file) paths[src.key] = file;
        else if (skill.master.whole || src.dir) return { answer: `I can’t find “${got.values[src.key]}”.` };
        if (file && !path.isAbsolute(got.values[src.key])) got.values[src.key] = path.basename(file);
        else if (file) got.values[src.key] = path.basename(file);
      }
      const name = x.name || (src ? got.values[src.key] : skill.params.filter((p) => p.ask).map((p) => got.values[p.key]).join(', '));
      items.push({ values: got.values, given: told, paths, name, ends: endsOf(skill, got.values), ...(hit.scale && !wants.sizesOf(skill).length ? { scale: hit.scale } : {}) });
    }
    // Two files of one name with different endings would write over each other.
    return items.length ? { items } : { answer: 'There is nothing to do.' };
  }
  /** Whether a file is the one that came of it when it was shown. */
  shownResult(skill, f) {
    const values = Object.fromEntries(skill.params.map((p) => [p.key, p.value]));
    return skill.master.stages.some((s) => s.proof.some((p) => { if (p.is !== 'file') return false; try { return pathOf(p.text, { values }, this.places) === f; } catch { return false; } }));
  }

  /** "For Miller", where the first thing to be told is a file, and there is none of that name: then it is the customer. */
  async meant(skill, src, given) {
    const said = given[src.key], as = said !== undefined && /^(?<file>\S.*?\.\w{2,5})[,\s]+(?:(?:and )?(?:as|named?|called?|call (?:it|that)|name (?:it|that)) )(?<name>\S.*)$/i.exec(said)?.groups;
    // "garden.png as Garden web": the second is what the new file is called.
    const called = as && skill.params.find((p) => p !== src && p.kind === 'text' && !(p.key in given) && (p.of === src.key || /name|titel|title/i.test(p.label)));
    if (called) return { ...given, [src.key]: as.file, [called.key]: as.name };
    if (said === undefined || extOf(said) || (await this.isFile(await this.places.find(said, src.dir ? this.places.full(src.dir) : '')))) return given;
    const free = skill.params.filter((p) => p !== src && !p.of && !(p.key in given) && !['date', 'choice'].includes(p.kind)), to = free.find((p) => p.ask) || free[0];
    if (!to) return given;
    const { [src.key]: _, ...rest } = given;
    return { ...rest, [to.key]: said };
  }
  /** "For Baker", where the form was filled in from a list: the rest of that row comes along. */
  async fromList(skill, given) {
    const own = skill.params.filter((p) => p.src?.file), key = own.find((p) => given[p.key] !== undefined);
    if (!key || own.every((p) => given[p.key] !== undefined)) return given;
    const file = await this.places.find(key.src.file), t = file && (await rows.table(file).catch(() => null)), at = (p) => t.head.indexOf(p.src.column);
    const hits = t && at(key) >= 0 ? t.rows.filter((r) => String(r[at(key)]).toLowerCase() === String(given[key.key]).toLowerCase()) : [];
    if (hits.length !== 1) return given; // nobody of that name, or two
    return { ...Object.fromEntries(own.filter((p) => p.src.file === key.src.file && hits[0][at(p)]).map((p) => [p.key, hits[0][at(p)]])), ...given };
  }
  async isFile(f) { return !!f && !!(await fs.promises.stat(f).catch(() => null))?.isFile(); }
  async listed(said) {
    for (const ext of ['csv', 'xlsx', 'xlsm', 'tsv']) { const f = await this.places.find(`${said}.${ext}`); if (f) return f; }
    return null;
  }
  /** The file that is open in the window in front, by its title. */
  async inWindow() {
    const name = /^\*?(.+?\.[a-z0-9]{2,5})\b/i.exec(this.agent.input.foregroundTitle?.() || '')?.[1];
    return name ? this.places.find(name) : null;
  }

  // --- before it starts -----------------------------------------------------------------------------------------------
  /** Files that would be written over. Nothing of the user's is replaced without a yes, and the old one goes to the Recycle Bin. @returns false after a no that ends it */
  async room(skill, items) {
    const last = skill.master.stages.filter((s) => !s.skip).flatMap((s) => s.proof.filter((p) => p.is === 'file')), source = this.play.source();
    const old = [];
    for (const it of items) for (const p of last) {
      let f;
      try { f = pathOf(p.text, it, this.places, source); } catch { continue; }
      const st = await fs.promises.stat(f).catch(() => null);
      if (st?.isFile() && !Object.values(it.paths).includes(f)) old.push({ it, f });
    }
    if (!old.length) return true;
    if (this.play.run.trial) { // nothing is written over in a try-out, so it does not even ask
      for (const o of old) Object.assign(o.it, { ok: false, kept: true, why: `“${path.basename(o.f)}” is there already, and a try-out writes over nothing` });
      return false;
    }
    const some = list(old.slice(0, 3).map((o) => `“${path.basename(o.f)}”`));
    const yes = await this.asks(old.length === 1 ? `${some} is in ${path.basename(path.dirname(old[0].f))} already. Shall I replace it?` : `${some}${old.length > 3 ? ` and ${old.length - 3} more` : ''} are there already. Shall I replace them?`);
    if (!yes) {
      for (const o of old) Object.assign(o.it, { ok: false, kept: true, why: `“${path.basename(o.f)}” stayed as it was` });
      return items.some((x) => !x.kept);
    }
    for (const o of old) await this.straight.disk({ act: 'bin', files: o.f });
    return true;
  }

  /**
   * Does it. @param how { trial, without }
   * @returns true when the job is under way, or { answer } when it is done already or can't be done
   */
  async go(skill, items, text, how = {}) {
    const { agent, talk } = this, level = grade(skill.master.runs);
    if (how.trial) items = await this.copies(skill, items.slice(0, 1));
    const own = how.without ? { ...skill, master: { ...skill.master, stages: skill.master.stages.map((s) => (s.id === how.without ? { ...s, skip: true } : s)) } } : skill;
    const run = this.play.begin({ ...own, grade: level.grade }, items, { trial: !!how.trial, first: !level.tried });
    Object.assign(run, { id: skill.id, wish: text, by: talk.by || null });
    const news = !level.tried && !run.trial && changes(skill, items);
    if (news) talk.emit('caption', { kind: 'say', text: `${cap(skill.name)}: ${news}.`, voice: '' });
    if (this.whole(own, how)) {
      const work = async (signal) => {
        if (!(await this.room(own, items))) return `${run.trial ? 'I stopped' : 'Okay'}${run.trial ? ': ' : ', '}${items.length === 1 ? items[0].why : 'they all stay as they were'}.`;
        for (const it of items) {
          if (signal?.aborted) break;
          if (it.kept) continue;
          const r = await this.play.besides(it, signal);
          if (r.file) this.made.add(r.file);
          Object.assign(it, { ok: r.ok, why: r.why || '', file: r.file || '', did: r.did });
        }
        return this.told(run, skill);
      };
      const mine = this.undo?.(text) || null, inside = async (signal) => {
        let said = '';
        try { return (said = await (mine ? mine.run(() => work(signal)) : work(signal))); } finally { mine?.over({ said, outcome: items.every((x) => x.ok || x.kept) ? 'done' : 'failed' }); }
      };
      if (items.length > QUICK && this.aside) { this.aside(text, { title: `${cap(skill.name)}: ${count(items.length, 'file')}`, work: (_job, signal) => inside(signal) }); return { answer: `I’m doing ${count(items.length, 'file')} on the side. Go on with what you’re doing.` }; }
      const said = await inside();
      // Straight did not work at all for the one that was asked for: then the way it was shown.
      const one = items.length === 1 ? items[0] : null;
      if (one && !one.ok && !one.kept && !one.did && !agent.running && this.canShow(own, one)) { run.shownInstead = one.why; one.ok = null; }
      else return { answer: said };
    } else {
      if (items.length > MOST_BY_MOUSE) return { answer: `That needs the mouse, and ${items.length} are too many for one go. Try ${MOST_BY_MOUSE} at most.` };
      if (this.straight.plan?.() && !(await this.room(own, items))) return { answer: `Okay, ${items[0].why}.` };
    }
    if (items.length === 1) run.base = await this.play.base(items[0]);
    talk.emit('caption', { kind: 'clear' });
    agent.screen?.followCursor?.();
    talk.jobs.begin(text, { known: true });
    run.following = true;
    const lines = this.play.lines().filter((l) => !items[Number(/\d+/.exec(l)[0]) - 1].kept), told = items.length === 1 ? this.play.told(items[0]) : [`${skill.name} for ${items.map((i) => i.name).join(', ')}`];
    const with_ = items.length === 1 ? items[0].name : '';
    agent.follow({
      text: `${text}${with_ && !text.includes(with_) ? ` (${with_})` : ''}`, lines, told,
      // What there is to say is only known when all of it is done. He has checked each stage himself, so nobody needs to look for the words of the wish.
      done: () => { agent.trail.noReplay = true; return this.told(run, skill); },
      how: `by the skill “${skill.name}”, which the user taught him`,
      declined: () => { run.went = 'no'; return `Okay, I left it at that. ${this.sofar(run, skill)}`; },
      failed: () => { run.went = 'model'; agent.trail.noReplay = false; }, worked: () => { run.went = 'well'; this.note(run, skill); },
    });
    return true;
  }

  /**
   * As one step of a longer job that the model plans: the same stages, ways and checks as when it is asked for alone.
   * @returns false when a taught job is going on already, so that this one is done line by line
   */
  async within(skill, values, batch, about) {
    if (this.play.run?.following) return false;
    const got = await this.prepare({ skill, values, told: true }, about);
    if (got.missing) throw new Error(`the skill needs “${got.missing.label}”: skill ${skill.name} | ${skill.params.map((p) => p.label).join(' | ')}. If you don't know it, ask`);
    if (got.answer) throw new Error(got.answer);
    // What they said and what the model made of it have to be the same things.
    const { goal } = this.agent, lost = goal?.raised && goal.text ? loose(goal.text, skill, got.items[0].values).filter((x) => !goal.raised.has(`place ${x}`)) : [];
    if (lost.length) {
      for (const x of lost) goal.raised.add(`place ${x}`);
      const free = places(lost[0], skill, given(values)).map((p) => p.label);
      throw new Error(`Nothing was done yet: they said ${lost.map((x) => `“${x}”`).join(' and ')}, and that is not in the line. ${free.length ? `It may belong to ${free.map((l) => `“${l}”`).join(' or ')}. ` : ''}Write the skill line again with it where it belongs. If it has no place there, ask them`);
    }
    const { items } = got, [it] = items, run = this.play.begin({ ...skill, grade: grade(skill.master.runs).grade }, items, { first: !grade(skill.master.runs).tried });
    Object.assign(run, { id: skill.id, wish: `do my ${skill.name}` });
    // One wish, one mail: a check that has a doubt afterwards is no reason to send, buy or delete the same thing again.
    const key = JSON.stringify([skill.id || skill.name, it.values]), had = (goal && this.over.get(goal)) || new Set();
    if (had.has(key) && skill.master.stages.some((x) => x.risky)) throw new Error(`“${skill.name}” was done a moment ago with just these values. It is not done twice for one request. Tell the user with done`);
    const over = () => {
      if ((it.ok || it.unchecked) && goal) {
        this.over.set(goal, had.add(key));
        if (it.ok) this.covered(goal, skill, it);
      }
      if (it.unchecked && this.agent.trail) this.agent.trail.uncheckedSkill = it.unchecked;
      return batch.notes.push(this.told(run, skill));
    };
    if (!(await this.room(skill, items))) return void (this.agent.refused = true);
    if (this.whole(skill)) {
      const r = await this.play.besides(it, batch.signal);
      Object.assign(it, { ok: r.ok, why: r.why || '', file: r.file || '', did: r.did });
      if (r.file) this.made.add(r.file);
      if (!r.ok && (r.did || !this.canShow(skill, it))) { this.told(run, skill); throw new Error(`the skill didn't work: ${it.why}`); }
      if (r.ok) return void over();
      it.ok = null;
    }
    run.base = await this.play.base(it);
    for (const line of this.play.lines()) {
      if (batch.signal.aborted || this.agent.halted) throw new Aborted();
      if (await batch.attempt(line)) continue;
      run.following = true; // the model does what is left of it, and finished() sees what came of that
      return undefined;
    }
    return void over();
  }

  /** What this job was asked for with needs no further proof: “send the shopping mail to dana@example.com” after the shopping mail went there. */
  covered(goal, skill, item) {
    if (!goal.raised || !goal.open) return;
    const words = (t) => String(t).toLowerCase().split(/[^\p{L}\p{N}@.]+/u).filter((x) => x.length > 2), name = words(skill.name), values = Object.values(item.given || item.values).map((v) => String(v).trim().toLowerCase()).filter((v) => v.length > 3);
    const before = new Set(goal.raised), { parts } = goal.open(this.agent.trail, '', this.agent.doneSoFar);
    for (const x of [...goal.raised]) if (!before.has(x) && !(parts.includes(x) && (name.every((n) => words(x).includes(n)) || values.some((v) => x.toLowerCase().includes(v))))) goal.raised.delete(x);
  }

  /** Whether the way it was shown does the same for this file: it has to name it, or it is the very one. */
  canShow(skill, item) {
    const src = skill.params.find((p) => p.source);
    return !src || item.values[src.key] === src.value || skill.lines.some((l) => l.includes(`{${src.key}}`));
  }

  /** For a try-out: the same with a copy of the file, so that nothing happens to the real one. */
  async copies(skill, items) {
    const src = this.play.source.call({ run: { skill } });
    return Promise.all(items.map(async (it) => {
      const f = src && it.paths[src.key];
      if (!f || !(await there(f)) || !(await fs.promises.stat(f)).isFile()) return it;
      let n = 1, to;
      do { to = path.join(path.dirname(f), `${path.basename(f, path.extname(f))} (try${n > 1 ? ` ${n}` : ''})${path.extname(f)}`); n++; } while (await there(to));
      await fs.promises.copyFile(f, to, fs.constants.COPYFILE_EXCL);
      const p = skill.params.find((x) => x.source), values = follows(skill.params, { ...it.given, [p.key]: path.basename(to) });
      for (const x of skill.params) if (!x.of && !x.source && !x.ask && x.value && it.values[x.key] === x.value && String(x.value).includes(base(p.value))) values[x.key] = x.value.replace(base(p.value), base(to));
      return { ...it, values: { ...it.values, ...Object.fromEntries(Object.entries(values).filter(([k]) => skill.params.find((x) => x.key === k)?.kind !== 'date')) }, paths: { ...it.paths, [p.key]: to }, name: path.basename(to), copy: to };
    }));
  }

  // --- afterwards --------------------------------------------------------------------------------------------------------
  /** What came of it, as it was seen. Keeps it with the skill as well. */
  told(run, skill) {
    const { items } = run, good = items.filter((i) => i.ok), bad = items.filter((i) => i.ok === false && !i.kept), kept = items.filter((i) => i.kept);
    if (!run.following) this.note(run, skill);
    const name = cap(skill.name), help = [...new Set(run.helped)].slice(0, 2), more = help.length ? ` I ${list(help)}.` : '', doubt = run.unsure.length ? ` I couldn’t see whether ${run.unsure[0]}.` : '';
    if (run.trial) return `${run.stopped ? `I tried it up to “${run.stopped}” and stopped there` : good.length ? `The try-out worked${items[0].copy ? `, on a copy: “${path.basename(items[0].copy)}”` : ''}` : `The try-out didn’t work: ${bad[0]?.why || 'I couldn’t see that it did'}`}.${more}`;
    if (items.length === 1) {
      const [it] = items;
      if (it.kept) return `Okay, ${it.why}.`;
      if (it.unchecked && skill.master.stages.some(s => s.risky && !s.skip)) {
        return `${name} — I ran the steps, but couldn’t check ${it.unchecked}. I won’t repeat the action automatically.`;
      }
      if (it.unchecked) return `${name}${it.name ? ` for ${it.name}` : ''}: I did it, but couldn’t check ${it.unchecked}. I won’t repeat it automatically.`;
      if (it.ok && !run.saw && !it.verified?.size) return `${name}${it.name ? ` for ${it.name}` : ''}: I did it, but couldn’t check whether it worked.${more}`.slice(0, 260);
      if (it.ok) return `${name}${it.name ? ` for ${it.name}` : ''}: done.${it.file ? ` It’s “${path.basename(it.file)}” in ${path.basename(path.dirname(it.file))}.` : ''}${more}${doubt}`.slice(0, 260);
      return `${name} didn’t work: ${it.why || 'I couldn’t see that it did'}`.replace(/\.?$/, '.');
    }
    const some = bad.slice(0, 3).map((i) => `${i.name}: ${i.why || 'no result'}`).join('; ');
    return `${name}: ${good.length === items.length ? `all ${items.length} are done` : `${good.length} of ${items.length} are done`}.${kept.length ? ` ${count(kept.length, 'one').replace('ones', 'of them')} stayed as ${kept.length === 1 ? 'it was' : 'they were'}.` : ''}${bad.length ? ` Not done: ${some}${bad.length > 3 ? ` and ${bad.length - 3} more` : ''}.` : ''}${run.stopped && !bad.length ? ` I stopped: ${run.stopped}.` : ''}${more}${doubt}`;
  }

  /** What had been done before they said no. */
  sofar(run, skill) {
    const good = run.items.filter((i) => i.ok).length;
    return run.items.length > 1 ? `${good} of ${run.items.length} are done.` : `${cap(skill.name)} isn’t finished.`;
  }

  /** One run more for the history, and the new names of buttons that proved right. */
  note(run, skill, { model = false } = {}) {
    if (run.noted) return;
    run.noted = true;
    const { items } = run, bad = items.filter((i) => i.ok === false && !i.kept), done = items.filter((i) => i.ok), now = this.store.get(run.id);
    if (!now?.master || (!done.length && !bad.length && !run.trial)) return;
    const ok = !bad.length && (done.length > 0 || run.trial);
    if (ok && !model) for (const l of run.learned) {
      const m = now.master.marks[l.name];
      if (labelRisk(l.now) && !labelRisk(l.name)) continue;
      if (m) m.now = l.now;
      else now.master.marks[l.name] = { type: 0, rx: 0, ry: 0, near: [], now: l.now };
    }
    this.store.ran(run.id, { ok, ms: Date.now() - run.since, count: items.length, what: items.length === 1 ? items[0].name || '' : count(items.length, 'time'), helped: model ? 'asked for help with a step' : [...new Set(run.helped)].join('; ').slice(0, 240), why: bad[0]?.why || '', ...(run.trial ? { trial: true } : {}), ...(model ? { model: true } : {}) });
  }

  /** The job with the mouse is over. What the model did instead of a step may be the way from now on, once they say so. */
  finished() {
    const { run } = this.play, { agent } = this;
    if (!run?.following || (agent.inbox.length && !agent.halted)) return null;
    this.play.run = null;
    const skill = this.store.get(run.id);
    if (!skill) return null;
    if (run.went === 'well') return null; // told() has kept it
    const fine = !agent.halted && !agent.refused && agent.ended?.op === 'done' && !run.items[0].unchecked &&
      (!run.gaveUp || run.confirmed === true) && !run.items[0].why.startsWith('it isn’t so');
    if (agent.halted || agent.refused) return null; // a stop or a no says nothing about how well he can do it
    if (run.items.length === 1) run.items[0].ok = fine;
    if (!fine && !run.items[0].why) run.items[0].why = 'I couldn’t finish it';
    this.note(run, skill, { model: true });
    if (!fine || run.items.length > 1 || !run.gaveUp) return null;
    const lines = this.better(run, skill);
    if (lines) try { this.store.offer(skill.id, { lines }); return { skill, by: run.by }; } catch (e) { console.error('The new way cannot be kept:', e.message); }
    return null;
  }

  /**
   * The model says that it is done, after a stage of the skill had stopped. What the skill knows of how that looks counts more.
   * @returns what is to be said; throws once, so that it has another go
   */
  async owed(text, signal) {
    if (this.agent.trail?.uncheckedSkill) return 'I couldn’t verify ' + this.agent.trail.uncheckedSkill + '. I won’t repeat it automatically.';
    if (this.agent.trail?.unseen) return 'I did it, but couldn’t check what was in the boxes when it was sent.';
    const { run } = this.play;
    if (!run?.following || !run.gaveUp || run.items.length > 1 || this.agent.refused || this.agent.halted) return text;
    if (run.held) { run.items[0].why = `${run.held}, so I didn’t send it`; return `I couldn’t finish it: ${run.items[0].why}.`; }
    for (const [id, { proofs, was }] of Object.entries(run.items[0].owes || {})) {
      const final = run.base?.find((g) => g.id === id);
      const files = proofs.map((p, i) => ({ p, w: was[i] })).filter(({ p }) => p.file && (!final || final.proofs.some((goal) => p.file === goal.file || goal.text === p.text)));
      const seen = await shown(files.map((x) => x.p), files.map((x) => x.w), { ms: 1200, signal });
      if (seen.ok) continue;
      const lost = sayProof(seen.missing[0]);
      if (!run.owed) { run.owed = true; throw Object.assign(new Error(`Not said to the user yet: it is not so that ${lost}, and that is how it looks when it has worked. Something may still be open or in the way. Put it right; if that can't be done, say so`), { pushedBack: true }); }
      run.items[0].why = `it isn’t so that ${lost}`;
      return `I couldn’t finish it: it isn’t so that ${lost}.`;
    }
    // The model may have done the stages after that as well, each in its own way. They have to look as they did, too.
    const { lost, blind } = await this.play.after(run.items[0], signal);
    if (lost && !run.owed) { run.owed = true; throw Object.assign(new Error(`Not said to the user yet: it is not so that ${lost}, and that is how it looks when it has worked. Something may have been in the way. Put it right; if that can't be done, say so`), { pushedBack: true }); }
    if (lost) { run.items[0].why = `it isn’t so that ${lost}`; return `I couldn’t finish it: ${run.items[0].why}.`; }
    if (blind) {
      run.items[0].unchecked = blind;
      run.items[0].why = 'I couldn’t check ' + blind;
      return 'I couldn’t check ' + blind + '. I won’t repeat it automatically.';
    }
    run.confirmed = true;
    return text;
  }

  /** The steps of the skill, with what the model did in the place of those that did not work. */
  better(run, skill) {
    const { values } = run.items[0], filled = skill.lines.map((l) => fill(l, values)), { gaveUp } = run, entries = [];
    const stage = (id) => skill.master.stages.find((s) => s.id === id), as = (l) => ({ op: opOf(l), line: l, sure: true });
    const failed = stage(gaveUp.stage);
    entries.push(...filled.slice(0, failed.from + (gaveUp.i ?? failed.to - failed.from)).map(as));
    for (const e of this.agent.trail.entries.slice(gaveUp.ran)) {
      const s = e.op === 'stage' && stage(/(s\d+)/.exec(e.line)?.[1]);
      if (s) entries.push(...filled.slice(s.from, s.to).map(as)); else entries.push(e);
    }
    return repaired({ ...skill, params: skill.params.filter((p) => skill.lines.some((l) => l.includes(`{${p.key}}`))) }, values, entries);
  }

  /** What a stage is called today, for the panel. */
  called(line) {
    const { run } = this.play, m = /^(\d+)\.(s\d+)$/.exec(line), stage = m && run && run.skill.master.stages.find((s) => s.id === m[2]);
    return stage ? this.play.words(gapWords(stage.name, run.skill.params), run.items[Number(m[1]) - 1]).slice(0, 60) : 'The next stage';
  }
}

/** The ending that goes with the format that was chosen, when that is another one than was shown. */
function endsOf(skill, values) {
  const p = skill.params.find((x) => x.kind === 'choice' && endingIn(x.value || '')), from = p && endingIn(p.value), to = p && endingIn(values[p.key] || '');
  return from && to && !sameKind(from, to) ? { from, to: to === 'jpeg' ? 'jpg' : to } : null;
}

module.exports = { Master, valueOf };
