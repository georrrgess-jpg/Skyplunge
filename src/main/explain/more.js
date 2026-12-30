'use strict';
// "Elaborate", "simpler", "give me an example": sends such a wish off with a brief of what they have been told and what is
// to come of it, see plans.js. The brief goes with that one request and is not seen in the bar. It works for what is on the
// board (parts/explain.js asks for it) and for an answer he only spoke.
const { moreOf, telling, plain } = require('./wishes');
const { spokenBrief, meantOf } = require('./plans');
const { fits } = require('../visual/form');
const pack = require('../packs/explain');

const FRESH_MS = 12 * 60e3; // so long "I don't get it" is about what he said last
const EXPLAINED = /^\(Explained “/;
const NOT_ONES = /^(?:Done|Okay|OK|Opened|Stopped|Sorry|I (?:couldn|can)['’]t)\b/;

// Preserve the ordinary model route and its limits. Supply the board
// vocabulary only for a self-contained topic, never for an app operation.
function visualTopic(text) {
  if (typeof text !== 'string' || text.length > 160) return false;
  const s = plain(text);
  const topic = /^(?:explain|teach me|show me|walk me through) (.+?) (?:visually|with (?:pictures|visuals|a diagram|animation)|as a visual lesson)$/.exec(s)
    || /^(?:(?:give|show|start|open)(?: me)? (?:a |the )?)?visual lesson (?:on|about|for) (.+)$/.exec(s)
    || /^visually (?:explain|teach me) (.+)$/.exec(s);
  return !!topic && !/\b(?:it|here|that|this|these|those|my|our|me|selected|highlighted|above|screen|page|file|window|current|document|click|open|save|send|delete|type|press|then|instead|how (?:do|can|should) i)\b/i.test(topic[1]);
}

const VISUAL = 'Use the explain board for this visual lesson. Introduce one change per scene. Use an everyday worked example with actual values or labels, show a common mistake and why it fails, then finish with a prediction question and an explanation for each choice. Keep labels and spoken names consistent. Do not switch apps.';

module.exports = ({ agent, talk }) => {
  let going = null; // { text, brief, sent }: the request that a brief belongs to
  let meant = null; // { text, line }

  // ----------------------------------------------------------------- with the request ---
  talk.on?.('asked', (text) => {
    if (going && !(going.waits && going.text === text)) going = null;
    if (going) going.waits = false;
    meant = null;
  });
  agent.lore?.push(({ texts }) => {
    if (!going && texts.length === 1 && visualTopic(texts[0])) {
      return agent.guided?.has('explain.js') || pack.when.test(texts[0]) ? VISUAL : VISUAL + ']\n[' + pack.section;
    }
    if (!going || !texts.some((t) => t.trim() === going.text)) return '';
    // "Elaborate" says nothing of explaining, so what he knows about that comes along.
    going.teaches ??= !agent.guided?.has('explain.js') && !pack.when.test(texts.join(' '));
    if (going.teaches) agent.guided?.add('explain.js');
    return `${going.brief}${going.teaches ? `]\n[${pack.section}` : ''}`;
  });
  const board = agent.onBoard;
  if (board) agent.onBoard = () => (going ? '' : board()); // the brief tells it better
  /** What is on his screen has nothing to do with it. */
  agent.unseen = (texts) => texts.length === 1 && (going ? texts[0].trim() === going.text : visualTopic(texts[0]));

  function work(text, brief) {
    going = { text: text.trim(), brief, waits: false };
    if (agent.running) return void agent.send(text);
    talk.screen?.followCursor?.();
    talk.emit('caption', { kind: 'clear' });
    talk.work(text, { fresh: false });
  }
  /** Sent as if they had said it, so that it counts, costs and is remembered like anything they ask. */
  function send(text, brief) {
    going = { text, brief, waits: true };
    talk.submit?.(text, { whole: true });
  }
  talk.use?.({
    order: 0, // his own words, which nobody else is to read anything into
    match: (text) => (going?.text === text.trim() && going.brief && text.length > 40 ? { care: 'soon', run: async () => (work(text, going.brief), true) } : null),
  });

  // --------------------------------------------------------------- about what he said ---
  /** @returns { asked, answer } of the last thing he told them, if it was something to be explained */
  function lastTold() {
    const past = agent.history || [], k = past.findLastIndex((h) => h.role === 'bob');
    if (k < 1 || Date.now() - Math.max(talk.lastTalk || 0, agent.repliedAt || 0) > FRESH_MS) return null;
    const answer = past[k].text, asked = past.slice(0, k).findLast((h) => h.role === 'user')?.text || '';
    return EXPLAINED.test(answer) ? { asked, answer, board: true } : { asked, answer, tells: telling(asked, answer) && !NOT_ONES.test(answer) };
  }

  let level = '', subject = ''; // how they want it, for as long as it is about the same
  talk.use?.({
    order: 47.01, // whoever has something open that "more" or "again" may mean comes first
    match(text, { running, wasAsked } = {}) {
      const wish = !running && !wasAsked && moreOf(text), told = wish && lastTold();
      if (!told || !(told.tells || told.board)) return null;
      // A small question about the last answer is answered best in a sentence or two, as ever.
      if (wish.weak && !(wish.kind === 'on' && /\b(?:explain|teach|how (?:do|does|did|is|are))\b/i.test(told.asked))) return null;
      return { care: 'soon', run: async () => {
        if (wish.kind === 'meaning') {
          meant = { text, line: meantOf(told.answer) };
          talk.answer?.(text);
          return true;
        }
        if (moreOf(told.asked) === null && told.asked !== subject) (subject = told.asked), (level = '');
        level = levelAfter(level, wish.kind);
        work(text, spokenBrief({ asked: subject && moreOf(told.asked) ? `${subject}” and then “${told.asked}` : told.asked, answer: told.answer, level, kind: wish.kind, about: wish.about, look: fits({ asked: subject || told.asked, answer: told.answer }).kind }));
        return true;
      } };
    },
  });

  if (talk.chat) {
    const before = talk.chat.lore;
    talk.chat.lore = (text) => [before?.(text), meant?.text === text ? meant.line : ''].filter(Boolean).join(' ');
  }
  return { send, work, lastTold };
};

const levelAfter = (level, kind) => (kind === 'exam' ? 'exam' : ['simpler', 'lost', 'analogy'].includes(kind) ? 'beginner' : kind === 'deeper' && level === 'beginner' ? '' : level);
module.exports.levelAfter = levelAfter;
module.exports.visualTopic = visualTopic;
