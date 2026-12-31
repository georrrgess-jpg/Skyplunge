'use strict';
// What the makers of the AI programs allow, and what Bob does by himself before anybody has said anything. It stands alone, so
// that the settings can read it without the programs. Everything that has to change when the terms change is here.

/**
 * Which kinds of sign-in Bob may use by himself:
 *   plan  the user's own subscription    key  a key of the user's own that is paid per use
 * Only what the makers' own pages allow is on. What is off is not lost: Bob then prepares the job and the user starts it.
 */
const TERMS = {
  'claude-code': { plan: true, key: true, page: 'https://code.claude.com/docs/en/legal-and-compliance' },
  codex: { plan: false, key: true, page: 'https://github.com/openai/codex' },
  'gemini-cli': { plan: false, key: true, page: 'https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/tos-privacy.md' },
};
/** Whether Bob starts Claude Code by himself until the user has decided it with the switch `claudeCode`. The owner of Bob turns it round here. */
const CLAUDE_CODE_AT_FIRST = false;

module.exports = { TERMS, CLAUDE_CODE_AT_FIRST };
