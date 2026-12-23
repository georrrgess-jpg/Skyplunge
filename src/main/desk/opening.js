'use strict';
// "Open YouTube", "search for lemon cake": the one step of the instant lane that brings it up.
const { tidy } = require('../language');

const VERB = /^(?:open|launch|start|pull up|bring up|fire up|go to|search|google|look|find|play|watch|show me|load|run)\b/i;

/** @param plan of ../local.js  @returns a step to be done, or null when it takes more than that or when it is not sure */
function opening(text, env, plan) {
  const said = tidy(text), { steps, complete } = plan(VERB.test(said) ? said.replace(/^(?:launch|start|pull up|bring up|fire up|load|run|show me) /i, 'open ') : `open ${said}`, env);
  if (!complete || steps.length !== 1) return null;
  const [s] = steps;
  if (s.kind === 'focus') return s.window ? s : null;
  if (s.kind === 'folder' || (s.kind === 'open' && (s.app || s.target))) return s;
  return s.kind === 'tab' && s.orOpen && s.act !== 'close' ? s : null;
}

module.exports = { opening };
