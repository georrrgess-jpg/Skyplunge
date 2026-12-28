'use strict';
// Everything that Bob knows is only thrown away after a yes: a word misheard, or “forget it all” said of something else,
// must not cost what took months to gather. Used by ../parts/memory.js and ../parts/learned.js.

/** @returns (question) => '' once they have said yes, or else what he says instead */
const sureOf = (agent) => async (question) => {
  if (agent.running) return 'I’m in the middle of a job. Tell me again once it’s done.';
  agent.halted = false; // an earlier stop is over
  const { yes } = await agent.askApproval(question, { local: true });
  return yes ? '' : 'Okay, I keep it all.';
};

module.exports = { sureOf };
