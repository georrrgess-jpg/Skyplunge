'use strict';
// The one list of everything that Bob has going: the job in front, those beside it, and each question that he is
// answering or has answered. It does no work of its own. Who does tells it, and the bar and his window draw from it.
// Nothing of it is written down: it is gone when he is closed.
const { EventEmitter } = require('node:events');

const MOST = 24;
const OFTEN_MS = 50; // twenty times a second at most, however fast an answer is written
const KEEP_MS = 30 * 60e3; // what is over stays in the list so long
const TITLE = 90, NOTE = 90;
const GOING = new Set(['thinking', 'looking', 'searching', 'working', 'waiting', 'asking']);

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const short = (s, n) => ((s = flat(s)).length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const share = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null);

class Threads extends EventEmitter {
  constructor(talk) {
    super();
    this.setMaxListeners(20);
    this.talk = talk;
    this.items = []; // newest first, with more in them than others get to see
    this.next = 1;
    this.does = {}; // what a button does, by the kind of thread: { answer: { stop: (thread, value) => ... } }
    const { agent } = talk, look = () => this.refresh();
    for (const name of ['jobs', 'plan', 'approval', 'taken']) talk.on(name, look);
    talk.on('state', look);
    agent.on('finished', look);
    talk.jobs.whenOver.push((job, state) => this.jobOver(job, state));
  }

  // --- the questions ----------------------------------------------------------------------------------
  /** A question that he begins with. @returns its thread: change it with change(), end it with end() */
  begin(ask, { state = 'thinking', note = '', parent = null, group = null, free = false, title = ask } = {}) {
    const t = { id: `a${this.next++}`, kind: 'answer', ask: flat(ask), title: short(title, TITLE), state, text: '', note: short(note, NOTE), progress: null, started: Date.now(), ended: 0, cost: 0, free, sources: [], parent, group, said: false, actions: [] };
    this.items.unshift(t);
    this.trim();
    this.changed();
    return t;
  }

  change(t, patch) {
    if (!t || !this.items.includes(t)) return t;
    if ('note' in patch) patch.note = short(patch.note, NOTE);
    Object.assign(t, patch);
    this.changed();
    return t;
  }

  /** It is over, one way or the other. */
  end(t, state, patch = {}) {
    return this.change(t, { state, note: '', ended: Date.now(), ...patch });
  }

  /** It was no question after all, or belongs to somebody else. */
  forget(t) {
    const n = this.items.length;
    this.items = this.items.filter((x) => x !== t);
    if (this.items.length !== n) this.changed();
  }

  /** The questions, newest first; `going` for those without an answer yet. */
  answers({ going = false } = {}) {
    return this.items.filter((t) => t.kind === 'answer' && (!going || !t.ended));
  }

  find(id) {
    return this.items.find((t) => t.id === id) || null;
  }

  // --- the jobs ---------------------------------------------------------------------------------------
  /** What the jobs look like now. They tell when something has changed, and are asked no more often than that. */
  refresh() {
    const { jobs, agent } = this.talk;
    if (!jobs) return;
    const { current, queue, asides, awaiting } = jobs;
    if (current && agent.running) {
      const { steps } = agent, n = steps ? steps.before.length + steps.list.length : 0, at = steps ? steps.before.length + steps.at : 0;
      const local = agent.approval?.local; // what is private stays on the card that asks
      this.job(current, {
        state: agent.approval ? 'asking' : agent.resting && !agent.resting.brief ? 'waiting' : 'working',
        note: agent.approval ? (local ? 'Waits for your answer' : agent.approval.question) : agent.resting && !agent.resting.brief ? 'Waits for your “go on”' : steps ? steps.list[steps.at - 1] : jobs.detail,
        progress: n ? share((at - 1) / n) : null, cost: (agent.thrift?.busy && agent.thrift.ledger?.usd) || 0, actions: ['stop'],
      });
    }
    for (const j of queue) this.job(j, { state: 'waiting', note: j.paused ? 'Paused' : `Waits for ${short((j.after?.find((x) => !x.ended) || current)?.title || 'its turn', 60)}`, actions: ['stop'] });
    for (const j of asides) {
      const asks = j.asks || (j.parked && !j.resume);
      this.job(j, {
        state: j === awaiting || asks ? 'asking' : j.paused || j.state === 'waiting' || j.parked ? 'waiting' : j.kind === 'web' ? 'searching' : 'working',
        note: j.asks || (j.paused ? 'Paused' : j.spot?.step || j.detail || (j.written ? 'Writing it up' : j.state === 'waiting' ? 'Waits for its turn' : '')),
        progress: share(j.spot?.of ? j.spot.n / j.spot.of : NaN), cost: j.spent?.usd || 0, sources: this.sourcesOf(j), actions: ['open', 'stop'],
      });
    }
    // What has left the lists without a word, such as a shortcut that took no agent, is over as well.
    const there = new Set([current?.id, ...queue.map((j) => j.id), ...asides.map((j) => j.id), awaiting?.id, jobs.rendering?.id, jobs.starting?.id, ...[...jobs.planning].map((j) => j.id)]);
    for (const t of this.items) if (t.kind === 'job' && !t.ended && (!there.has(t.id) || (t.id === current?.id && !agent.running && agent.halted))) this.end(t, agent.halted ? 'stopped' : 'done', { actions: [], progress: null });
  }

