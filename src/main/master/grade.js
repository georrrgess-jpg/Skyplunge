'use strict';
// How sure Bob is of a skill, told honestly: "learned" when he has only seen it, "practised" after it went well twice in a
// row, "mastered" after five times. A run that went wrong, or for which he had to ask the model, takes it down again.
const MOST_RUNS = 20, PRACTISED = 2, MASTERED = 5;
const GRADES = ['learned', 'practised', 'mastered'];

/** @param runs the newest first: { at, ok, ms, count, what, helped, why, trial } */
function grade(runs = []) {
  const real = runs.filter((r) => !r.trial);
  let streak = 0;
  for (const r of real) { if (!r.ok || r.model) break; streak++; }
  // Somebody who has mastered a thing and slips once has not forgotten it: one bad run costs a step, two in a row all of it.
  const before = real.findIndex((r) => !r.ok || r.model), earlier = before < 0 ? 0 : (() => { let n = 0; for (const r of real.slice(before + 1)) { if (!r.ok || r.model) break; n++; } return n; })();
  const now = streak >= MASTERED ? 2 : streak >= PRACTISED ? 1 : 0, kept = streak > 0 || before === 0 ? (earlier >= MASTERED ? 1 : 0) : 0;
  return { grade: GRADES[Math.max(now, kept)], streak, tried: real.length };
}

/** @returns the record with one more run in it */
const added = (runs, run) => [{ at: Date.now(), ok: false, ms: 0, count: 1, what: '', helped: '', why: '', ...run }, ...(runs || [])].slice(0, MOST_RUNS);

function told(runs = []) {
  const { grade: g, streak, tried } = grade(runs), more = (n) => (n === 1 ? 'One more good run' : `${['', '', 'Two', 'Three', 'Four', 'Five'][n] || n} more good runs`);
  const bad = runs.find((r) => !r.trial && (!r.ok || r.model)), fell = bad && runs.indexOf(bad) === 0;
  if (g === 'mastered') return { grade: g, streak, gradeText: `Mastered: it went well ${streak >= MOST_RUNS ? 'every time' : `${streak} times in a row`}`, next: '' };
  if (g === 'practised') return { grade: g, streak, gradeText: fell ? 'Practised: the last time I needed help' : `Practised: ${streak} good runs in a row`, next: `${more(MASTERED - streak)} in a row and I’ve mastered it` };
  return { grade: g, streak, gradeText: !tried ? 'Learned: not done yet' : fell ? `Learned: ${bad.ok ? 'I needed help the last time' : 'it didn’t work the last time'}` : 'Learned: one good run', next: `${more(PRACTISED - streak)} in a row and I’ve practised it` };
}

module.exports = { grade, added, told, GRADES, MOST_RUNS };
