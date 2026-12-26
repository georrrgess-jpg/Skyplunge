'use strict';
// What people say about their boards, about a table they have copied, and about the
// handles of a board, understood on this machine. Only whole sentences count.
const { readNumber } = require('./text');
const { KIND } = require('./parse');

const plain = (text) => String(text).toLowerCase().replace(/’/g, "'").replace(/[.!?]+(?=\s|$)/g, ' ').replace(/,(?=\s|$)/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) you |please |now |and |ok(?:ay)? |just )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|for me|now|bob))+$/, '');

/** "Show my boards", "bring back the heat pump board" @returns { title } or null */
function shelfPhrase(text) {
  const t = plain(text);
  if (/^(?:(?:show|open|see|list)(?: me)? )?(?:all )?(?:my|the|your|our) (?:(?:old|earlier|previous|past|last|saved|other) )*(?:boards|diagrams|drawings on the board)$|^(?:show|open)(?: me)? (?:my|the) board history$/.test(t)) return { title: '' };
  const m = /^(?:bring back|reopen|open|show me|show|get back|find) (?:my |the |that |our )(?:(?:old|earlier|previous|saved) )?(.{2,60}?) (?:board|explanation)(?: again| from (?:yesterday|earlier|before|last time))?$/.exec(t);
  const title = m?.[1].replace(/\b(?:about|on|of|the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
  return title && !/^(?:white|black|bulletin|message|notice|dash|key|clip|jira|trello|kanban|bob'?s?|score|leader|current|job)$/.test(title) ? { title } : null;
}

/** "Go on with the explanation from yesterday", "continue the one about tides" @returns { title, day: it was yesterday } or null */
function resumePhrase(text) {
  const t = plain(text).replace(/ (?:please|now)$/, '');
  const m = /^(?:(?:let's |can we |could we )?(?:go on|continue|carry on|pick up|resume|finish)(?: with)?) (?:the |my |our |that )?(?:(last|yesterday's|unfinished|old) )?explanation(?: (?:about|on|of) (.{2,60}?))?( from yesterday| we (?:had|did) yesterday)?(?: (?:where (?:i|we) (?:stopped|were|left off)|again))?$/.exec(t);
  if (m) return { title: (m[2] || '').replace(/\b(?:the|a|an|how|why)\b/g, ' ').replace(/\s+/g, ' ').trim(), day: !!m[3] || m[1] === "yesterday's" };
  return /^(?:where (?:were|did) we (?:stop |leave off )?(?:in|with) the explanation)$/.test(t) ? { title: '', day: false } : null;
}

const KINDS = '(bar|line|pie|donut|area|column|scatter|waterfall)';
/** "Make a chart of what I copied" @returns { kind, sure } or null; the sheet in front is the model's to copy */
function chartPhrase(text) {
  const t = plain(text), copied = "(?:what(?:'s| is) (?:on|in) (?:the|my) clipboard|(?:the |my )?clipboard|what i(?:'ve| have)?(?: just)? copied|the (?:cells|table|data|numbers|rows) i(?:'ve| have)?(?: just)? copied|(?:the |my )?copied (?:cells|table|data|numbers|rows))";
  const m = new RegExp(`^(?:make|draw|create|give me|show(?: me)?)(?: a| an)?(?: ${KINDS})? ?(?:chart|graph|plot|diagram) (?:of|from|with|out of) ${copied}$`).exec(t) || new RegExp(`^(?:chart|graph|plot|visuali[sz]e) ${copied}(?: as (?:an? )?${KINDS}(?: chart| graph)?)?$`).exec(t);
  return m ? { kind: KIND.get(m[1]) || '', sure: true } : null;
}

const key = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
/**
 * "Set the rate to 6", "what if the loan was 300,000", "make it 20 years"
 * @param handles [{ name, min, max }] @returns { name, value } or null
 */
function valuePhrase(text, handles) {
  const t = plain(text);
  const m = /^(?:set|make|change|put|move|turn|drag) (?:the |my )?(.{1,40}?) (?:to|at|be) (\S.*)$/.exec(t) || /^(?:what if|and if|what about if|suppose|say) (?:the |my )?(.{1,40}?) (?:was|were|is|are|went (?:up |down )?to|became) (?:only |just )?(\S.*)$/.exec(t);
  if (!m) return null;
  const n = readNumber(m[2].replace(/\s+(?:percent|per cent)$/, '%').replace(/\b(\d[\d.,]*) (?:thousand|grand)\b/, '$1k').replace(/\b(\d[\d.,]*) million\b/, '$1M')), want = key(m[1]);
  if (!n || !want) return null;
  const found = handles.filter((h) => key(h.name) === want), near = found.length ? found : handles.filter((h) => key(h.name).includes(want) || want.includes(key(h.name)));
  if (near.length !== 1) return null;
  const [h] = near, fits = n.value >= h.min && n.value <= h.max;
  return fits ? { name: h.name, value: n.value } : null; // beyond the ends the model has to draw it anew
}

module.exports = { shelfPhrase, resumePhrase, chartPhrase, valuePhrase };
