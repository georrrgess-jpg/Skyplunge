'use strict';
// What was left of a reply when one of its steps did not work. The model deals with what is in the way and says `rest`, instead of
// writing the same lines out again, which is the dearest thing that it does. They run like any others: each with its own checks and
// questions, only for this request, and only as long as the user has said nothing new.
const { short } = require('../outline');

const FEWEST = 2, LETTERS = 40; // lines behind the one that did not work, and letters of all; less is written as quickly
const TURNS = 2; // so many replies it stays possible
const REST = /^\s*rest(\s+next)?\s*[.!]?\s*$/i;

/** Whether a line goes by a place or a number of an earlier picture, which may be another by then. */
function placed(line) {
  let cmd;
  try {
    cmd = require('../parser').parseLine(line);
  } catch {
    return true; // it could not be read the first time either
  }
  return !!cmd && ['x', 'y', 'id', 'x1', 'from', 'points', 'at'].some((k) => typeof cmd[k] === 'number' || (cmd[k] && typeof cmd[k] === 'object')) || /#\d/.test(line.slice(0, 40));
}

// The closing words were written before the step that went wrong. They still hold when it is made up for, and not when something was left out.
const CLOSING = /^\s*(?:done|say|ask)\b/i;
const LEAVES_OUT = /^\s*(?:(?:press|click [\d ,.]*|double [\d ,.]*)\s*(?:skip|no|cancel|don['’]?t|do not|ignore|leave|later|not now|abort|discard|nein|überspringen|abbrechen|non|ignorer|annuler|omitir|cancelar|salta|annulla|nee|overslaan|annuleren)(?![\p{L}])|key esc\b|miss\b)/iu;

/** At the end of a reply: keeps what was not done. @returns what the report says about it, or '' */
function offer(batch) {
  const { agent, lines, failedAt } = batch, old = agent.unrun;
  if (batch.kept) return batch.kept; // the report is asked for more than once
  agent.unrun = old && !batch.tookRest && old.turns < TURNS ? { ...old, turns: old.turns + 1, out: old.out || lines.some((l) => LEAVES_OUT.test(l)) } : null;
  if (failedAt === undefined || !batch.stopped || batch.saidNo || agent.refused || batch.outcome || batch.signal.aborted || batch.going) return '';
  const left = lines.slice(failedAt).filter((l) => l.trim());
  if (left.length <= FEWEST || left.slice(1).join('').length < LETTERS || left.some(placed)) return '';
  agent.unrun = { lines: left, heard: agent.heard, turns: 0 };
  return (batch.kept = ` \`rest\` on a line of its own does them, beginning again with “${short(left[0].trim(), 40)}”; \`rest next\` leaves that one out.`);
}

/** The lines that stand for this one, or null when it is any other. */
function take(batch, line) {
  const m = REST.exec(line), { agent } = batch, left = m && agent.unrun;
  if (!left || left.heard !== agent.heard) return null;
  agent.unrun = null;
  batch.tookRest = true;
  const out = m[1] || left.out || batch.lines.some((l) => LEAVES_OUT.test(l));
  const from = m[1] ? left.lines.findIndex((l, i) => i && !/^\s*else\b/i.test(l)) : 0; // left out together with its ways out
  return from < 0 ? [] : left.lines.slice(from).filter((l) => !out || !CLOSING.test(l));
}

module.exports = { offer, take };
