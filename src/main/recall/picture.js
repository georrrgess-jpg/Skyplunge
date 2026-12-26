'use strict';
// What became of each thing they asked for: one picture for one task, however many times it was taken up. It is put
// together anew each time from what is written down already: the history (../undo/journal.js), with how far a job got
// beside it, the results of the jobs on the side (../parts/crew.js) and what runs or waits just now. Nothing here is
// kept a second time. `far` is all that is added to a job in the history; whoever clears that clears this as well.
const path = require('path');
const { blot } = require('../memory/secrets');
const { clean } = require('../local');
const { pageTitle } = require('../guides');
const { isPrivate } = require('../hearing');

const ROOM = 8000; // letters that one job may take for how far it got
const MOST = 200; // tasks that are looked at
const PAPER = /\.(?:docx?|rtf|odt|xlsx?|csv|ods|pptx?|odp|pdf|txt|md|png|jpe?g|gif|svg|webp|zip|mp[34]|wav|html?)$/i;
const cut = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1).trimEnd()}…` : String(s));
const blotted = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'string' ? blot(v) : v)));

/**
 * How far the job that runs has got, small enough to be kept. This is the only place that knows how the agent keeps
 * it: the plan, the books of a long job (`agent.kept`, `agent.ledger`) and the goal with what was said since (`agent.goal`).
 * @param over whether it is finished, so that nothing is needed any more to go on with it
 */
function farOf(agent, { over = false } = {}) {
  const { steps, facts = [], made = [], deeds = [], goal, ledger } = agent;
  const kept = agent.kept?.() || { facts, made, deeds, plan: steps && { list: steps.list, proof: steps.proof, before: steps.before, at: steps.at }, ledger: ledger?.toJSON?.() };
  const books = kept.ledger || {}, said = (goal?.said || []).map((s) => s.text).filter(Boolean);
  const far = {
    ...(agent.trail?.noReplay ? { noReplay: true } : {}),
    ...(said.length ? { words: said.slice(-8).map((s) => cut(s, 200)) } : {}),
    ...(kept.plan ? { plan: over ? { list: kept.plan.list, before: kept.plan.before, at: kept.plan.at } : kept.plan } : {}),
    ...(books.tally || books.left?.length || books.saved?.length || books.turns ? { ledger: over ? { tally: books.tally, left: books.left, saved: books.saved } : { ...books, lines: books.lines?.slice(-12), read: books.read?.slice(-6) } } : {}),
    // What he read is only of use as long as something is open.
    ...(over ? {} : { facts: kept.facts?.slice(-6).map((f) => (typeof f === 'string' ? cut(f, 500) : f)), made: kept.made?.slice(-20), deeds: kept.deeds?.slice(-6) }),
  };
  const small = blotted(far);
  for (const drop of [(f) => delete f.deeds, (f) => f.ledger && (delete f.ledger.lines, delete f.ledger.searched, delete f.ledger.read), (f) => delete f.facts, (f) => (f.made = f.made?.slice(-8)), (f) => f.ledger?.tally?.items?.length > 200 && delete f.ledger.tally]) {
    if (JSON.stringify(small).length <= ROOM) break;
    drop(small);
  }
  return Object.keys(small).length ? small : null;
}

/** The wish itself, without the words with which he took it up again. */
const bare = (text) => String(text || '').replace(/^(?:Go on with this, which broke off: )+/, '');
/** Up to a whole word, and without the list after a colon when it is long. */
const brief = (s, n = 70) => (s.length > n - 10 && /^(.{12,60}?)[:;] /.exec(s)?.[1]) || (s.length > n ? `${s.slice(0, n - 2).replace(/[\s,]+\S*$/, '')}…` : s);
const titleOf = (text) => brief((clean(bare(text)) || bare(text)).replace(/\s+/g, ' ').replace(/[.!?\s]+$/, '').trim());
const same = (a, b) => bare(a).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === bare(b).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The parts of a job: from its plan, or else from the list that was worked off. */
function partsOf(far, ended) {
  const { plan, ledger = {} } = far || {}, left = new Map((ledger.left || []).map((l) => [l.what, l.why || '']));
  const tally = (ledger.tally?.items || []).map(([what, state, why = '']) => ({ what: String(what), state: ['open', 'done', 'left'][state] || 'open', why }));
  const all = plan?.list?.length ? [...(plan.before || []).map((what) => ({ what, state: 'done', why: '' })), ...plan.list.map((what, i) => ({ what, state: left.has(what) ? 'left' : ended || i + 1 < plan.at ? 'done' : 'open', why: left.get(what) || '' }))] : [];
  const of = (list) => ({ done: list.filter((p) => p.state === 'done').length, of: list.length });
  return { parts: all.length > 1 ? all : tally.length > 1 ? tally : [], listed: all.length < 2 && tally.length > 1, count: tally.length > 1 && (tally.length > all.length || all.length < 2) ? of(tally) : all.length > 1 ? of(all) : null };
}

/** What a job has left behind: files, what was sent, the program or page that it was made in. */
function resultsOf(job) {
  const out = new Map(), add = (kind, name, more = {}) => name && !out.has(`${kind} ${name.toLowerCase()}`) && out.set(`${kind} ${name.toLowerCase()}`, { kind, name: cut(name, 90), ...more });
  for (const s of job.steps || []) {
    if (s.failed || s.undone) continue;
    if (s.op === 'doc' && s.file) add('file', path.win32.basename(s.file), { file: s.file });
    else if (['made', 'move', 'copy', 'rename'].includes(s.op) && s.to) add('file', path.win32.basename(s.to), { file: s.to });
    else if (s.op === 'folder' && s.to) add('folder', path.win32.basename(s.to), { file: s.to });
    else if (s.op === 'out' && s.what) add('sent', s.what);
    else if (['office', 'typed', 'acts'].includes(s.op) && s.title && !isPrivate(s.title)) add('window', pageTitle(s.title).replace(/^\*/, ''), { win: true });
    else if (s.op === 'page' && s.name) add('page', s.name);
  }
  for (const f of job.far?.ledger?.saved || job.far?.saved || []) {
    const name = path.win32.basename(String(f));
    if (![...out.values()].some((r) => r.kind === 'file' && r.name.toLowerCase() === name.toLowerCase())) add('file', name, /[\\/]/.test(f) ? { file: String(f) } : {});
  }
  for (const r of out.values()) if (r.kind === 'window' && PAPER.test(r.name) && [...out.values()].some((o) => o.kind === 'file' && o.name.toLowerCase() === r.name.toLowerCase())) out.delete(`window ${r.name.toLowerCase()}`);
  return [...out.values()];
}

/** One job of the history as a task. */
function fromJob(job, running = false) {
  const ended = !running && !job.cut && (job.outcome === 'done' || !job.outcome), { parts, count, listed } = partsOf(job.far, ended);
  const open = parts.some((p) => p.state === 'open');
  const state = running ? 'running' : job.undone ? 'back' : ended && !(open && listed) ? 'done' : 'open';
  return {
    id: job.id, ids: [job.id], text: bare(job.text), title: titleOf(job.text), words: [...(job.far?.words || [])], at: job.at, touched: job.end || job.at, state, listed,
    stop: state === 'open' ? (job.cut ? 'cut' : job.outcome) : '', parts, count, results: resultsOf(job), said: job.said || '', by: !!job.by, far: job.far || null, turns: job.turns || 0,
  };
}

/** A result on the page of the Workshop. */
const fromPast = (p) => ({
  id: `past:${p.id}`, ids: [`past:${p.id}`], text: p.ask || p.title, title: titleOf(p.title), words: p.wish && p.wish !== p.ask ? [p.wish] : [], at: p.over - (p.ms || 0), touched: p.over, state: p.state === 'done' ? 'done' : 'open', stop: p.state === 'done' ? '' : String(p.id).startsWith('cut-') ? 'cut' : p.state === 'failed' ? 'failed' : 'stopped',
  parts: [], count: null, results: [...(p.show?.documents || []), ...(p.show?.files || [])].filter((d) => d?.file).map((d) => ({ kind: 'file', name: path.win32.basename(d.file), file: d.file })), said: p.line || '', by: false, far: null, turns: 9, past: p.id,
});

/**
 * All tasks, the latest first.
 * @param jobs of the history  @param past of the Workshop  @param now the entry of the job that runs, or null
 * @param waiting [{ text, title, state: 'waiting' | 'beside', doing }]  @param cut the job that ../parts/long.js has kept from a crash: it knows its last step
 */
function picture({ jobs = [], past = [], now = null, waiting = [], unfinished = null } = {}) {
  const out = [], byId = new Map();
  for (const j of jobs.slice(0, MOST)) {
    if (j.how !== 'job' || !j.text || j.outcome === 'ignore') continue;
    const mine = unfinished && !now && j.outcome !== 'done' && same(j.text, unfinished.wish || '') && !out.some((t) => t.kept) ? { ...j, far: { ...j.far, ...blotted({ plan: unfinished.plan || undefined, ledger: unfinished.ledger, facts: unfinished.facts, made: unfinished.made, deeds: unfinished.deeds }) } } : j;
    const t = fromJob(mine, j === now);
    if (j.far?.noReplay) t.noReplay = true;
    if (mine !== j) t.kept = true;
    // Taken up again since: the later one knows how it stands, and this was only its beginning.
    const later = byId.get(j.id) || (t.state === 'open' && out.find((o) => same(o.text, t.text) && o.touched >= t.touched));
    if (later) {
      if (t.noReplay) later.noReplay = true;
      later.ids.push(j.id);
      if (!same(later.text, t.text)) later.words.unshift(later.text);
      Object.assign(later, { text: t.text, title: t.title, at: t.at });
      later.words = [...new Set([...t.words, ...later.words])].slice(-8);
      if (!later.count && t.count) Object.assign(later, { parts: later.state === 'done' ? t.parts.map((p) => ({ ...p, state: 'done' })) : t.parts, count: later.state === 'done' ? { done: t.count.of, of: t.count.of } : t.count });
      later.results.push(...t.results.filter((r) => !later.results.some((x) => x.kind === r.kind && x.name === r.name)));
      if (j.far?.of) byId.set(j.far.of, later);
      continue;
    }
    if (j.far?.of) byId.set(j.far.of, t);
    out.push(t);
  }
  for (const p of past) {
    const twin = out.find((t) => same(t.text, p.ask || '') && Math.abs(t.touched - p.over) < 60e3);
    if (twin) Object.assign(twin, { shop: p.id, said: twin.said || p.line || '', ...(p.noReplay ? { noReplay: true } : {}) });
    else if (p.ask) out.push({ ...fromPast(p), ...(p.noReplay ? { noReplay: true } : {}) });
  }
  const live = waiting.map((w, i) => ({ id: `live:${i}`, ids: [], text: w.text, title: titleOf(w.title || w.text), words: [], at: w.at || Date.now(), touched: Date.now(), state: w.state, stop: '', parts: [], count: null, results: [], said: '', doing: w.doing || '', by: false, far: null, turns: 9 }));
  return [...live, ...out.sort((a, b) => b.touched - a.touched)];
}

/** Whether something of it is open that is worth coming back to: a "stop" after two seconds of scrolling is no unfinished task. */
const worth = (t) => t.state === 'open' && !t.by && (!!t.count || t.results.length > 0 || t.turns >= 4) && !(t.count && t.count.done === 0 && t.turns < 4 && t.stop === 'stopped');

module.exports = { farOf, picture, partsOf, resultsOf, titleOf, worth, cut, brief, PAPER };
