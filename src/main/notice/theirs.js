'use strict';
// He asked whether to press something, and they pressed it themselves. Then it counts as done, for good where it cannot be
// taken back, and nothing of his does it once more. When the window owns up to a failure it is not done, and he looks at that.

/**
 * @param did { name, risky, doubt, cmd } from parts/notice.js
 * @param next he asked before the step, with `confirm`, so the step itself is still to come and is left out
 * @returns the error that ends the step: `landed` says that it is done all the same
 */
function theirs(agent, { name, risky, doubt = '', cmd = null }, next = false) {
  const what = `“${String(name).replace(/\s+/g, ' ').slice(0, 60)}”`;
  agent.granted = false; // their press is a yes to nothing
  if (doubt) return Object.assign(new Error(`They pressed ${what} themselves, but the window says “${doubt.slice(0, 140)}”. Nothing more was run. Put that right first; pressing it again needs their yes`), { pushedBack: true });
  const { batch } = agent;
  batch?.notes.push(`They pressed ${what} themselves, and it worked. That is done, so do not do it again.`);
  if (batch && next) batch.theirs = cmd;
  if (batch) (batch.touched = true), (batch.settled = false);
  if (risky) agent.made = [...agent.made.slice(-39), `${what} was pressed by them`];
  return Object.assign(new Error('they did it themselves'), { landed: true });
}

module.exports = { theirs };
