'use strict';
const { evidence, incidents, signature, DAY } = require('./diagnose');
const windows = require('./windows');
const { balanced, high } = windows;

// Persist the original plan and approval before the change. The only automatic write
// permitted later is reversing this precise trial after the same failure returns.
function change(state, trial, note, now) {
  return { ...state, trial, actions: [{ at: now, note }, ...(state.actions || [])].slice(0, 12) };
}
const entry = (report, plan, point, now) => ({
  plan, point, start: now, seed: report.at, due: report.usual ? now + report.usual : null, signature: report.signature,
  mode: 'watching', guide: report.guide, system: report.signature.startsWith('pc|'),
});
function summary({ trial, actions = [] }) {
  if (!trial) return { actions };
  const { mode, plan, due, start, point, guide } = trial;
  return { actions, trial: { mode, plan, due, start, point, guide } };
}
async function apply(report, state, save, guard, yes, signal, pc = windows, now = Date.now) {
  if (state.trial || report.cause !== 'power-state' || report.guide !== 'driver' || !(await pc.eligible())) throw Error('That trial is no longer available.');
  guard();
  if (!await yes('Try to make a Windows restore point, switch High Performance to Balanced, then watch for this stop code and undo the switch if it returns? Peak speed may fall.')) return;
  guard();
  const point = await pc.point(signal).catch(() => 'unavailable');
  guard();
  const missing = point === 'administrator' ? 'An administrator is needed to make a restore point.' : 'Windows did not confirm a restore point.';
  if (point !== 'created' && !await yes(missing + ' Try Balanced anyway and undo it if this failure returns?')) return;
  guard();
  const t = entry(report, true, point, now());
  save(change(state, { ...t, mode: 'pending' }, 'Approved a Balanced power-plan trial. Restore point status is ' + point + '.', now()));
  let switched;
  try {
    guard();
    switched = await pc.switchPlan(high, balanced, guard);
  } catch {
    save(change(state, { ...t, mode: 'review' }, 'Windows could not confirm the new plan. Check Power Options before continuing.', now()));
    return;
  }
  if (switched) save(change(state, t, 'Changed High Performance to Balanced. Restore point status is ' + point + '.', now()));
  else save(change(state, null, 'The expected power plan was unavailable. Check Power Options.', now()));
}
function observe(report, state, save, now = Date.now) {
  if (state.trial) throw Error('Finish the current check first.');
  save(change(state, entry(report, false, null, now()), 'Started watching after you tried the suggested step yourself.', now()));
}
async function undo(state, save, pc = windows, now = Date.now, repeat = false, guard = () => {}) {
  const t = state.trial;
  if (!t?.plan) return;
  const back = () => change(state, repeat ? { ...t, mode: 'returned', plan: false } : null,
    repeat ? 'The same failure returned. Restored High Performance. Review the driver history next.' : 'Restored the original High Performance plan.', now());
  try {
    const current = await pc.active();
    if (current === high) return save(change(state, null, 'High Performance was already selected. Nothing was changed.', now()));
    if (current !== balanced) return save(change(state, null, 'The power plan changed elsewhere. I left it alone.', now()));
    guard();
    if (await pc.switchPlan(balanced, high, guard)) return save(back());
  } catch {}
  save(change(state, { ...t, mode: 'review' }, 'Could not confirm the original plan. Review Power Options in Control Panel.', now()));
}
/** Bob or the PC stopped while the plan was being changed. What Windows has selected now tells how far it got. */
async function recover(state, save, pc = windows, now = Date.now, guard = () => {}) {
  const t = state.trial;
  if (t?.mode !== 'pending') return state;
  let current;
  try { current = await pc.active(); } catch {}
  guard();
  const next = !current ? change(state, { ...t, mode: 'review' }, 'The change was interrupted. Check Power Options before continuing.', now()) :
    current === balanced ? change(state, { ...t, mode: 'watching' }, 'The change to Balanced went through before I was interrupted. I’m watching for a repeat.', now()) :
      change(state, null, current === high ? 'I was interrupted before the change. High Performance is still selected.' : 'The power plan changed elsewhere. I left it alone.', now());
  save(next);
  return next;
}
async function inspect(raw, state, save, pc = windows, now = Date.now, guard = () => {}) {
  const t = state.trial, at = now();
  if (!t || !['watching', 'likely'].includes(t.mode)) return;
  const all = incidents(evidence(raw, at)), reports = all.filter(r => r.at > t.start);
  const again = reports.some(r => signature(r) === t.signature);
  if (again && t.plan) {
    // Never raise power after a new hardware or temperature warning.
    if (reports.some(r => r.guide === 'backup' || r.cause === 'heat'))
      return save(change(state, { ...t, mode: 'review' }, 'A hardware or heat warning appeared. Keep the safer plan and check the PC first.', at));
    return undo(state, save, pc, now, true, guard);
  }
  if (again) return save(change(state, { ...t, mode: 'returned' }, 'The failure happened again. Review the next step before trying a change.', at));
  if (!t.due || at < t.due || t.mode === 'likely') return;
  const gap = (raw.missing || []).some(v => v.startsWith(t.system ? 'Restart history' : 'Application failures'));
  if (gap || at - t.start >= 30 * DAY || !all.some(r => signature(r) === t.signature && r.at === t.seed))
    return save(change(state, { ...t, mode: 'review' }, 'The available logs do not cover the full check.', at));
  if (t.plan && await pc.active() !== balanced) return save(change(state, null, 'The power plan changed elsewhere. The check ended.', at));
  save(change(state, { ...t, mode: 'likely' }, 'No matching failure in the usual interval. That was probably it, though usage may have changed.', at));
}
module.exports = { apply, recover, observe, undo, inspect, change, summary };
