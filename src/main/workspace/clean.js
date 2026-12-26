'use strict';
// Close only verified launches. An undo entry can warn of an edit, or tell us
// exactly which frames Bob moved. It is never permission to undo a whole job.
const { same, changed, uncertain, stayed } = require('./items');

const frame = (a, b) => a && b && a.state === b.state && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 3);
const count = (n, name) => `${n} ${name}${n === 1 ? '' : 's'}`;
const note = (answer) => ({ answer, other: true });
const nothing = 'I don’t have any tabs or windows of mine to clean up.';
const stopped = 'I stopped cleaning up. I left the rest alone.';

async function clean(ctx, items, group) {
  const { talk, agent, input, settings } = ctx;
  const undo = ctx.parts.undo?.inside;
  const { epoch, stopped: { signal } } = talk;
  const picked = items.all.filter((it) => !group || it.group === group);
  const interrupted = () => signal.aborted || epoch !== talk.epoch || !talk.active || agent.running || agent.approval;
  if (interrupted()) return note(stopped);
  if (!picked.length) return note(nothing);
  const left = new Set(), ready = [], moved = [], shut = new Set();
  let windows = 0, tabs = 0, restored = 0;
  await Promise.all(picked.map((it) => it.ready));
  await undo?.settled?.();
  if (interrupted()) return note(stopped);
  const old = input.listWindows(), top = old.find((w) => w.front);
  const prior = picked.find((it) => it.front)?.front;
  const jobs = undo?.journal?.jobs || [];
  for (const it of picked) {
    if (Date.now() - it.at > 3600e3) {
      left.add('too much time passed to be sure');
      continue;
    }
    if (it.move) {
      moved.push(it);
      continue;
    }
    if (!it.w) {
      left.add(uncertain);
      continue;
    }
    if (!old.some((w) => same(w.id, it.w.id))) continue;
    if (jobs.some((j) => !j.old && (j.end || j.at) >= it.at && j.steps.some((s) => same(s.win, it.w.id) && ['field', 'typed', 'doc', 'acts'].includes(s.op)))) it.changed = true;
    if (it.changed) left.add(changed);
    else ready.push(it);
  }
  const actions = [...ready, ...moved];
  if (actions.length && ctx.parts.review) {
    const rows = actions.map((it) => ({
      title: it.tab?.name || it.w.title,
      detail: (it.move ? 'Restore position' : it.tab ? 'Close tab' : 'Close window') + ' · ' + it.w.exe,
    }));
    try {
      const keep = await ctx.parts.review.files(rows, signal, 'cleanup');
      if (interrupted()) return note(stopped);
      if (keep) {
        const allowed = new Set(actions.filter((_, i) => keep.has(i)));
        for (const list of [ready, moved]) {
          for (let i = list.length - 1; i >= 0; i--) if (!allowed.has(list[i])) list.splice(i, 1);
        }
        if (!ready.length && !moved.length) return note(stopped);
      }
    } catch (e) {
      if (e.cancelled) return note(stopped);
      throw e;
    }
  }
  const tabCount = ready.filter((it) => it.tab).length, winCount = ready.length - tabCount;
  const names = [tabCount && count(tabCount, 'tab'), winCount && count(winCount, 'window')].filter(Boolean).join(' and ');
  const question = [names && `close ${names} I opened`, moved.length && 'put the windows I moved back'].filter(Boolean).join(' and ');
  if (question && settings.get('approval') !== 'never') {
    agent.halted = false;
    const { yes } = await agent.askApproval(`May I ${question}? I’ll skip anything that changed.`);
    if (!yes) return note('Okay, I left everything as it was.');
  }
  if (interrupted()) return note(stopped);
  // Consume once. Don't retry a resisted close or consider that handle ours later.
  const taken = new Set(picked);
  items.all = items.all.filter((it) => !taken.has(it));
  const cancel = new AbortController(), stop = () => cancel.abort();
  signal.addEventListener('abort', stop, { once: true });
  input.on('user', stop);
  // The picked items are no longer in the ledger. Interrupt any in-flight
  // UIA close even when screen sharing keeps Bob's ordinary work going.
  input.on('physical', stop);
  const over = () => cancel.signal.aborted || interrupted();
  try {
    let focus = false;
    for (const it of ready.reverse()) {
      if (over()) break;
      const reason = await items.check(it).catch(() => uncertain);
      if (reason) { left.add(reason); continue; }
      if (over()) break;
      const problem = await items.close(it, cancel.signal).catch(() => stayed);
      if (problem) {
        left.add(problem);
        if (problem === stayed) break;
      } else {
        if (it.tab) tabs++;
        else windows++;
        if (!it.tab || it.tabs.length === 1) shut.add(String(it.w.id));
        if (top && same(it.w.id, top.id)) focus = true;
      }
    }
    if (!left.has(stayed)) for (const it of moved.reverse()) {
      if (over()) break;
      const { w, move: { was, after, step } } = it;
      const mover = ctx.parts.desk?.mover;
      if (shut.has(String(w.id))) continue;
      if (!mover || it.changed || step.undone || !items.current(w, true) || !frame(after, mover.where(w.id))) {
        left.add('a window moved or changed again');
        continue;
      }
      await mover.set(w.id, was, was.name);
      if (frame(was, mover.where(w.id))) restored++;
      else left.add('a window couldn’t move back');
    }
    if (!over() && !left.size && focus && prior && items.current(prior) && !same(input.foreground(), prior.id)) {
      try { await agent.bring(prior.id); } catch { left.add('I couldn’t return to your previous window'); }
    }
    if (over()) left.add('cleanup was interrupted');
  } finally {
    input.removeListener('user', stop);
    input.removeListener('physical', stop);
    signal.removeEventListener('abort', stop);
  }
  const closed = [tabs && count(tabs, 'tab'), windows && count(windows, 'window')].filter(Boolean).join(' and ');
  const result = [closed && `Closed ${closed}.`, restored && `Put ${count(restored, 'window')} back.`, left.size && `I left some things alone because ${[...left].join(' and ')}.`];
  return note(result.filter(Boolean).join(' ') || nothing);
}

module.exports = { clean };