  sourcesOf(job) {
    return (job.sources || []).slice(0, 6).map((s) => ({ title: short(s.title || s.url, 80), url: String(s.url || '') })).filter((s) => /^https?:/.test(s.url));
  }

  job(job, about) {
    let t = this.find(job.id);
    if (t?.ended) return;
    if (!t) {
      t = { id: job.id, kind: 'job', title: short(job.title || job.text, TITLE), ask: flat(job.text), state: 'working', text: '', note: '', progress: null, started: job.at || job.since || Date.now(), ended: 0, cost: 0, free: false, sources: [], parent: job.parent || null, group: null, said: false, actions: [] };
      this.items.unshift(t);
      this.trim();
    }
    const note = short(aloud(about.note), NOTE), now = { ...about, note };
    if (Object.keys(now).every((k) => (k === 'sources' || k === 'actions' ? String(t[k]?.map?.((s) => s.url || s)) === String(now[k].map((s) => s.url || s)) : t[k] === now[k]))) return;
    Object.assign(t, now);
    this.changed();
  }

  jobOver(job, state) {
    const t = this.find(job.id);
    if (!t || t.ended) return;
    const text = short(job.result ? `${job.card?.summary || job.result}` : job.line || job.problem || '', 600), stopped = state === 'stopped' || (state === 'failed' && this.talk.agent.halted && job.kind !== 'web');
    this.end(t, stopped ? 'stopped' : state === 'done' ? 'done' : 'failed', { text, progress: state === 'done' ? 1 : t.progress, sources: this.sourcesOf(job), said: !!job.line || t.said, actions: [...(job.result ? ['open', 'copy'] : []), ...(state === 'failed' && !job.retryBlocked && job.kind !== 'hands' ? ['retry'] : [])] });
  }

  // --- for those who draw it ----------------------------------------------------------------------------
  /** Newest first. What is still going is never left out for what is over. */
  list() {
    const now = Date.now(), all = this.items.filter((t) => !t.ended || now - t.ended < KEEP_MS || t.pinned);
    const kept = all.length <= MOST ? all : new Set([...all.filter((t) => !t.ended), ...all.filter((t) => t.ended)].slice(0, MOST));
    return (Array.isArray(kept) ? kept : all.filter((t) => kept.has(t))).map(({ id, kind, title, state, text, note, progress, started, ended, cost, free, sources, parent, said, actions }) => ({ id, kind, title, state, text, note, progress, started, ended, cost, free, sources: sources.map((s) => ({ ...s })), parent, said, actions: [...actions] }));
  }

  /** What a button does. @returns { ok, why } */
  act(id, action, value) {
    const t = this.find(String(id || ''));
    if (!t) return { ok: false, why: 'That is no longer in the list.' };
    if (action === 'seen') return this.seen(t);
    if (!t.actions.includes(action)) return { ok: false, why: 'That can’t be done with this one.' };
    const does = this.does[t.kind]?.[action];
    if (!does) return { ok: false, why: 'That can’t be done here.' };
    try {
      const told = does(t, value);
      return told && typeof told === 'object' && 'ok' in told ? told : { ok: told !== false, why: told === false ? 'That did not work.' : '' };
    } catch (e) {
      console.error('Threads:', e.message);
      return { ok: false, why: 'That did not work.' };
    }
  }

  /** Its card was up long enough to be read, or they closed it. He can still be asked to read it out. */
  seen(t) {
    if (t.ended && !t.said) this.change(t, { said: true, seen: true });
    return { ok: true, why: '' };
  }

  trim() {
    const over = this.items.filter((t) => t.ended && !t.pinned);
    for (const t of over.slice(MOST)) this.items.splice(this.items.indexOf(t), 1);
  }

  /** Tells at once, and then not again before a twentieth of a second is over. */
  changed() {
    if (this.timer) return void (this.again = true);
    this.emit('change');
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.again) (this.again = false), this.changed();
    }, OFTEN_MS);
    this.timer.unref?.();
  }
}

/** Without what is only there for the model: "#14", a path. */
const aloud = (s) => flat(s).replace(/#\d+\s*/g, '');

module.exports = { Threads, GOING, short };
