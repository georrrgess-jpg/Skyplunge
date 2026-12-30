'use strict';
// One lesson, from "watch this" to a skill in the list: watching, boiling it
// down, and the few questions that only the user can answer.
const { late } = require('../late');
const EventEmitter = require('events');
const { distil, settle, tidy, lasting } = require('./distil');
const { explain, flat, visible, fill, valueOf } = require('./lines');
const { study, made } = late(() => require('../master/understand'));
const { compare } = late(() => require('../master/merge'));

const LONGEST_MS = 20 * 60000; // nobody shows something for longer; they have forgotten about it
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const q = (s, n = 40) => `“${cut(s.replace(/\s+/g, ' ').trim(), n)}”`;

/** What was just seen, for the list on the screen. null for what says nothing. */
function seenAs(a) {
  const into = a.field?.name ? ` in ${q(a.field.name, 28)}` : '';
  switch (a.k) {
    case 'checkpoint': return { kind: 'checkpoint', text: `Check for ${q(a.name, 80)}` };
    case 'screen': return a.shell ? null : { kind: 'screen', text: lasting(a.title) || cut(a.title, 40) };
    case 'click':
      if (a.shell) return null;
      if (!a.name) return [0, 50030, 50033, 50032, 50025, 50026, 50020].includes(a.type) ? null : { kind: 'eye', text: 'Something without a name' };
      return [50030, 50033, 50032, 50004].includes(a.type) ? null : { kind: 'press', text: q(a.name) };
    case 'drag': return a.type === 50037 ? null : { kind: 'press', text: 'Dragged the mouse' };
    case 'text': return a.secret && !a.unsure ? { kind: 'yours', text: 'A password. I didn’t look' } : a.unsure || a.secret ? { kind: 'yours', text: `Something typed${into}, which I left out` } : { kind: 'type', text: `${q(a.text)}${into}` };
    case 'paste': return a.secret ? { kind: 'yours', text: 'A password. I didn’t look' } : { kind: 'type', text: `Pasted ${a.text ? q(a.text) : 'something'}${into}` };
    case 'copy': return { kind: 'press', text: a.text ? `Copied ${q(a.text)}` : 'Copied something' };
    case 'key': return /^(?:tab|enter|shift\+tab|alt\+tab|win)$/.test(a.combo.join('+')) ? null : { kind: 'press', text: explain(`key ${a.combo.join('+')}`).text };
    default: return null;
  }
}

/** Events: 'watching'(on), 'seen'(list), 'draft'(draft or null), 'saved'(skill) */
class Teacher extends EventEmitter {
  /** @param places where the user's own folders are, see ../master/places.js */
  constructor({ store, recorder, appName, monthFirst = true, now = () => new Date(), places = null }) {
    super();
    Object.assign(this, { store, recorder, appName, monthFirst, now, places });
    this.watching = false;
    this.draft = null;
    recorder.on('acts', () => this.watching && this.emit('seen', this.seen()));
  }

  /** @param name what it is to be called, if they have said so; @param said all of what they said about it; @param again the skill that they show once more */
  start({ name = '', said = '', again = null } = {}) {
    if (this.watching) return;
    this.drop();
    this.watching = true;
    this.missed = false;
    this.about = { name: again ? again.name : name, said, again: again?.id || '' };
    this.recorder.start();
    this.timer = setTimeout(() => this.finish(), LONGEST_MS);
    this.timer.unref?.();
    this.emit('watching', true);
    this.emit('seen', []);
  }

  hint(text) {
    if (!this.watching) return;
    const found = /^(?:please )?(?:add|set|insert) (?:a )?checkpoint for (.+)$/i.exec(text);
    if (!found) return this.recorder.hint(text);
    const name = flat(visible(found[1])).replace(/^["“]|["”]$/g, '').trim();
    if (!name || name.length > 240 || /[{}]/.test(name)) return 'Use a short label or window title for the checkpoint.';
    this.recorder.checkpoint(name);
  }

