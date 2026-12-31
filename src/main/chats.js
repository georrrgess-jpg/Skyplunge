'use strict';
// Programs in which Enter sends what is in the box. A line break within a message is shift+enter there: a message of two lines
// is one message, and one question before it goes.
const SENDS = new Set(['whatsapp', 'discord', 'slack', 'teams', 'telegram', 'signal', 'messenger', 'chatgpt', 'claude', 'gemini', 'copilot', 'perplexity', 'notebooklm', 'midjourney', 'suno', 'runway', 'v0', 'cursor', 'huggingface', 'zoom', 'steam', 'instagram', 'facebook', 'x', 'linkedin']);
const CODE = new Set(['cursor']); // shift+enter runs the line in its editor
const ONE_LINE = /^\s*(?:to|recipients?|people|an)\b\s*:?\s*$|\b(?:search|find|filter|jump|quick switcher|suche\w*|suchen|rechercher?|buscar|cerca|zoeken|pesquisar)\b/i; // there an Enter chooses, and the next line is for what comes then

/** Whether these lines are one message. @param name of the box that has the cursor */
const oneMessage = (app, text, name) => SENDS.has(app) && !CODE.has(app) && /\n[^]*\S/.test(text) && !text.includes('\t') && !ONE_LINE.test(name || '');

/**
 * Types a message of several lines.
 * @param type (text) => types one line, with a line break at its end for the Enter that sends it
 */
async function typeMessage(bob, text, { signal, check, type }) {
  const send = text.endsWith('\n'), lines = (send ? text.slice(0, -1) : text).split('\n');
  for (const [i, line] of lines.entries()) {
    const last = i === lines.length - 1;
    if (i) check();
    const text = line + (last && send ? '\n' : '');
    if (text) await type(text);
    if (!last) check(), await bob.input.combo(['shift', 'enter'], signal);
    bob.typed += line + (last ? '' : '\n');
  }
}

module.exports = { SENDS, oneMessage, typeMessage };