  seen() {
    const out = [];
    for (const a of tidy(this.recorder.acts)) {
      for (const h of a.hints || []) out.push({ kind: 'said', text: q(h, 60) });
      const line = seenAs(a);
      if (line && !(line.text === out.at(-1)?.text && line.kind === out.at(-1).kind)) out.push(line);
    }
    return out;
  }

  /** Stops watching and works out what it came to. @returns the draft, or null when there was nothing in it */
  async finish() {
    if (!this.watching) return this.draft;
    this.watching = false;
    clearTimeout(this.timer);
    const { name, said, again } = this.about;
    const lesson = this.recorder;
    const acts = await lesson.stop();
    this.emit('watching', false);
    const found = distil(acts, { appName: this.appName, now: this.now(), monthFirst: this.monthFirst, said });
    const { steps, acts: kept, ...plain } = found;
    // What it was all about is worked out before what was seen is forgotten.
    const known = this.places && found.lines.length ? await study({ ...plain, steps, acts: kept }, acts, { places: this.places, name }).catch((e) => void console.error('Only the steps, without what they are for:', e.message)) : null;
    lesson.reset(); // nothing of it stays but the steps
    this.missed = !found.lines.length; // the page says so
    if (this.missed) return this.emit('draft', null), null;
    this.draft = { ...plain, ...(known ? { study: known, lines: known.lines, gaps: known.gaps, questions: known.questions.slice(0, 1) } : {}), name, answers: {} };
    const old = again && known && this.store.get(again);
    if (old) {
      // Shown a second time: what was another one now is what changes, and there is nothing left to ask.
      const values = Object.fromEntries(old.params.map((p) => [p.key, valueOf(p, undefined, { now: this.now(), monthFirst: this.monthFirst }) || p.value]));
      const seen = compare(old, known, old.lines.map((l) => fill(l, values)));
      if (seen.like >= 0.4) Object.assign(this.draft, { again: old.id, seen, answers: { ...seen.answers }, questions: [] });
      else this.draft.name = '';
    }
    this.emit('draft', this.draft);
    return this.draft;
  }

  async cancel() {
    if (this.watching) {
      this.watching = false;
      clearTimeout(this.timer);
      await this.recorder.stop();
      this.recorder.reset();
      this.emit('watching', false);
    }
    this.drop();
  }

  drop() {
    if (!this.draft) return;
    this.draft = null;
    this.emit('draft', null);
  }

  /** What is still to be told: { kind: 'name' } or { kind: 'question', key, text, choices }, or null when it can be saved. */
  open() {
    const { draft } = this;
    if (!draft) return null;
    if (!draft.name) return { kind: 'name', text: 'What shall I call it?' };
    const left = draft.questions.find((x) => !draft.answers[x.key]);
    return left ? { kind: 'question', ...left } : null;
  }

  answer(key, choice) {
    const about = this.draft?.questions.find((x) => x.key === key);
    if (!about?.choices.some((c) => c.id === choice)) throw new Error('That question is no longer open.');
    this.draft.answers[key] = choice;
    this.emit('draft', this.draft);
  }

  call(name) {
    if (!this.draft) throw new Error('There is nothing to name.');
    this.draft.name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    this.emit('draft', this.draft);
  }

  /** The skill as it stands. */
  made() {
    if (!this.draft) return null;
    return this.draft.study ? made({ ...this.draft.study, name: this.draft.name }, this.draft.answers) : settle(this.draft, this.draft.answers);
  }

  save() {
    if (!this.draft) throw new Error('There is nothing to save.');
    const now = this.made(), old = this.draft.again && this.store.get(this.draft.again);
    // The older demonstration may have been the one with other steps: how often it went well is said of the skill, not of a step.
    const skill = old ? this.store.update(old.id, { ...now, master: { ...now.master, runs: old.master?.runs || [] } }) : this.store.add({ name: this.draft.name, ...now }, 'taught');
    this.drop();
    this.emit('saved', skill);
    return skill;
  }
}

module.exports = { Teacher };
